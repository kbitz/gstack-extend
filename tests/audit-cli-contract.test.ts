/**
 * audit-cli-contract.test.ts — explicit CLI contract for bin/roadmap-audit.
 *
 * D13 + TODO 2/C scope expansion: codex (#5) flagged that "full parity"
 * for a CLI tool means more than stdout — exit codes, stderr, malformed
 * input behavior, env handling. The snapshot suite covers stdout only;
 * this file pins the rest.
 *
 * Locked contract (verified by probing the bash binary 2026-04-30):
 *   - exit code is ALWAYS 0 (audit is lenient — no fatal modes)
 *   - stderr is ALWAYS empty
 *   - bogus flags pass through silently (no validation)
 *   - missing/invalid repo path → "No ROADMAP.md found" skip path
 *   - malformed ROADMAP.md → graceful per-section STATUS (fail/warn)
 *   - --scan-state emits JSON for any repo, including empty
 *
 * Why lock these: a future refactor may legitimately change exit code
 * semantics (e.g., exit 1 on missing ROADMAP). That's a contract change
 * skill consumers (`/roadmap`) need to know about. This
 * file makes those changes deliberate, not silent.
 *
 * NEW in Track 3A — no equivalent in scripts/test-*.sh.
 */

import { afterAll, describe, expect, test } from 'bun:test';
import { chmodSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { GIT_ENV, makeBaseTmp, makeEmptyRepo } from './helpers/fixture-repo.ts';
import { parseAuditSections } from '../src/audit/sections.ts';
import { runBin } from './helpers/run-bin.ts';

const ROOT = join(import.meta.dir, '..');
const AUDIT = join(ROOT, 'bin', 'roadmap-audit');

const baseTmp = makeBaseTmp('audit-cli-contract-');
const stateDir = join(baseTmp, 'state');
const homeDir = join(baseTmp, 'home');
mkdirSync(stateDir, { recursive: true });
mkdirSync(homeDir, { recursive: true });

afterAll(() => {
  try { rmSync(baseTmp, { recursive: true, force: true }); } catch {}
});

function run(args: string[]) {
  return runBin(AUDIT, args, {
    home: homeDir,
    gstackExtendDir: ROOT,
    gstackExtendStateDir: stateDir,
    // Run from a non-repo cwd so audit's no-args / no-repo-arg paths
    // don't accidentally pick up the gstack-extend repo itself.
    cwd: baseTmp,
    // Tighter timeout — these tests run fast paths (no ROADMAP).
    timeout: 10_000,
  });
}

// Plant a malformed-shape ROADMAP.md and commit it. Used by three
// graceful-degradation tests below.
function seedRoadmap(repo: string, content: string): void {
  mkdirSync(join(repo, 'docs'), { recursive: true });
  writeFileSync(join(repo, 'docs', 'ROADMAP.md'), content);
  spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8' });
  spawnSync('git', ['-C', repo, 'commit', '-m', 'seed', '--quiet'], { encoding: 'utf8' });
}

describe('audit CLI contract: exit code is always 0', () => {
  test('no args', () => {
    expect(run([]).exitCode).toBe(0);
  });

  test('valid empty repo', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(run([repo]).exitCode).toBe(0);
  });

  test('nonexistent repo path', () => {
    expect(run(['/tmp/this-path-does-not-exist-zzz']).exitCode).toBe(0);
  });

  test('file (not directory) as repo path', () => {
    expect(run(['/etc/hosts']).exitCode).toBe(0);
  });

  test('bogus flag', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(run(['--bogus-flag-not-real', repo]).exitCode).toBe(0);
  });

  test('--scan-state on empty repo', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(run(['--scan-state', repo]).exitCode).toBe(0);
  });

  test('malformed ROADMAP.md', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, 'completely\nbroken\nnot a roadmap\n');
    expect(run([repo]).exitCode).toBe(0);
  });
});

describe('audit CLI contract: stderr is always empty', () => {
  // Mirrors D13 stderr-empty assertion in audit-snapshots.test.ts, but
  // covers the error-paths the snapshot suite doesn't exercise.
  test('no args', () => {
    expect(run([]).stderr).toBe('');
  });

  test('nonexistent repo', () => {
    expect(run(['/tmp/this-path-does-not-exist-zzz']).stderr).toBe('');
  });

  test('bogus flag', () => {
    const repo = makeEmptyRepo(baseTmp);
    expect(run(['--bogus-flag-not-real', repo]).stderr).toBe('');
  });

  test('malformed ROADMAP.md', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, '## Group 1\nNo colon.\n');
    expect(run([repo]).stderr).toBe('');
  });
});

