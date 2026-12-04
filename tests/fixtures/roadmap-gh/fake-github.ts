import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertReadOnlyGraphQL,
  extractGraphQLOperationName,
  type GhRunOptions,
  type GhRunner,
  type GhRunResult,
  type GitRunner,
} from '../../../src/roadmap-gh/gh.ts';

const AUTH_STATUS_WRITE_TXT = readFileSync(join(import.meta.dir, 'auth-status-write.txt'), 'utf8');

type MutationInputSchema = {
  schema: string;
  source: string;
  ghVersion: string;
  date: string;
  mutations: Record<string, { inputType: string; payloadType: string }>;
  inputTypes: Record<
    string,
    {
      fields: string[];
      required: string[];
      enumFields?: Record<string, string>;
      nestedInputFields?: Record<string, string>;
    }
  >;
  enums: Record<string, string[]>;
  payloadTypes: Record<string, { fields: Record<string, string[] | null> }>;
};

const MUTATION_INPUT_SCHEMA = JSON.parse(
  readFileSync(join(import.meta.dir, 'mutation-input-schema.json'), 'utf8'),
) as MutationInputSchema;

export type FakeIssueState = {
  id: string;
  number: number;
  repoSlug: string;
  repoId: string;
  title: string;
  body: string;
  state: 'OPEN' | 'CLOSED';
  url: string;
  authorLogin: string;
  createdAt: string;
  updatedAt: string;
  blockedBy: number[];
  inProject: boolean;
  projectItemId: string | null;
  groupOptionId: string | null;
  groupOptionName: string | null;
  seq: number | null;
};

export type FakeGitHubRequest = {
  args: string[];
  opName: string | null;
  query: string | null;
  vars: Record<string, string>;
};

export type FakeGitHubMutationRequest = {
  args: string[];
  opName: string | null;
  query: string;
  variables: Record<string, unknown>;
  rawInput: string;
};

export type ScriptedAliasOverride =
  | {
      kind: 'error';
      type?: string;
      message: string;
      path?: Array<string | number>;
      extensions?: Record<string, unknown>;
    }
  | {
      kind: 'nested-error';
      data?: Record<string, unknown>;
      type?: string;
      message: string;
      subPath?: Array<string | number>;
      extensions?: Record<string, unknown>;
    }
  | {
      kind: 'missing-evidence';
      data: Record<string, unknown> | null;
    };

export type ScriptedMutationResponse =
  | {
      mode: 'raw';
      ok?: boolean;
      exitCode?: number | null;
      httpStatus?: number | null;
      httpStatusText?: string;
      headers?: Record<string, string>;
      body?: string;
      rawStdout?: string;
      stderr?: string;
      signal?: NodeJS.Signals | null;
      errorCode?: string | null;
    }
  | {
      mode: 'alias-override';
      overrides: Record<string, ScriptedAliasOverride>;
      httpStatus?: number;
      httpStatusText?: string;
      headers?: Record<string, string>;
      requestId?: string;
      stderr?: string;
      exitCode?: number;
      ok?: boolean;
    };

export type FakeGitHubSerializedState = {
  authStatus?: string;
  repoSlug: string;
  repoId: string;
  visibility: string;
  viewerLogin: string;
  discoveryPageSize: number;
  projectNumber: number;
  projectId: string;
  groupFieldId: string;
  seqFieldId: string;
  groupOptions: Array<{ id: string; name: string }>;
  issues: FakeIssueState[];
  nextNumber: number;
  nextItemIdx: number;
  clockTick: number;
  reqSeq: number;
  autoAddToProject: boolean;
  scriptedResponses: ScriptedMutationResponse[];
  requests: FakeGitHubRequest[];
  mutationRequests: FakeGitHubMutationRequest[];
};

type ParsedSelection = {
  name: string;
  subfields: string[];
};

type ParsedMutationCall = {
  alias: string;
  mutationName: string;
  inputVarName: string | null;
  inlineInput: Record<string, unknown> | null;
  selections: ParsedSelection[];
};

type ParsedMutationDocument = {
  ok: true;
  opName: string | null;
  varTypes: Record<string, string>;
  calls: ParsedMutationCall[];
} | {
  ok: false;
  message: string;
  code: string;
};

type GqlToken = { kind: 'name' | 'punct' | 'string' | 'number'; value: string };

function tokenizeGraphQL(source: string): { ok: true; tokens: GqlToken[] } | { ok: false; message: string } {
  const tokens: GqlToken[] = [];
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i]!;
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ',' || ch === '\ufeff') {
      i++;
      continue;
    }
    if (ch === '#') {
      while (i < n && source[i] !== '\n' && source[i] !== '\r') i++;
      continue;
    }
    if (ch === '"' && source.startsWith('"""', i)) {
      i += 3;
      let val = '';
      let closed = false;
      while (i < n) {
        if (source[i] === '\\' && source.startsWith('\\"""', i)) {
          val += '"""';
          i += 4;
          continue;
        }
        if (source.startsWith('"""', i)) {
          i += 3;
          closed = true;
          break;
        }
        val += source[i]!;
        i++;
      }
      if (!closed) return { ok: false, message: 'Parse error on unterminated block string' };
      tokens.push({ kind: 'string', value: val });
      continue;
    }
    if (ch === '"') {
      i++;
      let val = '';
      let closed = false;
      while (i < n) {
        const c = source[i]!;
        if (c === '\\' && i + 1 < n) {
          val += source[i + 1]!;
          i += 2;
          continue;
        }
        if (c === '"') {
          i++;
          closed = true;
          break;
        }
        if (c === '\n' || c === '\r') return { ok: false, message: 'Parse error on unterminated string' };
        val += c;
        i++;
      }
      if (!closed) return { ok: false, message: 'Parse error on unterminated string' };
      tokens.push({ kind: 'string', value: val });
      continue;
    }
    if ('{}():$![]'.includes(ch)) {
      tokens.push({ kind: 'punct', value: ch });
      i++;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < n && /[A-Za-z0-9_]/.test(source[i]!)) i++;
      tokens.push({ kind: 'name', value: source.slice(start, i) });
      continue;
    }
    if (/[0-9-]/.test(ch)) {
      const start = i;
      i++;
      while (i < n && /[0-9.eE+-]/.test(source[i]!)) i++;
      tokens.push({ kind: 'number', value: source.slice(start, i) });
      continue;
    }
    return { ok: false, message: `Parse error on unexpected character '${ch}'` };
  }
  return { ok: true, tokens };
}

