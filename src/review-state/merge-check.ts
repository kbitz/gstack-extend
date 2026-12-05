import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { truncate80 } from './state.ts';
import { cleanGitEnv } from './store.ts';

export const MERGE_CHECK_USAGE = 'bin/review-state merge-check --merge SHA --base-tip SHA --head SHA --evidence DIR (--product-spec PATH | --no-product-spec)';
export const mergeCheckUsageFix = 'Rerun as: ' + MERGE_CHECK_USAGE + ', each flag once, SHAs full lowercase hex, exactly one of --product-spec PATH or --no-product-spec (see merge-check --help). In /review-and-prep a merge-check refusal declines the merge as command-failed (conditional-post-audit-reuse.md); it is not a run-state failure and never the Degraded path.';
export const mergeCheckInternalFix = 'merge-check is not a run-state call. Decline this merge as command-failed, keep merge-check.err, and do not rerun or take the Degraded path.';

export const mergeCheckDeclineContexts = [
  'named-risk: merge-bases=<n>',
  'named-risk: empty-delta',
  'named-risk: pr-delta-changed',
  'named-risk: patch-id-lines=<n>',
  'named-risk: spec-path <path>',
  'named-risk: <git --version output> (needs Git 2.39+)',
] as const;

export const mergeCheckFailureContexts = [
  'evidence missing|symlink|inputs-missing|unreadable|exists',
  '<capture> exit <n>',
  '<capture> spawn-failed <enoent|eacces|timeout|overflow|error|signal NAME>',
  'parents count=<n>',
  'pr-merge-base count=<n>',
  '<capture> write-failed',
  'forward|reverse missing|unreadable|malformed|outside-list',
  'guard no-failed-leg',
  'base-paths|pr-paths|before.diff|after.diff|merge-local-paths|git-version unparsable',
];
export const mergeCheckExample = MERGE_CHECK_USAGE
  .replace(/SHA/g, '0123456789abcdef0123456789abcdef01234567')
  .replace('DIR', '/tmp/named-risk-evidence')
  .replace('(--product-spec PATH | --no-product-spec)', '--product-spec docs/SPEC.md');

export function mergeCheckHelp(): string {
  return [
    'named-risk check for a guard-failed late base merge (not the H-F verified base-merge check)',
    '',
    'Usage: ' + MERGE_CHECK_USAGE,
    '  --merge, --base-tip, --head: full lowercase 40- or 64-hex SHAs',
    '  --evidence: absolute path to a fresh directory (a real directory, not a symbolic link) containing inputs.txt, forward.nul, reverse.nul',
    '  --product-spec: repository-relative product spec path, or --no-product-spec when none is named',
    '  Hit lists contain NUL-terminated paths. A list with no hits is an empty file.',
    '  merge-check writes only capture files in --evidence, exclusively.',
    '',
    'Results: merge, head, baseTip, result',
    '  named-risk: fields, guard, overlap, forward, reverse',
    '  decline: context, detail',
    '  command-failed: context, retry, side_effects, stderr_file when a Git capture failed, detail',
    'Decline contexts: ' + mergeCheckDeclineContexts.join('; '),
    'Failure contexts: merge-check <step> <cause> (' + mergeCheckFailureContexts.join('; ') + ')',
    'Example: ' + mergeCheckExample,
    '',
    'Exit codes: 0 verdict, 1 command-failed, 2 usage, 5 internal error',
    'Docs: docs/workflow-handoffs.md#doc-audit-named-risk',
    '',
  ].join('\n');
}

export function mergeCheckSourceHash(): string {
  return createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');
}

type Binding = { merge: string; head: string; baseTip: string };
type Inputs = Binding & { evidence: string; productSpec?: string };
export class MergeCheckUsageError extends Error {}

const valueFlags = ['--merge', '--base-tip', '--head', '--evidence', '--product-spec'];
const shaPattern = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

export function repoPath(path: string): boolean {
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

export function isAbsoluteNulFree(path: string): boolean {
  return isAbsolute(path) && !path.includes('\0');
}

export function evidenceDirectoryState(path: string): 'symlink' | 'missing' | 'directory' {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) return 'symlink';
  if (!stat?.isDirectory()) return 'missing';
  return 'directory';
}

