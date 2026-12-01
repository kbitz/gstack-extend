/**
 * config.ts — per-project plan-backend setting, sync ID map validation, and
 * external staging directory resolution for `bin/roadmap-gh`.
 *
 * Pure configuration and path helpers; never mutates the repository and never
 * reads credential or token files.
 */

import { existsSync, lstatSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import type { Token, Tokens } from 'marked';
import { advanceLine, lexPlanningMarkdown } from '../audit/lib/markdown.ts';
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
const PLAN_BACKEND_COMMENT_RE = /^(\s*)roadmap:plan_backend=([^\n]*?)\s*$/;
const INDENTED_PLAN_BACKEND_RE = /<!--(\s*)roadmap:plan_backend=[^\n]*?\s*-->/;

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

export type ActiveHtmlToken = {
  line: number;
  text: string;
  indentedCode: boolean;
};

const RAW_TEXT_HTML_TAGS = new Set(['script', 'style', 'textarea', 'pre']);
const HTML_TAG_START_RE = /<(\/?)([A-Za-z][A-Za-z0-9:-]*)(?=[\s/>])/y;
const MARKUP_DECL_RE = /<!(?:DOCTYPE\b(?:[^[>]|\[[^\]]*\])*|[A-Za-z][^>\n]*)>/iy;
const BLANK_LIST_ITEM_PREFIX_RE = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]*\n(?:[ \t]*\n)*/;

type HtmlScanState = {
  openRawTextTag: string | null;
  openConstruct: 'comment' | 'cdata' | 'pi' | 'doctype' | null;
};

function extractHtmlComments(
  raw: string,
  startLine: number,
  state: HtmlScanState,
  out: ActiveHtmlToken[],
): void {
  let i = 0;
  let line = startLine;
  const n = raw.length;
  const step = (nextI: number): void => {
    line = advanceLine(line, raw.slice(i, nextI));
    i = nextI;
  };

  while (i < n) {
    if (state.openConstruct !== null) {
      const term = state.openConstruct === 'comment' ? '-->' : state.openConstruct === 'cdata' ? ']]>' : state.openConstruct === 'pi' ? '?>' : ']>';
      const end = raw.indexOf(term, i);
      if (end === -1) break;
      state.openConstruct = null;
      step(end + term.length);
      continue;
    }

    if (state.openRawTextTag !== null) {
      const closeRe = new RegExp(`</${state.openRawTextTag}(?=[\\s/>])`, 'ig');
      closeRe.lastIndex = i;
      const m = closeRe.exec(raw);
      if (!m) break;
      const gt = raw.indexOf('>', m.index + m[0].length);
      if (gt === -1) break;
      state.openRawTextTag = null;
      step(gt + 1);
      continue;
    }

    if (raw.startsWith('<!--', i)) {
      if (raw[i + 4] === '>') { step(i + 5); continue; }
      if (raw.startsWith('->', i + 4)) { step(i + 6); continue; }
      const end = raw.indexOf('-->', i + 4);
      if (end === -1) { state.openConstruct = 'comment'; break; }
      out.push({ line, text: raw.slice(i + 4, end), indentedCode: false });
      step(end + 3);
      continue;
    }

    if (raw.startsWith('<![CDATA[', i)) {
      const end = raw.indexOf(']]>', i + 9);
      if (end === -1) { state.openConstruct = 'cdata'; break; }
      step(end + 3);
      continue;
    }

    if (raw.startsWith('<?', i)) {
      const end = raw.indexOf('?>', i + 2);
      if (end === -1) { state.openConstruct = 'pi'; break; }
      step(end + 2);
      continue;
    }

    if (raw[i] === '<') {
      MARKUP_DECL_RE.lastIndex = i;
      const decl = MARKUP_DECL_RE.exec(raw);
      if (decl) { step(i + decl[0].length); continue; }
      if (/^<!DOCTYPE\b[^>\n]*\[/i.test(raw.slice(i))) { state.openConstruct = 'doctype'; break; }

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
          step(j);
          if (!isClosing && RAW_TEXT_HTML_TAGS.has(tagName)) {
            state.openRawTextTag = tagName;
          }
        } else {
          step(i + 1);
        }
        continue;
      }
    }

    if (raw[i] === '\n') line += 1;
    i += 1;
  }
}

