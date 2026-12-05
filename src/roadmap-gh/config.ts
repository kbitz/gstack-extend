/**
 * config.ts — per-project plan-backend setting, sync ID map validation and
 * atomic writer, external staging directory resolution, and apply lock-path
 * resolution for `bin/roadmap-gh`.
 *
 * Configuration, path, and map-write mechanics helpers; never reads credential
 * or token files. The map writer is a mechanics helper with no CLI caller yet.
 */

import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync,
  constants,
  existsSync,
  fsyncSync,
  fstatSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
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

export type IdMapWriteSession = {
  repoRoot: string;
  path: string;
  explicit: boolean;
  parentRealPath: string;
  exists: boolean;
  bytes: Buffer | null;
  map: SyncIdMap;
};

export type PrepareIdMapWriteResult =
  | { ok: true; session: IdMapWriteSession }
  | { ok: false; code: 'invalid_map'; path: string; detail: string; fix: string };

export type IdMapWriteUpdate = {
  items: Readonly<Record<string, IdMapItem>>;
  trustedLogins: readonly string[];
  repo: string;
  projectNumber: number;
};

export type WriteIdMapOptions = {
  beforeCommit?: () => void;
};

export type WriteIdMapResult =
  | {
      ok: true;
      session: IdMapWriteSession;
      changed: boolean;
      created: boolean;
      pinnedTrustedLogins: string[] | null;
    }
  | {
      ok: false;
      code: 'map_changed' | 'invalid_update';
      path: string;
      detail: string;
      fix: string;
    };

export type ApplyStateRootSource = 'GSTACK_STATE_ROOT' | 'GSTACK_HOME' | 'HOME';

export type ResolveApplyStateRootResult =
  | {
      ok: true;
      root: string;
      source: ApplyStateRootSource;
      skippedRelative: ApplyStateRootSource[];
    }
  | {
      ok: false;
      code: 'invalid_lock_path';
      path: null;
      source: null;
      skippedRelative: ApplyStateRootSource[];
      detail: string;
      fix: string;
    };

export type ResolveApplyLockPathsResult =
  | {
      ok: true;
      stateRoot: string;
      source: ApplyStateRootSource;
      skippedRelative: ApplyStateRootSource[];
      key: string;
      dir: string;
      lock: string;
      pacing: string;
      creates: string;
    }
  | {
      ok: false;
      code: 'invalid_lock_path';
      path: string | null;
      source: ApplyStateRootSource | null;
      skippedRelative: ApplyStateRootSource[];
      detail: string;
      fix: string;
    };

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

type ParseIdMapValueResult =
  | { ok: true; map: SyncIdMap; ignoredKeys: string[] }
  | { ok: false; code: 'invalid_map'; path: string; detail: string; fix: string };

const ALLOWED_ID_MAP_TOP_KEYS = new Set([
  'schema',
  'repo',
  'projectNumber',
  'trustedLogins',
  'localOnly',
  'items',
]);

const ALLOWED_ID_MAP_ITEM_KEYS = new Set([
  'issueNumber',
  'issueNodeId',
  'projectItemId',
  'kind',
]);

function parseIdMapValue(parsed: unknown, resolvedPath: string): ParseIdMapValueResult {
  const fail = (detail: string): ParseIdMapValueResult => ({
    ok: false,
    code: 'invalid_map',
    path: resolvedPath,
    detail: `${resolvedPath}: ${detail}`,
    fix: `Ensure ${resolvedPath} conforms to schema "${ID_MAP_SCHEMA}" (see docs/plan-backends.md).`,
  });
  const isPosInt32 = (v: unknown): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_GRAPHQL_INT32;

  if (!isPlainObject(parsed)) return fail('root value must be a JSON object');
  if (parsed.schema !== ID_MAP_SCHEMA) return fail(`expected schema "${ID_MAP_SCHEMA}", got ${JSON.stringify(parsed.schema)}`);

  const ignoredKeys: string[] = [];
  for (const key of Object.keys(parsed)) {
    if (!ALLOWED_ID_MAP_TOP_KEYS.has(key)) ignoredKeys.push(key);
  }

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

    for (const key of Object.keys(rawEntry)) {
      if (!ALLOWED_ID_MAP_ITEM_KEYS.has(key)) ignoredKeys.push(`items["${workItemId}"].${key}`);
    }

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

  return { ok: true, map, ignoredKeys };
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
  const res = readIdMapForUse(repoRoot, mapPath, options);
  if (!res.ok) return res;
  const { ignoredKeys: _ignoredKeys, ...publicRes } = res;
  return publicRes;
}

