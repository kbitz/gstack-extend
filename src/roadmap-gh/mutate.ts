/**
 * mutate.ts — allowlisted GitHub GraphQL mutation runner for `bin/roadmap-gh`.
 *
 * Owns every GitHub write through the shared `GhRunner` from `gh.ts`.
 * Sends only allowlisted mutations from `MUTATION_TABLE`, as aliased
 * `gh api graphql --hostname github.com --include --input -` documents of at
 * most 20 mutations (at most 5 creates). Every title, body and ID travels as
 * a GraphQL variable in the JSON request body on stdin. Never retries, sleeps,
 * journals or writes files.
 */

import {
  boundedDiagnostic,
  formatRedactedGraphQLError,
  type GhRunner,
  type GhRunResult,
} from './gh.ts';
import { MAX_CREATES_PER_DOCUMENT, MAX_MUTATIONS_PER_DOCUMENT } from './model.ts';

export const MUTATION_TIMEOUT_MS = 120_000;
export const SECONDARY_RATE_LIMIT_MIN_WAIT_SECONDS = 60;
export const MUTATION_GH_ARGV = [
  'api',
  'graphql',
  '--hostname',
  'github.com',
  '--include',
  '--input',
  '-',
] as const;

export const ISSUE_CLOSED_STATE_REASONS = ['COMPLETED', 'NOT_PLANNED', 'DUPLICATE'] as const;
export type IssueClosedStateReason = (typeof ISSUE_CLOSED_STATE_REASONS)[number];

export type MutationKind =
  | 'create'
  | 'update'
  | 'close'
  | 'reopen'
  | 'project-add'
  | 'field-set'
  | 'field-clear'
  | 'blocked-by-add'
  | 'blocked-by-remove';

export type ProjectV2FieldValueInput =
  | { singleSelectOptionId: string; number?: never }
  | { number: number; singleSelectOptionId?: never };

export type MutationInputByKind = {
  create: { repositoryId: string; title: string; body?: string };
  update: { id: string; title?: string; body?: string };
  close: { issueId: string; stateReason?: IssueClosedStateReason };
  reopen: { issueId: string };
  'project-add': { projectId: string; contentId: string };
  'field-set': { projectId: string; itemId: string; fieldId: string; value: ProjectV2FieldValueInput };
  'field-clear': { projectId: string; itemId: string; fieldId: string };
  'blocked-by-add': { issueId: string; blockingIssueId: string };
  'blocked-by-remove': { issueId: string; blockingIssueId: string };
};

export type MutationSuccessEvidence =
  | { kind: 'create'; issueId: string; issueNumber: number }
  | { kind: 'node'; nodeId: string }
  | { kind: 'project-item'; projectItemId: string }
  | { kind: 'blocked-by'; nodeId: string; blockingIssueId: string };

export type InputFieldRule = {
  required: boolean;
  valueType: 'id' | 'string' | 'enum:IssueClosedStateReason' | 'ProjectV2FieldValue';
};

