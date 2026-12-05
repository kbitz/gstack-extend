import { createHash } from 'node:crypto';
import { closeSync, lstatSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { createMergeCheckGitRunner, displayPath, evidenceDirectoryState, isAbsoluteNulFree, mergeCheckDiffArgs, nulPaths, readRegularInput, repoPath, spawnCause, type GitRunner } from './merge-check.ts';
import { isObj, truncate80 } from './state.ts';
import { cleanGitEnv } from './store.ts';

export const DOC_GUARD_USAGE = 'bin/review-state doc-guard --merge SHA --base-tip SHA --head SHA --evidence DIR --audit-id ID --doc-roots FILE --snapshot FILE --contracts FILE (--product-spec PATH | --no-product-spec)';
export const docGuardUsageFix = 'Rerun as: ' + DOC_GUARD_USAGE + ' (see doc-guard --help). Apply the guard decline rule after at most one corrected retry in a fresh evidence directory. This is not a run-state failure.';
export const docGuardInternalFix = 'Decline this merge as command-failed, retain doc-guard.err, and follow the guard decline rule without retrying or taking the Degraded path.';
export const docGuardCaptureNames = [
  'toplevel', 'side-merge-base', 'pr-merge-base', 'merge-in-head', 'side-in-base', 'base-paths', 'pr-paths',
  'head-tree', 'attribute-tree', 'check-attr', 'grep-forward', 'grep-reverse',
] as const;
export const docGuardFailureContexts = [
  'evidence missing|unreadable|symlink|exists',
  'contracts missing|unreadable|write-failed|malformed line <n> whitespace|control|encoding|uncovered <display path>|unknown-path <display path>',
  'binding merge-in-head|side-in-base',
  'terms newline-path|write-failed',
  '<capture> exit <n>',
  '<capture> spawn-failed <enoent|eacces|timeout|overflow|error|signal NAME>',
  '<capture> unparsable',
  '<capture> write-failed',
];
export const docGuardHistoryNames = ['CHANGELOG', 'CHANGES', 'HISTORY', 'NEWS', 'ROADMAP', 'TODO', 'TODOS', 'BACKLOG'];
const historyLayout = ['ROADMAP.md', 'roadmap-future.md', 'roadmap-shipped.md', 'TODOS.md'];
export const docGuardTermExclusions = ['CHANGELOG.md', 'VERSION'];
const evidenceFiles = [
  'contracts.txt', 'forward-terms.txt', 'reverse-terms.txt', 'forward.nul', 'reverse.nul',
  ...docGuardCaptureNames.flatMap((step) => ['out', 'err', 'status'].map((suffix) => step + '.' + suffix)),
];
const shaPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const docExtension = /\.(md|mdx|markdown|rst|adoc)$/i;
const invalidTextPath = /[\p{Cc}\p{Cs}\uFFFD]/u;
const guardFailed = 'merge-guard-failed';

export class DocGuardUsageError extends Error {}

export function docGuardSourceHash(): string {
  return sha256(readFileSync(new URL(import.meta.url)));
}

export function docGuardHelp(): string {
  return [
    'doc-guard — evaluate the documentation-audit merge guard against the --head tree',
    'Usage: ' + DOC_GUARD_USAGE,
    '  SHAs: full lowercase hex. FILE and DIR: absolute paths. Product spec: repository-relative.',
    '  --merge: a two-parent base merge already qualified by the caller.',
    '  --audit-id: matches the roots filename and snapshot audit_id.',
    '  --doc-roots: doc-roots-<audit_id>.txt with one UTF-8 root per LF line (comma parts also count).',
    '  --snapshot: JSON object with string audit_id and a docs array of repository-relative paths.',
    '  --contracts: UTF-8 lines of changed path TAB literal term (or - for none), covering all changed non-doc paths.',
    '  --evidence: fresh real directory; writes the contracts copy, terms, NUL hit files, and captures exclusively.',
    'Captures (.out, .err, .status): ' + docGuardCaptureNames.join(', '),
    'Results: merge, head, baseTip, auditId, productSpec, docRootsSha256, snapshotSha256, contractsSha256, result, retry, side_effects',
    '  pass: counts (basePaths, prPaths, searched.forward, searched.reverse, terms.forward, terms.reverse)',
    '  fail: counts, token, context, guard, overlap, forward, reverse',
    '  decline: token, context (doc-roots or snapshot missing|unreadable|malformed|audit-mismatch, merge-bases=<n>, pr-merge-bases=<n>)',
    '  command-failed: token, context, optional stderr_file',
    'Failure contexts: doc-guard <step> <cause> (' + docGuardFailureContexts.join('; ') + ')',
    'History exclusions: root or docs/ ' + docGuardHistoryNames.join(', ') + ' (bare name or doc extension); '
      + historyLayout.join(', ') + ' at root or directly under docs/; docs/todos/wi-<hex>.md; docs/archive/.',
    'Term exclusions: ' + docGuardTermExclusions.join(', ') + '. Changed history files contribute full paths only.',
    'Limits: Forward has no contract terms. Relative links to non-documentation files from nested documents and URL-encoded links can be missed. Substring matching can over-match.',
    'Example: ' + DOC_GUARD_USAGE.replaceAll('SHA', '0123456789abcdef0123456789abcdef01234567')
      .replace('DIR', '/tmp/guard').replace('ID', 'example').replace('FILE', '/tmp/doc-roots-example.txt')
      .replace('FILE', '/tmp/example-post.json').replace('FILE', '/tmp/contracts.txt')
      .replace('(--product-spec PATH | --no-product-spec)', '--no-product-spec'),
    'Exit codes: 0 verdict, 1 command-failed, 2 usage, 5 internal error',
    'Docs: docs/workflow-handoffs.md#doc-audit-merge-guard',
    '',
  ].join('\n');
}

function parseArgs(argv: string[]) {
  const required = ['--merge', '--base-tip', '--head', '--evidence', '--audit-id', '--doc-roots', '--snapshot', '--contracts'];
  const allowed = new Set([...required, '--product-spec', '--no-product-spec']);
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const flag = arg.split('=', 1)[0]!;
    if (!allowed.has(flag)) throw new DocGuardUsageError('unknown argument ' + JSON.stringify(truncate80(arg)));
    if (arg !== flag) throw new DocGuardUsageError(flag + '=value form is not accepted');
    if (flags.has(flag)) throw new DocGuardUsageError('duplicate ' + flag + ' flag');
    const value = flag === '--no-product-spec' ? '' : argv[++i];
    if (value === undefined || allowed.has(value.split('=', 1)[0]!)) {
      throw new DocGuardUsageError(flag + ' requires a value');
    }
    flags.set(flag, value);
  }
  if (flags.has('--product-spec') === flags.has('--no-product-spec')) {
    throw new DocGuardUsageError('pass exactly one of --product-spec PATH or --no-product-spec');
  }
  function take(flag: string, valid: (s: string) => boolean, expected: string): string {
    const value = flags.get(flag);
    if (value === undefined) throw new DocGuardUsageError(flag + ' is required');
    if (!valid(value)) throw new DocGuardUsageError(flag + ' requires ' + expected);
    return value;
  }
  const fullSha = (flag: string) => take(flag, (s) => shaPattern.test(s), 'a full lowercase 40- or 64-hex SHA');
  const absolute = (flag: string) => take(flag, isAbsoluteNulFree, 'an absolute path');
  return {
    merge: fullSha('--merge'), baseTip: fullSha('--base-tip'), head: fullSha('--head'),
    evidence: resolve(absolute('--evidence')), docRoots: absolute('--doc-roots'), snapshot: absolute('--snapshot'),
    contracts: absolute('--contracts'),
    auditId: take('--audit-id', (s) => s.length > 0 && !s.includes('/') && !invalidTextPath.test(s), 'a non-empty audit ID without slashes or control characters'),
    productSpec: flags.has('--product-spec')
      ? take('--product-spec', (s) => repoPath(s) && !/[\0\uFFFD]/u.test(s), 'a repository-relative product spec path')
      : null,
  };
}