type ReadIdMapForUseResult =
  | (Extract<ReadIdMapResult, { ok: true }> & { ignoredKeys: string[] })
  | Extract<ReadIdMapResult, { ok: false }>;

function readMapFileForWrite(path: string): { bytes: Buffer; mode: number } | null {
  // Check the opened file too, since the path can change after lstat.
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = fstatSync(fd);
    return st.isFile() ? { bytes: readFileSync(fd), mode: st.mode & 0o777 } : null;
  } finally {
    closeSync(fd);
  }
}

function readIdMapForUse(
  repoRoot: string,
  mapPath?: string,
  options?: { cwd?: string },
  usage: 'read' | 'write' = 'read',
): ReadIdMapForUseResult {
  const isExplicit = mapPath !== undefined;
  const resolvedPath = isExplicit
    ? resolve(options?.cwd ?? repoRoot, mapPath)
    : join(repoRoot, DEFAULT_ID_MAP_REL);
  const failMap = (detail: string, fix: string, path = resolvedPath): ReadIdMapForUseResult => ({
    ok: false, code: 'invalid_map', path, detail, fix,
  });

  const FIX_READ = 'Verify file permissions or pass a readable JSON file with --map <path>.';
  let lstat: ReturnType<typeof lstatSync>;
  try {
    lstat = lstatSync(resolvedPath);
  } catch (error) {
    const errCode = (error as NodeJS.ErrnoException | null)?.code;
    if (errCode === 'ENOENT' && !isExplicit) {
      return { ok: true, exists: false, path: resolvedPath, map: { schema: ID_MAP_SCHEMA, items: {} }, blobId: null, bytes: null, ignoredKeys: [] };
    } else if (errCode === 'ENOENT') {
      return failMap(`Explicit ID map path "${resolvedPath}" does not exist.`, `Pass an existing JSON file with --map <path>, or omit --map to use the default ${DEFAULT_ID_MAP_REL}.`);
    } else {
      return failMap(`Unable to stat ID map at ${resolvedPath}: ${errMsg(error)}`, FIX_READ);
    }
  }

  const refuseExplicitFile = () => failMap(
    `Refusing symlinked or non-regular explicit ID map at "${resolvedPath}".`,
    'Pass a regular file path to --map <path>.',
  );
  if (usage === 'write' && isExplicit && !lstat.isFile()) return refuseExplicitFile();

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

  let bytes: Buffer | null;
  try { bytes = usage === 'write' ? (readMapFileForWrite(resolvedPath)?.bytes ?? null) : readFileSync(resolvedPath); } catch (error) {
    return failMap(`Unable to read ID map at ${resolvedPath}: ${errMsg(error)}`, FIX_READ);
  }
  if (bytes === null) {
    if (isExplicit) return refuseExplicitFile();
    return failMap(`Refusing non-regular ID map at ${resolvedPath}.`, FIX_READ);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    return failMap(`Malformed JSON in ${resolvedPath}: ${errMsg(error)}`, `Fix JSON syntax in ${resolvedPath} so it matches schema "${ID_MAP_SCHEMA}".`);
  }

  const validated = parseIdMapValue(parsed, resolvedPath);
  if (!validated.ok) return validated;

  return { ok: true, exists: true, path: resolvedPath, map: validated.map, blobId: computeGitBlobId(bytes), bytes, ignoredKeys: validated.ignoredKeys };
}

function copyIdMapItem(entry: IdMapItem): IdMapItem {
  const item: IdMapItem = { issueNumber: entry.issueNumber };
  if (entry.issueNodeId !== undefined) item.issueNodeId = entry.issueNodeId;
  if (entry.projectItemId !== undefined) item.projectItemId = entry.projectItemId;
  if (entry.kind !== undefined) item.kind = entry.kind;
  return item;
}