export type MutationTableEntry<K extends MutationKind = MutationKind> = {
  kind: K;
  mutationName: string;
  inputType: string;
  inputFields: Record<string, InputFieldRule>;
  payloadType: string;
  payloadSelection: string;
  payloadFields: Record<string, readonly string[]>;
  extractSuccessEvidence: (
    aliasData: unknown,
  ) => { ok: true; evidence: MutationSuccessEvidence } | { ok: false };
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export const MUTATION_TABLE: { [K in MutationKind]: MutationTableEntry<K> } = {
  create: {
    kind: 'create',
    mutationName: 'createIssue',
    inputType: 'CreateIssueInput',
    inputFields: {
      repositoryId: { required: true, valueType: 'id' },
      title: { required: true, valueType: 'string' },
      body: { required: false, valueType: 'string' },
    },
    payloadType: 'CreateIssuePayload',
    payloadSelection: 'issue { id number }',
    payloadFields: { issue: ['id', 'number'] },
    extractSuccessEvidence(aliasData) {
      if (!isPlainObject(aliasData) || !isPlainObject(aliasData.issue)) return { ok: false };
      const { id, number } = aliasData.issue;
      if (!isNonEmptyString(id) || !isPositiveInt(number)) return { ok: false };
      return { ok: true, evidence: { kind: 'create', issueId: id, issueNumber: number } };
    },
  },
  update: {
    kind: 'update',
    mutationName: 'updateIssue',
    inputType: 'UpdateIssueInput',
    inputFields: {
      id: { required: true, valueType: 'id' },
      title: { required: false, valueType: 'string' },
      body: { required: false, valueType: 'string' },
    },
    payloadType: 'UpdateIssuePayload',
    payloadSelection: 'issue { id }',
    payloadFields: { issue: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (!isPlainObject(aliasData) || !isPlainObject(aliasData.issue)) return { ok: false };
      if (!isNonEmptyString(aliasData.issue.id)) return { ok: false };
      return { ok: true, evidence: { kind: 'node', nodeId: aliasData.issue.id } };
    },
  },
  close: {
    kind: 'close',
    mutationName: 'closeIssue',
    inputType: 'CloseIssueInput',
    inputFields: {
      issueId: { required: true, valueType: 'id' },
      stateReason: { required: false, valueType: 'enum:IssueClosedStateReason' },
    },
    payloadType: 'CloseIssuePayload',
    payloadSelection: 'issue { id }',
    payloadFields: { issue: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (!isPlainObject(aliasData) || !isPlainObject(aliasData.issue)) return { ok: false };
      if (!isNonEmptyString(aliasData.issue.id)) return { ok: false };
      return { ok: true, evidence: { kind: 'node', nodeId: aliasData.issue.id } };
    },
  },
  reopen: {
    kind: 'reopen',
    mutationName: 'reopenIssue',
    inputType: 'ReopenIssueInput',
    inputFields: {
      issueId: { required: true, valueType: 'id' },
    },
    payloadType: 'ReopenIssuePayload',
    payloadSelection: 'issue { id }',
    payloadFields: { issue: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (!isPlainObject(aliasData) || !isPlainObject(aliasData.issue)) return { ok: false };
      if (!isNonEmptyString(aliasData.issue.id)) return { ok: false };
      return { ok: true, evidence: { kind: 'node', nodeId: aliasData.issue.id } };
    },
  },
  'project-add': {
    kind: 'project-add',
    mutationName: 'addProjectV2ItemById',
    inputType: 'AddProjectV2ItemByIdInput',
    inputFields: {
      projectId: { required: true, valueType: 'id' },
      contentId: { required: true, valueType: 'id' },
    },
    payloadType: 'AddProjectV2ItemByIdPayload',
    payloadSelection: 'item { id }',
    payloadFields: { item: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (!isPlainObject(aliasData) || !isPlainObject(aliasData.item)) return { ok: false };
      if (!isNonEmptyString(aliasData.item.id)) return { ok: false };
      return { ok: true, evidence: { kind: 'project-item', projectItemId: aliasData.item.id } };
    },
  },
  'field-set': {
    kind: 'field-set',
    mutationName: 'updateProjectV2ItemFieldValue',
    inputType: 'UpdateProjectV2ItemFieldValueInput',
    inputFields: {
      projectId: { required: true, valueType: 'id' },
      itemId: { required: true, valueType: 'id' },
      fieldId: { required: true, valueType: 'id' },
      value: { required: true, valueType: 'ProjectV2FieldValue' },
    },
    payloadType: 'UpdateProjectV2ItemFieldValuePayload',
    payloadSelection: 'projectV2Item { id }',
    payloadFields: { projectV2Item: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (!isPlainObject(aliasData) || !isPlainObject(aliasData.projectV2Item)) return { ok: false };
      if (!isNonEmptyString(aliasData.projectV2Item.id)) return { ok: false };
      return { ok: true, evidence: { kind: 'project-item', projectItemId: aliasData.projectV2Item.id } };
    },
  },
  'field-clear': {
    kind: 'field-clear',
    mutationName: 'clearProjectV2ItemFieldValue',
    inputType: 'ClearProjectV2ItemFieldValueInput',
    inputFields: {
      projectId: { required: true, valueType: 'id' },
      itemId: { required: true, valueType: 'id' },
      fieldId: { required: true, valueType: 'id' },
    },
    payloadType: 'ClearProjectV2ItemFieldValuePayload',
    payloadSelection: 'projectV2Item { id }',
    payloadFields: { projectV2Item: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (!isPlainObject(aliasData) || !isPlainObject(aliasData.projectV2Item)) return { ok: false };
      if (!isNonEmptyString(aliasData.projectV2Item.id)) return { ok: false };
      return { ok: true, evidence: { kind: 'project-item', projectItemId: aliasData.projectV2Item.id } };
    },
  },
  'blocked-by-add': {
    kind: 'blocked-by-add',
    mutationName: 'addBlockedBy',
    inputType: 'AddBlockedByInput',
    inputFields: {
      issueId: { required: true, valueType: 'id' },
      blockingIssueId: { required: true, valueType: 'id' },
    },
    payloadType: 'AddBlockedByPayload',
    payloadSelection: 'issue { id } blockingIssue { id }',
    payloadFields: { issue: ['id'], blockingIssue: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (
        !isPlainObject(aliasData) ||
        !isPlainObject(aliasData.issue) ||
        !isPlainObject(aliasData.blockingIssue)
      ) {
        return { ok: false };
      }
      if (!isNonEmptyString(aliasData.issue.id) || !isNonEmptyString(aliasData.blockingIssue.id)) {
        return { ok: false };
      }
      return {
        ok: true,
        evidence: {
          kind: 'blocked-by',
          nodeId: aliasData.issue.id,
          blockingIssueId: aliasData.blockingIssue.id,
        },
      };
    },
  },
  'blocked-by-remove': {
    kind: 'blocked-by-remove',
    mutationName: 'removeBlockedBy',
    inputType: 'RemoveBlockedByInput',
    inputFields: {
      issueId: { required: true, valueType: 'id' },
      blockingIssueId: { required: true, valueType: 'id' },
    },
    payloadType: 'RemoveBlockedByPayload',
    payloadSelection: 'issue { id } blockingIssue { id }',
    payloadFields: { issue: ['id'], blockingIssue: ['id'] },
    extractSuccessEvidence(aliasData) {
      if (
        !isPlainObject(aliasData) ||
        !isPlainObject(aliasData.issue) ||
        !isPlainObject(aliasData.blockingIssue)
      ) {
        return { ok: false };
      }
      if (!isNonEmptyString(aliasData.issue.id) || !isNonEmptyString(aliasData.blockingIssue.id)) {
        return { ok: false };
      }
      return {
        ok: true,
        evidence: {
          kind: 'blocked-by',
          nodeId: aliasData.issue.id,
          blockingIssueId: aliasData.blockingIssue.id,
        },
      };
    },
  },
};

export const ALLOWED_MUTATION_NAMES: ReadonlySet<string> = new Set(
  Object.values(MUTATION_TABLE).map((entry) => entry.mutationName),
);

export type MutationRequest<K extends MutationKind = MutationKind> = {
  key: string;
  kind: K;
  input: MutationInputByKind[K];
};

export type BuiltMutationEntry = {
  alias: string;
  key: string;
  kind: MutationKind;
  mutationName: string;
  variableName: string;
};

export type BuiltMutationDocument = {
  operationName: string;
  query: string;
  variables: Record<string, Record<string, unknown>>;
  aliasToKey: Record<string, string>;
  entries: BuiltMutationEntry[];
};

export type MutationBuildErrorCode =
  | 'empty_batch'
  | 'too_many_mutations'
  | 'too_many_creates'
  | 'invalid_key'
  | 'duplicate_key'
  | 'unknown_mutation_kind'
  | 'invalid_variable_type'
  | 'mutation_not_allowlisted';

export type BuildMutationDocumentResult =
  | { ok: true; document: BuiltMutationDocument }
  | { ok: false; code: MutationBuildErrorCode; detail: string };

type SimpleToken = { kind: 'name' | 'punct' | 'string'; value: string };

function lexGraphQLForAllowlist(doc: string): { ok: true; tokens: SimpleToken[] } | { ok: false; detail: string } {
  const tokens: SimpleToken[] = [];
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
    if (ch === '"' && doc.startsWith('"""', i)) {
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
      if (!closed) return { ok: false, detail: 'unterminated GraphQL block string' };
      tokens.push({ kind: 'string', value: '"""' });
      continue;
    }
    if (ch === '"') {
      i++;
      let closed = false;
      while (i < n) {
        if (doc[i] === '\\' && i + 1 < n) {
          i += 2;
          continue;
        }
        if (doc[i] === '"') {
          i++;
          closed = true;
          break;
        }
        if (doc[i] === '\n' || doc[i] === '\r') {
          return { ok: false, detail: 'unterminated GraphQL string literal' };
        }
        i++;
      }
      if (!closed) return { ok: false, detail: 'unterminated GraphQL string literal' };
      tokens.push({ kind: 'string', value: '"' });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < n && /[A-Za-z0-9_]/.test(doc[i]!)) i++;
      tokens.push({ kind: 'name', value: doc.slice(start, i) });
      continue;
    }
    if (/[0-9-]/.test(ch)) {
      i++;
      while (i < n && /[0-9.eE+-]/.test(doc[i]!)) i++;
      tokens.push({ kind: 'string', value: '0' });
      continue;
    }
    tokens.push({ kind: 'punct', value: ch });
    i++;
  }
  return { ok: true, tokens };
}

