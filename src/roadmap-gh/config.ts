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
import { Lexer, Marked, Tokenizer, type Token, type Tokens } from 'marked';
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

// Match src/audit/lib/markdown.ts: CommonMark/GFM lexer with spaces/tabs allowed after closing fences.
const originalFences = Lexer.rules.block.gfm.fences;
const fences = new RegExp(
  originalFences.source.replace(' *(?=\\n|$)', '[ \\t]*(?=\\n|$)'),
  originalFences.flags,
);
const markdownLexer = new Marked({ gfm: true, pedantic: false });
markdownLexer.use({
  tokenizer: {
    fences(src) {
      const rules = this.rules;
      this.rules = { ...rules, block: { ...rules.block, fences } };
      try {
        return Tokenizer.prototype.fences.call(this, src);
      } finally {
        this.rules = rules;
      }
    },
  },
});

export type ActiveHtmlToken = {
  line: number;
  text: string;
  indentedCode: boolean;
};

function advanceLine(line: number, raw: string): number {
  return line + raw.split('\n').length - 1;
}

/**
 * Walk a Markdown document with `marked`'s GFM lexer and return active HTML
 * tokens outside fenced code blocks, inline code spans, and blockquotes.
 * Indented code blocks are returned with `indentedCode: true` so callers can
 * either ignore them or fail closed on ambiguous indented directives.
 */
const RAW_TEXT_HTML_TAGS = new Set(['script', 'style', 'textarea', 'pre']);
const HTML_TAG_START_RE = /<(\/?)([A-Za-z][A-Za-z0-9:-]*)/y;

function findRawTextCloseEnd(lowerRaw: string, tagName: string, fromIdx: number): number {
  const closePrefix = `</${tagName}`;
  let pos = fromIdx;
  while (pos < lowerRaw.length) {
    const idx = lowerRaw.indexOf(closePrefix, pos);
    if (idx === -1) return -1;
    let end = idx + closePrefix.length;
    while (end < lowerRaw.length && (lowerRaw[end] === ' ' || lowerRaw[end] === '\t' || lowerRaw[end] === '\n')) {
      end += 1;
    }
    if (lowerRaw[end] === '>') {
      return end + 1;
    }
    pos = idx + closePrefix.length;
  }
  return -1;
}

function extractHtmlCommentsPreservingLines(
  raw: string,
  state: { openRawTextTag: string | null },
): string {
  // Linear O(n) single-pass scanner: skips raw-text elements (<script>, <style>, <textarea>, <pre>)
  // across sibling tokens via `state.openRawTextTag` and skips HTML element tags, preserving only
  // real `<!-- ... -->` comment spans and replacing all other non-newline chars with spaces.
  const out: string[] = [];
  const maskToSpaces = (s: string): string => s.replace(/[^\n]/g, ' ');
  // ASCII-only lowercasing preserves 1:1 UTF-16 code unit indices (avoids U+0130 'İ' length shift).
  const lowerRaw = raw.replace(/[A-Z]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 32));
  let i = 0;
  const n = raw.length;

  while (i < n) {
    if (state.openRawTextTag !== null) {
      const closeEnd = findRawTextCloseEnd(lowerRaw, state.openRawTextTag, i);
      if (closeEnd === -1) {
        out.push(maskToSpaces(raw.slice(i)));
        break;
      }
      out.push(maskToSpaces(raw.slice(i, closeEnd)));
      state.openRawTextTag = null;
      i = closeEnd;
      continue;
    }

    if (raw.startsWith('<!--', i)) {
      if (raw[i + 4] === '>') {
        out.push('<!-->');
        i += 5;
        continue;
      }
      if (raw.startsWith('->', i + 4)) {
        out.push('<!--->');
        i += 6;
        continue;
      }
      const end = raw.indexOf('-->', i + 4);
      if (end === -1) {
        out.push(maskToSpaces(raw.slice(i)));
        break;
      }
      out.push(raw.slice(i, end + 3));
      i = end + 3;
      continue;
    }

    if (raw[i] === '<') {
      HTML_TAG_START_RE.lastIndex = i;
      const tagMatch = HTML_TAG_START_RE.exec(raw);
      if (tagMatch) {
        const isClosing = tagMatch[1] === '/';
        const tagName = tagMatch[2]!.toLowerCase();
        let j = i + tagMatch[0].length;
        let quote: string | null = null;
        let expectAttrValue = false;
        let closed = false;
        while (j < n) {
          const ch = raw[j]!;
          if (quote !== null) {
            if (ch === quote) quote = null;
          } else if (ch === '=') {
            expectAttrValue = true;
          } else if (expectAttrValue && (ch === '"' || ch === "'")) {
            quote = ch;
            expectAttrValue = false;
          } else if (expectAttrValue && (ch === ' ' || ch === '\t' || ch === '\n')) {
            // whitespace between '=' and quoted value
          } else if (ch === '>') {
            j += 1;
            closed = true;
            break;
          } else if (ch === '<') {
            break;
          } else {
            expectAttrValue = false;
          }
          j += 1;
        }
        if (closed) {
          const isSelfClosing = /\/\s*>$/.test(raw.slice(i, j));
          out.push(maskToSpaces(raw.slice(i, j)));
          i = j;
          if (!isClosing && !isSelfClosing && RAW_TEXT_HTML_TAGS.has(tagName)) {
            state.openRawTextTag = tagName;
          }
        } else {
          // Unclosed '<word' (e.g. prose 'x <n'): mask only '<' so following comments stay intact.
          out.push(' ');
          i += 1;
        }
        continue;
      }
    }

    out.push(raw[i] === '\n' ? '\n' : ' ');
    i += 1;
  }

  return out.join('');
}

