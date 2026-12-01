import { afterAll, describe, expect, test } from 'bun:test';
import { accessSync, chmodSync, constants, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { scopedEnv } from './helpers/extend-root.ts';
import { makeBaseTmp } from './helpers/fixture-repo.ts';

const TRAILER_CHECK = join(import.meta.dir, '..', 'bin', 'trailer-check');
const DEPLOY_CONFIG = join(import.meta.dir, '..', 'bin', 'deploy-config');

describe('trailer-check', () => {
  const tmp = makeBaseTmp('skill-protocols-trailers-');
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));
  const home = join(tmp, 'home');
  mkdirSync(home, { recursive: true });
  const gitEnv = scopedEnv(home, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' });
  const git = (cwd: string, args: string[], input?: string) => {
    const r = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], {
      cwd, env: gitEnv, encoding: 'utf8', input, timeout: 15_000,
    });
    if (r.status !== 0) throw new Error(`fixture git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const TRAILERS = '\n\nCo-Authored-By: Claude <noreply@anthropic.com>\nCo-authored-by: Cursor <cursoragent@cursor.com>\n';
  let n = 0;
  function repo(objectFormat = 'sha1') {
    const cwd = join(tmp, `repo-${++n}`);
    mkdirSync(cwd, { recursive: true });
    git(cwd, ['init', '--quiet', '--initial-branch=feature/release', `--object-format=${objectFormat}`]);
    writeFileSync(join(cwd, 'VERSION'), '1.0.0.0\n');
    git(cwd, ['add', 'VERSION']);
    git(cwd, ['commit', '--quiet', '-m', 'feat: base']);
    return { cwd, since: git(cwd, ['rev-parse', 'HEAD']) };
  }
  function commit(cwd: string, file: string, message: string) {
    writeFileSync(join(cwd, file), `${file}\n`);
    git(cwd, ['add', file]);
    git(cwd, ['commit', '--quiet', '-m', message]);
    return git(cwd, ['rev-parse', 'HEAD']);
  }
  function sign(cwd: string, sha: string) {
    const raw = git(cwd, ['cat-file', 'commit', sha]);
    const split = raw.indexOf('\n\n');
    const signed = git(cwd, ['hash-object', '-t', 'commit', '-w', '--stdin'],
      `${raw.slice(0, split)}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n fixture\n -----END PGP SIGNATURE-----${raw.slice(split)}\n`);
    git(cwd, ['update-ref', 'refs/heads/feature/release', signed]);
    return signed;
  }
  const header = (cwd: string, sha: string) => git(cwd, ['cat-file', 'commit', sha]).split('\n\n')[0];
  const message = (cwd: string, rev: string) => git(cwd, ['log', '-1', '--format=%B', rev]);
  const parents = (cwd: string, rev: string) => git(cwd, ['rev-list', '--parents', '-n', '1', rev]).split(' ').slice(1);
  const tree = (cwd: string, rev: string) => git(cwd, ['rev-parse', `${rev}^{tree}`]);

  const invoke = (args: string[], extraEnv: Record<string, string> = {}) => spawnSync(TRAILER_CHECK, args, {
    cwd: tmp, env: { ...gitEnv, ...extraEnv }, encoding: 'utf8', timeout: 15_000,
  });
  const run = (cwd: string, since: string, base = since, extraEnv: Record<string, string> = {}) =>
    invoke(['--repo', cwd, '--since', since, '--base', base], extraEnv);

  // Value: protects=published ancestry; fails_when=a fast-forward imports co-authored base commits; why_new=covers the exclusion without a merge; seam=trailer-check CLI
  test('preserves published base commits after a fast-forward', () => {
    const { cwd, since } = repo();
    git(cwd, ['checkout', '--quiet', '-b', 'main']);
    const publishedBase = commit(cwd, 'base.txt', `feat: published base${TRAILERS}`);
    git(cwd, ['checkout', '--quiet', 'feature/release']);
    git(cwd, ['merge', '--quiet', '--ff-only', 'main']);
    const clean = run(cwd, since, publishedBase);
    expect(clean.status).toBe(0);
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(publishedBase);
    const release = commit(cwd, 'CHANGELOG.md', `chore: release${TRAILERS}`);
    const result = run(cwd, since, publishedBase);
    expect(result.status).toBe(0);
    expect(parents(cwd, 'HEAD')).toEqual([publishedBase]);
    expect(message(cwd, publishedBase)).toContain('Co-Authored-By:');
    expect(message(cwd, 'HEAD')).not.toMatch(/co-authored-by:/i);
    expect(tree(cwd, 'HEAD')).toBe(tree(cwd, release));
  });

  // Value: protects=the first-parent boundary; fails_when=a second-parent start is accepted; why_new=covers reverse merge ancestry; seam=trailer-check CLI
  test('blocks a starting point outside the first-parent chain', () => {
    const { cwd, since: root } = repo();
    git(cwd, ['branch', 'main']);
    const since = commit(cwd, 'feature.txt', 'feat: prepared work');
    git(cwd, ['checkout', '--quiet', 'main']);
    const publishedBase = commit(cwd, 'base.txt', `feat: published base${TRAILERS}`);
    git(cwd, ['merge', '--quiet', '--no-ff', '-m', 'Merge feature', 'feature/release']);
    const reverseMerge = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', '--quiet', 'feature/release']);
    git(cwd, ['merge', '--quiet', '--ff-only', reverseMerge]);
    const originalHead = commit(cwd, 'CHANGELOG.md', `chore: release${TRAILERS}`);
    expect(parents(cwd, reverseMerge)).toEqual([publishedBase, since]);
    expect(parents(cwd, publishedBase)).toEqual([root]);
    expect(run(cwd, since, publishedBase).status).toBe(1);
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(originalHead);
  });

  // Value: protects=the first-parent refusal reason for unrelated histories; fails_when=a root on the first-parent side produces only a Git error; why_new=the existing reverse-merge fixture has a shared root; seam=trailer-check CLI and Git ancestry
  test('reports the first-parent block when the merge has unrelated histories', () => {
    const { cwd, since } = repo();
    const treeId = tree(cwd, since);
    const otherRoot = git(cwd, ['commit-tree', treeId, '-m', 'unrelated root']);
    const tip = git(cwd, ['commit-tree', treeId, '-p', otherRoot, '-p', since, '-m', 'merge histories']);
    git(cwd, ['update-ref', 'HEAD', tip, since]);
    const r = run(cwd, since);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('TRAILERS: BLOCKED — starting point is not on the first-parent chain\n');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
  });

  // Value: protects=message cleanup and preserved metadata; fails_when=a rewrite changes the commit header or leaves trailers; why_new=exercises an actual rewrite and clean rerun; seam=trailer-check CLI
  test('strips trailers from the new HEAD and keeps its object header', () => {
    const { cwd, since } = repo();
    const old = commit(cwd, 'CHANGELOG.md', `chore: bump version and changelog (v1.2.3.4)\n\nBody line.${TRAILERS}`);
    const r = run(cwd, since);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`TRAILERS: STRIPPED ${old} -> `);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    expect(head).not.toBe(old);
    expect(message(cwd, 'HEAD')).toBe('chore: bump version and changelog (v1.2.3.4)\n\nBody line.');
    expect(header(cwd, head)).toBe(header(cwd, old));
    expect(git(cwd, ['status', '--porcelain'])).toBe('');
    const again = run(cwd, since);
    expect(again.status).toBe(0);
    expect(again.stdout.trim()).toBe('TRAILERS: CLEAN');
  });

  // Value: protects=clean HEAD identity; fails_when=the helper rewrites a clean tip; why_new=exercises a nonempty clean range; seam=trailer-check CLI
  test('leaves a clean range untouched', () => {
    const { cwd, since } = repo();
    const clean = commit(cwd, 'CHANGELOG.md', 'chore: bump version and changelog (v1.2.3.4)');
    const r = run(cwd, since);
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('TRAILERS: CLEAN');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(clean);
  });

  // Value: protects=descendant parent and tree integrity; fails_when=only HEAD is checked or descendants keep the old parent; why_new=covers a trailer below the tip; seam=trailer-check CLI
  test('rewrites an earlier commit and re-parents its descendants', () => {
    const { cwd, since } = repo();
    const earlier = commit(cwd, 'a.txt', `fix: earlier${TRAILERS}`);
    const tip = commit(cwd, 'CHANGELOG.md', 'chore: bump version and changelog (v1.2.3.4)');
    const r = run(cwd, since);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`TRAILERS: STRIPPED ${tip} -> `);
    expect(message(cwd, 'HEAD~1')).toBe('fix: earlier');
    expect(message(cwd, 'HEAD')).toBe('chore: bump version and changelog (v1.2.3.4)');
    expect(parents(cwd, 'HEAD~1')).toEqual([since]);
    expect(tree(cwd, 'HEAD~1')).toBe(tree(cwd, earlier));
    expect(tree(cwd, 'HEAD')).toBe(tree(cwd, tip));
  });

  // Value: protects=merge topology and base history; fails_when=the helper rewrites a second parent; why_new=covers merge integration; seam=trailer-check CLI
  test('ignores co-authored base commits a merge brings in', () => {
    const { cwd, since } = repo();
    git(cwd, ['branch', 'main']);
    git(cwd, ['checkout', '--quiet', 'main']);
    const upstream = commit(cwd, 'b.txt', 'feat: b (#12)\n\nCo-authored-by: Alice <alice@example.invalid>\n');
    git(cwd, ['checkout', '--quiet', 'feature/release']);
    git(cwd, ['merge', '--quiet', '--no-ff', '-m', "Merge branch 'main'", 'main']);
    const merge = git(cwd, ['rev-parse', 'HEAD']);
    const clean = run(cwd, since);
    expect(clean.status).toBe(0);
    expect(clean.stdout.trim()).toBe('TRAILERS: CLEAN');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(merge);
    // A host wrapper's trailer on the merge itself is stripped; the base side is untouched.
    git(cwd, ['reset', '--quiet', '--keep', since]);
    git(cwd, ['merge', '--quiet', '--no-ff', '-m', `Merge branch 'main'${TRAILERS}`, 'main']);
    const r = run(cwd, since);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('TRAILERS: STRIPPED');
    expect(message(cwd, 'HEAD')).toBe("Merge branch 'main'");
    expect(parents(cwd, 'HEAD')).toEqual([since, upstream]);
    expect(message(cwd, upstream)).toContain('Co-authored-by: Alice');
  });

  // Value: protects=the signature refusal boundary; fails_when=a changed signed commit is admitted or a clean signed commit is refused; why_new=covers both signed paths; seam=trailer-check CLI
  test('never rewrites a signed commit but passes one it need not change', () => {
    const blocked = repo();
    const signed = sign(blocked.cwd, commit(blocked.cwd, 'CHANGELOG.md', `chore: bump${TRAILERS}`));
    const r = run(blocked.cwd, blocked.since);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`TRAILERS: BLOCKED — ${signed} is signed`);
    expect(git(blocked.cwd, ['rev-parse', 'HEAD'])).toBe(signed);

    const kept = repo();
    const signedClean = sign(kept.cwd, commit(kept.cwd, 'a.txt', 'fix: signed and clean'));
    commit(kept.cwd, 'CHANGELOG.md', `chore: bump${TRAILERS}`);
    const ok = run(kept.cwd, kept.since);
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('TRAILERS: STRIPPED');
    expect(parents(kept.cwd, 'HEAD')).toEqual([signedClean]);
  });

  // Value: protects=ancestry validation; fails_when=a sibling commit is admitted as a start point; why_new=covers a non-ancestor start; seam=trailer-check CLI
  test('blocks when HEAD does not descend from the start point', () => {
    const { cwd } = repo();
    git(cwd, ['checkout', '--quiet', '-b', 'other']);
    const sibling = commit(cwd, 'b.txt', 'chore: sibling');
    git(cwd, ['checkout', '--quiet', 'feature/release']);
    const tip = commit(cwd, 'CHANGELOG.md', `chore: bump${TRAILERS}`);
    const r = run(cwd, sibling);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`TRAILERS: BLOCKED — HEAD does not descend from ${sibling}`);
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
  });

  // Value: protects=a detached HEAD or an unresolvable base stops the check with no CLEAN or STRIPPED verdict and leaves history untouched; fails_when=the symbolic-ref guard is dropped or the check rewrites on a bad base; why_new=every other case runs on a branch with a valid base; seam=none; no_claim=the base half pins the outcome, not the individual base guard
  test('stops on an unresolvable base or a detached HEAD', () => {
    const { cwd, since } = repo();
    const tip = commit(cwd, 'CHANGELOG.md', `chore: bump${TRAILERS}`);
    const unresolvable = run(cwd, since, '0'.repeat(40));
    expect(unresolvable.status).toBe(1);
    expect(unresolvable.stdout).not.toMatch(/^TRAILERS: (CLEAN|STRIPPED)/m);
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
    git(cwd, ['checkout', '--quiet', '--detach']);
    const detached = run(cwd, since);
    expect(detached.status).toBe(1);
    expect(detached.stdout).toContain('TRAILERS: BLOCKED — detached HEAD');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
    expect(message(cwd, 'HEAD')).toContain('Co-Authored-By:');
  });

  // Value: protects=an empty range reports CLEAN and never rewrites the prepared commit at the start point; fails_when=a range guard misfires and rewrites or blocks prepared history; why_new=every other case has at least one commit in range; seam=none; no_claim=none beyond protects
  test('leaves an empty range and the prepared commit alone', () => {
    const { cwd, since: base } = repo();
    const prepared = commit(cwd, 'a.txt', `feat: prepared${TRAILERS}`);
    const r = run(cwd, prepared, base);
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('TRAILERS: CLEAN');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(prepared);
    expect(message(cwd, 'HEAD')).toContain('Co-Authored-By:');
  });

  // Value: protects=a commit whose whole message is a co-author trailer is blocked instead of rewritten to an empty message; fails_when=the empty-message guard is removed and an empty-message commit is written; why_new=no fixture has a trailer-only message; seam=none; no_claim=none beyond protects
  test('blocks a commit whose whole message is a co-author trailer', () => {
    const { cwd, since } = repo();
    const only = commit(cwd, 'CHANGELOG.md', 'Co-authored-by: Cursor <cursoragent@cursor.com>');
    const r = run(cwd, since);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`TRAILERS: BLOCKED — ${only} would have an empty message`);
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(only);
  });

  // Value: protects=both help aliases are read-only; fails_when=help exits unsuccessfully or updates HEAD; why_new=the helper owns its public usage; seam=trailer-check CLI
  test.each(['--help', '-h'])('%s prints usage without moving HEAD', (flag) => {
    const { cwd, since } = repo();
    const tip = commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    const r = spawnSync(TRAILER_CHECK, [flag], { cwd, env: gitEnv, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toStartWith('Usage: trailer-check');
    expect(r.stderr).toBe('');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
    expect(tip).not.toBe(since);
  });

  // Value: protects=invalid arguments cannot mutate branch history; fails_when=the helper accepts invalid inputs or emits a trailer verdict; why_new=argv is a new boundary; seam=trailer-check CLI
  test('rejects invalid arguments without moving HEAD', () => {
    const { cwd, since } = repo();
    const tip = commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    const valid = ['--repo', cwd, '--since', since, '--base', since];
    for (const args of [
      valid.slice(0, -2),
      [...valid, '--unknown', 'value'],
      ['--repo', cwd, '--since', since.slice(0, 7), '--base', since],
      ['--repo', cwd, '--since', 'A'.repeat(40), '--base', since],
      ['--repo', cwd, '--since', 'g'.repeat(40), '--base', since],
      [...valid, '--base', since],
      ['--repo', join(cwd, 'VERSION'), '--since', since, '--base', since],
    ]) {
      const r = invoke(args);
      expect(r.status).toBe(2);
      expect(r.stdout).toBe('');
      expect(r.stderr).toStartWith('trailer-check:');
      expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
    }
  });

  // Value: protects=the full object ID contract; fails_when=40 characters are accepted as a SHA-256 prefix; why_new=the old test only used seven characters; seam=trailer-check CLI and SHA-256 repo
  test('requires full object IDs in a SHA-256 checkout', () => {
    const { cwd, since } = repo('sha256');
    const tip = commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    for (const [start, base] of [[tip.slice(0, 40), since], [since, since.slice(0, 40)]] as const) {
      const r = run(cwd, start, base);
      expect(r.status).toBe(2);
      expect(r.stdout).toBe('');
      expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
    }
    const valid = run(cwd, since);
    expect(valid.status).toBe(0);
    expect(valid.stdout).toBe(`TRAILERS: STRIPPED ${tip} -> ${git(cwd, ['rev-parse', 'HEAD'])}\n`);
  });

  // Value: protects=both IDs identify commit objects directly; fails_when=an annotated tag is silently peeled; why_new=width checks cannot distinguish an existing non-commit object; seam=trailer-check CLI and Git object types
  test.each(['--since', '--base'])('refuses an annotated tag object ID in %s', (option) => {
    const { cwd, since } = repo();
    const tip = commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    git(cwd, ['tag', '-a', 'fixture', '-m', 'fixture', option === '--since' ? tip : since]);
    const tag = git(cwd, ['rev-parse', 'refs/tags/fixture']);
    const r = option === '--since' ? run(cwd, tag, since) : run(cwd, since, tag);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
  });

  // Value: protects=the explicit checkout binding; fails_when=ambient Git variables redirect the rewrite to a different repo; why_new=the existing fixtures clear the caller environment; seam=trailer-check CLI and Git discovery
  test('honors --repo when another Git checkout is in the environment', () => {
    const { cwd, since } = repo();
    const tip = commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    const other = join(tmp, 'ambient-repo');
    git(tmp, ['clone', '--quiet', '--no-local', cwd, other]);
    const r = run(cwd, since, since, { GIT_DIR: join(other, '.git'), GIT_WORK_TREE: other });
    expect(r.status).toBe(0);
    expect(git(other, ['rev-parse', 'HEAD'])).toBe(tip);
    expect(message(cwd, 'HEAD')).toBe('fix: fixture');
  });

  // Value: protects=trailer detection under a supported Git preference; fails_when=fixed-string grep returns CLEAN; why_new=the earlier tests use the default grep mode; seam=trailer-check CLI and Git log
  test('strips trailers with fixed-string grep configured', () => {
    const { cwd, since } = repo();
    git(cwd, ['config', 'grep.patternType', 'fixed']);
    commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    const r = run(cwd, since);
    expect(r.status).toBe(0);
    expect(r.stdout).toStartWith('TRAILERS: STRIPPED ');
    expect(message(cwd, 'HEAD')).toBe('fix: fixture');
  });

  // Value: protects=the checked-out branch ref; fails_when=a same-name tag changes the compare-and-swap target; why_new=the other rewrite fixtures use unambiguous names; seam=trailer-check CLI and Git refs
  test('rewrites the checked-out branch when a tag has the same name', () => {
    const { cwd, since } = repo();
    const tip = commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    git(cwd, ['tag', 'feature/release']);
    const r = run(cwd, since);
    expect(r.status).toBe(0);
    expect(r.stdout).toStartWith('TRAILERS: STRIPPED ');
    expect(git(cwd, ['rev-parse', 'refs/tags/feature/release'])).toBe(tip);
    expect(message(cwd, 'HEAD')).toBe('fix: fixture');
  });

  // Value: protects=the branch and commit body on Git failure; fails_when=partial bytes or failed lookups are accepted; why_new=ordinary fixtures cannot force individual Git steps to fail; seam=trailer-check CLI and Git read steps
  test.each(['commit', 'tree', 'parent', 'subject'])('keeps the branch unchanged after a failed %s read', (operation) => {
    const { cwd, since } = repo();
    const message = operation === 'parent' ? 'fix: clean fixture' : `fix: fixture\n\nKeep this body.${TRAILERS}`;
    const tip = commit(cwd, 'a.txt', message);
    const commands = join(tmp, `failed-${operation}-read`);
    mkdirSync(commands);
    writeFileSync(join(commands, 'git'), `#!/bin/sh
if [ "$TEST_READ_FAILURE" = commit ] && [ "$1" = cat-file ] && [ "$2" = commit ]; then
  "$TEST_REAL_GIT" "$@" | sed -n '1,/^$/p'
  printf 'fix: fixture\\n'
  exit 1
fi
if [ "$TEST_READ_FAILURE" = tree ] && [ "$1" = rev-parse ]; then
  case "$*" in *'^{tree}') exit 1 ;; esac
fi
if [ "$TEST_READ_FAILURE" = parent ] && [ "$1" = rev-parse ]; then
  case "$*" in *'^1') "$TEST_REAL_GIT" "$@"; exit 1 ;; esac