/**
 * Verify a GraphQL document is a single `mutation` operation whose top-level
 * mutation fields are all present in `MUTATION_TABLE`.
 */
export function assertAllowlistedMutationDocument(
  query: string,
): { ok: true; mutationNames: string[] } | { ok: false; detail: string } {
  const lexed = lexGraphQLForAllowlist(query);
  if (!lexed.ok) return lexed;
  const tokens = lexed.tokens;
  if (tokens.length === 0) return { ok: false, detail: 'empty GraphQL mutation document' };

  let pos = 0;
  const first = tokens[pos++];
  if (!first || first.kind !== 'name' || first.value !== 'mutation') {
    return { ok: false, detail: 'document must start with a single mutation operation' };
  }

  // Optional operation name
  if (tokens[pos]?.kind === 'name') {
    pos++;
  }

  // Optional variable definitions (...)
  if (tokens[pos]?.kind === 'punct' && tokens[pos]!.value === '(') {
    let parenDepth = 1;
    pos++;
    while (pos < tokens.length && parenDepth > 0) {
      if (tokens[pos]!.kind === 'punct' && tokens[pos]!.value === '(') parenDepth++;
      else if (tokens[pos]!.kind === 'punct' && tokens[pos]!.value === ')') parenDepth--;
      pos++;
    }
    if (parenDepth !== 0) return { ok: false, detail: 'unclosed variable definitions' };
  }

  // Optional directives before selection set are refused
  if (tokens[pos]?.kind !== 'punct' || tokens[pos]!.value !== '{') {
    return { ok: false, detail: 'expected mutation selection set "{"' };
  }
  pos++;

  const mutationNames: string[] = [];
  while (pos < tokens.length && !(tokens[pos]!.kind === 'punct' && tokens[pos]!.value === '}')) {
    const ident = tokens[pos++];
    if (!ident || ident.kind !== 'name') {
      return { ok: false, detail: 'expected mutation field name or alias in selection set' };
    }
    let fieldName = ident.value;
    if (tokens[pos]?.kind === 'punct' && tokens[pos]!.value === ':') {
      pos++;
      const actual = tokens[pos++];
      if (!actual || actual.kind !== 'name') {
        return { ok: false, detail: 'expected mutation field name after alias ":"' };
      }
      fieldName = actual.value;
    }
    if (!ALLOWED_MUTATION_NAMES.has(fieldName)) {
      return { ok: false, detail: 'mutation field is not in MUTATION_TABLE' };
    }
    mutationNames.push(fieldName);

    // Skip optional arguments (...)
    if (tokens[pos]?.kind === 'punct' && tokens[pos]!.value === '(') {
      let parenDepth = 1;
      pos++;
      while (pos < tokens.length && parenDepth > 0) {
        if (tokens[pos]!.kind === 'punct' && tokens[pos]!.value === '(') parenDepth++;
        else if (tokens[pos]!.kind === 'punct' && tokens[pos]!.value === ')') parenDepth--;
        pos++;
      }
      if (parenDepth !== 0) return { ok: false, detail: 'unclosed mutation arguments' };
    }

    // Skip nested selection set { ... }
    if (tokens[pos]?.kind === 'punct' && tokens[pos]!.value === '{') {
      let braceDepth = 1;
      pos++;
      while (pos < tokens.length && braceDepth > 0) {
        if (tokens[pos]!.kind === 'punct' && tokens[pos]!.value === '{') braceDepth++;
        else if (tokens[pos]!.kind === 'punct' && tokens[pos]!.value === '}') braceDepth--;
        pos++;
      }
      if (braceDepth !== 0) return { ok: false, detail: 'unclosed payload selection set' };
    }
  }

  if (tokens[pos]?.kind !== 'punct' || tokens[pos]!.value !== '}') {
    return { ok: false, detail: 'unclosed mutation selection set' };
  }
  pos++;

  if (pos !== tokens.length) {
    return { ok: false, detail: 'unexpected trailing tokens after mutation operation' };
  }
  if (mutationNames.length === 0) {
    return { ok: false, detail: 'mutation document contains no mutation fields' };
  }

  return { ok: true, mutationNames };
}