export function readRegularInput(path: string): Buffer {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    if (!fstatSync(fd).isFile()) throw new Error('expected a regular file');
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

function parseArgs(argv: string[]): Inputs {
  const flags = new Map<string, string>();
  const label = (value: string) => JSON.stringify(truncate80(value));
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const flag = arg.split('=', 1)[0]!;
    if (flag !== '--no-product-spec' && !valueFlags.includes(flag)) {
      throw new MergeCheckUsageError('unknown argument ' + label(arg));
    }
    if (arg !== flag) throw new MergeCheckUsageError(flag + '=value form is not accepted: ' + label(arg));
    if (flags.has(flag)) throw new MergeCheckUsageError('duplicate ' + flag + ' flag');
    if (flag === '--no-product-spec') {
      flags.set(flag, '');
      continue;
    }
    const value = argv[++i];
    if (value === undefined || valueFlags.includes(value) || value === '--no-product-spec') {
      throw new MergeCheckUsageError(flag + ' requires a value');
    }
    flags.set(flag, value);
  }

  function requireValue(flag: string, valid: (value: string) => boolean, requirement: string): string {
    const value = flags.get(flag);
    if (value === undefined) throw new MergeCheckUsageError(flag + ' is required');
    if (!valid(value)) throw new MergeCheckUsageError(flag + ' requires ' + requirement + ': ' + label(value));
    return value;
  }
  const fullSha = (flag: string) => requireValue(flag, (value) => shaPattern.test(value), 'a full lowercase 40- or 64-hex SHA');
  const merge = fullSha('--merge');
  const head = fullSha('--head');
  const baseTip = fullSha('--base-tip');
  const evidence = resolve(requireValue('--evidence', isAbsoluteNulFree, 'an absolute path'));
  if (flags.has('--product-spec') === flags.has('--no-product-spec')) {
    throw new MergeCheckUsageError('pass exactly one of --product-spec PATH or --no-product-spec');
  }
  const productSpec = flags.has('--product-spec')
    ? requireValue('--product-spec', (value) => repoPath(value) && !/[\u0000\uFFFD]/u.test(value), 'a repository-relative path without empty, dot, or replacement-character segments')
    : undefined;
  return { merge, head, baseTip, evidence, productSpec };
}

const pathPins = ['--no-renames', '--no-ext-diff', '--no-textconv', '--ignore-submodules=none', '--no-relative'];
const guardDiff = ['diff', ...pathPins, '--name-only', '-z'];
const deltaDiff = [
  '-c', 'diff.suppressBlankEmpty=false', 'diff', '--no-color', '--binary', '--unified=3',
  '--inter-hunk-context=0', '--diff-algorithm=myers', '--indent-heuristic', '--submodule=short', ...pathPins,
];
export const mergeCheckDiffArgs = {
  'base-paths': [...guardDiff, '<merge>^1...<merge>^2'],
  'pr-paths': [...guardDiff, '<base-tip>...<head>'],
  'before.diff': [...deltaDiff, '<mb>', '<merge>^1'],
  'after.diff': [...deltaDiff, '<merge>^2', '<merge>'],
  'merge-local-paths': [...deltaDiff, '--name-only', '-z', '<mb>', '<merge>^1'],
  'merge-result-paths': [...deltaDiff, '--name-only', '-z', '<merge>^2', '<merge>'],
};
export const mergeCheckPatchIdArgs = ['patch-id', '--verbatim'];
export const mergeCheckMergeBaseArgs = ['merge-base', '--all', '<merge>^1', '<merge>^2'];

const captureNames = [
  'parents', 'pr-merge-base', ...Object.keys(mergeCheckDiffArgs), 'merge-base', 'patch-id-before', 'patch-id-after', 'git-version',
];
const captureSuffixes = ['out', 'err', 'status'];

