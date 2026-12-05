/**
 * fixture-repo.ts — shared helpers for tests that build tmp git repos
 * from `tests/roadmap-audit/<fixture>/files/` (or arbitrary file trees).
 *
 * Used by audit-shadow.test.ts, audit-snapshots.test.ts, audit-cli-contract.test.ts. Centralizes:
 *   - per-test mkdtemp isolation (no shared $HOME or cache paths leak)
 *   - deterministic git init (anonymous user, single empty commit baseline)
 *   - recursive file-tree copy (matches bash `cp -R src/. dst/`)
 *
 * Cleanup convention: callers create one base tmpdir at describe()-time, pass
 * it to every setupRepo() call, and register `afterAll` cleanup (`process.on('exit')` handlers never fire under `bun test`).
 * Per-test repos live as subdirs of the base tmpdir so they vanish together.
 */

import { mkdtempSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

export type Fixture = {
  name: string;
  dir: string;
  args: string[];
};

/**
 * Walk `tests/roadmap-audit/` and return one Fixture per direct child dir.
 * Reads optional `args` file (whitespace-split, no quoting) per fixture.
 *
 * Stable lexicographic order so test names are deterministic.
 */
export function loadFixtures(fixturesDir: string): Fixture[] {
  const out: Fixture[] = [];
  for (const name of readdirSync(fixturesDir)) {
    const dir = join(fixturesDir, name);
    if (!statSync(dir).isDirectory()) continue;
    const argsFile = join(dir, 'args');
    let args: string[] = [];
    try {
      const raw = readFileSync(argsFile, 'utf8').trim();
      args = raw === '' ? [] : raw.split(/\s+/);
    } catch {
      // No args file — empty args.
    }
    out.push({ name, dir, args });
  }
  out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return out;
}

/**
 * Create a tmpdir under `baseTmp`, copy the fixture's `files/` subtree (if
 * any) into it, and `git init` + commit so the audit can read git state.
 *
 * Returns the absolute repo path.
 */
export function setupRepo(fixtureDir: string, baseTmp: string): string {
  const repo = mkdtempSync(join(baseTmp, 'fix-'));
  const filesDir = join(fixtureDir, 'files');
  if (statSync(filesDir, { throwIfNoEntry: false })?.isDirectory()) {
    copyDirSync(filesDir, repo);
  }
  // --initial-branch=main is consistent with makeEmptyRepo() and avoids
  // git's user-default falling back to "master" on older installs (which
  // breaks main-branch-aware audit checks like FRESHNESS).
  // Check exit codes — silent git failures (xcrun trip on first run, missing
  // git binary, OOM during commit) used to produce confusing audit-side
  // errors. Surface the spawn failure here instead.
  runGit(repo, ['init', '--quiet', '--initial-branch=main']);
  runGit(repo, ['config', 'user.email', 't@t.com']);
  runGit(repo, ['config', 'user.name', 'T']);
  // Detached Git maintenance/gc can outlive fixture commits and race no-write snapshots or cleanup.
  runGit(repo, ['config', 'maintenance.auto', 'false']);
  runGit(repo, ['config', 'gc.auto', '0']);
  runGit(repo, ['add', '-A']);
  runGit(repo, ['commit', '-m', 'init', '--quiet', '--allow-empty']);
  return repo;
}

// An inherited GIT_DIR/GIT_WORK_TREE (as under a git hook) would aim these
// commands at another repository, so the helper's own setup commands never see
// GIT_* or user config. Callers running git on a fixture must pass GIT_ENV too.
export const GIT_ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

function runGit(repo: string, args: string[]): void {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed (exit ${r.status}): ${r.stderr ?? '(no stderr)'}`);
  }
}

/**
 * Create a fresh empty repo at `baseTmp/<random>` with anonymous git config
 * and an empty initial commit. Caller writes files + commits as needed.
 *
 * Exit codes are checked on every spawn — silent git failures (xcrun trip on
 * first run, missing git binary, OOM during commit) used to produce confusing
 * downstream errors. Surface the spawn failure here instead.
 */
export function makeEmptyRepo(baseTmp: string): string {
  const repo = mkdtempSync(join(baseTmp, 'repo-'));
  runGit(repo, ['init', '--quiet', '--initial-branch=main']);
  runGit(repo, ['config', 'user.email', 't@t.com']);
  runGit(repo, ['config', 'user.name', 'T']);
  // Detached Git maintenance/gc can outlive fixture commits and race no-write snapshots or cleanup.
  runGit(repo, ['config', 'maintenance.auto', 'false']);
  runGit(repo, ['config', 'gc.auto', '0']);
  runGit(repo, ['commit', '--allow-empty', '-m', 'init', '--quiet']);
  return repo;
}

/**
 * Recursive directory copy — matches bash `cp -R src/. dst/` semantics
 * (dotfiles included, dst created if missing).
 */
export function copyDirSync(src: string, dst: string): void {
  for (const name of readdirSync(src)) {
    const srcPath = join(src, name);
    const dstPath = join(dst, name);
    const st = statSync(srcPath);
    if (st.isDirectory()) {
      mkdirSync(dstPath, { recursive: true });
      copyDirSync(srcPath, dstPath);
    } else {
      mkdirSync(dirname(dstPath), { recursive: true });
      writeFileSync(dstPath, readFileSync(srcPath));
    }
  }
}

/**
 * Allocate a fresh base tmpdir for a test file; caller is responsible for
 * registering cleanup (use `afterAll(() => rmSync(...))`: `process.on('exit')` handlers never fire under `bun test`).
 */
export function makeBaseTmp(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}