function validateInputForEntry(
  entry: MutationTableEntry,
  input: unknown,
  index: number,
): { ok: true; sanitized: Record<string, unknown> } | { ok: false; detail: string } {
  if (!isPlainObject(input)) {
    return { ok: false, detail: `request[${index}] (${entry.kind}): input must be an object` };
  }

  const sanitized: Record<string, unknown> = {};
  for (const fieldName of Object.keys(input)) {
    if (!Object.hasOwn(entry.inputFields, fieldName)) {
      return {
        ok: false,
        detail: `request[${index}] (${entry.kind}): unexpected input field for ${entry.inputType}`,
      };
    }
  }

  for (const [fieldName, rule] of Object.entries(entry.inputFields)) {
    const val = Object.hasOwn(input, fieldName) ? input[fieldName] : undefined;
    if (val === undefined) {
      if (rule.required) {
        return {
          ok: false,
          detail: `request[${index}] (${entry.kind}): missing required field '${fieldName}' for ${entry.inputType}`,
        };
      }
      continue;
    }

    if (rule.valueType === 'id') {
      if (!isNonEmptyString(val)) {
        return {
          ok: false,
          detail: `request[${index}] (${entry.kind}): field '${fieldName}' must be a non-empty ID string`,
        };
      }
      sanitized[fieldName] = val;
    } else if (rule.valueType === 'string') {
      if (typeof val !== 'string') {
        return {
          ok: false,
          detail: `request[${index}] (${entry.kind}): field '${fieldName}' must be a string`,
        };
      }
      sanitized[fieldName] = val;
    } else if (rule.valueType === 'enum:IssueClosedStateReason') {
      if (
        typeof val !== 'string' ||
        !(ISSUE_CLOSED_STATE_REASONS as readonly string[]).includes(val)
      ) {
        return {
          ok: false,
          detail: `request[${index}] (${entry.kind}): field '${fieldName}' must be a valid IssueClosedStateReason`,
        };
      }
      sanitized[fieldName] = val;
    } else if (rule.valueType === 'ProjectV2FieldValue') {
      if (!isPlainObject(val)) {
        return {
          ok: false,
          detail: `request[${index}] (${entry.kind}): field '${fieldName}' must be a ProjectV2FieldValue object`,
        };
      }
      const keys = Object.keys(val).filter((k) => val[k] !== undefined);
      const allowedNested = new Set(['singleSelectOptionId', 'number']);
      for (const k of keys) {
        if (!allowedNested.has(k)) {
          return {
            ok: false,
            detail: `request[${index}] (${entry.kind}): unexpected ProjectV2FieldValue field`,
          };
        }
      }
      if (keys.length !== 1) {
        return {
          ok: false,
          detail: `request[${index}] (${entry.kind}): ProjectV2FieldValue must specify exactly one of singleSelectOptionId or number`,
        };
      }
      if (keys[0] === 'singleSelectOptionId') {
        if (!isNonEmptyString(val.singleSelectOptionId)) {
          return {
            ok: false,
            detail: `request[${index}] (${entry.kind}): ProjectV2FieldValue.singleSelectOptionId must be a non-empty string`,
          };
        }
        sanitized[fieldName] = { singleSelectOptionId: val.singleSelectOptionId };
      } else {
        if (typeof val.number !== 'number' || !Number.isFinite(val.number)) {
          return {
            ok: false,
            detail: `request[${index}] (${entry.kind}): ProjectV2FieldValue.number must be a finite number`,
          };
        }
        sanitized[fieldName] = { number: val.number };
      }
    }
  }

  if (entry.kind === 'update' && sanitized.title === undefined && sanitized.body === undefined) {
    return {
      ok: false,
      detail: `request[${index}] (update): UpdateIssueInput must specify title and/or body`,
    };
  }

  return { ok: true, sanitized };
}

/**
 * Build one aliased GraphQL mutation document and its typed variables object
 * from an ordered list of mutation requests.
 */
export function buildMutationDocument(
  requests: readonly MutationRequest[],
  options?: { operationName?: string },
): BuildMutationDocumentResult {
  if (requests.length === 0) {
    return { ok: false, code: 'empty_batch', detail: 'mutation batch must contain at least one request' };
  }
  if (requests.length > MAX_MUTATIONS_PER_DOCUMENT) {
    return {
      ok: false,
      code: 'too_many_mutations',
      detail: `mutation batch has ${requests.length} mutations (max ${MAX_MUTATIONS_PER_DOCUMENT})`,
    };
  }

  let createCount = 0;
  for (const req of requests) {
    if (req.kind === 'create') createCount++;
  }
  if (createCount > MAX_CREATES_PER_DOCUMENT) {
    return {
      ok: false,
      code: 'too_many_creates',
      detail: `mutation batch has ${createCount} creates (max ${MAX_CREATES_PER_DOCUMENT})`,
    };
  }

  const rawOpName = options?.operationName ?? 'RoadmapGhApplyBatch';
  const operationName = /^[A-Za-z_][A-Za-z0-9_]*$/.test(rawOpName) ? rawOpName : 'RoadmapGhApplyBatch';

  const seenKeys = new Set<string>();
  const varDecls: string[] = [];
  const fieldLines: string[] = [];
  const variables: Record<string, Record<string, unknown>> = {};
  const aliasToKey: Record<string, string> = {};
  const entries: BuiltMutationEntry[] = [];

  for (let i = 0; i < requests.length; i++) {
    const req = requests[i]!;
    if (!isNonEmptyString(req.key)) {
      return { ok: false, code: 'invalid_key', detail: `request[${i}]: caller key must be a non-empty string` };
    }
    if (seenKeys.has(req.key)) {
      return { ok: false, code: 'duplicate_key', detail: `request[${i}]: duplicate caller key in batch` };
    }
    seenKeys.add(req.key);

    if (!Object.prototype.hasOwnProperty.call(MUTATION_TABLE, req.kind)) {
      return {
        ok: false,
        code: 'unknown_mutation_kind',
        detail: `request[${i}]: unknown mutation kind`,
      };
    }
    const entry = MUTATION_TABLE[req.kind];
    const validated = validateInputForEntry(entry, req.input, i);
    if (!validated.ok) {
      return { ok: false, code: 'invalid_variable_type', detail: validated.detail };
    }

    const alias = `m${i}`;
    const variableName = `input_${i}`;
    varDecls.push(`$${variableName}: ${entry.inputType}!`);
    fieldLines.push(`  ${alias}: ${entry.mutationName}(input: $${variableName}) { ${entry.payloadSelection} }`);
    variables[variableName] = validated.sanitized;
    aliasToKey[alias] = req.key;
    entries.push({
      alias,
      key: req.key,
      kind: req.kind,
      mutationName: entry.mutationName,
      variableName,
    });
  }

  const query = `mutation ${operationName}(${varDecls.join(', ')}) {\n${fieldLines.join('\n')}\n}`;
  const guard = assertAllowlistedMutationDocument(query);
  if (!guard.ok) {
    return { ok: false, code: 'mutation_not_allowlisted', detail: guard.detail };
  }

  return {
    ok: true,
    document: {
      operationName,
      query,
      variables,
      aliasToKey,
      entries,
    },
  };
}

