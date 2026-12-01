/**
 * config.ts — per-project plan-backend setting, sync ID map validation, and
 * external staging directory resolution for `bin/roadmap-gh`.
 *
 * Pure configuration and path helpers; never mutates the repository and never
 * reads credential or token files.
 */

import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { findDoc } from '../audit/lib/planning-docs.ts';
import { isValidWorkItemId } from '../audit/lib/work-item-id.ts';

export const PLAN_BACKENDS = ['files', 'mirror', 'github'] as const;
export type PlanBackend = (typeof PLAN_BACKENDS)[number];
export const DEFAULT_PLAN_BACKEND: PlanBackend = 'files';

export const ID_MAP_SCHEMA = 'roadmap-gh-map/v1' as const;
export const DEFAULT_ID_MAP_REL = '.gstack/roadmap-gh-map.json';
export const MAX_GRAPHQL_INT32 = 2_147_483_647;

const REPO_SLUG_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const GITHUB_LOGIN_RE = /^[A-Za-z0-9][A-Za-z0-9_[\]-]*$/;
const PLAN_BACKEND_MARKER_RE = /<!--\s*roadmap:plan_backend=([^\n]*?)\s*-->/g;

export type PlanBackendResult =
  | { ok: true; backend: PlanBackend; explicit: boolean; line: number | null }
  | { ok: false; code: 'invalid_config'; detail: string; fix: string };

export type RepoPlanBackendResult =
  | { ok: true; backend: PlanBackend; explicit: boolean; line: number | null; path: string | null }
  | { ok: false; code: 'invalid_config'; detail: string; fix: string; path: string | null };

export type IdMapItem = {
  issueNumber: number;
  issueNodeId?: string;
  projectItemId?: string;
  kind?: 'track' | 'future';
};

export type SyncIdMap = {
  schema: typeof ID_MAP_SCHEMA;
  repo?: string;
  projectNumber?: number;
  trustedLogins?: string[];
  items: Record<string, IdMapItem>;
};

export type ReadIdMapResult =
  | { ok: true; exists: boolean; path: string; map: SyncIdMap }
  | { ok: false; code: 'invalid_map'; path: string; detail: string; fix: string };

export type ResolveStagingDirOptions = {
  stagingDir?: string;
  env?: NodeJS.ProcessEnv;
  slug?: string;
};

export type ResolveStagingDirResult =
  | { ok: true; path: string; explicit: boolean }
  | { ok: false; code: 'invalid_staging_dir'; detail: string; fix: string };

/**
 * Mask Markdown fenced code blocks (CommonMark backtick/tilde fences) and
 * inline code spans (including multiline code spans within a paragraph) with
 * spaces while preserving line count and character offsets.
 */
export function maskMarkdownCode(text: string): string[] {
  const rawLines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  const fenced = new Set<number>();
  let fence: { char: string; len: number } | undefined;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i]!;
    // Strip optional blockquote prefixes so blockquoted fenced examples are also masked.
    const unquoted = line.replace(/^(?: {0,3}> ?)+/, '');
    if (fence) {
      fenced.add(i);
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(unquoted);
      if (close && close[1]!.charAt(0) === fence.char && close[1]!.length >= fence.len) {
        fence = undefined;
      }
      continue;
    }
    // CommonMark: backtick fence info strings cannot contain backticks.
    const open = /^ {0,3}(?:(`{3,})([^`]*)|(~{3,})(.*))$/.exec(unquoted);
    if (open) {
      const marker = open[1] ?? open[3]!;
      fence = { char: marker.charAt(0), len: marker.length };
      fenced.add(i);
    }
  }

  // Group contiguous non-fenced, non-blank lines into paragraphs and mask
  // CommonMark inline code spans (including multiline spans) within each paragraph.
  const out = rawLines.map((line, i) => (fenced.has(i) ? ' '.repeat(line.length) : line));
  let pStart = 0;
  while (pStart < rawLines.length) {
    if (fenced.has(pStart) || rawLines[pStart]!.trim() === '') {
      pStart++;
      continue;
    }
    let pEnd = pStart;
    while (pEnd < rawLines.length && !fenced.has(pEnd) && rawLines[pEnd]!.trim() !== '') {
      pEnd++;
    }

    const joined = out.slice(pStart, pEnd).join('\n');
    const chars = [...joined];
    let pos = 0;
    while (pos < chars.length) {
      if (chars[pos] !== '`') {
        pos++;
        continue;
      }
      let runEnd = pos;
      while (runEnd < chars.length && chars[runEnd] === '`') runEnd++;
      const runLen = runEnd - pos;

      // Search forward for an exact-length closing backtick run in this paragraph.
      let closePos = -1;
      let scan = runEnd;
      while (scan < chars.length) {
        if (chars[scan] !== '`') {
          scan++;
          continue;
        }
        let cEnd = scan;
        while (cEnd < chars.length && chars[cEnd] === '`') cEnd++;
        if (cEnd - scan === runLen) {
          closePos = cEnd;
          break;
        }
        scan = cEnd;
      }

      if (closePos !== -1) {
        for (let k = pos; k < closePos; k++) {
          if (chars[k] !== '\n') chars[k] = ' ';
        }
        pos = closePos;
      } else {
        pos = runEnd;
      }
    }

    const maskedParagraph = chars.join('').split('\n');
    for (let j = 0; j < maskedParagraph.length; j++) {
      out[pStart + j] = maskedParagraph[j]!;
    }
    pStart = pEnd;
  }

  return out;
}