export type GitRunner = (args: string[], options: { stdin?: Uint8Array; env: NodeJS.ProcessEnv }) => {
  status: number | null;
  signal: string | null;
  stdout: Uint8Array;
  stderr: Uint8Array;
  error?: Error;
};
const gitLimits = { commandTimeoutMs: 120_000, overallTimeoutMs: 240_000, maxBuffer: 256 * 1024 * 1024 };

export function createMergeCheckGitRunner(cwd: string, limits: typeof gitLimits = gitLimits): GitRunner {
  const deadline = performance.now() + limits.overallTimeoutMs;
  return (args, { stdin, env }) => {
    const remaining = Math.floor(deadline - performance.now());
    if (remaining <= 0) {
      const error = Object.assign(new Error('merge-check Git deadline exceeded'), { code: 'ETIMEDOUT' });
      return { status: null, signal: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), error };
    }
    const res = spawnSync('git', args, { cwd, env, input: stdin, timeout: Math.min(remaining, limits.commandTimeoutMs), maxBuffer: limits.maxBuffer });
    return { ...res, stdout: res.stdout ?? Buffer.alloc(0), stderr: res.stderr ?? Buffer.alloc(0) };
  };
}

function errno(err: unknown): string | undefined {
  return (err as NodeJS.ErrnoException | undefined)?.code;
}

export function spawnCause(result: ReturnType<GitRunner>): string | undefined {
  if (result.error) {
    switch (errno(result.error)) {
      case 'ENOENT': return 'enoent';
      case 'EACCES': return 'eacces';
      case 'ETIMEDOUT': return 'timeout';
      case 'ENOBUFS':
      case 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER': return 'overflow';
      default: return 'error';
    }
  }
  if (result.signal) return 'signal ' + result.signal;
  if (result.status === null) return 'error';
}

export function nulPaths(bytes: Buffer): string[] | null {
  if (bytes.length === 0) return [];
  if (bytes.at(-1) !== 0) return null;
  // Latin-1 maps each byte to a distinct code unit for lossless set operations.
  const paths = bytes.toString('latin1').slice(0, -1).split('\0');
  return paths.every(repoPath) ? [...new Set(paths)] : null;
}

export function displayPath(path: string): string {
  const bytes = Buffer.from(path, 'latin1');
  const decoded = bytes.toString('utf8');
  return !Buffer.from(decoded).equals(bytes) || /[;,=|\x60<>\p{Cc}\p{Cf}]/u.test(decoded) ? '[unsafe path]' : decoded;
}

const hunkHeader = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@(?: [\s\S]*)?$/;
const indexPrefix = Buffer.from('index ');
const hunkPrefix = Buffer.from('@@');
const filePrefix = Buffer.from('diff --git ');
const noNewline = Buffer.from('\\ No newline at end of file');

function begins(line: Buffer, prefix: Buffer): boolean {
  return line.subarray(0, prefix.length).equals(prefix);
}

function* normalizedLines(diff: Buffer): Generator<Buffer, string | undefined> {
  let oldLines = 0;
  let newLines = 0;
  let inHunk = false;
  let lineNumber = 0;
  let offset = 0;
  while (offset < diff.length) {
    const lf = diff.indexOf(10, offset);
    const start = offset;
    const line = diff.subarray(start, lf === -1 ? diff.length : lf);
    offset = lf === -1 ? diff.length : lf + 1;
    lineNumber++;
    if (inHunk) {
      if (line.equals(noNewline)) {
        yield diff.subarray(start, offset);
        continue;
      }
      if (oldLines > 0 || newLines > 0) {
        const kind = line[0];
        if (kind !== 32 && kind !== 45 && kind !== 43) return 'line ' + lineNumber + ': expected a hunk body line';
        if (kind !== 43) oldLines--;
        if (kind !== 45) newLines--;
        if (oldLines < 0 || newLines < 0) return 'line ' + lineNumber + ': expected a hunk body line within the announced counts';
        yield diff.subarray(start, offset);
        continue;
      }
      if (!begins(line, hunkPrefix) && !begins(line, filePrefix)) {
        return 'line ' + lineNumber + ': expected a hunk header, diff --git, or end of diff';
      }
      inHunk = false;
    }
    if (begins(line, hunkPrefix)) {
      const header = hunkHeader.exec(line.toString('latin1'));
      if (!header) return 'line ' + lineNumber + ': expected a valid hunk header';
      oldLines = Number(header[1] ?? 1);
      newLines = Number(header[2] ?? 1);
      if (!Number.isSafeInteger(oldLines) || !Number.isSafeInteger(newLines)) return 'line ' + lineNumber + ': expected valid hunk counts';
      inHunk = true;
    } else if (!begins(line, indexPrefix)) {
      yield diff.subarray(start, offset);
    }
  }
  if (oldLines > 0 || newLines > 0) return 'line ' + (lineNumber + 1) + ': expected a hunk body line before end of diff';
}

