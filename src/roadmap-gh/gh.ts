/**
 * gh.ts — subprocess-isolated, strictly read-only GitHub gateway for `bin/roadmap-gh`.
 *
 * Every GitHub read goes through the `gh` CLI using the user's own authentication
 * via explicit argv arrays (never shell strings, never `--show-token`, never reading
 * `~/.config/gh/hosts.yml`, `.env`, or any token/credential file).
 */

import { spawnSync } from 'node:child_process';
import { isValidRepoSlug } from './config.ts';

export type GhRunOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
};

export type GhRunResult = {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
};

export type GhRunner = (args: string[], options?: GhRunOptions) => GhRunResult;
export type GitRunner = (args: string[], cwd: string, env?: NodeJS.ProcessEnv) => GhRunResult;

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
  viewerLogin: string | null;
  projects: RemoteProjectSummary[];
  selectedProject: RemoteProjectSummary | null;
  issues: RemoteIssue[];
  pagesFetched: number;
  truncatedPagination: boolean;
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

export const defaultGhRunner: GhRunner = (args, options) => {
  const result = spawnSync('gh', args, {
    encoding: 'utf8',
    env: options?.env ?? process.env,
    cwd: options?.cwd,
    timeout: 30_000,
    maxBuffer: 32 * 1024 * 1024,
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

export const defaultGitRunner: GitRunner = (args, cwd, env) => {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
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
export function checkGhVersion(runner: GhRunner = defaultGhRunner): GhVersionResult {
  const res = runner(['--version']);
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

/**
 * Check `gh auth status` without ever passing `--show-token`.
 * Parses account login and token scopes conservatively without leaking secrets.
 */
export function checkGhAuth(runner: GhRunner = defaultGhRunner): GhAuthResult {
  const res = runner(['auth', 'status']);
  if (!res.ok) {
    if (looksLikeMissingBinary(res)) {
      return {
        ok: false,
        code: 'gh_missing',
        detail: 'gh CLI is not installed or not on PATH.',
        fix: 'Install the GitHub CLI and run `gh auth login`.',
      };
    }
    return {
      ok: false,
      code: 'gh_auth_failed',
      detail: `gh auth status failed (exit ${res.exitCode}): ${(res.stderr || res.stdout).trim().split('\n')[0] ?? 'not logged in'}`,
      fix: 'Authenticate with `gh auth login` (and grant `read:project` scope via `gh auth refresh -s read:project` if needed).',
    };
  }

  const combined = `${res.stdout}\n${res.stderr}`;
  const accountMatch = /Logged in to [^\s]+ account ([^\s(]+)/i.exec(combined)
    ?? /Logged in to [^\s]+ as ([^\s(]+)/i.exec(combined);
  const scopesMatch = /Token scopes:\s*(.+)/i.exec(combined);
  const scopes = scopesMatch
    ? scopesMatch[1]!
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
    : [];

  return {
    ok: true,
    loggedIn: true,
    account: accountMatch ? accountMatch[1]! : null,
    scopes,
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
    const httpsOrSsh = /^(?:https?|ssh):\/\/(?:[^@/\s]+\x40)?github\.com[:/](.+)$/i.exec(trimmed);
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

/** Detect the GitHub `owner/repo` from `git -C <repoRoot> remote get-url origin`. */
export function detectRepoFromGit(
  repoRoot: string,
  gitRunner: GitRunner = defaultGitRunner,
): DetectRepoResult {
  const res = gitRunner(['-C', repoRoot, 'remote', 'get-url', 'origin'], repoRoot);
  if (!res.ok) {
    return {
      ok: false,
      code: 'repo_undetected',
      detail: `Could not read git origin remote in ${repoRoot}: ${res.stderr.trim() || 'no origin remote'}`,
      fix: 'Pass --repo owner/repo explicitly or configure a GitHub `origin` remote.',
    };
  }
  const remoteUrl = res.stdout.trim();
  const parsed = parseGitHubRemote(remoteUrl);
  if (parsed === null) {
    return {
      ok: false,
      code: 'invalid_repo',
      detail: `Origin remote "${remoteUrl}" is not a recognized GitHub owner/repo URL.`,
      fix: 'Pass --repo owner/repo explicitly.',
    };
  }
  return { ok: true, repo: parsed, remoteUrl };
}

/**
 * Verify a GraphQL document is strictly read-only:
 * - starts with `query ` (after stripping leading comments/whitespace)
 * - contains no top-level `mutation` or `subscription` operation.
 */
export function assertReadOnlyGraphQL(query: string): { ok: true } | { ok: false; detail: string } {
  // Strip GraphQL comments (# ... to EOL) and string literals before scanning top-level keywords.
  const withoutStringsAndComments = query
    .replace(/"""[\s\S]*?"""/g, '""')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/#[^\n]*/g, '');

  const trimmed = withoutStringsAndComments.trimStart();
  if (!/^query(?:\s|$|[({])/.test(trimmed)) {
    return {
      ok: false,
      detail: 'GraphQL document must start with a read-only `query` operation.',
    };
  }

  // Scan top-level (brace depth 0) tokens for `mutation` or `subscription`.
  let depth = 0;
  let token = '';
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (ch === '{') {
      if (depth === 0 && (token === 'mutation' || token === 'subscription')) {
        return { ok: false, detail: `Refusing non-read-only GraphQL operation "${token}".` };
      }
      token = '';
      depth++;
    } else if (ch === '}') {
      token = '';
      if (depth > 0) depth--;
    } else if (depth === 0) {
      if (/[A-Za-z_]/.test(ch) || (token !== '' && /[A-Za-z0-9_]/.test(ch))) {
        token += ch;
      } else {
        if (token === 'mutation' || token === 'subscription') {
          return { ok: false, detail: `Refusing non-read-only GraphQL operation "${token}".` };
        }
        token = '';
      }
    }
  }
  if (depth === 0 && (token === 'mutation' || token === 'subscription')) {
    return { ok: false, detail: `Refusing non-read-only GraphQL operation "${token}".` };
  }

  return { ok: true };
}

/**
 * Execute a read-only GraphQL query via `gh api graphql`.
 * Asserts the query is read-only before spawning `gh`.
 */
export function runGraphQLRead<T>(
  runner: GhRunner,
  query: string,
  variables: Record<string, string | number | boolean | null | undefined> = {},
  options?: GhRunOptions,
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

  const args: string[] = ['api', 'graphql', '-f', `query=${query}`];
  for (const [key, value] of Object.entries(variables)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'number' || typeof value === 'boolean') {
      args.push('-F', `${key}=${String(value)}`);
    } else {
      args.push('-f', `${key}=${value}`);
    }
  }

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
    return {
      ok: false,
      code: 'gh_failed',
      detail: `gh api graphql failed (exit ${res.exitCode}): ${res.stderr.trim() || res.stdout.trim() || 'unknown error'}`,
      fix: 'Check `gh auth status` and ensure your account has access to the repository and Project (with `read:project` scope).',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(res.stdout);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      code: 'invalid_graphql_response',
      detail: `Invalid JSON from gh api graphql: ${message}`,
      fix: 'Verify `gh api graphql` returns valid JSON output.',
    };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      code: 'invalid_graphql_response',
      detail: 'GraphQL response root was not a JSON object.',
      fix: 'Verify `gh api graphql` returns a standard GraphQL response object.',
    };
  }

  const envelope = parsed as { data?: T; errors?: Array<{ message?: string }> };
  if (Array.isArray(envelope.errors) && envelope.errors.length > 0) {
    const messages = envelope.errors
      .map((e) => (typeof e?.message === 'string' ? e.message : JSON.stringify(e)))
      .join('; ');
    return {
      ok: false,
      code: 'graphql_error',
      detail: `GitHub GraphQL returned errors: ${messages}`,
      fix: 'Check repository/project permissions (`read:project` scope) and verify the repository and project number.',
    };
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
    projectsV2(first: 20) {
      nodes {
        ${PROJECT_METADATA_FIELDS}
      }
    }
  }
}`;

const QUERY_REPO_PROJECT_BY_NUMBER = `query RoadmapGhRepoProjectByNumber($owner: String!, $name: String!, $projectNumber: Int!) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    projectV2(number: $projectNumber) {
      ${PROJECT_METADATA_FIELDS}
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
          fieldValues(first: 20) {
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
              author { login }
              blockedBy(first: 50) {
                nodes {
                  id
                  number
                  state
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
  author?: { login?: string | null } | null;
  blockedBy?: {
    nodes?: Array<{ id?: string; number?: number; state?: string } | null>;
  } | null;
};

type RawProjectItemNode = {
  id: string;
  fieldValues?: {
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

function normalizeIssue(
  raw: RawIssueNode,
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
      author { login }
      blockedBy(first: 50) {
        nodes {
          id
          number
          state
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

  if (params.projectNumber !== undefined) {
    type ProjectByNumData = {
      viewer?: { login?: string | null } | null;
      repository?: { projectV2?: RawProjectNode | null } | null;
    };
    const metaRes = runGraphQLRead<ProjectByNumData>(
      runner,
      QUERY_REPO_PROJECT_BY_NUMBER,
      { owner: params.owner, name: params.name, projectNumber: params.projectNumber },
      options,
    );
    if (!metaRes.ok) return metaRes;
    viewerLogin = typeof metaRes.data.viewer?.login === 'string' ? metaRes.data.viewer.login : null;
    const rawProject = metaRes.data.repository?.projectV2;
    if (!rawProject) {
      return {
        ok: false,
        code: 'project_not_found',
        detail: `Project #${params.projectNumber} was not found on ${repo.slug}.`,
        fix: 'Verify the --project number and ensure the Project is linked to the repository.',
      };
    }
    projects = [normalizeProject(rawProject)];
  } else {
    type ProjectsData = {
      viewer?: { login?: string | null } | null;
      repository?: { projectsV2?: { nodes?: Array<RawProjectNode | null> } | null } | null;
    };
    const metaRes = runGraphQLRead<ProjectsData>(
      runner,
      QUERY_REPO_PROJECTS,
      { owner: params.owner, name: params.name },
      options,
    );
    if (!metaRes.ok) return metaRes;
    viewerLogin = typeof metaRes.data.viewer?.login === 'string' ? metaRes.data.viewer.login : null;
    const rawNodes = metaRes.data.repository?.projectsV2?.nodes ?? [];
    projects = rawNodes
      .filter((p): p is RawProjectNode => p !== null && typeof p?.id === 'string')
      .map(normalizeProject);
  }

  const openProjects = projects.filter((p) => !p.closed);
  const selectedProject =
    params.projectNumber !== undefined
      ? projects[0] ?? null
      : openProjects.length === 1
        ? openProjects[0]!
        : projects.length === 1
          ? projects[0]!
          : null;

  const issuesByNumber = new Map<number, RemoteIssue>();
  let pagesFetched = 0;
  let truncatedPagination = false;

  if (selectedProject !== null) {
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
      for (const itemNode of itemsConn?.nodes ?? []) {
        if (!itemNode || !itemNode.content || typeof (itemNode.content as RawIssueNode).number !== 'number') {
          continue;
        }
        const issueRaw = itemNode.content as RawIssueNode;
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

        const normalized = normalizeIssue(issueRaw, {
          projectItemId: itemNode.id,
          groupOptionId,
          groupOptionName,
          seq,
          groupFieldCreator,
          seqFieldCreator,
        });
        issuesByNumber.set(normalized.number, normalized);
      }

      const hasNext = Boolean(itemsConn?.pageInfo?.hasNextPage);
      const nextCursor = itemsConn?.pageInfo?.endCursor ?? null;
      if (!hasNext || !nextCursor) break;
      if (pagesFetched >= MAX_PROJECT_PAGES) {
        truncatedPagination = true;
        break;
      }
      cursor = nextCursor;
    }
  }

  // Fetch any mapped issues not already returned via Project items, in chunks of 50 aliases.
  const missingNumbers = [...new Set(params.mappedIssueNumbers ?? [])]
    .filter((n) => Number.isInteger(n) && n > 0 && !issuesByNumber.has(n))
    .sort((a, b) => a - b);

  for (let offset = 0; offset < missingNumbers.length; offset += ISSUE_ALIAS_CHUNK_SIZE) {
    const chunk = missingNumbers.slice(offset, offset + ISSUE_ALIAS_CHUNK_SIZE);
    const query = buildMappedIssuesQuery(chunk);
    type ChunkData = {
      repository?: Record<string, RawIssueNode | null> | null;
    };
    const chunkRes = runGraphQLRead<ChunkData>(
      runner,
      query,
      { owner: params.owner, name: params.name },
      options,
    );
    if (!chunkRes.ok) return chunkRes;

    const repoObj = chunkRes.data.repository ?? {};
    for (const rawIssue of Object.values(repoObj)) {
      if (!rawIssue || typeof rawIssue.number !== 'number') continue;
      if (!issuesByNumber.has(rawIssue.number)) {
        issuesByNumber.set(rawIssue.number, normalizeIssue(rawIssue));
      }
    }
  }

  const issues = [...issuesByNumber.values()].sort((a, b) => a.number - b.number);

  return {
    ok: true,
    state: {
      repo,
      viewerLogin,
      projects,
      selectedProject,
      issues,
      pagesFetched,
      truncatedPagination,
    },
  };
}