function isPlanBackend(value: string): value is PlanBackend {
  return (PLAN_BACKENDS as readonly string[]).includes(value);
}

/**
 * Parse `<!-- roadmap:plan_backend=files|mirror|github -->` from CLAUDE.md content.
 *
 * Ignores markers inside fenced code blocks and inline code spans (including multiline).
 * Fails closed on indented ambiguous markers (4+ spaces or tab), empty/unknown
 * values, or conflicting duplicate markers.
 */
export function readPlanBackend(claudeMdContent: string): PlanBackendResult {
  if (claudeMdContent === '') {
    return { ok: true, backend: DEFAULT_PLAN_BACKEND, explicit: false, line: null };
  }

  const lines = claudeMdContent.split('\n');
  const maskedLines = maskMarkdownCode(claudeMdContent);
  let found: { backend: PlanBackend; line: number } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const rawLine = lines[i]!.replace(/\r$/, '');
    const masked = maskedLines[i]!;

    // Ignore markers inside Markdown blockquotes (quoted documentation examples).
    if (/^ {0,3}>/.test(rawLine)) {
      continue;
    }

    for (const match of masked.matchAll(PLAN_BACKEND_MARKER_RE)) {
      if (/^( {4}|\t)/.test(rawLine)) {
        return {
          ok: false,
          code: 'invalid_config',
          detail: `CLAUDE.md:${lineNo}: ambiguous indented roadmap:plan_backend marker`,
          fix: 'Place active <!-- roadmap:plan_backend=files|mirror|github --> markers at the top level (at most 3 leading spaces), or put examples inside fenced code blocks.',
        };
      }

      const rawValue = (match[1] ?? '').trim();
      if (rawValue === '' || !isPlanBackend(rawValue)) {
        return {
          ok: false,
          code: 'invalid_config',
          detail: `CLAUDE.md:${lineNo}: invalid roadmap:plan_backend value "${rawValue}"`,
          fix: `Use one of: ${PLAN_BACKENDS.join(', ')} (e.g. <!-- roadmap:plan_backend=files -->).`,
        };
      }

      if (found !== null && found.backend !== rawValue) {
        return {
          ok: false,
          code: 'invalid_config',
          detail: `CLAUDE.md:${lineNo}: conflicting roadmap:plan_backend="${rawValue}" (earlier line ${found.line} set "${found.backend}")`,
          fix: 'Keep at most one roadmap:plan_backend marker value in CLAUDE.md.',
        };
      }

      if (found === null) {
        found = { backend: rawValue, line: lineNo };
      }
    }
  }

  if (found === null) {
    return { ok: true, backend: DEFAULT_PLAN_BACKEND, explicit: false, line: null };
  }
  return { ok: true, backend: found.backend, explicit: true, line: found.line };
}

/**
 * Resolve the per-project plan backend from root `CLAUDE.md` (when a regular
 * file, even if empty), else `docs/CLAUDE.md`. Defaults to `files` when absent.
 */