describe('audit CLI contract: graceful handling of bad input', () => {
  test('missing ROADMAP.md → skip via "No ROADMAP.md found"', () => {
    const repo = makeEmptyRepo(baseTmp);
    const r = run([repo]);
    expect(r.stdout).toContain('No ROADMAP.md found');
  });

  test('--future-index prints an index even on an empty repo', () => {
    const repo = makeEmptyRepo(baseTmp);
    const r = run(['--future-index', repo]);
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain('FUTURE_INDEX: 0');
    expect(r.stdout).toContain('FUTURE_TRIGGERS_MISSING: 0');
  });

  // Value: protects=the roadmap skill's --future-index read surfaces each satellite bullet's inline Revisit-when
  //   trigger through the real CLI; fails_when=satellite Future bullets are normalized or truncated before indexing,
  //   or the CLI stops printing the trigger; why_new=parsers-roadmap.test.ts feeds literal strings to
  //   formatFutureIndex and never crosses the process boundary; seam=none
  test('--future-index on a split repo merges satellite bullets and their revisit triggers', () => {
    const repo = makeEmptyRepo(baseTmp);
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      '# Roadmap\n\n## Future\n\nDeferred: docs/roadmap-future.md (2 items)\n\n## Shipped\n\nHistory: docs/roadmap-shipped.md\n',
    );
    writeFileSync(
      join(repo, 'docs', 'roadmap-future.md'),
      '# Future\n\n## Future\n\n- **Keep the context** — filed from a review.\n'
        + '- **Parser v2** — Handle the new format. **Revisit when:** a second tenant is admitted.\n',
    );
    writeFileSync(
      join(repo, 'docs', 'roadmap-shipped.md'),
      '# Shipped\n\n## Shipped\n',
    );
    const r = run(['--future-index', repo]);
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain('FUTURE_INDEX: 2');
    expect(r.stdout).toContain('FUTURE_TRIGGERS_MISSING: 1');
    expect(r.stdout).toContain('Keep the context');
    expect(r.stdout).toContain('filed from a review.');
    const lines = r.stdout.split('\n');
    expect(lines.find((l) => l.includes('Keep the context')))
      .toBe('- **Keep the context** — filed from a review. — revisit: MISSING');
    expect(lines.find((l) => l.includes('Parser v2')))
      .toBe('- **Parser v2** — Handle the new format. — revisit: a second tenant is admitted');
  });

  test.each([
    {
      label: 'revisit text in a Future title',
      bullet: '- Preserve the **Revisit when:** marker — Keep the field predictable.',
      missing: 1,
      row: '- **Preserve the **Revisit when:** marker** — Keep the field predictable. — revisit: MISSING',
    },
    {
      label: 'ID text in a Future description',
      bullet: '- **Clarify help output** — Include a final example line — **ID:** pending **Revisit when:** Next release.',
      missing: 0,
      row: '- **Clarify help output** — Include a final example line — **ID:** pending — revisit: Next release',
    },
  ])('--future-index preserves $label', ({ bullet, missing, row }) => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, `# Roadmap\n\n## Future\n${bullet}\n`);
    const index = run(['--future-index', repo]);
    expect(index.exitCode).toBe(0);
    expect(index.stdout).toBe(`FUTURE_INDEX: 1\nFUTURE_TRIGGERS_MISSING: ${missing}\n${row}\n`);

    const audit = run([repo]);
    expect(audit.exitCode).toBe(0);
    expect(audit.stdout).toContain('## WORK_ITEM_IDS\nSTATUS: fail\nFINDINGS:\n- MISSING_ID:');
  });

  // Value: protects=the observed undercount cannot pass SIZE again: a card whose task title merely contains a
  //   marker substring (Executable) is weighed through the real CLI and size-caps; fails_when=marker matching
  //   reverts to substrings; why_new=unit tests do not cross the CLI and size-caps boundary; seam=none;
  //   no_claim=installed-skill planning acceptance (Track 25B)
  // The Track declares a non-empty _touches: line (without one SIZE treats it as legacy and skips it). runBin
  // isolates the state directory, so the ceiling is the code default 4 regardless of the user's config.
  test('SIZE weighs a task whose title contains a marker substring', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(
      repo,
      '# Roadmap\n\n## Current Plan\n\n## Group 1: G\n\n### Track 1A: Heavy\n'
        + '_2 tasks . high risk . [core/big.py]_\n_touches: core/big.py_\n\n'
        + '- **Executable foo** -- . (L)\n- **Bar** -- . (L)\n\n## Unprocessed\n',
    );
    const r = run([repo]);
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain('1A: session_weight=8 exceeds max_session_weight=4');
  });

  test('--scan-state always emits valid JSON', () => {
    const repo = makeEmptyRepo(baseTmp);
    const r = run(['--scan-state', repo]);
    // Should parse without error.
    const parsed = JSON.parse(r.stdout);
    expect(typeof parsed).toBe('object');
    expect(parsed).toHaveProperty('signals');
    expect(parsed).toHaveProperty('intents');
  });

  test('--scan-state signals schema is pinned (regression guard for renames)', () => {
    // Track 6A renamed the section STALENESS → VERSION_TAG_STALENESS and the
    // JSON key staleness_fail → version_tag_staleness_fail. Assert every
    // dispatcher-consumed key explicitly. Adding a new signal here is
    // intentional friction — skills/roadmap.md consumes this contract.
    // Note: empty repo emits `signals: null` (GREENFIELD path) — must seed a
    // ROADMAP.md to reach the keyed-signals branch.
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, '## Group 1: Foo\n#### Track 1A: Bar\n_touches: a.ts_\n- thing\n');
    const r = run(['--scan-state', repo]);
    const parsed = JSON.parse(r.stdout) as { signals: Record<string, unknown> };
    const signalKeys = Object.keys(parsed.signals).sort();
    expect(signalKeys).toEqual([
      'git_inferred_freshness',
      'has_zero_open_group',
      'in_flight_groups',
      'origin_total',
      'unprocessed_count',
      'version_tag_staleness_fail',
    ]);
    // Old key must NOT come back — explicit guard against revert.
    expect(parsed.signals).not.toHaveProperty('staleness_fail');
  });

  test('malformed ROADMAP produces at least one fail/warn STATUS', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, '## Group 1: Foo\n\nNo Tracks.\n');
    const r = run([repo]);
    // At least one section reports fail or warn — the audit detected SOMETHING wrong.
    expect(/^STATUS: (fail|warn)$/m.test(r.stdout)).toBe(true);
  });
});

