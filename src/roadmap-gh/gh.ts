/**
 * gh.ts — subprocess-isolated GitHub read gateway and shared `gh` runner for `bin/roadmap-gh`.
 *
 * `gh.ts` itself issues only read queries; its `gh` runner is shared with `mutate.ts`,
 * which owns every GitHub write. Every call goes through the `gh` CLI using the user's
 * own authentication via explicit argv arrays (never shell strings, never `--show-token`,
 * never reading `~/.config/gh/hosts.yml`, `.env`, or any token/credential file).
 */

import { spawnSync } from 'node:child_process';
import { lstatSync, readlinkSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { shellQuote } from '../audit/lib/shell-quote.ts';
import { isValidRepoSlug, MAX_GRAPHQL_INT32, repoRelativePath } from './config.ts';

export type GhRunOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  input?: string;
  timeoutMs?: number;
};

export type GhRunResult = {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  signal?: NodeJS.Signals | null;
  errorCode?: string | null;
};

export type GhRunner = (args: string[], options?: GhRunOptions) => GhRunResult;
export type GitRunner = (args: string[], cwd: string, env?: NodeJS.ProcessEnv, input?: string) => GhRunResult;

const GIT_INDEX_READ_OPTIONS = ['--no-optional-locks', '-c', 'core.fsmonitor=false'] as const;

export type GhVersionResult =
  | { ok: true; version: string; raw: string }
  | { ok: false; code: 'gh_missing' | 'gh_failed'; detail: string; fix: string };

export type GhAuthResult =
  | { ok: true; loggedIn: true; account: string | null; scopes: string[] }
  | { ok: false; code: 'gh_missing' | 'gh_auth_failed'; detail: string; fix: string };

export type RepoRef = {
  owner: string;
  name: string;
  slug: string;
};

export type DetectRepoResult =
  | { ok: true; repo: RepoRef; remoteUrl: string }
  | { ok: false; code: 'repo_undetected' | 'invalid_repo'; detail: string; fix: string };

export type GraphQLReadResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: 'mutation_refused' | 'gh_missing' | 'gh_failed' | 'invalid_graphql_response' | 'graphql_error';
      detail: string;
      fix: string;
    };

export type ProjectSingleSelectOption = {
  id: string;
  name: string;
};

export type ProjectFieldInfo = {
  id: string;
  name: string;
  dataType: string;
  options?: ProjectSingleSelectOption[];
};

export type RemoteProjectSummary = {
  id: string;
  number: number;
  title: string;
  url: string;
  closed: boolean;
  fields: ProjectFieldInfo[];
  groupField: { id: string; name: string; options: ProjectSingleSelectOption[] } | null;
  seqField: { id: string; name: string } | null;
  dueDateFields: Array<{ id: string; name: string; dataType: string }>;
};

export type RemoteBlockedByRef = {
  number: number;
  id: string;
  state: 'OPEN' | 'CLOSED' | string;
};

export type RemoteIssue = {
  id: string;
  number: number;
  title: string;
  body: string;
  state: 'OPEN' | 'CLOSED' | string;
  url: string;
  authorLogin: string | null;
  updatedAt: string;
  blockedBy: RemoteBlockedByRef[];
  projectItemId: string | null;
  groupOptionId: string | null;
  groupOptionName: string | null;
  seq: number | null;
  groupFieldCreator: string | null;
  seqFieldCreator: string | null;
  inProject: boolean;
};

export type RemotePlanState = {
  repo: RepoRef;
  repoNodeId?: string | null;
  canonicalRepoSlug?: string;
  repoVisibility: string | null;
  viewerLogin: string | null;
  projects: RemoteProjectSummary[];
  selectedProject: RemoteProjectSummary | null;
  issues: RemoteIssue[];
  pagesFetched: number;
  truncatedPagination: boolean;
  truncatedFieldValues: boolean;
  truncatedProjects?: boolean;
  truncatedFields?: boolean;
  truncatedBlockedBy?: boolean;
  incompleteProjectIssueNumbers?: number[];
};

export type DiscoveredIssue = {
  id: string;
  number: number;
  title: string;
  body: string;
  state: 'OPEN' | 'CLOSED' | string;
  url: string;
  createdAt: string;
  updatedAt: string;
  authorLogin: string | null;
  repoId: string | null;
  repoNameWithOwner: string | null;
};

export type DiscoverTrustedIssuesResult =
  | {
      ok: true;
      issues: DiscoveredIssue[];
      checkedCount: number;
      pagesFetched: number;
      oldestCreatedAt: string | null;
    }
  | {
      ok: false;
      code:
        | 'discovery_incomplete'
        | 'mutation_refused'
        | 'gh_missing'
        | 'gh_failed'
        | 'invalid_graphql_response'
        | 'graphql_error';
      detail: string;
      fix: string;
      checkedCount?: number;
      pagesFetched?: number;
      oldestCreatedAt?: string | null;
      maxPages?: number;
      login?: string;
    };

export type VerifiedPointerIssue = {
  repoSlug: string;
  number: number;
  id: string;
  title: string;
  body: string;
  state: 'OPEN' | 'CLOSED' | string;
  url: string;
  updatedAt: string;
  authorLogin: string | null;
  repoId: string | null;
  repoNameWithOwner: string | null;
};

export type VerifyFiledPointersResult =
  | { ok: true; issues: Map<string, VerifiedPointerIssue> }
  | {
      ok: false;
      code: 'mutation_refused' | 'gh_missing' | 'gh_failed' | 'invalid_graphql_response' | 'graphql_error';
      detail: string;
      fix: string;
    };

export type FetchRemotePlanStateResult =
  | { ok: true; state: RemotePlanState }
  | {
      ok: false;
      code: 'mutation_refused' | 'gh_missing' | 'gh_failed' | 'invalid_graphql_response' | 'graphql_error' | 'project_not_found';
      detail: string;
      fix: string;
    };

const MAX_PROJECT_PAGES = 50;
const ISSUE_ALIAS_CHUNK_SIZE = 50;
export const DEFAULT_DISCOVERY_MAX_PAGES = 20;
export const DISCOVERY_PAGE_SIZE = 50;
const MAX_GRAPHQL_ERR_MSG_CHARS = 300;
const MAX_STDERR_LINE_CHARS = 200;
const MAX_GRAPHQL_ERRORS_IN_DIAGNOSTIC = 10;
const MAX_REQUEST_ID_CHARS = 80;

/** Redact common GitHub token prefixes, bearer tokens, and URL credentials from diagnostic strings. */
export function redactTokens(text: string): string {
  return text
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)\b/g, '<redacted>')
    .replace(/\b(Bearer|token)\s+[A-Za-z0-9_.+/=-]{8,}/gi, '$1 <redacted>')
    .replace(/\b(Basic)\s+[A-Za-z0-9+/]+={0,2}/gi, '$1 <redacted>')
    .replace(/(https?:\/\/)[^@\s/]+@/gi, '$1<redacted>@');
}

/** Extract the first GraphQL operation name from a document, or `anonymous`. */
export function extractGraphQLOperationName(doc: string): string {
  let i = 0;
  const n = doc.length;
  while (i < n) {
    const ch = doc[i]!;
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ',' || ch === '\ufeff') {
      i++;
      continue;
    }
    if (ch === '#') {
      while (i < n && doc[i] !== '\n' && doc[i] !== '\r') i++;
      continue;
    }
    break;
  }
  const m = /^(?:query|mutation|subscription)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(doc.slice(i));
  return m ? m[1]! : 'anonymous';
}

export function boundedDiagnostic(value: string, max = MAX_STDERR_LINE_CHARS): string {
  const safe = redactTokens(value).replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();
  return safe.length > max ? `${safe.slice(0, max - 1)}…` : safe;
}

function firstRedactedStderrLine(stderr: string | undefined): string | null {
  if (!stderr) return null;
  for (const rawLine of stderr.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (trimmed !== '') {
      return boundedDiagnostic(trimmed, MAX_STDERR_LINE_CHARS);
    }
  }
  return null;
}

export type RedactedGraphQLErrorInput = {
  operationName: string;
  exitCode: number | null;
  stderr?: string;
  envelope?: {
    errors?: Array<{
      type?: unknown;
      message?: unknown;
      path?: unknown;
      /** A validated mutation alias, or null when the error is unscoped. */
      alias?: string | null;
    }>;
    requestId?: unknown;
    extensions?: { requestId?: unknown } | null;
  };
  parseError?: boolean;
  pathAlias?: 'read-nested' | 'mutation-root';
};

/**
 * Build a redacted diagnostic string for a `gh api graphql` failure using strictly
 * allowlisted fields: operation name, exit code, GraphQL error `type`, `path`, `message`
 * (capped at 300 chars), alias, and request ID. Never includes response `data` or raw stdout.
 */