export type RateLimitHeaders = {
  limit: number | null;
  remaining: number | null;
  used: number | null;
  reset: number | null;
  resource: string | null;
};

export type ParsedIncludedResponse = {
  httpStatus: number | null;
  httpStatusLine: string | null;
  headers: Record<string, string>;
  body: string;
  retryAfterSeconds: number | null;
  rateLimit: RateLimitHeaders;
  requestId: string | null;
};

function parseOptionalInt(value: string | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function parseRetryAfterSeconds(value: string | undefined, nowMs: number): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(secs) ? secs : null;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, Math.ceil((dateMs - nowMs) / 1000));
  }
  return null;
}

/**
 * Parse `gh api --include` stdout into HTTP status, headers, rate-limit headers,
 * and response body. Handles proxy/100-continue preamble blocks before the final
 * HTTP response header block.
 */
export function parseIncludedHttpResponse(stdout: string, nowMs = Date.now()): ParsedIncludedResponse {
  let remaining = stdout;
  let body = stdout;
  let httpStatus: number | null = null;
  let httpStatusLine: string | null = null;
  let headers: Record<string, string> = {};

  while (/^HTTP\/\d(?:\.\d)?[ \t]+[1-5]\d{2}\b/.test(remaining)) {
    const sepMatch = /\r?\n\r?\n/.exec(remaining);
    if (!sepMatch) break;
    const headerBlock = remaining.slice(0, sepMatch.index);
    const lines = headerBlock.split(/\r?\n/);
    const statusLine = lines[0]!.trim();
    const statusMatch = /^HTTP\/\d(?:\.\d)?[ \t]+([1-5]\d{2})(?:[ \t]+(.*))?$/.exec(statusLine);
    if (!statusMatch) break;

    const parsedStatus = Number(statusMatch[1]);
    remaining = remaining.slice(sepMatch.index + sepMatch[0].length);
    const proxyPreamble = parsedStatus === 200 && statusMatch[2]?.toLowerCase() === 'connection established';
    if (parsedStatus < 200 || proxyPreamble) continue;

    httpStatus = parsedStatus;
    httpStatusLine = `HTTP ${httpStatus}`;
    const parsedHeaders: Record<string, string> = Object.create(null);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!;
      const colon = line.indexOf(':');
      if (colon > 0) {
        const key = line.slice(0, colon).trim().toLowerCase();
        const val = line.slice(colon + 1).trim();
        parsedHeaders[key] = val;
      }
    }
    headers = parsedHeaders;
    body = remaining;
    break;
  }

  const rateLimit: RateLimitHeaders = {
    limit: parseOptionalInt(headers['x-ratelimit-limit']),
    remaining: parseOptionalInt(headers['x-ratelimit-remaining']),
    used: parseOptionalInt(headers['x-ratelimit-used']),
    reset: parseOptionalInt(headers['x-ratelimit-reset']),
    resource: headers['x-ratelimit-resource'] === 'graphql' ? 'graphql' : null,
  };

  return {
    httpStatus,
    httpStatusLine,
    headers,
    body,
    retryAfterSeconds: parseRetryAfterSeconds(headers['retry-after'], nowMs),
    rateLimit,
    requestId: safeRequestId(headers['x-github-request-id']),
  };
}

/**
 * Read a numeric HTTP status from the final line of gh stderr without
 * returning the reason phrase or other diagnostic text.
 */
function extractHttpStatusFromStderr(stderr: string): number | null {
  const lastLine = stderr.trimEnd().split(/\r?\n/).at(-1) ?? '';
  const status = /\(HTTP ([1-5]\d{2})\)$/.exec(lastLine)
    ?? /^(?:gh: )?HTTP(?:\/\d(?:\.\d)?)? ([1-5]\d{2})(?:[ \t]+[A-Za-z][A-Za-z0-9 -]{0,32})?$/.exec(lastLine);
  return status ? Number(status[1]) : null;
}

const SECONDARY_RATE_LIMIT_MESSAGE =
  /^(?:You have exceeded a secondary rate limit(?:\.?|\. Please wait a few minutes before you try again\.?)|You have triggered an abuse detection mechanism\.?)$/i;
const SECONDARY_RATE_LIMIT_PREFIX =
  /^(?:You have exceeded a secondary rate limit|You have triggered an abuse detection mechanism)\b/i;
const PRIMARY_RATE_LIMIT_MESSAGE = /^API rate limit (?:already )?exceeded(?: for (?:user|installation) ID \d+)?\.?$/i;
const GITHUB_TIMEOUT_MESSAGE = /^Something went wrong while executing your query\b/i;

const SAFE_GRAPHQL_MESSAGE_PATTERNS: readonly RegExp[] = [
  /^API rate limit (?:already )?exceeded\.?$/i,
  SECONDARY_RATE_LIMIT_MESSAGE,
  /^Something went wrong while executing your query\.?$/i,
];

function safeRequestId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  const safe = boundedDiagnostic(id, 81);
  return /^[A-Z0-9]{1,24}(?::[A-Z0-9]{1,24}){1,6}$/.test(id) && id.length <= 80 && safe === id ? id : null;
}

const PRE_EXECUTION_EXTENSION_CODES = new Set([
  'parseError',
  'undefinedField',
  'variableMismatch',
  'argumentLiteralsIncompatible',
  'missingRequiredArguments',
  'unknownArgument',
  'undefinedVariable',
  'variableNotUsed',
  'invalidInputObjectField',
  'GRAPHQL_PARSE_FAILED',
  'GRAPHQL_VALIDATION_FAILED',
]);

