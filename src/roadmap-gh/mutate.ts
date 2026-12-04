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
      return { ok: false, detail: `mutation field '${fieldName}' is not in MUTATION_TABLE` };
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
    if (!(fieldName in entry.inputFields)) {
      return {
        ok: false,
        detail: `request[${index}] (${entry.kind}): unexpected input field '${fieldName}' for ${entry.inputType}`,
      };
    }
  }

  for (const [fieldName, rule] of Object.entries(entry.inputFields)) {
    const val = input[fieldName];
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
            detail: `request[${index}] (${entry.kind}): unexpected ProjectV2FieldValue field '${k}'`,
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
  return Number.isFinite(parsed) ? parsed : null;
}

function parseRetryAfterSeconds(value: string | undefined, nowMs: number): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return Number.isFinite(secs) && secs >= 0 ? secs : null;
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
  let httpStatus: number | null = null;
  let httpStatusLine: string | null = null;
  let headers: Record<string, string> = {};

  while (/^HTTP\/\d(?:\.\d)?\s+\d{3}\b/.test(remaining)) {
    const sepMatch = /\r?\n\r?\n/.exec(remaining);
    if (!sepMatch) break;
    const headerBlock = remaining.slice(0, sepMatch.index);
    const lines = headerBlock.split(/\r?\n/);
    const statusLine = lines[0]!.trim();
    const statusMatch = /^HTTP\/\d(?:\.\d)?\s+(\d{3})(?:\s+(.*))?$/.exec(statusLine);
    if (!statusMatch) break;

    httpStatus = Number.parseInt(statusMatch[1]!, 10);
    httpStatusLine = statusLine;
    const parsedHeaders: Record<string, string> = {};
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
    remaining = remaining.slice(sepMatch.index + sepMatch[0].length);
  }

  const rateLimit: RateLimitHeaders = {
    limit: parseOptionalInt(headers['x-ratelimit-limit']),
    remaining: parseOptionalInt(headers['x-ratelimit-remaining']),
    used: parseOptionalInt(headers['x-ratelimit-used']),
    reset: parseOptionalInt(headers['x-ratelimit-reset']),
    resource: headers['x-ratelimit-resource']?.trim() || null,
  };

  return {
    httpStatus,
    httpStatusLine,
    headers,
    body: remaining,
    retryAfterSeconds: parseRetryAfterSeconds(headers['retry-after'], nowMs),
    rateLimit,
    requestId: headers['x-github-request-id']?.trim() || null,
  };
}

/**
 * Extract strictly an HTTP status line (e.g. `HTTP 502` or `HTTP/2.0 502 Bad Gateway`)
 * from `gh` stderr. Never returns arbitrary stderr prose that could echo variable text.
 */
function extractHttpStatusFromStderr(stderr: string): { status: number | null; statusLine: string | null } {
  if (!stderr) return { status: null, statusLine: null };
  for (const rawLine of stderr.split(/\r?\n/)) {
    const line = rawLine.trim();
    const direct = /^(HTTP(?:\/\d(?:\.\d)?)?\s+(\d{3})(?:\s+[A-Za-z][A-Za-z0-9 -]{0,32})?)$/.exec(line);
    if (direct) {
      return { status: Number.parseInt(direct[2]!, 10), statusLine: direct[1]! };
    }
    const parenthesized = /\(HTTP\s+(\d{3})\)/.exec(line);
    if (parenthesized) {
      const code = Number.parseInt(parenthesized[1]!, 10);
      return { status: code, statusLine: `HTTP ${code}` };
    }
  }
  return { status: null, statusLine: null };
}

const SAFE_GRAPHQL_MESSAGE_PATTERNS: readonly RegExp[] = [
  /^API rate limit (?:already )?exceeded(?:\s+for\s+user\s+ID\s+\d+)?\.?$/i,
  /^You have exceeded a secondary rate limit(?:\.\s+Please wait a few minutes before you try again\.?)?$/i,
  /^Something went wrong while executing your query(?:\.\s+This may be the result of a timeout, or it could be a GitHub bug\.(?:\s+Please include [A-F0-9:]+ when reporting this issue\.?)?)?$/i,
  /^Field '[A-Za-z_][A-Za-z0-9_]*' doesn't exist on type '[A-Za-z_][A-Za-z0-9_]*'$/,
  /^InputObject '[A-Za-z_][A-Za-z0-9_]*' doesn't accept argument '[A-Za-z_][A-Za-z0-9_]*'$/,
  /^Argument '[A-Za-z_][A-Za-z0-9_]*' on InputObject '[A-Za-z_][A-Za-z0-9_]*' is required\.$/,
  /^Variable \$[A-Za-z_][A-Za-z0-9_]* is declared by [A-Za-z_][A-Za-z0-9_]* but not used$/,
  /^Variable \$[A-Za-z_][A-Za-z0-9_]* is not defined$/,
  /^Could not resolve to a (?:Repository|Issue|ProjectV2|ProjectV2Item|ProjectV2Field) with the (?:node id|number of) '[A-Za-z0-9_:-]+'\.?$/,
];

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