type Leg = 'forward' | 'reverse';
type GuardLeg = 'overlap' | Leg;
type Capture = typeof docGuardCaptureNames[number];
type Token = 'docs-roots-unreadable' | typeof guardFailed | 'command-failed';
type Hashes = Record<'docRootsSha256' | 'snapshotSha256' | 'contractsSha256', string | null>;
type Counts = { basePaths: number; prPaths: number; searched: Record<Leg, number>; terms: Record<Leg, number> };
type Binding = Hashes & Pick<ReturnType<typeof parseArgs>, 'merge' | 'baseTip' | 'head' | 'auditId' | 'productSpec'>;
export type DocGuardResult = Binding & (
  | { result: 'pass'; counts: Counts; retry: 'never'; side_effects: 'evidence' }
  | { result: 'fail'; counts: Counts; guard: GuardLeg[]; overlap: string[]; forward: string[]; reverse: string[];
      token: typeof guardFailed; context: string; retry: 'never'; side_effects: 'evidence' }
  | { result: 'decline'; token: Exclude<Token, 'command-failed'>; context: string; retry: 'never'; side_effects: 'none' | 'evidence' }
  | { result: 'command-failed'; token: 'command-failed'; context: string; retry: 'never' | 'after-fix';
      side_effects: 'none' | 'partial'; stderr_file?: string }
);