/**
 * Serialize a sync ID map to canonical JSON bytes:
 * - Top-level keys in `SyncIdMap` declaration order (absent fields omitted)
 * - `localOnly` deduplicated and sorted in code-unit order
 * - `trustedLogins` preserved as given
 * - `items` keys sorted in code-unit order, each entry's keys in `IdMapItem` declaration order
 * - 2-space indentation with a trailing newline.
 */
export function serializeIdMap(map: SyncIdMap): string {
  const sortedItems = Object.fromEntries(Object.keys(map.items).sort().map(
    (workItemId) => [workItemId, copyIdMapItem(map.items[workItemId]!)],
  ));
  const canonical: Record<string, unknown> = { schema: map.schema };
  if (map.repo !== undefined) canonical.repo = map.repo;
  if (map.projectNumber !== undefined) canonical.projectNumber = map.projectNumber;
  if (map.trustedLogins !== undefined) canonical.trustedLogins = [...map.trustedLogins];
  if (map.localOnly !== undefined) canonical.localOnly = [...new Set(map.localOnly)].sort();
  canonical.items = sortedItems;
  return `${JSON.stringify(canonical, null, 2)}\n`;
}

/**
 * Validate an existing or absent sync ID map and its parent chain before any
 * GitHub mutation. Writes nothing to disk.
 */
export function prepareIdMapWrite(
  repoRoot: string,
  mapPath?: string,
  options?: { cwd?: string },
): PrepareIdMapWriteResult {
  const explicit = mapPath !== undefined;
  let readRoot = repoRoot;
  if (!explicit) {
    try {
      // The public reader keeps its legacy resolution, so require an unambiguous root.
      readRoot = canonicalizePath(repoRoot, 'existing');
      if (readRoot !== realpathSync(resolve(repoRoot))) {
        throw new Error(`Path resolves differently when symlink and parent segments are followed: "${readRoot}".`);
      }
    } catch (error) {
      return {
        ok: false,
        code: 'invalid_map',
        path: join(repoRoot, DEFAULT_ID_MAP_REL),
        detail: `Unable to resolve repository root "${repoRoot}": ${errMsg(error)}`,
        fix: 'Verify repository path symlinks and permissions.',
      };
    }
  }
  const read = readIdMapForUse(readRoot, mapPath, options, 'write');
  if (!read.ok) return read;

  const failMap = (detail: string, fix: string): PrepareIdMapWriteResult => ({
    ok: false,
    code: 'invalid_map',
    path: read.path,
    detail,
    fix,
  });

  if (read.exists && read.ignoredKeys.length > 0) {
    return failMap(
      `${read.path}: unknown key(s) that the writer would drop: ${read.ignoredKeys.join(', ')}`,
      `Remove the keys the writer would drop (${read.ignoredKeys.join(', ')}) from ${read.path}.`,
    );
  }

  let canonicalRepoRoot: string;
  if (!explicit) {
    canonicalRepoRoot = readRoot;
  } else {
    try {
      canonicalRepoRoot = canonicalizePath(repoRoot, 'existing');
    } catch (error) {
      return failMap(
        `Unable to resolve repository root "${repoRoot}": ${errMsg(error)}`,
        'Verify repository path symlinks and permissions.',
      );
    }
  }

  let parentRealPath: string;
  if (!explicit) {
    const expectedParent = join(canonicalRepoRoot, '.gstack');
    try {
      const st = lstatSync(expectedParent);
      if (st.isSymbolicLink() || !st.isDirectory()) {
        return failMap(
          `Refusing non-directory or symlinked ID map parent "${expectedParent}".`,
          `Replace .gstack with a real directory inside the repository, or pass an explicit --map <path>.`,
        );
      }
      const realParent = realpathSync(expectedParent);
      if (realParent !== expectedParent) {
        return failMap(
          `Refusing ID map parent "${expectedParent}" because it resolves to "${realParent}".`,
          `Keep .gstack as a real directory directly under the repository root without symlinks.`,
        );
      }
      parentRealPath = expectedParent;
    } catch (error) {
      const errCode = (error as NodeJS.ErrnoException | null)?.code;
      if (errCode === 'ENOENT' && !read.exists) {
        parentRealPath = expectedParent;
      } else {
        return failMap(
          `Unable to inspect ID map parent "${expectedParent}": ${errMsg(error)}`,
          `Ensure .gstack is a real directory inside the repository (or absent before first write).`,
        );
      }
    }
  } else {
    try {
      parentRealPath = realpathSync(dirname(read.path));
    } catch (error) {
      return failMap(
        `Unable to inspect explicit ID map at "${read.path}": ${errMsg(error)}`,
        'Verify file permissions or pass a regular JSON file with --map <path>.',
      );
    }
  }

  return {
    ok: true,
    session: {
      repoRoot: canonicalRepoRoot,
      path: read.path,
      explicit,
      parentRealPath,
      exists: read.exists,
      bytes: read.bytes,
      map: read.map,
    },
  };
}

