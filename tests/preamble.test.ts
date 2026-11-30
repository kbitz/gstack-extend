/**
 * Tests for bin/lib/preamble.sh (Track 92A start command).
 *
 * Covers:
 * - Frozen-block differential output identity across all 4 variants and all resolver outcomes
 *   on Claude Code and Codex (plus mixed-host precedence E7).
 * - Explicit expected-output assertions for verified root, unverified pointer, and no install.
 * - --help / -h, coded PREAMBLE_USAGE exit-2 errors, --root and --resume telemetry call counts.
 * - Stderr diagnostics (update-check non-zero exit, no install).
 * - Exit-status branches mapped to skill failure messages (127 missing, 126 non-exec, 2 usage,
 *   2 without usage prefix, signal exit).
 * - Shell paste compatibility (bash, and zsh when installed).
 */

import { afterAll, describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  DOCS_SHIP_TAIL,
  hasZsh,
  hostDir,
  INIT_TAIL,
  MARKER_LINE,
  ROOT_RESOLVER_SKILLS,
  runShell,
  scopedEnv,
  skillPreamble,
  UPGRADE_TAIL,
  WORKFLOW_TAIL,
  writePointer,
  writeUpdateCheck,
  expectedPreambleLine,
} from './helpers/extend-root.ts';
import { GIT_ENV, makeEmptyRepo } from './helpers/fixture-repo.ts';

const REPO_ROOT = resolve(import.meta.dir, '..');
const PREAMBLE_SRC = join(REPO_ROOT, 'bin', 'lib', 'preamble.sh');
const baseTmp = mkdtempSync(join(tmpdir(), 'gx-preamble-'));

afterAll(() => {
  rmSync(baseTmp, { recursive: true, force: true });
});

function installPreamble(home: string): string {
  const binDir = join(home, '.gstack-extend', 'bin');
  mkdirSync(binDir, { recursive: true });
  const dst = join(binDir, 'preamble');
  copyFileSync(PREAMBLE_SRC, dst);
  chmodSync(dst, 0o755);
  return dst;
}

function writeHelper(root: string, name: string, executable = true): void {
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  const p = join(bin, name);
  writeFileSync(p, '#!/bin/sh\nexit 0\n');
  chmodSync(p, executable ? 0o755 : 0o644);
}

function writeUpdateCheckWithOutput(
  root: string,
  opts: { stdout?: string; exitCode?: number; echoArgs?: boolean; recordCall?: boolean } = {},
): void {
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  const lines = ['#!/bin/sh', MARKER_LINE];
  if (opts.recordCall) lines.push('printf \'update-check\\n\' >> "$PREAMBLE_TEST_UPDATE_LOG"');
  if (opts.echoArgs) lines.push('printf "ARGS:%s\\n" "$*"');
  if (opts.stdout) lines.push(`printf '%s\\n' ${JSON.stringify(opts.stdout)}`);
  lines.push(`exit ${opts.exitCode ?? 0}`);
  const p = join(bin, 'update-check');
  writeFileSync(p, lines.join('\n') + '\n');
  chmodSync(p, 0o755);
}

function writeTelemetryStub(home: string, logFile: string): string {
  const binDir = join(home, '.gstack-extend', 'bin');
  mkdirSync(binDir, { recursive: true });
  const dst = join(binDir, 'telemetry-call');
  writeFileSync(
    dst,
    `#!/bin/sh\nprintf '%s\\n' "$*" >> ${JSON.stringify(logFile)}\necho "GE_TELEMETRY: session=extend-test-stub start=123"\n`,
  );
  chmodSync(dst, 0o755);
  return dst;
}

type Variant = {
  name: string;
  skill: string;
  args: string[];
  frozenTail: string;
  helper?: string;
};

const VARIANTS: Variant[] = [
  { name: 'workflow', skill: 'implement', args: ['implement'], frozenTail: WORKFLOW_TAIL },
  { name: 'upgrade (--force)', skill: 'gstack-extend-upgrade', args: ['gstack-extend-upgrade', '--force'], frozenTail: UPGRADE_TAIL },
  { name: 'init (--require gstack-extend)', skill: 'gstack-extend-init', args: ['gstack-extend-init', '--require', 'gstack-extend'], frozenTail: INIT_TAIL, helper: 'gstack-extend' },
  { name: 'docs-ship (--require docs-ship)', skill: 'docs-ship', args: ['docs-ship', '--require', 'docs-ship'], frozenTail: DOCS_SHIP_TAIL, helper: 'docs-ship' },
];

/** Normalize the only allowed diff: four-host wording in frozen block vs two-host wording in preamble.sh. */
function normalizeFourToTwoHosts(text: string): string {
  return text.replace(
    'under ~/.claude, ~/.codex, ~/.config/opencode or ~/.cursor.',
    'under ~/.claude or ~/.codex.',
  );
}