// Codex-flagged: the prior 'GSTACK_EXTEND_STATE_DIR is honored' test
// asserted exitCode + empty stderr only — both of which would pass even if
// the override were silently ignored. Removed rather than left as a false-
// negative test. The override IS exercised by audit-shadow / audit-snapshots
// (per-test stateDir), and bin/roadmap-audit doesn't write any state today
// (verified during Track 3A). Reintroduce when the audit gains state-write
// behavior with an actual marker file to assert.

describe('per-record intake audit', () => {
  const roadmap = '## In Progress\n\n## Current Plan\n\n## Future\n\n## Shipped\n';
  const record = (id: string) => '### [review] Follow-up ' + id + '\n- **ID:** ' + id + '\n';
  const section = (stdout: string, name: string) =>
    parseAuditSections(stdout).find(entry => entry.name === name)?.body.join('\n');

  test('counts records in both audit modes when no TODOS.md exists', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, roadmap);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake);
    writeFileSync(join(intake, '.gitkeep'), '');
    writeFileSync(join(intake, 'wi-a1b2c3.md'), record('wi-a1b2c3'));
    const audit = run([repo]);
    expect(audit.exitCode).toBe(0);
    expect(audit.stderr).toBe('');
    expect(section(audit.stdout, 'UNPROCESSED')).toContain('ITEMS: 1\nINTAKE_FILES: 1');
    expect(section(audit.stdout, 'UNPROCESSED')).toContain('STATUS: found');
    expect(section(audit.stdout, 'TODO_FORMAT')).toContain('STATUS: pass');
    expect(JSON.parse(run(['--scan-state', repo]).stdout).signals.unprocessed_count).toBe(1);
  });

  test('flags non-directory intake paths and unsafe entries without following them', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, roadmap);
    const intake = join(repo, 'docs', 'todos');
    writeFileSync(intake, '');
    const malformed = run([repo]);
    expect(malformed.exitCode).toBe(0);
    expect(malformed.stderr).toBe('');
    expect(section(malformed.stdout, 'TODO_FORMAT')).toContain('MALFORMED_INTAKE_FILE: docs/todos');
    rmSync(intake);
    mkdirSync(intake);
    mkdirSync(join(intake, 'nested'));
    writeFileSync(join(intake, 'unexpected.txt'), 'text');
    symlinkSync('../ROADMAP.md', join(intake, 'wi-a1b2c3.md'));
    const audit = run([repo]);
    expect(audit.exitCode).toBe(0);
    expect(audit.stderr).toBe('');
    expect(section(audit.stdout, 'TODO_FORMAT')).toContain('MALFORMED_INTAKE_FILE: docs/todos/wi-a1b2c3.md');
    expect(section(audit.stdout, 'TODO_FORMAT')).toContain('MALFORMED_INTAKE_FILE: docs/todos/nested');
    expect(section(audit.stdout, 'TODO_FORMAT')).toContain('MALFORMED_INTAKE_FILE: docs/todos/unexpected.txt');
    expect(section(audit.stdout, 'DOC_INVENTORY')).not.toContain('docs/todos/');
  });

  test.each([
    ['Setext wrapper', 'Unprocessed\n-----------\n\n', ''],
    ['tab-separated wrapper', '##\tUnprocessed\n\n', ''],
    ['second H3', '', '\n ### Second section\n'],
    ['BOM-prefixed frontmatter', '\uFEFF---\nname: metadata\n---\n\n', ''],
    ['leading priority attribute', '- **Priority:** P0\n\n', ''],
  ])('rejects a %s in a per-record intake file', (_, prefix, suffix) => {
    const repo = makeEmptyRepo(baseTmp);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake, { recursive: true });
    writeFileSync(join(intake, 'wi-a1b2c3.md'), prefix + record('wi-a1b2c3') + suffix);
    const audit = run([repo]);
    expect(audit.exitCode).toBe(0);
    expect(audit.stderr).toBe('');
    expect(section(audit.stdout, 'TODO_FORMAT')).toContain('STATUS: fail');
  });

  test('accepts quoted headings in intake prose', () => {
    const repo = makeEmptyRepo(baseTmp);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake, { recursive: true });
    writeFileSync(join(intake, 'wi-a1b2c3.md'), record('wi-a1b2c3') + '\n> ## Quoted section\n');
    const audited = run([repo]);
    expect(audited.exitCode).toBe(0);
    expect(audited.stderr).toBe('');
    expect(section(audited.stdout, 'TODO_FORMAT')).toContain('STATUS: pass');
  });

  test('rejects a record heading whose only title text is the closing delimiter', () => {
    const repo = makeEmptyRepo(baseTmp);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake, { recursive: true });
    writeFileSync(join(intake, 'wi-a1b2c3.md'), '### [review] ###\n- **ID:** wi-a1b2c3\n');
    expect(section(run([repo]).stdout, 'TODO_FORMAT')).toContain('missing title');
  });

  test('does not audit or mint IDs from intake through a symlinked docs directory', () => {
    const repo = makeEmptyRepo(baseTmp);
    const other = makeEmptyRepo(baseTmp);
    const intake = join(other, 'todos');
    symlinkSync(other, join(repo, 'docs'), 'dir');
    expect(section(run([repo]).stdout, 'TODO_FORMAT')).toContain('STATUS: skip');
    mkdirSync(intake);
    writeFileSync(join(intake, 'wi-a1b2c3.md'), record('wi-a1b2c3'));
    const audited = run([repo]);
    expect(audited.exitCode).toBe(0);
    expect(audited.stderr).toBe('');
    expect(section(audited.stdout, 'TODO_FORMAT')).toContain('MALFORMED_INTAKE_FILE: docs/todos');
    expect(section(audited.stdout, 'DOC_INVENTORY')).not.toContain('docs/todos/');
    const mint = runBin(join(ROOT, 'bin', 'roadmap-id'), ['mint', repo], { cwd: repo, home: homeDir });
    expect(mint.exitCode).toBe(1);
    expect(mint.stdout).toBe('');
    expect(mint.stderr).toContain('refusing non-directory intake path docs/todos');
  });

  test('keeps the legacy inbox migration findings when intake files also exist', () => {
    const repo = makeEmptyRepo(baseTmp);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake, { recursive: true });
    writeFileSync(join(repo, 'docs', 'TODOS.md'), '## Unprocessed\n\n- [review] Old bullet\n- **[review] Old bold bullet**\n');
    writeFileSync(join(intake, 'wi-a1b2c3.md'), record('wi-a1b2c3'));
    const inbox = section(run([repo]).stdout, 'UNPROCESSED');
    expect(inbox).toContain('1 legacy bullet-form entries');
    expect(inbox).toContain('1 compact bold-form entries');
  });

  test('escapes line breaks in diagnostics for a malformed intake filename', () => {
    const repo = makeEmptyRepo(baseTmp);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake, { recursive: true });
    writeFileSync(join(intake, 'bad\nrecord.md'), record('wi-a1b2c3'));
    const audited = run([repo]);
    expect(audited.exitCode).toBe(0);
    expect(audited.stderr).toBe('');
    expect(audited.stdout).not.toContain('bad\nrecord.md');
    expect(section(audited.stdout, 'TODO_FORMAT')).toContain('docs/todos/bad\\nrecord.md');
  });

  test('requires the ID bullet before any fenced example', () => {
    const repo = makeEmptyRepo(baseTmp);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake, { recursive: true });
    writeFileSync(join(intake, 'wi-a1b2c3.md'), '### [review] Record\n~~~md\nExample\n~~~\n- **ID:** wi-a1b2c3\n');
    expect(section(run([repo]).stdout, 'TODO_FORMAT')).toContain('put the ID first');
  });

  test.skipIf(process.getuid?.() === 0)('reports unreadable intake as an audit finding', () => {
    const repo = makeEmptyRepo(baseTmp);
    const intake = join(repo, 'docs', 'todos');
    mkdirSync(intake, { recursive: true });
    const path = join(intake, 'wi-a1b2c3.md');
    writeFileSync(path, record('wi-a1b2c3'));
    chmodSync(path, 0o000);
    try {
      const audit = run([repo]);
      expect(audit.exitCode).toBe(0);
      expect(audit.stderr).toBe('');
      expect(section(audit.stdout, 'TODO_FORMAT')).toContain('unable to read intake path');
    } finally {
      chmodSync(path, 0o600);
    }
  });

  test('two branches from the same base merge separate intake records without conflicts', () => {
    const repo = makeEmptyRepo(baseTmp);
    const docs = join(repo, 'docs');
    mkdirSync(docs);
    const todos = '# TODOs\n\n## Unprocessed\n';
    writeFileSync(join(docs, 'TODOS.md'), todos);
    writeFileSync(join(docs, 'ROADMAP.md'), roadmap);
    const git = (...args: string[]) => {
      const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: GIT_ENV });
      expect(result.status, result.stderr).toBe(0);
      return result.stdout.trim();
    };
    git('add', 'docs');
    git('commit', '-m', 'Seed planning docs');
    const base = git('rev-parse', 'HEAD');
    const ids: string[] = [];
    for (const branch of ['branch-a', 'branch-b']) {
      git('checkout', '-b', branch, base);
      const mint = runBin(join(ROOT, 'bin', 'roadmap-id'), ['mint', repo, '--count', '2'], { cwd: repo, home: homeDir });
      expect(mint.exitCode, mint.stderr).toBe(0);
      const id = mint.stdout.trim().split('\n').find(candidate => !ids.includes(candidate))!;
      expect(id).toMatch(/^wi-[0-9a-f]{4,8}$/);
      ids.push(id);
      const intake = join(docs, 'todos');
      mkdirSync(intake, { recursive: true });
      writeFileSync(join(intake, id + '.md'), record(id));
      git('add', 'docs/todos');
      git('commit', '-m', 'File review follow-up');
    }
    git('checkout', 'main');
    git('merge', '--no-edit', 'branch-a');
    git('merge', '--no-edit', 'branch-b');
    expect(git('ls-files', '--unmerged')).toBe('');
    expect(readFileSync(join(docs, 'TODOS.md'), 'utf8')).toBe(todos);
    for (const id of ids) expect(readFileSync(join(docs, 'todos', id + '.md'), 'utf8')).toBe(record(id));
    const audit = run([repo]);
    expect(audit.exitCode, audit.stderr).toBe(0);
    expect(section(audit.stdout, 'UNPROCESSED')).toContain('ITEMS: 2\nINTAKE_FILES: 2');
    for (const name of ['TODO_FORMAT', 'WORK_ITEM_IDS', 'SCATTERED_TODOS', 'DOC_TYPE_MISMATCH']) {
      expect(section(audit.stdout, name), name).toContain('STATUS: pass');
    }
    expect(JSON.parse(run(['--scan-state', repo]).stdout).signals.unprocessed_count).toBe(2);
  });

  test('accepts developer-deferred and worker-filed provenance bullets in TODOS.md and intake files', () => {
    const repo = makeEmptyRepo(baseTmp);
    seedRoadmap(repo, roadmap);
    const docs = join(repo, 'docs');
    const intake = join(docs, 'todos');
    mkdirSync(intake, { recursive: true });
    writeFileSync(
      join(docs, 'TODOS.md'),
      [
        '# TODOs',
        '',
        '## Unprocessed',
        '',
        '### [manual] Defer cleanup pass',
        '- **ID:** wi-e1e2e3',
        '- **Deferred by:** developer, 2026-11-26: "1 - fix, file the rest, finish"',
        '- **Why:** Keep the current PR scoped to the primary fix.',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(intake, 'wi-a1b2c3.md'),
      [
        '### [review] Follow-up deferred with developer words',
        '- **ID:** wi-a1b2c3',
        '- **Deferred by:** developer, 2026-11-26: "Keep \u201cthis\u201d and [brackets] for later"',
        '- **Description:** Follow-up item deferred during review.',
        '- **Evidence:** Reviewed src/a.ts:10-20.',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(intake, 'wi-d4e5f6.md'),
      [
        '### [review:files=src/a.ts] Test gap: missing edge test',
        '- **ID:** wi-d4e5f6',
        '- **Filed by:** worker',
        '- **Test gap:** no demonstrated defect; filed under `test-gaps=record`',
        '- **Description:** Edge branch in src/a.ts has no direct unit test.',
        '- **Evidence:** Read src/a.ts and tests/a.test.ts; no failure reproduced.',
        '',
      ].join('\n'),
    );

    const audit = run([repo]);
    expect(audit.exitCode, audit.stderr).toBe(0);
    expect(audit.stderr).toBe('');
    const todoFormat = section(audit.stdout, 'TODO_FORMAT');
    expect(todoFormat).toContain('STATUS: pass');
    expect(todoFormat).toContain('- (none)');
    expect(section(audit.stdout, 'WORK_ITEM_IDS')).toContain('STATUS: pass');
    expect(section(audit.stdout, 'UNPROCESSED')).toContain('INTAKE_FILES: 2');
  });
});