function isRealMapDirectory(path: string): boolean {
  return lstatSync(path).isDirectory() && realpathSync(path) === path;
}

function verifyParentForWrite(session: IdMapWriteSession, beforeDefaultMkdir = false): boolean {
  try {
    if (!session.explicit) {
      return isRealMapDirectory(beforeDefaultMkdir ? session.repoRoot : session.parentRealPath);
    }
    return isRealMapDirectory(session.parentRealPath)
      && realpathSync(dirname(session.path)) === session.parentRealPath;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP') return false;
    throw error;
  }
}

function removeMapTempFile(path: string): void {
  try {
    unlinkSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') throw error;
  }
}

/**
 * Atomically write updates to the sync ID map with compare-before-rename,
 * exclusive first create (`linkSync` + `unlinkSync`), and trust pinning.
 *
 * Refusals return `{ ok: false, code: 'map_changed' | 'invalid_update', path, detail, fix }`.
 * When `session.exists` is true, mismatched `update.repo` (case-insensitive) or
 * `update.projectNumber` (exact numeric) against a recorded field returns `invalid_update`
 * without touching disk.
 * Unexpected filesystem errors throw. Failed writes attempt cleanup in the
 * verified parent directory. Moving that directory during a write can leave
 * its temporary file at the new location.
 * Callers (Track 118A-1b) map thrown errors and `invalid_update` to `internal_error`,
 * and `map_changed` to `STATUS: partial`.
 */
