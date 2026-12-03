/**
 * config.ts — per-project plan-backend setting, sync ID map validation, and
 * external staging directory resolution for `bin/roadmap-gh`.
 *
 * Pure configuration and path helpers; never mutates the repository and never
 * reads credential or token files.
 */

import { createHash } from 'node:crypto';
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

/** Return a Git-style path for a child of the repository, or null outside it. */
export function repoRelativePath(repoRoot: string, path: string): string | null {
  const rel = relative(repoRoot, path);
  if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  return rel.split(sep).join('/');
}

export function computeGitBlobId(content: Buffer | string): string {
  const bytes = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

const REPO_SLUG_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const GITHUB_LOGIN_RE = /^[A-Za-z0-9][A-Za-z0-9_[\]-]*$/;
const PLAN_BACKEND_COMMENT_RE = /^[ \t]*roadmap:plan_backend=([^\n]*)$/;

function findIndentedPlanBackend(text: string): number {
  let pos = 0;
  while (pos < text.length) {
    const open = text.indexOf('<!--', pos);
    if (open === -1) return -1;
    const nl = text.indexOf('\n', open + 4);
    const lineEnd = nl === -1 ? text.length : nl;
    const close = text.indexOf('-->', open + 4);
    if (close === -1 || close >= lineEnd) { pos = lineEnd + 1; continue; }
    if (PLAN_BACKEND_COMMENT_RE.test(text.slice(open + 4, close))) return open;
    pos = close + 3;
  }
  return -1;
}

export type PlanBackendResult =
  | { ok: true; backend: PlanBackend; explicit: boolean; line: number | null }
  | { ok: false; code: 'invalid_config'; detail: string; fix: string };

export type RepoPlanBackendResult =
  | { ok: true; backend: PlanBackend; explicit: boolean; line: number | null; path: string | null; blobId: string | null }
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
  localOnly?: string[];
  items: Record<string, IdMapItem>;
};

export type ReadIdMapResult =
  | { ok: true; exists: boolean; path: string; map: SyncIdMap; blobId: string | null; bytes: Buffer | null }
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
const DOCTYPE_CLOSE_RE = /\]\s*>/;
const BLANK_LIST_ITEM_PREFIX_RE = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]*\n(?:[ \t]*\n)*/;

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

type HtmlScanState = {
  openRawTextTag: string | null;
  openConstruct: 'comment' | 'cdata' | 'pi' | 'doctype' | null;
  doctypeQuote: '"' | "'" | null;
  doctypeInComment: boolean;
};

function scanDoctypeEnd(
  raw: string,
  start: number,
  state: HtmlScanState,
  startInSubset = false,
  dead?: Set<number>,
  cursor?: { nextCmt: number },
): { end: number; openSubset: boolean } {
  let j = startInSubset ? start : start + 9;
  const n = raw.length;
  let inSubset = startInSubset;
  let quote: '"' | "'" | null = startInSubset ? state.doctypeQuote : null;
  let inComment = startInSubset ? state.doctypeInComment : false;
  const visited: number[] = [];
  const flushDead = (): { end: number; openSubset: boolean } => {
    if (dead) { dead.add(start * 2); for (const v of visited) dead.add(v); }
    return { end: -1, openSubset: false };
  };
  if (inComment) {
    const cEnd = raw.indexOf('-->', j);
    if (cEnd === -1) return { end: -1, openSubset: true };
    j = cEnd + 3;
    inComment = false;
  }
  while (j < n) {
    if (quote !== null) {
      if (raw[j] === quote) quote = null;
      j += 1;
      continue;
    }
    if (inSubset && raw.startsWith('<!--', j)) {
      let cEnd: number;
      if (cursor) {
        if (cursor.nextCmt < j + 4) { const p = raw.indexOf('-->', j + 4); cursor.nextCmt = p === -1 ? n : p; }
        cEnd = cursor.nextCmt < n ? cursor.nextCmt : -1;
      } else {
        cEnd = raw.indexOf('-->', j + 4);
      }
      if (cEnd === -1) { state.doctypeQuote = null; state.doctypeInComment = true; return { end: -1, openSubset: true }; }
      const afterCmt = cEnd + 3;
      if (dead?.has(afterCmt * 2 + 1)) return flushDead();
      if (dead) visited.push(afterCmt * 2 + 1);
      j = afterCmt;
      continue;
    }
    const ch = raw[j]!;
    if (!inSubset && ch === '<') {
      if (dead?.has(j * 2)) return flushDead();
      if (dead) visited.push(j * 2);
    } else if (ch === '[') {
      if (dead?.has(j * 2 + 1)) return flushDead();
      if (dead) visited.push(j * 2 + 1);
      inSubset = true;
      j += 1;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === ']' && inSubset) inSubset = false;
    else if (ch === '>' && !inSubset) { state.doctypeQuote = null; state.doctypeInComment = false; return { end: j + 1, openSubset: false }; }
    j += 1;
  }
  if (inSubset) { state.doctypeQuote = quote; state.doctypeInComment = false; return { end: -1, openSubset: true }; }
  return flushDead();
}