const PRE_EXECUTION_MESSAGE_PATTERNS: readonly RegExp[] = [
  /^Parse error on /,
  /^Field '[A-Za-z_][A-Za-z0-9_]*' doesn't exist on type '[A-Za-z_][A-Za-z0-9_]*'$/,
  /^InputObject '[A-Za-z_][A-Za-z0-9_]*' doesn't accept argument '[A-Za-z_][A-Za-z0-9_]*'$/,
  /^Argument '[A-Za-z_][A-Za-z0-9_]*' on InputObject '[A-Za-z_][A-Za-z0-9_]*' is required\.$/,
  /^Variable \$[A-Za-z_][A-Za-z0-9_]* of type [A-Za-z0-9_!\[\]]+ was provided invalid value/,
  /^Variable \$[A-Za-z_][A-Za-z0-9_]* is declared by [A-Za-z_][A-Za-z0-9_]* but not used$/,
  /^Variable \$[A-Za-z_][A-Za-z0-9_]* is not defined$/,
];

type RawGraphQLError = {
  type?: unknown;
  message?: unknown;
  path?: unknown;
  extensions?: unknown;
};

function extractExtensionCode(err: RawGraphQLError): string | null {
  if (!isPlainObject(err.extensions)) return null;
  const code = err.extensions.code;
  if (typeof code === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(code.trim())) {
    return code.trim();
  }
  return null;
}

function sanitizeGraphQLErrorType(rawType: unknown): string | null {
  if (typeof rawType === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(rawType.trim())) {
    return rawType.trim();
  }
  return null;
}

function validGraphQLErrorPath(rawPath: unknown): rawPath is Array<string | number> {
  return Array.isArray(rawPath) && rawPath.length > 0 && rawPath.every((segment) =>
    typeof segment === 'number' ? Number.isSafeInteger(segment) && segment >= 0
      : typeof segment === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(segment));
}

function allowlistedGraphQLMessage(rawMessage: unknown): string | null {
  if (typeof rawMessage !== 'string') return null;
  const trimmed = rawMessage.trim();
  for (const pat of SAFE_GRAPHQL_MESSAGE_PATTERNS) {
    if (pat.test(trimmed)) return trimmed;
  }
  return null;
}

function buildLocalErrorDescription(fields: {
  type: string | null;
  extensionCode: string | null;
  alias: string | null;
  path: Array<string | number>;
  httpStatus: number | null;
}): string {
  const parts: string[] = [];
  if (fields.extensionCode) parts.push(`code=${fields.extensionCode}`);
  if (fields.type) parts.push(`type=${fields.type}`);
  if (fields.alias) parts.push(`alias=${fields.alias}`);
  if (fields.path.length > 0) parts.push(`path=${fields.path.join('.')}`);
  if (fields.httpStatus !== null) parts.push(`http=${fields.httpStatus}`);
  return parts.length > 0 ? `mutation error (${parts.join(', ')})` : 'mutation error';
}

export type RedactedWriteError = {
  type: string | null;
  extensionCode: string | null;
  path: Array<string | number>;
  alias: string | null;
  requestId: string | null;
  message: string;
};

function redactWriteError(
  err: RawGraphQLError,
  alias: string | null,
  requestId: string | null,
  httpStatus: number | null,
): RedactedWriteError {
  const type = sanitizeGraphQLErrorType(err.type);
  const extensionCode = extractExtensionCode(err);
  const path = validGraphQLErrorPath(err.path) ? err.path : [];
  const safeMsg = allowlistedGraphQLMessage(err.message);
  const localDesc = buildLocalErrorDescription({ type, extensionCode, alias, path, httpStatus });
  const message = safeMsg
    ? extensionCode
      ? `${safeMsg} (code=${extensionCode})`
      : safeMsg
    : localDesc;
  return { type, extensionCode, path, alias, requestId, message };
}

function formatWriteBatchDiagnostic(params: {
  operationName: string;
  exitCode: number | null;
  requestId: string | null;
  httpStatusLine: string | null;
  errors?: RedactedWriteError[];
  parseError?: boolean;
  reason?: string;
}): string {
  const safeRequestId =
    params.requestId && /^[A-Za-z0-9:._-]{1,80}$/.test(params.requestId) ? params.requestId : undefined;
  const safeStderr = params.httpStatusLine ? boundedDiagnostic(params.httpStatusLine, 80) : undefined;

  if (params.errors && params.errors.length > 0) {
    return formatRedactedGraphQLError({
      operationName: params.operationName,
      exitCode: params.exitCode,
      stderr: safeStderr,
      envelope: {
        requestId: safeRequestId,
        errors: params.errors.map((e) => ({
          type: e.type ?? undefined,
          path: e.path.length > 0 ? e.path : undefined,
          message: e.message,
        })),
      },
    });
  }

  if (params.parseError) {
    return formatRedactedGraphQLError({
      operationName: params.operationName,
      exitCode: params.exitCode,
      stderr: safeStderr,
      envelope: safeRequestId ? { requestId: safeRequestId } : undefined,
      parseError: true,
    });
  }

  const base = formatRedactedGraphQLError({
    operationName: params.operationName,
    exitCode: params.exitCode,
    stderr: safeStderr,
    envelope: safeRequestId ? { requestId: safeRequestId } : undefined,
  });
  return params.reason ? `${base} (${params.reason})` : base;
}

function isErrorWithoutPath(err: RawGraphQLError): boolean {
  return err.path === undefined || err.path === null || (Array.isArray(err.path) && err.path.length === 0);
}

function isPreExecutionValidationError(err: RawGraphQLError): boolean {
  if (!isErrorWithoutPath(err)) return false;
  const extCode = extractExtensionCode(err);
  if (extCode && PRE_EXECUTION_EXTENSION_CODES.has(extCode)) return true;
  if (typeof err.message === 'string') {
    const trimmed = err.message.trim();
    for (const pat of PRE_EXECUTION_MESSAGE_PATTERNS) {
      if (pat.test(trimmed)) return true;
    }
  }
  return false;
}

export type MutationAliasOutcome =
  | { status: 'done'; alias: string; key: string; evidence: MutationSuccessEvidence }
  | { status: 'failed'; alias: string; key: string; error: RedactedWriteError; diagnostic: string }
  | { status: 'uncertain'; alias: string; key: string; reason: string }
  | { status: 'not_sent'; alias: string; key: string; reason: string };