describe('bin/lib/preamble.sh — differential output identity vs frozen inline block', () => {
  for (const host of ['claude', 'codex'] as const) {
    for (const variant of VARIANTS) {
      const scenarios = [
        'verified-link',
        'verified-pointer',
        'empty-pointer',
        'missing-update-check',
        'non-exec-update-check',
        'markerless-update-check',
        'relative-pointer',
        'special-chars-root',
        'no-install',
      ] as const;

      for (const scenario of scenarios) {
        test(`${host} / ${variant.name} / ${scenario}`, () => {
          const home = mkdtempSync(join(baseTmp, `diff-${host}-${scenario}-`));
          const root = scenario === 'special-chars-root'
            ? join(home, "checkout with space & it's quote")
            : join(home, 'checkout');
          mkdirSync(join(root, 'skills'), { recursive: true });
          const skillFile = join(root, 'skills', `${variant.skill}.md`);
          writeFileSync(skillFile, '# stub\n');

          if (scenario === 'verified-link' || scenario === 'special-chars-root') {
            writeUpdateCheckWithOutput(root, { echoArgs: true });
            if (variant.helper) writeHelper(root, variant.helper, true);
            const dir = hostDir(home, host, variant.skill);
            mkdirSync(dir, { recursive: true });
            symlinkSync(skillFile, join(dir, 'SKILL.md'));
          } else if (scenario === 'verified-pointer') {
            writeUpdateCheckWithOutput(root, { echoArgs: true });
            if (variant.helper) writeHelper(root, variant.helper, true);
            writePointer(home, host, variant.skill, root);
          } else if (scenario === 'empty-pointer') {
            writePointer(home, host, variant.skill, '', false);
          } else if (scenario === 'missing-update-check') {
            writePointer(home, host, variant.skill, root);
          } else if (scenario === 'non-exec-update-check') {
            writeUpdateCheck(root, { executable: false });
            writePointer(home, host, variant.skill, root);
          } else if (scenario === 'markerless-update-check') {
            writeUpdateCheck(root, { marker: false });
            writePointer(home, host, variant.skill, root);
          } else if (scenario === 'relative-pointer') {
            writePointer(home, host, variant.skill, 'relative/checkout');
          }

          const env = scopedEnv(home);
          const frozenScript = skillPreamble(variant.skill, variant.frozenTail);
          const frozen = runShell('bash', ['-c'], frozenScript, env);
          const actual = spawnSync(PREAMBLE_SRC, variant.args, { env, encoding: 'utf8', timeout: 10_000 });

          expect(actual.status).toBe(frozen.status);
          expect(actual.stdout).toBe(normalizeFourToTwoHosts(frozen.stdout));
        });
      }
    }
  }

  test('--require helper missing or non-executable matches frozen block', () => {
    for (const helper of ['gstack-extend', 'docs-ship'] as const) {
      const skill = helper === 'gstack-extend' ? 'gstack-extend-init' : 'docs-ship';
      const tail = helper === 'gstack-extend' ? INIT_TAIL : DOCS_SHIP_TAIL;
      const home = mkdtempSync(join(baseTmp, `req-missing-${helper}-`));
      const root = join(home, 'checkout');
      writeUpdateCheck(root);
      writePointer(home, 'claude', skill, root);

      const env = scopedEnv(home);
      const frozen = runShell('bash', ['-c'], skillPreamble(skill, tail), env);
      const actual = spawnSync(PREAMBLE_SRC, [skill, '--require', helper], { env, encoding: 'utf8', timeout: 10_000 });
      expect(actual.status).toBe(1);
      expect(actual.status).toBe(frozen.status);
      expect(actual.stdout).toBe(frozen.stdout);
      expect(actual.stdout).toContain(`ERROR: ${root}/bin/${helper} is missing or not executable.`);
    }
  });
});