function parseMutationDocument(source: string): ParsedMutationDocument {
  const lexed = tokenizeGraphQL(source);
  if (!lexed.ok) return { ok: false, message: lexed.message, code: 'parseError' };
  const tokens = lexed.tokens;
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const expectPunct = (p: string): boolean => {
    const t = peek();
    if (t && t.kind === 'punct' && t.value === p) {
      pos++;
      return true;
    }
    return false;
  };

  const parseValue = (): { ok: true; value: unknown } | { ok: false; message: string } => {
    const t = peek();
    if (!t) return { ok: false, message: 'Parse error on unexpected end of input' };
    if (t.kind === 'string') {
      pos++;
      return { ok: true, value: t.value };
    }
    if (t.kind === 'number') {
      pos++;
      return { ok: true, value: Number(t.value) };
    }
    if (t.kind === 'name') {
      pos++;
      if (t.value === 'true') return { ok: true, value: true };
      if (t.value === 'false') return { ok: true, value: false };
      if (t.value === 'null') return { ok: true, value: null };
      return { ok: true, value: t.value };
    }
    if (t.kind === 'punct' && t.value === '{') {
      pos++;
      const obj: Record<string, unknown> = {};
      while (peek() && !(peek()!.kind === 'punct' && peek()!.value === '}')) {
        const keyTok = next();
        if (!keyTok || keyTok.kind !== 'name') return { ok: false, message: 'Parse error in object literal' };
        if (!expectPunct(':')) return { ok: false, message: 'Parse error expecting ":" in object literal' };
        const val = parseValue();
        if (!val.ok) return val;
        obj[keyTok.value] = val.value;
      }
      if (!expectPunct('}')) return { ok: false, message: 'Parse error expecting "}"' };
      return { ok: true, value: obj };
    }
    if (t.kind === 'punct' && t.value === '[') {
      pos++;
      const arr: unknown[] = [];
      while (peek() && !(peek()!.kind === 'punct' && peek()!.value === ']')) {
        const val = parseValue();
        if (!val.ok) return val;
        arr.push(val.value);
      }
      if (!expectPunct(']')) return { ok: false, message: 'Parse error expecting "]"' };
      return { ok: true, value: arr };
    }
    return { ok: false, message: `Parse error on unexpected token '${t.value}'` };
  };

  const first = next();
  if (!first || first.kind !== 'name' || first.value !== 'mutation') {
    return { ok: false, message: 'Parse error: expected mutation operation', code: 'parseError' };
  }

  let opName: string | null = null;
  if (peek()?.kind === 'name') {
    opName = next()!.value;
  }

  const varTypes: Record<string, string> = {};
  if (expectPunct('(')) {
    while (peek() && !(peek()!.kind === 'punct' && peek()!.value === ')')) {
      if (!expectPunct('$')) return { ok: false, message: 'Parse error expecting "$" in variable definition', code: 'parseError' };
      const varNameTok = next();
      if (!varNameTok || varNameTok.kind !== 'name') {
        return { ok: false, message: 'Parse error expecting variable name', code: 'parseError' };
      }
      if (!expectPunct(':')) return { ok: false, message: 'Parse error expecting ":" in variable definition', code: 'parseError' };
      const typeNameTok = next();
      if (!typeNameTok || typeNameTok.kind !== 'name') {
        return { ok: false, message: 'Parse error expecting variable type', code: 'parseError' };
      }
      expectPunct('!');
      varTypes[varNameTok.value] = typeNameTok.value;
    }
    if (!expectPunct(')')) return { ok: false, message: 'Parse error expecting ")"', code: 'parseError' };
  }

  if (!expectPunct('{')) return { ok: false, message: 'Parse error expecting "{"', code: 'parseError' };

  const calls: ParsedMutationCall[] = [];
  while (peek() && !(peek()!.kind === 'punct' && peek()!.value === '}')) {
    const firstIdent = next();
    if (!firstIdent || firstIdent.kind !== 'name') {
      return { ok: false, message: 'Parse error expecting field name or alias', code: 'parseError' };
    }
    let alias = firstIdent.value;
    let mutationName = firstIdent.value;
    if (expectPunct(':')) {
      const fieldIdent = next();
      if (!fieldIdent || fieldIdent.kind !== 'name') {
        return { ok: false, message: 'Parse error expecting mutation field name after ":"', code: 'parseError' };
      }
      mutationName = fieldIdent.value;
    }

    let inputVarName: string | null = null;
    let inlineInput: Record<string, unknown> | null = null;
    if (expectPunct('(')) {
      const argName = next();
      if (!argName || argName.kind !== 'name' || argName.value !== 'input') {
        return {
          ok: false,
          message: `Field '${mutationName}' doesn't accept argument '${argName?.value ?? ''}'`,
          code: 'unknownArgument',
        };
      }
      if (!expectPunct(':')) return { ok: false, message: 'Parse error expecting ":" after argument name', code: 'parseError' };
      if (expectPunct('$')) {
        const varTok = next();
        if (!varTok || varTok.kind !== 'name') {
          return { ok: false, message: 'Parse error expecting variable name', code: 'parseError' };
        }
        inputVarName = varTok.value;
      } else {
        const val = parseValue();
        if (!val.ok || typeof val.value !== 'object' || val.value === null || Array.isArray(val.value)) {
          return { ok: false, message: 'Parse error expecting input object', code: 'parseError' };
        }
        inlineInput = val.value as Record<string, unknown>;
      }
      if (!expectPunct(')')) return { ok: false, message: 'Parse error expecting ")" after argument', code: 'parseError' };
    }

    const selections: ParsedSelection[] = [];
    if (expectPunct('{')) {
      while (peek() && !(peek()!.kind === 'punct' && peek()!.value === '}')) {
        const selTok = next();
        if (!selTok || selTok.kind !== 'name') {
          return { ok: false, message: 'Parse error in payload selection', code: 'parseError' };
        }
        const subfields: string[] = [];
        if (expectPunct('{')) {
          while (peek() && !(peek()!.kind === 'punct' && peek()!.value === '}')) {
            const subTok = next();
            if (!subTok || subTok.kind !== 'name') {
              return { ok: false, message: 'Parse error in nested payload selection', code: 'parseError' };
            }
            subfields.push(subTok.value);
          }
          if (!expectPunct('}')) return { ok: false, message: 'Parse error expecting "}" in nested selection', code: 'parseError' };
        }
        selections.push({ name: selTok.value, subfields });
      }
      if (!expectPunct('}')) return { ok: false, message: 'Parse error expecting "}" in payload selection', code: 'parseError' };
    }

    calls.push({ alias, mutationName, inputVarName, inlineInput, selections });
  }

  if (!expectPunct('}')) return { ok: false, message: 'Parse error expecting closing "}"', code: 'parseError' };
  if (pos < tokens.length) {
    return { ok: false, message: `Parse error on unexpected trailing token '${tokens[pos]!.value}'`, code: 'parseError' };
  }

  return { ok: true, opName, varTypes, calls };
}