/**
 * Walk a Markdown document with the shared closing-fence-patched GFM lexer and
 * return top-level HTML comment bodies outside fenced code blocks, inline code
 * spans, and blockquotes. Indented code blocks are returned with
 * `indentedCode: true` so callers can ignore them or fail closed.
 */
export function collectMarkdownHtmlTokens(content: string): ActiveHtmlToken[] {
  if (content === '') return [];
  const { tokens } = lexPlanningMarkdown(content);
  const chunks: Array<{ line: number; raw: string; indentedCode: boolean }> = [];

  const collect = (list: Token[], startLine: number): void => {
    let line = startLine;
    for (const token of list) {
      if (token.type === 'code') {
        const codeToken = token as Tokens.Code;
        if (codeToken.codeBlockStyle === 'indented') {
          chunks.push({ line: line + 1, raw: codeToken.raw, indentedCode: true });
        }
      } else if (token.type === 'blockquote' || token.type === 'codespan' || token.type === 'space') {
        // Skip quoted examples and inline code spans.
      } else if (token.type === 'html') {
        chunks.push({ line: line + 1, raw: token.raw, indentedCode: false });
      } else if (token.type === 'list') {
        let itemLine = line;
        for (const item of (token as Tokens.List).items) {
          const blankLead = item.tokens[0]?.type !== 'space' ? BLANK_LIST_ITEM_PREFIX_RE.exec(item.raw) : null;
          collect(item.tokens, blankLead ? advanceLine(itemLine, blankLead[0]) : itemLine);
          itemLine = advanceLine(itemLine, item.raw);
        }
      } else if (token.type === 'table') {
        const tableToken = token as Tokens.Table;
        for (const cell of tableToken.header) {
          if (Array.isArray(cell.tokens)) collect(cell.tokens, line);
        }
        for (let rowIdx = 0; rowIdx < tableToken.rows.length; rowIdx++) {
          for (const cell of tableToken.rows[rowIdx]!) {
            if (Array.isArray(cell.tokens)) collect(cell.tokens, line + 2 + rowIdx);
          }
        }
      } else if ('tokens' in token && Array.isArray((token as { tokens?: Token[] }).tokens)) {
        collect((token as { tokens: Token[] }).tokens, line);
      }
      line = advanceLine(line, token.raw);
    }
  };
  collect(tokens, 0);

  const lastCloser: Record<string, number> = { comment: -1, cdata: -1, pi: -1, doctype: -1, script: -1, style: -1, textarea: -1, pre: -1 };
  const closeTags: Array<[string, RegExp]> = [...RAW_TEXT_HTML_TAGS].map((t) => [t, new RegExp(`</${t}(?=[\\s/>])`, 'i')]);
  for (let i = chunks.length - 1; i >= 0; i--) {
    const chunk = chunks[i]!;
    if (chunk.indentedCode) continue;
    const raw = chunk.raw;
    if (lastCloser.comment === -1 && raw.includes('-->')) lastCloser.comment = i;
    if (lastCloser.cdata === -1 && raw.includes(']]>')) lastCloser.cdata = i;
    if (lastCloser.pi === -1 && raw.includes('?>')) lastCloser.pi = i;
    if (lastCloser.doctype === -1 && raw.includes(']>')) lastCloser.doctype = i;
    for (const [tag, re] of closeTags) {
      if (lastCloser[tag] === -1) {
        const m = re.exec(raw);
        if (m && raw.indexOf('>', m.index + m[0].length) !== -1) lastCloser[tag] = i;
      }
    }
  }

  const results: ActiveHtmlToken[] = [];
  const htmlState: HtmlScanState = { openRawTextTag: null, openConstruct: null };
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    if (chunk.indentedCode) {
      if (htmlState.openConstruct === null && htmlState.openRawTextTag === null) {
        results.push({ line: chunk.line, text: chunk.raw, indentedCode: true });
      }
      continue;
    }
    extractHtmlComments(chunk.raw, chunk.line, htmlState, results);
    if (htmlState.openConstruct !== null && lastCloser[htmlState.openConstruct]! <= i) htmlState.openConstruct = null;
    if (htmlState.openRawTextTag !== null && lastCloser[htmlState.openRawTextTag]! <= i) htmlState.openRawTextTag = null;
  }
  return results;
}