export function planBackendForRepo(repoRoot: string): RepoPlanBackendResult {
  const docPath = findDoc(repoRoot, 'CLAUDE.md');
  if (docPath === null) {
    return { ok: true, backend: DEFAULT_PLAN_BACKEND, explicit: false, line: null, path: null };
  }

  let content: string;
  try {
    content = readFileSync(docPath, 'utf8');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      code: 'invalid_config',
      detail: `Failed to read ${docPath}: ${message}`,
      fix: 'Ensure CLAUDE.md is a readable UTF-8 text file.',
      path: docPath,
    };
  }

  const parsed = readPlanBackend(content);
  if (!parsed.ok) {
    return { ...parsed, path: docPath };
  }
  return { ...parsed, path: docPath };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isValidRepoSlug(value: string): boolean {
  return REPO_SLUG_RE.test(value);
}

export function isValidGitHubLogin(value: string): boolean {
  return GITHUB_LOGIN_RE.test(value);
}

/**
 * Load and validate the sync ID map (default `.gstack/roadmap-gh-map.json`).
 * Absent default map returns `{ ok: true, exists: false, map: { schema: 'roadmap-gh-map/v1', items: {} } }`.
 * An explicit `mapPath` that does not exist fails closed with `code: 'invalid_map'`.
 * Malformed JSON or schema violations fail closed with `code: 'invalid_map'`.
 */