function validateInputAgainstSchema(
  inputTypeName: string,
  value: unknown,
): { ok: true; record: Record<string, unknown> } | { ok: false; message: string; code: string } {
  const spec = MUTATION_INPUT_SCHEMA.inputTypes[inputTypeName];
  if (!spec) {
    return { ok: false, message: `Unknown input type '${inputTypeName}'`, code: 'undefinedType' };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ok: false, message: `InputObject '${inputTypeName}' must be an object`, code: 'variableMismatch' };
  }
  const rec = value as Record<string, unknown>;
  const allowedFields = new Set(spec.fields);
  for (const key of Object.keys(rec)) {
    if (!allowedFields.has(key)) {
      return {
        ok: false,
        message: `InputObject '${inputTypeName}' doesn't accept argument '${key}'`,
        code: 'invalidInputObjectField',
      };
    }
  }
  for (const reqField of spec.required) {
    if (rec[reqField] === undefined || rec[reqField] === null) {
      return {
        ok: false,
        message: `Argument '${reqField}' on InputObject '${inputTypeName}' is required.`,
        code: 'missingRequiredArguments',
      };
    }
  }
  if (spec.enumFields) {
    for (const [fieldName, enumName] of Object.entries(spec.enumFields)) {
      const enumVal = rec[fieldName];
      if (enumVal !== undefined && enumVal !== null) {
        const allowedValues = MUTATION_INPUT_SCHEMA.enums[enumName] ?? [];
        if (typeof enumVal !== 'string' || !allowedValues.includes(enumVal)) {
          return {
            ok: false,
            message: `Invalid enum value for '${inputTypeName}.${fieldName}' (expected ${enumName})`,
            code: 'variableMismatch',
          };
        }
      }
    }
  }
  if (spec.nestedInputFields) {
    for (const [fieldName, nestedTypeName] of Object.entries(spec.nestedInputFields)) {
      const nestedVal = rec[fieldName];
      if (nestedVal !== undefined && nestedVal !== null) {
        const nestedCheck = validateInputAgainstSchema(nestedTypeName, nestedVal);
        if (!nestedCheck.ok) return nestedCheck;
      }
    }
  }
  return { ok: true, record: rec };
}

function validateMutationDocumentAgainstSchema(
  parsed: Extract<ParsedMutationDocument, { ok: true }>,
  variables: Record<string, unknown>,
): { ok: true; resolvedInputs: Record<string, Record<string, unknown>> } | { ok: false; message: string; code: string } {
  const resolvedInputs: Record<string, Record<string, unknown>> = {};
  for (const call of parsed.calls) {
    const mutSpec = MUTATION_INPUT_SCHEMA.mutations[call.mutationName];
    if (!mutSpec) {
      return {
        ok: false,
        message: `Field '${call.mutationName}' doesn't exist on type 'Mutation'`,
        code: 'undefinedField',
      };
    }
    let rawInput: unknown;
    if (call.inputVarName !== null) {
      const declaredType = parsed.varTypes[call.inputVarName];
      if (!declaredType) {
        return {
          ok: false,
          message: `Variable $${call.inputVarName} is not defined`,
          code: 'undefinedVariable',
        };
      }
      if (declaredType !== mutSpec.inputType) {
        return {
          ok: false,
          message: `Type mismatch on variable $${call.inputVarName} (${declaredType} vs ${mutSpec.inputType})`,
          code: 'variableMismatch',
        };
      }
      rawInput = variables[call.inputVarName];
    } else {
      rawInput = call.inlineInput;
    }

    const inputCheck = validateInputAgainstSchema(mutSpec.inputType, rawInput);
    if (!inputCheck.ok) return inputCheck;
    resolvedInputs[call.alias] = inputCheck.record;

    const payloadSpec = MUTATION_INPUT_SCHEMA.payloadTypes[mutSpec.payloadType];
    if (!payloadSpec) {
      return {
        ok: false,
        message: `Unknown payload type '${mutSpec.payloadType}'`,
        code: 'undefinedType',
      };
    }
    for (const sel of call.selections) {
      if (!Object.hasOwn(payloadSpec.fields, sel.name)) {
        return {
          ok: false,
          message: `Field '${sel.name}' doesn't exist on type '${mutSpec.payloadType}'`,
          code: 'undefinedField',
        };
      }
      const allowedSubfields = payloadSpec.fields[sel.name];
      if (allowedSubfields === null && sel.subfields.length > 0) {
        return {
          ok: false,
          message: `Selections can't be made on scalars ('${mutSpec.payloadType}.${sel.name}')`,
          code: 'undefinedField',
        };
      }
      if (allowedSubfields !== null) {
        if (!sel.subfields.length) {
          return { ok: false, message: 'Object payload field requires a nested selection', code: 'undefinedField' };
        }
        const subSet = new Set(allowedSubfields);
        for (const sub of sel.subfields) {
          if (!subSet.has(sub)) {
            return {
              ok: false,
              message: `Field '${sub}' doesn't exist on selected object '${sel.name}' of '${mutSpec.payloadType}'`,
              code: 'undefinedField',
            };
          }
        }
      }
    }
  }
  return { ok: true, resolvedInputs };
}

function formatHttpResponse(
  includeHeaders: boolean,
  status: number,
  statusText: string,
  headers: Record<string, string>,
  body: string,
): string {
  if (!includeHeaders) return body;
  const headerLines = [`HTTP/2.0 ${status} ${statusText}`];
  for (const [k, v] of Object.entries(headers)) {
    headerLines.push(`${k}: ${v}`);
  }
  return `${headerLines.join('\r\n')}\r\n\r\n${body}`;
}

