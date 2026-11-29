/**
 * touchfiles.test.ts — units, structural invariants, and wrapper E2E for
 * diff-based test selection (Track 4A).
 *
 * Three structural invariants guard against silent drift when tests are
 * added or removed:
 *
 *   1. every glob in MANUAL_TOUCHFILES + GLOBAL_TOUCHFILES matches ≥1 file
 *      → catches dangling globs left behind after a refactor.
 *   2. every tests/*.test.ts is reachable via import graph or MANUAL
 *      → catches a new test that nothing in src/ can trigger (would only
 *      run when the test FILE itself changes, which is a sign of a
 *      missing manual entry).
 *      Exempts tests/touchfiles.test.ts itself — its dep is touchfiles.ts,
 *      which is already a GLOBAL, so all-runs catch it anyway.
 *   3. every MANUAL_TOUCHFILES key resolves to an existing test file
 *      → catches a renamed/deleted test that left its manual entry
 *      orphaned.
 *
 * Wrapper E2E scenarios drive `planWrapperAction` against fixture-repo
 * builds, exercising each of the four fallbacks and the three bypasses
 * (argv passthrough, EVALS_ALL=1, rename pair), the version-only package.json
 * narrowing, per-skill selection and the selection report.
 *
 * Per-skill and release selection: a change to one skill file selects that
 * skill's suites and the shared-rule suites (those declaring `skills/**`); a
 * version-only release commit selects the release and manifest checks; a
 * package.json dependency or script change still selects everything; and
 * `.gstack/pregate.json` carries the same edges as MANUAL_TOUCHFILES.
 *
 * Skill-only selection (Track 52A): a skill edit does not select the installer or telemetry mechanics suites
 * (telemetry runs for the one canonical block source), neither names a repo skill path pregate's literal scan
 * reads, and the conservative full-suite fallbacks hold on the live map.
 */

import { afterAll, describe, expect, test } from 'bun:test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { spawnSync } from './helpers/child-stdio.ts';
import { join, posix, relative } from 'node:path';

import {
  GLOBAL_TOUCHFILES,
  MANUAL_TOUCHFILES,
  analyzeTestImports,
  computeTestSelection,
  detectBaseBranch,
  getChangedFiles,
  listTestFiles,
  matchGlob,
  packageJsonChange,
  parseDiffNameStatus,
  pregateDependencies,
  resolveDiffMode,
} from './helpers/touchfiles.ts';
import { GIT_ENV, makeBaseTmp, makeEmptyRepo } from './helpers/fixture-repo.ts';
import { EXPECTED_SETUP_SKILLS } from './helpers/expected-setup-skills.ts';
import {
  REPORT_SCHEMA,
  bunTestArgs,
  planWrapperAction,
  reportLines,
  TEST_TIMEOUT_MS,
  writeReport,
} from '../scripts/select-tests.ts';
import { PREGATE_CONFIG, syncedPregateConfig } from '../scripts/sync-pregate-deps.ts';

const REPO_ROOT = join(import.meta.dir, '..');

// ─── matchGlob ──────────────────────────────────────────────────────────

describe('matchGlob', () => {
  test('exact match', () => {
    expect(matchGlob('package.json', 'package.json')).toBe(true);
    expect(matchGlob('package.json', 'package-lock.json')).toBe(false);
  });

  test('* matches within a single segment', () => {
    expect(matchGlob('skills/roadmap.md', 'skills/*.md')).toBe(true);
    expect(matchGlob('skills/sub/roadmap.md', 'skills/*.md')).toBe(false);
  });

  test('** matches any number of segments', () => {
    expect(matchGlob('src/audit/lib/git.ts', 'src/audit/**')).toBe(true);
    expect(matchGlob('src/audit/checks/version.ts', 'src/audit/**')).toBe(true);
    expect(matchGlob('src/other/parsers.ts', 'src/audit/**')).toBe(false);
  });

  test('** matches zero segments', () => {
    expect(matchGlob('src/audit', 'src/audit/**')).toBe(false);
    expect(matchGlob('src/audit/x', 'src/audit/**')).toBe(true);
  });

  test('escaped dots in patterns', () => {
    expect(matchGlob('package.json', '*.json')).toBe(true);
    expect(matchGlob('packagexjson', '*.json')).toBe(false);
  });

  test('directory globs without trailing slash', () => {
    expect(matchGlob('bin/lib/source-tag.sh', 'bin/lib/**')).toBe(true);
    expect(matchGlob('bin/roadmap-audit', 'bin/lib/**')).toBe(false);
  });
});

// ─── parseDiffNameStatus ────────────────────────────────────────────────

describe('parseDiffNameStatus', () => {
  test('modify / add / delete', () => {
    const out = parseDiffNameStatus('M\tsrc/a.ts\nA\tsrc/b.ts\nD\tsrc/c.ts\n');
    expect(out).toEqual(['src/a.ts', 'src/b.ts', 'src/c.ts']);
  });

  test('rename returns BOTH paths', () => {
    const out = parseDiffNameStatus('R100\tsrc/old.ts\tsrc/new.ts\n');
    expect(out).toEqual(['src/old.ts', 'src/new.ts']);
  });

  test('rename with similarity score < 100', () => {
    const out = parseDiffNameStatus('R087\tsrc/foo.ts\tsrc/bar.ts\n');
    expect(out).toEqual(['src/foo.ts', 'src/bar.ts']);
  });

  test('copy returns BOTH paths', () => {
    const out = parseDiffNameStatus('C100\tsrc/a.ts\tsrc/b.ts\n');
    expect(out).toEqual(['src/a.ts', 'src/b.ts']);
  });

  test('mixed statuses', () => {
    const stdout = 'M\tsrc/a.ts\nR090\tsrc/old.ts\tsrc/new.ts\nA\tdocs/x.md\n';
    expect(parseDiffNameStatus(stdout)).toEqual([
      'src/a.ts', 'src/old.ts', 'src/new.ts', 'docs/x.md',
    ]);
  });

  test('empty input', () => {
    expect(parseDiffNameStatus('')).toEqual([]);
    expect(parseDiffNameStatus('\n\n\n')).toEqual([]);
  });
});

// ─── analyzeTestImports ─────────────────────────────────────────────────