fi
if [ "$TEST_READ_FAILURE" = subject ] && [ "$1" = log ] && [ "$2" = -1 ]; then
  "$TEST_REAL_GIT" "$@"
  exit 1
fi
exec "$TEST_REAL_GIT" "$@"
`, { mode: 0o700 });
    const realGit = Bun.which('git');
    if (!realGit) throw new Error('Git is required for the fixture');
    const r = run(cwd, since, since, {
      PATH: `${commands}:${gitEnv.PATH}`, TEST_REAL_GIT: realGit, TEST_READ_FAILURE: operation,
    });
    expect(r.status).toBe(1);
    expect(r.stdout).toBe(operation === 'parent' ? 'TRAILERS: BLOCKED — starting point is not on the first-parent chain\n' : '');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
  });

  // Value: protects=the signed commit when signature detection fails; fails_when=grep errors are treated as no match; why_new=the ordinary signature fixture uses a working grep; seam=trailer-check CLI and signature detection
  test('keeps the branch unchanged after a failed signature check', () => {
    const { cwd, since } = repo();
    const tip = sign(cwd, commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`));
    const commands = join(tmp, 'failed-signature-check');
    mkdirSync(commands);
    writeFileSync(join(commands, 'grep'), '#!/bin/sh\nexit 2\n', { mode: 0o700 });
    const r = run(cwd, since, since, { PATH: `${commands}:${gitEnv.PATH}` });
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(git(cwd, ['rev-parse', 'HEAD'])).toBe(tip);
  });

  // Value: protects=caller-relative temp storage and cleanup; fails_when=changing checkout also changes the temp path; why_new=the other fixtures use the default temp base; seam=trailer-check CLI and temporary files
  test('uses and cleans a relative temp directory from the caller', () => {
    const { cwd, since } = repo();
    commit(cwd, 'a.txt', `fix: fixture${TRAILERS}`);
    const tempDir = join(tmp, 'caller-temp');
    mkdirSync(tempDir);
    const r = run(cwd, since, since, { TMPDIR: 'caller-temp' });
    expect(r.status).toBe(0);
    expect(r.stdout).toStartWith('TRAILERS: STRIPPED ');
    expect(message(cwd, 'HEAD')).toBe('fix: fixture');
    expect(readdirSync(tempDir)).toEqual([]);
  });

  // Value: protects=direct invocation of the helper; fails_when=the executable bit is lost; why_new=the reference invokes the helper by path; seam=filesystem mode
  test('is executable', () => {
    expect(() => accessSync(TRAILER_CHECK, constants.X_OK)).not.toThrow();
  });
});