export function collectMarkdownHtmlTokens(content: string): ActiveHtmlToken[] {
  if (content === '') return [];
  const normalized = content
    .split('\n')
    .map((l) => l.replace(/\r$/, '').replace(/\r/g, ' '))
    .join('\n');
  const tokens = markdownLexer.lexer(normalized);
  const results: ActiveHtmlToken[] = [];

  const walk = (
    list: Token[],
    startLine: number,
    inlineHtmlState: { openRawTextTag: string | null } | null,
  ): void => {
    let line = startLine;
    for (const token of list) {
      if (token.type === 'code') {
        const codeToken = token as Tokens.Code;
        if (codeToken.codeBlockStyle === 'indented') {
          results.push({ line: line + 1, text: codeToken.raw, indentedCode: true });
        }
      } else if (token.type === 'blockquote' || token.type === 'codespan' || token.type === 'space') {
        // Skip quoted examples and inline code spans.
      } else if (token.type === 'html') {
        const state = inlineHtmlState ?? { openRawTextTag: null };
        const commentOnly = extractHtmlCommentsPreservingLines(token.raw, state);
        if (commentOnly.includes('<!--')) {
          results.push({ line: line + 1, text: commentOnly, indentedCode: false });
        }
      } else if (token.type === 'list') {
        let itemLine = line;
        for (const item of (token as Tokens.List).items) {
          walk(item.tokens, itemLine, null);
          itemLine = advanceLine(itemLine, item.raw);
        }
      } else if (token.type === 'table') {
        const tableToken = token as Tokens.Table;
        for (const cell of tableToken.header) {
          if (Array.isArray(cell.tokens)) walk(cell.tokens, line, { openRawTextTag: null });
        }
        for (let rowIdx = 0; rowIdx < tableToken.rows.length; rowIdx++) {
          const row = tableToken.rows[rowIdx]!;
          for (const cell of row) {
            if (Array.isArray(cell.tokens)) walk(cell.tokens, line + 2 + rowIdx, { openRawTextTag: null });
          }
        }
      } else if ('tokens' in token && Array.isArray((token as { tokens?: Token[] }).tokens)) {
        const childState = inlineHtmlState ?? { openRawTextTag: null };
        walk((token as { tokens: Token[] }).tokens, line, childState);
      }
      line = advanceLine(line, token.raw);
    }
  };

  walk(tokens, 0, null);
  return results;
}

function isPlanBackend(value: string): value is PlanBackend {
  return (PLAN_BACKENDS as readonly string[]).includes(value);
}