describe('analyzeTestImports', () => {
  const baseTmp = makeBaseTmp('analyze-imports-');
  afterAll(() => {
    try { rmSync(baseTmp, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  function seedRepo(name: string): string {
    const root = join(baseTmp, name);
    mkdirSync(join(root, 'src'), { recursive: true });
    mkdirSync(join(root, 'tests'), { recursive: true });
    return root;
  }

  test('value imports', () => {
    const root = seedRepo('value');
    writeFileSync(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    writeFileSync(join(root, 'src', 'b.ts'), 'export const b = 2;\n');
    writeFileSync(
      join(root, 'tests', 'foo.test.ts'),
      "import { a } from '../src/a.ts';\nimport { b } from '../src/b.ts';\n",
    );
    const deps = analyzeTestImports('tests/foo.test.ts', root);
    expect(deps).toContain('src/a.ts');
    expect(deps).toContain('src/b.ts');
  });

  test('type-only imports counted (over-conservative is OK)', () => {
    const root = seedRepo('type-only');
    writeFileSync(join(root, 'src', 't.ts'), 'export type T = number;\n');
    writeFileSync(
      join(root, 'tests', 'foo.test.ts'),
      "import type { T } from '../src/t.ts';\n",
    );
    expect(analyzeTestImports('tests/foo.test.ts', root)).toContain('src/t.ts');
  });

  test('transitively follows re-exports', () => {
    const root = seedRepo('re-export');
    writeFileSync(join(root, 'src', 'inner.ts'), 'export const x = 1;\n');
    writeFileSync(join(root, 'src', 'index.ts'), "export { x } from './inner.ts';\n");
    writeFileSync(
      join(root, 'tests', 'foo.test.ts'),
      "import { x } from '../src/index.ts';\n",
    );
    const deps = analyzeTestImports('tests/foo.test.ts', root);
    expect(deps).toContain('src/index.ts');
    expect(deps).toContain('src/inner.ts');
  });

  test('dynamic import() is captured', () => {
    const root = seedRepo('dynamic');
    writeFileSync(join(root, 'src', 'dyn.ts'), 'export const d = 1;\n');
    writeFileSync(
      join(root, 'tests', 'foo.test.ts'),
      "const m = await import('../src/dyn.ts');\n",
    );
    expect(analyzeTestImports('tests/foo.test.ts', root)).toContain('src/dyn.ts');
  });

  test('node:/bun:/npm specifiers ignored', () => {
    const root = seedRepo('externals');
    writeFileSync(
      join(root, 'tests', 'foo.test.ts'),
      "import { test } from 'bun:test';\nimport { join } from 'node:path';\nimport pkg from 'some-pkg';\n",
    );
    expect(analyzeTestImports('tests/foo.test.ts', root)).toEqual([]);
  });
});

// ─── computeTestSelection ───────────────────────────────────────────────

describe('computeTestSelection', () => {
  const tests = ['tests/a.test.ts', 'tests/b.test.ts'];
  const opts = {
    repoRoot: '/dev/null',
    manual: {
      'tests/a.test.ts': ['src/a.ts'],
      'tests/b.test.ts': ['src/b.ts', 'docs/**'],
    },
    globals: ['package.json'],
  };

  test('fallback 1: empty diff → run all', () => {
    const sel = computeTestSelection([], tests, opts);
    expect(sel.reason).toBe('empty-diff');
    expect(sel.selected).toEqual(tests);
  });

  test('fallback 3: global hit → run all', () => {
    const sel = computeTestSelection(['package.json'], tests, opts);
    expect(sel.reason).toContain('global');
    expect(sel.selected).toEqual(tests);
  });

  test('fallback 4: non-empty diff but zero matches → run all', () => {
    const sel = computeTestSelection(['unmapped/path.txt'], tests, opts);
    expect(sel.reason).toBe('no-match-fallback');
    expect(sel.selected).toEqual(tests);
  });

  test('per-test manual hit', () => {
    const sel = computeTestSelection(['src/a.ts'], tests, opts);
    expect(sel.selected).toEqual(['tests/a.test.ts']);
    expect(sel.skipped).toEqual(['tests/b.test.ts']);
    expect(sel.reason).toBe('diff');
  });

  test('per-test glob hit', () => {
    const sel = computeTestSelection(['docs/x.md'], tests, opts);
    expect(sel.selected).toEqual(['tests/b.test.ts']);
  });

  test('multiple test hits', () => {
    const sel = computeTestSelection(['src/a.ts', 'src/b.ts'], tests, opts);
    expect(sel.selected).toEqual(tests);
  });

  test('self-trigger: changing the test file itself', () => {
    const sel = computeTestSelection(['tests/a.test.ts'], tests, opts);
    expect(sel.selected).toEqual(['tests/a.test.ts']);
  });

  test('order independence: globals checked before per-test', () => {
    const sel = computeTestSelection(['src/a.ts', 'package.json'], tests, opts);
    expect(sel.reason).toContain('global');
    expect(sel.selected).toEqual(tests);
  });
});

// ─── detectBaseBranch ───────────────────────────────────────────────────

describe('detectBaseBranch', () => {
  const baseTmp = makeBaseTmp('detect-base-');
  afterAll(() => {
    try { rmSync(baseTmp, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  test('no-base: empty repo with no usable refs returns null', () => {
    const repo = makeEmptyRepo(baseTmp);
    spawnSync('git', ['-C', repo, 'branch', '-m', 'main', 'feature'], { encoding: 'utf8' });
    expect(detectBaseBranch(repo)).toBe(null);
  });

  test('probe order: prefers main when present', () => {
    const repo = makeEmptyRepo(baseTmp); // makeEmptyRepo defaults to main
    expect(detectBaseBranch(repo)).toBe('main');
  });

  test('TOUCHFILES_BASE env override (valid ref)', () => {
    const repo = makeEmptyRepo(baseTmp);
    spawnSync('git', ['-C', repo, 'checkout', '-b', 'feature'], { encoding: 'utf8' });
    expect(detectBaseBranch(repo, { TOUCHFILES_BASE: 'main' })).toBe('main');
  });

  test('TOUCHFILES_BASE env override (invalid ref) returns null', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(detectBaseBranch(repo, { TOUCHFILES_BASE: 'no-such-ref' })).toBe(null);
  });

  test('TOUCHFILES_BASE empty string falls through to probe order', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(detectBaseBranch(repo, { TOUCHFILES_BASE: '' })).toBe('main');
  });
});

const INCLUDE_UNCOMMITTED = { TOUCHFILES_INCLUDE_UNCOMMITTED: '1' };
const UNCOMMITTED_MODE = 'committed+uncommitted';
const UNCOMMITTED = { mode: UNCOMMITTED_MODE } as const;

function fixtureGit(repo: string, ...args: string[]): void {
  const result = spawnSync('git', ['-C', repo, ...args], { env: GIT_ENV, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
}

function commitFixture(repo: string, message: string): void {
  fixtureGit(repo, 'add', '-A');
  fixtureGit(repo, 'commit', '-qm', message);
}

test('only an exact opt-in activates uncommitted diff selection', () => {
  expect(resolveDiffMode({})).toBe('committed');
  for (const value of ['', '0', 'true']) {
    expect(resolveDiffMode({ TOUCHFILES_INCLUDE_UNCOMMITTED: value })).toBe('committed');
  }
  expect(resolveDiffMode(INCLUDE_UNCOMMITTED)).toBe(UNCOMMITTED_MODE);
});

// ─── getChangedFiles ────────────────────────────────────────────────────

describe('getChangedFiles', () => {
  const baseTmp = makeBaseTmp('changed-files-');
  afterAll(() => {
    try { rmSync(baseTmp, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  test('empty diff between same commits', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(getChangedFiles('main', repo)).toEqual([]);
  });

  test('captures additions on a feature branch', () => {
    const repo = makeEmptyRepo(baseTmp);
    spawnSync('git', ['-C', repo, 'checkout', '-b', 'feature'], { encoding: 'utf8' });
    writeFileSync(join(repo, 'foo.txt'), 'hi\n');
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'add foo', '--quiet'], { encoding: 'utf8' });
    const changed = getChangedFiles('main', repo);
    expect(changed).toContain('foo.txt');
  });

  test('rename surfaces both old and new paths', () => {
    const repo = makeEmptyRepo(baseTmp);
    writeFileSync(join(repo, 'old.txt'), 'a\n'.repeat(50));
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'seed', '--quiet'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'checkout', '-b', 'feature'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'mv', 'old.txt', 'new.txt'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'rename', '--quiet'], { encoding: 'utf8' });
    const changed = getChangedFiles('main', repo);
    expect(changed).toContain('old.txt');
    expect(changed).toContain('new.txt');
  });

  test('returns [] when base ref does not exist', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(getChangedFiles('no-such-ref', repo)).toEqual([]);
  });

  test('opt-in includes unstaged edits at the base and fails closed on an invalid ref', () => {
    const repo = makeEmptyRepo(baseTmp);
    writeFileSync(join(repo, 'tracked.txt'), 'before');
    commitFixture(repo, 'seed tracked file');
    writeFileSync(join(repo, 'tracked.txt'), 'after');
    expect(getChangedFiles('main', repo)).toEqual([]);
    expect(getChangedFiles('main', repo, UNCOMMITTED)).toEqual(['tracked.txt']);
    expect(getChangedFiles('no-such-ref', repo, UNCOMMITTED)).toEqual([]);
  });

  test('opt-in includes staged edits and both sides of a staged rename', () => {
    const repo = makeEmptyRepo(baseTmp);
    const original = 'old\tname.txt';
    const renamed = 'new\né.txt';
    writeFileSync(join(repo, original), 'rename me');
    writeFileSync(join(repo, 'tracked.txt'), 'before');
    commitFixture(repo, 'seed files');
    fixtureGit(repo, 'mv', original, renamed);
    writeFileSync(join(repo, 'tracked.txt'), 'after');
    fixtureGit(repo, 'add', 'tracked.txt');
    expect(getChangedFiles('main', repo, UNCOMMITTED)).toEqual([renamed, original, 'tracked.txt']);
  });

  test('opt-in keeps a tracked edit when it moves to the index during collection', () => {
    const repo = makeEmptyRepo(baseTmp);
    const bin = join(repo, '.git', 'test-bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'git'), `#!/bin/sh
if [ "$3" = diff ] && [ "$6" = --cached ]; then
  "$FIXTURE_GIT" "$@" || exit
  exec "$FIXTURE_GIT" -C "$2" add -- tracked.txt
fi
if [ "$3" = --no-optional-locks ] && [ "$4" = status ]; then
  "$FIXTURE_GIT" -C "$2" add -- tracked.txt || exit
fi
exec "$FIXTURE_GIT" "$@"
`, { mode: 0o700 });
    writeFileSync(join(repo, 'tracked.txt'), 'before');
    commitFixture(repo, 'seed tracked file');
    writeFileSync(join(repo, 'tracked.txt'), 'after');
    const result = spawnSync(process.execPath, ['--no-env-file', '-e', `
      const { getChangedFiles } = await import(process.argv[1]);
      console.log(JSON.stringify(getChangedFiles('main', process.argv[2], { mode: 'committed+uncommitted' })));
    `, join(REPO_ROOT, 'tests/helpers/touchfiles.ts'), repo], {
      env: { ...GIT_ENV, FIXTURE_GIT: Bun.which('git')!, PATH: `${bin}:${process.env.PATH}` },
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual(['tracked.txt']);
    expect(spawnSync('git', ['-C', repo, 'diff', '--cached', '--name-only'], { encoding: 'utf8' }).stdout.trim())
      .toBe('tracked.txt');
  });

  test('opt-in sorts and deduplicates all four sources and excludes ignored files', () => {
    const repo = makeEmptyRepo(baseTmp);
    writeFileSync(join(repo, '.gitignore'), '*.ignored\n');
    writeFileSync(join(repo, 'overlap.txt'), 'base');
    commitFixture(repo, 'seed files');
    fixtureGit(repo, 'checkout', '-qb', 'feature');
    writeFileSync(join(repo, 'overlap.txt'), 'committed');
    writeFileSync(join(repo, 'z-committed.txt'), 'committed');
    commitFixture(repo, 'committed changes');
    writeFileSync(join(repo, 'overlap.txt'), 'staged');
    writeFileSync(join(repo, 's-staged.txt'), 'staged');
    fixtureGit(repo, 'add', 'overlap.txt', 's-staged.txt');
    writeFileSync(join(repo, 'overlap.txt'), 'unstaged');
    mkdirSync(join(repo, 'nested'));
    writeFileSync(join(repo, 'nested/é\nfile.txt'), 'untracked');
    writeFileSync(join(repo, 'a-untracked.txt'), 'untracked');
    writeFileSync(join(repo, 'nested/skip.ignored'), 'ignored');
    expect(getChangedFiles('main', repo, UNCOMMITTED)).toEqual([
      'a-untracked.txt', 'nested/é\nfile.txt', 'overlap.txt', 's-staged.txt', 'z-committed.txt',
    ]);
  });
});

// ─── Structural invariants (real repo) ──────────────────────────────────

describe('structural invariants', () => {
  test('I1: every glob in MANUAL/GLOBAL touchfiles matches ≥1 file', () => {
    const allFiles = collectFiles(REPO_ROOT);
    const dangling: string[] = [];
    for (const [testName, globs] of Object.entries(MANUAL_TOUCHFILES)) {
      for (const g of globs) {
        if (!allFiles.some(f => matchGlob(f, g))) {
          dangling.push(`${testName} → ${g}`);
        }
      }
    }
    for (const g of GLOBAL_TOUCHFILES) {
      if (!allFiles.some(f => matchGlob(f, g))) {
        dangling.push(`GLOBAL → ${g}`);
      }
    }
    expect(dangling).toEqual([]);
  });

  test('I2: every tests/*.test.ts (except touchfiles.test.ts) reachable via import graph or MANUAL', () => {
    const tests = listTestFiles(REPO_ROOT);
    const unreachable: string[] = [];
    for (const t of tests) {
      if (t === 'tests/touchfiles.test.ts') continue;
      const tsDeps = analyzeTestImports(t, REPO_ROOT);
      const manualDeps = MANUAL_TOUCHFILES[t] ?? [];
      if (tsDeps.length === 0 && manualDeps.length === 0) {
        unreachable.push(t);
      }
    }
    expect(unreachable).toEqual([]);
  });

  test('I3: every MANUAL_TOUCHFILES key resolves to an existing test file', () => {
    const orphaned: string[] = [];
    for (const key of Object.keys(MANUAL_TOUCHFILES)) {
      const path = join(REPO_ROOT, key);
      if (!existsSync(path)) orphaned.push(key);
    }
    expect(orphaned).toEqual([]);
  });

  // Value: protects=an install-safety.sh edit selects both suites that run it under diff selection;
  //   fails_when=either suite's 'bin/lib/install-safety.sh' manual entry is dropped;
  //   why_new=I1-I3 pass without either entry because both suites stay reachable another way;
  //   seam=none
  test('a bin/lib/install-safety.sh change selects its direct and update suites', () => {
    const sel = computeTestSelection(['bin/lib/install-safety.sh'], listTestFiles(REPO_ROOT));
    expect(sel.reason).toBe('diff');
    expect(sel.selected).toContain('tests/lib-install-safety.test.ts');
    expect(sel.selected).toContain('tests/update.test.ts');
  });

  // Value: protects=a CLAUDE.md release-marker edit runs the release ordering gate, and a docs/installation.md edit
  //   runs update's rollback-guidance lock, under diff selection;
  //   fails_when=release-manifest's 'CLAUDE.md' or update's 'docs/installation.md' manual entry is dropped;
  //   why_new=both suites import helpers, so I1-I3 pass without either entry; release selection covers only VERSION,
  //   CHANGELOG.md and package.json; seam=none; no_claim=selection only; the marker and rollback checks live in those suites
  test('a CLAUDE.md or docs/installation.md change selects the suite that locks it', () => {
    const tests = listTestFiles(REPO_ROOT);
    for (const [file, suite] of [['CLAUDE.md', 'tests/release-manifest.test.ts'], ['docs/installation.md', 'tests/update.test.ts']] as const) {
      const sel = computeTestSelection([file], tests);
      expect([file, sel.reason, sel.selected.includes(suite)]).toEqual([file, 'diff', true]);
    }
  });
});

// ─── Per-skill and release selection (the live map) ─────────────────────

const SPLIT_SUITE_RE = /^tests\/skill-protocols-([a-z-]+)\.test\.ts$/;
const SHARED_SUITE = 'tests/skill-protocols.test.ts';
const RELEASE_INPUTS = ['VERSION', 'CHANGELOG.md', 'package.json'];

/** Tests whose manual deps match `file`. */
function declaredConsumers(file: string): string[] {
  return Object.entries(MANUAL_TOUCHFILES)
    .filter(([, globs]) => globs.some(g => matchGlob(file, g)))
    .map(([t]) => t)
    .sort();
}

/** The skill-path spellings a split suite may use; each names one skill. */
const SKILL_PATH_FORMS = [
  /join\(ROOT, (['"])skills\1, (['"])(?<name>[a-z-]+)\.md\2\)/g,
  /join\(ROOT, (['"])skills\1, (['"])references\2, (['"])(?<name>[a-z-]+)\3, (['"])[a-z0-9-]+\.md\5\)/g,
  /(['"])skills\/(?<name>[a-z-]+)\.md\1/g,
  /(['"])skills\/references\/(?<name>[a-z-]+)\/[a-z0-9-]+\.md\1/g,
  /resolverSkillText\((['"])(?<name>[a-z-]+)\1\)/g,
  /coreText\((['"])(?<name>[a-z-]+)\1\)/g,
  /referenceText\((['"])(?<name>[a-z-]+)\1,\s*(['"])[a-z0-9-]+(?:\.md)?\3\)/g,
];

const SKILL_REF_PATH_FORMS = [
  /join\(ROOT, (['"])skills\1, (['"])references\2, (['"])(?<name>[a-z-]+)\3, (['"])(?<file>[a-z0-9-]+)\.md\5\)/g,
  /(['"])skills\/references\/(?<name>[a-z-]+)\/(?<file>[a-z0-9-]+)\.md\1/g,
  /referenceText\((['"])(?<name>[a-z-]+)\1,\s*(['"])(?<file>[a-z0-9-]+)(?:\.md)?\3\)/g,
];

/** Skill reference files a split suite reads, from the path forms the suites use. */
function namedSkillRefs(source: string): string[] {
  const paths = new Set<string>();
  for (const form of SKILL_REF_PATH_FORMS) {
    for (const m of source.matchAll(form)) {
      paths.add(`skills/references/${m.groups!.name!}/${m.groups!.file!}.md`);
    }
  }
  return [...paths].sort();
}

/** Skill names a split suite reads, from the path forms the suites use. */
function namedSkills(source: string): string[] {
  const names = new Set<string>();
  for (const form of SKILL_PATH_FORMS) for (const m of source.matchAll(form)) names.add(m.groups!.name!);
  return [...names].sort();
}

/**
 * Skill references outside SKILL_PATH_FORMS: a `skills` path segment
 * (`'skills'`, `"skills/" + name`, a template literal, a directory listing) or
 * resolverSkillText/coreText/referenceText with a computed argument. Each can
 * read a skill the suite does not declare.
 */
function computedSkillReads(source: string): string[] {
  let rest = source;
  for (const form of SKILL_PATH_FORMS) rest = rest.replace(form, '');
  const hits = [...rest.matchAll(/(['"`])skills(?:\1|\/)|(?:resolverSkillText|coreText|referenceText)\(/g)];
  return hits.map(m => rest.slice(Math.max(0, m.index! - 30), m.index! + 30).replace(/\s+/g, ' '));
}

describe('per-skill selection', () => {
  const tests = listTestFiles(REPO_ROOT);
  const splitSuites = tests.filter(t => SPLIT_SUITE_RE.test(t));
  const sharedRule = declaredConsumers('skills/__any__.md');

  test('the shared-rule suites are the ones that read every skill', () => {
    expect(sharedRule).toContain(SHARED_SUITE);
    expect(MANUAL_TOUCHFILES[SHARED_SUITE]).toContain('skills/**');
    for (const t of splitSuites) expect(sharedRule).not.toContain(t);
  });

  // Value: protects=the split's point — one skill's change runs only its own suites plus the shared rules;
  //   fails_when=a split suite reads (or declares) another skill, or a skill change falls back to the whole suite;
  //   why_new=the monolith selected all 612 protocol tests for any skill edit; seam=none
  test('a change to one skill file selects only that skill\'s suites and the shared-rule suites', () => {
    const importsByTest = new Map(tests.map(t => [t, analyzeTestImports(t, REPO_ROOT)]));
    for (const name of EXPECTED_SETUP_SKILLS) {
      const file = `skills/${name}.md`;
      const sel = computeTestSelection([file], tests);
      expect([name, sel.reason]).toEqual([name, 'diff']);
      // A suite that imports the skill as text (init-bin reads gstack-extend-init.md) is that skill's suite too.
      const importers = tests.filter(t => importsByTest.get(t)!.includes(file));
      expect([name, sel.selected]).toEqual([name, [...new Set([...declaredConsumers(file), ...importers])].sort()]);
      for (const t of sharedRule) expect([name, sel.selected]).toEqual([name, expect.arrayContaining([t])]);
      const otherSkillSuites = sel.selected.filter(t => SPLIT_SUITE_RE.test(t) && !MANUAL_TOUCHFILES[t]!.includes(file));
      expect([name, otherSkillSuites]).toEqual([name, []]);
      const own = `tests/skill-protocols-${name}.test.ts`;
      if (splitSuites.includes(own)) expect([name, sel.selected]).toEqual([name, expect.arrayContaining([own])]);
    }
    // The acceptance case, spelled out.
    const roadmap = computeTestSelection(['skills/roadmap.md'], tests).selected.filter(t => t.startsWith('tests/skill-protocols'));
    expect(roadmap).toEqual(['tests/skill-protocols-project-spec.test.ts', 'tests/skill-protocols-roadmap.test.ts', SHARED_SUITE]);
  });

  test('the read lint names literal skill paths and flags every computed one', () => {
    const literal = [
      "join(ROOT, 'skills', 'roadmap.md')",
      'join(ROOT, "skills", "implement.md")',
      "read('skills/pair-review.md')",
      'read("skills/full-review.md")',
      "resolverSkillText('ship-and-land')",
    ].join(';\n');
    expect(namedSkills(literal)).toEqual(['full-review', 'implement', 'pair-review', 'roadmap', 'ship-and-land']);
    expect(computedSkillReads(literal)).toEqual([]);
    for (const computed of [
      "readdirSync(join(ROOT, 'skills'))",
      'join(ROOT, "skills", file)',
      "join(ROOT, 'skills', `${name}.md`)",
      "'skills/' + name + '.md'",
      'readFileSync(`skills/${name}.md`)',
      'resolverSkillText(name)',
    ]) expect([computed, computedSkillReads(computed).length]).toEqual([computed, 1]);
  });

  test('the read lint recognizes literal reference paths in every supported form', () => {
    for (const source of [
      "join(ROOT, 'skills', 'references', 'review-and-prep', 'conditional-workflow-metrics.md')",
      "read('skills/references/review-and-prep/conditional-workflow-metrics.md')",
      "referenceText('review-and-prep', 'conditional-workflow-metrics')",
    ]) {
      expect(namedSkills(source), source).toEqual(['review-and-prep']);
      expect(namedSkillRefs(source), source).toEqual([
        'skills/references/review-and-prep/conditional-workflow-metrics.md',
      ]);
      expect(computedSkillReads(source), source).toEqual([]);
    }
  });

  test('each split suite declares exactly the skill files it names, and none reads a skill by a computed path', () => {
    const problems: string[] = [];
    for (const t of [...splitSuites, SHARED_SUITE]) {
      const source = readFileSync(join(REPO_ROOT, t), 'utf8');
      const declared = (MANUAL_TOUCHFILES[t] ?? []).filter(g => g.startsWith('skills/'));
      if (t === SHARED_SUITE) {
        if (!declared.includes('skills/**')) problems.push(`${t}: must declare skills/**`);
        continue;
      }
      for (const hit of computedSkillReads(source)) problems.push(`${t}: reads a skill through a computed path (…${hit}…); name the file, or move the test to ${SHARED_SUITE}`);
      const named = [...namedSkills(source).map(n => `skills/${n}.md`), ...namedSkillRefs(source)];
      const missing = named.filter(f => !declared.some(g => matchGlob(f, g)));
      const stale = declared.filter(g => !named.some(f => matchGlob(f, g)));
      if (missing.length) problems.push(`${t}: reads ${missing.join(', ')} without declaring it`);
      if (stale.length) problems.push(`${t}: declares ${stale.join(', ')} but never names it`);
    }
    expect(problems).toEqual([]);
  });
});

// ─── Skill-only selection (Track 52A) ───────────────────────────────────

// pregate's literal scan (lib/pregate/import-graph.ts: QUOTED, JOIN and the join() branch of referencesIn) reads a
// quoted repo path, or the quoted segments of a join() call with no nested parentheses, as a dependency of the file
// that names it. The lint mirrors those readings for skill files; it does not import them. The samples below are
// built with an interpolated name so the lint's own source names no skill path.
const PREGATE_QUOTED = /['"`]((?:\.\.?\/)*[A-Za-z0-9_@][A-Za-z0-9_./@()[\]+-]*)['"`]/g;
const PREGATE_JOIN = /\bjoin\(([^()]*)\)/g;

/** The skill files `source` (a test-tree file at `rel`) names the way pregate's literal scan reads them. */
function pregateSkillReads(rel: string, source: string, skillFiles: ReadonlySet<string>): string[] {
  const resolveRef = (ref: string): string | null => {
    const target = posix.normalize(/^\.\.?(?:\/|$)/.test(ref) ? posix.join(posix.dirname(rel), ref) : ref);
    return skillFiles.has(target) ? target : null;
  };
  const hits = new Set<string>();
  for (const m of source.matchAll(PREGATE_QUOTED)) {
    const target = resolveRef(m[1]!);
    if (target) hits.add(target);
  }
  for (const m of source.matchAll(PREGATE_JOIN)) {
    const segments = [...m[1]!.matchAll(/['"`]([^'"`]+)['"`]/g)].map(segment => segment[1]!);
    if (segments.length < 2) continue;
    const joined = segments.join('/');
    const target = resolveRef(joined) ?? resolveRef('./' + joined);
    if (target) hits.add(target);
  }
  return [...hits].sort();
}

/** A test file and the files under tests/ it imports, transitively. */
function testTreeClosure(testFile: string): string[] {
  return [testFile, ...analyzeTestImports(testFile, REPO_ROOT).filter(f => f.startsWith('tests/'))];
}

describe('skill-only selection', () => {
  const tests = listTestFiles(REPO_ROOT);
  const suite = (name: string) => `tests/${name}.test.ts`;
  const skillFiles = new Set(EXPECTED_SETUP_SKILLS.map(name => `skills/${name}.md`));

  // Value: protects=a skill edit stops selecting the installer and telemetry mechanics suites while the real-skill
  //   content rules and the shared protocol rules still run for it;
  //   fails_when='skills/**' returns to the setup-hosts or telemetry entry, the content suite loses its entry, or a
  //   skill other than full-review selects telemetry;
  //   why_new=the per-skill test compares the selection with the map itself, so it passes with either entry; seam=none;
  //   no_claim=wall time or pipeline saving (selection only)
  test('a skill-only edit selects the content, protocol and compliance suites and not the mechanics suites', () => {
    for (const name of EXPECTED_SETUP_SKILLS) {
      const sel = computeTestSelection([`skills/${name}.md`], tests);
      expect([name, sel.reason]).toEqual([name, 'diff']);
      for (const wanted of ['skill-content', 'skill-protocols', 'audit-compliance']) {
        expect([name, wanted, sel.selected.includes(suite(wanted))]).toEqual([name, wanted, true]);
      }
      expect([name, sel.selected.includes(suite('setup-hosts'))]).toEqual([name, false]);
      expect([name, sel.selected.includes(suite('telemetry'))]).toEqual([name, name === 'full-review']);
    }
  });

  // Value: protects=the installer and telemetry suites still run for the inputs they exercise, so dropping the skill
  //   entry did not drop their other triggers;
  //   fails_when=a setup, install-safety, installation-guide or telemetry-wrapper edit stops selecting the suite that runs it;
  //   why_new=the skill-only test proves what is skipped, not what still runs; seam=none
  test('the mechanics suites still run for setup, the installer helper, the installation guide and the telemetry wrapper', () => {
    const selected = (file: string) => computeTestSelection([file], tests);
    for (const [file, wanted] of [
      ['setup', ['setup-hosts', 'telemetry', 'skill-content']],
      ['docs/installation.md', ['setup-hosts']],
      ['bin/lib/install-safety.sh', ['setup-hosts']],
      ['bin/gstack-extend-telemetry', ['telemetry', 'skill-content']],
    ] as const) {
      const sel = selected(file);
      expect([file, sel.reason]).toEqual([file, 'diff']);
      for (const name of wanted) expect([file, name, sel.selected.includes(suite(name))]).toEqual([file, name, true]);
    }
  });

  // Value: protects=pregate's literal scan sees no repo skill path in the installer suite or its helpers, and only
  //   full-review in the telemetry suite or its helpers, so a pregate run narrows as `bun run test` does;
  //   fails_when=someone writes a skill path literal or a join() of a skill name back into either suite or a helper they
  //   import, or the content suite stops declaring skills/**;
  //   why_new=the map entries alone leave pregate wide: its scan unions its own readings with the map; seam=none;
  //   no_claim=upstream scan behavior beyond QUOTED and join() (the real pregate runs are in the acceptance record)
  test('pregate\'s literal scan finds no repo skill path in the mechanics suites', () => {
    // Positive controls: the lint reads what pregate reads, and skips what it skips.
    const name = 'roadmap';
    const read = (source: string, rel = 'tests/x.test.ts') => pregateSkillReads(rel, source, skillFiles);
    const target = `skills/${name}.md`;
    for (const sample of [
      `join(root, 'skills', '${name}.md')`,
      `join(other, "skills", "${name}.md")`,
      `read('skills/${name}.md')`,
      `read("../skills/${name}.md")`,
      "read(`skills/" + name + ".md`)",
      `join('..', 'skills', '${name}.md')`,
    ]) expect([sample, read(sample)]).toEqual([sample, [target]]);
    for (const sample of [
      "join(root, 'skills', `${name}.md`)",
      `join(realpathSync(ROOT), 'skills', '${name}.md')`,
      `const dir = join(home, '.claude', 'skills')`,
      `join(home, 'dotfiles', 'skills', 'absent.md')`,
    ]) expect([sample, read(sample)]).toEqual([sample, []]);

    const installer = suite('setup-hosts');
    const telemetry = suite('telemetry');
    const offenders = (root: string) => Object.fromEntries(testTreeClosure(root)
      .map(rel => [rel, pregateSkillReads(rel, readFileSync(join(REPO_ROOT, rel), 'utf8'), skillFiles)] as const)
      .filter(([, hits]) => hits.length > 0));
    expect(offenders(installer)).toEqual({});
    // telemetry.test.ts names the canonical block source, and nothing else. The path is computed here so this file
    // gains no pregate edge to it.
    const canonical = `skills/${'full-review'}.md`;
    expect(offenders(telemetry)).toEqual({ [telemetry]: [canonical] });
    expect(MANUAL_TOUCHFILES[telemetry]).toContain(canonical);
    expect(MANUAL_TOUCHFILES[telemetry]).not.toContain('skills/**');
    expect(MANUAL_TOUCHFILES[installer]).not.toContain('skills/**');
    // The content suite reads every skill, so it declares them all.
    expect(MANUAL_TOUCHFILES[suite('skill-content')]).toContain('skills/**');
  });

  // Value: protects=the conservative full-suite fallbacks on the live map: an empty diff, an unmapped path and a
  //   global input beside a skill edit each select every test;
  //   fails_when=narrowing a skill edit makes any of them select fewer tests;
  //   why_new=the fixture-map tests above run the same rules on a toy map; this runs them on the real one; seam=none
  test('the full-suite fallbacks still select every test on the live map', () => {
    const edited = `skills/${EXPECTED_SETUP_SKILLS[0]}.md`;
    const cases: Array<[string[], string]> = [
      [[], 'empty-diff'],
      [['unmapped/path.txt'], 'no-match-fallback'],
      [[edited, 'tsconfig.json'], 'global'],
    ];
    for (const [diff, reason] of cases) {
      const sel = computeTestSelection(diff, tests);
      expect([diff, sel.reason.startsWith(reason), sel.selected]).toEqual([diff, true, tests]);
      expect([diff, sel.skipped]).toEqual([diff, []]);
    }
  });

  // Value: protects=the acceptance record keeps its statement: the new suite, the three runs this Track does not
  //   change, and no end-to-end saving claim;
  //   fails_when=the record drops the new suite's name, one of the unchanged runs, or the no-saving statement;
  //   why_new=nothing else reads the record; seam=none;
  //   no_claim=the record's numbers or file lists, which are point-in-time and not locked
  test('the acceptance record names the new suite, the three unchanged runs and no end-to-end saving', () => {
    const record = readFileSync(join(REPO_ROOT, 'docs/acceptance/skill-test-selection.md'), 'utf8').replace(/\s+/g, ' ');
    for (const statement of [
      'tests/skill-content.test.ts',
      "the review's external full-suite run",
      "the narrowed pregate's preflight-only run",
      "the release stage's single `EVALS_ALL=1 bun run test`",
      'no end-to-end pipeline saving',
    ]) expect(record).toContain(statement);
  });
});

describe('release selection', () => {
  const tests = listTestFiles(REPO_ROOT);

  // Value: protects=a release commit runs the checks its three files can break, not the whole suite;
  //   fails_when=VERSION, CHANGELOG.md or a version-only package.json change becomes global again, or the release check loses its inputs;
  //   why_new=#162's release commit ran all 3,950 tests because package.json was global; seam=none
  test('a version-only release commit selects only the release and manifest checks', () => {
    const sel = computeTestSelection(RELEASE_INPUTS, tests, { packageJsonVersionOnly: true });
    expect(sel.reason).toBe('diff');
    const releaseChecks = [...new Set(RELEASE_INPUTS.flatMap(declaredConsumers))].sort();
    expect(sel.selected).toEqual(releaseChecks);
    expect(sel.selected).toContain('tests/release-manifest.test.ts');
    expect(sel.selected.filter(t => t.startsWith('tests/skill-protocols'))).toEqual([]);
    expect(sel.skipped.length).toBeGreaterThan(sel.selected.length);
    for (const input of RELEASE_INPUTS) expect(MANUAL_TOUCHFILES['tests/release-manifest.test.ts']).toContain(input);
  });

  test('a package.json dependency or script change still selects everything', () => {
    const sel = computeTestSelection(RELEASE_INPUTS, tests);
    expect(sel.reason).toBe('global: package.json matches package.json');
    expect(sel.selected).toEqual(tests);
    // Only package.json narrows; the lockfile and tsconfig stay global either way.
    expect(computeTestSelection(['bun.lock'], tests, { packageJsonVersionOnly: true }).reason).toStartWith('global');
  });
});

describe('pregate dependencies', () => {
  test('the sync keeps a no-lane-needed [] entry and replaces every other edge from the map', () => {
    const current = JSON.stringify({ runner: 'x {files}', dependencies: { 'docs/notes/**': [], 'stale/glob': ['tests/gone.test.ts'] } });
    const deps = JSON.parse(syncedPregateConfig(current)).dependencies as Record<string, string[]>;
    expect(deps['docs/notes/**']).toEqual([]);
    expect(deps['stale/glob']).toBeUndefined();
    expect(deps['skills/roadmap.md']).toEqual(pregateDependencies()['skills/roadmap.md']);
    expect(Object.keys(deps)).toEqual([...Object.keys(deps)].sort());
  });

  test(`${PREGATE_CONFIG} dependencies are MANUAL_TOUCHFILES inverted`, () => {
    const current = readFileSync(join(REPO_ROOT, PREGATE_CONFIG), 'utf8');
    // Out of date: run `bun scripts/sync-pregate-deps.ts`.
    expect(current).toBe(syncedPregateConfig(current));
    const deps = pregateDependencies();
    for (const [testFile, globs] of Object.entries(MANUAL_TOUCHFILES)) {
      for (const g of globs) expect(deps[g]).toContain(testFile);
    }
    expect(deps['skills/roadmap.md']).toEqual(declaredConsumers('skills/roadmap.md').filter(t => MANUAL_TOUCHFILES[t]!.includes('skills/roadmap.md')));
  });

  // Value: protects=an owned glob listed as [] stays filled from the map; a non-array value and a missing dependencies key are ignored;
  //   fails_when=sync copies [] over a mapped glob, keeps a non-array previous value, or drops the map when dependencies is absent;
  //   why_new=the existing pregate test only keeps an unowned [] and drops a stale non-empty list; seam=none;
  //   no_claim=the CLI exit code and whether the file is written (syncedPregateConfig text only).
  test('an owned empty glob stays filled from the map, and a non-array or missing dependencies key is ignored', () => {
    const owned = 'skills/roadmap.md';
    const kept = 'docs/notes/**';
    const map = pregateDependencies();
    expect(map[owned]!.length).toBeGreaterThan(0);
    const deps: Record<string, string[]> = { ...map, [kept]: [] };
    const sorted = Object.fromEntries(Object.keys(deps).sort().map(glob => [glob, deps[glob]!]));
    const merged = JSON.stringify({ runner: 'x {files}', dependencies: sorted }, null, 2) + '\n';
    const withPrevious = JSON.stringify({
      runner: 'x {files}',
      dependencies: { [owned]: [], [kept]: [], 'not-a-list': 'nope', 'also-bad': { a: 1 }, 'null-bad': null },
    });
    expect(syncedPregateConfig(withPrevious)).toBe(merged);
    const mapOnly = JSON.stringify({ runner: 'x', dependencies: map }, null, 2) + '\n';
    expect(syncedPregateConfig(JSON.stringify({ runner: 'x' }))).toBe(mapOnly);
    expect(syncedPregateConfig(JSON.stringify({ runner: 'x', dependencies: null }))).toBe(mapOnly);
  });

  // Value: protects=--check exits 1 and writes nothing when regenerated text differs, exits 0 when it matches, and a normal run writes only when the text changes;
  //   fails_when=--check rewrites the file or exits 0 while stale, or a normal run writes when the text is already current;
  //   why_new=the unit comparison never spawns the CLI, so the exit status and the write guard stay untested; seam=none;
  //   no_claim=which dependency edges are correct (syncedPregateConfig is the text oracle).
  test('the sync CLI --check exits without writing, and a normal run writes only when the text changes', () => {
    const checkout = join(REPO_ROOT, PREGATE_CONFIG);
    const checkoutBefore = readFileSync(checkout, 'utf8');
    const base = makeBaseTmp('pregate-sync-');
    try {
      // The CLI roots itself at the script file, so the copy's repo is this temp tree.
      const root = join(base, 'repo');
      mkdirSync(join(root, 'scripts'), { recursive: true });
      mkdirSync(join(root, 'tests/helpers'), { recursive: true });
      mkdirSync(join(root, '.gstack'), { recursive: true });
      const script = join(root, 'scripts/sync-pregate-deps.ts');
      copyFileSync(join(REPO_ROOT, 'scripts/sync-pregate-deps.ts'), script);
      copyFileSync(join(REPO_ROOT, 'tests/helpers/touchfiles.ts'), join(root, 'tests/helpers/touchfiles.ts'));
      const config = join(root, PREGATE_CONFIG);
      const stale = JSON.stringify({
        runner: 'keep',
        dependencies: { 'docs/notes/**': [], 'skills/roadmap.md': [], 'stale/glob': ['tests/gone.test.ts'] },
      }, null, 2) + '\n';
      writeFileSync(config, stale);
      const run = (args: string[]) => spawnSync(
        'bun',
        ['--no-env-file', '--no-install', '--config=/dev/null', script, ...args],
        { encoding: 'utf8', cwd: root },
      );

      const check = run(['--check']);
      expect(check.status).toBe(1);
      expect(check.stdout).toBe('');
      expect(check.stderr).toBe(`${PREGATE_CONFIG} is out of date; run: bun scripts/sync-pregate-deps.ts\n`);
      expect(readFileSync(config, 'utf8')).toBe(stale);

      const wrote = run([]);
      const next = syncedPregateConfig(stale);
      expect(wrote.status).toBe(0);
      expect(wrote.stderr).toBe('');
      expect(readFileSync(config, 'utf8')).toBe(next);
      expect(wrote.stdout).toBe(`${PREGATE_CONFIG}: ${Object.keys(JSON.parse(next).dependencies).length} dependency globs\n`);

      const frozen = new Date('2020-01-01T00:00:00.000Z');
      utimesSync(config, frozen, frozen);
      const same = run([]);
      expect(same.status).toBe(0);
      expect(same.stderr).toBe('');
      expect(same.stdout).toBe(wrote.stdout);
      expect(readFileSync(config, 'utf8')).toBe(next);
      expect(statSync(config).mtimeMs).toBe(frozen.getTime());

      const fresh = run(['--check']);
      expect(fresh.status).toBe(0);
      expect(fresh.stdout).toBe('');
      expect(fresh.stderr).toBe('');
      expect(readFileSync(config, 'utf8')).toBe(next);
      expect(statSync(config).mtimeMs).toBe(frozen.getTime());
    } finally {
      if (readFileSync(checkout, 'utf8') !== checkoutBefore) writeFileSync(checkout, checkoutBefore);
      rmSync(base, { recursive: true, force: true });
    }
  });
});

// ─── Wrapper E2E (planWrapperAction in fixture repos) ───────────────────

describe('wrapper E2E', () => {
  const baseTmp = makeBaseTmp('wrapper-e2e-');
  afterAll(() => {
    try { rmSync(baseTmp, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  test('S1 happy: changed src file selects only its dependent test', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedMinimalProject(repo);
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'seed', '--quiet'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'checkout', '-b', 'feature'], { encoding: 'utf8' });
    writeFileSync(join(repo, 'src/a.ts'), 'export const a = 99;\n');
    spawnSync('git', ['-C', repo, 'commit', '-am', 'edit a', '--quiet'], { encoding: 'utf8' });
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('select');
    if (action.kind === 'select') {
      expect(action.selected).toEqual(['tests/a.test.ts']);
    }
  });

  test('S2 EVALS_ALL=1 bypass: returns all', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedMinimalProject(repo);
    const action = planWrapperAction({ argv: [], env: { EVALS_ALL: '1' }, cwd: repo });
    expect(action.kind).toBe('all');
    if (action.kind === 'all') expect(action.reason).toBe('evals_all');
  });

  test('S3 empty-diff: HEAD == base → fallback 1', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedMinimalProject(repo);
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '--amend', '--no-edit', '--quiet'], { encoding: 'utf8' });
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('all');
    if (action.kind === 'all') expect(action.reason).toBe('empty-diff');
  });

  test('S4 no-base: no main/master ref → fallback 2', () => {
    const repo = makeEmptyRepo(baseTmp);
    spawnSync('git', ['-C', repo, 'branch', '-m', 'main', 'feature'], { encoding: 'utf8' });
    seedMinimalProject(repo);
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('all');
    if (action.kind === 'all') expect(action.reason).toBe('no-base');
  });

  test('S5 global: changed file matches GLOBAL → fallback 3', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedMinimalProject(repo);
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'seed', '--quiet'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'checkout', '-b', 'feature'], { encoding: 'utf8' });
    writeFileSync(join(repo, 'package.json'), '{"version":"9"}\n');
    spawnSync('git', ['-C', repo, 'commit', '-am', 'bump', '--quiet'], { encoding: 'utf8' });
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('all');
    if (action.kind === 'all') expect(action.reason).toBe('global');
  });

  test('S6 args-passthrough: argv > 0 → bypass selection', () => {
    const repo = makeEmptyRepo(baseTmp);
    const action = planWrapperAction({ argv: ['--watch', 'foo.test.ts'], env: {}, cwd: repo });
    expect(action.kind).toBe('argv');
    if (action.kind === 'argv') expect(action.args).toEqual(['--watch', 'foo.test.ts']);
  });

  test('S7 rename: src file renamed → both old/new in change set, dependent test selected', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedMinimalProject(repo);
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'seed', '--quiet'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'checkout', '-b', 'feature'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'mv', 'src/a.ts', 'src/renamed.ts'], { encoding: 'utf8' });
    // The test follows the rename — same realistic refactor pattern.
    writeFileSync(join(repo, 'tests/a.test.ts'), "import { a } from '../src/renamed.ts';\n");
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'rename', '--quiet'], { encoding: 'utf8' });
    const changed = getChangedFiles('main', repo);
    expect(changed).toContain('src/a.ts');
    expect(changed).toContain('src/renamed.ts');
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('select');
    if (action.kind === 'select') {
      expect(action.selected).toContain('tests/a.test.ts');
    }
  });

  /** A seeded fixture on a `feature` branch whose last commit writes `files`. */
  function featureRepo(seed: Record<string, string>, files: Record<string, string>): string {
    const repo = makeEmptyRepo(baseTmp);
    seedMinimalProject(repo);
    for (const [path, body] of Object.entries(seed)) {
      mkdirSync(join(repo, path, '..'), { recursive: true });
      writeFileSync(join(repo, path), body);
    }
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-m', 'seed', '--quiet'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'checkout', '-q', '-b', 'feature'], { encoding: 'utf8' });
    for (const [path, body] of Object.entries(files)) writeFileSync(join(repo, path), body);
    spawnSync('git', ['-C', repo, 'commit', '-qam', 'change'], { encoding: 'utf8' });
    return repo;
  }
  const RELEASE_SEED = {
    VERSION: '1.2.3.0\n',
    'CHANGELOG.md': '# Changelog\n\n## [1.2.3.0] - 2026-01-01\n\n- old\n',
    'tests/release-manifest.test.ts': '\n',
  };

  test('S8 version-only release commit: selects the release check, not the suite', () => {
    const repo = featureRepo(RELEASE_SEED, {
      VERSION: '1.2.4.0\n',
      'CHANGELOG.md': '# Changelog\n\n## [1.2.4.0] - 2026-01-02\n\n- new\n\n## [1.2.3.0] - 2026-01-01\n\n- old\n',
      'package.json': '{\n  "name": "fixture",\n  "version": "1.2.4"\n}\n',
    });
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('select');
    if (action.kind === 'select') expect(action.selected).toEqual(['tests/release-manifest.test.ts']);
    expect(action.report.notes).toContain('package.json: only its version field changed, so it is not a global input');
    expect(action.report.ran).toEqual([{ file: 'tests/release-manifest.test.ts', why: 'CHANGELOG.md (declared CHANGELOG.md); VERSION (declared VERSION); package.json (declared package.json)' }]);
    expect(action.report.skipped.map(e => e.file)).toEqual(['tests/a.test.ts', 'tests/b.test.ts']);
  });

  test('S9 package.json dependency change: still runs everything', () => {
    const repo = featureRepo(RELEASE_SEED, {
      'package.json': '{"name":"fixture","version":"0","devDependencies":{"left-pad":"1.0.0"}}\n',
    });
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('all');
    if (action.kind === 'all') expect(action.reason).toBe('global');
    expect(action.report.notes).toContain('package.json: more than its version field changed, so it is a global input');
    expect(action.report.ran.map(e => e.file)).toEqual(['tests/a.test.ts', 'tests/b.test.ts', 'tests/release-manifest.test.ts']);
    expect(action.report.skipped).toEqual([]);
  });

  test('S10 one skill file: selects its suite and the shared rules, not another skill\'s suite', () => {
    const repo = featureRepo({
      'skills/roadmap.md': 'roadmap\n',
      'skills/pair-review.md': 'pair\n',
      'tests/skill-protocols.test.ts': '\n',
      'tests/skill-protocols-roadmap.test.ts': '\n',
      'tests/skill-protocols-pair-review.test.ts': '\n',
    }, { 'skills/roadmap.md': 'roadmap, edited\n' });
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('select');
    if (action.kind === 'select') expect(action.selected).toEqual(['tests/skill-protocols-roadmap.test.ts', 'tests/skill-protocols.test.ts']);
    expect(action.report.ran).toEqual([
      { file: 'tests/skill-protocols-roadmap.test.ts', why: 'skills/roadmap.md (declared skills/roadmap.md)' },
      { file: 'tests/skill-protocols.test.ts', why: 'skills/roadmap.md (declared skills/**)' },
    ]);
    expect(action.report.skipped.map(e => e.file)).toContain('tests/skill-protocols-pair-review.test.ts');
  });

  test('S11 a caller-chosen file list is reported against the diff selection', () => {
    const repo = featureRepo({}, { 'src/a.ts': 'export const a = 3;\n', 'src/b.ts': 'export const b = 4;\n' });
    const partial = planWrapperAction({ argv: ['tests/a.test.ts'], env: {}, cwd: repo });
    expect(partial.kind).toBe('argv');
    expect(partial.report.ran).toEqual([{ file: 'tests/a.test.ts', why: 'requested by the caller' }]);
    expect(partial.report.skipped).toEqual([{ file: 'tests/b.test.ts', why: 'not requested by the caller; the diff selects it: src/b.ts (import)' }]);
    expect(partial.report.notes).toContain('1 file(s) the diff selects were not requested');
    const full = planWrapperAction({ argv: ['./tests/a.test.ts', 'tests/b.test.ts'], env: {}, cwd: repo });
    expect(full.report.notes).toContain('the request covers the diff selection');
    // Flags or filters are passed through without a file-by-file report.
    const filtered = planWrapperAction({ argv: ['--bail', 'tests/a.test.ts'], env: {}, cwd: repo });
    expect(filtered.report.ran).toEqual([]);
    expect(filtered.report.notes[0]).toContain('not only test file paths');
  });

  // Value: protects=an unmapped change is reported as mode all with one shared reason, not a select report whose why strings are empty;
  //   fails_when=planWrapperAction treats no-match-fallback as a diff selection and emits blank hit reasons;
  //   why_new=computeTestSelection covers the no-match reason, but not the wrapper report mode or its lines; seam=none;
  //   no_claim=a caller file list on that same diff (bare run only).
  test('S12 an unmapped change runs every test with one reason, not a select report of empty whys', () => {
    const repo = featureRepo({ 'notes/stray.txt': 'old\n' }, { 'notes/stray.txt': 'new\n' });
    const action = planWrapperAction({ argv: [], env: {}, cwd: repo });
    expect(action.kind).toBe('all');
    if (action.kind === 'all') expect(action.reason).toBe('no-match-fallback');
    expect(action.report.mode).toBe('all');
    expect(action.report.skipped).toEqual([]);
    expect(action.report.ran).toEqual([
      { file: 'tests/a.test.ts', why: 'no test depends on the changed files, so every test runs' },
      { file: 'tests/b.test.ts', why: 'no test depends on the changed files, so every test runs' },
    ]);
    expect(reportLines(action.report)).toEqual([
      'base main; mode committed; 1 changed file(s): notes/stray.txt',
      'ran all 2 test file(s): no test depends on the changed files, so every test runs',
    ]);
  });

  // Value: protects=a partial file list says the diff would run every test for an empty, global, or no-match diff, and does not call omitted files diff hits;
  //   fails_when=those runs drop the run-all note or mark a skipped file as selected by the diff;
  //   why_new=S11 only covers a real diff hit the caller left out; seam=none;
  //   no_claim=the bare-run mode-all report for an unmapped change (caller file list only).
  test('S13 a caller file list says when the diff would run every test, and does not call omitted files diff hits', () => {
    const requested = [{ file: 'tests/a.test.ts', why: 'requested by the caller' }];
    const omitted = { file: 'tests/b.test.ts', why: 'not requested by the caller' };

    const empty = makeEmptyRepo(baseTmp);
    seedMinimalProject(empty);
    spawnSync('git', ['-C', empty, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', empty, 'commit', '--amend', '--no-edit', '--quiet'], { encoding: 'utf8' });
    const emptyAction = planWrapperAction({ argv: ['tests/a.test.ts'], env: {}, cwd: empty });
    expect(emptyAction.kind).toBe('argv');
    if (emptyAction.kind === 'argv') expect(emptyAction.args).toEqual(['tests/a.test.ts']);
    expect(emptyAction.report.mode).toBe('argv');
    expect(emptyAction.report.ran).toEqual(requested);
    expect(emptyAction.report.skipped).toEqual([omitted]);
    expect(emptyAction.report.notes).toEqual(['the diff selection would run every test file (empty-diff)']);

    const globalRepo = featureRepo(RELEASE_SEED, {
      'package.json': '{"name":"fixture","version":"0","devDependencies":{"left-pad":"1.0.0"}}\n',
    });
    const globalAction = planWrapperAction({ argv: ['tests/a.test.ts'], env: {}, cwd: globalRepo });
    expect(globalAction.kind).toBe('argv');
    expect(globalAction.report.mode).toBe('argv');
    expect(globalAction.report.ran).toEqual(requested);
    expect(globalAction.report.skipped).toEqual([
      omitted,
      { file: 'tests/release-manifest.test.ts', why: 'not requested by the caller' },
    ]);
    expect(globalAction.report.notes).toEqual([
      'package.json: more than its version field changed, so it is a global input',
      'the diff selection would run every test file (global: package.json matches package.json)',
    ]);

    const unmatched = featureRepo({ 'notes/stray.txt': 'old\n' }, { 'notes/stray.txt': 'new\n' });
    const unmatchedAction = planWrapperAction({ argv: ['tests/a.test.ts'], env: {}, cwd: unmatched });
    expect(unmatchedAction.kind).toBe('argv');
    expect(unmatchedAction.report.mode).toBe('argv');
    expect(unmatchedAction.report.ran).toEqual(requested);
    expect(unmatchedAction.report.skipped).toEqual([omitted]);
    expect(unmatchedAction.report.notes).toEqual(['the diff selection would run every test file (no-match-fallback)']);
  });
});

describe('selection report', () => {
  const baseTmp = makeBaseTmp('selection-report-');
  afterAll(() => {
    try { rmSync(baseTmp, { recursive: true, force: true }); } catch { /* ignore */ }
  });
  const sample = {
    schema: REPORT_SCHEMA,
    mode: 'select' as const,
    reason: 'diff',
    base: 'origin/main',
    changed: ['skills/roadmap.md'],
    notes: [],
    total: 3,
    ran: [{ file: 'tests/a.test.ts', why: 'skills/roadmap.md (declared skills/**)' }],
    skipped: [
      { file: 'tests/b.test.ts', why: 'no changed file is a dependency' },
      { file: 'tests/c.test.ts', why: 'no changed file is a dependency' },
    ],
  };

  test('stderr lines name every file that ran and every file skipped, with the reason', () => {
    expect(reportLines(sample)).toEqual([
      'base origin/main; 1 changed file(s): skills/roadmap.md',
      'ran tests/a.test.ts: skills/roadmap.md (declared skills/**)',
      'skipped 2 (no changed file is a dependency): tests/b.test.ts, tests/c.test.ts',
    ]);
  });

  test('TEST_SELECTION_OUT gets the same report as JSON, and a failed write is reported, not thrown', () => {
    const out = join(baseTmp, 'nested', 'selection.json');
    expect(writeReport(sample, out)).toBeNull();
    expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual(sample);
    writeFileSync(join(baseTmp, 'file'), 'x');
    expect(writeReport(sample, join(baseTmp, 'file', 'selection.json'))).toBeString();
    // A failed rename (the target is a directory) leaves no temp file beside it.
    mkdirSync(join(baseTmp, 'taken.json'));
    expect(writeReport(sample, join(baseTmp, 'taken.json'))).toBeString();
    expect(readdirSync(baseTmp).filter(n => n.includes('.tmp-'))).toEqual([]);
  });

  test('ran and skipped partition the test files; nothing skipped is listed as ran', () => {
    const action = planWrapperAction({ argv: [], env: {}, cwd: REPO_ROOT });
    const ran = action.report.ran.map(e => e.file);
    const skipped = action.report.skipped.map(e => e.file);
    expect(ran.filter(f => skipped.includes(f))).toEqual([]);
    expect([...ran, ...skipped].sort()).toEqual(listTestFiles(REPO_ROOT));
  });

  // Value: protects=the process writes TEST_SELECTION_OUT when set, skips a blank value, and logs an unwritable path without failing the run;
  //   fails_when=a blank value is written, a good path is skipped, or an unwritable path makes the process exit non-zero;
  //   why_new=writeReport is unit-tested; the entry env gate and its log-and-continue path are not; seam=none;
  //   no_claim=a diff-selection JSON body (the spawn argv is not a test-file list).
  test('the process writes TEST_SELECTION_OUT, skips a blank value, and logs an unwritable path without failing', () => {
    const script = join(REPO_ROOT, 'scripts/select-tests.ts');
    const cwd = join(baseTmp, 'process-cwd');
    mkdirSync(cwd);
    const spawn = (selectionOut: string) => spawnSync(
      'bun',
      ['--no-env-file', '--no-install', '--config=/dev/null', script, '--help'],
      { encoding: 'utf8', cwd, env: { ...process.env, TEST_SELECTION_OUT: selectionOut } },
    );
    const out = join(baseTmp, 'process-out', 'selection.json');
    const wrote = spawn(out);
    expect(wrote.status).toBe(0);
    expect(wrote.stdout).toContain('Usage: bun test');
    expect(wrote.stderr).toContain(`[select-tests] report: ${out}`);
    expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual({
      schema: REPORT_SCHEMA,
      mode: 'argv',
      reason: 'argv',
      base: null,
      changed: [],
      notes: ['the arguments are not only test file paths, so the run is not reported file by file'],
      total: listTestFiles(REPO_ROOT).length,
      ran: [],
      skipped: [],
    });

    for (const blank of ['', '   ']) {
      const skippedWrite = spawn(blank);
      expect(skippedWrite.status).toBe(0);
      expect(skippedWrite.stdout).toContain('Usage: bun test');
      expect(skippedWrite.stderr).not.toContain('[select-tests] report:');
      expect(skippedWrite.stderr).not.toContain('report not written');
    }
    expect(existsSync(join(cwd, '   '))).toBe(false);

    const blocked = join(baseTmp, 'process-not-a-dir');
    writeFileSync(blocked, 'x');
    const bad = join(blocked, 'selection.json');
    const failed = spawn(bad);
    expect(failed.status).toBe(0);
    expect(failed.stdout).toContain('Usage: bun test');
    expect(failed.stderr).toContain(`[select-tests] report not written to ${bad}:`);
    expect(existsSync(bad)).toBe(false);
  });
});

describe('wrapper E2E with uncommitted changes', () => {
  const baseTmp = makeBaseTmp('wrapper-uncommitted-');
  afterAll(() => rmSync(baseTmp, { recursive: true, force: true }));

  function checkout(): string {
    const repo = makeEmptyRepo(baseTmp);
    seedMinimalProject(repo);
    commitFixture(repo, 'seed project');
    return repo;
  }

  function action(cwd: string, env: NodeJS.ProcessEnv = INCLUDE_UNCOMMITTED, argv: string[] = []) {
    return planWrapperAction({ cwd, env, argv });
  }

  function expectSelection(repo: string, files: string[]): void {
    const result = action(repo);
    expect(result).toMatchObject({ kind: 'select', selected: files, report: { diffMode: UNCOMMITTED_MODE } });
    expect(result.log).toContain(`mode ${UNCOMMITTED_MODE}`);
    expect(reportLines(result.report)[0]).toContain(`mode ${UNCOMMITTED_MODE}`);
  }

  function expectFallback(repo: string, reason: string) {
    const result = action(repo);
    expect(result).toMatchObject({ kind: 'all', reason, report: { diffMode: UNCOMMITTED_MODE } });
    expect(result.log).toContain(`mode ${UNCOMMITTED_MODE}`);
    expect(reportLines(result.report)[0]).toContain(`mode ${UNCOMMITTED_MODE}`);
    return reportLines(result.report);
  }

  test('unstaged edits narrow only with opt-in', () => {
    const repo = checkout();
    writeFileSync(join(repo, 'src/a.ts'), 'export const a = 10;\n');
    expect(action(repo, {})).toMatchObject({
      kind: 'all', reason: 'empty-diff', report: { diffMode: 'committed' },
    });
    expectSelection(repo, ['tests/a.test.ts']);
  });

  test('staged and untracked files narrow at the base', () => {
    const repo = checkout();
    writeFileSync(join(repo, 'src/b.ts'), 'export const b = 10;\n');
    fixtureGit(repo, 'add', 'src/b.ts');
    expectSelection(repo, ['tests/b.test.ts']);

    const untrackedRepo = checkout();
    writeFileSync(join(untrackedRepo, 'tests/c.test.ts'), '');
    expectSelection(untrackedRepo, ['tests/c.test.ts']);
  });

  test('combines committed and uncommitted selections', () => {
    const repo = checkout();
    fixtureGit(repo, 'checkout', '-qb', 'feature');
    writeFileSync(join(repo, 'src/a.ts'), 'export const a = 10;\n');
    commitFixture(repo, 'edit a');
    writeFileSync(join(repo, 'src/b.ts'), 'export const b = 10;\n');
    expectSelection(repo, ['tests/a.test.ts', 'tests/b.test.ts']);
  });

  test('a removed source still selects its test alongside a mapped edit', () => {
    const repo = checkout();
    writeFileSync(join(repo, 'tests/b.test.ts'), "import { b } from '../src/b';\n");
    commitFixture(repo, 'use an extensionless import');
    rmSync(join(repo, 'src/b.ts'));
    writeFileSync(join(repo, 'src/a.ts'), 'export const a = 10;\n');
    expectSelection(repo, ['tests/a.test.ts', 'tests/b.test.ts']);
  });

  test('newline paths select globstar consumers and stay on one stderr line', () => {
    const repo = checkout();
    const selector = 'scripts/select-tests.ts';
    const helper = 'tests/helpers/touchfiles.ts';
    mkdirSync(join(repo, 'scripts'));
    mkdirSync(join(repo, 'tests/helpers'));
    for (const file of [selector, helper]) {
      copyFileSync(join(REPO_ROOT, file), join(repo, file));
    }
    const suite = 'tests/audit-no-stray-shellouts.test.ts';
    writeFileSync(join(repo, suite), "import { test } from 'bun:test'; test('fixture', () => {});\n");
    commitFixture(repo, 'seed selector and directory consumer');
    const changed = 'src/audit/new\nfile.ts';
    mkdirSync(join(repo, 'src/audit'));
    writeFileSync(join(repo, changed), 'export {};\n');
    writeFileSync(join(repo, 'src/a.ts'), 'export const a = 10;\n');
    const out = join(repo, '.git', 'selection.json');
    const result = spawnSync(process.execPath, ['--no-env-file', selector], {
      cwd: repo,
      env: { ...GIT_ENV, ...INCLUDE_UNCOMMITTED, TOUCHFILES_BASE: 'main', EVALS_ALL: '', TEST_SELECTION_OUT: out },
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    const report = JSON.parse(readFileSync(out, 'utf8'));
    expect(report.changed).toContain(changed);
    expect(report.ran.map((row: { file: string }) => row.file)).toContain(suite);
    expect(result.stderr).toContain('src/audit/new\\nfile.ts');
    expect(result.stderr).not.toContain('src/audit/new\nfile.ts');
  });

  test('empty diff and missing base still run all', () => {
    const repo = checkout();
    expect(expectFallback(repo, 'empty-diff').at(-1)).toContain('no committed or uncommitted change against main');
    fixtureGit(repo, 'branch', '-m', 'feature');
    writeFileSync(join(repo, 'src/a.ts'), 'export const a = 10;\n');
    expect(expectFallback(repo, 'no-base')[0]).toBe(`mode ${UNCOMMITTED_MODE}`);
  });

  test('global manifest and tsconfig edits still run all, while a version bump narrows', () => {
    const repo = checkout();
    writeFileSync(join(repo, 'tests/release-manifest.test.ts'), '');
    writeFileSync(join(repo, 'tsconfig.json'), '{}\n');
    commitFixture(repo, 'seed release test and config');
    writeFileSync(join(repo, 'package.json'), '{"name":"fixture","version":"1","scripts":{"custom":"bun test"}}\n');
    expectFallback(repo, 'global');
    writeFileSync(join(repo, 'package.json'), '{"name":"fixture","version":"1"}\n');
    expectSelection(repo, ['tests/release-manifest.test.ts']);
    writeFileSync(join(repo, 'tsconfig.json'), '{"compilerOptions":{}}\n');
    expect(expectFallback(repo, 'global').at(-1)).toContain('tsconfig.json');
  });

  test('an unmapped untracked file still runs all', () => {
    const repo = checkout();
    mkdirSync(join(repo, 'notes'));
    writeFileSync(join(repo, 'notes/stray.txt'), 'unmapped');
    expectFallback(repo, 'no-match-fallback');
  });

  test('EVALS_ALL and argv keep precedence, with diff context for an explicit file list', () => {
    const repo = checkout();
    writeFileSync(join(repo, 'src/b.ts'), 'export const b = 10;\n');
    const forced = action(repo, { ...INCLUDE_UNCOMMITTED, EVALS_ALL: '1' });
    expect(forced).toMatchObject({ kind: 'all', reason: 'evals_all' });
    expect(forced.report).not.toHaveProperty('diffMode');

    const requested = action(repo, INCLUDE_UNCOMMITTED, ['tests/a.test.ts']);
    expect(requested).toMatchObject({
      kind: 'argv', args: ['tests/a.test.ts'], report: { diffMode: UNCOMMITTED_MODE, changed: ['src/b.ts'] },
    });
    expect(reportLines(requested.report).join('\n')).toContain('the diff selects it: src/b.ts (import)');

    const flags = action(repo, INCLUDE_UNCOMMITTED, ['--help']);
    expect(flags).toMatchObject({ kind: 'argv', args: ['--help'] });
    expect(flags.report).not.toHaveProperty('diffMode');
  });
});

describe('packageJsonChange', () => {
  const baseTmp = makeBaseTmp('package-json-change-');
  afterAll(() => {
    try { rmSync(baseTmp, { recursive: true, force: true }); } catch { /* ignore */ }
  });
  const BEFORE = '{\n  "name": "x",\n  "version": "1.0.0",\n  "scripts": { "test": "bun test" },\n  "devDependencies": { "ajv": "8.20.0" }\n}\n';
  const repo = makeEmptyRepo(baseTmp);
  writeFileSync(join(repo, 'other.txt'), 'x\n');
  spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
  spawnSync('git', ['-C', repo, 'commit', '-qm', 'no-pkg'], { encoding: 'utf8' });
  spawnSync('git', ['-C', repo, 'branch', 'no-pkg'], { encoding: 'utf8' });
  writeFileSync(join(repo, 'package.json'), BEFORE);
  spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
  spawnSync('git', ['-C', repo, 'commit', '-qm', 'base'], { encoding: 'utf8' });

  function classify(after: string | null, before: string | null = BEFORE): string {
    const baseRef = before === null ? 'no-pkg' : 'main';
    spawnSync('git', ['-C', repo, 'checkout', '-q', '-B', 'feature', baseRef], { encoding: 'utf8' });
    if (after === null) rmSync(join(repo, 'package.json'), { force: true });
    else writeFileSync(join(repo, 'package.json'), after);
    spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
    spawnSync('git', ['-C', repo, 'commit', '-qm', 'change'], { encoding: 'utf8' });
    return packageJsonChange(baseRef, repo);
  }

  test('a version bump, with or without reformatting, is version-only', () => {
    expect(classify(BEFORE.replace('1.0.0', '1.0.1'))).toBe('version-only');
    expect(classify(JSON.stringify(JSON.parse(BEFORE.replace('1.0.0', '2.0.0'))) + '\n')).toBe('version-only');
  });

  test('dependency, script or other field changes are other', () => {
    expect(classify(BEFORE.replace('8.20.0', '8.21.0'))).toBe('other');
    expect(classify(BEFORE.replace('"bun test"', '"bun test tests/"'))).toBe('other');
    expect(classify(BEFORE.replace('1.0.0', '1.0.1').replace('"x"', '"y"'))).toBe('other');
  });

  test('an added, deleted or unparseable manifest is other', () => {
    expect(classify(BEFORE, null)).toBe('other');
    expect(classify(null)).toBe('other');
    expect(classify('{ not json')).toBe('other');
    expect(packageJsonChange('no-such-ref', repo)).toBe('other');
  });

  function manifestCheckout(): string {
    const checkout = makeEmptyRepo(baseTmp);
    writeFileSync(join(checkout, 'package.json'), BEFORE);
    commitFixture(checkout, 'seed manifest');
    return checkout;
  }

  test('opt-in accepts unstaged and staged version-only bumps', () => {
    const checkout = manifestCheckout();
    writeFileSync(join(checkout, 'package.json'), BEFORE.replace('1.0.0', '1.0.1'));
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('version-only');
    fixtureGit(checkout, 'add', 'package.json');
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('version-only');
  });

  test('opt-in rejects unstaged dependency and script edits', () => {
    const checkout = manifestCheckout();
    writeFileSync(join(checkout, 'package.json'), BEFORE.replace('8.20.0', '8.21.0'));
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('other');
    writeFileSync(join(checkout, 'package.json'), BEFORE.replace('bun test', 'bun run test'));
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('other');
  });

  test('opt-in rejects staged dependency edits with a reverted working copy', () => {
    const checkout = manifestCheckout();
    const modified = BEFORE.replace('8.20.0', '8.21.0');
    writeFileSync(join(checkout, 'package.json'), modified);
    fixtureGit(checkout, 'add', 'package.json');
    writeFileSync(join(checkout, 'package.json'), BEFORE);
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('other');

    fixtureGit(checkout, 'checkout', '-qb', 'feature');
    fixtureGit(checkout, 'commit', '-qm', 'commit dependency edit');
    fixtureGit(checkout, 'add', 'package.json');
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('other');
  });

  test('opt-in rejects a deleted or invalid working-copy manifest', () => {
    const checkout = manifestCheckout();
    const manifest = join(checkout, 'package.json');
    rmSync(manifest);
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('other');
    for (const contents of ['{ invalid', '[]']) {
      writeFileSync(manifest, contents);
      expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('other');
    }
  });

  test('opt-in keeps a manifest type change global even when the JSON is identical', () => {
    const checkout = manifestCheckout();
    const manifest = join(checkout, 'package.json');
    rmSync(manifest);
    writeFileSync(join(checkout, 'package-copy.json'), BEFORE);
    symlinkSync('package-copy.json', manifest);
    expect(packageJsonChange('main', checkout, UNCOMMITTED)).toBe('other');
  });
});

// ─── Helpers ────────────────────────────────────────────────────────────

/**
 * Recursively enumerate files under `root`, returning paths relative to it.
 * Skips `.git`, `node_modules`, and `dist`/`build` artefact dirs.
 */
describe('bun test deadline', () => {
  test('the wrapper gives every run 30s unless the caller set a timeout', () => {
    expect(TEST_TIMEOUT_MS).toBe('30000');
    expect(bunTestArgs([])).toEqual(['--timeout', '30000']);
    expect(bunTestArgs(['tests/'])).toEqual(['--timeout', '30000', 'tests/']);
    expect(bunTestArgs(['--watch', 'foo'])).toEqual(['--timeout', '30000', '--watch', 'foo']);
    expect(bunTestArgs(['--timeout', '1000', 'foo'])).toEqual(['--timeout', '1000', 'foo']);
    expect(bunTestArgs(['--timeout=1000'])).toEqual(['--timeout=1000']);
  });
});

function collectFiles(root: string): string[] {
  const out: string[] = [];
  const SKIP = new Set(['.git', 'node_modules', 'dist', 'build', '.bun', '.cache']);
  function walk(dir: string): void {
    for (const name of readdirSync(dir)) {
      if (SKIP.has(name)) continue;
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (st.isFile()) out.push(relative(root, full));
    }
  }
  walk(root);
  return out;
}

/**
 * Seed a tmp git repo with a minimal layout the wrapper can analyze:
 *   src/a.ts, src/b.ts (independent units)
 *   tests/a.test.ts (imports src/a.ts), tests/b.test.ts (imports src/b.ts)
 *   tests/helpers/touchfiles.ts (the actual selection helper, copied so
 *     analyzeTestImports works in the fixture repo too)
 *   package.json (a GLOBAL touchfile)
 *
 * Files are written but NOT committed by this helper — the caller chooses
 * the commit/branch shape per scenario.
 */
function seedMinimalProject(repo: string): void {
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'tests'), { recursive: true });
  writeFileSync(join(repo, 'src/a.ts'), 'export const a = 1;\n');
  writeFileSync(join(repo, 'src/b.ts'), 'export const b = 2;\n');
  writeFileSync(
    join(repo, 'tests/a.test.ts'),
    "import { a } from '../src/a.ts';\n",
  );
  writeFileSync(
    join(repo, 'tests/b.test.ts'),
    "import { b } from '../src/b.ts';\n",
  );
  writeFileSync(join(repo, 'package.json'), '{"name":"fixture","version":"0"}\n');
}