describe('deploy-config', () => {
  const tmp = makeBaseTmp('ship-and-land-deploy-config-');
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));
  const invoke = (args: string[]) => spawnSync(DEPLOY_CONFIG, args, {
    cwd: tmp, encoding: 'utf8', timeout: 15_000,
  });
  const LINK_TO_ALTERNATE = Symbol('host file links to alternate');
  type HostContent = string | null | typeof LINK_TO_ALTERNATE;
  let n = 0;
  function classify(host: HostContent, alternate: string | null) {
    const checkout = join(tmp, `checkout-${++n}`);
    mkdirSync(checkout);
    const hostFile = join(checkout, 'AGENTS.md');
    const alternateFile = join(checkout, 'CLAUDE.md');
    if (alternate !== null) writeFileSync(alternateFile, alternate);
    if (host === LINK_TO_ALTERNATE) symlinkSync(alternateFile, hostFile);
    else if (host !== null) writeFileSync(hostFile, host);
    return invoke(['--doc', hostFile, '--alt', alternateFile]);
  }

  const ALL_NONE = [
    '# Project',
    '',
    '## Deploy Configuration (configured by /setup-deploy)',
    '- Platform: none',
    '- Production URL: none',
    '- Deploy workflow: none',
    '- Deploy status command: none',
    '- Merge method: squash',
    '- Project type: CLI',
    '- Post-deploy health check: none',
    '',
    '### Custom deploy hooks',
    '- Pre-merge: none',
    '- Deploy trigger: none',
    '- Deploy status: none',
    '- Health check: none',
    '',
    '## Later section',
    '- Platform: fly',
    '',
  ].join('\n');
  const CASES: Array<[name: string, host: HostContent, expected: string, alternate?: string]> = [
    ['an all-none configured section', ALL_NONE, 'NO_DEPLOY'],
    ['platform-only none', '## Deploy Configuration\n- Platform: none\n', 'NO_DEPLOY'],
    ['case-insensitive none values', '## Deploy Configuration\n- Platform: None\n- Deploy trigger: NONE\n', 'NO_DEPLOY'],
    // Value: protects=trimmed and emphasized config keys and values classify consistently; fails_when=key emphasis stripping or whitespace normalization is removed; why_new=existing fixtures use plain keys and unpadded values; seam=none; no_claim=agent execution
    ['trimmed and emphasized fields', '## Deploy Configuration\n  - **Platform** : \t None \t\n  - **Deploy trigger** : \t NONE \t\n', 'NO_DEPLOY'],
    // Value: protects=non-deploy merge hooks remain usable; fails_when=Pre-merge loses its exemption; why_new=ALL_NONE uses none for that hook; seam=none; no_claim=agent execution
    ['a pre-merge command without a deploy target', ALL_NONE.replace('- Pre-merge: none', '- Pre-merge: bun run build'), 'NO_DEPLOY'],
    // Value: protects=only active configuration authorizes no-deploy; fails_when=a fenced example is treated as configuration; why_new=existing cases are unfenced; seam=none; no_claim=agent execution
    ['a fenced example without active configuration', '# Usage\n```markdown\n## Deploy Configuration\n- Platform: none\n```\n', 'NOT_NO_DEPLOY'],
    ['a tilde-fenced example', '~~~markdown\n## Deploy Configuration\n- Platform: none\n~~~\n', 'NOT_NO_DEPLOY'],
    ['a shorter inner fence does not close an example', '````markdown\n```\n## Deploy Configuration\n- Platform: none\n````\n', 'NOT_NO_DEPLOY'],
    ['active configuration after an example', '```markdown\n## Deploy Configuration\n- Platform: fly\n```\n' + ALL_NONE, 'NO_DEPLOY'],
    ['a fenced heading cannot hide a later deploy field', '## Deploy Configuration\n- Platform: none\n```markdown\n## Example\n```\n- Deploy trigger: automatic on push to main\n', 'NOT_NO_DEPLOY'],
    ['a similarly named documentation section', '## Deploy Configuration Notes\n- Platform: none\n', 'NOT_NO_DEPLOY'],
    ['a real deploy configuration', ALL_NONE.replace('- Platform: none', '- Platform: fly').replace('- Production URL: none', '- Production URL: https://app.example.com'), 'NOT_NO_DEPLOY'],
    ['platform none but a production URL', '## Deploy Configuration\n- Platform: none\n- Production URL: https://x.example\n', 'NOT_NO_DEPLOY'],
    ['platform none but a deploy trigger', '## Deploy Configuration\n- Platform: none\n- Deploy trigger: automatic on push to main\n', 'NOT_NO_DEPLOY'],
    ['an unlisted non-none field', '## Deploy Configuration\n- Platform: none\n- Fly app: myapp\n', 'NOT_NO_DEPLOY'],
    ['a duplicate platform that is not none', '## Deploy Configuration\n- Platform: none\n- Platform: fly\n', 'NOT_NO_DEPLOY'],
    ['an empty field value', '## Deploy Configuration\n- Platform: none\n- Production URL:\n', 'NOT_NO_DEPLOY'],
    ['no Platform field', '## Deploy Configuration\n- Production URL: none\n', 'NOT_NO_DEPLOY'],
    ['no Deploy Configuration section', '# Project\n- Platform: none\n', 'NOT_NO_DEPLOY'],
    // Value: protects=an absent host file may fall back to an all-none alternate; fails_when=the classifier checks only the primary file; why_new=the former input only allowed CLAUDE.md; seam=deploy-config CLI
    ['a missing host file with an all-none alternate', null, 'NO_DEPLOY', ALL_NONE],
    // Value: protects=an existing host file controls classification even with no configured section; fails_when=the classifier falls back on a missing section; why_new=old cases had no alternate; seam=deploy-config CLI
    ['a host file without the section and an all-none alternate', '# Project\n', 'NOT_NO_DEPLOY', ALL_NONE],
    // Value: protects=no evidence stays NOT_NO_DEPLOY when both paths are absent; fails_when=the fallback defaults to NO_DEPLOY; why_new=the original missing-file case covered only one path; seam=deploy-config CLI
    ['both instruction files missing', null, 'NOT_NO_DEPLOY'],
    // Value: protects=the host file can be a symlink to the alternate's regular file; fails_when=a symlinked config cannot classify its all-none section; why_new=all original fixtures used regular files; seam=deploy-config CLI
    ['a host file symlinked to an all-none alternate', LINK_TO_ALTERNATE, 'NO_DEPLOY', ALL_NONE],
  ];

  for (const [name, host, expected, alternate = null] of CASES) {
    // Value: protects=the classifier prints the token the adapter acts on, failing safe to today's behavior on anything but a recorded all-none target; fails_when=a parse change widens or narrows NO_DEPLOY; why_new=the classifier now has a standalone CLI; seam=deploy-config CLI
    test(`${name} prints ${expected}`, () => {
      const r = classify(host, alternate);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(`${expected}\n`);
    });
  }

  // Value: protects=the optional alternate and stdin-based path handling; fails_when=missing --alt errors or awk interprets a filename as an assignment; why_new=the helper accepts standalone path arguments; seam=deploy-config CLI
  test('accepts an omitted alternate and a path containing a space and equals sign', () => {
    const doc = 'project config=one.md';
    const missing = invoke(['--doc', doc]);
    expect(missing.status).toBe(0);
    expect(missing.stdout).toBe('NOT_NO_DEPLOY\n');
    writeFileSync(join(tmp, doc), ALL_NONE);
    const present = invoke(['--doc', doc]);
    expect(present.status).toBe(0);
    expect(present.stdout).toBe('NO_DEPLOY\n');
  });

  // Value: protects=both help aliases; fails_when=help is unavailable or emits a classification; why_new=the helper owns its public usage; seam=deploy-config CLI
  test.each(['--help', '-h'])('%s prints usage', (flag) => {
    const r = invoke([flag]);
    expect(r.status).toBe(0);
    expect(r.stdout).toStartWith('Usage: deploy-config');
    expect(r.stderr).toBe('');
  });

  // Value: protects=argument validation without a classification token; fails_when=missing, unknown or repeated arguments are accepted; why_new=the helper has its own argv; seam=deploy-config CLI
  test.each([
    ['--alt', 'other.md'],
    ['--doc', 'host.md', '--unknown', 'value'],
    ['--doc', 'host.md', '--doc', 'other.md'],
    ['--doc'],
  ].map((args) => ({ args })))('rejects invalid arguments $args', ({ args }) => {
    const r = invoke(args);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
    expect(r.stderr).toStartWith('deploy-config:');
  });

  // Value: protects=an unreadable primary file can never authorize no-deploy; fails_when=read failure emits a token or falls back to the alternate; why_new=the helper exposes file failures to its caller; seam=deploy-config CLI and filesystem permissions
  test.skipIf(process.getuid?.() === 0)('fails on an unreadable host file without classifying the alternate', () => {
    const doc = join(tmp, 'unreadable.md');
    const alt = join(tmp, 'alternate.md');
    writeFileSync(doc, ALL_NONE);
    writeFileSync(alt, ALL_NONE);
    chmodSync(doc, 0o000);
    try {
      const r = invoke(['--doc', doc, '--alt', alt]);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toStartWith('deploy-config:');
    } finally {
      chmodSync(doc, 0o600);
    }
  });

  // Value: protects=direct invocation of the helper; fails_when=the executable bit is lost; why_new=the reference invokes the helper by path; seam=filesystem mode
  test('is executable', () => {
    expect(() => accessSync(DEPLOY_CONFIG, constants.X_OK)).not.toThrow();
  });
});