export type MutationRequestEvidence = {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  errorCode: string | null;
  httpStatus: number | null;
  httpStatusLine: string | null;
  requestId: string | null;
  retryAfterSeconds: number | null;
  rateLimit: RateLimitHeaders;
  rateLimited: boolean;
  rateLimitKind: 'primary' | 'secondary' | null;
  requiredWaitSeconds: number | null;
  diagnostic: string | null;
};

export type MutationSendResult = {
  refused: boolean;
  refusalDetail?: string;
  outcomes: Record<string, MutationAliasOutcome>;
  evidence: MutationRequestEvidence;
};

export type SendMutationOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  nowMs?: number;
};

function makeUniformOutcomes(
  doc: BuiltMutationDocument,
  status: 'uncertain' | 'not_sent',
  reason: string,
): Record<string, MutationAliasOutcome> {
  return Object.fromEntries(doc.entries.map(({ alias, key }) => [key, { status, alias, key, reason }]));
}

/** Require the writable request, its variables, and the response binding to agree. */
function validateForSend(doc: BuiltMutationDocument): BuiltMutationDocument | null {
  if (doc.entries.length > MAX_MUTATIONS_PER_DOCUMENT) return null;
  const rebuilt = buildMutationDocument(doc.entries.map(({ key, kind, variableName }) => ({
    key,
    kind,
    input: doc.variables[variableName] as MutationInputByKind[MutationKind],
  })), { operationName: doc.operationName });
  if (!rebuilt.ok) return null;
  const expected = rebuilt.document;
  if (doc.query !== expected.query ||
      Object.keys(doc.variables).length !== expected.entries.length ||
      Object.keys(doc.aliasToKey).length !== expected.entries.length) return null;
  const exactBinding = expected.entries.every((entry, index) => {
    const original = doc.entries[index]!;
    return entry.alias === original.alias && entry.variableName === original.variableName &&
      entry.mutationName === original.mutationName && doc.aliasToKey[entry.alias] === entry.key;
  });
  return exactBinding ? expected : null;
}

function matchesKnownTarget(evidence: MutationSuccessEvidence, input: Record<string, unknown>): boolean {
  switch (evidence.kind) {
    case 'create':
      return true;
    case 'node':
      return evidence.nodeId === (input.id ?? input.issueId);
    case 'project-item':
      return input.itemId === undefined || evidence.projectItemId === input.itemId;
    case 'blocked-by':
      return evidence.nodeId === input.issueId && evidence.blockingIssueId === input.blockingIssueId;
  }
}

function isSecondaryRateLimit(message: unknown): boolean {
  return typeof message === 'string' && SECONDARY_RATE_LIMIT_PREFIX.test(message.trim());
}

function isPrimaryRateLimit(message: unknown): boolean {
  return typeof message === 'string' && PRIMARY_RATE_LIMIT_MESSAGE.test(message.trim());
}

function isAmbiguousAliasError(error: RawGraphQLError): boolean {
  return (validGraphQLErrorPath(error.path) && error.path.length > 1) ||
    error.type === 'RATE_LIMITED' || error.type === 'INTERNAL' || error.type === 'SERVICE_UNAVAILABLE' ||
    isSecondaryRateLimit(error.message) || isPrimaryRateLimit(error.message) ||
    (typeof error.message === 'string' && GITHUB_TIMEOUT_MESSAGE.test(error.message.trim()));
}

/**
 * Send one built mutation document through an injected GhRunner and classify
 * its response. Rate-limit evidence is independent of whether a write may
 * already have happened. Only a positively identified pre-execution rejection
 * can make the result safe to resend.
 */