describe('--scan-state git_inferred_freshness state-region scoping', () => {
  function makeCommitter(repo: string) {
    let epoch = Date.UTC(2026, 0, 1, 0, 0, 0) / 1000;
    return (files: Record<string, string>, message: string): void => {
      epoch += 60;
      const iso = new Date(epoch * 1000).toISOString();
      for (const [relPath, content] of Object.entries(files)) {
        const fullPath = join(repo, relPath);
        mkdirSync(dirname(fullPath), { recursive: true });
        writeFileSync(fullPath, content);
      }
      const env = { ...GIT_ENV, GIT_AUTHOR_DATE: iso, GIT_COMMITTER_DATE: iso };
      const add = spawnSync('git', ['-C', repo, 'add', '-A'], { encoding: 'utf8', env });
      if (add.status !== 0) {
        throw new Error(`git add failed (${add.status}): ${add.stderr}`);
      }
      const commit = spawnSync('git', ['-C', repo, 'commit', '-m', message, '--quiet'], {
        encoding: 'utf8',
        env,
      });
      if (commit.status !== 0) {
        throw new Error(`git commit failed (${commit.status}): ${commit.stderr}`);
      }
    };
  }

  function scanFreshness(repo: string): number {
    const r = run(['--scan-state', repo]);
    expect(r.exitCode).toBe(0);
    expect(r.stderr).toBe('');
    const parsed = JSON.parse(r.stdout) as { signals: { git_inferred_freshness: number } };
    return parsed.signals.git_inferred_freshness;
  }

  test('ignores inline ## Shipped groups directly after ## Current Plan and rogue ### Group under ## Future/## Shipped', () => {
    const repoDirect = makeEmptyRepo(baseTmp);
    const commitDirect = makeCommitter(repoDirect);
    commitDirect(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '## Current Plan',
          '',
          '## Shipped',
          '',
          '### Group 1: Inline shipped group',
          '',
          '#### Track 1A: Shipped directly after current plan',
          '- **Alpha beta gamma delta** _[src/shipped-direct.ts]_',
          '',
        ].join('\n'),
      },
      'seed roadmap with inline shipped group',
    );
    commitDirect({ 'src/shipped-direct.ts': 'export const a = 1;\n' }, 'feat: Track 1A first touch');
    commitDirect({ 'src/shipped-direct.ts': 'export const a = 2;\n' }, 'feat: second touch');
    expect(scanFreshness(repoDirect)).toBe(0);

    const repoFuture = makeEmptyRepo(baseTmp);
    const commitFuture = makeCommitter(repoFuture);
    commitFuture(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '## Current Plan',
          '',
          '## Future',
          '',
          '### Group 2: Rogue future group',
          '',
          '#### Track 2A: Deferred work item',
          '- **Epsilon zeta eta theta** `src/future-rogue.ts`',
          '',
          '## Shipped',
          '',
          '### Group 3: Rogue shipped group',
          '',
          '#### Track 3A: Completed work item',
          '- **Iota kappa lambda mu** _[src/shipped-rogue.ts]_',
          '',
        ].join('\n'),
      },
      'seed roadmap with rogue groups in future and shipped',
    );
    commitFuture({ 'src/future-rogue.ts': 'export const f = 1;\n' }, 'feat: Track 2A touch 1');
    commitFuture({ 'src/future-rogue.ts': 'export const f = 2;\n' }, 'feat: future touch 2');
    commitFuture({ 'src/shipped-rogue.ts': 'export const s = 1;\n' }, 'feat: Track 3A touch 1');
    commitFuture({ 'src/shipped-rogue.ts': 'export const s = 2;\n' }, 'feat: shipped touch 2');
    expect(scanFreshness(repoFuture)).toBe(0);
  });

  test('ignores Markdown code fences in ## Current Plan and fenced ## Current Plan inside ## Shipped', () => {
    const repo = makeEmptyRepo(baseTmp);
    const commit = makeCommitter(repo);
    commit(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '## Current Plan',
          '',
          '```md',
          '### Group 1: Fenced backtick group',
          '#### Track 1A: Backtick example',
          '- **Fenced backtick example task** _[src/fenced-bt.ts]_',
          '```',
          '',
          '~~~md',
          '### Group 2: Fenced tilde group',
          '#### Track 2A: Tilde example',
          '- **Fenced tilde example task** `src/fenced-tilde.ts`',
          '~~~',
          '',
          '## Shipped',
          '',
          '```md',
          '## Current Plan',
          '### Group 3: Fenced current plan',
          '#### Track 3A: Shipped fence example',
          '- **Fenced shipped current plan** _[src/fenced-shipped.ts]_',
          '```',
          '',
        ].join('\n'),
      },
      'seed roadmap with fenced examples',
    );
    commit({ 'src/fenced-bt.ts': 'export const b = 1;\n' }, 'feat: Track 1A bt 1');
    commit({ 'src/fenced-bt.ts': 'export const b = 2;\n' }, 'feat: bt 2');
    commit({ 'src/fenced-tilde.ts': 'export const t = 1;\n' }, 'feat: Track 2A tilde 1');
    commit({ 'src/fenced-tilde.ts': 'export const t = 2;\n' }, 'feat: tilde 2');
    commit({ 'src/fenced-shipped.ts': 'export const s = 1;\n' }, 'feat: Track 3A shipped 1');
    commit({ 'src/fenced-shipped.ts': 'export const s = 2;\n' }, 'feat: shipped 2');
    expect(scanFreshness(repo)).toBe(0);
  });

  test('ignores heading and task shapes in a multiline link reference title', () => {
    const repo = makeEmptyRepo(baseTmp);
    const commit = makeCommitter(repo);
    commit(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '## Current Plan',
          '',
          '[guide]: https://example.org/docs "A multiline title',
          '## Shipped',
          '- **Reference title is prose** _[src/decoy.ts]_',
          'ending on its own line"',
          '',
          '### Group 1: Active work',
          '',
          '#### Track 1A: Real task',
          '- **Verify active roadmap task** _[src/active.ts]_',
          '',
        ].join('\n'),
      },
      'seed roadmap with a multiline link reference title',
    );
    commit({ 'src/active.ts': 'export const a = 1;\n', 'src/decoy.ts': 'export const d = 1;\n' }, 'feat: first touch');
    commit({ 'src/active.ts': 'export const a = 2;\n', 'src/decoy.ts': 'export const d = 2;\n' }, 'feat: second touch');
    expect(scanFreshness(repo)).toBe(1);
  });

  test('fires on real active lines in ## In Progress and ## Current Plan without clobbering curTrack across fences', () => {
    const repo = makeEmptyRepo(baseTmp);
    const commit = makeCommitter(repo);
    commit(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '## In Progress',
          '',
          '### Group 1: Active work',
          '',
          '#### Track 1A: Two-commit threshold',
          '- **Active in progress task** _[src/active-ip.ts]_',
          '',
          '## Current Plan',
          '',
          '### Group 2: Planned work',
          '',
          '#### Track 2B: Track-ID threshold',
          '',
          '```md',
          '#### Track 9Z: Distractor inside fence',
          '- **Fenced decoy inside active** _[src/fenced-decoy.ts]_',
          '```',
          '',
          '- **Active current plan task** `src/active-cp.ts`',
          '',
          '## Shipped',
          '',
          '### Group 3: Shipped decoy',
          '',
          '#### Track 3C: Shipped decoy track',
          '- **Shipped decoy task bullet** _[src/shipped-decoy.ts]_',
          '',
        ].join('\n'),
      },
      'seed roadmap with active tasks and decoys',
    );
    commit({ 'src/active-ip.ts': 'export const ip = 1;\n' }, 'feat: first ip change');
    commit({ 'src/active-ip.ts': 'export const ip = 2;\n' }, 'feat: second ip change');
    commit({ 'src/active-cp.ts': 'export const cp = 1;\n' }, 'feat: land Track 2B work');
    // Keep the decoy below both thresholds so it cannot cancel a lost active signal.
    commit({ 'src/fenced-decoy.ts': 'export const fd = 1;\n' }, 'feat: touch fenced decoy');
    commit({ 'src/shipped-decoy.ts': 'export const sd = 1;\n' }, 'feat: Track 3C decoy 1');
    commit({ 'src/shipped-decoy.ts': 'export const sd = 2;\n' }, 'feat: decoy 2');
    expect(scanFreshness(repo)).toBe(2);
  });

  test('ignores inherited GIT_DIR and worktree redirection for both explicit-repo and cwd-inferred paths', () => {
    const repo = makeEmptyRepo(baseTmp);
    const commit = makeCommitter(repo);
    commit(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '## Current Plan',
          '',
          '### Group 1: Planned work',
          '',
          '#### Track 1A: Active track',
          '- **Active current plan task** `src/active.ts`',
          '',
        ].join('\n'),
      },
      'seed roadmap with active task',
    );
    commit({ 'src/active.ts': 'export const a = 1;\n' }, 'feat: land Track 1A work');
    const expected = scanFreshness(repo);
    expect(expected).toBe(1);

    const decoy = makeEmptyRepo(baseTmp);
    const decoyEnv = {
      GIT_DIR: join(decoy, '.git'),
      GIT_WORK_TREE: decoy,
      GIT_INDEX_FILE: join(decoy, '.git', 'index'),
      GIT_COMMON_DIR: join(decoy, '.git'),
    };

    const explicitRes = runBin(AUDIT, ['--scan-state', repo], {
      home: homeDir,
      gstackExtendDir: ROOT,
      gstackExtendStateDir: stateDir,
      cwd: baseTmp,
      timeout: 10_000,
      extraEnv: decoyEnv,
    });
    expect(explicitRes.exitCode).toBe(0);
    expect(explicitRes.stderr).toBe('');
    expect((JSON.parse(explicitRes.stdout) as { signals: { git_inferred_freshness: number } }).signals.git_inferred_freshness).toBe(expected);

    const inferredRes = runBin(AUDIT, ['--scan-state'], {
      home: homeDir,
      gstackExtendDir: ROOT,
      gstackExtendStateDir: stateDir,
      cwd: repo,
      timeout: 10_000,
      extraEnv: decoyEnv,
    });
    expect(inferredRes.exitCode).toBe(0);
    expect(inferredRes.stderr).toBe('');
    expect((JSON.parse(inferredRes.stdout) as { signals: { git_inferred_freshness: number } }).signals.git_inferred_freshness).toBe(expected);
  });

  test('ignores non-active regions, v1 roadmaps, and resets curTrack across group boundaries', () => {
    const repo = makeEmptyRepo(baseTmp);
    const commit = makeCommitter(repo);
    commit(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '- **Preamble before state heading** _[src/preamble.ts]_',
          '',
          '## Current Plan',
          '',
          '### Group 1: First group',
          '',
          '#### Track 1A: Earlier track',
          '',
          '### Group 2: Second group resets curTrack',
          '',
          '- **Ungrouped bullet after reset** _[src/group-reset.ts]_',
          '',
          '## Unprocessed',
          '',
          '### Group 3: Unprocessed group',
          '- **Unprocessed region task bullet** _[src/unprocessed.ts]_',
          '',
          '## Execution Map',
          '',
          '### Group 4: Execution map group',
          '- **Execution map task bullet** _[src/exec-map.ts]_',
          '',
        ].join('\n'),
      },
      'seed roadmap with non-active regions and group boundary',
    );
    commit({ 'src/preamble.ts': 'export const p = 1;\n' }, 'feat: preamble 1');
    commit({ 'src/preamble.ts': 'export const p = 2;\n' }, 'feat: preamble 2');
    commit({ 'src/group-reset.ts': 'export const g = 1;\n' }, 'feat: Track 1A should not match across group');
    commit({ 'src/unprocessed.ts': 'export const u = 1;\n' }, 'feat: unprocessed 1');
    commit({ 'src/unprocessed.ts': 'export const u = 2;\n' }, 'feat: unprocessed 2');
    commit({ 'src/exec-map.ts': 'export const e = 1;\n' }, 'feat: exec-map 1');
    commit({ 'src/exec-map.ts': 'export const e = 2;\n' }, 'feat: exec-map 2');
    expect(scanFreshness(repo)).toBe(0);

    const repoV1 = makeEmptyRepo(baseTmp);
    const commitV1 = makeCommitter(repoV1);
    commitV1(
      {
        'docs/ROADMAP.md': [
          '# Roadmap',
          '',
          '### Group 1: Legacy v1 group',
          '',
          '#### Track 1A: Legacy v1 track',
          '- **Legacy v1 task bullet** _[src/v1.ts]_',
          '',
        ].join('\n'),
      },
      'seed v1 roadmap without state headings',
    );
    commitV1({ 'src/v1.ts': 'export const v = 1;\n' }, 'feat: Track 1A v1 1');
    commitV1({ 'src/v1.ts': 'export const v = 2;\n' }, 'feat: v1 2');
    expect(scanFreshness(repoV1)).toBe(0);
  });
});

test('the Future audit still rejects link reference definitions as non-bullet content', () => {
  const repo = makeEmptyRepo(baseTmp);
  const definition = '[guide]: /guide "Protocol guide"';
  writeFileSync(join(repo, 'ROADMAP.md'), [
    '# Roadmap',
    '',
    '## Future',
    '',
    '- Keep the [reference guide][guide] with this work.',
    '',
    definition,
    '',
  ].join('\n'));

  const result = run([repo]);
  expect(result.exitCode).toBe(0);
  expect(result.stderr).toBe('');
  const future = parseAuditSections(result.stdout).find(entry => entry.name === 'FUTURE');
  expect(future?.body).toContain('STATUS: fail');
  expect(future?.body).toContain(`- Future contains non-bullet content: "${definition}"`);
});