describe('bin/lib/preamble.sh — explicit resolver outcomes & mixed-host precedence (E7)', () => {
  test('explicit assertions: verified root, unverified pointer with fix, and no install', () => {
    // 1. Verified root
    const home1 = mkdtempSync(join(baseTmp, 'exp-verified-'));
    const root1 = join(home1, 'checkout');
    writeUpdateCheck(root1);
    writePointer(home1, 'claude', 'roadmap', root1);
    const r1 = spawnSync(PREAMBLE_SRC, ['roadmap'], { env: scopedEnv(home1), encoding: 'utf8' });
    expect(r1.status).toBe(0);
    expect(r1.stdout).toBe(`EXTEND_ROOT: ${root1}\n_EXTEND_ROOT=${root1}\n`);
    expect(r1.stderr).toBe('');

    // 2. Unverified pointer with fix
    const home2 = mkdtempSync(join(baseTmp, 'exp-unverified-'));
    const root2 = join(home2, 'missing-checkout');
    writePointer(home2, 'codex', 'roadmap', root2);
    const r2 = spawnSync(PREAMBLE_SRC, ['roadmap'], { env: scopedEnv(home2), encoding: 'utf8' });
    expect(r2.status).toBe(0);
    expect(r2.stdout).toBe(
      `EXTEND_ROOT_UNVERIFIED: ${root2} has no bin/update-check (checkout moved or deleted). Fix: re-clone gstack-extend (README: Installation), then run its setup --host auto\n`,
    );

    // 3. No install (also checks DX-5 stderr diagnostic and two-host-only probing)
    const home3 = mkdtempSync(join(baseTmp, 'exp-no-install-'));
    const cursorRoot = join(home3, 'cursor-only');
    writeUpdateCheck(cursorRoot);
    writePointer(home3, 'cursor', 'roadmap', cursorRoot);
    writePointer(home3, 'opencode', 'roadmap', cursorRoot);
    const r3 = spawnSync(PREAMBLE_SRC, ['roadmap'], { env: scopedEnv(home3), encoding: 'utf8' });
    expect(r3.status).toBe(0);
    expect(r3.stdout).toBe('');
    expect(r3.stderr).toContain('preamble: no gstack-extend install under ~/.claude/skills/roadmap or ~/.codex/skills/roadmap');
  });

  // Value: protects=the resolver reports the first failed candidate when there is no verified install;
  // fails_when=a later invalid pointer replaces the earlier invalid link in the diagnostic;
  // why_new=the other mixed-host cases find a verified candidate; seam=none;
  // no_claim=live host discovery (fixture links and pointers).
  test('E7 mixed-host: a verified Codex pointer wins, or the first invalid candidate is reported', () => {
    const home = mkdtempSync(join(baseTmp, 'mixed-1-'));
    const badRoot = join(home, 'bad');
    mkdirSync(join(badRoot, 'skills'), { recursive: true });
    writeFileSync(join(badRoot, 'skills', 'implement.md'), '# bad\n');
    const claudeDir = hostDir(home, 'claude', 'implement');
    mkdirSync(claudeDir, { recursive: true });
    symlinkSync(join(badRoot, 'skills', 'implement.md'), join(claudeDir, 'SKILL.md'));

    const goodRoot = join(home, 'good');
    writeUpdateCheck(goodRoot);
    writePointer(home, 'codex', 'implement', goodRoot);

    const r = spawnSync(PREAMBLE_SRC, ['implement', '--root'], { env: scopedEnv(home), encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`EXTEND_ROOT: ${goodRoot}\n_EXTEND_ROOT=${goodRoot}\n`);

    const markerlessRoot = join(home, 'markerless');
    writeUpdateCheck(markerlessRoot, { marker: false });
    writePointer(home, 'codex', 'implement', markerlessRoot);
    const unverified = spawnSync(PREAMBLE_SRC, ['implement', '--root'], { env: scopedEnv(home), encoding: 'utf8' });
    expect(unverified.status).toBe(0);
    expect(unverified.stdout).toBe(
      `EXTEND_ROOT_UNVERIFIED: ${badRoot} has no bin/update-check (checkout moved or deleted). Fix: re-clone gstack-extend (README: Installation), then run its setup --host auto\n`,
    );
    expect(unverified.stderr).toBe('');
  });

  test('E7 mixed-host: empty Claude pointer + verified Codex pointer -> Codex wins with no unverified line', () => {
    const home = mkdtempSync(join(baseTmp, 'mixed-2-'));
    writePointer(home, 'claude', 'implement', '', false);
    const goodRoot = join(home, 'good');
    writeUpdateCheck(goodRoot);
    writePointer(home, 'codex', 'implement', goodRoot);

    const r = spawnSync(PREAMBLE_SRC, ['implement', '--root'], { env: scopedEnv(home), encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`EXTEND_ROOT: ${goodRoot}\n_EXTEND_ROOT=${goodRoot}\n`);
    expect(r.stdout).not.toContain('EXTEND_ROOT_UNVERIFIED');
  });

  test('E7 mixed-host: verified Claude pointer + verified Codex link -> Codex link wins (links before pointers)', () => {
    const home = mkdtempSync(join(baseTmp, 'mixed-3-'));
    const pointerRoot = join(home, 'from-pointer');
    writeUpdateCheck(pointerRoot);
    writePointer(home, 'claude', 'implement', pointerRoot);

    const linkRoot = join(home, 'from-link');
    writeUpdateCheck(linkRoot);
    mkdirSync(join(linkRoot, 'skills'), { recursive: true });
    writeFileSync(join(linkRoot, 'skills', 'implement.md'), '# good\n');
    const codexDir = hostDir(home, 'codex', 'implement');
    mkdirSync(codexDir, { recursive: true });
    symlinkSync(join(linkRoot, 'skills', 'implement.md'), join(codexDir, 'SKILL.md'));

    const r = spawnSync(PREAMBLE_SRC, ['implement', '--root'], { env: scopedEnv(home), encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`EXTEND_ROOT: ${linkRoot}\n_EXTEND_ROOT=${linkRoot}\n`);
  });
});

describe('bin/lib/preamble.sh — flags, usage errors, modes, and diagnostics', () => {
  test('--help and -h print synopsis and flag descriptions to stdout and exit 0', () => {
    for (const flag of ['--help', '-h']) {
      const r = spawnSync(PREAMBLE_SRC, [flag], { env: scopedEnv(baseTmp), encoding: 'utf8' });
      expect(r.status).toBe(0);
      expect(r.stderr).toBe('');
      expect(r.stdout).toContain('Usage: preamble <skill> [--force] [--require <helper>] [--root | --resume | --ref <file> --expect <digest> [--lines <a>-<b>]]');
      expect(r.stdout).toContain('print only the root lines');
      expect(r.stdout).toContain('start a new telemetry segment');
    }
  });

  test('rejected invocations print PREAMBLE_USAGE + usage to stderr, nothing to stdout, exit 2', () => {
    const badCases = [
      [],
      ['implement', '--unknown'],
      ['implement', '--require'],
      ['implement', '--require', 'BAD_NAME'],
      ['implement', '--root', '--resume'],
      ['BAD_SKILL'],
      ['-bad'],
      ['implement', '--help'],
    ];
    const home = mkdtempSync(join(baseTmp, 'usage-err-'));
    const logFile = join(home, 'tel.log');
    writeTelemetryStub(home, logFile);

    for (const args of badCases) {
      const r = spawnSync(PREAMBLE_SRC, args, { env: scopedEnv(home), encoding: 'utf8' });
      expect(r.status, `args=${JSON.stringify(args)}`).toBe(2);
      expect(r.stdout).toBe('');
      const lines = r.stderr.trim().split('\n');
      expect(lines.length).toBe(2);
      expect(lines[0]).toMatch(/^preamble: PREAMBLE_USAGE: /);
      expect(lines[1]).toBe('preamble: usage: preamble <skill> [--force] [--require <helper>] [--root | --resume | --ref <file> --expect <digest> [--lines <a>-<b>]]');
    }
  });

  // Value: protects=default runs update-check and starts telemetry once, --root runs neither, and --resume only starts telemetry;
  // fails_when=a mode skips or repeats an allowed call or runs a disallowed call even if it emits no output;
  // why_new=stdout and a combined telemetry count could miss silent side effects; seam=none;
  // no_claim=live update-check or telemetry behavior (fixture commands log invocations).
  test('each preamble mode produces the expected output and update-check and telemetry call counts', () => {
    const home = mkdtempSync(join(baseTmp, 'tel-counts-'));
    const root = join(home, 'checkout');
    const updateLog = join(home, 'update.log');
    const telemetryLog = join(home, 'tel.log');
    writeUpdateCheckWithOutput(root, { recordCall: true });
    writePointer(home, 'claude', 'pair-review', root);
    writeTelemetryStub(home, telemetryLog);
    const env = scopedEnv(home, { PREAMBLE_TEST_UPDATE_LOG: updateLog });
    const rootOutput = `EXTEND_ROOT: ${root}\n_EXTEND_ROOT=${root}\n`;
    const telemetryOutput = 'GE_TELEMETRY: session=extend-test-stub start=123\n';
    const telemetryCall = 'start --skill extend:pair-review\n';
    const cases = [
      { mode: '--root', flags: ['--root'], stdout: rootOutput, updateCalls: '', telemetryCalls: '' },
      { mode: 'default', flags: [], stdout: rootOutput + telemetryOutput, updateCalls: 'update-check\n', telemetryCalls: telemetryCall },
      { mode: '--resume', flags: ['--resume'], stdout: telemetryOutput, updateCalls: '', telemetryCalls: telemetryCall },
    ];

    for (const entry of cases) {
      writeFileSync(updateLog, '');
      writeFileSync(telemetryLog, '');
      const result = spawnSync(PREAMBLE_SRC, ['pair-review', ...entry.flags], { env, encoding: 'utf8' });
      expect(result.status, entry.mode).toBe(0);
      expect(result.stdout, entry.mode).toBe(entry.stdout);
      expect(result.stderr, entry.mode).toBe('');
      expect(readFileSync(updateLog, 'utf8'), entry.mode).toBe(entry.updateCalls);
      expect(readFileSync(telemetryLog, 'utf8'), entry.mode).toBe(entry.telemetryCalls);
    }
  });

  test('only spawned and unattended default starts mark the session between update checks and telemetry', () => {
    const home = mkdtempSync(join(baseTmp, 'upgrade-session-'));
    const root = join(home, 'checkout');
    const updateLog = join(home, 'update.log');
    const telemetryLog = join(home, 'tel.log');
    writeTelemetryStub(home, telemetryLog);
    const env = scopedEnv(home, { PREAMBLE_TEST_UPDATE_LOG: updateLog });
    const rootOutput = `EXTEND_ROOT: ${root}\n_EXTEND_ROOT=${root}\n`;
    const telemetryOutput = 'GE_TELEMETRY: session=extend-test-stub start=123\n';
    const sessionKinds = [undefined, '', 'interactive', 'headless', 'spawned', 'unattended'];

    for (const variant of VARIANTS) {
      writePointer(home, 'claude', variant.skill, root);
      if (variant.helper) writeHelper(root, variant.helper);
      const force = variant.args.includes('--force');
      const notice = force ? 'INSTALL_WARN host=retired reason=retired_host' : 'UPGRADE_AVAILABLE 1.0.0 2.0.0';
      writeUpdateCheckWithOutput(root, { stdout: notice, echoArgs: true, recordCall: true });
      const updateOutput = `ARGS:${force ? '--force' : ''}\n${notice}\n`;

      for (const kind of sessionKinds) {
        writeFileSync(updateLog, '');
        writeFileSync(telemetryLog, '');
        const sessionEnv = kind === undefined ? env : { ...env, GSTACK_SESSION_KIND: kind };
        const marker = kind === 'spawned' || kind === 'unattended' ? 'UPGRADE_SESSION=spawned\n' : '';
        const label = `${variant.name} / ${JSON.stringify(kind)}`;
        const result = spawnSync(PREAMBLE_SRC, variant.args, { env: sessionEnv, encoding: 'utf8' });

        expect(result.status, label).toBe(0);
        expect(result.stderr, label).toBe('');
        expect(result.stdout, label).toBe(rootOutput + updateOutput + marker + telemetryOutput);
        expect(readFileSync(updateLog, 'utf8'), label).toBe('update-check\n');
        expect(readFileSync(telemetryLog, 'utf8'), label).toBe(`start --skill extend:${variant.skill}\n`);
      }
    }
  });

  test('non-zero update-check exit prints stderr diagnostic while keeping stdout and exit 0', () => {
    const home = mkdtempSync(join(baseTmp, 'uc-nonzero-'));
    const root = join(home, 'checkout');
    writeUpdateCheckWithOutput(root, { stdout: 'UPGRADE_AVAILABLE 0.1.0 0.2.0', exitCode: 7 });
    writePointer(home, 'claude', 'roadmap', root);

    const r = spawnSync(PREAMBLE_SRC, ['roadmap'], { env: scopedEnv(home), encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`EXTEND_ROOT: ${root}`);
    expect(r.stdout).toContain('UPGRADE_AVAILABLE 0.1.0 0.2.0');
    expect(r.stderr).toContain(`preamble: update-check exited 7; run ${root}/bin/update-check directly to see why`);
  });

  test('spawned and unattended default starts mark quiet, failed, and unresolved starts (wi-36fe4b)', () => {
    for (const scenario of ['quiet', 'failed', 'unresolved']) {
      const home = mkdtempSync(join(baseTmp, 'upgrade-session-edge-'));
      const root = join(home, 'checkout');
      const log = join(home, 'update.log');
      const unresolved = scenario === 'unresolved';
      if (!unresolved) {
        writeUpdateCheckWithOutput(root, { exitCode: scenario === 'failed' ? 7 : 0, recordCall: true });
        writePointer(home, 'claude', 'roadmap', root);
      }
      writeTelemetryStub(home, join(home, 'telemetry.log'));
      for (const kind of ['spawned', 'unattended']) {
        writeFileSync(log, '');
        const r = spawnSync(PREAMBLE_SRC, ['roadmap'], {
          env: scopedEnv(home, { GSTACK_SESSION_KIND: kind, PREAMBLE_TEST_UPDATE_LOG: log }),
          encoding: 'utf8',
        });
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(
          (unresolved ? '' : `EXTEND_ROOT: ${root}\n_EXTEND_ROOT=${root}\n`) +
          'UPGRADE_SESSION=spawned\nGE_TELEMETRY: session=extend-test-stub start=123\n',
        );
        expect(r.stderr).toBe(unresolved
          ? 'preamble: no gstack-extend install under ~/.claude/skills/roadmap or ~/.codex/skills/roadmap\n'
          : scenario === 'failed'
            ? `preamble: update-check exited 7; run ${root}/bin/update-check directly to see why\n`
            : '');
        expect(readFileSync(log, 'utf8')).toBe(unresolved ? '' : 'update-check\n');
      }
    }
  });

  test('exit-status branches for missing (127), non-exec (126), corrupt exit 2, and signal exit', () => {
    // 127: missing file for every skill's line
    const emptyHome = mkdtempSync(join(baseTmp, 'missing-'));
    for (const skill of ROOT_RESOLVER_SKILLS) {
      const r = runShell('bash', ['-c'], expectedPreambleLine(skill), scopedEnv(emptyHome));
      expect(r.status).toBe(127);
      expect(r.stdout).toBe('');
    }

    // 126: non-executable file
    const nonExecHome = mkdtempSync(join(baseTmp, 'nonexec-'));
    const p = installPreamble(nonExecHome);
    chmodSync(p, 0o644);
    const r126 = runShell('bash', ['-c'], expectedPreambleLine('roadmap'), scopedEnv(nonExecHome));
    expect(r126.status).toBe(126);
    expect(r126.stdout).toBe('');

    // 2 without PREAMBLE_USAGE prefix (corrupt copy) -> maps to PREAMBLE_FAILED, not PREAMBLE_ARGS
    const corruptHome = mkdtempSync(join(baseTmp, 'corrupt-'));
    const cp = installPreamble(corruptHome);
    writeFileSync(cp, '#!/usr/bin/env bash\necho "syntax broken" >&2\nexit 2\n');
    chmodSync(cp, 0o755);
    const rCorrupt = runShell('bash', ['-c'], expectedPreambleLine('roadmap'), scopedEnv(corruptHome));
    expect(rCorrupt.status).toBe(2);
    expect(rCorrupt.stderr.startsWith('preamble: PREAMBLE_USAGE:')).toBe(false);

    // Signal exit (>128) -> maps to PREAMBLE_FAILED
    const sigHome = mkdtempSync(join(baseTmp, 'signal-'));
    const sp = installPreamble(sigHome);
    writeFileSync(sp, '#!/usr/bin/env bash\nkill -TERM $$\n');
    chmodSync(sp, 0o755);
    const rSig = runShell('bash', ['-c'], expectedPreambleLine('roadmap'), scopedEnv(sigHome));
    expect(rSig.status !== 0 && rSig.status !== 126 && rSig.status !== 127 && rSig.status !== 2).toBe(true);
  });

  test('pasted _EXTEND_ROOT= line is valid in bash (and zsh when installed) for special-char root', () => {
    const home = mkdtempSync(join(baseTmp, 'paste-'));
    const root = join(home, "dir with spaces & it's quote");
    writeUpdateCheck(root);
    writePointer(home, 'claude', 'implement', root);

    const r = spawnSync(PREAMBLE_SRC, ['implement', '--root'], { env: scopedEnv(home), encoding: 'utf8' });
    expect(r.status).toBe(0);
    const assignLine = r.stdout.split('\n').find((l) => l.startsWith('_EXTEND_ROOT='))!;
    expect(assignLine).toBeTruthy();

    const bashCheck = runShell('bash', ['-c'], `${assignLine}\nprintf '%s' "$_EXTEND_ROOT"`, scopedEnv(home));
    expect(bashCheck.status).toBe(0);
    expect(bashCheck.stdout).toBe(root);

    if (hasZsh()) {
      const zshCheck = runShell('zsh', ['-fc'], `${assignLine}\nprintf '%s' "$_EXTEND_ROOT"`, scopedEnv(home));
      expect(zshCheck.status).toBe(0);
      expect(zshCheck.stdout).toBe(root);
    }
  });
});

function refDigest(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex').slice(0, 16);
}

describe('bin/lib/preamble.sh — --ref mode (Track 94I)', () => {
  function setupRefFixture(name: string, opts: { linkedWorktree?: boolean; version?: string } = {}) {
    const home = mkdtempSync(join(baseTmp, `ref-${name}-`));
    const root = join(home, 'checkout');
    writeUpdateCheck(root);
    if (opts.version !== undefined) writeFileSync(join(root, 'VERSION'), `${opts.version}\n`);
    if (opts.linkedWorktree) {
      writeFileSync(join(root, '.git'), 'gitdir: /tmp/fake-worktree\n');
    } else {
      mkdirSync(join(root, '.git'), { recursive: true });
    }
    writePointer(home, 'claude', 'review-and-prep', root);
    return { home, root };
  }

  const hashProviders = ['sha256sum', 'shasum', 'openssl'] as const;
  function runRestrictedRef(provider?: string, failingTool?: string) {
    const { home, root } = setupRefFixture('restricted-path');
    const bin = join(home, 'bin');
    const tmp = join(home, 'tmp');
    mkdirSync(bin);
    mkdirSync(tmp);
    for (const tool of ['readlink', 'grep', 'mktemp', 'cat', 'awk', 'rm', ...(provider ? [provider] : [])]) {
      const target = join(bin, tool);
      if (tool === failingTool) writeFileSync(target, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
      else symlinkSync(Bun.which(tool)!, target);
    }
    const refDir = join(root, 'skills', 'references', 'review-and-prep');
    const body = 'first\nsecond\n';
    mkdirSync(refDir, { recursive: true });
    writeFileSync(join(refDir, 'sample.md'), body);
    const digest = refDigest(body);
    const result = spawnSync(Bun.which('bash')!, [PREAMBLE_SRC, 'review-and-prep', '--ref', 'sample', '--expect', digest], {
      env: scopedEnv(home, { PATH: bin, TMPDIR: tmp }),
      encoding: 'utf8',
    });
    expect(readdirSync(tmp)).toEqual([]);
    expect(result.stderr).toBe('');
    return { result, digest };
  }

  for (const provider of hashProviders) {
    test.skipIf(!Bun.which(provider))(`computes the reference digest with only ${provider} (wi-90dc4c)`, () => {
      const { result, digest } = runRestrictedRef(provider);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe(`1: first\n2: second\nREFERENCE_END review-and-prep/sample lines=2 digest=${digest}\n`);
    });
  }

  for (const [tool, fix] of [
    [undefined, 'check that sha256sum, shasum, or openssl can compute the reference digest.'],
    ['mktemp', 'check write permission in the temporary directory.'],
    ['cat', 'and free space in the temporary directory.'],
  ] as const) {
    test(`keeps unreadable recovery when ${tool ?? 'every digest provider'} is unavailable (wi-90dc4c)`, () => {
      const { result } = runRestrictedRef(undefined, tool);
      expect(result.status).toBe(1);
      expect(result.stdout).toStartWith('SKILL_REFERENCE_MISSING: /review-and-prep ref sample (cause: unreadable;');
      expect(result.stdout).toContain(fix);
    });
  }

  test('root, resume, and the digest-checked upgrade reference omit the spawned marker', () => {
    const { home, root } = setupRefFixture('by-hand-upgrade-flow');
    const skill = 'gstack-extend-upgrade';
    const ref = 'by-hand-upgrade-flow';
    const refDir = join(root, 'skills', 'references', skill);
    const body = '# Interactive inline upgrade flow\nRead this fixture after an available update.\n';
    const digest = refDigest(body);
    mkdirSync(refDir, { recursive: true });
    writeFileSync(join(refDir, `${ref}.md`), body);
    writePointer(home, 'claude', skill, root);
    writeTelemetryStub(home, join(home, 'telemetry.log'));

    for (const kind of ['spawned', 'unattended', 'interactive']) {
      const options = { env: scopedEnv(home, { GSTACK_SESSION_KIND: kind }), encoding: 'utf8' } as const;
      const rootOnly = spawnSync(PREAMBLE_SRC, [skill, '--root'], options);
      expect(rootOnly.status, kind).toBe(0);
      expect(rootOnly.stdout, kind).toBe(`EXTEND_ROOT: ${root}\n_EXTEND_ROOT=${root}\n`);
      const resume = spawnSync(PREAMBLE_SRC, [skill, '--resume'], options);
      expect(resume.status, kind).toBe(0);
      expect(resume.stdout, kind).toBe('GE_TELEMETRY: session=extend-test-stub start=123\n');

      const read = spawnSync(PREAMBLE_SRC, [skill, '--ref', ref, '--expect', digest], options);
      expect(read.status, kind).toBe(0);
      expect(read.stdout, kind).toBe(
        `1: # Interactive inline upgrade flow\n2: Read this fixture after an available update.\nREFERENCE_END ${skill}/${ref} lines=2 digest=${digest}\n`,
      );
      const stale = spawnSync(PREAMBLE_SRC, [skill, '--ref', ref, '--expect', '0000000000000000'], options);
      expect(stale.status, kind).toBe(1);
      expect(stale.stdout, kind).toStartWith(`SKILL_REFERENCE_STALE: /${skill} ref ${ref} (cause: digest-mismatch;`);
      expect(stale.stdout, kind).not.toContain('Read this fixture');
      expect(stale.stdout, kind).not.toContain('UPGRADE_SESSION=');
    }
  });

  test('present reference with matching digest prints numbered lines and REFERENCE_END trailer without telemetry or update-check', () => {
    const { home, root } = setupRefFixture('present-\\path', { version: '0.113.0' });
    const updateLog = join(home, 'update.log');
    const telemetryLog = join(home, 'telemetry.log');
    writeUpdateCheckWithOutput(root, { recordCall: true });
    writeTelemetryStub(home, telemetryLog);

    const refDir = join(root, 'skills', 'references', 'review-and-prep');
    mkdirSync(refDir, { recursive: true });
    const body = '# Sample\nLine two\n<!-- end of skills/references/review-and-prep/conditional-sample.md -->\n';
    writeFileSync(join(refDir, 'conditional-sample.md'), body);
    const digest = refDigest(body);

    const r = spawnSync(PREAMBLE_SRC, ['review-and-prep', '--ref', 'conditional-sample', '--expect', digest], {
      env: { ...scopedEnv(home), PREAMBLE_TEST_UPDATE_LOG: updateLog },
      encoding: 'utf8',
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toBe(
      `1: # Sample\n2: Line two\n3: <!-- end of skills/references/review-and-prep/conditional-sample.md -->\nREFERENCE_END review-and-prep/conditional-sample lines=3 digest=${digest}\n`,
    );
    expect(() => readFileSync(updateLog)).toThrow();
    expect(() => readFileSync(telemetryLog)).toThrow();
  });

  test('--lines <a>-<b> prints only the requested 1-based inclusive range with total line count in REFERENCE_END', () => {
    const { home, root } = setupRefFixture('lines', { version: '0.113.0' });
    const refDir = join(root, 'skills', 'references', 'review-and-prep');
    mkdirSync(refDir, { recursive: true });
    const body = 'alpha\nbeta\ngamma\ndelta\nepsilon\n';
    writeFileSync(join(refDir, 'conditional-lines.md'), body);
    const digest = refDigest(body);

    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-lines', '--expect', digest, '--lines', '2-4'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toBe(
      `2: beta\n3: gamma\n4: delta\nREFERENCE_END review-and-prep/conditional-lines lines=5 digest=${digest}\n`,
    );

    const outOfRange = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-lines', '--expect', digest, '--lines', '6-7'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(outOfRange.status, outOfRange.stderr).toBe(2);
    expect(outOfRange.stdout).toBe('');
    expect(outOfRange.stderr).toContain('requested line range ends after line 5');
  });

  test('reads a reference snapshot when the temporary directory is a relative path containing an equals sign', () => {
    const { home, root } = setupRefFixture('relative-temp');
    const refDir = join(root, 'skills', 'references', 'review-and-prep');
    mkdirSync(refDir, { recursive: true });
    mkdirSync(join(home, 'tmp=reference'));
    const body = 'alpha\nbeta\n';
    writeFileSync(join(refDir, 'conditional-sample.md'), body);
    const digest = refDigest(body);
    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-sample', '--expect', digest],
      { cwd: home, env: { ...scopedEnv(home), TMPDIR: 'tmp=reference' }, encoding: 'utf8', timeout: 3000 },
    );
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toBe(`1: alpha\n2: beta\nREFERENCE_END review-and-prep/conditional-sample lines=2 digest=${digest}\n`);
  });

  test('a dangling reference symlink uses unreadable recovery', () => {
    const { home, root } = setupRefFixture('dangling-reference');
    const refDir = join(root, 'skills', 'references', 'review-and-prep');
    mkdirSync(refDir, { recursive: true });
    symlinkSync('unavailable.md', join(refDir, 'conditional-sample.md'));
    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-sample', '--expect', '0123456789abcdef'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('cause: unreadable');
    expect(r.stdout).toContain('readable regular reference file');
  });

  test('absent reference on normal checkout prints SKILL_REFERENCE_MISSING with update-run fix and exits 1', () => {
    const { home, root } = setupRefFixture('absent', { version: '0.113.0' });
    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-missing', '--expect', '0123456789abcdef'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('SKILL_REFERENCE_MISSING: /review-and-prep ref conditional-missing');
    expect(r.stdout).toContain('cause: absent');
    expect(r.stdout).toContain(`root ${root}`);
    expect(r.stdout).toContain('VERSION 0.113.0');
    expect(r.stdout).toContain(`${root}/bin/update-run`);
    expect(r.stdout).toContain('docs/installation.md#skill-references');
  });

  test('absent reference on linked-worktree checkout names setup from stable checkout instead of update-run', () => {
    const { home, root } = setupRefFixture('worktree', { linkedWorktree: true, version: '0.113.0' });
    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-missing', '--expect', '0123456789abcdef'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('SKILL_REFERENCE_MISSING: /review-and-prep ref conditional-missing');
    expect(r.stdout).toContain('cause: absent');
    expect(r.stdout).toContain('linked worktree');
    expect(r.stdout).toContain('run setup --host auto from your stable gstack-extend checkout');
    expect(r.stdout).not.toContain(`${root}/bin/update-run`);
  });

  test('unreadable reference prints SKILL_REFERENCE_MISSING with unreadable cause and exits 1', () => {
    const { home, root } = setupRefFixture('unreadable', { version: '0.113.0' });
    const refDir = join(root, 'skills', 'references', 'review-and-prep');
    mkdirSync(refDir, { recursive: true });
    // A directory at the file path is always non-regular even if running as root.
    const refPath = join(refDir, 'conditional-dir.md');
    mkdirSync(refPath);

    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-dir', '--expect', '0123456789abcdef'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('SKILL_REFERENCE_MISSING: /review-and-prep ref conditional-dir');
    expect(r.stdout).toContain('cause: unreadable');
    expect(r.stdout).toContain('VERSION 0.113.0');
    expect(r.stdout).toContain('docs/installation.md#skill-references');
  });

  test('digest mismatch prints SKILL_REFERENCE_STALE with expected/actual digests and restart/setup fix, no body', () => {
    const { home, root } = setupRefFixture('stale', { version: '0.113.0' });
    const refDir = join(root, 'skills', 'references', 'review-and-prep');
    mkdirSync(refDir, { recursive: true });
    const body = 'SECRET_BODY_DO_NOT_PRINT\n';
    writeFileSync(join(refDir, 'conditional-stale.md'), body);
    const actual = refDigest(body);

    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-stale', '--expect', 'deadbeef01234567'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('SKILL_REFERENCE_STALE: /review-and-prep ref conditional-stale');
    expect(r.stdout).toContain('cause: digest-mismatch');
    expect(r.stdout).toContain('expected deadbeef01234567');
    expect(r.stdout).toContain(`actual ${actual}`);
    expect(r.stdout).toContain('restart /review-and-prep');
    expect(r.stdout).toContain(`"${root}/setup" --host auto`);
    expect(r.stdout).not.toContain('SECRET_BODY_DO_NOT_PRINT');
  });

  test('no root prints SKILL_REFERENCE_MISSING with cause no-root and existing install message', () => {
    const home = mkdtempSync(join(baseTmp, 'ref-noroot-'));
    const r = spawnSync(
      PREAMBLE_SRC,
      ['review-and-prep', '--ref', 'conditional-x', '--expect', '0123456789abcdef'],
      { env: scopedEnv(home), encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('SKILL_REFERENCE_MISSING: /review-and-prep ref conditional-x');
    expect(r.stdout).toContain('cause: no-root; root none; VERSION unknown');
    expect(r.stdout).toContain('No gstack-extend install found under ~/.claude or ~/.codex.');
  });

  test('usage errors print SKILL_REFERENCE_USAGE to stderr and exit 2', () => {
    const home = mkdtempSync(join(baseTmp, 'ref-usage-'));
    const badCalls: string[][] = [
      ['review-and-prep', '--ref', 'conditional-x'], // missing --expect
      ['review-and-prep', '--expect', '0123456789abcdef'], // missing --ref
      ['review-and-prep', '--lines', ''], // explicit empty argument cannot fall through to regular start
      ['review-and-prep', '--bogus', '--ref', 'conditional-x', '--expect', '0123456789abcdef'],
      ['review-and-prep', '--ref', '../escape', '--expect', '0123456789abcdef'], // traversal
      ['review-and-prep', '--ref', 'conditional-x', '--expect', 'not-hex'], // bad digest
      ['review-and-prep', '--ref', 'conditional-x', '--expect', '0123456789abcdef', '--lines', '5-2'], // reversed range
      ['review-and-prep', '--ref', 'conditional-x', '--expect', '0123456789abcdef', '--lines', '0-5'], // 0-based
      ['review-and-prep', '--ref', 'conditional-x', '--expect', '0123456789abcdef', '--lines', '1-9999999999999999999999'],
      ['review-and-prep', '--ref', 'conditional-x', '--expect', '0123456789abcdef', '--root'], // conflicting flag
    ];
    for (const args of badCalls) {
      const r = spawnSync(PREAMBLE_SRC, args, { env: scopedEnv(home), encoding: 'utf8' });
      expect(r.status, args.join(' ')).toBe(2);
      expect(r.stderr, args.join(' ')).toContain('SKILL_REFERENCE_USAGE:');
      expect(r.stderr.trimEnd().split('\n'), args.join(' ')).toHaveLength(1);
      expect(r.stdout, args.join(' ')).toBe('');
    }
  });
});

describe('bin/lib/preamble.sh — digest-pinned history (Track 113C)', () => {
  const skill = 'review-and-prep';
  const ref = 'conditional-sample';
  const relative = `skills/references/${skill}/${ref}.md`;
  const before = 'old first line\nold second line\n';
  const after = 'new first line\n';

  function git(root: string, ...args: string[]): string {
    const r = spawnSync('git', ['-C', root, ...args], { env: GIT_ENV, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    return r.stdout.trim();
  }

  function read(home: string, digest: string, extra: Record<string, string> = {}, lines: string[] = []) {
    return spawnSync(PREAMBLE_SRC, [skill, '--ref', ref, '--expect', digest, ...lines], {
      env: scopedEnv(home, { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', ...extra }),
      encoding: 'utf8',
      timeout: 10_000,
    });
  }

  function fixture() {
    const home = mkdtempSync(join(baseTmp, 'ref-history-'));
    const root = makeEmptyRepo(home);
    const path = join(root, relative);
    mkdirSync(join(root, 'skills', 'references', skill), { recursive: true });
    writeUpdateCheck(root);
    writePointer(home, 'claude', skill, root);
    writeFileSync(path, before);
    writeFileSync(join(root, 'VERSION'), '0.136.0\n');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'original reference');

    function upgrade() {
      writeFileSync(path, after);
      writeFileSync(join(root, 'VERSION'), '0.137.1\n');
      git(root, 'add', '.');
      git(root, 'commit', '-qm', 'upgraded reference');
    }
    return { home, root, path, upgrade };
  }

  function staleLine(root: string, digest: string) {
    return `SKILL_REFERENCE_STALE: /${skill} ref ${ref} (cause: digest-mismatch; expected ${digest}; actual ${refDigest(after)}; path ${join(root, relative)}; root ${root}; VERSION 0.137.1) Fix: restart /${skill} so the loaded skill matches checkout VERSION 0.137.1; if it still differs, run "${root}/setup" --host auto from the checkout this host should use. See docs/installation.md#skill-references\n`;
  }

  test('old and new stages each read their digest across an in-place upgrade', () => {
    const { home, upgrade } = fixture();
    const pinned = refDigest(before);
    const output = `1: old first line\n2: old second line\nREFERENCE_END ${skill}/${ref} lines=2 digest=${pinned}\n`;
    expect(read(home, pinned).stdout).toBe(output);
    upgrade();

    const oldStage = read(home, pinned);
    expect(oldStage.status).toBe(0);
    expect(oldStage.stdout).toBe(output);
    expect(oldStage.stderr).toBe('');
    const chunk = read(home, pinned, {}, ['--lines', '2-2']);
    expect(chunk.status).toBe(0);
    expect(chunk.stdout).toBe(output.slice(output.indexOf('2: ')));
    const latest = refDigest(after);
    const newStage = read(home, latest);
    expect(newStage.status).toBe(0);
    expect(newStage.stdout).toBe(`1: new first line\nREFERENCE_END ${skill}/${ref} lines=1 digest=${latest}\n`);
    expect(newStage.stderr).toBe('');
  });

  test('uses a ref beyond HEAD after rollback and ignores inherited git routing', () => {
    const { home, root, upgrade } = fixture();
    upgrade();
    git(root, 'checkout', '-qb', 'rolled-back', 'HEAD^');
    const other = makeEmptyRepo(home);
    const result = read(home, refDigest(after), { GIT_DIR: join(other, '.git'), GIT_WORK_TREE: other });
    expect(result.status).toBe(0);
    expect(result.stdout).toStartWith('1: new first line\n');
    expect(result.stderr).toBe('');
  });

  test('recovers the previous main reference after a merge keeps the topic version', () => {
    const { home, root, path, upgrade } = fixture();
    git(root, 'checkout', '-qb', 'topic');
    writeFileSync(path, 'topic version\n');
    git(root, 'add', relative);
    git(root, 'commit', '-qm', 'topic reference');
    git(root, 'checkout', '-q', 'main');
    upgrade();
    git(root, 'merge', '-q', '--no-ff', '-X', 'theirs', 'topic');
    git(root, 'branch', '-d', 'topic');
    expect(readFileSync(path, 'utf8')).toBe('topic version\n');

    const pinned = refDigest(after);
    const found = read(home, pinned);
    expect(found.status, found.stderr).toBe(0);
    expect(found.stdout).toBe(`1: new first line\nREFERENCE_END ${skill}/${ref} lines=1 digest=${pinned}\n`);
  });

  test('history lookup leaves Git commit signature verification off', () => {
    const { home, root, upgrade } = fixture();
    upgrade();
    const commitPath = join(home, 'signed-commit');
    const signature = [
      'gpgsig -----BEGIN PGP SIGNATURE-----',
      ' ',
      ' Zml4dHVyZQ==',
      ' -----END PGP SIGNATURE-----',
    ].join('\n');
    const commit = git(root, 'cat-file', 'commit', 'HEAD');
    writeFileSync(commitPath, commit.replace('\n\n', '\n' + signature + '\n\n') + '\n');
    const signedCommit = git(root, 'hash-object', '-w', '-t', 'commit', commitPath);
    git(root, 'update-ref', 'HEAD', signedCommit);
    const verifier = join(home, 'verifier');
    writeFileSync(verifier, '#!/bin/sh\nprintf "invoked\\n" > "$PREAMBLE_TEST_VERIFY_LOG"\nexit 1\n', { mode: 0o755 });
    git(root, 'config', 'gpg.program', verifier);
    git(root, 'config', 'log.showSignature', 'true');
    git(root, 'config', 'log.follow', 'true');

    const found = read(home, refDigest(before), { PREAMBLE_TEST_VERIFY_LOG: join(home, 'verification.log') });
    expect(found.status, found.stderr).toBe(0);
    expect(found.stdout).toStartWith('1: old first line\n');
    expect(readdirSync(home)).not.toContain('verification.log');
  });

  test('matches a deleted reference and keeps the missing line for a different digest', () => {
    const { home, root } = fixture();
    git(root, 'rm', '--', relative);
    git(root, 'commit', '-qm', 'remove reference');
    const found = read(home, refDigest(before));
    expect(found.status).toBe(0);
    expect(found.stdout).toStartWith('1: old first line\n');
    const missing = read(home, refDigest(after));
    expect(missing.status).toBe(1);
    expect(missing.stdout).toBe(`SKILL_REFERENCE_MISSING: /${skill} ref ${ref} (cause: absent; path ${join(root, relative)}; root ${root}; VERSION 0.136.0) Fix: run "${root}/bin/update-run" "${root}" (or git -C "${root}" status -- skills/references if the checkout has local changes). See docs/installation.md#skill-references\n`);
    expect(missing.stderr).toBe('preamble: checked live checkout; git history: searched (2 commits examined).\n');
  });

  test('reports stale bytes from the live checkout and distinguishes a failed history read', () => {
    const { home, root, upgrade } = fixture();
    upgrade();
    const digest = '0000000000000000';
    const exhausted = read(home, digest);
    expect(exhausted.status).toBe(1);
    expect(exhausted.stdout).toBe(staleLine(root, digest));
    expect(exhausted.stderr).toBe('preamble: checked live checkout; git history: searched (2 commits examined).\n');

    const bin = join(home, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'git'),
      `#!/bin/sh\n[ "$4" != log ] || exit 1\nexec "${Bun.which('git')}" "$@"\n`,
      { mode: 0o755 });
    const failed = read(home, digest, { PATH: `${bin}:${process.env.PATH}` });
    expect(failed.status).toBe(1);
    expect(failed.stdout).toBe(exhausted.stdout);
    expect(failed.stderr).toBe('preamble: checked live checkout; git history: failed (0 commits examined).\n');
  });

  test('skips a historical symlink blob and serves an older regular file', () => {
    const { home, root, path, upgrade } = fixture();
    rmSync(path);
    symlinkSync('symlink-target', path);
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'replace reference with a symlink');
    rmSync(path);
    upgrade();
    const found = read(home, refDigest(before));
    expect(found.status).toBe(0);
    expect(found.stdout).toStartWith('1: old first line\n');
    const symlink = read(home, refDigest('symlink-target'));
    expect(symlink.status).toBe(1);
    expect(symlink.stdout).toBe(staleLine(root, refDigest('symlink-target')));
    expect(symlink.stderr).toBe('preamble: checked live checkout; git history: searched (3 commits examined).\n');
  });

  test('a shallow install recovers only from local history', () => {
    const { home, root, upgrade } = fixture();
    upgrade();
    const shallow = join(home, 'shallow');
    git(root, 'clone', '-q', '--no-local', '--depth=1', root, shallow);
    writePointer(home, 'claude', skill, shallow);
    const result = read(home, refDigest(before));
    expect(result.status).toBe(1);
    expect(result.stdout).toBe(staleLine(shallow, refDigest(before)));
    expect(result.stderr).toBe('preamble: checked live checkout; git history: searched (1 commits examined).\n');
  });

  test('keeps missing output without searching available history when no digest utility is installed', () => {
    const { home, path } = fixture();
    rmSync(path);
    const bin = join(home, 'bin');
    mkdirSync(bin);
    for (const tool of ['bash', 'readlink', 'grep', 'git', 'mktemp', 'cat', 'awk', 'rm']) {
      symlinkSync(Bun.which(tool)!, join(bin, tool));
    }

    const missing = read(home, refDigest(before), { PATH: bin });
    expect(missing.status).toBe(1);
    expect(missing.stdout).toStartWith('SKILL_REFERENCE_MISSING: /review-and-prep ref conditional-sample (cause: absent;');
    expect(missing.stderr).toBe('');
  });

  test('a non-git install nested in a git checkout cannot use the parent history', () => {
    const { home, root } = fixture();
    const nested = join(root, 'nested');
    const path = join(nested, relative);
    mkdirSync(join(nested, 'skills', 'references', skill), { recursive: true });
    writeUpdateCheck(nested);
    writePointer(home, 'claude', skill, nested);
    writeFileSync(join(nested, 'VERSION'), '0.137.1\n');
    writeFileSync(path, after);
    const result = read(home, refDigest(before));
    expect(result.status).toBe(1);
    expect(result.stdout).toBe(staleLine(nested, refDigest(before)));
    expect(result.stderr).toBe('preamble: checked live checkout; git history: not searched (0 commits examined).\n');
  });
});