function isPlanBackend(value: string): value is PlanBackend {
  return (PLAN_BACKENDS as readonly string[]).includes(value);
}

/**
 * Parse `<!-- roadmap:plan_backend=files|mirror|github -->` from CLAUDE.md content.
 *
 * Uses the shared GFM lexer so markers inside fenced code blocks, inline code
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
    if (tok.indentedCode) {
      const m = INDENTED_PLAN_BACKEND_RE.exec(tok.text);
      if (m) {
        const lineNo = advanceLine(tok.line, tok.text.slice(0, m.index) + (m[1] ?? ''));
        return {
          ok: false,
          code: 'invalid_config',
          detail: `CLAUDE.md:${lineNo}: ambiguous indented roadmap:plan_backend marker`,
          fix: 'Place active <!-- roadmap:plan_backend=files|mirror|github --> markers at the top level (at most 3 leading spaces), or put examples inside fenced code blocks.',
        };
      }
      continue;
    }

    const match = PLAN_BACKEND_COMMENT_RE.exec(tok.text);
    if (!match) continue;

    const lineNo = advanceLine(tok.line, match[1] ?? '');
    const rawLine = rawLines[lineNo - 1] ?? '';
    if (/^( {4}|\t)/.test(rawLine)) {
      return {
        ok: false,
        code: 'invalid_config',
        detail: `CLAUDE.md:${lineNo}: ambiguous indented roadmap:plan_backend marker`,
        fix: 'Place active <!-- roadmap:plan_backend=files|mirror|github --> markers at the top level (at most 3 leading spaces), or put examples inside fenced code blocks.',
      };
    }

    const rawValue = (match[2] ?? '').trim();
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
  if (!REPO_SLUG_RE.test(value)) return false;
  const [owner, name] = value.split('/');
  return owner !== '.' && owner !== '..' && name !== '.' && name !== '..';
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
  const failMap = (detail: string, fix: string, path = resolvedPath): ReadIdMapResult => ({
    ok: false,
    code: 'invalid_map',
    path,
    detail,
    fix,
  });
  const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

  let lstat: ReturnType<typeof lstatSync> | null = null;
  try {
    lstat = lstatSync(resolvedPath);
  } catch (error) {
    const errCode = (error as NodeJS.ErrnoException | null)?.code;
    if (errCode === 'ENOENT' && !isExplicit) {
      // If invoked from a subdirectory (e.g. docs/), fall back to the enclosing Git worktree root's ID map.
      let canonicalRepo: string;
      try {
        canonicalRepo = canonicalizePath(repoRoot);
      } catch (canonErr) {
        return failMap(
          `Unable to resolve repository path "${repoRoot}": ${errMsg(canonErr)}`,
          'Verify repository path symlinks or pass a readable JSON file with --map <path>.',
        );
      }
      const gitRoot = findGitWorktreeRoot(canonicalRepo);
      if (gitRoot !== null && gitRoot !== canonicalRepo) {
        const rootMapPath = join(gitRoot, DEFAULT_ID_MAP_REL);
        try {
          lstat = lstatSync(rootMapPath);
          resolvedPath = rootMapPath;
          containmentBase = gitRoot;
        } catch (rootErr) {
          if ((rootErr as NodeJS.ErrnoException | null)?.code !== 'ENOENT') {
            return failMap(
              `Unable to stat ID map at ${rootMapPath}: ${errMsg(rootErr)}`,
              'Verify file permissions or pass a readable JSON file with --map <path>.',
              rootMapPath,
            );
          }
        }
      }
      if (lstat === null) {
        return { ok: true, exists: false, path: resolvedPath, map: { schema: ID_MAP_SCHEMA, items: {} } };
      }
    } else if (errCode === 'ENOENT') {
      return failMap(
        `Explicit ID map path "${resolvedPath}" does not exist.`,
        `Pass an existing JSON file with --map <path>, or omit --map to use the default ${DEFAULT_ID_MAP_REL}.`,
      );
    } else {
      return failMap(
        `Unable to stat ID map at ${resolvedPath}: ${errMsg(error)}`,
        'Verify file permissions or pass a readable JSON file with --map <path>.',
      );
    }
  }

  if (!isExplicit) {
    // Refuse symlinks (including dangling symlinks) or files resolving outside the repository for repo-discovered default ID maps.
    if (lstat.isSymbolicLink() || !lstat.isFile()) {
      return failMap(
        `Refusing non-regular or symlinked ID map at ${resolvedPath}.`,
        `Replace ${DEFAULT_ID_MAP_REL} with a regular file inside the repository, or pass an explicit --map <path>.`,
      );
    }
    try {
      const canonicalBase = canonicalizePath(containmentBase);
      const realMapPath = realpathSync(resolvedPath);
      if (!isInsideOrEqual(realMapPath, canonicalBase)) {
        return failMap(
          `Refusing ID map ${resolvedPath} because it resolves outside the repository (${realMapPath}).`,
          `Keep ${DEFAULT_ID_MAP_REL} inside the repository without symlinks, or pass an explicit --map <path>.`,
        );
      }
    } catch (error) {
      return failMap(
        `Unable to resolve ID map at ${resolvedPath}: ${errMsg(error)}`,
        'Verify file permissions or pass a readable JSON file with --map <path>.',
      );
    }
  }

  let rawText: string;
  try {
    rawText = readFileSync(resolvedPath, 'utf8');
  } catch (error) {
    return failMap(
      `Unable to read ID map at ${resolvedPath}: ${errMsg(error)}`,
      'Verify file permissions or pass a readable JSON file with --map <path>.',
    );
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

const MAX_SYMLINK_HOPS = 40;

/** Canonicalize a path physically, expanding symlinks left-to-right before `..` even on dangling targets. */
function canonicalizePath(targetPath: string): string {
  try {
    return realpathSync(targetPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
  }

  const splitRe = process.platform === 'win32' ? /[\\/]+/ : /\/+/;
  let cur = isAbsolute(targetPath) ? parse(targetPath).root : realpathSync(process.cwd());
  const tail = isAbsolute(targetPath) ? targetPath.slice(cur.length) : targetPath;
  const queue = tail.split(splitRe);
  let hops = 0;

  while (queue.length > 0) {
    const seg = queue.shift()!;
    if (seg === '' || seg === '.') continue;
    if (seg === '..') { cur = dirname(cur); continue; }
    const next = join(cur, seg);
    try {
      const st = lstatSync(next);
      if (st.isSymbolicLink()) {
        if (++hops > MAX_SYMLINK_HOPS) {
          const err = new Error(`Too many levels of symbolic links while resolving "${targetPath}"`) as NodeJS.ErrnoException;
          err.code = 'ELOOP';
          throw err;
        }
        const linkTarget = readlinkSync(next);
        if (isAbsolute(linkTarget)) {
          cur = parse(linkTarget).root;
          queue.unshift(...linkTarget.slice(cur.length).split(splitRe));
        } else {
          queue.unshift(...linkTarget.split(splitRe));
        }
        continue;
      }
      cur = next;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT' || code === 'ENOTDIR') { cur = next; continue; }
      throw error;
    }
  }
  return cur;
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
  const failStaging = (detail: string, fix: string): ResolveStagingDirResult => ({
    ok: false, code: 'invalid_staging_dir', detail, fix,
  });
  const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

  let canonicalRepo: string;
  try {
    canonicalRepo = canonicalizePath(repoRoot);
  } catch (error) {
    return failStaging(`Unable to resolve repository path "${repoRoot}": ${errMsg(error)}`, 'Verify repository path symlinks and permissions.');
  }
  const gitRoot = findGitWorktreeRoot(canonicalRepo);
  const containmentRoot = gitRoot !== null && isInsideOrEqual(canonicalRepo, gitRoot) ? gitRoot : canonicalRepo;

  if (opts.stagingDir !== undefined) {
    if (opts.stagingDir.trim() === '') {
      return failStaging('--staging-dir cannot be empty', 'Pass a directory path outside the repository work tree.');
    }
    let candidate: string;
    try {
      candidate = canonicalizePath(opts.stagingDir);
    } catch (error) {
      return failStaging(
        `Unable to resolve --staging-dir "${opts.stagingDir}": ${errMsg(error)}`,
        'Pass a valid directory path outside the repository work tree without symlink loops.',
      );
    }
    if (isInsideOrEqual(candidate, canonicalRepo) || isInsideOrEqual(candidate, containmentRoot)) {
      return failStaging(
        `Refusing --staging-dir "${candidate}" because it lies inside the repository work tree "${containmentRoot}"`,
        'Choose a staging directory outside the repository work tree (or omit --staging-dir to use the default external staging directory).',
      );
    }
    return { ok: true, path: candidate, explicit: true };
  }

  const env = opts.env ?? process.env;
  const rawHome = env['HOME'] ?? '';
  let home = rawHome.trim() !== '' && isAbsolute(rawHome) ? rawHome : '';
  if (home === '') {
    for (const get of [homedir, () => userInfo().homedir]) {
      try {
        const c = get();
        if (c && isAbsolute(c)) { home = c; break; }
      } catch { /* try next */ }
    }
  }
  if (home === '') {
    return failStaging('Unable to determine an absolute HOME directory.', 'Set an absolute HOME or pass --staging-dir <path>.');
  }
  const slug = (opts.slug && opts.slug.trim() !== '' ? opts.slug.trim() : basename(containmentRoot))
    .replace(/[^A-Za-z0-9._-]+/g, '-');
  if (slug === '' || slug === '.' || slug === '..') {
    return failStaging(
      `Invalid staging slug "${slug}"`,
      'Pass a non-empty slug that is not "." or "..", or pass an explicit --staging-dir outside the repository.',
    );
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
    defaultPath = isDir
      ? join(projectDir, 'roadmap-gh', 'staging')
      : join(home, 'scratch', 'gstack-roadmap-gh', slug, 'staging');
  } else {
    defaultPath = join(home, 'scratch', 'gstack-roadmap-gh', slug, 'staging');
  }

  let canonicalDefault: string;
  try {
    canonicalDefault = canonicalizePath(defaultPath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return failStaging(
      `Unable to resolve default staging directory "${defaultPath}": ${message}`,
      'Pass --staging-dir <path> pointing to a directory outside the repository work tree.',
    );
  }
  if (isInsideOrEqual(canonicalDefault, canonicalRepo) || isInsideOrEqual(canonicalDefault, containmentRoot)) {
    return failStaging(
      `Default staging directory "${canonicalDefault}" resolves inside the repository work tree "${containmentRoot}"`,
      'Pass --staging-dir <path> pointing to a directory outside the repository work tree.',
    );
  }

  return { ok: true, path: canonicalDefault, explicit: false };
}