export function createFakeGitHub(opts?: {
  repoSlug?: string;
  repoId?: string;
  visibility?: 'PRIVATE' | 'PUBLIC' | 'INTERNAL';
  viewerLogin?: string;
  projectNumber?: number;
  groupOptions?: Array<{ id: string; name: string }>;
  discoveryPageSize?: number;
  authStatus?: string;
  autoAddToProject?: boolean;
  initialState?: FakeGitHubSerializedState;
}) {
  let repoSlug = opts?.repoSlug ?? 'example-org/example-repo';
  let repoId = opts?.repoId ?? 'R_kgDOFakeRepo01';
  let visibility: string = opts?.visibility ?? 'PRIVATE';
  let viewerLogin = opts?.viewerLogin ?? 'example-maintainer';
  let discoveryPageSize = opts?.discoveryPageSize ?? 50;
  let projectNumber = opts?.projectNumber ?? 1;
  let projectId = 'PVT_kwDOFakeProj01';
  let groupFieldId = 'PVTSSF_lADOFakeGroup';
  let seqFieldId = 'PVTF_lADOFakeSeq';
  let autoAddToProject = opts?.autoAddToProject ?? false;
  let groupOptions: Array<{ id: string; name: string }> = opts?.groupOptions
    ? opts.groupOptions.map((o) => ({ ...o }))
    : [
        { id: 'opt_group_1', name: 'Group 1: Core foundation' },
        { id: 'opt_group_2', name: 'Group 2: Follow-up polish' },
      ];

  const issuesByRepo = new Map<string, Map<number, FakeIssueState>>();
  const ensureRepo = (slug: string) => {
    const key = slug.toLowerCase();
    let m = issuesByRepo.get(key);
    if (!m) {
      m = new Map();
      issuesByRepo.set(key, m);
    }
    return m;
  };
  ensureRepo(repoSlug);

  let nextNumber = 100;
  let nextItemIdx = 1;
  let clockTick = 0;
  let authStatus = opts?.authStatus ?? AUTH_STATUS_WRITE_TXT;
  let appliedMutationNames: string[] = [];
  let reqSeq = 0;
  const requests: FakeGitHubRequest[] = [];
  const mutationRequests: FakeGitHubMutationRequest[] = [];
  const scriptedResponses: ScriptedMutationResponse[] = [];

  const nextTimestamp = (...issues: FakeIssueState[]): string => {
    const epoch = Date.UTC(2026, 1, 1);
    clockTick++;
    for (const issue of issues) {
      const previous = Date.parse(issue.updatedAt);
      if (Number.isFinite(previous)) {
        clockTick = Math.max(clockTick, 1 + Math.floor((previous - epoch) / 1000));
      }
    }
    return new Date(epoch + clockTick * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  };

  const findIssueById = (issueId: string): FakeIssueState | null => {
    for (const repoMap of issuesByRepo.values()) {
      for (const rec of repoMap.values()) {
        if (rec.id === issueId) return rec;
      }
    }
    return null;
  };

  const findIssueByProjectItemId = (itemId: string): FakeIssueState | null => {
    for (const repoMap of issuesByRepo.values()) {
      for (const rec of repoMap.values()) {
        if (rec.projectItemId === itemId) return rec;
      }
    }
    return null;
  };

  const createIssue = (input: {
    repo?: string;
    number?: number;
    id?: string;
    title: string;
    body?: string;
    state?: 'OPEN' | 'CLOSED';
    authorLogin?: string;
    createdAt?: string;
    updatedAt?: string;
    blockedBy?: number[];
    inProject?: boolean;
    groupOptionName?: string | null;
    seq?: number | null;
  }): FakeIssueState => {
    const targetRepo = input.repo ?? repoSlug;
    const store = ensureRepo(targetRepo);
    const num = input.number ?? ++nextNumber;
    if (num >= nextNumber) nextNumber = num;
    const isPrimary = targetRepo.toLowerCase() === repoSlug.toLowerCase();
    const targetRepoId = isPrimary ? repoId : `R_kgDO_${targetRepo.replace(/[^A-Za-z0-9]/g, '_')}`;
    const inProject = input.inProject ?? false;
    const matchedOpt =
      input.groupOptionName !== undefined && input.groupOptionName !== null
        ? groupOptions.find((o) => o.name === input.groupOptionName) ?? null
        : null;
    const rec: FakeIssueState = {
      id: input.id ?? `I_kwDOFake_${targetRepo.replace('/', '_')}_${num}`,
      number: num,
      repoSlug: targetRepo,
      repoId: targetRepoId,
      title: input.title,
      body: input.body ?? '',
      state: input.state ?? 'OPEN',
      url: `https://github.com/${targetRepo}/issues/${num}`,
      authorLogin: input.authorLogin ?? viewerLogin,
      createdAt: input.createdAt ?? `2026-01-${String(Math.min(28, 1 + (num % 27))).padStart(2, '0')}T12:00:00Z`,
      updatedAt: input.updatedAt ?? `2026-01-${String(Math.min(28, 1 + (num % 27))).padStart(2, '0')}T12:05:00Z`,
      blockedBy: input.blockedBy ? [...input.blockedBy] : [],
      inProject,
      projectItemId: inProject ? `PVTI_Fake_${nextItemIdx++}` : null,
      groupOptionId: matchedOpt?.id ?? null,
      groupOptionName: matchedOpt?.name ?? null,
      seq: input.seq ?? null,
    };
    store.set(num, rec);
    return rec;
  };

  const editIssue = (
    number: number,
    patch: Partial<Pick<FakeIssueState, 'title' | 'body' | 'state' | 'authorLogin' | 'updatedAt' | 'blockedBy' | 'inProject' | 'groupOptionName' | 'seq'>>,
    repo = repoSlug,
  ) => {
    const rec = ensureRepo(repo).get(number);
    if (!rec) throw new Error(`FakeGitHub: issue #${number} not found in ${repo}`);
    if (patch.title !== undefined) rec.title = patch.title;
    if (patch.body !== undefined) rec.body = patch.body;
    if (patch.state !== undefined) rec.state = patch.state;
    if (patch.authorLogin !== undefined) rec.authorLogin = patch.authorLogin;
    if (patch.updatedAt !== undefined) rec.updatedAt = patch.updatedAt;
    if (patch.blockedBy !== undefined) rec.blockedBy = [...patch.blockedBy];
    if (patch.inProject !== undefined) {
      rec.inProject = patch.inProject;
      if (rec.inProject && rec.projectItemId === null) rec.projectItemId = `PVTI_Fake_${nextItemIdx++}`;
      if (!rec.inProject) rec.projectItemId = null;
    }
    if (patch.groupOptionName !== undefined) {
      const opt = patch.groupOptionName !== null ? groupOptions.find((o) => o.name === patch.groupOptionName) ?? null : null;
      rec.groupOptionId = opt?.id ?? null;
      rec.groupOptionName = opt?.name ?? null;
    }
    if (patch.seq !== undefined) rec.seq = patch.seq;
    return rec;
  };

  const addGroupOption = (name: string, id?: string) => {
    const opt = { id: id ?? `opt_group_${groupOptions.length + 1}`, name };
    groupOptions.push(opt);
    return opt;
  };

  const setVisibility = (v: 'PRIVATE' | 'PUBLIC' | 'INTERNAL') => {
    visibility = v;
  };

  const setViewerLogin = (login: string) => {
    viewerLogin = login;
  };

  const setDiscoveryPageSize = (n: number) => {
    discoveryPageSize = n;
  };

  const setAutoAddToProject = (enabled: boolean) => {
    autoAddToProject = enabled;
  };

  const scriptNextMutationResponse = (script: ScriptedMutationResponse) => {
    scriptedResponses.push(script);
  };

  const getIssue = (number: number, repo = repoSlug): FakeIssueState | undefined => ensureRepo(repo).get(number);

  const listIssues = (repo = repoSlug): FakeIssueState[] =>
    [...ensureRepo(repo).values()].sort((a, b) => a.number - b.number);

  const exportState = (): FakeGitHubSerializedState => {
    const allIssues: FakeIssueState[] = [];
    for (const repoMap of issuesByRepo.values()) {
      for (const rec of repoMap.values()) {
        allIssues.push({ ...rec, blockedBy: [...rec.blockedBy] });
      }
    }
    return {
      authStatus,
      repoSlug,
      repoId,
      visibility,
      viewerLogin,
      discoveryPageSize,
      projectNumber,
      projectId,
      groupFieldId,
      seqFieldId,
      groupOptions: groupOptions.map((o) => ({ ...o })),
      issues: allIssues,
      nextNumber,
      nextItemIdx,
      clockTick,
      reqSeq,
      autoAddToProject,
      scriptedResponses: structuredClone(scriptedResponses),
      requests: structuredClone(requests),
      mutationRequests: structuredClone(mutationRequests),
    };
  };

  const importState = (snapshot: FakeGitHubSerializedState) => {
    authStatus = snapshot.authStatus ?? AUTH_STATUS_WRITE_TXT;
    repoSlug = snapshot.repoSlug;
    repoId = snapshot.repoId;
    visibility = snapshot.visibility;
    viewerLogin = snapshot.viewerLogin;
    discoveryPageSize = snapshot.discoveryPageSize;
    projectNumber = snapshot.projectNumber;
    projectId = snapshot.projectId;
    groupFieldId = snapshot.groupFieldId;
    seqFieldId = snapshot.seqFieldId;
    groupOptions = snapshot.groupOptions.map((o) => ({ ...o }));
    issuesByRepo.clear();
    ensureRepo(repoSlug);
    for (const rec of snapshot.issues) {
      ensureRepo(rec.repoSlug).set(rec.number, { ...rec, blockedBy: [...rec.blockedBy] });
    }
    nextNumber = snapshot.nextNumber;
    nextItemIdx = snapshot.nextItemIdx;
    clockTick = snapshot.clockTick;
    reqSeq = snapshot.reqSeq;
    autoAddToProject = snapshot.autoAddToProject;
    scriptedResponses.length = 0;
    scriptedResponses.push(...structuredClone(snapshot.scriptedResponses));
    requests.length = 0;
    requests.push(...structuredClone(snapshot.requests));
    mutationRequests.length = 0;
    mutationRequests.push(...structuredClone(snapshot.mutationRequests));
  };

  if (opts?.initialState) {
    importState(opts.initialState);
  }

  const serializeIssueNode = (rec: FakeIssueState) => {
    const repoMap = ensureRepo(rec.repoSlug);
    return {
      id: rec.id,
      number: rec.number,
      title: rec.title,
      body: rec.body,
      state: rec.state,
      url: rec.url,
      createdAt: rec.createdAt,
      updatedAt: rec.updatedAt,
      repository: { id: rec.repoId, nameWithOwner: rec.repoSlug },
      author: { login: rec.authorLogin },
      blockedBy: {
        pageInfo: { hasNextPage: rec.blockedBy.length > 50 },
        nodes: rec.blockedBy
          .slice(0, 50)
          .map((bn) => repoMap.get(bn))
          .filter((b): b is FakeIssueState => b !== undefined)
          .map((b) => ({
            id: b.id,
            number: b.number,
            state: b.state,
            repository: { id: b.repoId, nameWithOwner: b.repoSlug },
          })),
      },
    };
  };

  const buildProjectPayload = () => ({
    id: projectId,
    number: projectNumber,
    title: 'Fake Roadmap',
    url: `https://github.com/orgs/example-org/projects/${projectNumber}`,
    closed: false,
    fields: {
      pageInfo: { hasNextPage: false },
      nodes: [
        { id: 'PVTF_lADOFakeTitle', name: 'Title', dataType: 'TITLE' },
        { id: groupFieldId, name: 'Group', dataType: 'SINGLE_SELECT', options: groupOptions.map((o) => ({ ...o })) },
        { id: seqFieldId, name: 'Seq', dataType: 'NUMBER' },
        { id: 'PVTF_lADOFakeDueDate', name: 'Due Date', dataType: 'DATE' },
      ],
    },
  });

  const serveReadQuery = (
    args: string[],
    query: string,
    vars: Record<string, string>,
    includeHeaders: boolean,
  ): GhRunResult => {
    const opName = extractGraphQLOperationName(query);
    requests.push({ args, opName, query, vars });

    const defaultHeaders = () => ({
      'content-type': 'application/json; charset=utf-8',
      'x-github-request-id': `FAKE:READ:${++reqSeq}`,
      'x-ratelimit-limit': '5000',
      'x-ratelimit-remaining': '4999',
      'x-ratelimit-used': '1',
      'x-ratelimit-reset': '1800000000',
      'x-ratelimit-resource': 'graphql',
    });

    const wrap = (payload: unknown, ok = true, exitCode = 0): GhRunResult => ({
      ok,
      exitCode,
      stdout: formatHttpResponse(includeHeaders, 200, 'OK', defaultHeaders(), JSON.stringify(payload)),
      stderr: '',
    });

    if (opName === 'RoadmapGhRepoProjects') {
      return wrap({
        data: {
          viewer: { login: viewerLogin },
          repository: {
            id: repoId,
            nameWithOwner: repoSlug,
            visibility,
            projectsV2: { pageInfo: { hasNextPage: false }, nodes: [buildProjectPayload()] },
          },
        },
      });
    }

    if (opName === 'RoadmapGhRepoProjectByNumber') {
      const reqNum = Number(vars.projectNumber);
      return wrap({
        data: {
          viewer: { login: viewerLogin },
          repository: {
            id: repoId,
            nameWithOwner: repoSlug,
            visibility,
            projectV2: reqNum === projectNumber ? buildProjectPayload() : null,
          },
        },
      });
    }

    if (opName === 'RoadmapGhProjectItems') {
      const primaryIssues = [...ensureRepo(repoSlug).values()]
        .filter((i) => i.inProject)
        .sort((a, b) => a.number - b.number);
      const nodes = primaryIssues.map((rec) => {
        const fieldNodes: Array<Record<string, unknown>> = [];
        if (rec.groupOptionId && rec.groupOptionName) {
          fieldNodes.push({
            optionId: rec.groupOptionId,
            name: rec.groupOptionName,
            field: { id: groupFieldId, name: 'Group' },
            creator: { login: rec.authorLogin },
          });
        }
        if (rec.seq !== null) {
          fieldNodes.push({
            number: rec.seq,
            field: { id: seqFieldId, name: 'Seq' },
            creator: { login: rec.authorLogin },
          });
        }
        return {
          id: rec.projectItemId!,
          fieldValues: { pageInfo: { hasNextPage: false }, nodes: fieldNodes },
          content: serializeIssueNode(rec),
        };
      });
      return wrap({
        data: {
          node: {
            items: {
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes,
            },
          },
        },
      });
    }

    if (opName === 'RoadmapGhMappedIssues' || opName === 'RoadmapGhVerifyPointers') {
      const targetSlug = `${vars.owner}/${vars.name}`;
      const repoMap = ensureRepo(targetSlug);
      const repoData: Record<string, unknown> = {};
      const errors: Array<{ type: string; path: string[]; message: string }> = [];
      const aliasRe = /(issue_\d+):\s*issue\(number:\s*(\d+)\)/g;
      let m: RegExpExecArray | null;
      while ((m = aliasRe.exec(query)) !== null) {
        const alias = m[1]!;
        const num = Number(m[2]!);
        const found = repoMap.get(num);
        if (found) {
          repoData[alias] = serializeIssueNode(found);
        } else {
          repoData[alias] = null;
          errors.push({
            type: 'NOT_FOUND',
            path: ['repository', alias],
            message: `Could not resolve to an Issue with the number of ${num}.`,
          });
        }
      }
      const payload = errors.length > 0 ? { data: { repository: repoData }, errors } : { data: { repository: repoData } };
      return wrap(payload, errors.length === 0, errors.length === 0 ? 0 : 1);
    }

    if (opName === 'RoadmapGhDiscoveryIssues') {
      const targetSlug = `${vars.owner}/${vars.name}`;
      const createdBy = (vars.createdBy ?? '').toLowerCase();
      const matching = [...ensureRepo(targetSlug).values()]
        .filter((i) => i.authorLogin.toLowerCase() === createdBy)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number);
      const startOffset = vars.cursor ? Number(vars.cursor.replace(/^disc:/, '')) : 0;
      const page = matching.slice(startOffset, startOffset + discoveryPageSize);
      const nextOffset = startOffset + page.length;
      const hasNextPage = nextOffset < matching.length;
      return wrap({
        data: {
          repository: {
            issues: {
              pageInfo: {
                hasNextPage,
                endCursor: hasNextPage ? `disc:${nextOffset}` : null,
              },
              nodes: page.map((rec) => serializeIssueNode(rec)),
            },
          },
        },
      });
    }

    return { ok: false, exitCode: 1, stdout: '', stderr: `FakeGitHub: unexpected gh call: ${args.join(' ')}` };
  };

  const applySingleMutation = (
    call: ParsedMutationCall,
    input: Record<string, unknown>,
  ): { ok: true; data: Record<string, unknown> } | { ok: false; type: string; message: string } => {
    switch (call.mutationName) {
      case 'createIssue': {
        const targetRepoId = String(input.repositoryId);
        if (targetRepoId !== repoId) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a Repository with the node id '${targetRepoId}'.` };
        }
        const ts = nextTimestamp();
        const rec = createIssue({
          title: String(input.title),
          body: typeof input.body === 'string' ? input.body : '',
          state: 'OPEN',
          createdAt: ts,
          updatedAt: ts,
          inProject: autoAddToProject,
        });
        return {
          ok: true,
          data: {
            issue: {
              id: rec.id,
              number: rec.number,
              title: rec.title,
              body: rec.body,
              state: rec.state,
              url: rec.url,
              updatedAt: rec.updatedAt,
            },
          },
        };
      }

      case 'updateIssue': {
        const rec = findIssueById(String(input.id));
        if (!rec) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to an Issue with the node id '${String(input.id)}'.` };
        }
        if (typeof input.title === 'string') rec.title = input.title;
        if (typeof input.body === 'string') rec.body = input.body;
        rec.updatedAt = nextTimestamp(rec);
        return {
          ok: true,
          data: {
            issue: {
              id: rec.id,
              number: rec.number,
              title: rec.title,
              body: rec.body,
              state: rec.state,
              url: rec.url,
              updatedAt: rec.updatedAt,
            },
          },
        };
      }

      case 'closeIssue': {
        const rec = findIssueById(String(input.issueId));
        if (!rec) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to an Issue with the node id '${String(input.issueId)}'.` };
        }
        rec.state = 'CLOSED';
        rec.updatedAt = nextTimestamp(rec);
        return {
          ok: true,
          data: {
            issue: {
              id: rec.id,
              number: rec.number,
              state: rec.state,
              updatedAt: rec.updatedAt,
            },
          },
        };
      }

      case 'reopenIssue': {
        const rec = findIssueById(String(input.issueId));
        if (!rec) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to an Issue with the node id '${String(input.issueId)}'.` };
        }
        rec.state = 'OPEN';
        rec.updatedAt = nextTimestamp(rec);
        return {
          ok: true,
          data: {
            issue: {
              id: rec.id,
              number: rec.number,
              state: rec.state,
              updatedAt: rec.updatedAt,
            },
          },
        };
      }

      case 'addProjectV2ItemById': {
        if (String(input.projectId) !== projectId) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a ProjectV2 with the node id '${String(input.projectId)}'.` };
        }
        const rec = findIssueById(String(input.contentId));
        if (!rec) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to an Issue with the node id '${String(input.contentId)}'.` };
        }
        rec.inProject = true;
        if (rec.projectItemId === null) {
          rec.projectItemId = `PVTI_Fake_${nextItemIdx++}`;
        }
        rec.updatedAt = nextTimestamp(rec);
        return {
          ok: true,
          data: {
            item: {
              id: rec.projectItemId,
            },
          },
        };
      }

      case 'updateProjectV2ItemFieldValue': {
        if (String(input.projectId) !== projectId) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a ProjectV2 with the node id '${String(input.projectId)}'.` };
        }
        const rec = findIssueByProjectItemId(String(input.itemId));
        if (!rec) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a ProjectV2Item with the node id '${String(input.itemId)}'.` };
        }
        const fieldId = String(input.fieldId);
        const valueObj = input.value as Record<string, unknown>;
        if (fieldId === groupFieldId) {
          const optId = typeof valueObj.singleSelectOptionId === 'string' ? valueObj.singleSelectOptionId : null;
          const matched = optId ? groupOptions.find((o) => o.id === optId) ?? null : null;
          if (!matched) {
            return { ok: false, type: 'UNPROCESSABLE', message: `Unknown single-select option id '${String(optId)}'.` };
          }
          rec.groupOptionId = matched.id;
          rec.groupOptionName = matched.name;
        } else if (fieldId === seqFieldId) {
          if (typeof valueObj.number !== 'number' || !Number.isFinite(valueObj.number)) {
            return { ok: false, type: 'UNPROCESSABLE', message: 'Field value number must be finite.' };
          }
          rec.seq = valueObj.number;
        } else {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a ProjectV2Field with the node id '${fieldId}'.` };
        }
        rec.updatedAt = nextTimestamp(rec);
        return {
          ok: true,
          data: {
            projectV2Item: {
              id: rec.projectItemId!,
            },
          },
        };
      }

      case 'clearProjectV2ItemFieldValue': {
        if (String(input.projectId) !== projectId) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a ProjectV2 with the node id '${String(input.projectId)}'.` };
        }
        const rec = findIssueByProjectItemId(String(input.itemId));
        if (!rec) {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a ProjectV2Item with the node id '${String(input.itemId)}'.` };
        }
        const fieldId = String(input.fieldId);
        if (fieldId === groupFieldId) {
          rec.groupOptionId = null;
          rec.groupOptionName = null;
        } else if (fieldId === seqFieldId) {
          rec.seq = null;
        } else {
          return { ok: false, type: 'NOT_FOUND', message: `Could not resolve to a ProjectV2Field with the node id '${fieldId}'.` };
        }
        rec.updatedAt = nextTimestamp(rec);
        return {
          ok: true,
          data: {
            projectV2Item: {
              id: rec.projectItemId!,
            },
          },
        };
      }

      case 'addBlockedBy': {
        const issue = findIssueById(String(input.issueId));
        const blocker = findIssueById(String(input.blockingIssueId));
        if (!issue || !blocker) {
          return { ok: false, type: 'NOT_FOUND', message: 'Could not resolve to an Issue for blocked-by link.' };
        }
        if (!issue.blockedBy.includes(blocker.number)) {
          issue.blockedBy.push(blocker.number);
        }
        const timestamp = nextTimestamp(issue, blocker);
        issue.updatedAt = blocker.updatedAt = timestamp;
        return {
          ok: true,
          data: {
            issue: { id: issue.id, number: issue.number, state: issue.state },
            blockingIssue: { id: blocker.id, number: blocker.number, state: blocker.state },
          },
        };
      }

      case 'removeBlockedBy': {
        const issue = findIssueById(String(input.issueId));
        const blocker = findIssueById(String(input.blockingIssueId));
        if (!issue || !blocker) {
          return { ok: false, type: 'NOT_FOUND', message: 'Could not resolve to an Issue for blocked-by link.' };
        }
        issue.blockedBy = issue.blockedBy.filter((n) => n !== blocker.number);
        const timestamp = nextTimestamp(issue, blocker);
        issue.updatedAt = blocker.updatedAt = timestamp;
        return {
          ok: true,
          data: {
            issue: { id: issue.id, number: issue.number, state: issue.state },
            blockingIssue: { id: blocker.id, number: blocker.number, state: blocker.state },
          },
        };
      }

      default:
        return { ok: false, type: 'UNPROCESSABLE', message: `Unsupported mutation '${call.mutationName}'.` };
    }
  };

  const ghRunner: GhRunner = (args: string[], options?: GhRunOptions): GhRunResult => {
    appliedMutationNames = [];
    if (args[0] === '--version') {
      requests.push({ args, opName: null, query: null, vars: {} });
      return { ok: true, exitCode: 0, stdout: 'gh version 2.65.0\n', stderr: '' };
    }
    if (args[0] === 'auth' && args[1] === 'status') {
      requests.push({ args, opName: null, query: null, vars: {} });
      return { ok: true, exitCode: 0, stdout: authStatus, stderr: '' };
    }
    if (args[0] === 'api' && args[1] === 'graphql') {
      const includeHeaders = args.includes('--include') || args.includes('-i');
      const inputFlagIdx = args.indexOf('--input');
      const usesStdinInput = inputFlagIdx !== -1 && args[inputFlagIdx + 1] === '-';

      if (!usesStdinInput) {
        const vars: Record<string, string> = {};
        let query = '';
        for (let i = 0; i < args.length; i++) {
          if ((args[i] === '-f' || args[i] === '-F') && args[i + 1]) {
            const kv = args[i + 1]!;
            const eq = kv.indexOf('=');
            if (eq !== -1) {
              const k = kv.slice(0, eq);
              const v = kv.slice(eq + 1);
              if (k === 'query') query = v;
              else vars[k] = v;
            }
            i++;
          }
        }

        // Refuse any mutation document sent via -f/-F by failing the test immediately.
        const guard = assertReadOnlyGraphQL(query);
        if (!guard.ok) {
          throw new Error(`FakeGitHub refused non-read-only GraphQL document: ${guard.detail}`);
        }

        return serveReadQuery(args, query, vars, includeHeaders);
      }

      // --input - path
      const rawInput = options?.input ?? '';
      let parsedBody: { query?: unknown; variables?: unknown };
      try {
        const body: unknown = JSON.parse(rawInput);
        if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error('expected an object');
        parsedBody = body;
      } catch {
        return {
          ok: false,
          exitCode: 1,
          stdout: '',
          stderr: 'FakeGitHub: invalid JSON on --input -',
        };
      }
      const query = typeof parsedBody.query === 'string' ? parsedBody.query : '';
      const variables =
        typeof parsedBody.variables === 'object' && parsedBody.variables !== null && !Array.isArray(parsedBody.variables)
          ? (parsedBody.variables as Record<string, unknown>)
          : {};

      // Allow read queries over --input - as well
      if (assertReadOnlyGraphQL(query).ok) {
        const strVars: Record<string, string> = {};
        for (const [k, v] of Object.entries(variables)) {
          if (v !== undefined && v !== null) strVars[k] = String(v);
        }
        return serveReadQuery(args, query, strVars, includeHeaders);
      }

      const opName = extractGraphQLOperationName(query);
      const flatVars: Record<string, string> = {};
      for (const [k, v] of Object.entries(variables)) {
        flatVars[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
      requests.push({ args: [...args], opName, query, vars: flatVars });
      mutationRequests.push({ args: [...args], opName, query, variables: structuredClone(variables), rawInput });

      const baseHeaders = {
        'content-type': 'application/json; charset=utf-8',
        'x-github-request-id': `FAKE:MUT:${++reqSeq}`,
        'x-ratelimit-limit': '5000',
        'x-ratelimit-remaining': '4999',
        'x-ratelimit-used': '1',
        'x-ratelimit-reset': '1800000000',
        'x-ratelimit-resource': 'graphql',
      };

      const parsedDoc = parseMutationDocument(query);
      if (!parsedDoc.ok) {
        const errBody = JSON.stringify({
          errors: [{ message: parsedDoc.message, extensions: { code: parsedDoc.code } }],
        });
        return {
          ok: false,
          exitCode: 1,
          stdout: formatHttpResponse(includeHeaders, 200, 'OK', baseHeaders, errBody),
          stderr: '',
        };
      }

      const schemaCheck = validateMutationDocumentAgainstSchema(parsedDoc, variables);
      if (!schemaCheck.ok) {
        const errBody = JSON.stringify({
          errors: [{ message: schemaCheck.message, extensions: { code: schemaCheck.code } }],
        });
        return {
          ok: false,
          exitCode: 1,
          stdout: formatHttpResponse(includeHeaders, 200, 'OK', baseHeaders, errBody),
          stderr: '',
        };
      }

      const scripted = scriptedResponses.shift();
      if (scripted?.mode === 'raw') {
        const stdout =
          scripted.rawStdout !== undefined
            ? scripted.rawStdout
            : scripted.httpStatus !== undefined && scripted.httpStatus !== null
              ? formatHttpResponse(
                  includeHeaders,
                  scripted.httpStatus,
                  scripted.httpStatusText ?? 'OK',
                  { ...baseHeaders, ...(scripted.headers ?? {}) },
                  scripted.body ?? '',
                )
              : (scripted.body ?? '');
        const exitCode = scripted.exitCode !== undefined ? scripted.exitCode : 0;
        const ok = scripted.ok !== undefined ? scripted.ok : exitCode === 0;
        return {
          ok,
          exitCode,
          stdout,
          stderr: scripted.stderr ?? '',
          signal: scripted.signal ?? null,
          errorCode: scripted.errorCode ?? null,
        };
      }

      const data: Record<string, unknown> = Object.create(null);
      const errors: Array<Record<string, unknown>> = [];
      const overrides = scripted?.mode === 'alias-override' ? scripted.overrides : {};

      const apply = (call: ParsedMutationCall) => {
        const result = applySingleMutation(call, schemaCheck.resolvedInputs[call.alias]!);
        if (result.ok) appliedMutationNames.push(call.mutationName);
        return result;
      };

      for (const call of parsedDoc.calls) {
        const override = overrides[call.alias];
        if (override) {
          if (override.kind === 'error') {
            data[call.alias] = null;
            errors.push({
              ...(override.type ? { type: override.type } : {}),
              path: override.path ?? [call.alias],
              message: override.message,
              ...(override.extensions ? { extensions: override.extensions } : {}),
            });
            continue;
          }
          if (override.kind === 'nested-error') {
            const applied = apply(call);
            data[call.alias] = override.data ?? (applied.ok ? applied.data : { issue: { id: 'I_partial' } });
            errors.push({
              ...(override.type ? { type: override.type } : {}),
              path: [call.alias, ...(override.subPath ?? ['issue'])],
              message: override.message,
              ...(override.extensions ? { extensions: override.extensions } : {}),
            });
            continue;
          }
          if (override.kind === 'missing-evidence') {
            data[call.alias] = override.data;
            continue;
          }
        }

        const applied = apply(call);
        if (applied.ok) {
          data[call.alias] = Object.fromEntries(call.selections.map(({ name, subfields }) => {
            const field = applied.data[name];
            if (!subfields.length || typeof field !== 'object' || field === null) return [name, field ?? null];
            const node = field as Record<string, unknown>;
            return [name, Object.fromEntries(subfields.map((subfield) => [subfield, node[subfield] ?? null]))];
          }));
        } else {
          data[call.alias] = null;
          errors.push({
            type: applied.type,
            path: [call.alias],
            message: applied.message,
          });
        }
      }

      const envelope: Record<string, unknown> = { data };
      if (errors.length > 0) envelope.errors = errors;
      if (scripted?.mode === 'alias-override' && scripted.requestId) {
        envelope.requestId = scripted.requestId;
      }

      const headers = {
        ...baseHeaders,
        ...(scripted?.mode === 'alias-override' && scripted.headers ? scripted.headers : {}),
      };
      const httpStatus = scripted?.mode === 'alias-override' && scripted.httpStatus ? scripted.httpStatus : 200;
      const httpStatusText =
        scripted?.mode === 'alias-override' && scripted.httpStatusText ? scripted.httpStatusText : 'OK';
      const exitCode =
        scripted?.mode === 'alias-override' && scripted.exitCode !== undefined
          ? scripted.exitCode
          : errors.length === 0
            ? 0
            : 1;
      const ok = scripted?.mode === 'alias-override' && scripted.ok !== undefined ? scripted.ok : exitCode === 0;

      return {
        ok,
        exitCode,
        stdout: formatHttpResponse(includeHeaders, httpStatus, httpStatusText, headers, JSON.stringify(envelope)),
        stderr: scripted?.mode === 'alias-override' ? (scripted.stderr ?? '') : '',
      };
    }

    return { ok: false, exitCode: 1, stdout: '', stderr: `FakeGitHub: unexpected gh call: ${args.join(' ')}` };
  };

  const gitRunner: GitRunner = () => ({
    ok: true,
    exitCode: 0,
    stdout: `https://github.com/${repoSlug}.git\n`,
    stderr: '',
  });

  return {
    ghRunner,
    gitRunner,
    requests,
    mutationRequests,
    createIssue,
    editIssue,
    addGroupOption,
    setVisibility,
    setViewerLogin,
    setDiscoveryPageSize,
    setAutoAddToProject,
    scriptNextMutationResponse,
    getAppliedMutationNames: () => appliedMutationNames,
    getIssue,
    listIssues,
    exportState,
    importState,
    getRepoId: () => repoId,
    getProjectId: () => projectId,
    getGroupFieldId: () => groupFieldId,
    getSeqFieldId: () => seqFieldId,
  };
}