/**
 * Parse `<!-- roadmap:plan_backend=files|mirror|github -->` from CLAUDE.md content.
 *
 * Uses `marked`'s GFM lexer so markers inside fenced code blocks, inline code
 * spans (including backslash-escaped backticks), and blockquotes are ignored.
 * Fails closed on indented ambiguous markers (4+ spaces or tab), empty/unknown
 * values, or conflicting duplicate markers.
 */
export function readPlanBackend(claudeMdContent: string): PlanBackendResult {
  if (claudeMdContent === '') {
    return { ok: true, backend: DEFAULT_PLAN_BACKEND, explicit: false, line: null };
  }

  const rawLines = claudeMdContent.split('\n').map((l) => l.replace(/\r$/, ''));
  let found: { backend: PlanBackend; line: number } | null = null;
  const htmlTokens = collectMarkdownHtmlTokens(claudeMdContent);

  for (const tok of htmlTokens) {
    const tokenLines = tok.text.split('\n');
    for (let offset = 0; offset < tokenLines.length; offset++) {
      const lineNo = tok.line + offset;
      const lineText = tokenLines[offset]!;
      const rawLine = rawLines[lineNo - 1] ?? lineText;

      for (const match of lineText.matchAll(PLAN_BACKEND_MARKER_RE)) {
        if (tok.indentedCode || /^( {4}|\t)/.test(rawLine)) {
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
  let containmentBase = repoRoot;
  let resolvedPath = isExplicit
    ? resolve(options?.cwd ?? repoRoot, mapPath)
    : join(repoRoot, DEFAULT_ID_MAP_REL);

  let lstat: ReturnType<typeof lstatSync> | null = null;
  try {
    lstat = lstatSync(resolvedPath);
  } catch (error) {
    const errCode = (error as NodeJS.ErrnoException | null)?.code;
    if (errCode === 'ENOENT' && !isExplicit) {
      // If invoked from a subdirectory (e.g. docs/), fall back to the enclosing Git worktree root's ID map.
      const canonicalRepo = canonicalizePath(repoRoot);
      const gitRoot = findGitWorktreeRoot(canonicalRepo);
      if (gitRoot !== null && gitRoot !== canonicalRepo) {
        const rootMapPath = join(gitRoot, DEFAULT_ID_MAP_REL);
        try {
          lstat = lstatSync(rootMapPath);
          resolvedPath = rootMapPath;
          containmentBase = gitRoot;
        } catch (rootErr) {
          if ((rootErr as NodeJS.ErrnoException | null)?.code !== 'ENOENT') {
            const message = rootErr instanceof Error ? rootErr.message : String(rootErr);
            return {
              ok: false,
              code: 'invalid_map',
              path: rootMapPath,
              detail: `Unable to stat ID map at ${rootMapPath}: ${message}`,
              fix: 'Verify file permissions or pass a readable JSON file with --map <path>.',
            };
          }
        }
      }
      if (lstat === null) {
        return {
          ok: true,
          exists: false,
          path: resolvedPath,
          map: { schema: ID_MAP_SCHEMA, items: {} },
        };
      }
    } else if (errCode === 'ENOENT') {
      return {
        ok: false,
        code: 'invalid_map',
        path: resolvedPath,
        detail: `Explicit ID map path "${resolvedPath}" does not exist.`,
        fix: `Pass an existing JSON file with --map <path>, or omit --map to use the default ${DEFAULT_ID_MAP_REL}.`,
      };
    } else {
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

  if (!isExplicit) {
    // Refuse symlinks (including dangling symlinks) or files resolving outside the repository for repo-discovered default ID maps.
    if (lstat.isSymbolicLink() || !lstat.isFile()) {
      return {
        ok: false,
        code: 'invalid_map',
        path: resolvedPath,
        detail: `Refusing non-regular or symlinked ID map at ${resolvedPath}.`,
        fix: `Replace ${DEFAULT_ID_MAP_REL} with a regular file inside the repository, or pass an explicit --map <path>.`,
      };
    }
    try {
      const canonicalBase = canonicalizePath(containmentBase);
      const realMapPath = realpathSync(resolvedPath);
      if (!isInsideOrEqual(realMapPath, canonicalBase)) {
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
        detail: `Unable to resolve ID map at ${resolvedPath}: ${message}`,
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