export function writeIdMap(
  session: IdMapWriteSession,
  update: IdMapWriteUpdate,
  options?: WriteIdMapOptions,
): WriteIdMapResult {
  const failUpdate = (detail: string, fix: string): WriteIdMapResult => ({
    ok: false,
    code: 'invalid_update',
    path: session.path,
    detail,
    fix,
  });
  const failChanged = (detail: string): WriteIdMapResult => ({
    ok: false,
    code: 'map_changed',
    path: session.path,
    detail,
    fix: `Re-read ${session.path} and retry the operation after reconciling concurrent changes.`,
  });

  // 1. Verify recorded repo/projectNumber and build the next map from a copy of session.map.
  if (session.exists) {
    if (
      session.map.repo !== undefined &&
      session.map.repo.toLowerCase() !== update.repo.toLowerCase()
    ) {
      return failUpdate(
        `Update repo "${update.repo}" conflicts with recorded ID map repo "${session.map.repo}" in ${session.path}.`,
        'Use the recorded repository or pass a repo-specific --map <path>.',
      );
    }
    if (
      session.map.projectNumber !== undefined &&
      session.map.projectNumber !== update.projectNumber
    ) {
      return failUpdate(
        `Update projectNumber ${update.projectNumber} conflicts with recorded ID map projectNumber ${session.map.projectNumber} in ${session.path}.`,
        'Use the recorded project number or pass a repo-specific --map <path>.',
      );
    }
  }

  const nextMap: SyncIdMap = {
    schema: ID_MAP_SCHEMA,
    items: { ...session.map.items, ...update.items },
  };
  if (!session.exists) {
    nextMap.repo = update.repo;
    nextMap.projectNumber = update.projectNumber;
  } else {
    if (session.map.repo !== undefined) nextMap.repo = session.map.repo;
    if (session.map.projectNumber !== undefined) nextMap.projectNumber = session.map.projectNumber;
  }

  let pinnedTrustedLogins: string[] | null = null;
  if (session.map.trustedLogins === undefined) {
    const normalized = [...new Set(update.trustedLogins.map((l) => l.trim().toLowerCase()).filter(Boolean))].sort();
    if (normalized.length === 0) {
      return failUpdate(
        'Cannot pin an empty trustedLogins list.',
        'Provide at least one valid GitHub login in trustedLogins.',
      );
    }
    nextMap.trustedLogins = normalized;
    pinnedTrustedLogins = normalized;
  } else {
    nextMap.trustedLogins = [...session.map.trustedLogins];
  }

  if (session.map.localOnly !== undefined) {
    nextMap.localOnly = [...session.map.localOnly];
  }

  // 2. Serialize and round-trip validate before touching the filesystem.
  const nextText = serializeIdMap(nextMap);
  const nextBytes = Buffer.from(nextText, 'utf8');
  const validated = parseIdMapValue(JSON.parse(nextText), session.path);
  if (!validated.ok) return failUpdate(validated.detail, validated.fix);

  // 3. Create the default parent directory if needed, then verify the parent chain before writing temp.
  if (!session.explicit && !session.exists) {
    if (!verifyParentForWrite(session, true)) {
      return failChanged(`Repository root "${session.repoRoot}" changed before creating the ID map parent.`);
    }
    try {
      mkdirSync(session.parentRealPath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP') {
        return failChanged(`Repository root "${session.repoRoot}" changed while creating the ID map parent.`);
      }
      if (code !== 'EEXIST') throw error;
    }
  }
  if (!verifyParentForWrite(session)) {
    return failChanged(`ID map parent "${session.parentRealPath}" changed or failed realpath verification before write.`);
  }

  const mapBase = basename(session.path);
  const targetPath = join(session.parentRealPath, mapBase);
  let existingMode: number | null = null;
  if (session.exists) {
    try {
      const st = lstatSync(targetPath);
      if (!st.isFile()) return failChanged(`ID map target "${targetPath}" became a symlink or non-regular file.`);
      existingMode = st.mode & 0o777;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP') {
        return failChanged(`ID map "${targetPath}" is no longer reachable at the prepared path.`);
      }
      throw error;
    }
  }
  const compareTarget = (): WriteIdMapResult | undefined => {
    if (!verifyParentForWrite(session)) {
      return failChanged(`ID map parent "${session.parentRealPath}" changed or failed realpath verification before commit.`);
    }

    let diskBytes: Buffer | null = null;
    try {
      const st = lstatSync(targetPath);
      if (!st.isFile()) {
        return failChanged(`ID map target "${targetPath}" became a symlink or non-regular file.`);
      }
      if (session.bytes === null) {
        return failChanged(`ID map "${targetPath}" appeared between read and create.`);
      }
      if (existingMode !== null && (st.mode & 0o777) !== existingMode) {
        return failChanged(`ID map "${targetPath}" permissions changed during the write.`);
      }
      const current = readMapFileForWrite(targetPath);
      if (current === null) return failChanged(`ID map target "${targetPath}" became a non-regular file.`);
      if (existingMode !== null && current.mode !== existingMode) {
        return failChanged(`ID map "${targetPath}" permissions changed during the write.`);
      }
      diskBytes = current.bytes;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOTDIR' || code === 'ELOOP' || code === 'ENXIO' || code === 'EOPNOTSUPP') {
        return failChanged(`ID map target "${targetPath}" is no longer a regular file at the prepared path.`);
      }
      if (code !== 'ENOENT') throw error;
    }

    if ((diskBytes === null) !== (session.bytes === null)) {
      return failChanged(
        session.bytes === null
          ? `ID map "${targetPath}" appeared between read and create.`
          : `ID map "${targetPath}" disappeared between read and write.`,
      );
    }
    if (diskBytes !== null && session.bytes !== null && !diskBytes.equals(session.bytes)) {
      return failChanged(`ID map "${targetPath}" changed on disk since it was last read or written.`);
    }
  };

  // An unchanged map only needs the compare checks.
  if (session.bytes !== null && nextBytes.equals(session.bytes)) {
    const refusal = compareTarget();
    if (refusal !== undefined) return refusal;
    if (!verifyParentForWrite(session)) {
      return failChanged(`ID map parent "${session.parentRealPath}" changed before completing the write.`);
    }
    return {
      ok: true,
      session: { ...session, exists: true, bytes: nextBytes, map: validated.map },
      changed: false,
      created: false,
      pinnedTrustedLogins,
    };
  }

  // 4. Write the temp file exclusively, fsync, and close.
  const tempPath = join(
    session.parentRealPath,
    `.${mapBase}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
  );
  let fd: number;
  try {
    // Let the umask narrow the existing map's read and write permissions.
    fd = openSync(tempPath, 'wx', (existingMode ?? 0o666) & 0o666);
  } catch (error) {
    if (!verifyParentForWrite(session)) {
      return failChanged(`ID map parent "${session.parentRealPath}" changed before opening the temporary file.`);
    }
    throw error;
  }
  let closed = false;
  let tempPresent = true;
  let tempIdentity: { dev: number; ino: number } | null = null;
  try {
    const opened = fstatSync(fd);
    const { dev, ino } = opened;
    tempIdentity = { dev, ino };
    if ((opened.mode & 0o400) === 0) {
      throw new Error(`Temporary ID map "${tempPath}" lacks owner read permission. Check the umask.`);
    }
    writeFileSync(fd, nextBytes);
    fsyncSync(fd);
    closeSync(fd);
    closed = true;

    // 5. Compare before commit: parent check and bytes check.
    const refusal = compareTarget();
    if (refusal !== undefined) return refusal;

    // 6. Test seam after compare and before commit.
    options?.beforeCommit?.();
    if (!verifyParentForWrite(session)) {
      return failChanged(`ID map parent "${session.parentRealPath}" changed before commit.`);
    }

    // 7. Commit: rename for existing map, exclusive link + unlink for first create.
    if (session.exists) {
      renameSync(tempPath, targetPath);
    } else {
      try {
        linkSync(tempPath, targetPath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException | null)?.code === 'EEXIST') {
          return failChanged(`ID map "${targetPath}" appeared concurrently before exclusive create.`);
        }
        throw error;
      }
      removeMapTempFile(tempPath);
    }
    tempPresent = false;

    // 8. Best-effort directory fsync.
    try {
      const dirFd = openSync(session.parentRealPath, 'r');
      try {
        fsyncSync(dirFd);
      } finally {
        closeSync(dirFd);
      }
    } catch {
      // Ignore platform errors from opening or syncing a directory.
    }

    // 9. Return the next session.
    return {
      ok: true,
      session: { ...session, exists: true, bytes: nextBytes, map: validated.map },
      changed: true,
      created: !session.exists,
      pinnedTrustedLogins,
    };
  } finally {
    if (!closed) {
      try { closeSync(fd); } catch { /* ignore */ }
    }
    if (tempPresent && tempIdentity !== null) {
      try {
        // A moved explicit alias does not prevent cleanup in the original physical directory.
        if (isRealMapDirectory(session.parentRealPath)) {
          const { dev: currentDev, ino: currentIno } = lstatSync(tempPath);
          const { dev: expectedDev, ino: expectedIno } = tempIdentity;
          if (currentDev === expectedDev && currentIno === expectedIno) {
            removeMapTempFile(tempPath);
          }
        }
      } catch {
        // Keep the original refusal or error if the temporary file cannot be removed.
      }
    }
  }
}

const MAX_SYMLINK_HOPS = 40;

function requireDirectory(path: string, stat: ReturnType<typeof lstatSync>): void {
  if (!stat.isDirectory()) {
    throw Object.assign(new Error(`Path component "${path}" is not a directory.`), { code: 'ENOTDIR' });
  }
}

/** Canonicalize a path physically, expanding symlinks left-to-right before `..` even on dangling targets. */
function canonicalizePath(targetPath: string, mode: 'legacy' | 'physical' | 'existing' = 'legacy'): string {
  const splitRe = process.platform === 'win32' ? /[\\/]+/ : /\/+/;
  const canBeMissing = (error: unknown): boolean => {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    return (mode !== 'existing' && code === 'ENOENT') || (mode === 'legacy' && code === 'ENOTDIR');
  };
  // Bun's realpathSync normalizes '..' before resolving symlinks in its input.
  if (mode === 'legacy' || !targetPath.split(splitRe).includes('..')) {
    try {
      const canonical = realpathSync(targetPath);
      if (mode === 'physical') requireDirectory(canonical, lstatSync(canonical));
      return canonical;
    } catch (error) {
      if (!canBeMissing(error)) throw error;
    }
  }
  let cur = isAbsolute(targetPath) ? parse(targetPath).root : realpathSync(process.cwd());
  const tail = isAbsolute(targetPath) ? targetPath.slice(cur.length) : targetPath;
  const queue = tail.split(splitRe);
  let hops = 0;

  while (queue.length > 0) {
    const seg = queue.shift()!;
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (mode !== 'legacy') requireDirectory(cur, lstatSync(cur));
      cur = dirname(cur);
      continue;
    }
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
      if (mode === 'physical') requireDirectory(next, st);
      cur = realpathSync(next);
    } catch (error) {
      if (!canBeMissing(error)) throw error;
      cur = next;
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

function resolveAbsoluteHome(env: NodeJS.ProcessEnv = process.env): string {
  const rawHome = env['HOME'] ?? '';
  let home = rawHome.trim() !== '' && isAbsolute(rawHome) ? rawHome : '';
  if (home === '') {
    for (const get of [homedir, () => userInfo().homedir]) {
      try { const c = get(); if (c && isAbsolute(c)) { home = c; break; } } catch { /* try next */ }
    }
  }
  return home;
}

function computeDefaultStagingRawPath(
  containmentRoot: string,
  opts: Omit<ResolveStagingDirOptions, 'stagingDir'>,
): { ok: true; rawPath: string } | { ok: false; detail: string; fix: string } {
  const env = opts.env ?? process.env;
  const home = resolveAbsoluteHome(env);
  if (home === '') return { ok: false, detail: 'Unable to determine an absolute HOME directory.', fix: 'Set an absolute HOME or pass --staging-dir <path>.' };
  const slug = (opts.slug?.trim() || basename(containmentRoot)).replace(/[^A-Za-z0-9._-]+/g, '-');
  if (slug === '' || slug === '.' || slug === '..') {
    return { ok: false, detail: `Invalid staging slug "${slug}"`, fix: 'Pass a non-empty slug that is not "." or "..", or pass an explicit --staging-dir outside the repository.' };
  }

  const stateRootRes = resolveApplyStateRoot(env);
  let defaultPath = join(home, 'scratch', 'gstack-roadmap-gh', slug, 'staging');
  if (stateRootRes.ok) {
    const projectDir = join(stateRootRes.root, 'projects', slug);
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
 *      (where `<state-root>` is the first non-empty absolute `GSTACK_STATE_ROOT` or `GSTACK_HOME`, else `$HOME/.gstack`; relative values are skipped)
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

const FIX_APPLY_LOCK_PATH = 'Set GSTACK_STATE_ROOT to an absolute writable directory outside the repository.';

function appendUnresolvedPath(parent: string, child: string): string {
  return parent.endsWith(sep) ? parent + child : parent + sep + child;
}

/**
 * Resolve the raw external state root for `roadmap-gh apply` locks and ledgers.
 * Use the first non-empty absolute trimmed `GSTACK_STATE_ROOT` or `GSTACK_HOME`.
 * Otherwise append `.gstack` to the resolved home, preserving its path segments
 * for physical resolution. Report skipped relative values in `skippedRelative`.
 */
export function resolveApplyStateRoot(env: NodeJS.ProcessEnv = process.env): ResolveApplyStateRootResult {
  const skippedRelative: ApplyStateRootSource[] = [];
  for (const key of ['GSTACK_STATE_ROOT', 'GSTACK_HOME'] as const) {
    const raw = env[key]?.trim() ?? '';
    if (raw === '') continue;
    if (isAbsolute(raw)) {
      return { ok: true, root: raw, source: key, skippedRelative };
    }
    skippedRelative.push(key);
  }

  const rawEnvHome = env['HOME'] ?? '';
  if (rawEnvHome.trim() !== '' && !isAbsolute(rawEnvHome)) {
    skippedRelative.push('HOME');
  }

  const home = resolveAbsoluteHome(env);
  if (home === '') {
    return {
      ok: false,
      code: 'invalid_lock_path',
      path: null,
      source: null,
      skippedRelative,
      detail: 'Unable to determine an absolute state root or HOME directory.',
      fix: FIX_APPLY_LOCK_PATH,
    };
  }

  return { ok: true, root: appendUnresolvedPath(home, '.gstack'), source: 'HOME', skippedRelative };
}

/**
 * Compute the lock key for a GitHub repository node ID: lowercase hex SHA-256 of its UTF-8 bytes.
 * Throws `TypeError` on an empty or whitespace-only node ID.
 */
export function applyLockKey(repoNodeId: string): string {
  if (typeof repoNodeId !== 'string' || repoNodeId.trim() === '') {
    throw new TypeError('repoNodeId must be a non-empty string');
  }
  return createHash('sha256').update(repoNodeId, 'utf8').digest('hex');
}

/**
 * Resolve canonical lock, pacing, and creates ledger paths for `roadmap-gh apply`.
 * Refuses paths when the resolved locks directory, its roadmap-gh parent, the state
 * root or the selected HOME lies inside the repository or its enclosing Git
 * worktree. Creates nothing on disk.
 */
export function resolveApplyLockPaths(
  repoRoot: string,
  repoNodeId: string,
  opts?: { env?: NodeJS.ProcessEnv },
): ResolveApplyLockPathsResult {
  const key = applyLockKey(repoNodeId);
  const stateRootRes = resolveApplyStateRoot(opts?.env ?? process.env);
  if (!stateRootRes.ok) return stateRootRes;

  const failLock = (path: string | null, detail: string): ResolveApplyLockPathsResult => ({
    ok: false,
    code: 'invalid_lock_path',
    path,
    source: stateRootRes.source,
    skippedRelative: stateRootRes.skippedRelative,
    detail,
    fix: FIX_APPLY_LOCK_PATH,
  });

  let canonicalRepo: string;
  try {
    canonicalRepo = canonicalizePath(repoRoot, 'physical');
  } catch (error) {
    const errCode = (error as NodeJS.ErrnoException | null)?.code;
    const codeNote = errCode ? ` (${errCode})` : '';
    return failLock(repoRoot, `Unable to resolve repository path "${repoRoot}"${codeNote}: ${errMsg(error)}`);
  }

  const gitRoot = findContainmentGitWorktreeRoot(canonicalRepo);
  const containmentRoot = gitRoot !== null && isInsideOrEqual(canonicalRepo, gitRoot) ? gitRoot : canonicalRepo;

  const rawLocksDir = appendUnresolvedPath(stateRootRes.root, join('roadmap-gh', 'locks'));
  let canonicalLocksDir: string;
  let stateDirectories: string[];
  try {
    const canonicalStateRoot = canonicalizePath(stateRootRes.root, 'physical');
    const canonicalLockParent = canonicalizePath(join(canonicalStateRoot, 'roadmap-gh'), 'physical');
    canonicalLocksDir = canonicalizePath(join(canonicalLockParent, 'locks'), 'physical');
    stateDirectories = [canonicalLocksDir, canonicalLockParent, canonicalStateRoot];
    if (stateRootRes.source === 'HOME') {
      stateDirectories.push(canonicalizePath(dirname(stateRootRes.root), 'physical'));
    }
  } catch (error) {
    const errCode = (error as NodeJS.ErrnoException | null)?.code;
    const codeNote = errCode ? ` (${errCode})` : '';
    return failLock(rawLocksDir, `Unable to resolve lock directory "${rawLocksDir}"${codeNote}: ${errMsg(error)}`);
  }

  const insideWorktree = stateDirectories.find(
    (directory) => isInsideOrEqual(directory, canonicalRepo) || isInsideOrEqual(directory, containmentRoot),
  );
  if (insideWorktree !== undefined) {
    return failLock(
      canonicalLocksDir,
      `Refusing lock directory "${canonicalLocksDir}" (from ${stateRootRes.source}) because "${insideWorktree}" resolves inside the repository work tree "${containmentRoot}".`,
    );
  }

  return {
    ok: true,
    stateRoot: stateRootRes.root,
    source: stateRootRes.source,
    skippedRelative: stateRootRes.skippedRelative,
    key,
    dir: canonicalLocksDir,
    lock: join(canonicalLocksDir, `${key}.lock`),
    pacing: join(canonicalLocksDir, `${key}.pacing.jsonl`),
    creates: join(canonicalLocksDir, `${key}.creates.jsonl`),
  };
}