function sanitizeGraphQLErrorPath(rawPath: unknown): Array<string | number> {
  if (!Array.isArray(rawPath)) return [];
  const clean: Array<string | number> = [];
  for (const seg of rawPath) {
    if (typeof seg === 'number' && Number.isInteger(seg) && seg >= 0) {
      clean.push(seg);
    } else if (typeof seg === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(seg)) {
      clean.push(seg);
    }
  }
  return clean;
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
  const path = sanitizeGraphQLErrorPath(err.path);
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
  const outcomes: Record<string, MutationAliasOutcome> = {};
  for (const entry of doc.entries) {
    outcomes[entry.key] = { status, alias: entry.alias, key: entry.key, reason };
  }
  return outcomes;
}

/**
 * Send one built mutation document through an injected `GhRunner`, parse its
 * `--include` headers and GraphQL response, and classify each operation into
 * `done`, `failed`, `uncertain`, or `not_sent`.
 */
export function sendMutationDocument(
  doc: BuiltMutationDocument,
  runner: GhRunner,
  options?: SendMutationOptions,
): MutationSendResult {
  const emptyRateLimit: RateLimitHeaders = {
    limit: null,
    remaining: null,
    used: null,
    reset: null,
    resource: null,
  };

  const guard = assertAllowlistedMutationDocument(doc.query);
  if (!guard.ok) {
    const refusalDetail = `refused non-allowlisted mutation document: ${guard.detail}`;
    return {
      refused: true,
      refusalDetail,
      outcomes: makeUniformOutcomes(doc, 'not_sent', 'mutation_not_allowlisted'),
      evidence: {
        exitCode: null,
        signal: null,
        errorCode: null,
        httpStatus: null,
        httpStatusLine: null,
        requestId: null,
        retryAfterSeconds: null,
        rateLimit: emptyRateLimit,
        rateLimited: false,
        rateLimitKind: null,
        requiredWaitSeconds: null,
        diagnostic: refusalDetail,
      },
    };
  }

  const requestBody = JSON.stringify({ query: doc.query, variables: doc.variables });
  const res: GhRunResult = runner([...MUTATION_GH_ARGV], {
    cwd: options?.cwd,
    env: options?.env,
    input: requestBody,
    timeoutMs: options?.timeoutMs ?? MUTATION_TIMEOUT_MS,
  });

  const signal = res.signal ?? null;
  const errorCode = res.errorCode ?? null;
  const stderrHttp = extractHttpStatusFromStderr(res.stderr);

  // Spawn timeout, signal kill, or spawn error -> uncertain regardless of stderr text.
  if (errorCode === 'ETIMEDOUT' || signal !== null || (!res.ok && res.exitCode === null)) {
    const reason = errorCode === 'ETIMEDOUT' || signal !== null ? 'spawn_timeout_or_signal' : 'spawn_error';
    const diagnostic = formatWriteBatchDiagnostic({
      operationName: doc.operationName,
      exitCode: res.exitCode,
      requestId: null,
      httpStatusLine: stderrHttp.statusLine,
      reason: `${reason}${errorCode ? ` errorCode=${errorCode}` : ''}${signal ? ` signal=${signal}` : ''}`,
    });
    return {
      refused: false,
      outcomes: makeUniformOutcomes(doc, 'uncertain', reason),
      evidence: {
        exitCode: res.exitCode,
        signal,
        errorCode,
        httpStatus: stderrHttp.status,
        httpStatusLine: stderrHttp.statusLine,
        requestId: null,
        retryAfterSeconds: null,
        rateLimit: emptyRateLimit,
        rateLimited: false,
        rateLimitKind: null,
        requiredWaitSeconds: null,
        diagnostic,
      },
    };
  }

  const parsedHttp = parseIncludedHttpResponse(res.stdout, options?.nowMs ?? Date.now());
  const httpStatus = parsedHttp.httpStatus ?? stderrHttp.status;
  const httpStatusLine = parsedHttp.httpStatusLine ?? stderrHttp.statusLine;

  // Any 5xx (including GitHub's HTTP 502 timeout body) is always uncertain, never not_sent.
  if (httpStatus !== null && httpStatus >= 500) {
    const diagnostic = formatWriteBatchDiagnostic({
      operationName: doc.operationName,
      exitCode: res.exitCode,
      requestId: parsedHttp.requestId,
      httpStatusLine,
      reason: `http_${httpStatus}`,
    });
    return {
      refused: false,
      outcomes: makeUniformOutcomes(doc, 'uncertain', `http_${httpStatus}`),
      evidence: {
        exitCode: res.exitCode,
        signal,
        errorCode,
        httpStatus,
        httpStatusLine,
        requestId: parsedHttp.requestId,
        retryAfterSeconds: parsedHttp.retryAfterSeconds,
        rateLimit: parsedHttp.rateLimit,
        rateLimited: false,
        rateLimitKind: null,
        requiredWaitSeconds: null,
        diagnostic,
      },
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(parsedHttp.body);
  } catch {
    const diagnostic = formatWriteBatchDiagnostic({
      operationName: doc.operationName,
      exitCode: res.exitCode,
      requestId: parsedHttp.requestId,
      httpStatusLine,
      parseError: true,
    });
    return {
      refused: false,
      outcomes: makeUniformOutcomes(doc, 'uncertain', 'non_json_response'),
      evidence: {
        exitCode: res.exitCode,
        signal,
        errorCode,
        httpStatus,
        httpStatusLine,
        requestId: parsedHttp.requestId,
        retryAfterSeconds: parsedHttp.retryAfterSeconds,
        rateLimit: parsedHttp.rateLimit,
        rateLimited: false,
        rateLimitKind: null,
        requiredWaitSeconds: null,
        diagnostic,
      },
    };
  }

  if (!isPlainObject(parsedJson)) {
    const diagnostic = formatWriteBatchDiagnostic({
      operationName: doc.operationName,
      exitCode: res.exitCode,
      requestId: parsedHttp.requestId,
      httpStatusLine,
      parseError: true,
    });
    return {
      refused: false,
      outcomes: makeUniformOutcomes(doc, 'uncertain', 'non_object_json'),
      evidence: {
        exitCode: res.exitCode,
        signal,
        errorCode,
        httpStatus,
        httpStatusLine,
        requestId: parsedHttp.requestId,
        retryAfterSeconds: parsedHttp.retryAfterSeconds,
        rateLimit: parsedHttp.rateLimit,
        rateLimited: false,
        rateLimitKind: null,
        requiredWaitSeconds: null,
        diagnostic,
      },
    };
  }

  const envelopeRequestId =
    typeof parsedJson.requestId === 'string' && parsedJson.requestId.trim() !== ''
      ? parsedJson.requestId.trim()
      : isPlainObject(parsedJson.extensions) &&
          typeof parsedJson.extensions.requestId === 'string' &&
          parsedJson.extensions.requestId.trim() !== ''
        ? parsedJson.extensions.requestId.trim()
        : parsedHttp.requestId;

  const hasDataKey = Object.prototype.hasOwnProperty.call(parsedJson, 'data');

  // REST-shaped secondary-limit or primary-limit 403/429 with no data key -> not_sent + rate_limited.
  if ((httpStatus === 403 || httpStatus === 429) && !hasDataKey) {
    const rawMessage = typeof parsedJson.message === 'string' ? parsedJson.message : '';
    const isSecondary = /secondary rate limit|abuse detection/i.test(rawMessage);
    const isPrimaryRest =
      !isSecondary &&
      (/API rate limit exceeded|rate limit/i.test(rawMessage) ||
        (httpStatus === 429 && parsedHttp.retryAfterSeconds !== null) ||
        parsedHttp.rateLimit.remaining === 0);

    if (isSecondary || isPrimaryRest) {
      const rateLimitKind: 'primary' | 'secondary' = isSecondary ? 'secondary' : 'primary';
      const requiredWaitSeconds =
        parsedHttp.retryAfterSeconds !== null && parsedHttp.retryAfterSeconds > 0
          ? parsedHttp.retryAfterSeconds
          : isSecondary
            ? SECONDARY_RATE_LIMIT_MIN_WAIT_SECONDS
            : null;
      const diagnostic = formatWriteBatchDiagnostic({
        operationName: doc.operationName,
        exitCode: res.exitCode,
        requestId: envelopeRequestId,
        httpStatusLine,
        reason: isSecondary ? 'secondary_rate_limit' : 'primary_rate_limit',
      });
      return {
        refused: false,
        outcomes: makeUniformOutcomes(doc, 'not_sent', 'rate_limited'),
        evidence: {
          exitCode: res.exitCode,
          signal,
          errorCode,
          httpStatus,
          httpStatusLine,
          requestId: envelopeRequestId,
          retryAfterSeconds: parsedHttp.retryAfterSeconds,
          rateLimit: parsedHttp.rateLimit,
          rateLimited: true,
          rateLimitKind,
          requiredWaitSeconds,
          diagnostic,
        },
      };
    }
  }

  const rawErrors: RawGraphQLError[] = Array.isArray(parsedJson.errors)
    ? parsedJson.errors.filter((e): e is RawGraphQLError => isPlainObject(e))
    : [];

  // No usable `data` object (absent, null, string, array, etc.)
  if (!isPlainObject(parsedJson.data)) {
    // Only positively recognized pre-execution rejections with NO `data` key give `not_sent`.
    if (!hasDataKey && rawErrors.length > 0 && rawErrors.every(isErrorWithoutPath)) {
      const isPrimaryGraphQLRateLimit = rawErrors.some((e) => sanitizeGraphQLErrorType(e.type) === 'RATE_LIMITED');
      if (isPrimaryGraphQLRateLimit) {
        const redactedErrors = rawErrors.map((e) => redactWriteError(e, null, envelopeRequestId, httpStatus));
        const diagnostic = formatWriteBatchDiagnostic({
          operationName: doc.operationName,
          exitCode: res.exitCode,
          requestId: envelopeRequestId,
          httpStatusLine,
          errors: redactedErrors,
        });
        const requiredWaitSeconds =
          parsedHttp.retryAfterSeconds !== null && parsedHttp.retryAfterSeconds > 0
            ? parsedHttp.retryAfterSeconds
            : null;
        return {
          refused: false,
          outcomes: makeUniformOutcomes(doc, 'not_sent', 'rate_limited'),
          evidence: {
            exitCode: res.exitCode,
            signal,
            errorCode,
            httpStatus,
            httpStatusLine,
            requestId: envelopeRequestId,
            retryAfterSeconds: parsedHttp.retryAfterSeconds,
            rateLimit: parsedHttp.rateLimit,
            rateLimited: true,
            rateLimitKind: 'primary',
            requiredWaitSeconds,
            diagnostic,
          },
        };
      }

      if (rawErrors.every(isPreExecutionValidationError)) {
        const redactedErrors = rawErrors.map((e) => redactWriteError(e, null, envelopeRequestId, httpStatus));
        const diagnostic = formatWriteBatchDiagnostic({
          operationName: doc.operationName,
          exitCode: res.exitCode,
          requestId: envelopeRequestId,
          httpStatusLine,
          errors: redactedErrors,
        });
        return {
          refused: false,
          outcomes: makeUniformOutcomes(doc, 'not_sent', 'pre_execution_validation_error'),
          evidence: {
            exitCode: res.exitCode,
            signal,
            errorCode,
            httpStatus,
            httpStatusLine,
            requestId: envelopeRequestId,
            retryAfterSeconds: parsedHttp.retryAfterSeconds,
            rateLimit: parsedHttp.rateLimit,
            rateLimited: false,
            rateLimitKind: null,
            requiredWaitSeconds: null,
            diagnostic,
          },
        };
      }
    }

    // Any other non-object data (data: null, absent, string, non-GraphQL JSON, etc.) -> uncertain.
    const redactedErrors = rawErrors.map((e) => redactWriteError(e, null, envelopeRequestId, httpStatus));
    const diagnostic = formatWriteBatchDiagnostic({
      operationName: doc.operationName,
      exitCode: res.exitCode,
      requestId: envelopeRequestId,
      httpStatusLine,
      errors: redactedErrors.length > 0 ? redactedErrors : undefined,
      reason: redactedErrors.length === 0 ? 'missing_or_invalid_data' : undefined,
    });
    return {
      refused: false,
      outcomes: makeUniformOutcomes(doc, 'uncertain', 'missing_or_invalid_data'),
      evidence: {
        exitCode: res.exitCode,
        signal,
        errorCode,
        httpStatus,
        httpStatusLine,
        requestId: envelopeRequestId,
        retryAfterSeconds: parsedHttp.retryAfterSeconds,
        rateLimit: parsedHttp.rateLimit,
        rateLimited: false,
        rateLimitKind: null,
        requiredWaitSeconds: null,
        diagnostic,
      },
    };
  }

  // `data` is a plain object. Group errors by alias; any error without a known alias path
  // makes the whole batch uncertain.
  const aliasSet = new Set(doc.entries.map((e) => e.alias));
  const errorsByAlias = new Map<string, RedactedWriteError[]>();
  const allRedactedErrors: RedactedWriteError[] = [];

  for (const err of rawErrors) {
    const cleanPath = sanitizeGraphQLErrorPath(err.path);
    const aliasSeg = typeof cleanPath[0] === 'string' && aliasSet.has(cleanPath[0]) ? cleanPath[0] : null;
    const redacted = redactWriteError(err, aliasSeg, envelopeRequestId, httpStatus);
    allRedactedErrors.push(redacted);
    if (aliasSeg === null) {
      const diagnostic = formatWriteBatchDiagnostic({
        operationName: doc.operationName,
        exitCode: res.exitCode,
        requestId: envelopeRequestId,
        httpStatusLine,
        errors: allRedactedErrors,
      });
      return {
        refused: false,
        outcomes: makeUniformOutcomes(doc, 'uncertain', 'unscoped_graphql_error'),
        evidence: {
          exitCode: res.exitCode,
          signal,
          errorCode,
          httpStatus,
          httpStatusLine,
          requestId: envelopeRequestId,
          retryAfterSeconds: parsedHttp.retryAfterSeconds,
          rateLimit: parsedHttp.rateLimit,
          rateLimited: false,
          rateLimitKind: null,
          requiredWaitSeconds: null,
          diagnostic,
        },
      };
    }
    const list = errorsByAlias.get(aliasSeg) ?? [];
    list.push(redacted);
    errorsByAlias.set(aliasSeg, list);
  }

  const dataObj = parsedJson.data;
  const outcomes: Record<string, MutationAliasOutcome> = {};

  for (const entry of doc.entries) {
    const aliasData = dataObj[entry.alias];
    const hasData = aliasData !== null && aliasData !== undefined;
    const aliasErrors = errorsByAlias.get(entry.alias) ?? [];

    if (hasData && aliasErrors.length > 0) {
      outcomes[entry.key] = {
        status: 'uncertain',
        alias: entry.alias,
        key: entry.key,
        reason: 'data_with_nested_error',
      };
      continue;
    }

    if (hasData && aliasErrors.length === 0) {
      const tableEntry = MUTATION_TABLE[entry.kind];
      const check = tableEntry.extractSuccessEvidence(aliasData);
      if (check.ok) {
        outcomes[entry.key] = {
          status: 'done',
          alias: entry.alias,
          key: entry.key,
          evidence: check.evidence,
        };
      } else {
        outcomes[entry.key] = {
          status: 'uncertain',
          alias: entry.alias,
          key: entry.key,
          reason: 'missing_success_evidence',
        };
      }
      continue;
    }

    if (!hasData && aliasErrors.length > 0) {
      const primaryError = aliasErrors[0]!;
      const diagnostic = formatWriteBatchDiagnostic({
        operationName: doc.operationName,
        exitCode: res.exitCode,
        requestId: envelopeRequestId,
        httpStatusLine,
        errors: aliasErrors,
      });
      outcomes[entry.key] = {
        status: 'failed',
        alias: entry.alias,
        key: entry.key,
        error: primaryError,
        diagnostic,
      };
      continue;
    }

    outcomes[entry.key] = {
      status: 'uncertain',
      alias: entry.alias,
      key: entry.key,
      reason: 'missing_data_and_error',
    };
  }

  const batchDiagnostic =
    allRedactedErrors.length > 0
      ? formatWriteBatchDiagnostic({
          operationName: doc.operationName,
          exitCode: res.exitCode,
          requestId: envelopeRequestId,
          httpStatusLine,
          errors: allRedactedErrors,
        })
      : null;

  return {
    refused: false,
    outcomes,
    evidence: {
      exitCode: res.exitCode,
      signal,
      errorCode,
      httpStatus,
      httpStatusLine,
      requestId: envelopeRequestId,
      retryAfterSeconds: parsedHttp.retryAfterSeconds,
      rateLimit: parsedHttp.rateLimit,
      rateLimited: false,
      rateLimitKind: null,
      requiredWaitSeconds: null,
      diagnostic: batchDiagnostic,
    },
  };
}
