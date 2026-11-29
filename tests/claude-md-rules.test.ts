// Track 65D / wi-0551d6 re-verification:
// 1. Priority reporting is agent-only. The roadmap protocol suite pins its prose.
// 2. The README-only handoff has an agent-only producer. Both docs-ship reader outcomes are tested below.
// 3. The judgment boundary is an authoring rule. Source-tag and packing suites cover its mechanical examples.
// 4. Session-paths, skill-protocols and handoff-contract suites cover state-root resolution, host ownership and fallback storage.
// 5. Touchfiles covers Bun's per-test deadline. The child deadline is tested below. Load diagnosis remains agent judgment.
// 6. The repo's pregate preconditions are tested below. Stall handling and flag choice require external pregate and the agent.
import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { main } from '../src/docs-ship/cli.ts';
import { spawnSync } from './helpers/child-stdio.ts';
import { GIT_ENV, makeBaseTmp, makeEmptyRepo } from './helpers/fixture-repo.ts';
import { runBin } from './helpers/run-bin.ts';

const ROOT = join(import.meta.dir, '..');
const scratch = makeBaseTmp('claude-md-rules-');
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

test('docs-ship classifies a README-only handoff and selects its pinning test', () => {
  const repo = makeEmptyRepo(scratch);
  const git = (...args: string[]) => {
    const result = spawnSync('git', ['-C', repo, ...args], { env: GIT_ENV, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
  };
  writeFileSync(join(repo, 'README.md'), '# Project\n');
  mkdirSync(join(repo, 'tests'));
  writeFileSync(join(repo, 'tests/readme.test.ts'), [
    "import { expect, test } from 'bun:test';",
    "import { readFileSync } from 'node:fs';",
    "test('README title', () => expect(readFileSync('README.md', 'utf8')).toContain('# Project'));",
    '',
  ].join('\n'));
  git('add', '-A');
  git('commit', '-qm', 'seed documentation and test');
  git('checkout', '-qb', 'feature');
  writeFileSync(join(repo, 'README.md'), '# Project\n\nUsage guide.\n');
  git('commit', '-qm', 'docs: update README', '--', 'README.md');

  function invoke(command: string): string {
    let stdout = '';
    let stderr = '';
    const exit = main([command, '--base', 'main'], {
      cwd: repo,
      stdout: text => { stdout += text; },
      stderr: text => { stderr += text; },
    });
    expect(exit).toBe(0);
    expect(stderr).toBe('');
    return stdout;
  }

  const classification = invoke('classify');
  expect(classification).toContain('STATUS: docs\n');
  expect(classification).toContain('FILES: 1 (docs 1, stop 0)\n');
  expect(classification).toContain('FILE: docs | M | README.md | ');
  expect(classification).toContain('WORKTREE: clean\n');
  const selection = invoke('tests');
  expect(selection).toContain('TESTS: 1\n');
  expect(selection).toContain('TEST: tests/readme.test.ts | names README.md\n');
});

test('the helper reports a null exit when its child spawn deadline expires', () => {
  const home = join(scratch, 'home');
  const state = join(scratch, 'state');
  mkdirSync(home);
  mkdirSync(state);
  const isolated = { home, gstackExtendStateDir: state, gstackExtendDir: ROOT, cwd: scratch };
  expect(runBin('/bin/sh', ['-c', 'exit 0'], { ...isolated, timeout: 1000 }).exitCode).toBe(0);
  expect(runBin('/bin/sh', ['-c', 'exec sleep 5'], { ...isolated, timeout: 50 }).exitCode).toBeNull();
});

test('pregate uses the test wrapper and inherits its stall and runner deadlines', () => {
  const config = JSON.parse(readFileSync(join(ROOT, '.gstack/pregate.json'), 'utf8'));
  expect(config.stall_timeout_s).toBeUndefined();
  expect(config.timeout_s).toBeUndefined();
  expect(typeof config.runner === 'string' && config.runner.startsWith('bun run test')).toBe(true);
});