export function formatRedactedGraphQLError(input: RedactedGraphQLErrorInput): string {
  const headerParts: string[] = [`op=${input.operationName}`];
  if (input.exitCode !== null) {
    headerParts.push(`exit=${input.exitCode}`);
  }
  const rawReqId =
    typeof input.envelope?.requestId === 'string'
      ? input.envelope.requestId
      : typeof input.envelope?.extensions?.requestId === 'string'
        ? input.envelope.extensions.requestId
        : null;
  if (rawReqId && rawReqId.trim() !== '') {
    const cleanReqId = boundedDiagnostic(rawReqId, MAX_REQUEST_ID_CHARS);
    headerParts.push(`request_id=${cleanReqId}`);
  }

  if (input.parseError) {
    const stderrLine = firstRedactedStderrLine(input.stderr);
    return `Invalid JSON from gh api graphql (${headerParts.join(', ')})${stderrLine ? `: ${stderrLine}` : ': response could not be parsed as JSON'}`;
  }

  const errors = Array.isArray(input.envelope?.errors) ? input.envelope!.errors : [];
  if (errors.length > 0) {
    const formatted = errors.slice(0, MAX_GRAPHQL_ERRORS_IN_DIAGNOSTIC).map((err) => {
      const fields: string[] = [];
      if (typeof err?.type === 'string' && err.type.trim() !== '') {
        fields.push(`type=${boundedDiagnostic(err.type, MAX_GRAPHQL_ERR_MSG_CHARS)}`);
      }
      if (Array.isArray(err?.path)) {
        const cleanPath = err.path.filter(
          (seg): seg is string | number => typeof seg === 'string' || typeof seg === 'number',
        );
        if (cleanPath.length > 0) {
          fields.push(`path=${boundedDiagnostic(cleanPath.join('.'), MAX_GRAPHQL_ERR_MSG_CHARS)}`);
          let aliasSeg: unknown = cleanPath[1];
          if (input.pathAlias === 'mutation-root') {
            aliasSeg = err.alias === undefined ? err.path[0] : err.alias;
          }
          if (typeof aliasSeg === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(aliasSeg)) {
            fields.push(`alias=${boundedDiagnostic(aliasSeg, MAX_GRAPHQL_ERR_MSG_CHARS)}`);
          }
        }
      }
      if (typeof err?.message === 'string' && err.message.trim() !== '') {
        fields.push(`message=${JSON.stringify(boundedDiagnostic(err.message, MAX_GRAPHQL_ERR_MSG_CHARS))}`);
      }
      return fields.length > 0 ? fields.join(' ') : 'message="unknown GraphQL error"';
    });
    const overflow = errors.length - MAX_GRAPHQL_ERRORS_IN_DIAGNOSTIC;
    const suffix = overflow > 0 ? ` (+${overflow} more)` : '';
    return `GitHub GraphQL error (${headerParts.join(', ')}): ${formatted.join('; ')}${suffix}`;
  }

  const stderrLine = input.envelope === undefined ? firstRedactedStderrLine(input.stderr) : null;
  return `gh api graphql failed (${headerParts.join(', ')}): ${stderrLine ?? 'unknown error'}`;
}

const ISOLATED_GIT_ENV_VARS = [
  'GIT_DIR',
  'GIT_CEILING_DIRECTORIES',
  'GIT_WORK_TREE',
  'GIT_COMMON_DIR',
  'GIT_INDEX_FILE',
  'GIT_NAMESPACE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_PREFIX',
  'GIT_LITERAL_PATHSPECS',
  'GIT_GLOB_PATHSPECS',
  'GIT_NOGLOB_PATHSPECS',
  'GIT_ICASE_PATHSPECS',
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN',
] as const;

function buildCleanGitEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    LC_ALL: 'C',
    GIT_PAGER: 'cat',
    GIT_NO_LAZY_FETCH: '1',
    GIT_ALLOW_PROTOCOL: '',
  };
  for (const key of ISOLATED_GIT_ENV_VARS) {
    delete env[key];
  }
  return env;
}

function buildCleanGhEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    GH_PROMPT_DISABLED: '1',
    NO_COLOR: '1',
  };
  delete env['GH_FORCE_TTY'];
  delete env['CLICOLOR_FORCE'];
  return env;
}

export const defaultGhRunner: GhRunner = (args, options) => {
  const result = spawnSync('gh', args, {
    encoding: 'utf8',
    env: buildCleanGhEnv(options?.env),
    cwd: options?.cwd,
    input: options?.input,
    timeout: options?.timeoutMs ?? 30_000,
    maxBuffer: 32 * 1024 * 1024,
  });
  const stderr = typeof result.stderr === 'string' ? result.stderr : '';
  const errorDetail = result.error ? result.error.message : '';
  const errorCode =
    result.error && typeof (result.error as NodeJS.ErrnoException).code === 'string'
      ? (result.error as NodeJS.ErrnoException).code!
      : null;
  return {
    ok: result.status === 0 && !result.error,
    exitCode: result.status,
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
    stderr: stderr !== '' ? stderr : errorDetail,
    signal: result.signal ?? null,
    errorCode,
  };
};

export const defaultGitRunner: GitRunner = (args, cwd, env, input) => {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    input,
    env: buildCleanGitEnv(env),
    timeout: 15_000,
  });
  const stderr = typeof result.stderr === 'string' ? result.stderr : '';
  const errorDetail = result.error ? result.error.message : '';
  return {
    ok: result.status === 0 && !result.error,
    exitCode: result.status,
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
    stderr: stderr !== '' ? stderr : errorDetail,
  };
};

function looksLikeMissingBinary(res: GhRunResult): boolean {
  return res.exitCode === null && /ENOENT|not found/i.test(res.stderr);
}

/** Check `gh --version` availability. */
export function checkGhVersion(
  runner: GhRunner = defaultGhRunner,
  options?: GhRunOptions,
): GhVersionResult {
  const res = runner(['--version'], options);
  if (!res.ok) {
    if (looksLikeMissingBinary(res)) {
      return {
        ok: false,
        code: 'gh_missing',
        detail: 'gh CLI is not installed or not on PATH.',
        fix: 'Install the GitHub CLI (https://cli.github.com/) and authenticate with `gh auth login`.',
      };
    }
    return {
      ok: false,
      code: 'gh_failed',
      detail: `gh --version failed (exit ${res.exitCode}): ${res.stderr.trim() || 'unknown error'}`,
      fix: 'Verify `gh --version` succeeds in your shell.',
    };
  }
  const firstLine = res.stdout.trim().split('\n')[0] ?? '';
  const versionMatch = /\b(\d+\.\d+\.\d+)\b/.exec(firstLine);
  return {
    ok: true,
    version: versionMatch ? versionMatch[1]! : firstLine,
    raw: firstLine,
  };
}

const BARE_SHELL_TOKEN_RE = /^[A-Za-z0-9_./:@%+=,-]+$/;

/**
 * Return the first set, non-empty GitHub CLI token environment variable name,
 * or `null` when neither `GH_TOKEN` nor `GITHUB_TOKEN` is set.
 * Reads values only to test emptiness and never returns or formats them.
 */
export function tokenEnvVarName(env: NodeJS.ProcessEnv = process.env): 'GH_TOKEN' | 'GITHUB_TOKEN' | null {
  if (typeof env.GH_TOKEN === 'string' && env.GH_TOKEN !== '') return 'GH_TOKEN';
  if (typeof env.GITHUB_TOKEN === 'string' && env.GITHUB_TOKEN !== '') return 'GITHUB_TOKEN';
  return null;
}

/**
 * Render an argv array as a shell-safe command string.
 * Tokens matching a restricted shell-safe character set stay bare; all others
 * are single-quoted through `shellQuote`.
 */
export function renderCommand(argv: readonly string[]): string {
  return argv.map((tok) => (BARE_SHELL_TOKEN_RE.test(tok) ? tok : shellQuote(tok))).join(' ');
}

/**
 * Determine which required mirror-mode write scopes are missing from a listed
 * `gh auth status` scope list. An empty list means scopes are unlisted (returns `[]`).
 * Matches `project` exactly (`read:project` does not satisfy it), and requires
 * either `repo` or `public_repo`.
 */
export function missingWriteScopes(scopes: readonly string[]): Array<'project' | 'repo'> {
  if (scopes.length === 0) return [];
  const missing: Array<'project' | 'repo'> = [];
  if (!scopes.includes('project')) {
    missing.push('project');
  }
  if (!scopes.includes('repo') && !scopes.includes('public_repo')) {
    missing.push('repo');
  }
  return missing;
}

/**
 * Build a person-run write-scope FIX line. When a token environment variable is
 * set, instructs a person to replace that variable's token instead of running
 * `gh auth refresh`.
 */
export function scopeFix(scopes: readonly string[], env: NodeJS.ProcessEnv = process.env): string {
  const tokenVar = tokenEnvVarName(env);
  if (tokenVar !== null) {
    return `a person replaces the token in ${tokenVar} with a classic token that has the repo and project scopes, or a fine-grained token with Issues and Projects read and write access.`;
  }
  return `a person runs in a terminal: ${renderCommand(['gh', 'auth', 'refresh', '-h', 'github.com', '-s', scopes.join(',')])}`;
}

/**
 * Build a mode-neutral read-path scope FIX line: keeps `read:project` for reads
 * and notes that mirror-mode writes need `project`.
 */
export function readPathScopeFix(env: NodeJS.ProcessEnv = process.env): string {
  const tokenVar = tokenEnvVarName(env);
  if (tokenVar !== null) {
    return `a person replaces the token in ${tokenVar} with a token that has read:project for reads, or a classic token with repo and project scopes (or a fine-grained token with Issues and Projects read and write access) for mirror-mode writes.`;
  }
  return `a person runs in a terminal: ${renderCommand(['gh', 'auth', 'refresh', '-h', 'github.com', '-s', 'read:project'])} (mirror-mode writes need ${renderCommand(['-s', 'project'])}).`;
}

/**
 * Check `gh auth status` without ever passing `--show-token`.
 * Parses account login and token scopes conservatively without leaking secrets.
 */