export function sendMutationDocument(
  candidate: BuiltMutationDocument,
  runner: GhRunner,
  options?: SendMutationOptions,
): MutationSendResult {
  const evidence: MutationRequestEvidence = {
    exitCode: null, signal: null, errorCode: null, httpStatus: null, httpStatusLine: null,
    requestId: null, retryAfterSeconds: null, rateLimit: {
      limit: null, remaining: null, used: null, reset: null, resource: null,
    },
    rateLimited: false, rateLimitKind: null, requiredWaitSeconds: null, diagnostic: null,
  };

  const doc = validateForSend(candidate);
  if (!doc) {
    const refusalDetail = 'refused a mutation document that did not match its validated batch';
    evidence.diagnostic = refusalDetail;
    return {
      refused: true, refusalDetail, evidence,
      outcomes: makeUniformOutcomes(candidate, 'not_sent', 'invalid_mutation_document'),
    };
  }

  const diagnostic = (details: { errors?: RedactedWriteError[]; parseError?: boolean; reason?: string }) =>
    formatWriteBatchDiagnostic({
      operationName: doc.operationName, exitCode: evidence.exitCode, requestId: evidence.requestId,
      httpStatusLine: evidence.httpStatusLine, ...details,
    });

  const uniform = (
    status: 'uncertain' | 'not_sent',
    reason: string,
    details: Parameters<typeof diagnostic>[0] = { reason },
  ): MutationSendResult => {
    evidence.diagnostic = diagnostic(details);
    return { refused: false, outcomes: makeUniformOutcomes(doc, status, reason), evidence };
  };

  let result: GhRunResult;
  try {
    result = runner([...MUTATION_GH_ARGV], {
      cwd: options?.cwd,
      env: options?.env,
      input: JSON.stringify({ query: doc.query, variables: doc.variables }),
      timeoutMs: options?.timeoutMs ?? MUTATION_TIMEOUT_MS,
    });
  } catch {
    return uniform('uncertain', 'spawn_error');
  }

  const response = parseIncludedHttpResponse(result.stdout, options?.nowMs);
  const httpStatus = response.httpStatus ?? extractHttpStatusFromStderr(result.stderr);
  const retryAfter = response.retryAfterSeconds;
  const positiveRetryAfter = retryAfter !== null && retryAfter > 0 ? retryAfter : null;
  const throttlingSignal = httpStatus === 429 || (httpStatus === 403 && retryAfter !== null);
  const { errorCode = null, signal = null, exitCode } = result;
  Object.assign(evidence, {
    exitCode, errorCode, signal, httpStatus, httpStatusLine: httpStatus === null ? null : 'HTTP ' + httpStatus,
    requestId: response.requestId, rateLimit: response.rateLimit, retryAfterSeconds: response.retryAfterSeconds,
    rateLimited: throttlingSignal, requiredWaitSeconds: throttlingSignal ? positiveRetryAfter : null,
  });

  if (errorCode !== null || signal !== null || exitCode === null) {
    const reason = errorCode === 'ETIMEDOUT' || signal !== null ? 'spawn_timeout_or_signal' : 'spawn_error';
    return uniform('uncertain', reason);
  }
  if (httpStatus !== null && httpStatus >= 500) {
    return uniform('uncertain', 'http_' + httpStatus);
  }

  let envelope: unknown;
  try {
    envelope = JSON.parse(response.body);
  } catch {
    return uniform('uncertain', 'non_json_response', { parseError: true });
  }
  if (!isPlainObject(envelope)) {
    return uniform('uncertain', 'non_object_json', { parseError: true });
  }

  evidence.requestId ??= safeRequestId(envelope.requestId) ??
    (isPlainObject(envelope.extensions) ? safeRequestId(envelope.extensions.requestId) : null);
  if (Object.hasOwn(envelope, 'errors') &&
      (!Array.isArray(envelope.errors) || !envelope.errors.every(isPlainObject))) {
    return uniform('uncertain', 'malformed_graphql_errors');
  }

  const errors: RawGraphQLError[] = Array.isArray(envelope.errors) ? envelope.errors : [];
  const redacted = (error: RawGraphQLError, alias: string | null) =>
    redactWriteError(error, alias, evidence.requestId, httpStatus);
  const secondary = isSecondaryRateLimit(envelope.message) || errors.some((error) => isSecondaryRateLimit(error.message));
  const primary = errors.some((error) => error.type === 'RATE_LIMITED' || isPrimaryRateLimit(error.message)) ||
    ((httpStatus === 403 || httpStatus === 429) && isPrimaryRateLimit(envelope.message));
  if (secondary || primary) {
    evidence.rateLimited = true;
    evidence.rateLimitKind = secondary ? 'secondary' : 'primary';
    evidence.requiredWaitSeconds = positiveRetryAfter ??
      (secondary ? SECONDARY_RATE_LIMIT_MIN_WAIT_SECONDS : null);
  }

  if (!isPlainObject(envelope.data)) {
    const safeErrors = errors.map((error) => redacted(error, null));
    const withErrors = { errors: safeErrors };
    if (!Object.hasOwn(envelope, 'data')) {
      const isRateLimitStatus = response.httpStatus === 403 || response.httpStatus === 429;
      const secondaryRejection = isRateLimitStatus && (
        (errors.length === 0 && isSecondaryRateLimit(envelope.message)) ||
        (errors.length > 0 && errors.every((e) => isErrorWithoutPath(e) && isSecondaryRateLimit(e.message)))
      );
      const typedRateLimitRejection = errors.length > 0 &&
        errors.every((e) => isErrorWithoutPath(e) && e.type === 'RATE_LIMITED');
      if (secondaryRejection || typedRateLimitRejection) {
        return uniform('not_sent', 'rate_limited', safeErrors.length ? withErrors : { reason: 'secondary_rate_limit' });
      }
      if (errors.length > 0 && errors.every(isPreExecutionValidationError)) {
        return uniform('not_sent', 'pre_execution_validation_error', withErrors);
      }
    }
    return uniform('uncertain', 'missing_or_invalid_data', safeErrors.length ? withErrors : undefined);
  }

  const data = envelope.data;
  const unexpectedHttp = httpStatus !== null && (httpStatus < 200 || httpStatus >= 300);
  const throttledHttp = httpStatus === 429 || (httpStatus === 403 && evidence.rateLimited);
  if (errors.length === 0 && (unexpectedHttp || !result.ok || exitCode !== 0)) {
    return uniform('uncertain', 'unexpected_transport_status');
  }

  const errorsByAlias = new Map<string, RawGraphQLError[]>();
  const safeErrors: RedactedWriteError[] = [];
  for (const error of errors) {
    const alias = validGraphQLErrorPath(error.path) ? error.path[0] : null;
    if (typeof alias !== 'string' || !Object.hasOwn(doc.aliasToKey, alias)) {
      return uniform('uncertain', 'unscoped_graphql_error', { errors: errors.map((e) => redacted(e, null)) });
    }
    const scoped = errorsByAlias.get(alias) ?? [];
    scoped.push(error);
    errorsByAlias.set(alias, scoped);
    safeErrors.push(redacted(error, alias));
  }

  const outcomes: Record<string, MutationAliasOutcome> = Object.create(null);
  for (const { key, alias, kind, variableName } of doc.entries) {
    const aliasData = data[alias];
    const hasData = aliasData !== null && aliasData !== undefined;
    const scoped = errorsByAlias.get(alias) ?? [];
    if (scoped.length > 0) {
      // An errored create needs reconciliation. A nested error may have
      // bubbled its null up after the mutation already changed state.
      if (hasData || kind === 'create' || throttledHttp || scoped.some(isAmbiguousAliasError)) {
        outcomes[key] = { status: 'uncertain', alias, key, reason: 'ambiguous_alias_error' };
      } else {
        const safeScopedErrors = scoped.map((error) => redacted(error, alias));
        outcomes[key] = {
          status: 'failed', alias, key, error: safeScopedErrors[0]!,
          diagnostic: diagnostic({ errors: safeScopedErrors }),
        };
      }
      continue;
    }
    const check = MUTATION_TABLE[kind].extractSuccessEvidence(aliasData);
    outcomes[key] = !unexpectedHttp && check.ok && matchesKnownTarget(check.evidence, doc.variables[variableName]!)
      ? { status: 'done', alias, key, evidence: check.evidence }
      : { status: 'uncertain', alias, key, reason: hasData ? 'missing_success_evidence' : 'missing_data_and_error' };
  }
  if (safeErrors.length) evidence.diagnostic = diagnostic({ errors: safeErrors });
  return { refused: false, outcomes, evidence };
}