class GuardFailure extends Error {
  constructor(
    readonly token: Token, readonly context: string, readonly retry: 'never' | 'after-fix' = 'never',
    readonly stderrFile?: string,
  ) {
    super(context);
  }
}

function commandFailure(step: string, cause: string, stderrFile?: string): GuardFailure {
  return new GuardFailure('command-failed', 'doc-guard ' + step + ' ' + cause,
    step === 'evidence' || step === 'contracts' ? 'after-fix' : 'never', stderrFile);
}

const sha256 = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');
const raw = (path: string): string => Buffer.from(path, 'utf8').toString('latin1');
const errCode = (err: unknown): string | undefined => (err as NodeJS.ErrnoException)?.code;
const isTextPath = (path: string): boolean => repoPath(path) && !invalidTextPath.test(path);

function readRoots(bytes: Buffer): string[] | null {
  const roots = new Set<string>();
  const normalize = (s: string) => s.replace(/^\.\//, '').replace(/\/+$/, '');
  for (const line of bytes.toString('utf8').split('\n')) {
    if (line === '') continue;
    if (invalidTextPath.test(line)) return null;
    const entries = [line, ...(line.includes(',') ? line.split(',').map((s) => s.trim()).filter(Boolean) : [])];
    for (const entry of entries) {
      const root = normalize(entry);
      if (entry !== '.' && !isTextPath(root)) return null;
      roots.add(raw(root));
    }
  }
  return [...roots];
}

function historyPath(path: string): boolean {
  if (path.startsWith('docs/archive/') || /^docs\/todos\/wi-[a-f0-9]+\.md$/.test(path)) return true;
  const local = path.startsWith('docs/') ? path.slice(5) : path;
  if (local.includes('/')) return false;
  if (historyLayout.includes(local)) return true;
  if (local.includes('.') && !docExtension.test(local)) return false;
  return docGuardHistoryNames.includes(local.replace(/\.[^.]+$/, '').toUpperCase());
}

function documentationPath(path: string, roots: string[], snapshotDocs: Set<string>, productSpec: string | null): boolean {
  return path.startsWith('docs/') || docExtension.test(path) || /(?:^|\/)(README|AGENTS|CLAUDE|CHANGELOG|SPEC)(\.txt)?$/i.test(path)
    || path === productSpec || snapshotDocs.has(path) || roots.some((root) => root === '.' || path === root || path.startsWith(root + '/'));
}

function indexContracts(bytes: Buffer, paths: string[], isDoc: (path: string) => boolean): string[] {
  const changed = new Set(paths);
  const covered = new Set<string>();
  const terms = new Set<string>();
  for (const [index, line] of bytes.toString('utf8').split('\n').entries()) {
    if (!line) continue;
    const malformed = (cause: string) => commandFailure('contracts', 'malformed line ' + (index + 1) + ' ' + cause);
    if (line.includes('\uFFFD')) throw malformed('encoding');
    if (!line.trim() && !/[\p{Cc}]/u.test(line)) throw malformed('whitespace');
    const fields = line.split('\t');
    if (fields.length !== 2 || fields.some((value) => /\p{Cc}/u.test(value))) throw malformed('control');
    const [path, term] = fields as [string, string];
    if (!path || !term || term.trim() !== term) throw malformed('whitespace');
    const key = raw(path);
    if (!changed.has(key)) throw commandFailure('contracts', 'unknown-path ' + displayPath(key));
    covered.add(key);
    if (term !== '-') terms.add(raw(term));
  }
  for (const path of paths) {
    if (!isDoc(path) && !covered.has(path)) throw commandFailure('contracts', 'uncovered ' + displayPath(path));
  }
  return [...terms];
}

function records(bytes: Buffer, prefix: string): string[] {
  if (bytes.length === 0) return [];
  if (bytes.at(-1) !== 0) throw commandFailure(prefix, 'unparsable');
  return bytes.toString('latin1').slice(0, -1).split('\0');
}

function pack(items: string[], separator: string): Buffer {
  return Buffer.from(items.length ? items.join(separator) + separator : '', 'latin1');
}

export function runDocGuard(argv: string[], options: { cwd: string; env: NodeJS.ProcessEnv; runGit?: GitRunner }): DocGuardResult {
  const { merge, head, baseTip, auditId, productSpec, evidence, docRoots, snapshot, contracts } = parseArgs(argv);
  const binding: Binding = { merge, head, baseTip, auditId, productSpec, docRootsSha256: null, snapshotSha256: null, contractsSha256: null };
  const env = {
    ...cleanGitEnv(options.env),
    GIT_DIFF_OPTS: '',
    GIT_NO_REPLACE_OBJECTS: '1',
    GIT_NO_LAZY_FETCH: options.env.GIT_NO_LAZY_FETCH,
    GIT_ALLOW_PROTOCOL: options.env.GIT_ALLOW_PROTOCOL,
    GIT_PROTOCOL_FROM_USER: options.env.GIT_PROTOCOL_FROM_USER,
    GIT_TERMINAL_PROMPT: options.env.GIT_TERMINAL_PROMPT,
  };
  for (const name of ['GIT_LITERAL_PATHSPECS', 'GIT_GLOB_PATHSPECS', 'GIT_NOGLOB_PATHSPECS', 'GIT_ICASE_PATHSPECS']) delete env[name];
  const started = performance.now();
  let runGit = options.runGit ?? createMergeCheckGitRunner(options.cwd);
  let wrote = false;

  function write(file: string, bytes: Buffer | string, step: string) {
    try {
      const fd = openSync(join(evidence, file), 'wx', 0o600);
      wrote = true;
      try {
        writeFileSync(fd, bytes);
      } finally {
        closeSync(fd);
      }
    } catch {
      throw commandFailure(step, 'write-failed');
    }
  }

  function capture(step: Capture, args: string[], stdin?: Buffer, gitEnv = env) {
    const res = runGit(args, { env: gitEnv, stdin });
    const stdout = Buffer.from(res.stdout);
    const stderr = Buffer.from(res.stderr);
    const spawn = spawnCause(res);
    const cause = spawn ? 'spawn-failed ' + spawn : 'exit ' + res.status;
    write(step + '.out', stdout, step);
    write(step + '.err', spawn ? Buffer.concat([stderr, Buffer.from('\n' + cause + ': ' + (res.error?.message ?? 'Git did not exit normally') + '\n')]) : stderr, step);
    write(step + '.status', (spawn ? cause : res.status) + '\n', step);
    const failure = commandFailure(step, cause, step + '.err');
    if (spawn) throw failure;
    return { status: res.status, stdout, stderr, failure };
  }

  function checked(step: Capture, args: string[], stdin?: Buffer, gitEnv = env): Buffer {
    const res = capture(step, args, stdin, gitEnv);
    if (res.status !== 0) throw res.failure;
    return res.stdout;
  }

  function preflight() {
    try {
      const state = evidenceDirectoryState(evidence);
      if (state === 'symlink') throw commandFailure('evidence', 'symlink');
      if (state === 'missing') throw commandFailure('evidence', 'missing');
      if (evidenceFiles.some((file) => lstatSync(join(evidence, file), { throwIfNoEntry: false }))) {
        throw commandFailure('evidence', 'exists');
      }
    } catch (err) {
      if (err instanceof GuardFailure) throw err;
      throw commandFailure('evidence', 'unreadable');
    }
  }

  function auditInput(step: 'doc-roots' | 'snapshot', path: string): Buffer {
    try {
      return readRegularInput(path);
    } catch (err) {
      throw auditDecline(step + (errCode(err) === 'ENOENT' ? ' missing' : ' unreadable'));
    }
  }

  function auditDecline(context: string): GuardFailure {
    return new GuardFailure('docs-roots-unreadable', context);
  }

  function uniqueBase(step: 'side-merge-base' | 'pr-merge-base', a: string, b: string) {
    const res = capture(step, ['merge-base', '--all', a, b]);
    const noBase = res.status === 1 && !res.stdout.length && !res.stderr.length;
    if (res.status !== 0 && !noBase) throw res.failure;
    const shas = noBase ? [] : res.stdout.toString('latin1').replace(/\n$/, '').split('\n');
    if (shas.some((sha) => !shaPattern.test(sha))) throw commandFailure(step, 'unparsable');
    if (shas.length !== 1) throw new GuardFailure(guardFailed, (step === 'pr-merge-base' ? 'pr-' : '') + 'merge-bases=' + shas.length);
  }

  function requireAncestor(step: 'merge-in-head' | 'side-in-base', ancestor: string, ref: string) {
    const res = capture(step, ['merge-base', '--is-ancestor', ancestor, ref]);
    if (res.status === 1 && !res.stdout.length && !res.stderr.length) throw commandFailure('binding', step, step + '.err');
    if (res.status !== 0) throw res.failure;
  }

  function changedPaths(step: 'base-paths' | 'pr-paths', range: string): string[] {
    const list = nulPaths(checked(step, [...mergeCheckDiffArgs[step].slice(0, -1), range]));
    if (!list) throw commandFailure(step, 'unparsable');
    return list;
  }

  function headTree(): Map<string, string> {
    const tree = new Map<string, string>();
    for (const record of records(checked('head-tree', ['ls-tree', '-r', '-z', '--full-tree', head]), 'head-tree')) {
      const tab = record.indexOf('\t');
      const meta = /^([0-7]{6}) (blob|commit) ([a-f0-9]+)$/.exec(record.slice(0, tab));
      const path = record.slice(tab + 1);
      if (tab < 0 || !meta || !shaPattern.test(meta[3]!) || !repoPath(path) || tree.has(path)) {
        throw commandFailure('head-tree', 'unparsable');
      }
      tree.set(path, meta[1]!);
    }
    return tree;
  }

  function attributesAtHead(paths: string[]): Buffer {
    let scratch: string;
    try {
      scratch = mkdtempSync(join(evidence, '.attributes-'));
    } catch {
      throw commandFailure('attribute-tree', 'write-failed');
    }
    // --cached and a private index bind tracked attributes to head on Git 2.36.
    const gitEnv: NodeJS.ProcessEnv = { ...env, GIT_INDEX_FILE: join(scratch, 'index') };
    delete gitEnv.GIT_ATTR_SOURCE;
    try {
      checked('attribute-tree', [
        '-c', 'core.splitIndex=false', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
        'read-tree', '--no-sparse-checkout', head,
      ], undefined, gitEnv);
      return checked('check-attr', ['check-attr', '--cached', '-z', '--stdin', 'filter'], pack(paths, '\0'), gitEnv);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  function filteredFiles(paths: string[]): Set<string> {
    if (!paths.length) return new Set();
    const step = 'check-attr';
    const fields = records(attributesAtHead(paths), step);
    if (fields.length !== paths.length * 3) throw commandFailure(step, 'unparsable');
    const filtered = new Set<string>();
    for (const [i, path] of paths.entries()) {
      const [seen, attr, value] = fields.slice(i * 3, i * 3 + 3);
      if (seen !== path || attr !== 'filter' || !value) throw commandFailure(step, 'unparsable');
      if (value !== 'unspecified' && value !== 'unset') filtered.add(path);
    }
    return filtered;
  }

  function search(leg: Leg, files: string[], terms: string[], unsearchable: Set<string>): string[] {
    if (!files.length || !terms.length) return [];
    const step = leg === 'forward' ? 'grep-forward' : 'grep-reverse';
    const res = capture(step, [
      '-c', 'core.quotePath=false', 'grep', '--no-color', '--no-textconv', '--no-recurse-submodules', '--full-name',
      '-l', '-z', '-F', '-f', join(evidence, leg + '-terms.txt'), head, '--', ':/',
    ]);
    if (res.status === 1 && !res.stdout.length && !res.stderr.length) return files.filter((path) => unsearchable.has(path));
    if (res.status !== 0) throw res.failure;
    const prefix = head + ':';
    const hits = new Set(unsearchable);
    const matched = records(res.stdout, step);
    if (!matched.length || res.stderr.length) throw commandFailure(step, 'unparsable');
    for (const item of matched) {
      if (!item.startsWith(prefix) || !repoPath(item.slice(prefix.length))) throw commandFailure(step, 'unparsable');
      hits.add(item.slice(prefix.length));
    }
    return files.filter((path) => hits.has(path));
  }

  function evaluate(): DocGuardResult {
    preflight();
    const rootsBytes = auditInput('doc-roots', docRoots);
    binding.docRootsSha256 = sha256(rootsBytes);
    if (basename(docRoots) !== 'doc-roots-' + auditId + '.txt') throw auditDecline('doc-roots audit-mismatch');
    const roots = readRoots(rootsBytes);
    if (!roots) throw auditDecline('doc-roots malformed');
    const snapshotBytes = auditInput('snapshot', snapshot);
    binding.snapshotSha256 = sha256(snapshotBytes);
    let audit: unknown;
    try {
      audit = JSON.parse(snapshotBytes.toString('utf8'));
    } catch {
      throw auditDecline('snapshot malformed');
    }
    if (!isObj(audit) || typeof audit.audit_id !== 'string' || !Array.isArray(audit.docs)
      || !audit.docs.every((path) => typeof path === 'string' && isTextPath(path))) throw auditDecline('snapshot malformed');
    if (audit.audit_id !== auditId) throw auditDecline('snapshot audit-mismatch');
    const docs = new Set<string>(audit.docs.map(raw));
    const spec = productSpec === null ? null : raw(productSpec);
    const isDoc = (path: string) => documentationPath(path, roots, docs, spec);
    let contractBytes: Buffer;
    try {
      contractBytes = readRegularInput(contracts);
    } catch (err) {
      throw commandFailure('contracts', errCode(err) === 'ENOENT' ? 'missing' : 'unreadable');
    }
    binding.contractsSha256 = sha256(contractBytes);
    write('contracts.txt', contractBytes, 'contracts');

    const topBytes = checked('toplevel', ['rev-parse', '--show-toplevel']);
    const top = topBytes.toString('utf8').slice(0, -1);
    if (topBytes.at(-1) !== 10 || !isAbsolute(top) || top.includes('\0') || !Buffer.from(top + '\n').equals(topBytes)) {
      throw commandFailure('toplevel', 'unparsable');
    }
    runGit = options.runGit ?? createMergeCheckGitRunner(top, {
      commandTimeoutMs: 120_000,
      overallTimeoutMs: 240_000 - (performance.now() - started),
      maxBuffer: 256 * 1024 * 1024,
    });
    const sideA = merge + '^1';
    const sideB = merge + '^2';
    requireAncestor('merge-in-head', merge, head);
    requireAncestor('side-in-base', sideB, baseTip);
    uniqueBase('side-merge-base', sideA, sideB);
    uniqueBase('pr-merge-base', baseTip, head);
    const basePaths = changedPaths('base-paths', sideA + '...' + sideB);
    const prPaths = changedPaths('pr-paths', baseTip + '...' + head);
    const contractTerms = indexContracts(contractBytes, prPaths, isDoc);
    const prSet = new Set(prPaths);
    const overlap = basePaths.filter((path) => prSet.has(path));
    const tree = headTree();
    const searchable = (path: string) => tree.has(path) && isDoc(path) && !historyPath(path);
    const forwardFiles = prPaths.filter(searchable);
    const reverseFiles = basePaths.filter(searchable);
    const forwardTerms = buildTerms(basePaths, [], isDoc);
    const reverseTerms = buildTerms(prPaths, contractTerms, isDoc);
    write('forward-terms.txt', pack(forwardTerms, '\n'), 'terms');
    write('reverse-terms.txt', pack(reverseTerms, '\n'), 'terms');
    const searched = [...new Set([...forwardFiles, ...reverseFiles])];
    const unsearchable = filteredFiles(searched);
    for (const path of searched) {
      if (['120000', '160000'].includes(tree.get(path)!)) unsearchable.add(path);
    }
    const forward = search('forward', forwardFiles, forwardTerms, unsearchable);
    const reverse = search('reverse', reverseFiles, reverseTerms, unsearchable);
    write('forward.nul', pack(forward, '\0'), 'grep-forward');
    write('reverse.nul', pack(reverse, '\0'), 'grep-reverse');
    const counts = {
      basePaths: basePaths.length, prPaths: prPaths.length,
      searched: { forward: forwardFiles.length, reverse: reverseFiles.length },
      terms: { forward: forwardTerms.length, reverse: reverseTerms.length },
    };
    const result = { ...binding, counts, retry: 'never', side_effects: 'evidence' } as const;
    const paths = { overlap, forward, reverse };
    const guard = (['overlap', 'forward', 'reverse'] as const).filter((leg) => paths[leg].length > 0);
    if (!guard.length) return { ...result, result: 'pass' };
    const display = (list: string[]) => list.slice(0, 3).map(displayPath);
    return {
      ...result, result: 'fail', token: guardFailed, guard,
      context: guard.join(',') + ' ' + display([...new Set(guard.flatMap((leg) => paths[leg]))]).join(','),
      overlap: display(overlap), forward: display(forward), reverse: display(reverse),
    };
  }

  try {
    return evaluate();
  } catch (err) {
    if (!(err instanceof GuardFailure)) throw err;
    const { token, context } = err;
    if (token !== 'command-failed') return { ...binding, result: 'decline', token, context, retry: 'never', side_effects: wrote ? 'evidence' : 'none' };
    return {
      ...binding, result: 'command-failed', token, context, retry: err.retry, side_effects: wrote ? 'partial' : 'none',
      ...(err.stderrFile ? { stderr_file: err.stderrFile } : {}),
    };
  }
}

function buildTerms(paths: string[], contractTerms: string[], isDoc: (path: string) => boolean): string[] {
  const terms = new Set([...paths, ...contractTerms]);
  for (const path of paths) {
    if (isDoc(path) && !historyPath(path)) terms.add(path.slice(path.lastIndexOf('/') + 1));
  }
  for (const excluded of docGuardTermExclusions) terms.delete(excluded);
  if ([...terms].some((term) => term.includes('\n') || term.endsWith('\r'))) throw commandFailure('terms', 'newline-path');
  return [...terms].sort();
}

export function docGuardFailureFix(result: Extract<DocGuardResult, { result: 'command-failed' }>): string {
  const [, step, cause] = result.context.split(' ');
  const route = result.retry === 'after-fix'
    ? 'After correcting the input, retry once in a fresh --evidence directory or decline the merge.'
    : 'Decline this merge without retrying.';
  let inspect: string;
  if (cause === 'write-failed') inspect = 'Inspect --evidence. The helper could not write the ' + step + ' evidence.';
  else if (step === 'contracts') inspect = 'Correct --contracts per doc-guard --help, including the disposition of every changed non-doc path.';
  else if (step === 'evidence') inspect = 'Supply a fresh, writable real directory as --evidence.';
  else if (step === 'terms') inspect = 'A changed path contains LF or ends in CR and cannot be searched as one literal term.';
  else if (result.stderr_file) inspect = 'Inspect ' + result.stderr_file + ' in --evidence.';
  else inspect = 'Inspect the ' + step + ' capture in --evidence.';
  return inspect + ' ' + route;
}