function asBuffer(bytes: Uint8Array): Buffer {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function compareNormalizedDiffs(before: Uint8Array, after: Uint8Array): { equal: boolean } | { side: 'before' | 'after'; detail: string } {
  const left = normalizedLines(asBuffer(before));
  const right = normalizedLines(asBuffer(after));
  let equal = true;
  let a = left.next();
  let b = right.next();
  // Validate the remaining hunks even after finding a difference.
  while (!a.done || !b.done) {
    if (a.done || b.done || !a.value.equals(b.value)) equal = false;
    if (!a.done) a = left.next();
    if (!b.done) b = right.next();
  }
  if (a.value) return { side: 'before', detail: a.value };
  if (b.value) return { side: 'after', detail: b.value };
  return { equal };
}

type Leg = 'overlap' | 'forward' | 'reverse';
export type MergeCheckResult = Binding & (
  | { result: 'named-risk'; fields: string; guard: Leg[]; overlap: string[]; forward: string[]; reverse: string[] }
  | { result: 'decline'; context: string; detail: string }
  | { result: 'command-failed'; context: string; retry: 'after-fix' | 'never'; side_effects: 'none' | 'partial'; stderr_file?: string; detail?: string }
);

class CheckFailure extends Error {
  constructor(readonly step: string, readonly cause: string, readonly stderrFile?: string, readonly detail?: string) {
    super(['merge-check', step, cause].join(' '));
  }
}

function lines(bytes: Buffer): string[] {
  if (bytes.length === 0) return [];
  return bytes.toString('latin1').replace(/\n$/, '').split('\n');
}

export function runMergeCheck(argv: string[], options: { cwd: string; env: NodeJS.ProcessEnv; runGit?: GitRunner }): MergeCheckResult {
  const { merge, head, baseTip, evidence, productSpec } = parseArgs(argv);
  const binding = { merge, head, baseTip };
  const runGit = options.runGit ?? createMergeCheckGitRunner(options.cwd);
  const env = {
    ...cleanGitEnv(options.env),
    GIT_DIFF_OPTS: '',
    GIT_NO_REPLACE_OBJECTS: '1',
    GIT_NO_LAZY_FETCH: options.env.GIT_NO_LAZY_FETCH,
    GIT_ALLOW_PROTOCOL: options.env.GIT_ALLOW_PROTOCOL,
    GIT_PROTOCOL_FROM_USER: options.env.GIT_PROTOCOL_FROM_USER,
    GIT_TERMINAL_PROMPT: options.env.GIT_TERMINAL_PROMPT,
  };
  let wroteCapture = false;

  function capture(name: string, args: string[], stdin?: Buffer) {
    const res = runGit(args, { env, stdin });
    const stdout = asBuffer(res.stdout);
    const stderr = asBuffer(res.stderr);
    const spawn = spawnCause(res);
    const cause = spawn ? 'spawn-failed ' + spawn : 'exit ' + res.status;
    const stderrFile = name + '.err';
    const savedStderr = spawn
      ? Buffer.concat([stderr, Buffer.from([stderr.length ? '\n' : '', spawn, ': ', res.error?.message ?? 'Git did not exit normally', '\n'].join(''))])
      : stderr;
    try {
      for (const [suffix, content] of [['out', stdout], ['err', savedStderr], ['status', (spawn ? cause : res.status) + '\n']] as const) {
        const fd = openSync(join(evidence, name + '.' + suffix), 'wx', 0o600);
        wroteCapture = true;
        try {
          writeFileSync(fd, content);
        } finally {
          closeSync(fd);
        }
      }
    } catch {
      throw new CheckFailure(name, 'write-failed');
    }
    if (spawn) throw new CheckFailure(name, cause, stderrFile);
    return { stdout, stderr, status: res.status, failure: new CheckFailure(name, cause, stderrFile) };
  }

  function checked(name: string, args: string[]): Buffer {
    const res = capture(name, args);
    if (res.status !== 0) throw res.failure;
    return res.stdout;
  }

  function decline(context: string, detail: string): MergeCheckResult {
    return { ...binding, result: 'decline', context: 'named-risk: ' + context, detail };
  }

  function hitList(leg: 'forward' | 'reverse', side: string[]): string[] {
    let bytes: Buffer;
    try {
      bytes = readRegularInput(join(evidence, leg + '.nul'));
    } catch (err) {
      const code = errno(err);
      if (code === 'ENOENT') throw new CheckFailure(leg, 'missing');
      throw new CheckFailure(leg, 'unreadable', undefined, code ?? 'not-regular-file');
    }
    const hits = nulPaths(bytes);
    if (!hits) throw new CheckFailure(leg, 'malformed');
    const hitSet = new Set(hits);
    const ordered = side.filter((path) => hitSet.has(path));
    if (ordered.length !== hits.length) throw new CheckFailure(leg, 'outside-list');
    return ordered;
  }

  function substitute(args: string[], mb = ''): string[] {
    return args.map((arg) => arg.replaceAll('<merge>', merge).replace('<mb>', mb)
      .replace('<base-tip>...<head>', baseTip + '...' + head));
  }

  function diff(name: keyof typeof mergeCheckDiffArgs, mb = ''): Buffer {
    return checked(name, substitute(mergeCheckDiffArgs[name], mb));
  }

  function paths(name: keyof typeof mergeCheckDiffArgs): string[] {
    const list = nulPaths(diff(name));
    if (!list) throw new CheckFailure(name, 'unparsable');
    return list;
  }

  function preflight() {
    try {
      const state = evidenceDirectoryState(evidence);
      if (state === 'symlink') throw new CheckFailure('evidence', 'symlink');
      if (state === 'missing') throw new CheckFailure('evidence', 'missing');
      readRegularInput(join(evidence, 'inputs.txt'));
      for (const name of captureNames) {
        for (const suffix of captureSuffixes) {
          if (lstatSync(join(evidence, name + '.' + suffix), { throwIfNoEntry: false })) throw new CheckFailure('evidence', 'exists');
        }
      }
    } catch (err) {
      if (err instanceof CheckFailure) throw err;
      const code = errno(err);
      if (code === 'ENOENT') throw new CheckFailure('evidence', 'inputs-missing');
      throw new CheckFailure('evidence', 'unreadable', undefined, code ?? 'not-regular-file');
    }
  }

  function evaluate(): MergeCheckResult {
    preflight();
    const parents = capture('parents', ['rev-parse', merge + '^@']);
    if (parents.status !== 0) throw parents.failure;
    const parentCount = lines(parents.stdout).length;
    if (parentCount !== 2) throw new CheckFailure('parents', 'count=' + parentCount);

    const prBase = capture('pr-merge-base', ['merge-base', '--all', baseTip, head]);
    if (prBase.status !== 0 && !(prBase.status === 1 && prBase.stdout.length === 0 && prBase.stderr.length === 0)) throw prBase.failure;
    const prBaseCount = lines(prBase.stdout).length;
    if (prBaseCount !== 1) throw new CheckFailure('pr-merge-base', 'count=' + prBaseCount);

    const basePaths = paths('base-paths');
    const prPaths = paths('pr-paths');
    const prSet = new Set(prPaths);
    const legs = {
      overlap: basePaths.filter((path) => prSet.has(path)),
      forward: hitList('forward', prPaths),
      reverse: hitList('reverse', basePaths),
    };
    const guard = (['overlap', 'forward', 'reverse'] as const).filter((leg) => legs[leg].length > 0);
    if (!guard.length) throw new CheckFailure('guard', 'no-failed-leg');

    const base = capture('merge-base', substitute(mergeCheckMergeBaseArgs));
    if (base.status !== 0 && !(base.status === 1 && base.stdout.length === 0 && base.stderr.length === 0)) throw base.failure;
    const bases = lines(base.stdout);
    if (bases.length !== 1) return decline('merge-bases=' + bases.length, 'merge-base');
    const mb = bases[0]!;
    const before = diff('before.diff', mb);
    if (!before.length) return decline('empty-delta', 'before.diff');
    const after = diff('after.diff');
    if (!after.length) return decline('pr-delta-changed', 'after.diff');

    let beforeId: Buffer | undefined;
    for (const [name, input] of [['patch-id-before', before], ['patch-id-after', after]] as const) {
      const patch = capture(name, mergeCheckPatchIdArgs, input);
      if (patch.status !== 0) {
        const version = checked('git-version', ['--version']).toString('utf8').trim();
        const match = /^git version (\d+)\.(\d+)(?:[.a-zA-Z0-9()+ _-]*)$/.exec(version);
        if (!match) throw new CheckFailure('git-version', 'unparsable');
        const major = Number(match[1]);
        const minor = Number(match[2]);
        if (major < 2 || (major === 2 && minor < 39)) return decline(version + ' (needs Git 2.39+)', 'patch-id');
        throw patch.failure;
      }
      const count = lines(patch.stdout).length;
      if (count !== 1) return decline('patch-id-lines=' + count, 'patch-id-lines');
      if (beforeId && !beforeId.equals(patch.stdout)) return decline('pr-delta-changed', 'patch-id');
      beforeId = patch.stdout;
    }

    const normalized = compareNormalizedDiffs(before, after);
    if ('side' in normalized) throw new CheckFailure(normalized.side + '.diff', 'unparsable', undefined, normalized.detail);
    if (!normalized.equal) return decline('pr-delta-changed', 'normalized-diff');

    const local = diff('merge-local-paths', mb);
    if (!local.equals(diff('merge-result-paths'))) return decline('pr-delta-changed', 'paths');
    const localPaths = nulPaths(local);
    if (!localPaths) throw new CheckFailure('merge-local-paths', 'unparsable');
    const specBytes = productSpec === undefined ? undefined : Buffer.from(productSpec).toString('latin1');
    for (const list of [basePaths, prPaths, localPaths]) {
      const spec = list.find((path) => path === specBytes || /^spec(?:\.|$)/i.test(path.slice(path.lastIndexOf('/') + 1)));
      if (spec !== undefined) return decline('spec-path ' + displayPath(spec), 'spec-path');
    }

    const firstThree = (list: string[]) => list.slice(0, 3).map(displayPath);
    const receiptPaths = firstThree([...new Set([...legs.overlap, ...legs.forward, ...legs.reverse])]);
    const patchId = beforeId!.toString('latin1').split(/\s+/, 1)[0];
    return {
      ...binding,
      result: 'named-risk',
      fields: ['merge=' + merge, 'guard=' + guard.join(','), 'paths=' + receiptPaths.join(','), 'pr-delta=' + patchId].join('; '),
      guard,
      overlap: firstThree(legs.overlap),
      forward: firstThree(legs.forward),
      reverse: firstThree(legs.reverse),
    };
  }

  try {
    return evaluate();
  } catch (err) {
    if (!(err instanceof CheckFailure)) throw err;
    const retry = err.step === 'evidence' || (
      (err.step === 'forward' || err.step === 'reverse') && ['missing', 'unreadable', 'malformed'].includes(err.cause)
    );
    return {
      ...binding,
      result: 'command-failed',
      context: err.message,
      retry: retry ? 'after-fix' : 'never',
      side_effects: wroteCapture ? 'partial' : 'none',
      ...(err.stderrFile ? { stderr_file: err.stderrFile } : {}),
      ...(err.detail ? { detail: err.detail } : {}),
    };
  }
}