export function readIdMap(
  repoRoot: string,
  mapPath?: string,
  options?: { cwd?: string },
): ReadIdMapResult {
  const isExplicit = mapPath !== undefined;
  const resolvedPath = isExplicit
    ? resolve(options?.cwd ?? repoRoot, mapPath)
    : join(repoRoot, DEFAULT_ID_MAP_REL);

  if (!existsSync(resolvedPath)) {
    if (isExplicit) {
      return {
        ok: false,
        code: 'invalid_map',
        path: resolvedPath,
        detail: `Explicit ID map path "${resolvedPath}" does not exist.`,
        fix: `Pass an existing JSON file with --map <path>, or omit --map to use the default ${DEFAULT_ID_MAP_REL}.`,
      };
    }
    return {
      ok: true,
      exists: false,
      path: resolvedPath,
      map: { schema: ID_MAP_SCHEMA, items: {} },
    };
  }

  if (!isExplicit) {
    // Refuse symlinks or files resolving outside repoRoot for repo-discovered default ID maps.
    try {
      const lstat = lstatSync(resolvedPath);
      if (lstat.isSymbolicLink() || !lstat.isFile()) {
        return {
          ok: false,
          code: 'invalid_map',
          path: resolvedPath,
          detail: `Refusing non-regular or symlinked ID map at ${resolvedPath}.`,
          fix: `Replace ${DEFAULT_ID_MAP_REL} with a regular file inside the repository, or pass an explicit --map <path>.`,
        };
      }
      const canonicalRepo = canonicalizePath(repoRoot);
      const realMapPath = realpathSync(resolvedPath);
      if (!isInsideOrEqual(realMapPath, canonicalRepo)) {
        return {
          ok: false,
          code: 'invalid_map',
          path: resolvedPath,
          detail: `Refusing ID map ${resolvedPath} because it resolves outside the repository (${realMapPath}).`,
          fix: `Keep ${DEFAULT_ID_MAP_REL} inside the repository without symlinks, or pass an explicit --map <path>.`,
        };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        code: 'invalid_map',
        path: resolvedPath,
        detail: `Unable to stat ID map at ${resolvedPath}: ${message}`,
        fix: 'Verify file permissions or pass a readable JSON file with --map <path>.',
      };
    }
  }

  let rawText: string;
  try {
    rawText = readFileSync(resolvedPath, 'utf8');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      code: 'invalid_map',
      path: resolvedPath,
      detail: `Unable to read ID map at ${resolvedPath}: ${message}`,
      fix: 'Verify file permissions or pass a readable JSON file with --map <path>.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      code: 'invalid_map',
      path: resolvedPath,
      detail: `Malformed JSON in ${resolvedPath}: ${message}`,
      fix: `Fix JSON syntax in ${resolvedPath} so it matches schema "${ID_MAP_SCHEMA}".`,
    };
  }

  const fail = (detail: string): ReadIdMapResult => ({
    ok: false,
    code: 'invalid_map',
    path: resolvedPath,
    detail: `${resolvedPath}: ${detail}`,
    fix: `Ensure ${resolvedPath} conforms to schema "${ID_MAP_SCHEMA}" (see docs/plan-backends.md).`,
  });

  if (!isPlainObject(parsed)) {
    return fail('root value must be a JSON object');
  }

  if (parsed.schema !== ID_MAP_SCHEMA) {
    return fail(`expected schema "${ID_MAP_SCHEMA}", got ${JSON.stringify(parsed.schema)}`);
  }

  const map: SyncIdMap = {
    schema: ID_MAP_SCHEMA,
    items: {},
  };

  if (parsed.repo !== undefined) {
    if (typeof parsed.repo !== 'string' || !isValidRepoSlug(parsed.repo)) {
      return fail(`invalid repo "${String(parsed.repo)}" (expected owner/repo)`);
    }
    map.repo = parsed.repo;
  }

  if (parsed.projectNumber !== undefined) {
    if (
      typeof parsed.projectNumber !== 'number' ||
      !Number.isInteger(parsed.projectNumber) ||
      parsed.projectNumber <= 0 ||
      parsed.projectNumber > MAX_GRAPHQL_INT32
    ) {
      return fail(`projectNumber must be a positive 32-bit integer, got ${JSON.stringify(parsed.projectNumber)}`);
    }
    map.projectNumber = parsed.projectNumber;
  }

  if (parsed.trustedLogins !== undefined) {
    if (!Array.isArray(parsed.trustedLogins)) {
      return fail('trustedLogins must be an array of GitHub login strings');
    }
    const logins: string[] = [];
    for (const entry of parsed.trustedLogins) {
      if (typeof entry !== 'string' || !isValidGitHubLogin(entry)) {
        return fail(`invalid trustedLogins entry ${JSON.stringify(entry)} (expected non-empty ASCII GitHub login without @)`);
      }
      logins.push(entry);
    }
    map.trustedLogins = logins;
  }

  if (!isPlainObject(parsed.items)) {
    return fail('items must be an object keyed by wi-<hex> work-item IDs');
  }

  const seenIssueNumbers = new Map<number, string>();
  for (const [workItemId, rawEntry] of Object.entries(parsed.items)) {
    if (!isValidWorkItemId(workItemId)) {
      return fail(`invalid work-item ID key "${workItemId}"`);
    }
    if (!isPlainObject(rawEntry)) {
      return fail(`items["${workItemId}"] must be an object`);
    }

    const issueNumber = rawEntry.issueNumber;
    if (
      typeof issueNumber !== 'number' ||
      !Number.isInteger(issueNumber) ||
      issueNumber <= 0 ||
      issueNumber > MAX_GRAPHQL_INT32
    ) {
      return fail(`items["${workItemId}"].issueNumber must be a positive 32-bit integer`);
    }

    const existingOwner = seenIssueNumbers.get(issueNumber);
    if (existingOwner !== undefined) {
      return fail(`duplicate issueNumber ${issueNumber} mapped to both "${existingOwner}" and "${workItemId}"`);
    }
    seenIssueNumbers.set(issueNumber, workItemId);

    const item: IdMapItem = { issueNumber };

    if (rawEntry.issueNodeId !== undefined) {
      if (typeof rawEntry.issueNodeId !== 'string' || rawEntry.issueNodeId.trim() === '') {
        return fail(`items["${workItemId}"].issueNodeId must be a non-empty string`);
      }
      item.issueNodeId = rawEntry.issueNodeId;
    }

    if (rawEntry.projectItemId !== undefined) {
      if (typeof rawEntry.projectItemId !== 'string' || rawEntry.projectItemId.trim() === '') {
        return fail(`items["${workItemId}"].projectItemId must be a non-empty string`);
      }
      item.projectItemId = rawEntry.projectItemId;
    }

    if (rawEntry.kind !== undefined) {
      if (rawEntry.kind !== 'track' && rawEntry.kind !== 'future') {
        return fail(`items["${workItemId}"].kind must be "track" or "future"`);
      }
      item.kind = rawEntry.kind;
    }

    map.items[workItemId] = item;
  }

  return { ok: true, exists: true, path: resolvedPath, map };
}

/** Canonicalize a path even when leaf segments do not yet exist. */
function canonicalizePath(targetPath: string): string {
  const abs = resolve(targetPath);
  const missingSegments: string[] = [];
  let cursor = abs;

  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    if (parent === cursor) break;
    missingSegments.unshift(basename(cursor));
    cursor = parent;
  }

  let base = cursor;
  try {
    base = realpathSync(cursor);
  } catch {
    base = cursor;
  }

  return missingSegments.length > 0 ? join(base, ...missingSegments) : base;
}