function extractHtmlComments(
  raw: string,
  startLine: number,
  state: HtmlScanState,
  out: ActiveHtmlToken[],
  closerOnly = false,
): void {
  let i = 0;
  let line = startLine;
  const n = raw.length;
  let nextGt = -1;
  let nextNl = -1;
  let nextBr = -1;
  const dtCursor = { nextCmt: -1 };
  let doctypeDead: Set<number> | undefined;
  const step = (nextI: number): void => {
    line = advanceLine(line, raw.slice(i, nextI));
    i = nextI;
  };

  while (i < n) {
    if (state.openConstruct !== null) {
      if (state.openConstruct === 'doctype') {
        const d = scanDoctypeEnd(raw, i, state, true);
        if (d.end === -1) break;
        state.openConstruct = null;
        step(d.end);
        if (closerOnly) break;
        continue;
      }
      const term = state.openConstruct === 'comment' ? '-->' : state.openConstruct === 'cdata' ? ']]>' : '?>';
      const end = raw.indexOf(term, i);
      if (end === -1) break;
      state.openConstruct = null;
      step(end + term.length);
      if (closerOnly) break;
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
      if (closerOnly) break;
      continue;
    }
    if (closerOnly) break;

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
      if (raw[i + 1] === '!' && /[A-Za-z]/.test(raw[i + 2] ?? '')) {
        if (nextGt < i) { const p = raw.indexOf('>', i + 2); nextGt = p === -1 ? n : p; }
        if (raw.slice(i, i + 9).toLowerCase() === '<!doctype' && /[\s[>]/.test(raw[i + 9] ?? '')) {
          if (nextBr < i) { const p = raw.indexOf('[', i + 9); nextBr = p === -1 ? n : p; }
          if ((nextGt < n || nextBr < n) && !doctypeDead?.has(i * 2)) {
            const d = scanDoctypeEnd(raw, i, state, false, (doctypeDead ??= new Set()), dtCursor);
            if (d.end !== -1) { step(d.end); continue; }
            if (d.openSubset) { state.openConstruct = 'doctype'; break; }
          }
        }
        if (nextNl < i) { const p = raw.indexOf('\n', i + 2); nextNl = p === -1 ? n : p; }
        if (nextGt < n && nextGt < nextNl) { step(nextGt + 1); continue; }
        step(i + 1);
        continue;
      }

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
  const chunks: Array<{ line: number; raw: string; kind: 'html' | 'indentedCode' | 'text'; blockId: number }> = [];
  let nextBlockId = 0;

  const collect = (list: Token[], startLine: number, blockId: number): void => {
    let line = startLine;
    for (const token of list) {
      const bid = blockId === 0 ? ++nextBlockId : blockId;
      if (token.type === 'code') {
        if ((token as Tokens.Code).codeBlockStyle === 'indented') chunks.push({ line: line + 1, raw: token.raw, kind: 'indentedCode', blockId: bid });
      } else if (token.type === 'blockquote' || token.type === 'codespan' || token.type === 'space') {
        // Skip quoted examples and inline code spans.
      } else if (token.type === 'html') {
        chunks.push({ line: line + 1, raw: token.raw, kind: 'html', blockId: bid });
      } else if (token.type === 'list') {
        let itemLine = line;
        for (const item of (token as Tokens.List).items) {
          const blankLead = item.tokens[0]?.type !== 'space' ? BLANK_LIST_ITEM_PREFIX_RE.exec(item.raw) : null;
          collect(item.tokens, blankLead ? advanceLine(itemLine, blankLead[0]) : itemLine, 0);
          itemLine = advanceLine(itemLine, item.raw);
        }
      } else if (token.type === 'table') {
        const tableToken = token as Tokens.Table;
        for (const cell of tableToken.header) if (Array.isArray(cell.tokens)) collect(cell.tokens, line, ++nextBlockId);
        for (let rowIdx = 0; rowIdx < tableToken.rows.length; rowIdx++) {
          for (const cell of tableToken.rows[rowIdx]!) if (Array.isArray(cell.tokens)) collect(cell.tokens, line + 2 + rowIdx, ++nextBlockId);
        }
      } else if ('tokens' in token && Array.isArray((token as { tokens?: Token[] }).tokens)) {
        collect((token as { tokens: Token[] }).tokens, line, bid);
      } else if (token.type === 'text') {
        chunks.push({ line: line + 1, raw: token.raw, kind: 'text', blockId: bid });
      }
      line = advanceLine(line, token.raw);
    }
  };
  collect(tokens, 0, 0);

  const lastCloser: Record<string, number> = { comment: -1, cdata: -1, pi: -1, doctype: -1, script: -1, style: -1, textarea: -1 };
  const lastBlockCloser = new Map<string, number>();
  const openedInBlock = new Set<string>();
  const rawTags = ['script', 'style', 'textarea', 'pre'].map((t) => ({
    tag: t, openRe: new RegExp(`<${t}(?=[\\s/>])`, 'i'), closeRe: new RegExp(`</${t}(?=[\\s/>])`, 'i'),
  }));
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    if (chunk.kind === 'indentedCode') continue;
    const raw = chunk.raw;
    if (raw.includes('-->')) lastCloser.comment = i;
    if (raw.includes(']]>')) lastCloser.cdata = i;
    if (raw.includes('?>')) lastCloser.pi = i;
    if (DOCTYPE_CLOSE_RE.test(raw)) lastCloser.doctype = i;
    const noCmt = chunk.kind === 'html' && raw.includes('<!--') ? raw.replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length)) : raw;
    for (const { tag, openRe, closeRe } of rawTags) {
      const cm = closeRe.exec(raw);
      const hasClose = cm !== null && raw.indexOf('>', cm.index + cm[0].length) !== -1;
      const om = chunk.kind === 'html' ? openRe.exec(noCmt) : null;
      const key = `${tag}:${chunk.blockId}`;
      if (hasClose) {
        lastBlockCloser.set(key, i);
        if (tag !== 'pre' && !openedInBlock.has(key) && (om === null || cm.index < om.index)) lastCloser[tag] = i;
      }
      if (om !== null) openedInBlock.add(key);
    }
  }

  const results: ActiveHtmlToken[] = [];
  const htmlState: HtmlScanState = { openRawTextTag: null, openConstruct: null, doctypeQuote: null, doctypeInComment: false };
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    if (chunk.kind === 'indentedCode') {
      if (htmlState.openConstruct === null && htmlState.openRawTextTag === null) results.push({ line: chunk.line, text: chunk.raw, indentedCode: true });
      continue;
    }
    if (chunk.kind !== 'text' || htmlState.openConstruct !== null || htmlState.openRawTextTag !== null) {
      extractHtmlComments(chunk.raw, chunk.line, htmlState, results, chunk.kind === 'text');
    }
    if (htmlState.openConstruct !== null && lastCloser[htmlState.openConstruct]! <= i) {
      htmlState.openConstruct = null;
      htmlState.doctypeQuote = null;
      htmlState.doctypeInComment = false;
    }
    if (htmlState.openRawTextTag !== null) {
      const sameBlock = lastBlockCloser.get(`${htmlState.openRawTextTag}:${chunk.blockId}`) ?? -1;
      const crossBlock = htmlState.openRawTextTag === 'pre' ? -1 : lastCloser[htmlState.openRawTextTag]!;
      if (Math.max(sameBlock, crossBlock) <= i) htmlState.openRawTextTag = null;
    }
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

  const failIndented = (lineNo: number): PlanBackendResult => ({
    ok: false,
    code: 'invalid_config',
    detail: `CLAUDE.md:${lineNo}: ambiguous indented roadmap:plan_backend marker`,
    fix: 'Place active <!-- roadmap:plan_backend=files|mirror|github --> markers at the top level (at most 3 leading spaces), or put examples inside fenced code blocks.',
  });

  for (const tok of htmlTokens) {
    if (tok.indentedCode) {
      const idx = findIndentedPlanBackend(tok.text);
      if (idx !== -1) return failIndented(advanceLine(tok.line, tok.text.slice(0, idx)));
      continue;
    }

    const match = PLAN_BACKEND_COMMENT_RE.exec(tok.text);
    if (!match) continue;

    const lineNo = tok.line;
    if (/^( {4}|\t)/.test(rawLines[lineNo - 1] ?? '')) return failIndented(lineNo);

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
    return { ok: true, backend: DEFAULT_PLAN_BACKEND, explicit: false, line: null, path: null, blobId: null };
  }

  try {
    const bytes = readFileSync(docPath);
    const result = readPlanBackend(bytes.toString('utf8'));
    return result.ok
      ? { ...result, path: docPath, blobId: computeGitBlobId(bytes) }
      : { ...result, path: docPath };
  } catch (error) {
    return {
      ok: false, code: 'invalid_config', path: docPath,
      detail: `Failed to read ${docPath}: ${errMsg(error)}`,
      fix: 'Ensure CLAUDE.md is a readable UTF-8 text file.',
    };
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function isValidRepoSlug(value: string): boolean {
  if (!REPO_SLUG_RE.test(value)) return false;
  const [owner, name] = value.split('/');
  return owner !== '.' && owner !== '..' && name !== '.' && name !== '..';
}
export function isValidGitHubLogin(value: string): boolean { return GITHUB_LOGIN_RE.test(value); }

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
  const failMap = (detail: string, fix: string, path = resolvedPath): ReadIdMapResult => ({
    ok: false, code: 'invalid_map', path, detail, fix,
  });

  const FIX_READ = 'Verify file permissions or pass a readable JSON file with --map <path>.';
  let lstat: ReturnType<typeof lstatSync>;
  try {
    lstat = lstatSync(resolvedPath);
  } catch (error) {
    const errCode = (error as NodeJS.ErrnoException | null)?.code;
    if (errCode === 'ENOENT' && !isExplicit) {
      return { ok: true, exists: false, path: resolvedPath, map: { schema: ID_MAP_SCHEMA, items: {} }, blobId: null, bytes: null };
    } else if (errCode === 'ENOENT') {
      return failMap(`Explicit ID map path "${resolvedPath}" does not exist.`, `Pass an existing JSON file with --map <path>, or omit --map to use the default ${DEFAULT_ID_MAP_REL}.`);
    } else {
      return failMap(`Unable to stat ID map at ${resolvedPath}: ${errMsg(error)}`, FIX_READ);
    }
  }

  if (!isExplicit) {
    // Refuse symlinks (including dangling symlinks) or files resolving outside the repository for repo-discovered default ID maps.
    if (lstat.isSymbolicLink() || !lstat.isFile()) {
      return failMap(`Refusing non-regular or symlinked ID map at ${resolvedPath}.`, `Replace ${DEFAULT_ID_MAP_REL} with a regular file inside the repository, or pass an explicit --map <path>.`);
    }
    try {
      const realMapPath = realpathSync(resolvedPath);
      if (!isInsideOrEqual(realMapPath, canonicalizePath(repoRoot))) {
        return failMap(`Refusing ID map ${resolvedPath} because it resolves outside the repository (${realMapPath}).`, `Keep ${DEFAULT_ID_MAP_REL} inside the repository without symlinks, or pass an explicit --map <path>.`);
      }
    } catch (error) {
      return failMap(`Unable to resolve ID map at ${resolvedPath}: ${errMsg(error)}`, FIX_READ);
    }
  }

  let bytes: Buffer;
  try { bytes = readFileSync(resolvedPath); } catch (error) {
    return failMap(`Unable to read ID map at ${resolvedPath}: ${errMsg(error)}`, FIX_READ);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    return failMap(`Malformed JSON in ${resolvedPath}: ${errMsg(error)}`, `Fix JSON syntax in ${resolvedPath} so it matches schema "${ID_MAP_SCHEMA}".`);
  }

  const fail = (detail: string): ReadIdMapResult =>
    failMap(`${resolvedPath}: ${detail}`, `Ensure ${resolvedPath} conforms to schema "${ID_MAP_SCHEMA}" (see docs/plan-backends.md).`);
  const isPosInt32 = (v: unknown): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_GRAPHQL_INT32;

  if (!isPlainObject(parsed)) return fail('root value must be a JSON object');
  if (parsed.schema !== ID_MAP_SCHEMA) return fail(`expected schema "${ID_MAP_SCHEMA}", got ${JSON.stringify(parsed.schema)}`);

  const map: SyncIdMap = { schema: ID_MAP_SCHEMA, items: {} };

  if (parsed.repo !== undefined) {
    if (typeof parsed.repo !== 'string' || !isValidRepoSlug(parsed.repo)) {
      return fail(`invalid repo "${String(parsed.repo)}" (expected owner/repo)`);
    }
    map.repo = parsed.repo;
  }

  if (parsed.projectNumber !== undefined) {
    if (!isPosInt32(parsed.projectNumber)) {
      return fail(`projectNumber must be a positive 32-bit integer, got ${JSON.stringify(parsed.projectNumber)}`);
    }
    map.projectNumber = parsed.projectNumber;
  }

  if (parsed.trustedLogins !== undefined) {
    if (!Array.isArray(parsed.trustedLogins)) return fail('trustedLogins must be an array of GitHub login strings');
    const logins: string[] = [];
    for (const entry of parsed.trustedLogins) {
      if (typeof entry !== 'string' || !isValidGitHubLogin(entry)) {
        return fail(`invalid trustedLogins entry ${JSON.stringify(entry)} (expected non-empty ASCII GitHub login without @)`);
      }
      logins.push(entry);
    }
    map.trustedLogins = logins;
  }

  if (parsed.localOnly !== undefined) {
    if (!Array.isArray(parsed.localOnly)) return fail('localOnly must be an array of wi-<hex> work-item IDs');
    const localOnlySet = new Set<string>();
    for (const entry of parsed.localOnly) {
      if (typeof entry !== 'string' || !isValidWorkItemId(entry)) {
        return fail(`invalid localOnly work-item ID ${JSON.stringify(entry)} (expected wi-<4..8 lowercase hex>)`);
      }
      localOnlySet.add(entry);
    }
    map.localOnly = [...localOnlySet];
  }

  if (!isPlainObject(parsed.items)) return fail('items must be an object keyed by wi-<hex> work-item IDs');

  const seenIssueNumbers = new Map<number, string>();
  for (const [workItemId, rawEntry] of Object.entries(parsed.items)) {
    if (!isValidWorkItemId(workItemId)) return fail(`invalid work-item ID key "${workItemId}"`);
    if (!isPlainObject(rawEntry)) return fail(`items["${workItemId}"] must be an object`);

    const issueNumber = rawEntry.issueNumber;
    if (!isPosInt32(issueNumber)) return fail(`items["${workItemId}"].issueNumber must be a positive 32-bit integer`);

    const existingOwner = seenIssueNumbers.get(issueNumber);
    if (existingOwner !== undefined) {
      return fail(`duplicate issueNumber ${issueNumber} mapped to both "${existingOwner}" and "${workItemId}"`);
    }
    seenIssueNumbers.set(issueNumber, workItemId);

    const item: IdMapItem = { issueNumber };
    for (const key of ['issueNodeId', 'projectItemId'] as const) {
      if (rawEntry[key] !== undefined) {
        if (typeof rawEntry[key] !== 'string' || rawEntry[key].trim() === '') {
          return fail(`items["${workItemId}"].${key} must be a non-empty string`);
        }
        item[key] = rawEntry[key];
      }
    }
    if (rawEntry.kind !== undefined) {
      if (rawEntry.kind !== 'track' && rawEntry.kind !== 'future') return fail(`items["${workItemId}"].kind must be "track" or "future"`);
      item.kind = rawEntry.kind;
    }
    map.items[workItemId] = item;
  }

  return { ok: true, exists: true, path: resolvedPath, map, blobId: computeGitBlobId(bytes), bytes };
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
      cur = realpathSync(next);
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

function isUntrustedMode(
  st: ReturnType<typeof lstatSync>,
  currentUid: number | null,
  currentGid: number | null,
): boolean {
  // Always reject world-writable entries (no sticky exemption for repository roots or .git).
  if ((st.mode & 0o002) !== 0) return true;
  // On Linux, allow group-writable (0o020) only when owned by the current user and matching
  // their primary group (umask 0002 User Private Group). Never exempt shared groups on macOS/BSD.
  if ((st.mode & 0o020) !== 0) {
    if (
      process.platform !== 'linux' ||
      currentUid === null ||
      currentGid === null ||
      st.uid !== currentUid ||
      st.gid !== currentGid
    ) {
      return true;
    }
  }
  return false;
}

function isTrustedGitWorktreeRoot(
  dir: string,
  currentUid: number | null,
  currentGid: number | null,
): boolean {
  try {
    const dirStat = lstatSync(dir);
    if (!dirStat.isDirectory() || dirStat.isSymbolicLink()) return false;
    if (currentUid !== null && dirStat.uid !== currentUid && dirStat.uid !== 0) return false;
    if (isUntrustedMode(dirStat, currentUid, currentGid)) return false;

    const gitStat = lstatSync(join(dir, '.git'));
    if (gitStat.isSymbolicLink() || (!gitStat.isDirectory() && !gitStat.isFile())) return false;
    if (gitStat.isFile() && gitStat.nlink > 1) return false;
    if (currentUid !== null && gitStat.uid !== currentUid && gitStat.uid !== 0) return false;
    if (isUntrustedMode(gitStat, currentUid, currentGid)) return false;
    return true;
  } catch {
    return false;
  }
}

function hasGitEntry(dir: string): boolean {
  try {
    lstatSync(join(dir, '.git'));
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return false;
    }
    return true;
  }
}