export function checkGhAuth(runner: GhRunner = defaultGhRunner, options?: GhRunOptions): GhAuthResult {
  const env = options?.env ?? process.env;
  const res = runner(['auth', 'status', '--hostname', 'github.com'], options);
  if (!res.ok) {
    if (looksLikeMissingBinary(res)) {
      return {
        ok: false,
        code: 'gh_missing',
        detail: 'gh CLI is not installed or not on PATH.',
        fix: 'Install the GitHub CLI and run `gh auth login`.',
      };
    }
    const tokenVar = tokenEnvVarName(env);
    const fix =
      tokenVar !== null
        ? `Authentication via ${tokenVar} failed; ${readPathScopeFix(env)}`
        : `Authenticate — a person runs in a terminal: ${renderCommand(['gh', 'auth', 'login', '-h', 'github.com'])}; for scopes, ${readPathScopeFix(env)}`;
    return {
      ok: false,
      code: 'gh_auth_failed',
      detail: `gh auth status failed (exit ${res.exitCode}): ${(res.stderr || res.stdout).trim().split('\n')[0] ?? 'not logged in'}`,
      fix,
    };
  }

  const combined = `${res.stdout}\n${res.stderr}`;
  // On multi-account gh installations (v2.40+), select the block with `Active account: true`.
  const accountBlocks = combined.split(/(?=^[ \t✓✗*-]*Logged in to )/m).filter((b) => /Logged in to /i.test(b));
  const activeBlock =
    accountBlocks.find((b) => /Active account:\s*true\b/i.test(b)) ??
    accountBlocks[0] ??
    combined;

  const accountMatch = /Logged in to [^\s]+ account ([^\s(]+)/i.exec(activeBlock)
    ?? /Logged in to [^\s]+ as ([^\s(]+)/i.exec(activeBlock);
  const scopesMatch = /Token scopes:[ \t]*([^\r\n]*)/i.exec(activeBlock);
  const rawScopes = scopesMatch ? scopesMatch[1]!.trim() : '';
  const scopes =
    rawScopes === '' || /^none$/i.test(rawScopes.replace(/^['"]|['"]$/g, '').trim())
      ? []
      : rawScopes
          .split(',')
          .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean);

  return {
    ok: true,
    loggedIn: true,
    account: accountMatch ? accountMatch[1]! : null,
    scopes,
  };
}

export type CheckMapIgnoredResult =
  | { status: 'not_ignored' }
  | { status: 'ignored'; source: string; line: number; pattern: string; path: string }
  | { status: 'error'; detail: string };

/**
 * Check whether `mapPath` is ignored by git in `repoRoot` using
 * `git -C <repoRoot> check-ignore -v -z --stdin` with one literal input path.
 *
 * - Exit 1 means not ignored (tracked files are never reported by `check-ignore`).
 * - Exit 0 reads the NUL-delimited source, line, pattern and path fields. A `!` pattern
 *   is a matching negation rule and counts as not ignored.
 * - Any other exit (for example, outside a git repo) returns `status: 'error'`
 *   with a redacted, 200-character-capped first stderr line.
 */
export function checkMapIgnored(
  repoRoot: string,
  mapPath: string,
  gitRunner: GitRunner = defaultGitRunner,
  env?: NodeJS.ProcessEnv,
): CheckMapIgnoredResult {
  const prefix = gitRunner(['-C', repoRoot, 'rev-parse', '--show-prefix'], repoRoot, env);
  if (!prefix.ok || prefix.stdout.replace(/\r?\n$/, '') !== '') {
    return {
      status: 'error',
      detail: firstRedactedStderrLine(prefix.stderr) ?? 'The supplied directory is not a Git worktree root.',
    };
  }
  const targetPath = repoRelativePath(repoRoot, mapPath) ?? mapPath;
  const inputPath = targetPath.startsWith(':') ? `./${targetPath}` : targetPath;
  const res = gitRunner(
    ['-C', repoRoot, ...GIT_INDEX_READ_OPTIONS, 'check-ignore', '-v', '-z', '--stdin'],
    repoRoot,
    env,
    `${inputPath}\0`,
  );
  if (res.exitCode === 1) {
    return { status: 'not_ignored' };
  }
  if (res.ok && res.exitCode === 0) {
    const [source, lineField, pattern, matchedPath, ...rest] = res.stdout.split('\0');
    if (!source || !lineField || !/^\d+$/.test(lineField) || !pattern || !matchedPath
      || rest.length !== 1 || rest[0] !== '') {
      return {
        status: 'error',
        detail: `unexpected git check-ignore output (exit 0)`,
      };
    }
    if (pattern.startsWith('!')) {
      return { status: 'not_ignored' };
    }
    return {
      status: 'ignored',
      source,
      line: Number(lineField),
      pattern,
      path: matchedPath,
    };
  }

  const firstErr = firstRedactedStderrLine(res.stderr);
  return {
    status: 'error',
    detail: firstErr || `git check-ignore exited with code ${res.exitCode ?? 'null'}`,
  };
}

export type PlanSource = {
  head: string | null;
  planFiles: 'clean' | 'dirty' | 'unknown';
};

const UNKNOWN_PLAN_SOURCE: PlanSource = { head: null, planFiles: 'unknown' };
const GIT_OID_RE = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

function hasNestedGitBoundary(root: string, path: string): boolean {
  for (let directory = dirname(path); directory !== root; directory = dirname(directory)) {
    if (dirname(directory) === directory) return true;
    try {
      lstatSync(join(directory, '.git'));
      return true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') return true;
    }
  }
  return false;
}

/**
 * Read the repository HEAD commit and clean/dirty state of repo-relative `INPUT`
 * paths using strictly read-only git commands (`rev-parse --show-toplevel HEAD`
 * and `--no-optional-locks status --porcelain=v1 -z --untracked-files=all --ignored`).
 * Never writes `.git/index` and never refuses; falls back to `{ head: null, planFiles: 'unknown' }`.
 */
export function readPlanSource(
  repoRoot: string,
  inputPaths: readonly string[],
  gitRunner: GitRunner = defaultGitRunner,
  env?: NodeJS.ProcessEnv,
): PlanSource {
  let canonicalRoot: string;
  try {
    canonicalRoot = realpathSync(repoRoot);
  } catch {
    return UNKNOWN_PLAN_SOURCE;
  }

  const revRes = gitRunner(['-C', repoRoot, 'rev-parse', '--show-toplevel', 'HEAD'], repoRoot, env);
  if (!revRes.ok || revRes.exitCode !== 0) {
    return UNKNOWN_PLAN_SOURCE;
  }
  // Strip only the single trailing newline so paths with spaces are preserved verbatim.
  const revLines = revRes.stdout.replace(/\r?\n$/, '').split(/\r?\n/);
  if (revLines.length !== 2) {
    return UNKNOWN_PLAN_SOURCE;
  }
  const [topLevelLine, headLine] = revLines;
  if (!topLevelLine || !headLine || !GIT_OID_RE.test(headLine)) {
    return UNKNOWN_PLAN_SOURCE;
  }
  let canonicalTopLevel: string;
  try {
    canonicalTopLevel = realpathSync(topLevelLine);
  } catch {
    return UNKNOWN_PLAN_SOURCE;
  }
  if (canonicalTopLevel !== canonicalRoot) {
    return UNKNOWN_PLAN_SOURCE;
  }

  const relPaths: string[] = [];
  for (const p of inputPaths) {
    if (!p || isAbsolute(p)) continue;
    const rel = repoRelativePath(repoRoot, resolve(repoRoot, p));
    if (rel === null) continue;
    relPaths.push(rel);
    try {
      const absolute = resolve(canonicalRoot, rel);
      const target = realpathSync(absolute);
      const resolved = repoRelativePath(canonicalRoot, target);
      if (resolved === null) return UNKNOWN_PLAN_SOURCE;
      if (hasNestedGitBoundary(canonicalRoot, target)) return UNKNOWN_PLAN_SOURCE;
      if (resolved !== rel) {
        // Status can check a direct link and its target, but not omitted intermediate links.
        const parent = dirname(absolute);
        const link = readlinkSync(absolute);
        const parts = link.split(sep === '/' ? '/' : /[\\/]/);
        if (parts.includes('..') || realpathSync(parent) !== parent || resolve(parent, link) !== target
          || hasNestedGitBoundary(canonicalRoot, absolute)) {
          return UNKNOWN_PLAN_SOURCE;
        }
        relPaths.push(resolved);
      }
    } catch (error) {
      // Missing inputs are still checked by status so tracked deletions count as dirty.
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') return UNKNOWN_PLAN_SOURCE;
    }
  }
  if (relPaths.length === 0) {
    return UNKNOWN_PLAN_SOURCE;
  }

  // Status may invoke a clean filter during index refresh even without optional locks.
  // --all omits unspecified attributes, so a driver named "unspecified" cannot hide a filter.
  const statusPaths = [...new Set(relPaths)];
  const attrs = gitRunner(
    ['-C', repoRoot, ...GIT_INDEX_READ_OPTIONS, 'check-attr', '-z', '--stdin', '--all'],
    repoRoot,
    env,
    `${statusPaths.join('\0')}\0`,
  );
  if (!attrs.ok || attrs.exitCode !== 0) return UNKNOWN_PLAN_SOURCE;
  const fields = attrs.stdout.split('\0');
  if (fields.pop() !== '' || fields.length % 3 !== 0) return UNKNOWN_PLAN_SOURCE;
  for (let i = 0; i < fields.length; i += 3) {
    if (!statusPaths.includes(fields[i]!) || !fields[i + 1] || fields[i + 1] === 'filter') {
      return UNKNOWN_PLAN_SOURCE;
    }
  }

  const statusRes = gitRunner(
    [
      '-C',
      repoRoot,
      ...GIT_INDEX_READ_OPTIONS,
      '--literal-pathspecs',
      'status',
      '--porcelain=v1',
      '-z',
      '--untracked-files=all',
      '--ignored',
      '--',
      ...statusPaths,
    ],
    repoRoot,
    env,
  );
  if (!statusRes.ok || statusRes.exitCode !== 0) {
    return UNKNOWN_PLAN_SOURCE;
  }

  return {
    head: headLine,
    planFiles: statusRes.stdout.length === 0 ? 'clean' : 'dirty',
  };
}

/** Parse a GitHub HTTPS or SSH remote URL into validated `owner/name`. */
export function parseGitHubRemote(remoteUrl: string): RepoRef | null {
  const trimmed = remoteUrl.trim();
  if (trimmed === '') return null;

  let pathPart: string | null = null;
  const sshScp = /^git\x40github\.com:(.+)$/i.exec(trimmed);
  if (sshScp) {
    pathPart = sshScp[1]!;
  } else {
    const httpsOrSsh = /^(?:https?|ssh):\/\/(?:[^@/\s?#\\]+\x40)?github\.com(?::\d+)?\/(.+)$/i.exec(trimmed);
    if (httpsOrSsh) {
      pathPart = httpsOrSsh[1]!;
    }
  }

  if (pathPart === null) return null;
  const cleaned = pathPart.replace(/\/+$/, '').replace(/\.git$/i, '');
  if (!isValidRepoSlug(cleaned)) return null;
  const [owner, name] = cleaned.split('/') as [string, string];
  return { owner, name, slug: cleaned };
}

export function parseRepoSlug(slug: string): RepoRef | null {
  const trimmed = slug.trim();
  if (!isValidRepoSlug(trimmed)) return null;
  const [owner, name] = trimmed.split('/') as [string, string];
  return { owner, name, slug: trimmed };
}

/** Redact any embedded URL/SCP userinfo credentials, query parameters, and fragments before diagnostic output. */
function redactRemoteUrl(remoteUrl: string): string {
  const trimmed = remoteUrl.trim();
  const helperMatch = /^([A-Za-z0-9_.+-]+::)([\s\S]*)$/.exec(trimmed);
  const helperPrefix = helperMatch ? helperMatch[1]! : '';
  const target = helperMatch ? helperMatch[2]! : trimmed;
  if (helperPrefix && target.includes('@')) return '<redacted>';

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*:\/\/)([\s\S]*)$/.exec(target);
  if (schemeMatch) {
    const scheme = schemeMatch[1]!;
    const failClosed = `${helperPrefix}${scheme}<redacted>`;
    const preQuery = schemeMatch[2]!.split(/[?#]/, 1)[0] ?? '';
    if (preQuery.includes('\\')) return failClosed;
    try {
      const parsed = new URL(target);
      if (parsed.pathname.includes('@') || parsed.search.includes('@') || parsed.hash.includes('@')) {
        return failClosed;
      }
      const authority = preQuery.split('/', 1)[0] ?? '';
      const hasAuth = Boolean(parsed.username || parsed.password || authority.includes('@'));
      return `${helperPrefix}${parsed.protocol}//${hasAuth ? '<redacted>@' : ''}${parsed.host}${parsed.pathname}`;
    } catch {
      return failClosed;
    }
  }
  if (helperPrefix) return `${helperPrefix}<redacted>`;

  const scpMatch = /^([^/\s?#]*@)?([A-Za-z0-9._-]+(?::\d+)?[:/][^?#\s@]*)(?:[?#][^@]*)?$/.exec(target);
  if (!scpMatch) return '<redacted>';
  return `${scpMatch[1] ? '<redacted>@' : ''}${scpMatch[2]!}`;
}

/** Detect the GitHub `owner/repo` from `git -C <repoRoot> remote get-url origin`. */
export function detectRepoFromGit(
  repoRoot: string,
  gitRunner: GitRunner = defaultGitRunner,
  env?: NodeJS.ProcessEnv,
): DetectRepoResult {
  const res = gitRunner(['-C', repoRoot, 'remote', 'get-url', 'origin'], repoRoot, env);
  if (!res.ok) {
    return {
      ok: false,
      code: 'repo_undetected',
      detail: `Could not read git origin remote in ${repoRoot}: ${res.stderr.trim() || 'no origin remote'}`,
      fix: 'Pass --repo owner/repo explicitly or configure a GitHub `origin` remote.',
    };
  }
  const remoteUrl = res.stdout.trim();
  const safeRemoteUrl = redactRemoteUrl(remoteUrl);
  const parsed = parseGitHubRemote(remoteUrl);
  if (parsed === null) {
    return {
      ok: false,
      code: 'invalid_repo',
      detail: `Origin remote "${safeRemoteUrl}" is not a recognized GitHub owner/repo URL.`,
      fix: 'Pass --repo owner/repo explicitly.',
    };
  }
  return { ok: true, repo: parsed, remoteUrl: safeRemoteUrl };
}

export type ResolveRepoTargetOptions = {
  repoSlug?: string;
  mapRepo?: string;
  repoRoot: string;
  gitRunner?: GitRunner;
  env?: NodeJS.ProcessEnv;
  invalidSlugFix?: string;
};

export type ResolveRepoTargetResult =
  | { ok: true; repo: RepoRef; source: 'repo-flag' | 'id-map' | 'git-origin' }
  | { ok: false; code: 'repo_mismatch' | 'invalid_repo' | 'repo_undetected'; detail: string; fix: string };

/**
 * Resolve the target GitHub `owner/repo` from `--repo`, ID map `repo`, or git `origin` remote,
 * rejecting case-insensitive `--repo` vs ID-map conflicts.
 */
export function resolveRepoTarget(options: ResolveRepoTargetOptions): ResolveRepoTargetResult {
  if (
    options.repoSlug !== undefined &&
    options.mapRepo !== undefined &&
    options.repoSlug.toLowerCase() !== options.mapRepo.toLowerCase()
  ) {
    return {
      ok: false,
      code: 'repo_mismatch',
      detail: `--repo "${options.repoSlug}" conflicts with ID map repo "${options.mapRepo}".`,
      fix: 'Use matching --repo and ID map repo values, or pass a repo-specific --map <path>.',
    };
  }
  const candidateSlug = options.repoSlug ?? options.mapRepo;
  if (candidateSlug !== undefined) {
    const parsed = parseRepoSlug(candidateSlug);
    if (parsed === null) {
      return {
        ok: false,
        code: 'invalid_repo',
        detail: `Invalid repository slug "${candidateSlug}" (expected owner/repo).`,
        fix: options.invalidSlugFix ?? 'Pass --repo owner/repo.',
      };
    }
    return {
      ok: true,
      repo: parsed,
      source: options.repoSlug !== undefined ? 'repo-flag' : 'id-map',
    };
  }
  const detected = detectRepoFromGit(options.repoRoot, options.gitRunner ?? defaultGitRunner, options.env);
  if (!detected.ok) {
    return { ok: false, code: detected.code, detail: detected.detail, fix: detected.fix };
  }
  return { ok: true, repo: detected.repo, source: 'git-origin' };
}

const RESERVED_GRAPHQL_FIELDS = new Set(['query', 'operationName', 'variables', 'extensions']);
const VALID_GRAPHQL_VAR_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export type GraphQLToken = {
  kind: 'name' | 'punct' | 'string' | 'number';
  value: string;
};

/**
 * Single-pass strict GraphQL lexer shared by the read-only and mutation-allowlist guards.
 * Skips whitespace, commas, BOM, and `#` comments; handles block strings (`"""..."""`)
 * with `\"""` escapes and single-line strings (`"..."`) rejecting unescaped line
 * terminators or trailing/line-terminating backslashes.
 */
export function lexGraphQL(
  doc: string,
): { ok: true; tokens: GraphQLToken[] } | { ok: false; detail: string } {
  const tokens: GraphQLToken[] = [];
  let i = 0;
  const n = doc.length;

  while (i < n) {
    const ch = doc[i]!;

    // Whitespace & commas (ignored tokens in GraphQL)
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ',' || ch === '\ufeff') {
      i++;
      continue;
    }

    // Comment: `#` through next `\n` or `\r`
    if (ch === '#') {
      i++;
      while (i < n && doc[i] !== '\n' && doc[i] !== '\r') i++;
      continue;
    }

    // Block string: """ ... """ (with \""" escape)
    if (ch === '"' && doc.startsWith('"""', i)) {
      const start = i;
      i += 3;
      let closed = false;
      while (i < n) {
        if (doc[i] === '\\' && doc.startsWith('\\"""', i)) {
          i += 4;
          continue;
        }
        if (doc.startsWith('"""', i)) {
          i += 3;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        return { ok: false, detail: 'Unterminated GraphQL block string literal.' };
      }
      tokens.push({ kind: 'string', value: doc.slice(start, i) });
      continue;
    }

    // Single-line string: "..."
    if (ch === '"') {
      const start = i;
      i++;
      let closed = false;
      while (i < n) {
        const c = doc[i]!;
        if (c === '\\') {
          if (i + 1 >= n || doc[i + 1] === '\n' || doc[i + 1] === '\r') {
            break;
          }
          i += 2;
          continue;
        }
        if (c === '"') {
          i++;
          closed = true;
          break;
        }
        if (c === '\n' || c === '\r') break;
        i++;
      }
      if (!closed) {
        return { ok: false, detail: 'Unterminated GraphQL string literal.' };
      }
      tokens.push({ kind: 'string', value: doc.slice(start, i) });
      continue;
    }

    // Name token
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < n && /[A-Za-z0-9_]/.test(doc[i]!)) i++;
      tokens.push({ kind: 'name', value: doc.slice(start, i) });
      continue;
    }

    // Number token
    if (/[0-9-]/.test(ch)) {
      const start = i;
      i++;
      while (i < n && /[0-9.eE+-]/.test(doc[i]!)) i++;
      tokens.push({ kind: 'number', value: doc.slice(start, i) });
      continue;
    }

    tokens.push({ kind: 'punct', value: ch });
    i++;
  }

  return { ok: true, tokens };
}

/**
 * Verify a GraphQL document is strictly read-only using the shared GraphQL lexer:
 * - handles `#` comments terminated by `\n` or `\r` (GraphQL LineTerminator)
 * - handles block strings (`"""..."""`) and single-line strings (`"..."`) outside comments
 * - requires the first top-level token to be `query`
 * - refuses any top-level `mutation` or `subscription` operation.
 */
export function assertReadOnlyGraphQL(query: string): { ok: true } | { ok: false; detail: string } {
  const lexed = lexGraphQL(query);
  if (!lexed.ok) return lexed;
  const firstToken = lexed.tokens[0];
  if (firstToken?.kind !== 'name' || firstToken.value !== 'query') {
    return {
      ok: false,
      detail: 'GraphQL document must start with a read-only `query` operation.',
    };
  }

  const topLevelTokens: string[] = [];
  let depth = 0;

  for (const tok of lexed.tokens) {
    if (tok.kind === 'punct' && tok.value === '{') {
      depth++;
      continue;
    }
    if (tok.kind === 'punct' && tok.value === '}') {
      if (depth > 0) depth--;
      continue;
    }
    if (tok.kind === 'name' && depth === 0) {
      topLevelTokens.push(tok.value);
    }
  }

  for (const tok of topLevelTokens) {
    if (tok === 'mutation' || tok === 'subscription') {
      return { ok: false, detail: `Refusing non-read-only GraphQL operation "${tok}".` };
    }
  }

  return { ok: true };
}

export type GraphQLReadOptions = GhRunOptions & {
  allowNotFoundErrors?: boolean;
  allowUnavailableRepository?: boolean;
};

/**
 * Execute a read-only GraphQL query via `gh api graphql`.
 * Asserts the query is read-only and rejects reserved request fields before spawning `gh`.
 */
export function runGraphQLRead<T>(
  runner: GhRunner,
  query: string,
  variables: Record<string, string | number | boolean | null | undefined> = {},
  options?: GraphQLReadOptions,
): GraphQLReadResult<T> {
  const guard = assertReadOnlyGraphQL(query);
  if (!guard.ok) {
    return {
      ok: false,
      code: 'mutation_refused',
      detail: guard.detail,
      fix: 'bin/roadmap-gh is strictly read-only and only executes GraphQL `query` operations.',
    };
  }

  const args: string[] = ['api', 'graphql', '--hostname', 'github.com', '-f', `query=${query}`];
  for (const [key, value] of Object.entries(variables)) {
    if (value === undefined || value === null) continue;
    if (RESERVED_GRAPHQL_FIELDS.has(key) || !VALID_GRAPHQL_VAR_RE.test(key)) {
      return {
        ok: false,
        code: 'mutation_refused',
        detail: `Refusing invalid or reserved GraphQL variable name "${key}".`,
        fix: 'GraphQL variable names must be valid identifiers and cannot override reserved request fields (query, operationName, variables, extensions).',
      };
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      args.push('-F', `${key}=${String(value)}`);
    } else {
      args.push('-f', `${key}=${value}`);
    }
  }

  const isAllowedMissingTarget = (envelope: {
    data?: unknown;
    errors?: Array<{ type?: string; message?: string; path?: unknown[] }>;
  }): boolean => {
    if (envelope.data === undefined || envelope.data === null || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) {
      return false;
    }
    const dataObj = envelope.data as Record<string, unknown>;
    const repoField = dataObj.repository;
    if (!Array.isArray(envelope.errors) || envelope.errors.length === 0) return false;
    if (repoField === null && options?.allowUnavailableRepository) {
      return envelope.errors.every((error) =>
        (error?.type === 'NOT_FOUND' || error?.type === 'FORBIDDEN') &&
        Array.isArray(error.path) && error.path.length === 1 && error.path[0] === 'repository',
      );
    }
    if (options?.allowNotFoundErrors !== true) return false;
    if (repoField === null || repoField === undefined || typeof repoField !== 'object' || Array.isArray(repoField)) {
      return false;
    }
    const repoMap = repoField as Record<string, unknown>;
    return envelope.errors.every((e) => {
      const isNotFound =
        e?.type === 'NOT_FOUND' ||
        (typeof e?.message === 'string' && /could not resolve to an issue/i.test(e.message));
      if (!isNotFound) return false;
      if (!Array.isArray(e?.path) || e.path.length !== 2 || e.path[0] !== 'repository') {
        return false;
      }
      const alias = e.path[1];
      return typeof alias === 'string' && /^issue_\d+$/.test(alias) && repoMap[alias] === null;
    });
  };

  const opName = extractGraphQLOperationName(query);
  const res = runner(args, options);
  if (!res.ok) {
    if (looksLikeMissingBinary(res)) {
      return {
        ok: false,
        code: 'gh_missing',
        detail: 'gh CLI is not installed or not on PATH.',
        fix: 'Install the GitHub CLI and authenticate with `gh auth login`.',
      };
    }
    // Parse JSON stdout only to check allowNotFoundErrors or extract allowlisted error fields.
    // Never include raw stdout or response `data` in diagnostics.
    let parsedEnvelope: {
      data?: T;
      errors?: Array<{ type?: string; message?: string; path?: unknown[] }>;
      requestId?: unknown;
      extensions?: { requestId?: unknown } | null;
    } | null = null;
    if (res.stdout.trim().startsWith('{')) {
      try {
        const candidate = JSON.parse(res.stdout) as unknown;
        if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
          parsedEnvelope = candidate as typeof parsedEnvelope;
        }
      } catch {
        // Ignore parse failure here; formatRedactedGraphQLError uses stderr only.
      }
    }
    // Real `gh api graphql` exits 1 whenever `errors` is non-empty, even on partial
    // HTTP 200 responses where only individual aliased issues returned NOT_FOUND.
    if (parsedEnvelope && isAllowedMissingTarget(parsedEnvelope)) {
      return { ok: true, data: parsedEnvelope.data as T };
    }
    return {
      ok: false,
      code: 'gh_failed',
      detail: formatRedactedGraphQLError({
        operationName: opName,
        exitCode: res.exitCode,
        stderr: res.stderr,
        envelope: parsedEnvelope ?? undefined,
      }),
      fix: `Check \`gh auth status\` and ensure your account has access to the repository and Project; for scopes, ${readPathScopeFix(options?.env ?? process.env)}`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    return {
      ok: false,
      code: 'invalid_graphql_response',
      detail: formatRedactedGraphQLError({
        operationName: opName,
        exitCode: res.exitCode,
        stderr: res.stderr,
        parseError: true,
      }),
      fix: 'Verify `gh api graphql` returns valid JSON output.',
    };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      code: 'invalid_graphql_response',
      detail: `GraphQL response root was not a JSON object (op=${opName}).`,
      fix: 'Verify `gh api graphql` returns a standard GraphQL response object.',
    };
  }

  const envelope = parsed as {
    data?: T;
    errors?: Array<{ type?: string; message?: string; path?: unknown[] }>;
    requestId?: unknown;
    extensions?: { requestId?: unknown } | null;
  };
  if (Array.isArray(envelope.errors) && envelope.errors.length > 0) {
    if (!isAllowedMissingTarget(envelope)) {
      return {
        ok: false,
        code: 'graphql_error',
        detail: formatRedactedGraphQLError({
          operationName: opName,
          exitCode: res.exitCode,
          stderr: res.stderr,
          envelope,
        }),
        fix: `Check repository/project permissions and verify the repository and project number; for scopes, ${readPathScopeFix(options?.env ?? process.env)}`,
      };
    }
  }

  if (envelope.data === undefined || envelope.data === null) {
    return {
      ok: false,
      code: 'invalid_graphql_response',
      detail: 'GraphQL response omitted the `data` field.',
      fix: 'Check repository and project visibility with `gh auth status`.',
    };
  }

  return { ok: true, data: envelope.data };
}

const PROJECT_METADATA_FIELDS = `
  id
  number
  title
  url
  closed
  fields(first: 50) {
    pageInfo {
      hasNextPage
    }
    nodes {
      ... on ProjectV2Field {
        id
        name
        dataType
      }
      ... on ProjectV2SingleSelectField {
        id
        name
        dataType
        options {
          id
          name
        }
      }
      ... on ProjectV2IterationField {
        id
        name
        dataType
      }
    }
  }
`;

const QUERY_REPO_PROJECTS = `query RoadmapGhRepoProjects($owner: String!, $name: String!) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    id
    nameWithOwner
    visibility
    projectsV2(first: 20) {
      pageInfo {
        hasNextPage
      }
      nodes {
        ${PROJECT_METADATA_FIELDS}
      }
    }
  }
}`;

const QUERY_REPO_PROJECT_BY_NUMBER = `query RoadmapGhRepoProjectByNumber($owner: String!, $name: String!, $projectNumber: Int!) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    id
    nameWithOwner
    visibility
    projectV2(number: $projectNumber) {
      ${PROJECT_METADATA_FIELDS}
    }
  }
}`;

export const QUERY_DISCOVERY_ISSUES = `query RoadmapGhDiscoveryIssues($owner: String!, $name: String!, $createdBy: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: ${DISCOVERY_PAGE_SIZE}, after: $cursor, filterBy: { createdBy: $createdBy }, orderBy: { field: CREATED_AT, direction: DESC }) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        number
        title
        body
        state
        url
        createdAt
        updatedAt
        author { login }
        repository { id nameWithOwner }
      }
    }
  }
}`;

const QUERY_PROJECT_ITEMS_PAGE = `query RoadmapGhProjectItems($projectId: ID!, $cursor: String) {
  node(id: $projectId) {
    ... on ProjectV2 {
      items(first: 100, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          fieldValues(first: 50) {
            pageInfo {
              hasNextPage
            }
            nodes {
              ... on ProjectV2ItemFieldSingleSelectValue {
                optionId
                name
                field { ... on ProjectV2FieldCommon { id name } }
                creator { login }
              }
              ... on ProjectV2ItemFieldNumberValue {
                number
                field { ... on ProjectV2FieldCommon { id name } }
                creator { login }
              }
            }
          }
          content {
            ... on Issue {
              id
              number
              title
              body
              state
              url
              updatedAt
              repository { id nameWithOwner }
              author { login }
              blockedBy(first: 50) {
                pageInfo {
                  hasNextPage
                }
                nodes {
                  id
                  number
                  state
                  repository { id nameWithOwner }
                }
              }
            }
          }
        }
      }
    }
  }
}`;

type RawProjectNode = {
  id: string;
  number: number;
  title: string;
  url?: string;
  closed?: boolean;
  fields?: {
    pageInfo?: { hasNextPage?: boolean };
    nodes?: Array<{
      id?: string;
      name?: string;
      dataType?: string;
      options?: Array<{ id?: string; name?: string }>;
    } | null>;
  };
};

type RawIssueNode = {
  id: string;
  number: number;
  title: string;
  body?: string | null;
  state: string;
  url?: string;
  updatedAt?: string;
  repository?: { id?: string | null; nameWithOwner?: string | null } | null;
  author?: { login?: string | null } | null;
  blockedBy?: {
    pageInfo?: { hasNextPage?: boolean };
    nodes?: Array<{
      id?: string;
      number?: number;
      state?: string;
      repository?: { id?: string | null; nameWithOwner?: string | null } | null;
    } | null>;
  } | null;
};

type RawProjectItemNode = {
  id: string;
  fieldValues?: {
    pageInfo?: { hasNextPage?: boolean };
    nodes?: Array<{
      optionId?: string;
      name?: string;
      number?: number;
      field?: { id?: string; name?: string } | null;
      creator?: { login?: string | null } | null;
    } | null>;
  };
  content?: RawIssueNode | Record<string, never> | null;
};

function normalizeProject(raw: RawProjectNode): RemoteProjectSummary {
  const fields: ProjectFieldInfo[] = [];
  for (const node of raw.fields?.nodes ?? []) {
    if (!node || typeof node.id !== 'string' || typeof node.name !== 'string') continue;
    const dataType = typeof node.dataType === 'string' ? node.dataType : 'UNKNOWN';
    const info: ProjectFieldInfo = { id: node.id, name: node.name, dataType };
    if (Array.isArray(node.options)) {
      info.options = node.options
        .filter((o): o is { id: string; name: string } => typeof o?.id === 'string' && typeof o?.name === 'string')
        .map((o) => ({ id: o.id, name: o.name }));
    }
    fields.push(info);
  }

  const groupCandidate = fields.find(
    (f) => f.name.toLowerCase() === 'group' && f.dataType === 'SINGLE_SELECT' && Array.isArray(f.options),
  );
  const seqCandidate = fields.find(
    (f) => f.name.toLowerCase() === 'seq' && f.dataType === 'NUMBER',
  );
  const dueDateFields = fields
    .filter((f) => f.dataType === 'DATE' || /due\s*date/i.test(f.name))
    .map((f) => ({ id: f.id, name: f.name, dataType: f.dataType }));

  return {
    id: raw.id,
    number: raw.number,
    title: raw.title,
    url: raw.url ?? '',
    closed: Boolean(raw.closed),
    fields,
    groupField: groupCandidate
      ? { id: groupCandidate.id, name: groupCandidate.name, options: groupCandidate.options ?? [] }
      : null,
    seqField: seqCandidate ? { id: seqCandidate.id, name: seqCandidate.name } : null,
    dueDateFields,
  };
}

function matchesTargetRepository(
  candidate: { id?: string | null; nameWithOwner?: string | null } | null | undefined,
  canonicalRepoId: string | null,
  canonicalRepoSlugLower: string,
): boolean {
  if (!candidate) return false;
  if (canonicalRepoId !== null && typeof candidate.id === 'string' && candidate.id.trim() !== '') {
    return candidate.id === canonicalRepoId;
  }
  const nwo = candidate.nameWithOwner;
  return typeof nwo === 'string' && nwo.trim() !== '' && nwo.toLowerCase() === canonicalRepoSlugLower;
}

function normalizeIssue(
  raw: RawIssueNode,
  canonicalRepoId: string | null,
  canonicalRepoSlugLower: string,
  projectMeta?: {
    projectItemId: string;
    groupOptionId: string | null;
    groupOptionName: string | null;
    seq: number | null;
    groupFieldCreator: string | null;
    seqFieldCreator: string | null;
  },
): RemoteIssue {
  const blockedBy: RemoteBlockedByRef[] = [];
  for (const b of raw.blockedBy?.nodes ?? []) {
    if (!b || typeof b.number !== 'number' || typeof b.id !== 'string') continue;
    if (!matchesTargetRepository(b.repository, canonicalRepoId, canonicalRepoSlugLower)) {
      continue;
    }
    blockedBy.push({
      id: b.id,
      number: b.number,
      state: typeof b.state === 'string' ? b.state : 'OPEN',
    });
  }
  blockedBy.sort((a, b) => a.number - b.number);

  return {
    id: raw.id,
    number: raw.number,
    title: raw.title,
    body: typeof raw.body === 'string' ? raw.body : '',
    state: raw.state,
    url: raw.url ?? '',
    authorLogin: typeof raw.author?.login === 'string' ? raw.author.login : null,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    blockedBy,
    projectItemId: projectMeta?.projectItemId ?? null,
    groupOptionId: projectMeta?.groupOptionId ?? null,
    groupOptionName: projectMeta?.groupOptionName ?? null,
    seq: projectMeta?.seq ?? null,
    groupFieldCreator: projectMeta?.groupFieldCreator ?? null,
    seqFieldCreator: projectMeta?.seqFieldCreator ?? null,
    inProject: projectMeta !== undefined,
  };
}

function buildMappedIssuesQuery(issueNumbers: number[]): string {
  const aliases = issueNumbers.map(
    (num, idx) => `    issue_${idx}: issue(number: ${num}) {
      id
      number
      title
      body
      state
      url
      updatedAt
      repository { id nameWithOwner }
      author { login }
      blockedBy(first: 50) {
        pageInfo {
          hasNextPage
        }
        nodes {
          id
          number
          state
          repository { id nameWithOwner }
        }
      }
    }`,
  );
  return `query RoadmapGhMappedIssues($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
${aliases.join('\n')}
  }
}`;
}

export type FetchRemotePlanStateParams = {
  owner: string;
  name: string;
  projectNumber?: number;
  mappedIssueNumbers?: number[];
  includeItems?: boolean;
};

/**
 * Fetch viewer, linked Project(s) v2, paginated Project items, and any mapped
 * issues not currently in the Project using batched read-only GraphQL queries.
 */
export function fetchRemotePlanState(
  runner: GhRunner,
  params: FetchRemotePlanStateParams,
  options?: GhRunOptions,
): FetchRemotePlanStateResult {
  const repo: RepoRef = { owner: params.owner, name: params.name, slug: `${params.owner}/${params.name}` };

  let viewerLogin: string | null = null;
  let projects: RemoteProjectSummary[] = [];
  let truncatedProjects = false;
  let canonicalRepoId: string | null = null;
  let canonicalRepoSlug: string = repo.slug;
  let repoVisibility: string | null = null;
  const truncatedFieldsByProjectId = new Set<string>();

  if (params.projectNumber !== undefined) {
    type ProjectByNumData = {
      viewer?: { login?: string | null } | null;
      repository?: {
        id?: string | null;
        nameWithOwner?: string | null;
        visibility?: string | null;
        projectV2?: RawProjectNode | null;
      } | null;
    };
    const metaRes = runGraphQLRead<ProjectByNumData>(
      runner,
      QUERY_REPO_PROJECT_BY_NUMBER,
      { owner: params.owner, name: params.name, projectNumber: params.projectNumber },
      options,
    );
    if (!metaRes.ok) return metaRes;
    viewerLogin = typeof metaRes.data.viewer?.login === 'string' ? metaRes.data.viewer.login : null;
    if (typeof metaRes.data.repository?.id === 'string' && metaRes.data.repository.id.trim() !== '') {
      canonicalRepoId = metaRes.data.repository.id;
    }
    if (typeof metaRes.data.repository?.nameWithOwner === 'string' && metaRes.data.repository.nameWithOwner.trim() !== '') {
      canonicalRepoSlug = metaRes.data.repository.nameWithOwner;
    }
    if (typeof metaRes.data.repository?.visibility === 'string' && metaRes.data.repository.visibility.trim() !== '') {
      repoVisibility = metaRes.data.repository.visibility.trim().toUpperCase();
    }
    const rawProject = metaRes.data.repository?.projectV2;
    if (!rawProject) {
      return {
        ok: false,
        code: 'project_not_found',
        detail: `Project #${params.projectNumber} was not found on ${repo.slug}.`,
        fix: 'Verify the --project number and ensure the Project is linked to the repository.',
      };
    }
    if (rawProject.fields?.pageInfo?.hasNextPage === true) {
      truncatedFieldsByProjectId.add(rawProject.id);
    }
    projects = [normalizeProject(rawProject)];
  } else {
    type ProjectsData = {
      viewer?: { login?: string | null } | null;
      repository?: {
        id?: string | null;
        nameWithOwner?: string | null;
        visibility?: string | null;
        projectsV2?: {
          pageInfo?: { hasNextPage?: boolean };
          nodes?: Array<RawProjectNode | null>;
        } | null;
      } | null;
    };
    const metaRes = runGraphQLRead<ProjectsData>(
      runner,
      QUERY_REPO_PROJECTS,
      { owner: params.owner, name: params.name },
      options,
    );
    if (!metaRes.ok) return metaRes;
    viewerLogin = typeof metaRes.data.viewer?.login === 'string' ? metaRes.data.viewer.login : null;
    if (typeof metaRes.data.repository?.id === 'string' && metaRes.data.repository.id.trim() !== '') {
      canonicalRepoId = metaRes.data.repository.id;
    }
    if (typeof metaRes.data.repository?.nameWithOwner === 'string' && metaRes.data.repository.nameWithOwner.trim() !== '') {
      canonicalRepoSlug = metaRes.data.repository.nameWithOwner;
    }
    if (typeof metaRes.data.repository?.visibility === 'string' && metaRes.data.repository.visibility.trim() !== '') {
      repoVisibility = metaRes.data.repository.visibility.trim().toUpperCase();
    }
    truncatedProjects = metaRes.data.repository?.projectsV2?.pageInfo?.hasNextPage === true;
    const rawNodes = metaRes.data.repository?.projectsV2?.nodes ?? [];
    projects = rawNodes
      .filter((p): p is RawProjectNode => p !== null && typeof p?.id === 'string')
      .map((p) => {
        if (p.fields?.pageInfo?.hasNextPage === true) {
          truncatedFieldsByProjectId.add(p.id);
        }
        return normalizeProject(p);
      });
  }

  const openProjects = projects.filter((p) => !p.closed);
  const selectedProject =
    params.projectNumber !== undefined
      ? projects[0] ?? null
      : truncatedProjects
        ? null
        : openProjects.length === 1
          ? openProjects[0]!
          : projects.length === 1
            ? projects[0]!
            : null;

  const truncatedFields =
    selectedProject !== null && truncatedFieldsByProjectId.has(selectedProject.id);

  const issuesByNumber = new Map<number, RemoteIssue>();
  let pagesFetched = 0;
  let truncatedPagination = false;
  let truncatedFieldValues = false;
  let truncatedBlockedBy = false;
  const incompleteProjectIssueNumbers = new Set<number>();
  const includeItems = params.includeItems !== false;
  const canonicalRepoSlugLower = canonicalRepoSlug.toLowerCase();
  const mappedSet = new Set(params.mappedIssueNumbers ?? []);
  const projectReadyForItems =
    selectedProject !== null &&
    selectedProject.groupField !== null &&
    selectedProject.seqField !== null &&
    !truncatedFields;

  if (includeItems && projectReadyForItems) {
    type PageData = {
      node?: {
        items?: {
          pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
          nodes?: Array<RawProjectItemNode | null>;
        };
      } | null;
    };

    let cursor: string | null = null;
    while (pagesFetched < MAX_PROJECT_PAGES) {
      const pageRes = runGraphQLRead<PageData>(
        runner,
        QUERY_PROJECT_ITEMS_PAGE,
        cursor !== null ? { projectId: selectedProject.id, cursor } : { projectId: selectedProject.id },
        options,
      );
      if (!pageRes.ok) return pageRes;
      pagesFetched++;

      const itemsConn = pageRes.data.node?.items;
      if (!pageRes.data.node || !itemsConn || !Array.isArray(itemsConn.nodes)) {
        return {
          ok: false,
          code: 'invalid_graphql_response',
          detail: `Project #${selectedProject.number} items query returned a null node or missing items connection.`,
          fix: `Verify project visibility via \`gh auth status\`; for scopes, ${readPathScopeFix(options?.env ?? process.env)}`,
        };
      }

      for (const itemNode of itemsConn.nodes) {
        if (!itemNode || !itemNode.content || typeof (itemNode.content as RawIssueNode).number !== 'number') {
          continue;
        }
        const issueRaw = itemNode.content as RawIssueNode;
        if (!matchesTargetRepository(issueRaw.repository, canonicalRepoId, canonicalRepoSlugLower)) {
          continue;
        }

        let groupOptionId: string | null = null;
        let groupOptionName: string | null = null;
        let seq: number | null = null;
        let groupFieldCreator: string | null = null;
        let seqFieldCreator: string | null = null;

        for (const fv of itemNode.fieldValues?.nodes ?? []) {
          if (!fv || !fv.field) continue;
          const fieldName = (fv.field.name ?? '').toLowerCase();
          const fieldId = fv.field.id ?? '';
          const creatorLogin = typeof fv.creator?.login === 'string' ? fv.creator.login : null;

          if (
            (selectedProject.groupField && fieldId === selectedProject.groupField.id) ||
            fieldName === 'group'
          ) {
            if (typeof fv.optionId === 'string') groupOptionId = fv.optionId;
            if (typeof fv.name === 'string') groupOptionName = fv.name;
            if (creatorLogin !== null) groupFieldCreator = creatorLogin;
          } else if (
            (selectedProject.seqField && fieldId === selectedProject.seqField.id) ||
            fieldName === 'seq'
          ) {
            if (typeof fv.number === 'number' && Number.isFinite(fv.number)) seq = fv.number;
            if (creatorLogin !== null) seqFieldCreator = creatorLogin;
          }
        }

        const incompleteFields = itemNode.fieldValues?.pageInfo?.hasNextPage === true && (groupOptionId === null || seq === null);
        const incompleteBlockers = issueRaw.blockedBy?.pageInfo?.hasNextPage === true;
        if (incompleteFields || incompleteBlockers) incompleteProjectIssueNumbers.add(issueRaw.number);

        const isRelevantItem = mappedSet.has(issueRaw.number);
        if (isRelevantItem && incompleteFields) {
          truncatedFieldValues = true;
        }
        if (isRelevantItem && incompleteBlockers) {
          truncatedBlockedBy = true;
        }

        const normalized = normalizeIssue(issueRaw, canonicalRepoId, canonicalRepoSlugLower, {
          projectItemId: itemNode.id,
          groupOptionId,
          groupOptionName,
          seq,
          groupFieldCreator,
          seqFieldCreator,
        });
        issuesByNumber.set(normalized.number, normalized);
      }

      const hasNext = Boolean(itemsConn.pageInfo?.hasNextPage);
      const nextCursor = itemsConn.pageInfo?.endCursor ?? null;
      if (!hasNext) break;
      if (!nextCursor || pagesFetched >= MAX_PROJECT_PAGES) {
        truncatedPagination = true;
        break;
      }
      cursor = nextCursor;
    }
  }

  // Fetch any mapped issues not already returned via Project items, in chunks of 50 aliases.
  const missingNumbers =
    includeItems && projectReadyForItems
      ? [...new Set(params.mappedIssueNumbers ?? [])]
          .filter((n) => Number.isInteger(n) && n > 0 && !issuesByNumber.has(n))
          .sort((a, b) => a - b)
      : [];

  if (missingNumbers.length > 0) {
    const mappedRes = fetchMappedIssuesByNumber(
      runner,
      {
        owner: params.owner,
        name: params.name,
        issueNumbers: missingNumbers,
        canonicalRepoId,
        canonicalRepoSlug,
      },
      options,
    );
    if (!mappedRes.ok) return mappedRes;
    if (mappedRes.truncatedBlockedBy) truncatedBlockedBy = true;
    for (const issue of mappedRes.issues) {
      if (!issuesByNumber.has(issue.number)) {
        issuesByNumber.set(issue.number, issue);
      }
    }
  }

  const issues = [...issuesByNumber.values()].sort((a, b) => a.number - b.number);

  return {
    ok: true,
    state: {
      repo,
      repoNodeId: canonicalRepoId,
      canonicalRepoSlug,
      repoVisibility,
      viewerLogin,
      projects,
      selectedProject,
      issues,
      pagesFetched,
      truncatedPagination,
      truncatedFieldValues,
      truncatedProjects,
      truncatedFields,
      truncatedBlockedBy,
      incompleteProjectIssueNumbers: [...incompleteProjectIssueNumbers],
    },
  };
}

export type FetchMappedIssuesResult =
  | { ok: true; issues: RemoteIssue[]; truncatedBlockedBy: boolean }
  | {
      ok: false;
      code: 'mutation_refused' | 'gh_missing' | 'gh_failed' | 'invalid_graphql_response' | 'graphql_error';
      detail: string;
      fix: string;
    };

/**
 * Fetch specific repository issues by number in 50-alias chunks using the read-only
 * `RoadmapGhMappedIssues` query (including `blockedBy` dependencies).
 */
export function fetchMappedIssuesByNumber(
  runner: GhRunner,
  params: {
    owner: string;
    name: string;
    issueNumbers: number[];
    canonicalRepoId?: string | null;
    canonicalRepoSlug?: string;
  },
  options?: GhRunOptions,
): FetchMappedIssuesResult {
  const uniqueNumbers = [...new Set(params.issueNumbers)]
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);
  const canonicalRepoId = params.canonicalRepoId ?? null;
  const canonicalRepoSlugLower = (params.canonicalRepoSlug ?? `${params.owner}/${params.name}`).toLowerCase();
  const repoSlug = `${params.owner}/${params.name}`;

  const issuesByNumber = new Map<number, RemoteIssue>();
  let truncatedBlockedBy = false;

  for (let offset = 0; offset < uniqueNumbers.length; offset += ISSUE_ALIAS_CHUNK_SIZE) {
    const chunk = uniqueNumbers.slice(offset, offset + ISSUE_ALIAS_CHUNK_SIZE);
    const query = buildMappedIssuesQuery(chunk);
    type ChunkData = {
      repository?: Record<string, RawIssueNode | null> | null;
    };
    const chunkRes = runGraphQLRead<ChunkData>(
      runner,
      query,
      { owner: params.owner, name: params.name },
      { ...options, allowNotFoundErrors: true },
    );
    if (!chunkRes.ok) return chunkRes;

    const repoObj = chunkRes.data.repository;
    if (!repoObj || typeof repoObj !== 'object' || Array.isArray(repoObj)) {
      return {
        ok: false,
        code: 'invalid_graphql_response',
        detail: `Mapped-issues GraphQL response omitted repository object for ${repoSlug}.`,
        fix: 'Verify repository access and rerun.',
      };
    }
    for (let idx = 0; idx < chunk.length; idx++) {
      const queriedNumber = chunk[idx]!;
      const alias = `issue_${idx}`;
      if (!Object.prototype.hasOwnProperty.call(repoObj, alias)) {
        return {
          ok: false,
          code: 'invalid_graphql_response',
          detail: `Mapped-issues GraphQL response omitted requested alias ${alias} (#${queriedNumber}).`,
          fix: 'Verify GitHub API response completeness and rerun.',
        };
      }
      const rawIssue = repoObj[alias];
      if (!rawIssue || typeof rawIssue.number !== 'number') continue;
      if (rawIssue.number !== queriedNumber) continue;
      if (!matchesTargetRepository(rawIssue.repository, canonicalRepoId, canonicalRepoSlugLower)) {
        continue;
      }
      if (rawIssue.blockedBy?.pageInfo?.hasNextPage === true) {
        truncatedBlockedBy = true;
      }
      if (!issuesByNumber.has(rawIssue.number)) {
        issuesByNumber.set(rawIssue.number, normalizeIssue(rawIssue, canonicalRepoId, canonicalRepoSlugLower));
      }
    }
  }

  return {
    ok: true,
    issues: [...issuesByNumber.values()].sort((a, b) => a.number - b.number),
    truncatedBlockedBy,
  };
}

type RawDiscoveredIssueNode = {
  id?: string;
  number?: number;
  title?: string;
  body?: string | null;
  state?: string;
  url?: string;
  createdAt?: string;
  updatedAt?: string;
  author?: { login?: string | null } | null;
  repository?: { id?: string | null; nameWithOwner?: string | null } | null;
};

/**
 * Mirror-mode complete discovery: read every issue created by each trusted login
 * in the target repository (newest first, 50 per page, bounded by `maxPages` per login).
 */
export function discoverTrustedIssues(
  runner: GhRunner,
  params: {
    owner: string;
    name: string;
    repoNodeId?: string | null;
    trustedLogins: string[];
    maxPages?: number;
  },
  options?: GhRunOptions,
): DiscoverTrustedIssuesResult {
  const maxPages = params.maxPages ?? DEFAULT_DISCOVERY_MAX_PAGES;
  const logins = [...new Set(params.trustedLogins.map((login) => login.trim().toLowerCase()).filter(Boolean))].sort();
  const byNumber = new Map<number, DiscoveredIssue>();
  let checkedCount = 0;
  let totalPages = 0;
  let oldestCreatedAt: string | null = null;
  const repoSlug = `${params.owner}/${params.name}`;
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > MAX_GRAPHQL_INT32) {
    return {
      ok: false, code: 'invalid_graphql_response',
      detail: 'Issue discovery requires a positive 32-bit page bound.',
      fix: 'Pass a positive integer to --discovery-pages.',
    };
  }

  for (const login of logins) {
    let cursor: string | null = null;
    let pagesForLogin = 0;
    let oldestForLogin: string | null = null;
    const seenCursors = new Set<string>();

    while (pagesForLogin < maxPages) {
      type DiscoveryPageData = {
        repository?: {
          issues?: {
            pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
            nodes?: Array<RawDiscoveredIssueNode | null>;
          } | null;
        } | null;
      };

      const pageRes = runGraphQLRead<DiscoveryPageData>(
        runner,
        QUERY_DISCOVERY_ISSUES,
        cursor !== null
          ? { owner: params.owner, name: params.name, createdBy: login, cursor }
          : { owner: params.owner, name: params.name, createdBy: login },
        options,
      );
      if (!pageRes.ok) return pageRes;
      pagesForLogin++;
      totalPages++;

      const conn = pageRes.data.repository?.issues;
      if (!conn || !Array.isArray(conn.nodes) || typeof conn.pageInfo?.hasNextPage !== 'boolean') {
        return {
          ok: false,
          code: 'invalid_graphql_response',
          detail: `Discovery query returned an incomplete issues connection for ${repoSlug} (createdBy=${login}).`,
          fix: 'Verify repository access and rerun.',
        };
      }

      for (const node of conn.nodes) {
        if (!node || typeof node.number !== 'number' || !Number.isInteger(node.number) ||
            node.number <= 0 || node.number > MAX_GRAPHQL_INT32 || typeof node.id !== 'string' || node.id === '' ||
            (node.state !== 'OPEN' && node.state !== 'CLOSED') ||
            !matchesTargetRepository(node.repository, params.repoNodeId ?? null, repoSlug.toLowerCase())) {
          return {
            ok: false, code: 'invalid_graphql_response',
            detail: `Discovery query returned an invalid issue for ${repoSlug} (createdBy=${login}).`,
            fix: 'Verify GitHub returned complete issues from the target repository, then rerun plan.',
          };
        }
        const number = node.number;
        checkedCount++;
        const createdAt = typeof node.createdAt === 'string' ? node.createdAt : '';
        if (createdAt !== '' && (oldestCreatedAt === null || createdAt < oldestCreatedAt)) {
          oldestCreatedAt = createdAt;
        }
        if (createdAt !== '' && (oldestForLogin === null || createdAt < oldestForLogin)) oldestForLogin = createdAt;
        if (!byNumber.has(number)) {
          byNumber.set(number, {
            id: node.id,
            number,
            title: typeof node.title === 'string' ? node.title : '',
            body: typeof node.body === 'string' ? node.body : '',
            state: node.state,
            url: typeof node.url === 'string' ? node.url : '',
            createdAt,
            updatedAt: typeof node.updatedAt === 'string' ? node.updatedAt : '',
            authorLogin: typeof node.author?.login === 'string' ? node.author.login : null,
            repoId: typeof node.repository?.id === 'string' ? node.repository.id : null,
            repoNameWithOwner:
              typeof node.repository?.nameWithOwner === 'string' ? node.repository.nameWithOwner : null,
          });
        }
      }

      if (!conn.pageInfo.hasNextPage) break;
      const nextCursor = conn.pageInfo.endCursor;
      if (typeof nextCursor !== 'string' || nextCursor === '' || seenCursors.has(nextCursor)) {
        return {
          ok: false, code: 'invalid_graphql_response',
          detail: `Discovery query returned a missing or repeated cursor for ${repoSlug} (createdBy=${login}).`,
          fix: 'Rerun plan when GitHub returns complete pagination data.',
        };
      }
      if (pagesForLogin >= maxPages) {
        const oldestLabel = oldestForLogin ?? 'unknown';
        return {
          ok: false,
          code: 'discovery_incomplete',
          checkedCount,
          pagesFetched: totalPages,
          oldestCreatedAt: oldestForLogin,
          maxPages,
          login,
          detail: `Discovery reached the page bound (${maxPages} pages for creator "${login}") on ${repoSlug} after checking ${checkedCount} issue(s); oldest createdAt reached: ${oldestLabel}.`,
          fix: `Rerun with --discovery-pages <n> (greater than ${maxPages}), or reconcile manually by adding the work item's issueNumber, issueNodeId, and kind to the sync ID map.`,
        };
      }
      cursor = nextCursor;
      seenCursors.add(nextCursor);
    }
  }

  return {
    ok: true,
    issues: [...byNumber.values()].sort((a, b) => a.number - b.number),
    checkedCount,
    pagesFetched: totalPages,
    oldestCreatedAt,
  };
}

export function buildVerifyPointersQuery(issueNumbers: number[]): string {
  const aliases = issueNumbers.map(
    (num, idx) => `    issue_${idx}: issue(number: ${num}) {
      id
      number
      title
      body
      state
      url
      updatedAt
      author { login }
      repository { id nameWithOwner }
    }`,
  );
  return `query RoadmapGhVerifyPointers($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    id
    nameWithOwner
${aliases.join('\n')}
  }
}`;
}

/**
 * Batch-verify candidate filed backlog issue URLs via read-only aliased GraphQL queries.
 * Missing issues (NOT_FOUND) are omitted rather than failing the batch.
 */
export function verifyFiledPointers(
  runner: GhRunner,
  targets: Array<{ owner: string; name: string; number: number }>,
  options?: GhRunOptions & { mirrorRepoSlug?: string },
): VerifyFiledPointersResult {
  const byRepo = new Map<string, { owner: string; name: string; numbers: Set<number> }>();
  for (const t of targets) {
    if (!Number.isInteger(t.number) || t.number <= 0 || t.number > MAX_GRAPHQL_INT32) continue;
    const key = `${t.owner}/${t.name}`.toLowerCase();
    let entry = byRepo.get(key);
    if (!entry) {
      entry = { owner: t.owner, name: t.name, numbers: new Set() };
      byRepo.set(key, entry);
    }
    entry.numbers.add(t.number);
  }

  const verified = new Map<string, VerifiedPointerIssue>();
  const sortedRepos = [...byRepo.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  for (const [repoKey, { owner, name, numbers }] of sortedRepos) {
    const sortedNumbers = [...numbers].sort((a, b) => a - b);
    const repoSlug = `${owner}/${name}`;
    for (let offset = 0; offset < sortedNumbers.length; offset += ISSUE_ALIAS_CHUNK_SIZE) {
      const chunk = sortedNumbers.slice(offset, offset + ISSUE_ALIAS_CHUNK_SIZE);
      const query = buildVerifyPointersQuery(chunk);
      type VerifyData = {
        repository?: (Record<string, unknown> & { id?: string; nameWithOwner?: string }) | null;
      };
      const res = runGraphQLRead<VerifyData>(
        runner,
        query,
        { owner, name },
        {
          ...options,
          allowNotFoundErrors: true,
          allowUnavailableRepository: options?.mirrorRepoSlug !== undefined &&
            options.mirrorRepoSlug.toLowerCase() !== repoKey,
        },
      );
      if (!res.ok) return res;

      const repoObj = res.data.repository;
      if (!repoObj || typeof repoObj !== 'object' || Array.isArray(repoObj)) {
        continue;
      }
      const canonicalSlug = typeof repoObj.nameWithOwner === 'string' && isValidRepoSlug(repoObj.nameWithOwner)
        ? repoObj.nameWithOwner
        : repoSlug;
      const canonicalId = typeof repoObj.id === 'string' && repoObj.id !== '' ? repoObj.id : null;
      for (let idx = 0; idx < chunk.length; idx++) {
        const queriedNumber = chunk[idx]!;
        const rawIssue = repoObj[`issue_${idx}`] as RawDiscoveredIssueNode | null | undefined;
        if (!rawIssue || typeof rawIssue.number !== 'number' || typeof rawIssue.id !== 'string') continue;
        if (rawIssue.number !== queriedNumber ||
            !matchesTargetRepository(rawIssue.repository, canonicalId, canonicalSlug.toLowerCase())) continue;
        verified.set(`${repoKey}#${rawIssue.number}`, {
          repoSlug: canonicalSlug,
          number: rawIssue.number,
          id: rawIssue.id,
          title: typeof rawIssue.title === 'string' ? rawIssue.title : '',
          body: typeof rawIssue.body === 'string' ? rawIssue.body : '',
          state: typeof rawIssue.state === 'string' ? rawIssue.state : 'OPEN',
          url: typeof rawIssue.url === 'string' ? rawIssue.url : '',
          updatedAt: typeof rawIssue.updatedAt === 'string' ? rawIssue.updatedAt : '',
          authorLogin: typeof rawIssue.author?.login === 'string' ? rawIssue.author.login : null,
          repoId: typeof rawIssue.repository?.id === 'string' ? rawIssue.repository.id : null,
          repoNameWithOwner:
            typeof rawIssue.repository?.nameWithOwner === 'string' ? rawIssue.repository.nameWithOwner : null,
        });
      }
    }
  }

  return { ok: true, issues: verified };
}