function isInsideOrEqual(candidate: string, root: string): boolean {
  const rel = relative(root, candidate);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function findGitWorktreeRoot(startDir: string): string | null {
  let cursor = startDir;
  while (true) {
    try {
      if (existsSync(join(cursor, '.git'))) {
        return cursor;
      }
    } catch {
      return null;
    }
    const parent = dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
}

/**
 * Resolve the external staging directory for `roadmap-gh pull`.
 *
 * Default:
 *   1. `<state-root>/projects/<slug>/roadmap-gh/staging` when `<state-root>/projects/<slug>/` exists
 *      (where `<state-root>` is absolute `GSTACK_STATE_ROOT`, else `GSTACK_HOME`, else `$HOME/.gstack`)
 *   2. `$HOME/scratch/gstack-roadmap-gh/<slug>/staging` otherwise.
 *
 * Any path resolving inside `repoRoot` (or its enclosing Git worktree root) is refused
 * so read-only `pull` can never dirty the repo.
 */
export function resolveStagingDir(
  repoRoot: string,
  opts: ResolveStagingDirOptions = {},
): ResolveStagingDirResult {
  const canonicalRepo = canonicalizePath(repoRoot);
  const gitRoot = findGitWorktreeRoot(canonicalRepo);
  const containmentRoot = gitRoot !== null && isInsideOrEqual(canonicalRepo, gitRoot) ? gitRoot : canonicalRepo;
  const env = opts.env ?? process.env;
  const homeEnv = env['HOME'];
  const home = homeEnv && homeEnv.trim() !== '' ? homeEnv : homedir();
  const slug = (opts.slug && opts.slug.trim() !== '' ? opts.slug.trim() : basename(containmentRoot))
    .replace(/[^A-Za-z0-9._-]+/g, '-');

  if (opts.stagingDir !== undefined) {
    if (opts.stagingDir.trim() === '') {
      return {
        ok: false,
        code: 'invalid_staging_dir',
        detail: '--staging-dir cannot be empty',
        fix: 'Pass a directory path outside the repository work tree.',
      };
    }
    const candidate = canonicalizePath(resolve(opts.stagingDir));
    if (isInsideOrEqual(candidate, canonicalRepo) || isInsideOrEqual(candidate, containmentRoot)) {
      return {
        ok: false,
        code: 'invalid_staging_dir',
        detail: `Refusing --staging-dir "${candidate}" because it lies inside the repository work tree "${containmentRoot}"`,
        fix: 'Choose a staging directory outside the repository work tree (or omit --staging-dir to use the default external staging directory).',
      };
    }
    return { ok: true, path: candidate, explicit: true };
  }

  const rawStateRoot =
    env.GSTACK_STATE_ROOT && env.GSTACK_STATE_ROOT.trim() !== ''
      ? env.GSTACK_STATE_ROOT.trim()
      : env.GSTACK_HOME && env.GSTACK_HOME.trim() !== ''
        ? env.GSTACK_HOME.trim()
        : join(home, '.gstack');

  let defaultPath: string;
  if (isAbsolute(rawStateRoot)) {
    const projectDir = join(rawStateRoot, 'projects', slug);
    let isDir = false;
    try {
      isDir = existsSync(projectDir) && statSync(projectDir).isDirectory();
    } catch {
      isDir = false;
    }
    if (isDir) {
      defaultPath = join(projectDir, 'roadmap-gh', 'staging');
    } else {
      defaultPath = join(home, 'scratch', 'gstack-roadmap-gh', slug, 'staging');
    }
  } else {
    defaultPath = join(home, 'scratch', 'gstack-roadmap-gh', slug, 'staging');
  }

  const canonicalDefault = canonicalizePath(defaultPath);
  if (isInsideOrEqual(canonicalDefault, canonicalRepo) || isInsideOrEqual(canonicalDefault, containmentRoot)) {
    return {
      ok: false,
      code: 'invalid_staging_dir',
      detail: `Default staging directory "${canonicalDefault}" resolves inside the repository work tree "${containmentRoot}"`,
      fix: 'Pass --staging-dir <path> pointing to a directory outside the repository work tree.',
    };
  }

  return { ok: true, path: canonicalDefault, explicit: false };
}