function findTrustedGitWorktreeRoot(startDir: string): string | null {
  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  const currentGid = typeof process.getgid === 'function' ? process.getgid() : null;
  let cursor = startDir;
  while (true) {
    if (cursor !== startDir) {
      try {
        const st = lstatSync(cursor);
        if (currentUid !== null && st.uid !== currentUid && st.uid !== 0) return null;
        if (isUntrustedMode(st, currentUid, currentGid)) return null;
      } catch {
        return null;
      }
    }
    if (hasGitEntry(cursor)) {
      return cursor === startDir || isTrustedGitWorktreeRoot(cursor, currentUid, currentGid) ? cursor : null;
    }
    const parent = dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
}

/**
 * Conservative enclosing worktree root for staging write-containment: recognizes any `.git`
 * entry (including symlinks and shared-group `.git` directories) inside a non-world-writable
 * directory, while ignoring `.git` planted in world-writable shared directories like `/tmp`.
 */
function findContainmentGitWorktreeRoot(startDir: string): string | null {
  let cursor = startDir;
  while (true) {
    let foundGit = false;
    try {
      lstatSync(join(cursor, '.git'));
      foundGit = true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (
        code !== 'ENOENT' &&
        code !== 'ENOTDIR' &&
        code !== 'EACCES' &&
        code !== 'EPERM' &&
        code !== 'ENAMETOOLONG'
      ) {
        return null;
      }
    }
    if (foundGit) {
      try {
        const dirStat = lstatSync(cursor);
        const nonWorldWritable = process.platform === 'win32' || (dirStat.mode & 0o002) === 0;
        if (dirStat.isDirectory() && !dirStat.isSymbolicLink() && nonWorldWritable) {
          return cursor;
        }
      } catch (error) {
        const code = (error as NodeJS.ErrnoException | null)?.code;
        if (code !== 'ENOENT' && code !== 'ENOTDIR' && code !== 'EACCES' && code !== 'EPERM') {
          return null;
        }
      }
    }
    const parent = dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
}

/**
 * Resolve the enclosing Git worktree root for `start` once.
 * Returns the worktree root only when `start` is an existing directory that lies below a
 * trusted Git worktree root; otherwise returns `start` unchanged.
 */
export function resolveRepoRoot(start: string): string {
  let canonicalStart: string;
  try {
    if (!statSync(start).isDirectory()) {
      return start;
    }
    canonicalStart = realpathSync(start);
  } catch {
    return start;
  }
  const gitRoot = findTrustedGitWorktreeRoot(canonicalStart);
  if (gitRoot !== null && gitRoot !== canonicalStart) {
    return gitRoot;
  }
  return start;
}

function computeDefaultStagingRawPath(
  containmentRoot: string,
  opts: Omit<ResolveStagingDirOptions, 'stagingDir'>,
): { ok: true; rawPath: string } | { ok: false; detail: string; fix: string } {
  const env = opts.env ?? process.env;
  const rawHome = env['HOME'] ?? '';
  let home = rawHome.trim() !== '' && isAbsolute(rawHome) ? rawHome : '';
  if (home === '') {
    for (const get of [homedir, () => userInfo().homedir]) {
      try { const c = get(); if (c && isAbsolute(c)) { home = c; break; } } catch { /* try next */ }
    }
  }
  if (home === '') return { ok: false, detail: 'Unable to determine an absolute HOME directory.', fix: 'Set an absolute HOME or pass --staging-dir <path>.' };
  const slug = (opts.slug?.trim() || basename(containmentRoot)).replace(/[^A-Za-z0-9._-]+/g, '-');
  if (slug === '' || slug === '.' || slug === '..') {
    return { ok: false, detail: `Invalid staging slug "${slug}"`, fix: 'Pass a non-empty slug that is not "." or "..", or pass an explicit --staging-dir outside the repository.' };
  }

  const rawStateRoot = env.GSTACK_STATE_ROOT?.trim() || env.GSTACK_HOME?.trim() || join(home, '.gstack');
  let defaultPath = join(home, 'scratch', 'gstack-roadmap-gh', slug, 'staging');
  if (isAbsolute(rawStateRoot)) {
    const projectDir = join(rawStateRoot, 'projects', slug);
    try { if (existsSync(projectDir) && statSync(projectDir).isDirectory()) defaultPath = join(projectDir, 'roadmap-gh', 'staging'); } catch { /* fallback */ }
  }
  return { ok: true, rawPath: defaultPath };
}

/**
 * Compute the uncanonicalized default staging path so callers can inspect logical
 * ancestors and leaf symlinks before `resolveStagingDir` dereferences them.
 */
export function resolveDefaultStagingRawPath(
  repoRoot: string,
  opts: Omit<ResolveStagingDirOptions, 'stagingDir'> = {},
): string | null {
  let canonicalRepo: string;
  try {
    canonicalRepo = canonicalizePath(repoRoot);
  } catch {
    return null;
  }
  const gitRoot = findContainmentGitWorktreeRoot(canonicalRepo);
  const containmentRoot = gitRoot !== null && isInsideOrEqual(canonicalRepo, gitRoot) ? gitRoot : canonicalRepo;
  const res = computeDefaultStagingRawPath(containmentRoot, opts);
  return res.ok ? res.rawPath : null;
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

  let canonicalRepo: string;
  try {
    canonicalRepo = canonicalizePath(repoRoot);
  } catch (error) {
    return failStaging(`Unable to resolve repository path "${repoRoot}": ${errMsg(error)}`, 'Verify repository path symlinks and permissions.');
  }
  const gitRoot = findContainmentGitWorktreeRoot(canonicalRepo);
  const containmentRoot = gitRoot !== null && isInsideOrEqual(canonicalRepo, gitRoot) ? gitRoot : canonicalRepo;

  if (opts.stagingDir !== undefined) {
    if (opts.stagingDir.trim() === '') return failStaging('--staging-dir cannot be empty', 'Pass a directory path outside the repository work tree.');
    let candidate: string;
    try { candidate = canonicalizePath(opts.stagingDir); } catch (error) {
      return failStaging(`Unable to resolve --staging-dir "${opts.stagingDir}": ${errMsg(error)}`, 'Pass a valid directory path outside the repository work tree without symlink loops.');
    }
    if (isInsideOrEqual(candidate, canonicalRepo) || isInsideOrEqual(candidate, containmentRoot)) {
      return failStaging(`Refusing --staging-dir "${candidate}" because it lies inside the repository work tree "${containmentRoot}"`, 'Choose a staging directory outside the repository work tree (or omit --staging-dir to use the default external staging directory).');
    }
    return { ok: true, path: candidate, explicit: true };
  }

  const rawDefault = computeDefaultStagingRawPath(containmentRoot, opts);
  if (!rawDefault.ok) return failStaging(rawDefault.detail, rawDefault.fix);
  const defaultPath = rawDefault.rawPath;

  let canonicalDefault: string;
  try { canonicalDefault = canonicalizePath(defaultPath); } catch (error) {
    return failStaging(`Unable to resolve default staging directory "${defaultPath}": ${errMsg(error)}`, 'Pass --staging-dir <path> pointing to a directory outside the repository work tree.');
  }
  if (isInsideOrEqual(canonicalDefault, canonicalRepo) || isInsideOrEqual(canonicalDefault, containmentRoot)) {
    return failStaging(`Default staging directory "${canonicalDefault}" resolves inside the repository work tree "${containmentRoot}"`, 'Pass --staging-dir <path> pointing to a directory outside the repository work tree.');
  }
  return { ok: true, path: canonicalDefault, explicit: false };
}
