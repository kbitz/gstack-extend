import { afterAll, describe, expect, test } from 'bun:test';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { findPersonalIdentifiers } from './helpers/personal-identifiers.ts';
import { parseRoadmap } from '../src/audit/parsers/roadmap.ts';
import {
  applyLockKey,
  DEFAULT_PLAN_BACKEND,
  ID_MAP_SCHEMA,
  isValidRepoSlug,
  PLAN_BACKENDS,
  planBackendForRepo,
  prepareIdMapWrite,
  readIdMap,
  readPlanBackend,
  resolveApplyLockPaths,
  resolveApplyStateRoot,
  resolveDefaultStagingRawPath,
  resolveRepoRoot,
  resolveStagingDir,
  serializeIdMap,
  writeIdMap,
  type SyncIdMap,
} from '../src/roadmap-gh/config.ts';
import { BACKEND_SCHEMA, helpText, READ_ONLY_SUBCOMMANDS, runCli } from '../src/roadmap-gh/cli.ts';
import { DOCTOR_SCHEMA, runDoctor } from '../src/roadmap-gh/doctor.ts';
import {
  assertReadOnlyGraphQL,
  checkGhAuth,
  checkMapIgnored,
  defaultGhRunner,
  defaultGitRunner,
  detectRepoFromGit,
  discoverTrustedIssues,
  extractGraphQLOperationName,
  fetchRemotePlanState,
  formatRedactedGraphQLError,
  missingWriteScopes,
  parseGitHubRemote,
  readPathScopeFix,
  readPlanSource,
  renderCommand,
  runGraphQLRead,
  scopeFix,
  tokenEnvVarName,
  verifyFiledPointers,
  type GhRunner,
  type GhRunResult,
  type GitRunner,
} from '../src/roadmap-gh/gh.ts';
import {
  assertSafeStagingPath,
  canonicalJson,
  computeGitBlobId,
  computePlanDiff,
  computePlanPacing,
  computeSnapshotFingerprint,
  extractWorkItemMarker,
  filterPlanMembers,
  formatWorkItemMarker,
  loadFilesPlan,
  MAX_ALIASES_PER_HOUR,
  MAX_ALIASES_PER_MINUTE,
  MAX_CREATES_PER_DOCUMENT,
  MAX_MUTATIONS_PER_DOCUMENT,
  MIN_DOCUMENT_SPACING_SECONDS,
  operationIdentity,
  resolveTrustedLogins,
  type FilesPlan,
  type PlanDiff,
  PLAN_SCHEMA,
  renderStagedRoadmap,
  SNAPSHOT_SCHEMA,
  UnsafeStagingDirError,
  writeStagingFiles,
  type RemotePlanSnapshot,
} from '../src/roadmap-gh/model.ts';
import {
  ALLOWED_MUTATION_NAMES,
  assertAllowlistedMutationDocument,
  buildMutationDocument,
  MUTATION_GH_ARGV,
  MUTATION_TABLE,
  MUTATION_TIMEOUT_MS,
  parseIncludedHttpResponse,
  SECONDARY_RATE_LIMIT_MIN_WAIT_SECONDS,
  sendMutationDocument,
  type BuiltMutationDocument,
  type MutationRequest,
} from '../src/roadmap-gh/mutate.ts';
import { buildPlanDiff, fetchLiveSnapshot } from '../src/roadmap-gh/plan-pipeline.ts';
import { createFakeGitHub, type FakeGitHubRequest, type FakeIssueState } from './fixtures/roadmap-gh/fake-github.ts';
import { makeBaseTmp } from './helpers/fixture-repo.ts';
import { runBin } from './helpers/run-bin.ts';

const ROOT = resolve(import.meta.dir, '..');
const FIXTURES = join(import.meta.dir, 'fixtures', 'roadmap-gh');

const AUTH_STATUS_TXT = readFileSync(join(FIXTURES, 'auth-status.txt'), 'utf8');
const AUTH_STATUS_NO_SCOPES_TXT = readFileSync(join(FIXTURES, 'auth-status-no-scopes.txt'), 'utf8');
const AUTH_STATUS_WRITE_TXT = readFileSync(join(FIXTURES, 'auth-status-write.txt'), 'utf8');
const PROJECT_PULL = JSON.parse(readFileSync(join(FIXTURES, 'project-pull.json'), 'utf8')) as {
  repoProjects: unknown;
  itemsPage1: unknown;
};
const PROJECT_PULL_PAGE2 = JSON.parse(readFileSync(join(FIXTURES, 'project-pull-page2.json'), 'utf8'));
const MAPPED_ISSUES = JSON.parse(readFileSync(join(FIXTURES, 'mapped-issues.json'), 'utf8'));

const baseTmp = makeBaseTmp('roadmap-gh-test-');
afterAll(() => rmSync(baseTmp, { recursive: true, force: true }));

function freshDir(prefix: string): string {
  return mkdtempSync(join(baseTmp, `${prefix}-`));
}

function makeFixtureGhRunner(recordedArgs?: string[][]): GhRunner {
  return (args) => {
    recordedArgs?.push([...args]);
    if (args[0] === '--version') {
      return { ok: true, exitCode: 0, stdout: 'gh version 2.65.0 (2026-01-10)\n', stderr: '' };
    }
    if (args[0] === 'auth' && args[1] === 'status') {
      if (args.includes('--show-token')) {
        return { ok: false, exitCode: 1, stdout: '', stderr: 'forbidden --show-token' };
      }
      return { ok: true, exitCode: 0, stdout: AUTH_STATUS_TXT, stderr: '' };
    }
    if (args[0] === 'api' && args[1] === 'graphql') {
      const queryArg = args.find((a) => a.startsWith('query=')) ?? '';
      if (queryArg.includes('RoadmapGhRepoProjectByNumber')) {
        const repoProjects = PROJECT_PULL.repoProjects as {
          data: { viewer: unknown; repository: { projectsV2: { nodes: unknown[] } } };
        };
        return {
          ok: true,
          exitCode: 0,
          stdout: JSON.stringify({
            data: {
              viewer: repoProjects.data.viewer,
              repository: { projectV2: repoProjects.data.repository.projectsV2.nodes[0] ?? null },
            },
          }),
          stderr: '',
        };
      }
      if (queryArg.includes('RoadmapGhRepoProjects')) {
        return { ok: true, exitCode: 0, stdout: JSON.stringify(PROJECT_PULL.repoProjects), stderr: '' };
      }
      if (queryArg.includes('RoadmapGhProjectItems')) {
        const hasCursor = args.some((a) => a === 'cursor=cursor-page-1');
        return {
          ok: true,
          exitCode: 0,
          stdout: JSON.stringify(hasCursor ? PROJECT_PULL_PAGE2 : PROJECT_PULL.itemsPage1),
          stderr: '',
        };
      }
      if (queryArg.includes('RoadmapGhMappedIssues')) {
        return { ok: true, exitCode: 0, stdout: JSON.stringify(MAPPED_ISSUES), stderr: '' };
      }
      if (queryArg.includes('RoadmapGhDiscoveryIssues')) {
        return {
          ok: true,
          exitCode: 0,
          stdout: JSON.stringify({
            data: { repository: { issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } },
          }),
          stderr: '',
        };
      }
    }
    return { ok: false, exitCode: 1, stdout: '', stderr: `unexpected gh call: ${args.join(' ')}` };
  };
}

function makeBaseIdMap(): SyncIdMap {
  return {
    schema: ID_MAP_SCHEMA,
    repo: 'example-org/example-repo',
    projectNumber: 1,
    trustedLogins: ['example-maintainer'],
    items: {
      'wi-a1b2c3': { issueNumber: 101, issueNodeId: 'I_kwDOExample01', kind: 'track' },
      'wi-d4e5f6': { issueNumber: 102, issueNodeId: 'I_kwDOExample02', kind: 'track' },
      'wi-112233': { issueNumber: 103, issueNodeId: 'I_kwDOExample03', kind: 'track' },
      'wi-445566': { issueNumber: 104, issueNodeId: 'I_kwDOExample04', kind: 'track' },
      'wi-998877': { issueNumber: 105, issueNodeId: 'I_kwDOExample05', kind: 'track' },
    },
  };
}

function treeSnapshot(dir: string): Array<{ path: string; bytes: Buffer }> {
  const entries = readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => !e.isDirectory())
    .map((e) => relative(dir, join(e.parentPath, e.name)))
    .sort();
  return entries.map((rel) => ({ path: rel, bytes: readFileSync(join(dir, rel)) }));
}

// ─── 1. Backend setting resolution ──────────────────────────────────────

describe('plan_backend configuration', () => {
  test('defaults to files when absent or empty', () => {
    expect(PLAN_BACKENDS).toEqual(['files', 'mirror', 'github']);
    expect(DEFAULT_PLAN_BACKEND).toBe('files');
    expect(readPlanBackend('')).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    expect(readPlanBackend('# Project\nNo marker here.\n')).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });
  });

  test.each(['files', 'mirror', 'github'] as const)('parses explicit %s marker', (backend) => {
    const res = readPlanBackend(`# Project\n<!-- roadmap:plan_backend=${backend} -->\n`);
    expect(res).toEqual({ ok: true, backend, explicit: true, line: 2 });
  });

  test('ignores markers in fenced code blocks and inline code spans', () => {
    const content = [
      '# Docs',
      'Example inline: `<!-- roadmap:plan_backend=github -->`',
      '```markdown',
      '<!-- roadmap:plan_backend=mirror -->',
      '```',
      '~~~html',
      '<!-- roadmap:plan_backend=invalid -->',
      '~~~',
    ].join('\n');
    expect(readPlanBackend(content)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
  });

  test('fails closed on unknown, empty, indented, or conflicting markers', () => {
    expect(readPlanBackend('<!-- roadmap:plan_backend=jira -->').ok).toBe(false);
    expect(readPlanBackend('<!-- roadmap:plan_backend= -->').ok).toBe(false);
    expect(readPlanBackend('    <!-- roadmap:plan_backend=github -->').ok).toBe(false);
    expect(readPlanBackend('\t<!-- roadmap:plan_backend=github -->').ok).toBe(false);
    const conflict = readPlanBackend(
      '<!-- roadmap:plan_backend=files -->\n<!-- roadmap:plan_backend=github -->\n',
    );
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.code).toBe('invalid_config');
  });

  test('root CLAUDE.md takes precedence over docs/CLAUDE.md even when empty', () => {
    const repo = freshDir('claude-precedence');
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'docs', 'CLAUDE.md'), '<!-- roadmap:plan_backend=github -->\n');
    expect(planBackendForRepo(repo)).toMatchObject({ ok: true, backend: 'github', explicit: true });

    // Empty root CLAUDE.md shadows docs/CLAUDE.md, matching findDoc().
    writeFileSync(join(repo, 'CLAUDE.md'), '');
    expect(planBackendForRepo(repo)).toMatchObject({ ok: true, backend: 'files', explicit: false });
  });
});

// ─── 2. Sync ID map & staging path ──────────────────────────────────────

describe('sync ID map and staging directory', () => {
  test('returns empty default map when absent and validates valid map', () => {
    const repo = freshDir('id-map');
    const absent = readIdMap(repo);
    expect(absent).toMatchObject({ ok: true, exists: false, map: { schema: ID_MAP_SCHEMA, items: {} } });

    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(makeBaseIdMap(), null, 2));
    const valid = readIdMap(repo);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.exists).toBe(true);
      expect(Object.keys(valid.map.items)).toHaveLength(5);
    }
  });

  test('fails closed on malformed JSON, bad schema, bad wi- ID, or duplicate issue numbers', () => {
    const repo = freshDir('id-map-bad');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    const mapFile = join(repo, '.gstack', 'roadmap-gh-map.json');

    writeFileSync(mapFile, '{not json');
    expect(readIdMap(repo)).toMatchObject({ ok: false, code: 'invalid_map' });

    writeFileSync(mapFile, JSON.stringify({ schema: 'wrong/v1', items: {} }));
    expect(readIdMap(repo)).toMatchObject({ ok: false, code: 'invalid_map' });

    writeFileSync(mapFile, JSON.stringify({ schema: ID_MAP_SCHEMA, items: { 'bad-id': { issueNumber: 1 } } }));
    expect(readIdMap(repo)).toMatchObject({ ok: false, code: 'invalid_map' });

    writeFileSync(
      mapFile,
      JSON.stringify({
        schema: ID_MAP_SCHEMA,
        items: {
          'wi-a1b2c3': { issueNumber: 42 },
          'wi-d4e5f6': { issueNumber: 42 },
        },
      }),
    );
    expect(readIdMap(repo)).toMatchObject({ ok: false, code: 'invalid_map' });
  });

  test('resolves staging outside repo and refuses in-repo --staging-dir', () => {
    const repo = freshDir('staging-repo');
    const stateRoot = freshDir('staging-state');
    const home = freshDir('staging-home');

    // Without state-root project dir -> fallback under ~/scratch/gstack-roadmap-gh/<slug>/staging
    const fallback = resolveStagingDir(repo, {
      env: { HOME: home, GSTACK_STATE_ROOT: stateRoot },
      slug: 'sample-slug',
    });
    expect(fallback).toEqual({
      ok: true,
      path: join(home, 'scratch', 'gstack-roadmap-gh', 'sample-slug', 'staging'),
      explicit: false,
    });

    // With state-root project dir present -> uses state-root/projects/<slug>/roadmap-gh/staging
    mkdirSync(join(stateRoot, 'projects', 'sample-slug'), { recursive: true });
    const stateBacked = resolveStagingDir(repo, {
      env: { HOME: home, GSTACK_STATE_ROOT: stateRoot },
      slug: 'sample-slug',
    });
    expect(stateBacked).toEqual({
      ok: true,
      path: join(stateRoot, 'projects', 'sample-slug', 'roadmap-gh', 'staging'),
      explicit: false,
    });

    // Explicit --staging-dir inside repo is refused
    const refused = resolveStagingDir(repo, { stagingDir: join(repo, 'nested', 'staging') });
    expect(refused).toMatchObject({ ok: false, code: 'invalid_staging_dir' });
    expect(resolveStagingDir(repo, { stagingDir: repo })).toMatchObject({ ok: false, code: 'invalid_staging_dir' });
  });
});

// ─── 3. Gateway, GraphQL guard, and membership filtering ────────────────

describe('gh gateway and plan membership', () => {
  test('refuses GraphQL mutations and non-query operations before invoking gh', () => {
    let called = false;
    const runner: GhRunner = () => {
      called = true;
      return { ok: true, exitCode: 0, stdout: '{}', stderr: '' };
    };

    expect(assertReadOnlyGraphQL('mutation { closeIssue(input: {}) { clientMutationId } }').ok).toBe(false);
    expect(assertReadOnlyGraphQL('query { viewer { login } } mutation { x }').ok).toBe(false);
    expect(assertReadOnlyGraphQL('{ viewer { login } }').ok).toBe(false);
    expect(assertReadOnlyGraphQL('query { viewer { login } }').ok).toBe(true);

    const res = runGraphQLRead(runner, 'mutation Update { deleteProjectV2Item(input: {}) { deletedItemId } }');
    expect(res).toMatchObject({ ok: false, code: 'mutation_refused' });
    expect(called).toBe(false);
  });

  test('parses GitHub HTTPS and SSH remotes and detects origin via git', () => {
    const at = '\x40';
    const sshScheme = ['ssh', '://'].join('');
    const sshScp = `git${at}github.com:example-org/example-repo.git`;
    const sshUrl = `${sshScheme}git${at}github.com/example-org/example-repo.git`;
    expect(parseGitHubRemote('https://github.com/example-org/example-repo.git')).toEqual({
      owner: 'example-org',
      name: 'example-repo',
      slug: 'example-org/example-repo',
    });
    expect(parseGitHubRemote(sshScp)).toEqual({
      owner: 'example-org',
      name: 'example-repo',
      slug: 'example-org/example-repo',
    });
    expect(parseGitHubRemote(sshUrl)).toEqual({
      owner: 'example-org',
      name: 'example-repo',
      slug: 'example-org/example-repo',
    });
    expect(parseGitHubRemote('https://example.com/not-github/repo')).toBeNull();

    const gitRunner: GitRunner = () => ({
      ok: true,
      exitCode: 0,
      stdout: 'https://github.com/example-org/example-repo.git\n',
      stderr: '',
    });
    expect(detectRepoFromGit('/nonexistent', gitRunner)).toMatchObject({
      ok: true,
      repo: { slug: 'example-org/example-repo' },
    });
  });

  test('admits only mapped + trusted issues, flags marker mismatches, and fails closed on empty trusted logins', () => {
    const ghRunner = makeFixtureGhRunner();
    const idMap = makeBaseIdMap();
    const remoteRes = fetchRemotePlanState(ghRunner, {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: Object.values(idMap.items).map((i) => i.issueNumber),
    });
    expect(remoteRes.ok).toBe(true);
    if (!remoteRes.ok) return;
    expect(remoteRes.state.pagesFetched).toBe(2);

    const filtered = filterPlanMembers(remoteRes.state, idMap);
    expect(filtered.ok).toBe(true);
    if (!filtered.ok) return;

    // Issue 101 (Example-Maintainer, case-insensitive), 102, 104 admitted.
    // Issue 199 unmapped (excluded even with valid marker), 103 untrusted author (excluded), 105 missingFromGitHub.
    expect(filtered.snapshot.members.map((m) => m.workItemId)).toEqual(['wi-a1b2c3', 'wi-d4e5f6', 'wi-445566']);
    expect(filtered.snapshot.excluded.unmapped.map((u) => u.issueNumber)).toEqual([199]);
    expect(filtered.snapshot.excluded.untrustedAuthor.map((u) => u.issueNumber)).toEqual([103]);
    expect(filtered.snapshot.excluded.missingFromGitHub.map((u) => u.workItemId)).toEqual(['wi-998877']);
    expect(filtered.snapshot.markerMismatches).toEqual([]);

    // Marker mismatch detection
    const mutatedRemote = structuredClone(remoteRes.state);
    mutatedRemote.issues[0]!.body = 'Missing marker body';
    const mismatchRes = filterPlanMembers(mutatedRemote, idMap);
    expect(mismatchRes.ok).toBe(true);
    if (mismatchRes.ok) {
      expect(mismatchRes.snapshot.markerMismatches).toHaveLength(1);
      expect(mismatchRes.snapshot.markerMismatches[0]!.expected).toBe('wi-a1b2c3');
    }

    // Empty trusted logins fails closed
    const noViewer = { ...remoteRes.state, viewerLogin: null };
    const noLoginsMap = { ...idMap, trustedLogins: undefined };
    expect(filterPlanMembers(noViewer, noLoginsMap)).toMatchObject({ ok: false, code: 'no_trusted_logins' });
  });

  test('extractWorkItemMarker handles valid, duplicate, and malformed markers', () => {
    expect(extractWorkItemMarker(formatWorkItemMarker('wi-a1b2c3'))).toEqual({
      id: 'wi-a1b2c3',
      validIds: ['wi-a1b2c3'],
      duplicate: false,
      malformed: [],
    });
    expect(
      extractWorkItemMarker(`${formatWorkItemMarker('wi-a1b2c3')}\n${formatWorkItemMarker('wi-d4e5f6')}`),
    ).toEqual({
      id: null,
      validIds: ['wi-a1b2c3', 'wi-d4e5f6'],
      duplicate: true,
      malformed: [],
    });
    expect(extractWorkItemMarker('<!-- roadmap-gh:id=not-a-wi -->')).toEqual({
      id: null,
      validIds: [],
      duplicate: false,
      malformed: ['not-a-wi'],
    });
  });
});

// ─── 4. pull, staging, and plan minimal diff ────────────────────────────

describe('pull and plan', () => {
  test('pull writes snapshot.json and parseable ROADMAP.md outside repo without touching repo files', () => {
    const repo = freshDir('pull-repo');
    const staging = freshDir('pull-staging');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(makeBaseIdMap(), null, 2));
    const before = treeSnapshot(repo);

    const res = runCli(['pull', '--staging-dir', staging, repo], { ghRunner: makeFixtureGhRunner() });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(res.stdout).toContain('STATUS: ok');

    // Repo tree byte-identical before and after pull.
    const after = treeSnapshot(repo);
    expect(after.map((f) => f.path)).toEqual(before.map((f) => f.path));
    for (let i = 0; i < before.length; i++) {
      expect(after[i]!.bytes.equals(before[i]!.bytes)).toBe(true);
    }

    const snap = JSON.parse(readFileSync(join(staging, 'snapshot.json'), 'utf8')) as RemotePlanSnapshot;
    expect(snap.schema).toBe(SNAPSHOT_SCHEMA);
    expect(snap.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(snap.project?.dueDateFieldsUntouched).toEqual(['Due Date']);

    const stagedRoadmap = readFileSync(join(staging, 'ROADMAP.md'), 'utf8');
    const parsed = parseRoadmap(stagedRoadmap);
    expect(parsed.errors).toEqual([]);
    expect(parsed.value.tracks.map((t) => t.workItemId)).toEqual(['wi-a1b2c3', 'wi-d4e5f6', 'wi-445566']);
    expect(parsed.value.tracks[1]!.blockedBy).toEqual(['wi-a1b2c3']);
  });

  test('pull fails closed on GraphQL error and leaves staging untouched', () => {
    const repo = freshDir('pull-fail-repo');
    const staging = freshDir('pull-fail-staging');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(makeBaseIdMap(), null, 2));
    const failingGh: GhRunner = () => ({
      ok: true,
      exitCode: 0,
      stdout: JSON.stringify({ errors: [{ message: 'Resource not accessible' }] }),
      stderr: '',
    });

    const res = runCli(['pull', '--staging-dir', staging, repo], { ghRunner: failingGh });
    expect(res.exitCode).toBe(2);
    expect(res.stderr).toContain('ERROR graphql_error:');
    expect(existsSync(join(staging, 'snapshot.json'))).toBe(false);
  });

  test('plan computes zero-op in-sync diff and minimal diffs for creates, updates, closes, reorders, and blocked-by', () => {
    const repo = freshDir('plan-repo');
    const staging = freshDir('plan-staging');
    mkdirSync(join(repo, 'docs'), { recursive: true });
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(makeBaseIdMap(), null, 2));

    // In-sync roadmap matching issues 101 and 102 (and leaving 104 unmentioned or matched)
    const inSyncRoadmap = [
      '# Roadmap',
      '',
      '## Current Plan',
      '',
      '### Group 1: Core foundation',
      '',
      '#### Track 1A: Add baseline parser',
      '_id: wi-a1b2c3_',
      '',
      '### Group 2: Follow-up polish',
      '',
      '#### Track 2A: Add follow-up CLI',
      '_id: wi-d4e5f6_',
      '_blocked-by: Track 1A_',
      '',
    ].join('\n');
    writeFileSync(join(repo, 'docs', 'ROADMAP.md'), inSyncRoadmap);

    const pullRes = runCli(['pull', '--staging-dir', staging, repo], { ghRunner: makeFixtureGhRunner() });
    expect(pullRes.exitCode, pullRes.stderr).toBe(0);

    // Live plan against mock gh runner -> in-sync!
    const inSyncRes = runCli(
      ['plan', '--json', repo],
      { ghRunner: makeFixtureGhRunner() },
    );
    expect(inSyncRes.exitCode, inSyncRes.stderr).toBe(0);
    const inSyncPlan = JSON.parse(inSyncRes.stdout);
    expect(inSyncPlan.schema).toBe(PLAN_SCHEMA);
    expect(inSyncPlan.status).toBe('in-sync');
    expect(inSyncPlan.totalOperations).toBe(0);
    expect(inSyncPlan.dueDateFieldsUntouched).toEqual(['Due Date']);

    // Now test minimal diff: reorder groups, rename Group 2, change title of 101,
    // add new Track 3A, close 104 (in Shipped), remove blocker on 102, add blocker on 101.
    const changedRoadmap = [
      '# Roadmap',
      '',
      '## Current Plan',
      '',
      '### Group 2: Follow-up polish renamed',
      '',
      '#### Track 2A: Add follow-up CLI',
      '_id: wi-d4e5f6_',
      '',
      '### Group 1: Core foundation',
      '',
      '#### Track 1A: Add baseline parser v2',
      '_id: wi-a1b2c3_',
      '_blocked-by: wi-d4e5f6_',
      '',
      '#### Track 1B: Brand new track',
      '_id: wi-abcdef_',
      '',
      '## Shipped',
      '',
      '### Group 90: Done',
      '',
      '#### Track 2B: Removed from project ✓ Shipped',
      '_id: wi-445566_',
      '',
    ].join('\n');
    writeFileSync(join(repo, 'docs', 'ROADMAP.md'), changedRoadmap);

    const diffRes = runCli(
      ['plan', '--json', repo],
      { ghRunner: makeFixtureGhRunner() },
    );
    expect(diffRes.exitCode, diffRes.stderr).toBe(0);
    const diff = JSON.parse(diffRes.stdout);
    expect(diff.status).toBe('changes');
    expect(diff.operations.groupFieldOptions.changed).toBe(true);
    expect(diff.operations.groupFieldOptions.reordered).toBe(true);
    // Group 2 kept its existing option ID on rename/reorder.
    expect(diff.operations.groupFieldOptions.options[0]).toEqual({
      id: 'opt_group_2',
      name: 'Group 2: Follow-up polish renamed',
      action: 'rename',
      previousName: 'Group 2: Follow-up polish',
    });
    expect(diff.operations.issuesCreate.map((c: { workItemId: string }) => c.workItemId)).toEqual(['wi-abcdef']);
    expect(diff.operations.issuesUpdate.map((u: { issueNumber: number }) => u.issueNumber)).toEqual([101]);
    expect(diff.operations.issuesClose.map((c: { issueNumber: number }) => c.issueNumber)).toEqual([104]);
    expect(diff.operations.blockedByAdd).toEqual([
      { workItemId: 'wi-a1b2c3', issueNumber: 101, blockerWorkItemId: 'wi-d4e5f6' },
    ]);
    expect(diff.operations.blockedByRemove).toEqual([
      { workItemId: 'wi-d4e5f6', issueNumber: 102, blockerWorkItemId: 'wi-a1b2c3' },
    ]);
    // Due-date field is never mutated; unmapped #199 and untrusted #103 never appear in operations.
    const serializedOps = JSON.stringify(diff.operations);
    expect(serializedOps).not.toContain('Due Date');
    expect(serializedOps).not.toContain('199');
    expect(serializedOps).not.toContain('103');
  });

  test('plan fails closed if an active Track lacks a valid _id:', () => {
    const repo = freshDir('plan-missing-id');
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Core\n\n#### Track 1A: No ID yet\n',
    );
    expect(loadFilesPlan(repo)).toMatchObject({ ok: false, code: 'missing_work_item_id' });
  });
});

// ─── 5. doctor diagnostics ──────────────────────────────────────────────

describe('doctor diagnostics', () => {
  test('reports healthy ok and never passes --show-token', () => {
    const repo = freshDir('doctor-ok');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(makeBaseIdMap(), null, 2));

    const calls: string[][] = [];
    const report = runDoctor({ repoRoot: repo, ghRunner: makeFixtureGhRunner(calls) });
    expect(report.schema).toBe(DOCTOR_SCHEMA);
    expect(report.status).toBe('ok');
    expect(report.dueDatePolicy).toBe('untouched');
    expect(calls.some((args) => args.includes('--show-token'))).toBe(false);
    const fieldsCheck = report.checks.find((c) => c.name === 'project-fields');
    expect(fieldsCheck?.status).toBe('ok');
    expect(fieldsCheck?.detail).toContain('left untouched');
  });

  test('fails on missing gh, unauthenticated gh, 0 or >1 projects, missing fields, bad backend, bad map', () => {
    const repo = freshDir('doctor-fail');
    writeFileSync(join(repo, 'CLAUDE.md'), '<!-- roadmap:plan_backend=bogus -->\n');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), '{bad');

    const missingGh: GhRunner = () => ({ ok: false, exitCode: null, stdout: '', stderr: 'spawn gh ENOENT' });
    const r1 = runDoctor({ repoRoot: repo, repoSlug: 'example-org/example-repo', ghRunner: missingGh });
    expect(r1.status).toBe('fail');
    expect(r1.checks.find((c) => c.name === 'backend')?.status).toBe('fail');
    expect(r1.checks.find((c) => c.name === 'gh-cli')?.status).toBe('fail');
    expect(r1.checks.find((c) => c.name === 'id-map')?.status).toBe('fail');

    // Unauthenticated gh
    const unauthGh: GhRunner = (args) => {
      if (args[0] === '--version') return { ok: true, exitCode: 0, stdout: 'gh version 2.65.0\n', stderr: '' };
      return { ok: false, exitCode: 1, stdout: '', stderr: 'You are not logged into any GitHub hosts.' };
    };
    const r2 = runDoctor({ repoRoot: freshDir('doctor-unauth'), repoSlug: 'example-org/example-repo', ghRunner: unauthGh });
    expect(r2.status).toBe('fail');
    expect(r2.checks.find((c) => c.name === 'gh-auth')?.status).toBe('fail');

    // 0 projects and >1 projects and missing Group/Seq fields
    for (const nodes of [
      [],
      [
        { id: 'PVT_1', number: 1, title: 'One', closed: false, fields: { nodes: [] } },
        { id: 'PVT_2', number: 2, title: 'Two', closed: false, fields: { nodes: [] } },
      ],
      [{ id: 'PVT_1', number: 1, title: 'Missing Fields', closed: false, fields: { nodes: [] } }],
    ]) {
      const gh: GhRunner = (args) => {
        if (args[0] === '--version') return { ok: true, exitCode: 0, stdout: 'gh version 2.65.0\n', stderr: '' };
        if (args[0] === 'auth') return { ok: true, exitCode: 0, stdout: AUTH_STATUS_TXT, stderr: '' };
        return {
          ok: true,
          exitCode: 0,
          stdout: JSON.stringify({
            data: { viewer: { login: 'example-maintainer' }, repository: { projectsV2: { nodes } } },
          }),
          stderr: '',
        };
      };
      const r = runDoctor({ repoRoot: freshDir('doctor-proj'), repoSlug: 'example-org/example-repo', ghRunner: gh });
      expect(r.status).toBe('fail');
    }
  });
});

// ─── 6. End-to-end bin/roadmap-gh subprocess tests (mock gh on PATH) ────

describe('bin/roadmap-gh end-to-end subprocess', () => {
  const home = freshDir('e2e-home');
  const state = freshDir('e2e-state');
  const mockBin = freshDir('e2e-mock-bin');
  const repo = freshDir('e2e-repo');
  const staging = freshDir('e2e-staging');

  // Create a mock `gh` executable serving our scrubbed fixture files (zero network).
  const mockGhScript = `#!/bin/sh
if [ "$1" = "--version" ]; then
  printf 'gh version 2.65.0 (2026-01-10)\\n'
  exit 0
fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then
  cat '${join(FIXTURES, 'auth-status.txt')}'
  exit 0
fi
if [ "$1" = "api" ] && [ "$2" = "graphql" ]; then
  case "$*" in
    *RoadmapGhRepoProjectByNumber*)
      jq -c '{ data: { viewer: .repoProjects.data.viewer, repository: { projectV2: .repoProjects.data.repository.projectsV2.nodes[0] } } }' '${join(FIXTURES, 'project-pull.json')}'
      exit 0
      ;;
    *RoadmapGhRepoProjects*)
      jq -c '.repoProjects' '${join(FIXTURES, 'project-pull.json')}'
      exit 0
      ;;
    *RoadmapGhProjectItems*cursor=cursor-page-1*)
      cat '${join(FIXTURES, 'project-pull-page2.json')}'
      exit 0
      ;;
    *RoadmapGhProjectItems*)
      jq -c '.itemsPage1' '${join(FIXTURES, 'project-pull.json')}'
      exit 0
      ;;
    *RoadmapGhMappedIssues*)
      cat '${join(FIXTURES, 'mapped-issues.json')}'
      exit 0
      ;;
  esac
fi
printf 'unexpected mock gh args: %s\\n' "$*" >&2
exit 1
`;
  writeFileSync(join(mockBin, 'gh'), mockGhScript, { mode: 0o755 });
  chmodSync(join(mockBin, 'gh'), 0o755);

  mkdirSync(join(repo, 'docs'), { recursive: true });
  mkdirSync(join(repo, '.gstack'), { recursive: true });
  writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(makeBaseIdMap(), null, 2));
  writeFileSync(
    join(repo, 'docs', 'ROADMAP.md'),
    [
      '# Roadmap',
      '',
      '## Current Plan',
      '',
      '### Group 1: Core foundation',
      '',
      '#### Track 1A: Add baseline parser',
      '_id: wi-a1b2c3_',
      '',
      '### Group 2: Follow-up polish',
      '',
      '#### Track 2A: Add follow-up CLI',
      '_id: wi-d4e5f6_',
      '_blocked-by: wi-a1b2c3_',
      '',
    ].join('\n'),
  );

  const runOpts = {
    home,
    gstackExtendDir: ROOT,
    gstackExtendStateDir: state,
    extraEnv: { PATH: `${mockBin}:${process.env.PATH ?? '/usr/bin:/bin'}` },
  };
  const binPath = join(ROOT, 'bin', 'roadmap-gh');

  test('--help and -h exit 0 with Usage: roadmap-gh', () => {
    for (const flag of ['--help', '-h']) {
      const r = runBin(binPath, [flag], runOpts);
      expect(r.exitCode, r.stderr).toBe(0);
      expect(r.stderr).toBe('');
      expect(r.stdout).toContain('Usage: roadmap-gh');
    }
  });

  test('pull, plan, and doctor succeed offline via mock gh', () => {
    const pull = runBin(binPath, ['pull', '--staging-dir', staging, repo], runOpts);
    expect(pull.exitCode, pull.stderr).toBe(0);
    expect(pull.stdout).toContain('STATUS: ok');
    expect(existsSync(join(staging, 'snapshot.json'))).toBe(true);
    expect(existsSync(join(staging, 'ROADMAP.md'))).toBe(true);

    const plan = runBin(binPath, ['plan', repo], runOpts);
    expect(plan.exitCode, plan.stderr).toBe(0);
    expect(plan.stdout).toContain('STATUS: in-sync');

    const doctor = runBin(binPath, ['doctor', repo], runOpts);
    expect(doctor.exitCode, doctor.stderr).toBe(0);
    expect(doctor.stdout).toContain('STATUS: ok');
  });

  test.each(['apply', 'migrate'])('rejects write subcommand %s with exit 2 and read-only FIX:', (sub) => {
    const r = runBin(binPath, [sub, repo], runOpts);
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain('ERROR unsupported_subcommand:');
    expect(r.stderr).toContain('FIX:');
    expect(r.stderr).toContain('read-only');
  });
});

// ─── 7. Documentation and identifier scrubbing guard ────────────────────

describe('documentation and scrubbing guard', () => {
  test('docs/plan-backends.md documents the setting, CLI, and all five unresolved probes', () => {
    const doc = readFileSync(join(ROOT, 'docs', 'plan-backends.md'), 'utf8');
    expect(doc).toContain('roadmap:plan_backend=');
    expect(doc).toContain('bin/roadmap-gh');
    expect(doc).toContain('pull');
    expect(doc).toContain('plan');
    expect(doc).toContain('doctor');
    expect(doc).toContain('roadmap-gh-map/v1');
    expect(doc).toContain('roadmap-gh-snapshot/v1');
    expect(doc).toContain('roadmap-gh-plan/v1');
    expect(doc).toContain('roadmap-gh-doctor/v1');
    expect(doc).toContain('ambiguous_blocker');
    expect(doc).toContain('unsafe_staging_dir');
    expect(doc).toMatch(/unresolved probes/i);
    // All 5 unresolved probes documented
    expect(doc).toMatch(/single-select option order/i);
    expect(doc).toMatch(/option by ID|updating a single-select option/i);
    expect(doc).toMatch(/writer attribution|creator/i);
    expect(doc).toMatch(/due-date/i);
    expect(doc).toMatch(/parent-issue|sub-issues/i);
  });

  test('docs/compatibility.md lists both surfaces under Experimental exclusions as New/Beta', () => {
    const compat = readFileSync(join(ROOT, 'docs', 'compatibility.md'), 'utf8');
    const expSection = compat.split('## Experimental exclusions')[1]?.split('\n## ')[0] ?? '';
    expect(expSection).toContain('roadmap:plan_backend');
    expect(expSection).toContain('bin/roadmap-gh');
    expect(expSection).toContain('New/Beta');
    expect(expSection).toContain('plan-backends.md');
  });

  function identifierFindings(root: string, file: string): string[] {
    const rel = relative(root, file);
    const content = readFileSync(file, 'utf8');
    return [
      ...findPersonalIdentifiers(rel).map((kind) => `path: ${kind}`),
      ...findPersonalIdentifiers(content).map((kind) => `content: ${kind}`),
    ];
  }

  test('all roadmap-gh code, fixtures, tests, and docs are free of personal identifiers', () => {
    const filesToScan: string[] = [
      join(ROOT, 'bin', 'roadmap-gh'),
      join(ROOT, 'docs', 'plan-backends.md'),
      join(ROOT, 'tests', 'roadmap-gh.test.ts'),
    ];
    for (const dir of [join(ROOT, 'src', 'roadmap-gh'), FIXTURES]) {
      for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
        if (!entry.isDirectory()) filesToScan.push(join(entry.parentPath, entry.name));
      }
    }

    for (const file of filesToScan) {
      const findings = identifierFindings(ROOT, file);
      expect(findings, `${relative(ROOT, file)} contained: ${findings.join(', ')}`).toEqual([]);
    }
  });

  test('identifierFindings flags personal identifiers in repository-relative file paths', () => {
    const tempDir = makeBaseTmp('roadmap-gh-id-path-');
    try {
      const file = join(tempDir, `${['author', 'fixture.invalid'].join('@')}.txt`);
      writeFileSync(file, 'clean fixture content\n', 'utf8');
      expect(identifierFindings(tempDir, file)).toContain('path: email');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('shared scrubber flags non-example org URLs, private suffixes, and non-example hostnames', () => {
    const httpsPrefix = ['https', '://'].join('');
    const ghHost = ['github', 'com'].join('.');
    const orgSeg = 'orgs';
    expect(findPersonalIdentifiers(`${httpsPrefix}${ghHost}/${orgSeg}/fixture-org/projects/1`)).toContain(
      'forge repository',
    );
    expect(findPersonalIdentifiers(`${httpsPrefix}${ghHost}/${orgSeg}/example-org/projects/1`)).toEqual([]);
    expect(findPersonalIdentifiers(['host', 'home', 'arpa'].join('.'))).toContain('private hostname');
    expect(findPersonalIdentifiers(['box', 'tail1234', 'ts', 'net'].join('.'))).toContain('private hostname');
    expect(findPersonalIdentifiers(['box', 'fixture-corp', 'com'].join('.'))).toContain('hostname');
    expect(findPersonalIdentifiers(`${httpsPrefix}${['my-company', 'com'].join('.')}/api`)).toContain('hostname');
  });
});

// ─── 8. Review regression tests ─────────────────────────────────────────

describe('review regressions (safety, boundaries, and correctness)', () => {
  test('renderStagedRoadmap terminates and allocates unique Track IDs on open and closed collisions', () => {
    const remote = fetchRemotePlanState(makeFixtureGhRunner(), {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: [101],
    });
    expect(remote.ok).toBe(true);
    if (!remote.ok) return;
    const filtered = filterPlanMembers(remote.state, makeBaseIdMap());
    expect(filtered.ok).toBe(true);
    if (!filtered.ok) return;
    const base = filtered.snapshot.members[0]!;
    const openCollisions = [
      { ...base, workItemId: 'wi-111111', title: 'Track 1C: Third', seq: 1 },
      { ...base, workItemId: 'wi-222222', title: 'Track 1E: Fifth', seq: 2 },
      { ...base, workItemId: 'wi-333333', title: 'Untitled open', seq: 3 },
      { ...base, workItemId: 'wi-444444', title: 'Track 1A: First', seq: 4 },
    ];
    const closedCollisions = [
      { ...base, workItemId: 'wi-555555', state: 'CLOSED', title: 'Track 900B: Done', seq: 1 },
      { ...base, workItemId: 'wi-666666', state: 'CLOSED', title: 'Closed no prefix', seq: 2 },
      { ...base, workItemId: 'wi-777777', state: 'CLOSED', title: 'Closed no prefix two', seq: 3 },
    ];
    const rendered = renderStagedRoadmap({
      ...filtered.snapshot,
      members: [...openCollisions, ...closedCollisions],
    });
    const headings = rendered.match(/^#### Track [^:]+:/gm) ?? [];
    expect(headings.length).toBe(7);
    expect(new Set(headings).size).toBe(7);
    expect(rendered).toContain('Untitled open');
  });

  test('GraphQL read-only guard refuses comment/CR bypasses and reserved variables', () => {
    expect(assertReadOnlyGraphQL('# """\nmutation M { deleteIssue }\n# """\nquery Q { viewer { login } }').ok).toBe(false);
    expect(assertReadOnlyGraphQL('query Q { viewer { login } }\r# c\rmutation M { deleteIssue }').ok).toBe(false);
    let called = false;
    const res = runGraphQLRead(
      () => {
        called = true;
        return { ok: true, exitCode: 0, stdout: '{"data":{}}', stderr: '' };
      },
      'query Q { viewer { login } }',
      { query: 'mutation M { deleteIssue }' },
    );
    expect(res.ok).toBe(false);
    expect(called).toBe(false);
    if (!res.ok) expect(res.code).toBe('mutation_refused');
  });

  test('resolveStagingDir refuses ..staging inside repo and parent git root from subdirectory', () => {
    const repo = freshDir('stage-sub');
    mkdirSync(join(repo, '.git'), { recursive: true });
    const sub = join(repo, 'docs');
    mkdirSync(sub, { recursive: true });

    expect(resolveStagingDir(repo, { stagingDir: join(repo, '..staging') })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });
    expect(resolveStagingDir(sub, { stagingDir: repo })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });
  });

  test('detectRepoFromGit redacts embedded credentials in diagnostics', () => {
    const repo = freshDir('cred-remote');
    const httpsPrefix = ['https', '://'].join('');
    const credUrl = `${httpsPrefix}example-user:example-secret-placeholder\x40example.invalid/example-org/example-repo.git`;
    const res = detectRepoFromGit(repo, () => ({ ok: true, exitCode: 0, stdout: credUrl, stderr: '' }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.detail).not.toContain('example-secret-placeholder');
      expect(res.detail).toContain('<redacted>');
    }
  });

  test('readIdMap fails closed on explicit missing --map and resolves relative to cwd', () => {
    const repo = freshDir('explicit-map-repo');
    const otherCwd = freshDir('explicit-map-cwd');
    expect(readIdMap(repo, 'missing.json', { cwd: otherCwd })).toMatchObject({
      ok: false,
      code: 'invalid_map',
    });
    const mapFile = join(otherCwd, 'custom-map.json');
    writeFileSync(mapFile, JSON.stringify({ schema: ID_MAP_SCHEMA, items: {} }));
    const loaded = readIdMap(repo, 'custom-map.json', { cwd: otherCwd });
    expect(loaded.ok).toBe(true);
  });

  test('readPlanBackend ignores single-line triple-backtick spans and multiline code spans', () => {
    const singleLine = '```<!-- roadmap:plan_backend=files -->```\n<!-- roadmap:plan_backend=mirror -->\n';
    expect(readPlanBackend(singleLine)).toEqual({ ok: true, backend: 'mirror', explicit: true, line: 2 });

    const multiLine = 'Example: `start\nexample <!-- roadmap:plan_backend=github -->\nend`\n';
    expect(readPlanBackend(multiLine)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
  });

  test('extractWorkItemMarker ignores markers in fenced and inline code', () => {
    const body = [
      'Example: `<!-- roadmap-gh:id=wi-000000 -->`',
      '```markdown',
      '<!-- roadmap-gh:id=wi-bad -->',
      '```',
      '<!-- roadmap-gh:id=wi-a1b2c3 -->',
    ].join('\n');
    expect(extractWorkItemMarker(body)).toEqual({
      id: 'wi-a1b2c3',
      validIds: ['wi-a1b2c3'],
      duplicate: false,
      malformed: [],
    });
  });

  test('explicit empty trustedLogins fails closed in filterPlanMembers and runDoctor', () => {
    const remote = fetchRemotePlanState(makeFixtureGhRunner(), {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: [101],
    });
    expect(remote.ok).toBe(true);
    if (!remote.ok) return;
    const emptyTrustMap: SyncIdMap = { ...makeBaseIdMap(), trustedLogins: [] };
    expect(filterPlanMembers(remote.state, emptyTrustMap)).toMatchObject({
      ok: false,
      code: 'no_trusted_logins',
    });

    const repo = freshDir('doc-empty-trust');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(emptyTrustMap));
    const doc = runDoctor({ repoRoot: repo, ghRunner: makeFixtureGhRunner() });
    expect(doc.status).toBe('fail');
    expect(doc.checks.find((c) => c.name === 'trusted-logins')?.status).toBe('fail');
  });

  test('cross-repo Project items are ignored, NOT_FOUND mapped issues degrade to missingFromGitHub, and doctor skips item pages', () => {
    const recorded: string[][] = [];
    const baseRunner = makeFixtureGhRunner(recorded);
    const repo = freshDir('doc-no-items');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(makeBaseIdMap()));
    const doc = runDoctor({ repoRoot: repo, ghRunner: baseRunner });
    expect(doc.status).toBe('ok');
    expect(recorded.some((args) => args.some((a) => a.includes('RoadmapGhProjectItems')))).toBe(false);

    const crossRepoRunner: GhRunner = (args) => {
      const q = args.find((a) => a.startsWith('query=')) ?? '';
      if (q.includes('RoadmapGhProjectItems') && !args.some((a) => a.startsWith('cursor='))) {
        const clone = structuredClone(PROJECT_PULL.itemsPage1) as {
          data: { node: { items: { nodes: Array<{ content: { repository: { nameWithOwner: string }; title: string } }> } } };
        };
        clone.data.node.items.nodes[0]!.content.repository = { nameWithOwner: 'other-org/other-repo' };
        clone.data.node.items.nodes[0]!.content.title = 'Foreign spoofed issue';
        return { ok: true, exitCode: 0, stdout: JSON.stringify(clone), stderr: '' };
      }
      if (q.includes('RoadmapGhMappedIssues')) {
        return {
          ok: true,
          exitCode: 0,
          stdout: JSON.stringify({
            data: { repository: { issue_0: null } },
            errors: [{ type: 'NOT_FOUND', path: ['repository', 'issue_0'], message: 'Could not resolve to an Issue with the number of 999.' }],
          }),
          stderr: '',
        };
      }
      return baseRunner(args);
    };
    const res = fetchRemotePlanState(crossRepoRunner, {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: [999],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.issues.every((i) => i.title !== 'Foreign spoofed issue')).toBe(true);
  });

  test('plan rejects unknown/inapplicable flags, duplicate IDs, and avoids duplicate creates or redundant rename updates', () => {
    const repo = freshDir('plan-reg');
    writeFileSync(
      join(repo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Renamed foundation',
        '',
        '#### Track 1A: Add baseline parser',
        '_id: wi-a1b2c3_',
        '',
      ].join('\n'),
    );

    // Removed --from-snapshot flag is rejected with invalid_usage (exit 2)
    const removedFlag = runCli(['plan', '--from-snapshot', 'snap.json', repo], { ghRunner: makeFixtureGhRunner() });
    expect(removedFlag.exitCode).toBe(2);
    expect(removedFlag.stderr).toContain('ERROR invalid_usage:');

    // Inapplicable flag --staging-dir on plan -> exit 2
    const badFlag = runCli(['plan', '--staging-dir', '/tmp/x', repo], { ghRunner: makeFixtureGhRunner() });
    expect(badFlag.exitCode).toBe(2);
    expect(badFlag.stderr).toContain('ERROR invalid_usage:');

    // Renamed Group option preserves option ID without redundant fieldUpdate, preserves extra non-roadmap option,
    // and excluded untrustedAuthor item does not trigger issuesCreate.
    const remote = fetchRemotePlanState(makeFixtureGhRunner(), {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: [101],
    });
    expect(remote.ok).toBe(true);
    if (!remote.ok) return;
    remote.state.selectedProject!.groupField!.options.push({ id: 'opt_custom', name: 'Triage' });
    const filtered = filterPlanMembers(remote.state, makeBaseIdMap());
    expect(filtered.ok).toBe(true);
    if (!filtered.ok) return;

    const filesPlan = loadFilesPlan(repo);
    expect(filesPlan.ok).toBe(true);
    if (!filesPlan.ok) return;

    const diff = computePlanDiff(filesPlan.plan, filtered.snapshot);
    expect(diff.operations.groupFieldOptions.changed).toBe(true);
    expect(diff.operations.groupFieldOptions.options.some((o) => o.id === 'opt_custom')).toBe(true);
    expect(diff.operations.fieldUpdates).toEqual([]);

    const excludedSnap: RemotePlanSnapshot = {
      ...filtered.snapshot,
      members: [],
      excluded: {
        ...filtered.snapshot.excluded,
        untrustedAuthor: [{ workItemId: 'wi-a1b2c3', issueNumber: 101, authorLogin: 'untrusted-contributor' }],
      },
    };
    const diffExcluded = computePlanDiff(filesPlan.plan, excludedSnap);
    expect(diffExcluded.operations.issuesCreate).toEqual([]);
  });

  test('Cycle 2 regressions: non-zero partial NOT_FOUND, --hostname pinning, multi-account auth, and URL redaction', () => {
    const seenArgs: string[][] = [];
    const partialRunner: GhRunner = (args) => {
      seenArgs.push(args);
      const q = args.find((a) => a.startsWith('query=')) ?? '';
      if (q.includes('RoadmapGhMappedIssues')) {
        // Real gh exits 1 on partial GraphQL errors
        return {
          ok: false,
          exitCode: 1,
          stdout: JSON.stringify({
            data: { repository: { issue_0: null } },
            errors: [{ type: 'NOT_FOUND', path: ['repository', 'issue_0'], message: 'Could not resolve to an issue with the number of 999.' }],
          }),
          stderr: 'gh: Could not resolve to an issue with the number of 999.',
        };
      }
      return makeFixtureGhRunner()(args);
    };

    const res = fetchRemotePlanState(partialRunner, {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: [999],
    });
    expect(res.ok).toBe(true);
    expect(seenArgs.every((a) => a.includes('--hostname') && a.includes('github.com'))).toBe(true);

    // Repository-level NOT_FOUND must NOT be swallowed by allowNotFoundErrors
    const repoNotFoundRunner: GhRunner = () => ({
      ok: false,
      exitCode: 1,
      stdout: JSON.stringify({
        data: { repository: null },
        errors: [{ type: 'NOT_FOUND', path: ['repository'], message: 'Could not resolve to a Repository.' }],
      }),
      stderr: 'gh: Could not resolve to a Repository.',
    });
    const repoFail = runGraphQLRead(
      repoNotFoundRunner,
      'query Q { repository(owner: "o", name: "n") { id } }',
      {},
      { allowNotFoundErrors: true },
    );
    expect(repoFail.ok).toBe(false);

    // Multi-account gh auth status picks Active account: true
    const multiAuthRunner: GhRunner = () => ({
      ok: true,
      exitCode: 0,
      stdout: [
        'github.com',
        '  ✓ Logged in to github.com account inactive-user (keyring)',
        '  - Active account: false',
        '  - Token scopes: \'repo\'',
        '  ✓ Logged in to github.com account active-user (keyring)',
        '  - Active account: true',
        '  - Token scopes: \'repo\', \'read:project\'',
      ].join('\n'),
      stderr: '',
    });
    const auth = checkGhAuth(multiAuthRunner);
    expect(auth).toMatchObject({ ok: true, account: 'active-user', scopes: ['repo', 'read:project'] });

    // detectRepoFromGit redacts passwords containing @ and strips query strings
    const httpsPrefix = ['https', '://'].join('');
    const leakyGit: GitRunner = () => ({
      ok: true,
      exitCode: 0,
      stdout: `${httpsPrefix}user:p\x40ssword\x40git.internal.example/org/repo.git?token=secret123#frag\n`,
      stderr: '',
    });
    const det = detectRepoFromGit('/tmp', leakyGit);
    expect(det.ok).toBe(false);
    if (!det.ok) {
      expect(det.detail).not.toContain('p\x40ssword');
      expect(det.detail).not.toContain('secret123');
      expect(det.detail).toContain('<redacted>@');
    }
  });

  test('Cycle 2 regressions: POSIX containment, map symlink refusal, blockquoted fences, and Int32 bounds', () => {
    const repo = freshDir('c2-config');
    // POSIX directory literally starting with ..\ inside repo must be refused
    if (process.platform !== 'win32') {
      const weirdDir = join(repo, '..\\evil');
      expect(resolveStagingDir(repo, { stagingDir: weirdDir })).toMatchObject({
        ok: false,
        code: 'invalid_staging_dir',
      });
    }

    // Repo-discovered .gstack/roadmap-gh-map.json symlink outside repo is refused
    const outside = freshDir('c2-outside');
    const outsideFile = join(outside, 'secret.json');
    writeFileSync(outsideFile, JSON.stringify({ schema: ID_MAP_SCHEMA, items: {} }));
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    symlinkSync(outsideFile, join(repo, '.gstack', 'roadmap-gh-map.json'));
    const mapRes = readIdMap(repo);
    expect(mapRes).toMatchObject({ ok: false, code: 'invalid_map' });

    // Blockquoted fenced example must not activate backend
    const quotedExample = [
      '# Rules',
      '',
      '> ~~~html',
      '> <!-- roadmap:plan_backend=github -->',
      '> ~~~',
      '',
    ].join('\n');
    expect(readPlanBackend(quotedExample)).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });

    // Int32 overflow in projectNumber or issueNumber fails closed
    const badIntPath = join(outside, 'big-int.json');
    writeFileSync(
      badIntPath,
      JSON.stringify({ schema: ID_MAP_SCHEMA, projectNumber: 3_000_000_000, items: {} }),
    );
    expect(readIdMap(repo, badIntPath)).toMatchObject({ ok: false, code: 'invalid_map' });
  });

  test('Cycle 2 regressions: nodeIdMismatch, excluded blocker filtering, staging permissions, and title sanitization', () => {
    const remote = fetchRemotePlanState(makeFixtureGhRunner(), {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: [101, 102],
    });
    expect(remote.ok).toBe(true);
    if (!remote.ok) return;

    const map = makeBaseIdMap();
    map.items['wi-a1b2c3']!.issueNodeId = 'I_WRONG_NODE_ID';
    const filtered = filterPlanMembers(remote.state, map);
    expect(filtered.ok).toBe(true);
    if (!filtered.ok) return;

    // Mismatched node ID goes to excluded.nodeIdMismatch (not missingFromGitHub)
    expect(filtered.snapshot.excluded.nodeIdMismatch).toEqual([
      {
        workItemId: 'wi-a1b2c3',
        issueNumber: 101,
        expectedNodeId: 'I_WRONG_NODE_ID',
        actualNodeId: 'I_kwDOExample01',
      },
    ]);
    expect(filtered.snapshot.excluded.missingFromGitHub.some((m) => m.workItemId === 'wi-a1b2c3')).toBe(false);

    // computePlanDiff suppresses both duplicate create AND blockedByAdd targeting excluded ID
    const repo = freshDir('c2-model');
    writeFileSync(
      join(repo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Foundation',
        '',
        '#### Track 1A: Add baseline parser',
        '_id: wi-a1b2c3_',
        '',
        '#### Track 1B: Add diff engine',
        '_id: wi-d4e5f6_',
        '_blocked-by: Track 1A_',
        '',
      ].join('\n'),
    );
    const filesPlan = loadFilesPlan(repo);
    expect(filesPlan.ok).toBe(true);
    if (!filesPlan.ok) return;
    const diff = computePlanDiff(filesPlan.plan, filtered.snapshot);
    expect(diff.operations.issuesCreate).toEqual([]);
    expect(diff.operations.blockedByAdd).toEqual([]);

    // Staging writes plain 0600 files inside 0700 dir (no symlinks, no generations dir)
    const staging = freshDir('c2-staging');
    const written = writeStagingFiles(staging, filtered.snapshot);
    expect(lstatSync(written.snapshotPath).isFile()).toBe(true);
    expect(lstatSync(written.snapshotPath).isSymbolicLink()).toBe(false);
    expect(lstatSync(written.roadmapPath).isFile()).toBe(true);
    expect(lstatSync(written.roadmapPath).isSymbolicLink()).toBe(false);
    expect(existsSync(join(staging, 'generations'))).toBe(false);
    expect(existsSync(join(staging, 'current'))).toBe(false);
    expect(statSync(staging).mode & 0o777).toBe(0o700);
    expect(statSync(written.snapshotPath).mode & 0o777).toBe(0o600);
    expect(diff.excludedSummary.nodeIdMismatch).toBe(1);

    // Refuses a symlinked target file in stagingDir
    const symlinkStaging = freshDir('c2-sym-staging');
    symlinkSync(join(staging, 'snapshot.json'), join(symlinkStaging, 'snapshot.json'));
    expect(() => writeStagingFiles(symlinkStaging, filtered.snapshot)).toThrow(/symlinked staging target/i);

    // renderStagedRoadmap sanitizes newlines and prevents open issues ending in ✓ Shipped / ✓ Complete (v2) from parsing as shipped
    const nastySnap: RemotePlanSnapshot = {
      ...filtered.snapshot,
      members: [
        {
          ...filtered.snapshot.members[0]!,
          workItemId: 'wi-d4e5f6',
          title: 'Track 1B: Migration\n## Shipped\n✓ Complete (v2)',
          state: 'OPEN',
        },
      ],
    };
    const stagedMd = renderStagedRoadmap(nastySnap);
    const parsedMd = parseRoadmap(stagedMd);
    expect(parsedMd.errors).toEqual([]);
    expect(parsedMd.value.tracks).toHaveLength(1);
    expect(parsedMd.value.tracks[0]!.state).not.toBe('shipped');
  });

  test('Cycle 2/3 regressions: shipped archive flag, malformed/unresolved blockers, dangling map symlink, repo rename, and marked lexer masking', () => {
    // Legacy shipped archive parsed with fromShippedArchive: true + Future bullet preserved
    const repo = freshDir('c2-files');
    writeFileSync(
      join(repo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '#### Track 1A: Active work',
        '_id: wi-a1b2c3_',
        '',
        '## Future',
        '',
        '- **Deferred idea** — **ID:** wi-f00123',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(repo, 'roadmap-shipped.md'),
      [
        '# Shipped',
        '',
        '#### Group 0: Early',
        '- Track 0A — **ID:** wi-0a0a0a — Early work',
        '',
      ].join('\n'),
    );
    const planRes = loadFilesPlan(repo);
    expect(planRes.ok).toBe(true);
    if (!planRes.ok) return;
    expect(planRes.plan.items.some((i) => i.workItemId === 'wi-0a0a0a' && i.state === 'CLOSED')).toBe(true);
    expect(planRes.plan.items.some((i) => i.workItemId === 'wi-f00123' && i.kind === 'future')).toBe(true);

    // Unresolved and malformed _blocked-by: fail closed
    const badBlockerRepo = freshDir('c2-bad-blocker');
    writeFileSync(
      join(badBlockerRepo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '#### Track 1A: Active work',
        '_id: wi-a1b2c3_',
        '_blocked-by: Track 99Z_',
        '',
      ].join('\n'),
    );
    expect(loadFilesPlan(badBlockerRepo)).toMatchObject({ ok: false, code: 'unresolved_blocker' });

    const malformedBlockerRepo = freshDir('c3-malformed-blocker');
    writeFileSync(
      join(malformedBlockerRepo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '#### Track 1A: Active work',
        '_id: wi-a1b2c3_',
        '_blocked-by: wi-ZZZZ_',
        '',
      ].join('\n'),
    );
    expect(loadFilesPlan(malformedBlockerRepo)).toMatchObject({ ok: false, code: 'unresolved_blocker' });

    // Empty-string CLI flags fail closed
    const emptyRepoFlag = runCli(['plan', '--repo', '', repo], { ghRunner: makeFixtureGhRunner() });
    expect(emptyRepoFlag.exitCode).toBe(2);
    expect(emptyRepoFlag.stderr).toContain('ERROR invalid_usage:');

    // Dangling symlink at default .gstack/roadmap-gh-map.json fails closed with invalid_map (not empty map)
    const danglingRepo = freshDir('c3-dangling-map');
    mkdirSync(join(danglingRepo, '.gstack'), { recursive: true });
    symlinkSync(join(danglingRepo, 'does-not-exist.json'), join(danglingRepo, '.gstack', 'roadmap-gh-map.json'));
    expect(readIdMap(danglingRepo)).toMatchObject({ ok: false, code: 'invalid_map' });

    // --repo conflicting with idMap.repo fails closed
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(
      join(repo, '.gstack', 'roadmap-gh-map.json'),
      JSON.stringify({ schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', items: {} }),
    );
    const conflictRes = runCli(['pull', '--repo', 'other-org/other-repo', repo], {
      ghRunner: makeFixtureGhRunner(),
    });
    expect(conflictRes.exitCode).toBe(2);
    expect(conflictRes.stderr).toContain('ERROR repo_mismatch:');

    // marked lexer handles escaped backticks before inline code span without activating example marker
    const escapedBacktickMd = 'Use \\` to escape `<!-- roadmap:plan_backend=github -->` in docs.\n';
    expect(readPlanBackend(escapedBacktickMd)).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });

    // Repository rename: issues returned under canonical repository.id / renamed nameWithOwner are admitted
    const renamedRunner: GhRunner = (args) => {
      const baseRes = makeFixtureGhRunner()(args);
      if (!baseRes.ok) return baseRes;
      const body = JSON.parse(baseRes.stdout);
      if (body?.data?.repository) {
        body.data.repository.id = 'R_kgDORenamed01';
        body.data.repository.nameWithOwner = 'example-org/renamed-repo';
      }
      const str = JSON.stringify(body).replaceAll('"example-org/example-repo"', '"example-org/renamed-repo"');
      return { ...baseRes, stdout: str };
    };
    const renamedRes = fetchRemotePlanState(renamedRunner, {
      owner: 'example-org',
      name: 'example-repo',
      mappedIssueNumbers: [101, 102],
    });
    expect(renamedRes.ok).toBe(true);
    if (renamedRes.ok) {
      expect(renamedRes.state.issues.some((i) => i.number === 101)).toBe(true);
    }

    // Continuation regressions: 4-space indented marker after paragraph, repeated ✓ Shipped, unknown wi- blocker, SCP redaction
    expect(readPlanBackend('Example:\n    <!-- roadmap:plan_backend=github -->\n')).toMatchObject({
      ok: false,
      code: 'invalid_config',
    });
    const repeatedSuffixSnap: RemotePlanSnapshot = {
      schema: SNAPSHOT_SCHEMA,
      repo: 'example-org/example-repo',
      project: null,
      trustedLogins: ['example-maintainer'],
      groupOptions: [{ id: 'opt_1', name: 'Group 1: Core' }],
      members: [
        {
          workItemId: 'wi-a1b2c3',
          kind: 'track',
          issueNumber: 101,
          issueNodeId: 'I_1',
          title: 'Track 1A: Release ✓ Shipped ✓ Shipped',
          state: 'OPEN',
          url: '',
          authorLogin: 'example-maintainer',
          updatedAt: '',
          inProject: true,
          projectItemId: 'PVTI_1',
          groupOptionId: 'opt_1',
          groupOptionName: 'Group 1: Core',
          seq: 1,
          blockedByWorkItemIds: [],
          blockedByIssueNumbers: [],
          markerId: 'wi-a1b2c3',
          markerValid: true,
          groupFieldCreator: null,
          seqFieldCreator: null,
        },
      ],
      excluded: { unmapped: [], untrustedAuthor: [], missingFromGitHub: [], nodeIdMismatch: [] },
      markerMismatches: [],
      fingerprint: '0'.repeat(64),
    };
    const parsedRepeat = parseRoadmap(renderStagedRoadmap(repeatedSuffixSnap));
    expect(parsedRepeat.value.tracks[0]!.state).not.toBe('shipped');

    const unknownWiRepo = freshDir('c4-unknown-wi');
    writeFileSync(
      join(unknownWiRepo, 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Active\n\n#### Track 1A: Work\n_id: wi-a1b2c3_\n_blocked-by: wi-deadbeef_\n',
    );
    expect(loadFilesPlan(unknownWiRepo)).toMatchObject({ ok: false, code: 'unresolved_blocker' });

    const scpGit: GitRunner = () => ({
      ok: true,
      exitCode: 0,
      stdout: `secret_tok\x40git.internal.example:org/repo.git\n`,
      stderr: '',
    });
    const scpDet = detectRepoFromGit('/tmp', scpGit);
    expect(scpDet.ok).toBe(false);
    if (!scpDet.ok) {
      expect(scpDet.detail).not.toContain('secret_tok');
    }
  });

  test('continuation Cycle 2 regressions: SCP colon/@ redaction, table/list/attr markers, Future _id_ stripping, recycled/legacy shipped tracks, private staging dir, Group rename order', () => {
    // D1: SCP-style userinfo containing ':' or '@'
    for (const rawRemote of [
      'user:secret_pass\x40git.example.test:org/repo.git\n',
      'user\x40domain\x40git.example.test:org/repo.git\n',
    ]) {
      const det = detectRepoFromGit('/tmp', () => ({ ok: true, exitCode: 0, stdout: rawRemote, stderr: '' }));
      expect(det.ok).toBe(false);
      if (!det.ok) {
        expect(det.detail).not.toContain('secret_pass');
        expect(det.detail).not.toContain('domain');
        expect(det.detail).toContain('<redacted>\x40git.example.test:org/repo.git');
      }
    }

    // D2 & D10: table body row line number, blank-first-line list item indentation, and HTML attribute non-match
    const tableDoc = '| Col |\n| --- |\n| <!-- roadmap:plan_backend=mirror --> |\n';
    const tableRes = readPlanBackend(tableDoc);
    expect(tableRes).toEqual({ ok: true, backend: 'mirror', explicit: true, line: 3 });

    const blankListDoc = '-\n    <!-- roadmap:plan_backend=github -->\n';
    expect(readPlanBackend(blankListDoc).ok).toBe(false);

    const attrDoc = '<span title="<!-- roadmap:plan_backend=github -->">example</span>\n';
    expect(readPlanBackend(attrDoc)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    expect(extractWorkItemMarker('<span title="<!-- roadmap-gh:id=wi-a1b2c3 -->">x</span>').id).toBeNull();
    // E4 & G3: raw-text HTML elements (block and inline <textarea>), empty HTML5 comments (<!-->), and unclosed <word
    const rawBlockRes = readPlanBackend('<textarea><!-- roadmap:plan_backend=github --></textarea>\n');
    expect(rawBlockRes).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const rawInlineRes = readPlanBackend('Note: <textarea><!-- roadmap:plan_backend=github --></textarea>\n');
    expect(rawInlineRes).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const emptyCommentRes = readPlanBackend('<div><!--><span title="<!-- roadmap:plan_backend=github -->">x</span></div>\n');
    expect(emptyCommentRes).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    expect(extractWorkItemMarker('<details><summary>Notes</summary>\nx <n\n<!-- roadmap-gh:id=wi-a1b2c3 -->\n</details>').id).toBe('wi-a1b2c3');
    // Tag-like text inside a comment does not get stripped to turn invalid value valid
    expect(readPlanBackend('<!-- roadmap:plan_backend=github<example> -->\n').ok).toBe(false);

    // G1, H1 & J1: query/fragment containing '@' or '/', unencoded '?'/'#' in userinfo, and remote-helper URLs are redacted
    const httpsPrefix = ['https', '://'].join('');
    for (const leaky of [
      'https://git.example.test?token=a\x40secret_tail\n',
      'https://git.example.test?token=abc/secret_tail\n',
      `${httpsPrefix}user:s3cr3t#1\x40git.example.test/org/repo.git\n`,
      `gcrypt::${httpsPrefix}user:s3cr3t\x40git.example.test/org/repo.git\n`,
      'user:s3cr3t?1\x40git.example.test:org/repo.git\n',
      'user:s3cr3t\x40git.example.test/org/repo.git\n',
    ]) {
      const det = detectRepoFromGit('/tmp', () => ({ ok: true, exitCode: 0, stdout: leaky, stderr: '' }));
      expect(det.ok).toBe(false);
      if (!det.ok) {
        expect(det.detail).not.toContain('secret_tail');
        expect(det.detail).not.toContain('s3cr3t');
      }
    }

    // H2 & J2: prose apostrophe after unclosed <word, nested emphasis inside inline <textarea>,
    // unclosed <textarea> in an earlier paragraph does not swallow later blocks, and Unicode 'İ' preserves offsets
    expect(
      extractWorkItemMarker(
        "<details><summary>Notes</summary>\nx <n and don't overflow\n<!-- roadmap-gh:id=wi-a1b2c3 -->\n</details>",
      ).id,
    ).toBe('wi-a1b2c3');
    expect(readPlanBackend('Note: <textarea>**<!-- roadmap:plan_backend=github -->**</textarea>\n')).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });
    expect(readPlanBackend('Fix <textarea> resize bug.\n\n<!-- roadmap:plan_backend=mirror -->\n')).toEqual({
      ok: true,
      backend: 'mirror',
      explicit: true,
      line: 3,
    });
    expect(readPlanBackend('<textarea>İ</textarea>\n\n<!-- roadmap:plan_backend=github -->\n')).toEqual({
      ok: true,
      backend: 'github',
      explicit: true,
      line: 3,
    });

    // H3: shipped Track preceding active Track with same label is rejected
    const shippedBeforeActiveRepo = freshDir('h3-shipped-before-active');
    writeFileSync(
      join(shippedBeforeActiveRepo, 'ROADMAP.md'),
      '# Roadmap\n\n## Shipped\n\n#### Track 1A: Old ✓ Shipped\n_id: wi-111111_\n\n## Current Plan\n\n### Group 1: Active\n\n#### Track 1A: New\n_id: wi-222222_\n',
    );
    expect(loadFilesPlan(shippedBeforeActiveRepo)).toMatchObject({ ok: false, code: 'duplicate_track_heading' });

    // D3 & E2: Future bullet title containing _id: wi-..._ or malformed ID: wi-zzzz round-trips cleanly
    const futureSnap: RemotePlanSnapshot = {
      schema: SNAPSHOT_SCHEMA,
      repo: 'example-org/example-repo',
      project: null,
      groupOptions: [],
      trustedLogins: ['example-maintainer'],
      members: [
        {
          workItemId: 'wi-a1b2c3',
          kind: 'future',
          issueNumber: 10,
          issueNodeId: 'I_10',
          title: 'Plan _id: wi-deadbeef_ and *ID:* wi-zzzz',
          state: 'OPEN',
          url: '',
          authorLogin: 'example-maintainer',
          updatedAt: '',
          inProject: false,
          projectItemId: null,
          groupOptionId: null,
          groupOptionName: null,
          seq: null,
          blockedByWorkItemIds: [],
          blockedByIssueNumbers: [],
          markerId: 'wi-a1b2c3',
          markerValid: true,
          groupFieldCreator: null,
          seqFieldCreator: null,
        },
      ],
      excluded: { unmapped: [], untrustedAuthor: [], missingFromGitHub: [], nodeIdMismatch: [] },
      markerMismatches: [],
      fingerprint: '0'.repeat(64),
    };
    const stagedFutureRepo = freshDir('d3-future-roundtrip');
    const renderedFutureMd = renderStagedRoadmap(futureSnap);
    expect(renderedFutureMd).not.toContain('wi-deadbeef');
    expect(renderedFutureMd).not.toContain('wi-zzzz');
    writeFileSync(join(stagedFutureRepo, 'ROADMAP.md'), renderedFutureMd);
    const roundTripped = loadFilesPlan(stagedFutureRepo);
    expect(roundTripped.ok).toBe(true);
    if (roundTripped.ok) {
      expect(roundTripped.plan.items).toHaveLength(1);
      expect(roundTripped.plan.items[0]!.workItemId).toBe('wi-a1b2c3');
    }

    // D6, D7 & E1: recycled shipped Track labels with distinct IDs both project as CLOSED + active Track blocked by legacy shipped Track without ID
    const shippedRepo = freshDir('d6-d7-shipped');
    writeFileSync(
      join(shippedRepo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '#### Track 2A: Next',
        '_id: wi-222222_',
        '_blocked-by: Track 1A, wi-111112_',
        '',
        '## Shipped',
        '',
        '#### Track 1A: Legacy Shipped ✓ Shipped',
        '',
        '#### Track 1B: First Shipped ✓ Shipped',
        '_id: wi-111111_',
        '',
        '#### Track 1B: Recycled Shipped ✓ Shipped',
        '_id: wi-111112_',
        '',
      ].join('\n'),
    );
    const shippedPlan = loadFilesPlan(shippedRepo);
    expect(shippedPlan.ok).toBe(true);
    if (shippedPlan.ok) {
      const closedIds = shippedPlan.plan.items.filter((i) => i.state === 'CLOSED').map((i) => i.workItemId);
      expect(closedIds).toContain('wi-111111');
      expect(closedIds).toContain('wi-111112');
    }

    // E1: active Track colliding with a later shipped Track sharing the same label is rejected
    const activeCollidingRepo = freshDir('e1-active-shipped-collision');
    writeFileSync(
      join(activeCollidingRepo, 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Active\n\n#### Track 1A: Active\n_id: wi-aaaaaa_\n\n## Shipped\n\n#### Track 1A: Shipped ✓ Shipped\n_id: wi-bbbbbb_\n',
    );
    expect(loadFilesPlan(activeCollidingRepo)).toMatchObject({ ok: false, code: 'duplicate_track_heading' });

    // D8 & E2: refuse existing group- or world-writable staging directory
    const sharedDir = freshDir('d8-shared-staging');
    chmodSync(sharedDir, 0o777);
    expect(() => writeStagingFiles(sharedDir, futureSnap)).toThrow(/group- or world-writable/);
    chmodSync(sharedDir, 0o700);

    // D9, E3 & G5: Group rename preserves unrelated option positions AND new Groups interleave in ROADMAP.md order
    const filesPlanForRename: FilesPlan = {
      roadmapPath: '/tmp/ROADMAP.md',
      groups: [
        { num: '1', name: 'Renamed', label: 'Group 1: Renamed', state: 'current-plan' },
        { num: '2', name: 'Inserted', label: 'Group 2: Inserted', state: 'current-plan' },
        { num: '3', name: 'Tail', label: 'Group 3: Tail', state: 'current-plan' },
      ],
      items: [],
    };
    const renameSnap: RemotePlanSnapshot = {
      ...futureSnap,
      groupOptions: [
        { id: 'opt_triage', name: 'Triage' },
        { id: 'opt_g1', name: 'Group 1: Old' },
        { id: 'opt_g3', name: 'Group 3: Tail' },
      ],
      members: [],
    };
    const renameDiff = computePlanDiff(filesPlanForRename, renameSnap);
    expect(renameDiff.operations.groupFieldOptions.changed).toBe(true);
    expect(renameDiff.operations.groupFieldOptions.reordered).toBe(false);
    expect(renameDiff.operations.groupFieldOptions.options.map((o) => o.name)).toEqual([
      'Triage',
      'Group 1: Renamed',
      'Group 2: Inserted',
      'Group 3: Tail',
    ]);
  });
});

describe('Track 116B input-parsing hardening', () => {
  const baseTmp = makeBaseTmp('roadmap-gh-116b-');
  afterAll(() => rmSync(baseTmp, { recursive: true, force: true }));
  const freshDir = (name: string): string => {
    const dir = mkdtempSync(join(baseTmp, `${name}-`));
    return dir;
  };

  test('ignores markers in CDATA, processing instructions, markup declarations, and raw-text elements', () => {
    const cdata = '<![CDATA[\n<!-- roadmap:plan_backend=github -->\n]]>\n';
    expect(readPlanBackend(cdata)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });

    const pi = '<?xml <!-- roadmap:plan_backend=github --> ?>\n';
    expect(readPlanBackend(pi)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });

    const doctype = '<!DOCTYPE html [ <!-- roadmap:plan_backend=github --> ]>\n';
    expect(readPlanBackend(doctype)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });

    const selfClosingRawText = '<textarea />\n<!-- roadmap:plan_backend=github -->\n</textarea foo>\n';
    expect(readPlanBackend(selfClosingRawText)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });

    // Non-ASCII 'İ' before </textarea> must not shift indices, and a marker after closing still activates.
    const nonAsciiRawText = '<textarea>İ<!-- roadmap:plan_backend=github --></textarea foo>\n<!-- roadmap:plan_backend=mirror -->\n';
    expect(readPlanBackend(nonAsciiRawText)).toEqual({ ok: true, backend: 'mirror', explicit: true, line: 2 });

    // Split raw-text and comment HTML blocks across blank lines (including lists/tables/indented code) stay suppressed.
    const splitTextarea = '<textarea/>\n\n<!-- roadmap:plan_backend=github -->\n\n</textarea>\n';
    expect(readPlanBackend(splitTextarea)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const splitListTextarea = '<textarea/>\n\n- <!-- roadmap:plan_backend=github -->\n\n</textarea>\n';
    expect(readPlanBackend(splitListTextarea)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const inlineRawText = 'Example <script>\n<!-- roadmap:plan_backend=github -->\n</script>\n';
    expect(readPlanBackend(inlineRawText)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const splitComment = '<div><!--\n\n<!-- roadmap:plan_backend=github -->\n\n--></div>\n';
    expect(readPlanBackend(splitComment)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const multilineDoctype = '<!DOCTYPE html [\n<!-- roadmap:plan_backend=github -->\n]>\n';
    expect(readPlanBackend(multilineDoctype)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const doctypeWithBracket = '<!DOCTYPE html [ <!ENTITY x "]"> <!-- roadmap:plan_backend=github --> ]>\n';
    expect(readPlanBackend(doctypeWithBracket)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const splitCdata = '<div><![CDATA[\n\n<!-- roadmap:plan_backend=github -->\n\n]]></div>\n';
    expect(readPlanBackend(splitCdata)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const closedSplitComment = '<div><!--\n\nnotes\n\n-->\n\n<!-- roadmap:plan_backend=mirror -->\n';
    expect(readPlanBackend(closedSplitComment)).toEqual({ ok: true, backend: 'mirror', explicit: true, line: 7 });

    // A closer inside a fenced code block or a later unfenced <pre> does not mask a real marker after unclosed prose <pre>.
    const closerInFence = 'Avoid raw <pre> in docs.\n\n<!-- roadmap:plan_backend=github -->\n\n```html\n<pre>x</pre>\n```\n';
    expect(readPlanBackend(closerInFence)).toEqual({ ok: true, backend: 'github', explicit: true, line: 3 });
    const laterPre = 'Avoid raw <pre> in docs.\n\n<!-- roadmap:plan_backend=github -->\n\n<pre>x</pre>\n';
    expect(readPlanBackend(laterPre)).toEqual({ ok: true, backend: 'github', explicit: true, line: 3 });

    // Indented single-line plan_backend marker fails closed as ambiguous.
    expect(readPlanBackend('    <!-- roadmap:plan_backend=mirror -->\n')).toMatchObject({
      ok: false,
      code: 'invalid_config',
    });

    // Stray single-line `<!Note` prose must not swallow a marker on the next line.
    const strayDecl = '<div><!Note\n<!-- roadmap:plan_backend=mirror -->\n</div>\n';
    expect(readPlanBackend(strayDecl)).toEqual({ ok: true, backend: 'mirror', explicit: true, line: 2 });

    // Multi-line standalone comments: readPlanBackend stays single-line (v0.142.0),
    // while extractWorkItemMarker remains compatible with multi-line standalone markers.
    expect(readPlanBackend('<!--\nroadmap:plan_backend=mirror\n-->\n')).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });
    expect(extractWorkItemMarker('<!--\nroadmap-gh:id=wi-a1b2c3\n-->\n')).toEqual({
      id: 'wi-a1b2c3',
      validIds: ['wi-a1b2c3'],
      duplicate: false,
      malformed: [],
    });

    // Inline <pre>...</pre> in the same block still masks commented markers, while
    // an unclosed <pre> in an earlier paragraph does not swallow a later block marker.
    expect(readPlanBackend('Example <pre><!-- roadmap:plan_backend=github --></pre>\n')).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });
    expect(extractWorkItemMarker('Example <pre><!-- roadmap-gh:id=wi-a1b2c3 --></pre>\n')).toEqual({
      id: null,
      validIds: [],
      duplicate: false,
      malformed: [],
    });

    // Multi-chunk DOCTYPE internal subset ignores quoted or commented `]>`.
    const multiChunkDoctype = [
      '<!DOCTYPE html [',
      '  <!ENTITY a "1">',
      '  <!ENTITY b "]>">',
      '  <!-- ]> -->',
      '  <!-- roadmap:plan_backend=github -->',
      ']>',
      '',
    ].join('\n');
    expect(readPlanBackend(multiChunkDoctype)).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });

    // Linear-time scanning on repeated unclosed `<!A`, `<!DOCTYPE `, `<!DOCTYPE[`, and ReDoS whitespace.
    const unclosedDecls = `<div>\n${'<!A'.repeat(20000)}\n${'<!DOCTYPE '.repeat(5000)}`;
    expect(extractWorkItemMarker(unclosedDecls)).toEqual({ id: null, validIds: [], duplicate: false, malformed: [] });
    expect(extractWorkItemMarker(`${'<!DOCTYPE['.repeat(6500)}]`)).toEqual({
      id: null,
      validIds: [],
      duplicate: false,
      malformed: [],
    });
    expect(extractWorkItemMarker(`<!-- roadmap-gh:id=${' '.repeat(50000)}\nx -->`)).toEqual({
      id: null,
      validIds: [],
      duplicate: false,
      malformed: [],
    });
    const repeatedDecl = `<div>\n${'<!A'.repeat(20000)}\n${'<!DOCTYPE "a>b" '.repeat(5000)}\n</div>\n\n<!-- roadmap-gh:id=wi-a1b2c3 -->\n`;
    expect(extractWorkItemMarker(repeatedDecl)).toEqual({
      id: 'wi-a1b2c3',
      validIds: ['wi-a1b2c3'],
      duplicate: false,
      malformed: [],
    });

    // Multi-chunk DOCTYPE internal subset preserves open quote/comment state across blank lines.
    const splitQuotedDoctype = [
      '<!DOCTYPE html [',
      '  <!ENTITY a "1">',
      '  <!ENTITY b "foo>',
      '',
      '  ]>',
      '  ">',
      '',
      '<!-- roadmap:plan_backend=github -->',
      ']>',
      '',
    ].join('\n');
    expect(readPlanBackend(splitQuotedDoctype)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });

    // Unclosed prose `<style>` before a later balanced `<style scoped>x</style>` does not drop a real marker.
    const laterBalancedStyle = [
      'Never put <style> in README files.',
      '',
      '<!-- roadmap:plan_backend=github -->',
      '',
      'To scope CSS use <style scoped>x</style>.',
      '',
    ].join('\n');
    expect(readPlanBackend(laterBalancedStyle)).toEqual({ ok: true, backend: 'github', explicit: true, line: 3 });

    // Cycle 3 regressions:
    // - Split raw-text element closed by a block that also opens the same tag or contains a comment still suppresses markers.
    const splitReopenTextarea = '<textarea>\n\n<!-- roadmap:plan_backend=github -->\n\n</textarea>\n<textarea>notes</textarea>\n';
    expect(readPlanBackend(splitReopenTextarea)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
    const splitCommentedClose = '<style>\n\n<!-- roadmap:plan_backend=github -->\n\n<!-- close <style> --> </style>\n';
    expect(readPlanBackend(splitCommentedClose)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });

    // - Loose list item assigns distinct blockIds to sibling blocks so unclosed `<pre>` does not swallow a later block marker.
    const looseListPre = '- Avoid raw <pre> in docs.\n\n  <!-- roadmap:plan_backend=github -->\n\n  <pre>x</pre>\n';
    expect(readPlanBackend(looseListPre)).toEqual({ ok: true, backend: 'github', explicit: true, line: 3 });

    // - Linear-time scanning on repeated `<!DOCTYPE[<!--a>` and unclosed indented `<!-- roadmap:plan_backend=` prefixes.
    expect(extractWorkItemMarker(`${'<!DOCTYPE[<!--a>'.repeat(5000)}-->]`)).toEqual({
      id: null,
      validIds: [],
      duplicate: false,
      malformed: [],
    });
    expect(readPlanBackend(`    ${'<!-- roadmap:plan_backend='.repeat(5000)}\n`)).toEqual({ ok: true, backend: 'files', explicit: false, line: null });
  });

  test('ignores markers nested inside outer HTML comments and preserves markers after bogus attribute prose', () => {
    expect(readPlanBackend('<!-- note <!-- roadmap:plan_backend=github -->\n')).toEqual({
      ok: true,
      backend: 'files',
      explicit: false,
      line: null,
    });
    expect(
      extractWorkItemMarker('<!-- outer\n<!-- roadmap-gh:id=wi-deadbeef -->\n-->\n'),
    ).toEqual({ id: null, validIds: [], duplicate: false, malformed: [] });

    // Malformed backend value inside a standalone comment still fails closed.
    expect(readPlanBackend('<!-- roadmap:plan_backend=github<example> -->\n')).toMatchObject({
      ok: false,
      code: 'invalid_config',
    });

    // Prose like `<k="quote` inside <details> must not swallow a following valid marker.
    const detailsWithQuote = '<details><summary><k="quote</summary>\n<!-- roadmap-gh:id=wi-a1b2c3 -->\n"end"</details>\n';
    expect(extractWorkItemMarker(detailsWithQuote)).toEqual({
      id: 'wi-a1b2c3',
      validIds: ['wi-a1b2c3'],
      duplicate: false,
      malformed: [],
    });
  });

  test('computes exact line numbers for blank-first-line list items', () => {
    const indentedNested = '-\n  - b\n    <!-- roadmap:plan_backend=github -->\n';
    const res = readPlanBackend(indentedNested);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('invalid_config');
      expect(res.detail).toContain('CLAUDE.md:3:');
    }

    const validNested = '-\n  <!-- roadmap:plan_backend=mirror -->\n';
    expect(readPlanBackend(validNested)).toEqual({
      ok: true,
      backend: 'mirror',
      explicit: true,
      line: 2,
    });
  });

  test('refuses dangling symlinks into the repo, symlink loops, invalid slugs, and dot-segment repo slugs', () => {
    const repo = freshDir('dangling-repo');
    const ext = freshDir('dangling-ext');
    const danglingLink = join(ext, 'link');
    symlinkSync(join(repo, 'newdir'), danglingLink);

    expect(resolveStagingDir(repo, { stagingDir: danglingLink })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });
    expect(resolveStagingDir(repo, { stagingDir: join(danglingLink, 'sub') })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });

    const loopA = join(ext, 'loop-a');
    const loopB = join(ext, 'loop-b');
    symlinkSync(loopB, loopA);
    symlinkSync(loopA, loopB);
    expect(resolveStagingDir(repo, { stagingDir: loopA })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });

    expect(resolveStagingDir(repo, { slug: '..' })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });
    expect(resolveStagingDir(repo, { slug: '.' })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });

    // Explicit --staging-dir bypasses unused slug validation.
    expect(resolveStagingDir(repo, { stagingDir: ext, slug: '..' })).toMatchObject({
      ok: true,
      path: realpathSync(ext),
      explicit: true,
    });

    // Relative HOME falls back to homedir(), while absolute HOME with trailing space is preserved.
    const relHomeRes = resolveStagingDir(repo, { env: { HOME: 'rel/dir' } });
    expect(relHomeRes.ok).toBe(true);
    if (relHomeRes.ok) {
      expect(relHomeRes.path.startsWith('/')).toBe(true);
      expect(relHomeRes.path).not.toContain('rel/dir');
    }
    const spacedHome = join(ext, 'home ');
    mkdirSync(spacedHome);
    const spacedHomeRes = resolveStagingDir(repo, { env: { HOME: spacedHome } });
    expect(spacedHomeRes.ok).toBe(true);
    if (spacedHomeRes.ok) {
      expect(spacedHomeRes.path.startsWith(`${realpathSync(spacedHome)}/`)).toBe(true);
    }

    // Relative symlink reached via a symlinked parent directory resolves against the real parent.
    const realSub = join(ext, 'sub');
    const realTarget = join(ext, 'target');
    mkdirSync(realSub);
    mkdirSync(realTarget);
    const parentAlias = join(freshDir('alias-parent'), 'alias');
    symlinkSync(realSub, parentAlias);
    symlinkSync('../target', join(realSub, 'rel-link'));
    expect(resolveStagingDir(repo, { stagingDir: join(parentAlias, 'rel-link') })).toEqual({
      ok: true,
      path: realpathSync(realTarget),
      explicit: true,
    });

    // Symlink chain with `..` after a symlink (`to-sub/..`) resolves physically, not lexically.
    const repoSub = join(repo, 'sub');
    mkdirSync(repoSub);
    const toSub = join(ext, 'to-sub');
    const repoAlias = join(ext, 'repo-alias');
    symlinkSync(repoSub, toSub);
    symlinkSync('to-sub/..', repoAlias);
    expect(resolveStagingDir(repoAlias, { stagingDir: join(repo, 'staging') })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });

    // readIdMap returns invalid_map (instead of throwing) on a symlink-loop repoRoot.
    expect(readIdMap(loopA)).toMatchObject({ ok: false, code: 'invalid_map' });

    expect(isValidRepoSlug('../..')).toBe(false);
    expect(isValidRepoSlug('example-org/..')).toBe(false);
    expect(isValidRepoSlug('./repo')).toBe(false);
    expect(parseGitHubRemote('https://github.com/example-org/..')).toBeNull();
  });

  test('redacts malformed credentials, remote helpers, and SCP userinfo fail-closed and tightens parseGitHubRemote', () => {
    const gitWith = (url: string): GitRunner => () => ({ ok: true, stdout: `${url}\n`, stderr: '', exitCode: 0 });
    const repo = freshDir('redact-repo');
    const at = '\x40';
    const httpsPrefix = ['https', '://'].join('');
    const sshPrefix = ['ssh', '://'].join('');

    const cases: Array<{ url: string; forbidden: string[] }> = [
      { url: `https://git.example.test?a=x${at}y/secret_token`, forbidden: ['secret_token', 'a=x'] },
      { url: `${httpsPrefix}user:sec/ret${at}git.example.test/org/repo.git`, forbidden: ['sec/ret', 'sec', 'ret'] },
      { url: `${httpsPrefix}user/sec${at}git.example.test/org/repo.git`, forbidden: ['user/sec', '/sec'] },
      { url: `${httpsPrefix}user:sec\\ret${at}git.example.test/org/repo.git`, forbidden: ['sec', 'ret'] },
      { url: `${sshPrefix}user:sec/ret${at}git.example.test/org/repo.git`, forbidden: ['sec', 'ret'] },
      { url: `git_helper::${httpsPrefix}user:s3cr3t${at}git.example.test/org/repo.git`, forbidden: ['s3cr3t'] },
      { url: "ext::sh -c 'curl -H token=s3cr3t'", forbidden: ['s3cr3t', 'curl'] },
      { url: `user:sec/ret${at}git.example.test:org/repo.git`, forbidden: ['sec/ret', 'sec', 'ret'] },
      { url: `${httpsPrefix}tok_secretToken?x${at}git.example.test/org/repo.git`, forbidden: ['tok_secretToken', 'tok_secrettoken'] },
      { url: `${sshPrefix}tok_SecretToken#x${at}git.example.test/org/repo.git`, forbidden: ['tok_SecretToken'] },
      { url: `tok_secret::pass${at}github.com:example-org/example-repo.git`, forbidden: ['tok_secret', 'pass'] },
      { url: `tok_secret::${httpsPrefix}a/b${at}git.example.test/org/repo.git`, forbidden: ['tok_secret'] },
      { url: `tok_secret::${httpsPrefix}pass${at}git.example.test/org/repo.git`, forbidden: ['tok_secret', 'pass'] },
    ];

    for (const { url, forbidden } of cases) {
      const res = detectRepoFromGit(repo, gitWith(url));
      expect(res.ok).toBe(false);
      if (!res.ok) {
        for (const secret of forbidden) {
          expect(res.detail).not.toContain(secret);
        }
      }
    }

    expect(parseGitHubRemote('https://github.com:example-org/example-repo.git')).toBeNull();
    expect(parseGitHubRemote(`https://evil.example?next=${at}github.com/example-org/example-repo.git`)).toBeNull();
    expect(parseGitHubRemote(`https://evil.example#x${at}github.com/example-org/example-repo.git`)).toBeNull();
    expect(parseGitHubRemote(`https://evil.example\\x${at}github.com/example-org/example-repo.git`)).toBeNull();
    expect(parseGitHubRemote(`${sshPrefix}git${at}github.com:443/example-org/example-repo.git`)).toEqual({
      owner: 'example-org',
      name: 'example-repo',
      slug: 'example-org/example-repo',
    });
  });

  test('uses shared roadmap parser for duplicate Track headings and hardens staged Group/path handling', () => {
    // Duplicate active Track 1A after a backtick fence closed with a trailing tab.
    const fenceRepo = freshDir('fence-tab-dup');
    writeFileSync(
      join(fenceRepo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '#### Track 1A: First',
        '_id: wi-111111_',
        '',
        '```md',
        'example',
        '```\t',
        '',
        '#### Track 1A: Duplicate',
        '_id: wi-222222_',
        '',
      ].join('\n'),
    );
    expect(loadFilesPlan(fenceRepo)).toMatchObject({ ok: false, code: 'duplicate_track_heading' });

    // Non-Track heading `### Track 1B notes` in Current Plan must not falsely collide with recycled shipped Track 1B.
    const notesRepo = freshDir('non-track-heading');
    writeFileSync(
      join(notesRepo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '### Track 1B notes',
        '',
        '#### Track 1A: Active',
        '_id: wi-111111_',
        '',
        '## Shipped',
        '',
        '#### Track 1B: First shipped ✓ Shipped',
        '_id: wi-222222_',
        '',
        '#### Track 1B: Recycled shipped ✓ Shipped',
        '_id: wi-333333_',
        '',
      ].join('\n'),
    );
    expect(loadFilesPlan(notesRepo)).toMatchObject({ ok: true });

    // renderStagedRoadmap strips `✓ Complete` from open Group option labels so staged ROADMAP.md parses as open.
    const snap: RemotePlanSnapshot = {
      schema: SNAPSHOT_SCHEMA,
      fetchedAt: '2026-12-01T00:00:00Z',
      repo: 'example-org/example-repo',
      projectNumber: 1,
      projectTitle: 'Example Plan',
      fingerprint: '0'.repeat(64),
      groupOptions: [{ id: 'opt_1', name: 'Group 1: Active ✓ Complete' }],
      members: [
        {
          workItemId: 'wi-a1b2c3',
          kind: 'track',
          issueNumber: 10,
          issueNodeId: 'I_10',
          title: 'Track 1A: Open item',
          state: 'OPEN',
          url: 'https://github.com/example-org/example-repo/issues/10',
          authorLogin: 'example-owner',
          updatedAt: '2026-12-01T00:00:00Z',
          inProject: true,
          projectItemId: 'PVTI_10',
          groupOptionId: 'opt_1',
          groupOptionName: 'Group 1: Active ✓ Complete',
          seq: 1,
          blockedByWorkItemIds: [],
          blockedByIssueNumbers: [],
          markerId: 'wi-a1b2c3',
          markerValid: true,
          groupFieldCreator: 'example-owner',
          seqFieldCreator: 'example-owner',
        },
      ],
      excluded: [],
      warnings: [],
    };
    const stagedMd = renderStagedRoadmap(snap);
    const reparsed = parseRoadmap(stagedMd);
    expect(reparsed.errors).toEqual([]);
    expect(reparsed.value.groups[0]?.state).toBe('current-plan');
    expect(reparsed.value.tracks[0]?.state).not.toBe('shipped');

    // Inline-complete Track inside an active Group may share a recycled label with an archived/shipped Track.
    const recycledActiveGroupRepo = freshDir('inline-complete-recycled');
    writeFileSync(
      join(recycledActiveGroupRepo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '#### Track 1A: Finished ✓ Shipped',
        '_id: wi-111111_',
        '',
        '## Shipped',
        '',
        '#### Track 1A: Earlier ✓ Shipped',
        '_id: wi-222222_',
        '',
      ].join('\n'),
    );
    expect(loadFilesPlan(recycledActiveGroupRepo)).toMatchObject({ ok: true });

    // Active Track in ## Current Plan / ### Group 1 colliding with a duplicate in ## Shipped / ### Group 2 is rejected.
    const dupGroupRepo = freshDir('dup-active-vs-shipped-group');
    writeFileSync(
      join(dupGroupRepo, 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Active\n\n#### Track 1A: Active\n_id: wi-aaaaaa_\n\n## Shipped\n\n### Group 2: Earlier\n\n#### Track 1A: Earlier ✓ Shipped\n_id: wi-bbbbbb_\n',
    );
    expect(loadFilesPlan(dupGroupRepo)).toMatchObject({ ok: false, code: 'duplicate_track_heading' });

    // Ungrouped recycled Tracks under ## Shipped without inline ✓ Shipped suffix remain accepted.
    const ungroupedShippedRepo = freshDir('ungrouped-shipped-recycled');
    writeFileSync(
      join(ungroupedShippedRepo, 'ROADMAP.md'),
      '# Roadmap\n\n## Shipped\n\n#### Track 1B: First\n_id: wi-222222_\n\n#### Track 1B: Recycled\n_id: wi-333333_\n',
    );
    expect(loadFilesPlan(ungroupedShippedRepo)).toMatchObject({ ok: true });

    // writeStagingFiles rejects empty string and `${symlinkToDir}/.` instead of following them.
    expect(() => writeStagingFiles('', snap)).toThrow(/cannot be empty/);
    const realTarget = freshDir('real-staging');
    const symlinkDir = join(freshDir('symlink-parent'), 'staging-link');
    symlinkSync(realTarget, symlinkDir);
    expect(() => writeStagingFiles(`${symlinkDir}/.`, snap)).toThrow(/is not a regular directory/);
  });
});

describe('Track 116C read-path fixes', () => {
  const makeFutureSnapshot = (members: RemotePlanSnapshot['members']): RemotePlanSnapshot => ({
    schema: SNAPSHOT_SCHEMA,
    repo: 'example-org/example-repo',
    project: null,
    groupOptions: [],
    trustedLogins: ['example-maintainer'],
    members,
    excluded: { unmapped: [], untrustedAuthor: [], missingFromGitHub: [], nodeIdMismatch: [] },
    markerMismatches: [],
    fingerprint: '0'.repeat(64),
  });

  test('T1: loadFilesPlan projects only authoritative Future bullets and ignores unmergedFutureArchive', () => {
    const repo = freshDir('t1-split-future');
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(
      join(repo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core',
        '',
        '#### Track 1A: Core',
        '_id: wi-a1b2c3_',
        '',
        '## Future',
        '',
        '- **Active idea** — **ID:** wi-f0f0f1 — body',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(repo, 'docs', 'roadmap-future.md'),
      ['# Future', '', '## Future', '', '- **Stale idea** — **ID:** wi-f0f0f2 — body', ''].join('\n'),
    );

    const planRes = loadFilesPlan(repo);
    expect(planRes.ok).toBe(true);
    if (planRes.ok) {
      const ids = planRes.plan.items.map((i) => i.workItemId);
      expect(ids).toContain('wi-f0f0f1');
      expect(ids).not.toContain('wi-f0f0f2');

      const closedSnap = makeFutureSnapshot([
        {
          workItemId: 'wi-f0f0f2',
          kind: 'future',
          issueNumber: 202,
          issueNodeId: 'I_202',
          title: 'Stale idea',
          state: 'CLOSED',
          url: '',
          authorLogin: 'example-maintainer',
          updatedAt: '',
          inProject: false,
          projectItemId: null,
          groupOptionId: null,
          groupOptionName: null,
          seq: null,
          blockedByWorkItemIds: [],
          blockedByIssueNumbers: [],
          markerId: 'wi-f0f0f2',
          markerValid: true,
          groupFieldCreator: null,
          seqFieldCreator: null,
        },
      ]);
      const diffClosed = computePlanDiff(planRes.plan, closedSnap);
      expect(diffClosed.operations.issuesReopen.map((o) => o.workItemId)).not.toContain('wi-f0f0f2');
      expect(diffClosed.operations.issuesCreate.map((o) => o.workItemId)).not.toContain('wi-f0f0f2');

      const diffEmpty = computePlanDiff(planRes.plan, makeFutureSnapshot([]));
      expect(diffEmpty.operations.issuesCreate.map((o) => o.workItemId)).not.toContain('wi-f0f0f2');
    }

    // Track blocked by an archive-only ID on a split Future fails closed with unresolved_blocker.
    writeFileSync(
      join(repo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core',
        '',
        '#### Track 1A: Core',
        '_id: wi-a1b2c3_',
        '_blocked-by: wi-f0f0f2_',
        '',
        '## Future',
        '',
        '- **Active idea** — **ID:** wi-f0f0f1 — body',
        '',
      ].join('\n'),
    );
    expect(loadFilesPlan(repo)).toMatchObject({ ok: false, code: 'unresolved_blocker' });

    // Pointer-only ROADMAP.md Future still projects archive bullets as OPEN future items.
    const pointerRepo = freshDir('t1-pointer-future');
    mkdirSync(join(pointerRepo, 'docs'), { recursive: true });
    writeFileSync(
      join(pointerRepo, 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core',
        '',
        '#### Track 1A: Core',
        '_id: wi-a1b2c3_',
        '',
        '## Future',
        '',
        'Deferred: docs/roadmap-future.md (1 item)',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(pointerRepo, 'docs', 'roadmap-future.md'),
      ['# Future', '', '## Future', '', '- **Stale idea** — **ID:** wi-f0f0f2 — body', ''].join('\n'),
    );
    const pointerPlan = loadFilesPlan(pointerRepo);
    expect(pointerPlan.ok).toBe(true);
    if (pointerPlan.ok) {
      const archived = pointerPlan.plan.items.find((i) => i.workItemId === 'wi-f0f0f2');
      expect(archived).toMatchObject({ kind: 'future', state: 'OPEN' });
    }
  });

  test('T2: bin/roadmap-gh resolves the repository root once from subdirectories', () => {
    const repo = freshDir('t2-subdir-root');
    mkdirSync(join(repo, '.git'), { recursive: true });
    mkdirSync(join(repo, 'docs'), { recursive: true });
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, 'CLAUDE.md'), '# Project\n<!-- roadmap:plan_backend=bogus -->\n');
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Core\n\n#### Track 1A: Core\n_id: wi-a1b2c3_\n',
    );
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);

    const badConfigRes = runCli(['plan'], {
      cwd: join(repo, 'docs'),
      ghRunner: makeFixtureGhRunner(),
    });
    expect(badConfigRes.exitCode).toBe(2);
    expect(badConfigRes.stderr).toContain('ERROR invalid_config:');

    // Valid root CLAUDE.md + decoy pkg/ROADMAP.md: subdir and positional pkg runs match root run.
    writeFileSync(join(repo, 'CLAUDE.md'), '# Project\n<!-- roadmap:plan_backend=mirror -->\n');
    mkdirSync(join(repo, 'pkg'), { recursive: true });
    writeFileSync(
      join(repo, 'pkg', 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Decoy\n\n#### Track 9A: Decoy\n_id: wi-dec0de_\n',
    );

    const rootRes = runCli(['plan', '--json'], { cwd: repo, ghRunner: makeFixtureGhRunner() });
    const subdirRes = runCli(['plan', '--json'], { cwd: join(repo, 'pkg'), ghRunner: makeFixtureGhRunner() });
    const positionalRes = runCli(['plan', '--json', 'pkg'], { cwd: repo, ghRunner: makeFixtureGhRunner() });

    expect(rootRes.exitCode).toBe(0);
    expect(subdirRes.exitCode).toBe(0);
    expect(positionalRes.exitCode).toBe(0);
    expect(subdirRes.stdout).toBe(rootRes.stdout);
    expect(positionalRes.stdout).toBe(rootRes.stdout);
    expect(rootRes.stdout).not.toContain('wi-dec0de');
    expect(subdirRes.stdout).not.toContain('wi-dec0de');
    expect(positionalRes.stdout).not.toContain('wi-dec0de');
  });

  test('T3: ambiguous recycled Track label in _blocked-by: fails closed with ambiguous_blocker', () => {
    const repo = freshDir('t3-ambiguous-blocker');
    const makeRoadmap = (blockedBy: string) =>
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Active',
        '',
        '#### Track 2A: Next',
        '_id: wi-222222_',
        `_blocked-by: ${blockedBy}_`,
        '',
        '## Shipped',
        '',
        '#### Track 1B: First Shipped ✓ Shipped',
        '_id: wi-111111_',
        '',
        '#### Track 1B: Recycled Shipped ✓ Shipped',
        '_id: wi-111112_',
        '',
      ].join('\n');

    writeFileSync(join(repo, 'ROADMAP.md'), makeRoadmap('Track 1B'));
    const ambiguous = loadFilesPlan(repo);
    expect(ambiguous.ok).toBe(false);
    if (!ambiguous.ok) {
      expect(ambiguous.code).toBe('ambiguous_blocker');
      expect(ambiguous.detail).toContain('wi-111111');
      expect(ambiguous.detail).toContain('wi-111112');
      expect(ambiguous.fix).toContain('wi-<hex>');
    }

    const cliRes = runCli(['plan', repo], { ghRunner: makeFixtureGhRunner() });
    expect(cliRes.exitCode).toBe(2);
    expect(cliRes.stderr.startsWith('ERROR ambiguous_blocker:')).toBe(true);
    expect(cliRes.stderr).toContain('FIX:');

    writeFileSync(join(repo, 'ROADMAP.md'), makeRoadmap('wi-111112'));
    const explicit = loadFilesPlan(repo);
    expect(explicit.ok).toBe(true);
    if (explicit.ok) {
      const track2A = explicit.plan.items.find((i) => i.workItemId === 'wi-222222');
      expect(track2A?.blockedBy).toEqual(['wi-111112']);
    }
  });

  test('T4: writeStagingFiles and pull refuse replaceable staging directory ancestors', () => {
    const shared = freshDir('shared-parent');
    const snap = makeFutureSnapshot([]);
    try {
      chmodSync(shared, 0o777);
      const staging = join(shared, 'staging');
      let caught: unknown;
      try {
        writeStagingFiles(staging, snap);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(UnsafeStagingDirError);
      const msg = (caught as Error).message;
      expect(msg).toMatch(/group- or world-writable/);
      expect(msg).toContain(realpathSync(shared));
      expect(existsSync(staging)).toBe(false);

      // CLI reports exit 2 with ERROR unsafe_staging_dir: and FIX:
      const repo = freshDir('t4-pull-repo');
      mkdirSync(join(repo, '.gstack'), { recursive: true });
      writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);
      const cliRes = runCli(['pull', '--staging-dir', staging, repo], {
        ghRunner: makeFixtureGhRunner(),
        env: { ...process.env, HOME: freshDir('pull-home') },
      });
      expect(cliRes.exitCode).toBe(2);
      expect(cliRes.stderr).toContain('ERROR unsafe_staging_dir:');
      expect(cliRes.stderr).toContain('FIX:');

      // Sticky world-writable ancestor (0o1777) is allowed.
      chmodSync(shared, 0o1777);
      const written = writeStagingFiles(staging, snap);
      expect(existsSync(written.snapshotPath)).toBe(true);
    } finally {
      chmodSync(shared, 0o700);
    }
  });

  test('T2 review: keep an invalid repository path invalid', () => {
    const repo = freshDir('t2-invalid-path');
    mkdirSync(join(repo, '.git'), { recursive: true });
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    const roadmap = join(repo, 'ROADMAP.md');
    writeFileSync(roadmap, '# Roadmap\n\n## Current Plan\n\n### Group 1: Core\n\n#### Track 1A: Core\n_id: wi-a1b2c3_\n');
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);

    for (const path of ['missing-subdir', 'ROADMAP.md']) {
      const result = runCli(['plan', path], { cwd: repo, ghRunner: makeFixtureGhRunner() });
      expect(result.exitCode).toBe(2);
    }
  });

  test('T2 review: an implicit repository root must have a trusted Git marker', () => {
    const outer = freshDir('t2-untrusted-git');
    const child = join(outer, 'child');
    mkdirSync(join(child, '.gstack'), { recursive: true });
    writeFileSync(
      join(child, 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Core\n\n#### Track 1A: Core\n_id: wi-a1b2c3_\n',
    );
    writeFileSync(join(child, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);

    const marker = join(outer, '.git');
    // The enclosing directory's marker is writable by unrelated users.
    writeFileSync(marker, 'gitdir: metadata\n');
    try {
      chmodSync(marker, 0o666);
      const result = runCli(['plan', '--json'], { cwd: child, ghRunner: makeFixtureGhRunner() });
      expect(result.exitCode).toBe(0);
    } finally {
      chmodSync(marker, 0o600);
    }
  });

  test('T4 review: pull refuses an alias through an unsafe parent', () => {
    const repo = freshDir('t4-alias-repo');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);

    const shared = freshDir('t4-alias-shared');
    const target = freshDir('t4-alias-target');
    const link = join(shared, 'alias');
    symlinkSync(target, link);
    const stage = join(link, 'nested', 'stage');
    const physicalStage = join(realpathSync(target), 'nested', 'stage');

    try {
      chmodSync(shared, 0o777);
      const result = runCli(['pull', '--staging-dir', stage, repo], {
        ghRunner: makeFixtureGhRunner(),
        env: { ...process.env, HOME: freshDir('t4-alias-home') },
      });
      expect(result.exitCode).toBe(2);
      expect(result.stderr).toContain('ERROR unsafe_staging_dir:');
      expect(existsSync(physicalStage)).toBe(false);

      // Direct writeStagingFiles also refuses logical symlinks under an unsafe parent.
      expect(() => writeStagingFiles(stage, makeFutureSnapshot([]))).toThrow(UnsafeStagingDirError);
    } finally {
      chmodSync(shared, 0o700);
    }
  });

  test('T4 review: pull refuses a staging leaf that is a symlink', () => {
    const repo = freshDir('t4-leaf-repo');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);

    const target = freshDir('t4-leaf-target');
    const leaf = join(freshDir('t4-leaf-parent'), 'stage');
    symlinkSync(target, leaf);

    const result = runCli(['pull', '--staging-dir', leaf, repo], {
      ghRunner: makeFixtureGhRunner(),
      env: { ...process.env, HOME: freshDir('t4-leaf-home') },
    });
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('ERROR unsafe_staging_dir:');
    expect(existsSync(join(target, 'snapshot.json'))).toBe(false);
  });

  test('T2/T4 Cycle 2 hardening: umask-0002 repo root trusted, sticky world-writable root refused, and .. traversal after missing/symlink refused', () => {
    // umask-0002 (0o775 root + 0o664 .git owned by current user/group) is trusted.
    const upgRepo = freshDir('t2-upg-repo');
    const upgSub = join(upgRepo, 'pkg');
    mkdirSync(upgSub, { recursive: true });
    mkdirSync(join(upgRepo, '.gstack'), { recursive: true });
    writeFileSync(join(upgRepo, '.git'), 'gitdir: metadata\n');
    writeFileSync(
      join(upgRepo, 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Core\n\n#### Track 1A: Core\n_id: wi-a1b2c3_\n',
    );
    writeFileSync(join(upgRepo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);
    try {
      chmodSync(upgRepo, 0o775);
      chmodSync(join(upgRepo, '.git'), 0o664);
      const res = runCli(['plan', '--json'], { cwd: upgSub, ghRunner: makeFixtureGhRunner() });
      expect(res.exitCode).toBe(0);
    } finally {
      chmodSync(join(upgRepo, '.git'), 0o600);
      chmodSync(upgRepo, 0o700);
    }

    // Sticky world-writable (0o1777) directory with .git is NOT trusted as a repository root.
    const stickyOuter = freshDir('t2-sticky-outer');
    const stickyChild = join(stickyOuter, 'child');
    mkdirSync(join(stickyChild, '.gstack'), { recursive: true });
    writeFileSync(
      join(stickyChild, 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Core\n\n#### Track 1A: Core\n_id: wi-a1b2c3_\n',
    );
    writeFileSync(join(stickyChild, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);
    writeFileSync(join(stickyOuter, '.git'), 'gitdir: metadata\n');
    writeFileSync(join(stickyOuter, 'CLAUDE.md'), '<!-- roadmap:plan_backend=bogus -->\n');
    try {
      chmodSync(stickyOuter, 0o1777);
      const res = runCli(['plan', '--json'], { cwd: stickyChild, ghRunner: makeFixtureGhRunner() });
      expect(res.exitCode).toBe(0);
    } finally {
      chmodSync(stickyOuter, 0o700);
    }

    // Symlink + `..` into an unsafe 0o777 ancestor is refused by writeStagingFiles.
    const unsafeBase = freshDir('t4-dotdot-unsafe');
    const unsafeSub = join(unsafeBase, 'sub');
    mkdirSync(unsafeSub, { recursive: true });
    const safeHolder = freshDir('t4-dotdot-holder');
    const linkToSub = join(safeHolder, 'link');
    symlinkSync(unsafeSub, linkToSub);
    try {
      chmodSync(unsafeBase, 0o777);
      expect(() => writeStagingFiles(`${linkToSub}/../stage`, makeFutureSnapshot([]))).toThrow(UnsafeStagingDirError);

      // CLI pull preserves raw symlink/.. without lexical collapse and refuses with unsafe_staging_dir.
      const pullRepo = freshDir('t4-dotdot-cli-repo');
      mkdirSync(join(pullRepo, '.gstack'), { recursive: true });
      writeFileSync(join(pullRepo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(makeBaseIdMap(), null, 2)}\n`);
      const cliDotDot = runCli(['pull', '--staging-dir', `${linkToSub}/../stage`, pullRepo], {
        ghRunner: makeFixtureGhRunner(),
        env: { ...process.env, HOME: freshDir('t4-dotdot-home') },
      });
      expect(cliDotDot.exitCode).toBe(2);
      expect(cliDotDot.stderr).toContain('ERROR unsafe_staging_dir:');
    } finally {
      chmodSync(unsafeBase, 0o700);
    }

    // Staging containment still refuses in-tree staging for a symlinked .git repository from a subdirectory.
    const symGitRepo = freshDir('t2-symgit-repo');
    const realGitDir = freshDir('t2-symgit-realgit');
    const symGitSub = join(symGitRepo, 'pkg');
    mkdirSync(symGitSub, { recursive: true });
    symlinkSync(realGitDir, join(symGitRepo, '.git'));
    expect(resolveStagingDir(symGitSub, { stagingDir: join(symGitRepo, 'stage') })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });

    // Dangling .git symlink stops resolveRepoRoot instead of climbing to an outer repository.
    const outerTrusted = freshDir('t2-dangling-outer');
    const innerBroken = join(outerTrusted, 'inner');
    const innerSub = join(innerBroken, 'sub');
    mkdirSync(join(outerTrusted, '.git'), { recursive: true });
    mkdirSync(innerSub, { recursive: true });
    symlinkSync(join(innerBroken, 'missing-gitdir'), join(innerBroken, '.git'));
    expect(resolveRepoRoot(innerSub)).toBe(innerSub);

    // Containment still climbs past a file path inside a repository to its enclosing .git root.
    const filePathInRepo = join(outerTrusted, 'ROADMAP.md');
    writeFileSync(filePathInRepo, '# Roadmap\n');
    expect(resolveStagingDir(filePathInRepo, { stagingDir: outerTrusted })).toMatchObject({
      ok: false,
      code: 'invalid_staging_dir',
    });

    // On POSIX, a trailing backslash is a literal filename character, never stripped into the repo root.
    if (process.platform !== 'win32') {
      const backslashStaging = `${outerTrusted}\\`;
      expect(assertSafeStagingPath(backslashStaging)).toBe(backslashStaging);

      // Containment keeps climbing past a non-searchable (0o000) subdirectory to the enclosing .git root.
      const lockedSub = join(outerTrusted, 'locked-sub');
      mkdirSync(lockedSub, { recursive: true });
      try {
        chmodSync(lockedSub, 0o000);
        expect(resolveStagingDir(lockedSub, { stagingDir: join(outerTrusted, 'stage') })).toMatchObject({
          ok: false,
          code: 'invalid_staging_dir',
        });
      } finally {
        chmodSync(lockedSub, 0o700);
      }
    }
  });
});


// ─── Track 118A-1a: Stateful read-side fake GitHub harness & tests ──────
// FakeIssueState, FakeGitHubRequest, and createFakeGitHub live in
// tests/fixtures/roadmap-gh/fake-github.ts.

describe('Track 118A-1a: mirror-mode planner, discovery, backend, and redaction', () => {
  const setupRepo = (opts: {
    name: string;
    backend?: 'files' | 'mirror' | 'github' | 'invalid';
    roadmap: string;
    map?: SyncIdMap;
  }) => {
    const repo = freshDir(opts.name);
    mkdirSync(join(repo, '.git'), { recursive: true });
    mkdirSync(join(repo, 'docs'), { recursive: true });
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    if (opts.backend === 'invalid') {
      writeFileSync(join(repo, 'CLAUDE.md'), '# Project\n<!-- roadmap:plan_backend=bogus -->\n');
    } else if (opts.backend) {
      writeFileSync(join(repo, 'CLAUDE.md'), `# Project\n<!-- roadmap:plan_backend=${opts.backend} -->\n`);
    }
    writeFileSync(join(repo, 'docs', 'ROADMAP.md'), opts.roadmap);
    if (opts.map) {
      writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(opts.map, null, 2)}\n`);
    }
    return repo;
  };

  test('backend subcommand reports files, mirror, invalid_config, JSON schema, and never calls gh', () => {
    expect(READ_ONLY_SUBCOMMANDS).toContain('backend');
    expect(helpText()).toContain('backend');
    expect(helpText()).toContain('Never mutates');

    const failIfCalled: GhRunner = () => {
      throw new Error('backend must never call gh');
    };

    const defaultRepo = setupRepo({ name: 'backend-default', roadmap: '# Roadmap\n' });
    const defRes = runCli(['backend', defaultRepo], { ghRunner: failIfCalled });
    expect(defRes.exitCode, defRes.stderr).toBe(0);
    expect(defRes.stdout).toBe('PLAN_BACKEND: files\n');

    const mirrorRepo = setupRepo({ name: 'backend-mirror', backend: 'mirror', roadmap: '# Roadmap\n' });
    const before = treeSnapshot(mirrorRepo);
    const mirRes = runCli(['backend', mirrorRepo], { ghRunner: failIfCalled });
    expect(mirRes.exitCode, mirRes.stderr).toBe(0);
    expect(mirRes.stdout).toBe('PLAN_BACKEND: mirror\n');

    const jsonRes = runCli(['backend', '--json', mirrorRepo], { ghRunner: failIfCalled });
    expect(jsonRes.exitCode, jsonRes.stderr).toBe(0);
    expect(JSON.parse(jsonRes.stdout)).toEqual({ schema: BACKEND_SCHEMA, backend: 'mirror' });
    expect(treeSnapshot(mirrorRepo)).toEqual(before);

    const invalidRepo = setupRepo({ name: 'backend-invalid', backend: 'invalid', roadmap: '# Roadmap\n' });
    const invRes = runCli(['backend', invalidRepo], { ghRunner: failIfCalled });
    expect(invRes.exitCode).toBe(2);
    expect(invRes.stderr).toContain('ERROR invalid_config:');
    expect(invRes.stderr).toContain('FIX:');
  });

  test('localOnly map validation accepts valid IDs, rejects malformed entries, and suppresses operations', () => {
    const badRepo = freshDir('localonly-bad');
    mkdirSync(join(badRepo, '.gstack'), { recursive: true });
    writeFileSync(
      join(badRepo, '.gstack', 'roadmap-gh-map.json'),
      JSON.stringify({ schema: ID_MAP_SCHEMA, localOnly: ['not-a-wi'], items: {} }),
    );
    expect(readIdMap(badRepo)).toMatchObject({ ok: false, code: 'invalid_map' });

    const fake = createFakeGitHub();
    const repo = setupRepo({
      name: 'localonly-ok',
      backend: 'mirror',
      roadmap: [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core foundation',
        '',
        '#### Track 1A: Sensitive local task',
        '_id: wi-001122_',
        '',
        '#### Track 1B: Public task',
        '_id: wi-a1b2c3_',
        '',
      ].join('\n'),
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        localOnly: ['wi-001122'],
        items: {},
      },
    });
    // Even if a trusted issue with wi-001122 marker exists, localOnly prevents adopt/update/create.
    fake.createIssue({
      number: 55,
      title: 'Track 1A: Sensitive local task',
      body: formatWorkItemMarker('wi-001122'),
    });

    const res = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(res.stdout).toContain('LOCAL_ONLY (wi-001122)');
    expect(res.stdout).not.toContain('CREATE wi-001122');
    expect(res.stdout).not.toContain('ADOPT #55 (wi-001122)');
    expect(res.stdout).toContain('CREATE wi-a1b2c3');
  });

  test('PLAN_ID is deterministic, reacts to updatedAt, visibility, and ROADMAP edits, and ignores discovery counts', () => {
    const fake = createFakeGitHub({ visibility: 'PRIVATE' });
    fake.createIssue({
      number: 101,
      title: 'Track 1A: Core work',
      body: formatWorkItemMarker('wi-a1b2c3'),
      updatedAt: '2026-01-15T12:00:00Z',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 1,
    });
    const repo = setupRepo({
      name: 'plan-id-determinism',
      backend: 'mirror',
      roadmap: [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core foundation',
        '',
        '#### Track 1A: Core work',
        '_id: wi-a1b2c3_',
        '',
      ].join('\n'),
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: { 'wi-a1b2c3': { issueNumber: 101, kind: 'track' } },
      },
    });

    const runJson = () => {
      const r = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
      expect(r.exitCode, r.stderr).toBe(0);
      return JSON.parse(r.stdout) as PlanDiff;
    };

    const p1 = runJson();
    const p2 = runJson();
    expect(p1.planId).toMatch(/^[0-9a-f]{64}$/);
    expect(p1.planId).toBe(p2.planId);
    const { planId, discovery, pacing, source, ...approved } = p1;
    expect(planId).toBe(createHash('sha256').update(canonicalJson(approved)).digest('hex'));
    expect(discovery?.checked).toBeGreaterThan(0);

    // Text output also prints PLAN_ID and INPUT lines in every mode.
    const textRes = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(textRes.exitCode, textRes.stderr).toBe(0);
    expect(textRes.stdout).toContain(`PLAN_ID: ${p1.planId}`);
    const roadmapBlob = computeGitBlobId(readFileSync(join(repo, 'docs', 'ROADMAP.md')));
    expect(textRes.stdout).toContain(`INPUT docs/ROADMAP.md ${roadmapBlob}`);

    // Discovery count change alone (unrelated trusted issue with no marker) does NOT change PLAN_ID.
    fake.createIssue({ number: 500, title: 'Unrelated issue', body: 'No marker here.' });
    const pAfterDiscoveryCount = runJson();
    expect(pAfterDiscoveryCount.discovery?.checked).toBe((p1.discovery?.checked ?? 0) + 1);
    expect(pAfterDiscoveryCount.planId).toBe(p1.planId);

    // Member updatedAt change DOES change PLAN_ID.
    fake.editIssue(101, { updatedAt: '2026-01-16T00:00:00Z' });
    const pAfterUpdatedAt = runJson();
    expect(pAfterUpdatedAt.planId).not.toBe(p1.planId);

    // Repository visibility change DOES change PLAN_ID.
    fake.setVisibility('PUBLIC');
    const pAfterVisibility = runJson();
    expect(pAfterVisibility.planId).not.toBe(pAfterUpdatedAt.planId);

    // Editing docs/ROADMAP.md changes its INPUT blob ID and PLAN_ID.
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      readFileSync(join(repo, 'docs', 'ROADMAP.md'), 'utf8') + '\n<!-- note -->\n',
    );
    const pAfterRoadmapEdit = runJson();
    expect(pAfterRoadmapEdit.planId).not.toBe(pAfterVisibility.planId);
    const newBlob = computeGitBlobId(readFileSync(join(repo, 'docs', 'ROADMAP.md')));
    expect(pAfterRoadmapEdit.inputs.find((i) => i.path === 'docs/ROADMAP.md')?.blobId).toBe(newBlob);
  });

  test('operationIdentity expands Track create, Future create, title change, and Seq change deterministically', () => {
    const fake = createFakeGitHub();
    fake.createIssue({
      number: 101,
      title: 'Track 1A: Old title',
      body: formatWorkItemMarker('wi-a1b2c3'),
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 2,
    });
    const makeRoadmap = (track1bTitle: string) =>
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core foundation',
        '',
        '#### Track 1A: New title',
        '_id: wi-a1b2c3_',
        '',
        `#### Track 1B: ${track1bTitle}`,
        '_id: wi-b1b2b3_',
        '_blocked-by: wi-a1b2c3_',
        '',
        '## Future',
        '',
        '- **Deferred idea** — **ID:** wi-f1f2f3',
        '',
      ].join('\n');

    const repo = setupRepo({
      name: 'op-identity',
      backend: 'mirror',
      roadmap: makeRoadmap('Brand new track'),
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: { 'wi-a1b2c3': { issueNumber: 101, kind: 'track' } },
      },
    });

    const r1 = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(r1.exitCode, r1.stderr).toBe(0);
    const d1 = JSON.parse(r1.stdout) as PlanDiff;
    const ids1 = d1.executionOperations.map((o) => o.id);

    // Track create expands to create, project-add, field:group, field:seq, blocked-by-add.
    const trackCreateOp = d1.executionOperations.find((o) => o.kind === 'create' && o.workItemId === 'wi-b1b2b3');
    expect(trackCreateOp?.id).toMatch(/^create:wi-b1b2b3:[0-9a-f]{64}$/);
    expect(ids1).toContain('project-add:wi-b1b2b3');
    expect(ids1).toContain('field:wi-b1b2b3:group=opt_group_1');
    expect(ids1).toContain('field:wi-b1b2b3:seq=2');
    expect(ids1).toContain('blocked-by-add:wi-b1b2b3:wi-a1b2c3');

    // Future create expands ONLY to create:<wi>:<hash>.
    const futureOps = d1.executionOperations.filter((o) => o.workItemId === 'wi-f1f2f3');
    expect(futureOps).toHaveLength(1);
    expect(futureOps[0]!.id).toMatch(/^create:wi-f1f2f3:[0-9a-f]{64}$/);

    // Title change and Seq change identities are stable.
    expect(ids1.some((id) => /^update:wi-a1b2c3:title=[0-9a-f]{64}$/.test(id))).toBe(true);
    expect(ids1).toContain('field:wi-a1b2c3:seq=1');

    // Re-running operationIdentity directly produces identical operations.
    expect(operationIdentity(d1)).toEqual(d1.executionOperations);

    // Changing the create's title changes its payload hash.
    writeFileSync(join(repo, 'docs', 'ROADMAP.md'), makeRoadmap('Renamed new track'));
    const r2 = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(r2.exitCode, r2.stderr).toBe(0);
    const d2 = JSON.parse(r2.stdout) as PlanDiff;
    const trackCreateOp2 = d2.executionOperations.find((o) => o.kind === 'create' && o.workItemId === 'wi-b1b2b3');
    expect(trackCreateOp2?.payloadHash).not.toBe(trackCreateOp?.payloadHash);
  });

  test('mirror discovery adopts Track and Future marker issues (including older abandoned ones), ignores untrusted, flags duplicates, and enforces page bound', () => {
    const fake = createFakeGitHub();
    // Mapped newer issue (#101)
    fake.createIssue({
      number: 101,
      title: 'Track 1A: Mapped',
      body: formatWorkItemMarker('wi-a1b2c3'),
      createdAt: '2026-01-20T12:00:00Z',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 1,
    });
    // Unmapped Track issue created by trusted login -> ADOPT
    fake.createIssue({
      number: 102,
      title: 'Track 1B: Interrupted create',
      body: formatWorkItemMarker('wi-b1b2b3'),
      createdAt: '2026-01-21T12:00:00Z',
      inProject: false,
    });
    // Abandoned older Future issue older than #101 -> ADOPT
    fake.createIssue({
      number: 12,
      title: 'Abandoned older future',
      body: formatWorkItemMarker('wi-01d123'),
      createdAt: '2025-05-01T08:00:00Z',
      inProject: false,
    });
    // Untrusted author's marker in Project -> IGNORED_MARKER (not adopted)
    fake.createIssue({
      number: 103,
      title: 'Track 1C: Spoofed',
      body: formatWorkItemMarker('wi-c1c2c3'),
      authorLogin: 'external-stranger',
      inProject: true,
    });
    // Two trusted issues carrying the same marker -> BLOCKER duplicate_marker, zero create
    fake.createIssue({
      number: 201,
      title: 'Track 1D: Dup A',
      body: formatWorkItemMarker('wi-d1d2d3'),
      createdAt: '2026-01-18T10:00:00Z',
    });
    fake.createIssue({
      number: 202,
      title: 'Track 1D: Dup B',
      body: formatWorkItemMarker('wi-d1d2d3'),
      createdAt: '2026-01-19T10:00:00Z',
    });

    const repo = setupRepo({
      name: 'mirror-discovery',
      backend: 'mirror',
      roadmap: [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core foundation',
        '',
        '#### Track 1A: Mapped',
        '_id: wi-a1b2c3_',
        '',
        '#### Track 1B: Interrupted create',
        '_id: wi-b1b2b3_',
        '',
        '#### Track 1C: Spoofed',
        '_id: wi-c1c2c3_',
        '',
        '#### Track 1D: Duplicate',
        '_id: wi-d1d2d3_',
        '',
        '## Future',
        '',
        '- **Abandoned older future** — **ID:** wi-01d123',
        '',
      ].join('\n'),
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: { 'wi-a1b2c3': { issueNumber: 101, kind: 'track' } },
      },
    });

    const beforeTree = treeSnapshot(repo);
    const res = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    // Read-only boundary: repo work tree untouched and zero mutation queries recorded.
    expect(treeSnapshot(repo)).toEqual(beforeTree);
    expect(fake.requests.every((r) => !r.query || assertReadOnlyGraphQL(r.query).ok)).toBe(true);

    expect(res.stdout).toContain('ADOPT #102 (wi-b1b2b3)');
    expect(res.stdout).toContain('ADOPT #12 (wi-01d123)');
    expect(res.stdout).not.toContain('CREATE wi-b1b2b3');
    expect(res.stdout).not.toContain('CREATE wi-01d123');
    // Adopted Track #102 is not in project yet -> PROJECT_ADD computed from live state.
    expect(res.stdout).toContain('PROJECT_ADD #102 (wi-b1b2b3)');
    // Untrusted author's marker listed as IGNORED_MARKER, and wi-c1c2c3 still proposes CREATE.
    expect(res.stdout).toContain('IGNORED_MARKER #103 (wi-c1c2c3) author=external-stranger');
    expect(res.stdout).toContain('CREATE wi-c1c2c3');
    // Duplicate marker gives BLOCKER duplicate_marker listing both #201 and #202, and NO create.
    expect(res.stdout).toContain('BLOCKER duplicate_marker:');
    expect(res.stdout).toContain('#201, #202');
    expect(res.stdout).toContain('anchor=docs/plan-backends.md#duplicate_marker');
    expect(res.stdout).toContain('FIX: Remove the roadmap-gh marker from the extra issue among #201, #202, or close that issue.');
    expect(res.stdout).not.toContain('CREATE wi-d1d2d3');

    // Page bound refusal and --discovery-pages override.
    fake.setDiscoveryPageSize(2);
    const bounded = runCli(['plan', '--discovery-pages', '1', repo], {
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(bounded.exitCode).toBe(2);
    expect(bounded.stderr).toContain('ERROR discovery_incomplete:');
    expect(bounded.stderr).toContain('SIDE_EFFECTS: none');
    expect(bounded.stderr).toContain('ANCHOR: docs/plan-backends.md#discovery_incomplete');
    expect(bounded.stderr).toContain('FIX:');
    const boundedJson = runCli(['plan', '--json', '--discovery-pages', '1', repo], {
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(boundedJson.exitCode).toBe(2);
    expect(JSON.parse(boundedJson.stdout)).toMatchObject({
      code: 'discovery_incomplete', checkedCount: 2, maxPages: 1, sideEffects: 'none',
      anchor: 'docs/plan-backends.md#discovery_incomplete',
    });
    expect(boundedJson.stderr.trimEnd().split('\n').at(-1)).toContain('FIX:');

    const raised = runCli(['plan', '--discovery-pages', '5', repo], {
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(raised.exitCode, raised.stderr).toBe(0);
    expect(raised.stdout).toContain('ADOPT #12 (wi-01d123)');

    // Files-mode plan sends NO discovery query.
    const filesFake = createFakeGitHub();
    const filesRepo = setupRepo({
      name: 'files-no-discovery',
      backend: 'files',
      roadmap: '# Roadmap\n\n## Current Plan\n\n### Group 1: Core foundation\n\n#### Track 1A: A\n_id: wi-a1b2c3_\n',
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: {},
      },
    });
    const filesRes = runCli(['plan', filesRepo], { ghRunner: filesFake.ghRunner, gitRunner: filesFake.gitRunner });
    expect(filesRes.exitCode, filesRes.stderr).toBe(0);
    expect(filesFake.requests.some((r) => r.opName === 'RoadmapGhDiscoveryIssues')).toBe(false);
  });

  test('filed backlog pointers: verified mirror pointer adopts, evidence URL creates, cross-repo pointer is FILED_ELSEWHERE', () => {
    const fake = createFakeGitHub();
    // Verified mirror-repo filed pointer (has roadmap-dedup for example-org/example-repo, no roadmap-gh marker yet)
    fake.createIssue({
      number: 301,
      title: 'Filed backlog item',
      body: 'Filed earlier.\n\n<!-- roadmap-dedup:example-org/example-repo:a1b2c3d4e5f6 -->',
    });
    // Incidental evidence URL (no roadmap-dedup marker)
    fake.createIssue({
      number: 302,
      title: 'Upstream bug report',
      body: 'Just an evidence issue without dedup marker.',
    });
    // Verified cross-repo filed pointer
    fake.createIssue({
      repo: 'example-org/other-repo',
      number: 44,
      title: 'Cross-repo deferred item',
      body: 'Filed in another repo.\n\n<!-- roadmap-dedup:example-org/example-repo:998877665544 -->',
    });
    const mapped = fake.createIssue({
      number: 300,
      title: 'Previously filed item',
      body: '<!-- roadmap-dedup:example-org/example-repo:889977665544 -->',
    });

    const repo = setupRepo({
      name: 'filed-pointers',
      backend: 'mirror',
      roadmap: [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '## Future',
        '',
        '- **Filed backlog item** — **ID:** wi-111111 — relates to https://github.com/example-org/example-repo/issues/300, filed at <https://github.com/example-org/example-repo/issues/301>',
        '- **Evidence link item** — **ID:** wi-222222 — see https://github.com/example-org/example-repo/issues/302, https://github.com/example-org/example-repo/issues/2147483648 and ``https://github.com/example-org/example-repo/issues/55``',
        '- **Cross-repo item** — **ID:** wi-333333 — https://github.com/example-org/other-repo/issues/44',
        '',
      ].join('\n'),
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: { 'wi-eeeeee': { issueNumber: mapped.number, issueNodeId: mapped.id, kind: 'future' } },
      },
    });

    const res = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(res.stdout).toContain('ADOPT #301 (wi-111111) [source=filed_pointer]');
    expect(res.stdout).toContain('UPDATE #301 (wi-111111): marker -> Filed backlog item');
    expect(res.stdout).not.toContain('CREATE wi-111111');
    expect(res.stdout).toContain('CREATE wi-222222');
    expect(res.stdout).toContain('FILED_ELSEWHERE (wi-333333) https://github.com/example-org/other-repo/issues/44');
    expect(res.stdout).not.toContain('CREATE wi-333333');
    const queries = fake.requests.filter((req) => req.opName === 'RoadmapGhVerifyPointers').map((req) => req.query).join('\n');
    expect(queries).not.toContain('number: 2147483648');
    expect(queries).not.toContain('number: 55');
  });

  test('review: plan binds the exact map it parsed before the GitHub read', () => {
    const fake = createFakeGitHub();
    const repo = setupRepo({
      name: 'bound-map',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Future\n\n- **Follow-up** — **ID:** wi-aaaaaa\n',
      map: { schema: ID_MAP_SCHEMA, localOnly: ['wi-aaaaaa'], items: {} },
    });
    const mapPath = join(repo, '.gstack/roadmap-gh-map.json');
    const original = readFileSync(mapPath);
    const ghRunner: GhRunner = (args, options) => {
      writeFileSync(mapPath, JSON.stringify({ schema: ID_MAP_SCHEMA, items: {} }));
      return fake.ghRunner(args, options);
    };
    const result = runCli(['plan', '--json', repo], { ghRunner, gitRunner: fake.gitRunner });
    expect(result.exitCode, result.stderr).toBe(0);
    const plan: PlanDiff = JSON.parse(result.stdout);
    expect(plan.localOnly).toEqual(['wi-aaaaaa']);
    expect(plan.inputs).toContainEqual({
      path: '.gstack/roadmap-gh-map.json',
      blobId: computeGitBlobId(original),
    });
  });

  test('review: repository identity is bound even when the proposed creates are identical', () => {
    const repo = setupRepo({
      name: 'bound-repository',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Future\n\n- **Follow-up** — **ID:** wi-aaaaaa\n',
    });
    const plan = (repoId: string): PlanDiff => {
      const fake = createFakeGitHub({ repoId });
      const result = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
      expect(result.exitCode, result.stderr).toBe(0);
      return JSON.parse(result.stdout);
    };
    const before = plan('R_example_first');
    const after = plan('R_example_second');
    expect(after.operations).toEqual(before.operations);
    expect(after.planId).not.toBe(before.planId);
  });

  test('review: duplicate claims clear when the extra closes, and ambiguous claims never create', () => {
    const fake = createFakeGitHub();
    const marker = formatWorkItemMarker('wi-aaaaaa');
    const first = fake.createIssue({ title: 'Follow-up', body: marker });
    const extra = fake.createIssue({ title: 'Duplicate', body: marker });
    const repo = setupRepo({
      name: 'duplicate-recovery',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Future\n\n- **Follow-up** — **ID:** wi-aaaaaa\n',
    });
    const plan = (): PlanDiff => {
      const result = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
      expect(result.exitCode, result.stderr).toBe(0);
      return JSON.parse(result.stdout);
    };

    const duplicate = plan();
    expect(duplicate.blockers.map((blocker) => blocker.code)).toContain('duplicate_marker');
    fake.editIssue(extra.number, { state: 'CLOSED' });
    const resolved = plan();
    expect(resolved.blockers).toEqual([]);
    expect(resolved.adopts.map((adopt) => adopt.issueNumber)).toEqual([first.number]);
    expect(resolved.planId).not.toBe(duplicate.planId);

    fake.editIssue(first.number, { body: `${marker}\n\n${marker}` });
    const ambiguous = plan();
    expect(ambiguous.adopts).toEqual([]);
    expect(ambiguous.operations.issuesCreate).toEqual([]);
    expect(ambiguous.manual.map((entry) => entry.kind)).toContain('marker_duplicate');
  });

  test.each([false, true])('review: adopted issues need complete dependencies (inProject=%s)', (inProject) => {
    const fake = createFakeGitHub();
    fake.createIssue({
      title: 'Follow-up',
      body: formatWorkItemMarker('wi-aaaaaa'),
      blockedBy: Array.from({ length: 51 }, (_, idx) => idx + 1),
      inProject,
    });
    const repo = setupRepo({
      name: 'adoption-incomplete',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Future\n\n- **Follow-up** — **ID:** wi-aaaaaa\n',
    });
    const result = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(result.exitCode, result.stdout).toBe(2);
    expect(result.stderr).toContain('incomplete_project_read');
    expect(result.stdout).toBe('');
  });

  test('review: an unresolved marker conflict on a verified pointer suppresses creation', () => {
    const fake = createFakeGitHub();
    const issue = fake.createIssue({
      title: 'Previously filed',
      body: '<!-- roadmap-dedup:example-org/example-repo:aabbccddeeff -->\n' + formatWorkItemMarker('wi-ffffff'),
    });
    const repo = setupRepo({
      name: 'filed-conflict',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Future\n\n- **Previously filed** — **ID:** wi-aaaaaa — ' + issue.url + '\n',
    });
    const result = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(result.exitCode, result.stderr).toBe(0);
    const plan: PlanDiff = JSON.parse(result.stdout);
    expect(plan.adopts).toEqual([]);
    expect(plan.operations.issuesCreate).toEqual([]);
    expect(plan.blockers.map((blocker) => blocker.code)).toContain('marker_conflict');
  });

  test('review: two Future items cannot claim the same verified filed issue', () => {
    const fake = createFakeGitHub();
    const issue = fake.createIssue({
      title: 'Previously filed',
      body: '<!-- roadmap-dedup:example-org/example-repo:aabbccddeeff -->',
    });
    const repo = setupRepo({
      name: 'shared-filed-pointer',
      backend: 'mirror',
      roadmap: [
        '# Roadmap', '', '## Future', '',
        '- **Previously filed** — **ID:** wi-aaaaaa — ' + issue.url,
        '- **Competing claim** — **ID:** wi-bbbbbb — ' + issue.url, '',
      ].join('\n'),
    });
    const result = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(result.exitCode, result.stderr).toBe(0);
    const plan: PlanDiff = JSON.parse(result.stdout);
    expect(plan.adopts.map((adopt) => adopt.issueNumber)).toEqual([issue.number]);
    expect(plan.operations.issuesCreate).toEqual([]);
    expect(plan.blockers.map((blocker) => blocker.code)).toContain('marker_conflict');
  });

  test('review: an unavailable incidental repository leaves the plan usable', () => {
    const fake = createFakeGitHub();
    const repo = setupRepo({
      name: 'incidental-pointer',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Future\n\n- **Follow-up** — **ID:** wi-aaaaaa — see <https://github.com/example-org/unavailable/issues/2>\n',
    });
    const ghRunner: GhRunner = (args, options) => {
      if (args.some((arg) => arg.startsWith('query=query RoadmapGhVerifyPointers'))) {
        return {
          ok: false, exitCode: 1, stderr: '',
          stdout: JSON.stringify({ data: { repository: null }, errors: [{ type: 'NOT_FOUND', path: ['repository'] }] }),
        };
      }
      return fake.ghRunner(args, options);
    };
    const result = runCli(['plan', repo], { ghRunner, gitRunner: fake.gitRunner });
    expect(result.exitCode, result.stderr).toBe(0);
    expect(result.stdout).toContain('CREATE wi-aaaaaa');
  });

  test('review: reject mismatched pointer repositories and stop discovery on a stalled cursor', () => {
    const pointer = verifyFiledPointers(() => ({
      ok: true, exitCode: 0, stderr: '',
      stdout: JSON.stringify({ data: { repository: {
        issue_0: { id: 'issue-node', number: 42, repository: { nameWithOwner: 'example-org/other-repo' } },
      } } }),
    }), [{ owner: 'example-org', name: 'example-repo', number: 42 }]);
    expect(pointer).toEqual({ ok: true, issues: new Map() });

    let requests = 0;
    const discovery = discoverTrustedIssues(() => {
      requests++;
      return {
        ok: true, exitCode: 0, stderr: '',
        stdout: JSON.stringify({ data: { repository: { issues: {
          nodes: [], pageInfo: { hasNextPage: true, endCursor: 'same-cursor' },
        } } } }),
      };
    }, { owner: 'example-org', name: 'example-repo', trustedLogins: ['example-maintainer'] });
    expect(discovery).toMatchObject({ ok: false, code: 'invalid_graphql_response' });
    expect(requests).toBe(2);
  });

  test('Group option changes are MANUAL (replacing GROUP_OPTIONS), defer Group value while keeping Seq, then propose only Group once option exists', () => {
    const fake = createFakeGitHub({
      groupOptions: [{ id: 'opt_group_1', name: 'Group 1: Core foundation' }],
    });
    fake.createIssue({
      number: 101,
      title: 'Track 2A: New group track',
      body: formatWorkItemMarker('wi-2a2a2a'),
      inProject: true,
      groupOptionName: null,
      seq: 9,
    });

    const repo = setupRepo({
      name: 'manual-group-options',
      backend: 'mirror',
      roadmap: [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 2: New milestone',
        '',
        '#### Track 2A: New group track',
        '_id: wi-2a2a2a_',
        '',
      ].join('\n'),
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: { 'wi-2a2a2a': { issueNumber: 101, kind: 'track' } },
      },
    });

    const r1 = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(r1.exitCode, r1.stderr).toBe(0);
    expect(r1.stdout).not.toContain('GROUP_OPTIONS:');
    expect(r1.stdout).toContain('MANUAL group_option_add:');
    expect(r1.stdout).toContain('Group 2: New milestone');
    expect(r1.stdout).toContain('DEFERRED #101 (wi-2a2a2a): group=Group 2: New milestone');
    expect(r1.stdout).toContain('FIELD_UPDATE #101 (wi-2a2a2a): seq=9->1');
    expect(r1.stdout).not.toContain('group=none->Group 2: New milestone');

    // Simulate user adding the Group option on GitHub and Seq already updated to 1.
    fake.addGroupOption('Group 2: New milestone', 'opt_group_2');
    fake.editIssue(101, { seq: 1 });

    const r2 = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(r2.exitCode, r2.stderr).toBe(0);
    expect(r2.stdout).not.toContain('MANUAL ');
    expect(r2.stdout).not.toContain('DEFERRED ');
    expect(r2.stdout).toContain('FIELD_UPDATE #101 (wi-2a2a2a): group=none->Group 2: New milestone');
    expect(r2.stdout).not.toContain('seq=');
  });

  test('plan-time blockers cover marker_conflict, viewer_not_trusted, title_too_long, and malformed marker MANUAL line', () => {
    const fake = createFakeGitHub({ viewerLogin: 'untrusted-viewer' });
    // Conflicting marker (names wi-999999 instead of wi-a1b2c3)
    fake.createIssue({
      number: 101,
      title: 'Track 1A: Conflict',
      body: formatWorkItemMarker('wi-999999'),
      authorLogin: 'example-maintainer',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 1,
    });
    // Malformed marker
    fake.createIssue({
      number: 102,
      title: 'Track 1B: Malformed',
      body: '<!-- roadmap-gh:id=bad-id -->',
      authorLogin: 'example-maintainer',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 2,
    });

    const longTitle = 'X'.repeat(260);
    const repo = setupRepo({
      name: 'plan-blockers',
      backend: 'mirror',
      roadmap: [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core foundation',
        '',
        '#### Track 1A: Conflict',
        '_id: wi-a1b2c3_',
        '',
        '#### Track 1B: Malformed',
        '_id: wi-b1b2b3_',
        '',
        `#### Track 1C: ${longTitle}`,
        '_id: wi-c1c2c3_',
        '',
      ].join('\n'),
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: {
          'wi-a1b2c3': { issueNumber: 101, kind: 'track' },
          'wi-b1b2b3': { issueNumber: 102, kind: 'track' },
        },
      },
    });

    const res = runCli(['plan', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(res.stdout).toContain('MANUAL marker_malformed:');
    expect(res.stdout).toContain('MANUAL marker_conflict:');
    expect(res.stdout).toContain('BLOCKER marker_conflict:');
    expect(res.stdout).toContain('anchor=docs/plan-backends.md#marker_conflict');
    expect(res.stdout).toContain('BLOCKER viewer_not_trusted:');
    expect(res.stdout).toContain('anchor=docs/plan-backends.md#viewer_not_trusted');
    expect(res.stdout).toContain('--trusted-login untrusted-viewer');
    expect(res.stdout).toContain('BLOCKER title_too_long:');
    expect(res.stdout).toContain('anchor=docs/plan-backends.md#title_too_long');
    expect(res.stdout).toMatch(/FIX: Shorten the title for wi-[a-f0-9]+ in ROADMAP\.md to at most 256 characters\./);
    expect(res.stdout).toContain('side_effects=none');
    expect(res.stdout).toContain('FIX:');

    const jsonRes = runCli(['plan', '--json', repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    const parsed = JSON.parse(jsonRes.stdout) as PlanDiff;
    const codes = parsed.blockers.map((b) => b.code);
    expect(codes).toContain('marker_conflict');
    expect(codes).toContain('viewer_not_trusted');
    expect(codes).toContain('title_too_long');
    for (const b of parsed.blockers) {
      expect(b.sideEffects).toBe('none');
      expect(b.anchor).toBe(`docs/plan-backends.md#${b.code}`);
      expect(b.fix.length).toBeGreaterThan(0);
    }
  });

  test('redacted diagnostics never leak canary data from failed read responses, JSON parse errors, or token stderr', () => {
    const canaryFixture = readFileSync(join(FIXTURES, 'failed-read-canary.json'), 'utf8');
    expect(canaryFixture).toContain('CANARY_SECRET_TITLE_DO_NOT_LEAK');

    // 1. Non-zero exit with GraphQL JSON envelope containing canary in `data`
    const failRunner: GhRunner = () => ({
      ok: false,
      exitCode: 1,
      stdout: canaryFixture,
      stderr: '',
    });
    const r1 = runGraphQLRead(failRunner, 'query CanaryRead { viewer { login } }');
    expect(r1.ok).toBe(false);
    if (!r1.ok) {
      expect(r1.detail).not.toContain('CANARY_SECRET_TITLE_DO_NOT_LEAK');
      expect(r1.detail).not.toContain('CANARY_SECRET_BODY_9f8e7d6c5b4a');
      expect(r1.detail).toContain('op=CanaryRead');
      expect(r1.detail).toContain('type=FORBIDDEN');
      expect(r1.detail).toContain('request_id=REQ-EXAMPLE-0001');
    }
    const repo = setupRepo({ name: 'redaction-cli', backend: 'mirror', roadmap: '# Roadmap\n' });
    const fake = createFakeGitHub();
    for (const flags of [[], ['--json']]) {
      const result = runCli(['plan', ...flags, repo], { ghRunner: failRunner, gitRunner: fake.gitRunner });
      expect(result.exitCode).toBe(2);
      expect(result.stdout).toBe('');
      expect(result.stderr).not.toContain('CANARY_SECRET');
      expect(result.stderr).toContain('type=FORBIDDEN');
    }

    // 2. Exit 0 with GraphQL errors + canary in `data`
    const gqlErrRunner: GhRunner = () => ({
      ok: true,
      exitCode: 0,
      stdout: canaryFixture,
      stderr: '',
    });
    const r2 = runGraphQLRead(gqlErrRunner, 'query CanaryRead2 { viewer { login } }');
    expect(r2.ok).toBe(false);
    if (!r2.ok) {
      expect(r2.detail).not.toContain('CANARY_SECRET_TITLE_DO_NOT_LEAK');
      expect(r2.detail).not.toContain('CANARY_SECRET_BODY_9f8e7d6c5b4a');
    }

    // 3. Malformed JSON stdout containing canary
    const badJsonRunner: GhRunner = () => ({
      ok: true,
      exitCode: 0,
      stdout: '{ "data": "CANARY_SECRET_PARSE_LEAK"',
      stderr: '',
    });
    const r3 = runGraphQLRead(badJsonRunner, 'query CanaryParse { viewer { login } }');
    expect(r3.ok).toBe(false);
    if (!r3.ok) {
      expect(r3.detail).not.toContain('CANARY_SECRET_PARSE_LEAK');
    }

    // 4. Non-JSON failure keeps first line of stderr capped at 200 chars with tokens redacted
    const fakeToken = 'ghp' + '_1234567890abcdef1234567890abcdef1234';
    const tokenStderr = `failed with ${fakeToken} and ${'z'.repeat(250)}\nsecond line hidden`;
    const msg = formatRedactedGraphQLError({
      operationName: 'NonJsonOp',
      exitCode: 1,
      stderr: tokenStderr,
    });
    expect(msg).not.toContain(fakeToken);
    expect(msg).not.toContain('second line hidden');
    expect(msg).toContain('<redacted>');
    const basicValue = Buffer.from('example:fixture').toString('base64');
    const bearerValue = ['sample', '+', '/value='].join('');
    const envelope = formatRedactedGraphQLError({
      operationName: 'ErrorFields', exitCode: 1,
      envelope: { errors: [{ type: `Basic ${basicValue}`, path: [`Bearer ${bearerValue}`] }] },
    });
    expect(envelope).toContain('type=Basic <redacted>');
    expect(envelope).toContain('path=Bearer <redacted>');
    expect(envelope).not.toContain(basicValue);
    expect(envelope).not.toContain(bearerValue);
  });

  test('scrubbed discovery and filed-pointer fixtures work directly with discoverTrustedIssues and verifyFiledPointers', () => {
    const discFixture = JSON.parse(readFileSync(join(FIXTURES, 'discovery-pages.json'), 'utf8')) as {
      page1: unknown;
      page2: unknown;
    };
    const discRunner: GhRunner = (args) => {
      const hasCursor = args.some((a) => a === 'cursor=disc-cursor-1');
      return { ok: true, exitCode: 0, stdout: JSON.stringify(hasCursor ? discFixture.page2 : discFixture.page1), stderr: '' };
    };
    const discRes = discoverTrustedIssues(discRunner, {
      owner: 'example-org',
      name: 'example-repo',
      trustedLogins: ['example-maintainer'],
    });
    expect(discRes.ok).toBe(true);
    if (discRes.ok) {
      expect(discRes.checkedCount).toBe(2);
      expect(discRes.pagesFetched).toBe(2);
      expect(discRes.issues.map((i) => i.number)).toEqual([12, 210]);
    }

    const ptrFixture = readFileSync(join(FIXTURES, 'filed-pointers.json'), 'utf8');
    const ptrRunner: GhRunner = () => ({ ok: true, exitCode: 0, stdout: ptrFixture, stderr: '' });
    const ptrRes = verifyFiledPointers(ptrRunner, [
      { owner: 'example-org', name: 'example-repo', number: 301 },
      { owner: 'example-org', name: 'example-repo', number: 302 },
    ]);
    expect(ptrRes.ok).toBe(true);
    if (ptrRes.ok) {
      expect(ptrRes.issues.size).toBe(2);
      expect(ptrRes.issues.get('example-org/example-repo#301')?.id).toBe('I_kwDOExamplePtr01');
    }
  });

  test('docs/plan-backends.md and docs/compatibility.md document 118A-1a surfaces and anchors with no personal identifiers', () => {
    const planDoc = readFileSync(join(ROOT, 'docs', 'plan-backends.md'), 'utf8');
    expect(planDoc).toContain('## CLI: `bin/roadmap-gh` (read-only)');
    expect(planDoc).toContain('bin/roadmap-gh backend');
    expect(planDoc).toContain('roadmap-gh-backend/v1');
    expect(planDoc).toContain('PLAN_ID');
    expect(planDoc).toContain('--discovery-pages');
    expect(planDoc).toContain('localOnly');
    for (const anchor of [
      'discovery_incomplete',
      'duplicate_marker',
      'marker_conflict',
      'viewer_not_trusted',
      'title_too_long',
    ]) {
      expect(planDoc).toContain(`<a id="${anchor}"></a>`);
    }
    expect(findPersonalIdentifiers(planDoc)).toEqual([]);

    const compatDoc = readFileSync(join(ROOT, 'docs', 'compatibility.md'), 'utf8');
    expect(compatDoc).toContain('roadmap-gh-backend/v1');
    expect(compatDoc).toContain('PLAN_ID');
    expect(findPersonalIdentifiers(compatDoc)).toEqual([]);

    for (const fixtureFile of ['discovery-pages.json', 'filed-pointers.json', 'failed-read-canary.json']) {
      const raw = readFileSync(join(FIXTURES, fixtureFile), 'utf8');
      expect(findPersonalIdentifiers(raw), fixtureFile).toEqual([]);
    }
  });
});

describe('Track 118A-1c: plan pipeline extraction', () => {
  type RecordedCall = { runner: 'gh' | 'git'; argv: string[] };
  type CommandCapture = {
    exitCode: number;
    stdout: string;
    stderr: string;
    calls: RecordedCall[];
  };

  function buildExtractionHarness(prefix: string) {
    const repo = freshDir(`${prefix}-repo`);
    const staging = freshDir(`${prefix}-staging`);
    mkdirSync(join(repo, '.git'), { recursive: true });
    mkdirSync(join(repo, 'docs'), { recursive: true });
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, 'CLAUDE.md'), '# Project\n<!-- roadmap:plan_backend=mirror -->\n');
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core foundation',
        '',
        '#### Track 1A: Core work updated',
        '_id: wi-a1b2c3_',
        '',
        '#### Track 1B: Adoptable work',
        '_id: wi-d4e5f6_',
        '_blocked-by: Track 1A_',
        '',
        '#### Track 1C: New track to create',
        '_id: wi-778899_',
        '',
        '#### Track 1D: Local only task',
        '_id: wi-001122_',
        '',
      ].join('\n'),
    );
    const idMap: SyncIdMap = {
      schema: ID_MAP_SCHEMA,
      projectNumber: 1,
      trustedLogins: ['example-maintainer'],
      localOnly: ['wi-001122'],
      items: {
        'wi-a1b2c3': { issueNumber: 101, kind: 'track' },
      },
    };
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(idMap, null, 2)}\n`);

    const fake = createFakeGitHub({ visibility: 'PRIVATE' });
    fake.createIssue({
      number: 101,
      title: 'Track 1A: Core work',
      body: formatWorkItemMarker('wi-a1b2c3'),
      updatedAt: '2026-01-15T12:00:00Z',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 1,
    });
    fake.createIssue({
      number: 102,
      title: 'Track 1B: Adoptable work',
      body: formatWorkItemMarker('wi-d4e5f6'),
      updatedAt: '2026-01-16T12:00:00Z',
      inProject: false,
    });
    fake.createIssue({
      number: 500,
      title: 'Unrelated issue',
      body: 'No marker here.',
      updatedAt: '2026-01-17T12:00:00Z',
      inProject: false,
    });

    const normalizePaths = (text: string): string => {
      const realStaging = realpathSync(staging);
      const realRepo = realpathSync(repo);
      return text
        .replaceAll(realStaging, '<STAGING_DIR>')
        .replaceAll(staging, '<STAGING_DIR>')
        .replaceAll(realRepo, '<REPO_DIR>')
        .replaceAll(repo, '<REPO_DIR>');
    };

    const runRecorded = (argv: string[]): CommandCapture => {
      const calls: RecordedCall[] = [];
      const ghRunner: GhRunner = (args, opts) => {
        calls.push({ runner: 'gh', argv: args.map(normalizePaths) });
        return fake.ghRunner(args, opts);
      };
      const gitRunner: GitRunner = (args, cwd, env) => {
        calls.push({ runner: 'git', argv: args.map(normalizePaths) });
        return fake.gitRunner(args, cwd, env);
      };
      const res = runCli(argv, { ghRunner, gitRunner });
      return {
        exitCode: res.exitCode,
        stdout: normalizePaths(res.stdout),
        stderr: normalizePaths(res.stderr),
        calls,
      };
    };

    return { repo, staging, fake, runRecorded };
  }

  // Recorded from pre-move cli.ts (commit b59e47dd) before extracting plan-pipeline.ts.
  const PINNED_PLAN_ID = '0734886018b2dd302ab2a5319ca4186613eb235ec1ccf855af9b5b766532467d';

  const EXPECTED_PULL_CALLS: RecordedCall[] = [
    {
      runner: 'git',
      argv: ['-C', '<REPO_DIR>', 'remote', 'get-url', 'origin'],
    },
    {
      runner: 'gh',
      argv: [
        'api',
        'graphql',
        '--hostname',
        'github.com',
        '-f',
        'query=query RoadmapGhRepoProjectByNumber($owner: String!, $name: String!, $projectNumber: Int!) {\n  viewer { login }\n  repository(owner: $owner, name: $name) {\n    id\n    nameWithOwner\n    visibility\n    projectV2(number: $projectNumber) {\n      \n  id\n  number\n  title\n  url\n  closed\n  fields(first: 50) {\n    pageInfo {\n      hasNextPage\n    }\n    nodes {\n      ... on ProjectV2Field {\n        id\n        name\n        dataType\n      }\n      ... on ProjectV2SingleSelectField {\n        id\n        name\n        dataType\n        options {\n          id\n          name\n        }\n      }\n      ... on ProjectV2IterationField {\n        id\n        name\n        dataType\n      }\n    }\n  }\n\n    }\n  }\n}',
        '-f',
        'owner=example-org',
        '-f',
        'name=example-repo',
        '-F',
        'projectNumber=1',
      ],
    },
    {
      runner: 'gh',
      argv: [
        'api',
        'graphql',
        '--hostname',
        'github.com',
        '-f',
        'query=query RoadmapGhProjectItems($projectId: ID!, $cursor: String) {\n  node(id: $projectId) {\n    ... on ProjectV2 {\n      items(first: 100, after: $cursor) {\n        pageInfo {\n          hasNextPage\n          endCursor\n        }\n        nodes {\n          id\n          fieldValues(first: 50) {\n            pageInfo {\n              hasNextPage\n            }\n            nodes {\n              ... on ProjectV2ItemFieldSingleSelectValue {\n                optionId\n                name\n                field { ... on ProjectV2FieldCommon { id name } }\n                creator { login }\n              }\n              ... on ProjectV2ItemFieldNumberValue {\n                number\n                field { ... on ProjectV2FieldCommon { id name } }\n                creator { login }\n              }\n            }\n          }\n          content {\n            ... on Issue {\n              id\n              number\n              title\n              body\n              state\n              url\n              updatedAt\n              repository { id nameWithOwner }\n              author { login }\n              blockedBy(first: 50) {\n                pageInfo {\n                  hasNextPage\n                }\n                nodes {\n                  id\n                  number\n                  state\n                  repository { id nameWithOwner }\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n}',
        '-f',
        'projectId=PVT_kwDOFakeProj01',
      ],
    },
  ];

  const EXPECTED_PLAN_CALLS: RecordedCall[] = [
    ...EXPECTED_PULL_CALLS,
    {
      runner: 'gh',
      argv: [
        'api',
        'graphql',
        '--hostname',
        'github.com',
        '-f',
        'query=query RoadmapGhDiscoveryIssues($owner: String!, $name: String!, $createdBy: String!, $cursor: String) {\n  repository(owner: $owner, name: $name) {\n    issues(first: 50, after: $cursor, filterBy: { createdBy: $createdBy }, orderBy: { field: CREATED_AT, direction: DESC }) {\n      pageInfo {\n        hasNextPage\n        endCursor\n      }\n      nodes {\n        id\n        number\n        title\n        body\n        state\n        url\n        createdAt\n        updatedAt\n        author { login }\n        repository { id nameWithOwner }\n      }\n    }\n  }\n}',
        '-f',
        'owner=example-org',
        '-f',
        'name=example-repo',
        '-f',
        'createdBy=example-maintainer',
      ],
    },
    {
      runner: 'gh',
      argv: [
        'api',
        'graphql',
        '--hostname',
        'github.com',
        '-f',
        'query=query RoadmapGhMappedIssues($owner: String!, $name: String!) {\n  repository(owner: $owner, name: $name) {\n    issue_0: issue(number: 102) {\n      id\n      number\n      title\n      body\n      state\n      url\n      updatedAt\n      repository { id nameWithOwner }\n      author { login }\n      blockedBy(first: 50) {\n        pageInfo {\n          hasNextPage\n        }\n        nodes {\n          id\n          number\n          state\n          repository { id nameWithOwner }\n        }\n      }\n    }\n  }\n}',
        '-f',
        'owner=example-org',
        '-f',
        'name=example-repo',
      ],
    },
    {
      runner: 'gh',
      argv: ['auth', 'status', '--hostname', 'github.com'],
    },
    {
      runner: 'git',
      argv: ['-C', '<REPO_DIR>', 'rev-parse', '--show-toplevel', 'HEAD'],
    },
  ];

  const PRE_MOVE_GOLDEN = {
    pull: {
      exitCode: 0,
      stdout:
        'PULL repo=example-org/example-repo project=#1 members=1\n' +
        'EXCLUDED: unmapped=0 untrusted_author=0 missing_from_github=0 node_id_mismatch=0\n' +
        'MARKER_MISMATCHES: 0\n' +
        'STAGING_SNAPSHOT: <STAGING_DIR>/snapshot.json\n' +
        'STAGING_ROADMAP: <STAGING_DIR>/ROADMAP.md\n' +
        'FINGERPRINT: 33e4850328c58ed54ffc539646848142729516ef32cb1fdfe9525b40eda75f3a\n' +
        'STATUS: ok\n',
      stderr: '',
      calls: EXPECTED_PULL_CALLS,
    },
    plan: {
      exitCode: 0,
      stdout:
        'PLAN repo=example-org/example-repo project=#1 operations=5\n' +
        'VISIBILITY: PRIVATE\n' +
        'SOURCE: none plan_files=unknown\n' +
        `PLAN_ID: ${PINNED_PLAN_ID}\n` +
        'COUNTS: executable=10 manual=0 deferred=0 creates_track=1 creates_future=0 adopts=1 updates=1 closes=0 reopens=0 project_adds=1 field_updates=1 blocked_by_adds=1 blocked_by_removes=0\n' +
        'PACING: mutations=9 min_documents=1 min_seconds=0 runs=1\n' +
        'DISCOVERY: checked=3 pages=1\n' +
        'DUE_DATE_POLICY: untouched (Due Date)\n' +
        'EXCLUDED: unmapped=0 untrusted_author=0 missing_from_github=0 node_id_mismatch=0\n' +
        'INPUT .gstack/roadmap-gh-map.json c65dd448094c9b37de18bf50e3a9e198d282e9bf\n' +
        'INPUT CLAUDE.md b874a25d67d10651f4683b8dad1d3eea7a502b1e\n' +
        'INPUT docs/ROADMAP.md 7697d2ec1431da6107b78eacf14dcfd267065225\n' +
        'ADOPT #102 (wi-d4e5f6) [source=marker]\n' +
        'LOCAL_ONLY (wi-001122)\n' +
        'CREATE wi-778899 (1C) [kind=track]: Track 1C: New track to create [group=Group 1: Core foundation, seq=3, blocked_by=none]\n' +
        'UPDATE #101 (wi-a1b2c3): title -> Track 1A: Core work updated\n' +
        'PROJECT_ADD #102 (wi-d4e5f6)\n' +
        'FIELD_UPDATE #102 (wi-d4e5f6): group=none->Group 1: Core foundation, seq=none->2\n' +
        'BLOCKED_BY_ADD #102 (wi-d4e5f6) <- wi-a1b2c3\n' +
        'STATUS: changes\n',
      stderr: '',
      calls: EXPECTED_PLAN_CALLS,
    },
    planJson: {
      exitCode: 0,
      stdout: `${JSON.stringify(
        {
          schema: 'roadmap-gh-plan/v1',
          status: 'changes',
          backend: 'mirror',
          repo: 'example-org/example-repo',
          repoVisibility: 'PRIVATE',
          projectNumber: 1,
          snapshotFingerprint: 'ffb1f948a3387373ca0be0920e41c6afd0306b6654c98750b99cbbdeeb9df26d',
          dueDateFieldsUntouched: ['Due Date'],
          excludedSummary: {
            unmapped: 0,
            untrustedAuthor: 0,
            missingFromGitHub: 0,
            nodeIdMismatch: 0,
          },
          totalOperations: 5,
          counts: {
            executable: 10,
            manual: 0,
            deferred: 0,
            createsTrack: 1,
            createsFuture: 0,
            adopts: 1,
            updates: 1,
            closes: 0,
            reopens: 0,
            projectAdds: 1,
            fieldUpdates: 1,
            blockedByAdds: 1,
            blockedByRemoves: 0,
          },
          inputs: [
            {
              path: '.gstack/roadmap-gh-map.json',
              blobId: 'c65dd448094c9b37de18bf50e3a9e198d282e9bf',
            },
            {
              path: 'CLAUDE.md',
              blobId: 'b874a25d67d10651f4683b8dad1d3eea7a502b1e',
            },
            {
              path: 'docs/ROADMAP.md',
              blobId: '7697d2ec1431da6107b78eacf14dcfd267065225',
            },
          ],
          adopts: [
            {
              workItemId: 'wi-d4e5f6',
              issueNumber: 102,
              issueNodeId: 'I_kwDOFake_example-org_example-repo_102',
              kind: 'track',
              source: 'marker',
            },
          ],
          ignoredMarkers: [],
          manual: [],
          deferred: [],
          localOnly: ['wi-001122'],
          filedElsewhere: [],
          blockers: [],
          executionOperations: [
            {
              id: 'adopt:wi-d4e5f6=#102',
              kind: 'adopt',
              workItemId: 'wi-d4e5f6',
              issueNumber: 102,
              itemKind: 'track',
            },
            {
              id: 'create:wi-778899:5e29b4a4f3e263395dbbdf084d60ec5ed16ec032438a5f62c1736541b1492d08',
              kind: 'create',
              workItemId: 'wi-778899',
              itemKind: 'track',
              payloadHash: '5e29b4a4f3e263395dbbdf084d60ec5ed16ec032438a5f62c1736541b1492d08',
            },
            {
              id: 'project-add:wi-778899',
              kind: 'project-add',
              workItemId: 'wi-778899',
            },
            {
              id: 'field:wi-778899:group=opt_group_1',
              kind: 'field-group',
              workItemId: 'wi-778899',
              target: 'opt_group_1',
            },
            {
              id: 'field:wi-778899:seq=3',
              kind: 'field-seq',
              workItemId: 'wi-778899',
              target: 3,
            },
            {
              id: 'update:wi-a1b2c3:title=029e83d10844fc37c15b56dc931792fba209b497436c8b6543c1493375c91fca',
              kind: 'update-title',
              workItemId: 'wi-a1b2c3',
              issueNumber: 101,
              target: '029e83d10844fc37c15b56dc931792fba209b497436c8b6543c1493375c91fca',
            },
            {
              id: 'project-add:wi-d4e5f6',
              kind: 'project-add',
              workItemId: 'wi-d4e5f6',
              issueNumber: 102,
            },
            {
              id: 'field:wi-d4e5f6:group=opt_group_1',
              kind: 'field-group',
              workItemId: 'wi-d4e5f6',
              issueNumber: 102,
              target: 'opt_group_1',
            },
            {
              id: 'field:wi-d4e5f6:seq=2',
              kind: 'field-seq',
              workItemId: 'wi-d4e5f6',
              issueNumber: 102,
              target: 2,
            },
            {
              id: 'blocked-by-add:wi-d4e5f6:wi-a1b2c3',
              kind: 'blocked-by-add',
              workItemId: 'wi-d4e5f6',
              issueNumber: 102,
              blockerWorkItemId: 'wi-a1b2c3',
            },
          ],
          operations: {
            groupFieldOptions: {
              changed: false,
              reordered: false,
              options: [
                { id: 'opt_group_1', name: 'Group 1: Core foundation', action: 'keep' },
                { id: 'opt_group_2', name: 'Group 2: Follow-up polish', action: 'keep' },
              ],
            },
            issuesCreate: [
              {
                workItemId: 'wi-778899',
                kind: 'track',
                trackId: '1C',
                title: 'Track 1C: New track to create',
                bodyMarker: '<!-- roadmap-gh:id=wi-778899 -->',
                group: 'Group 1: Core foundation',
                seq: 3,
                blockedBy: [],
              },
            ],
            issuesUpdate: [
              {
                workItemId: 'wi-a1b2c3',
                issueNumber: 101,
                titleChanged: true,
                markerFixNeeded: false,
                currentTitle: 'Track 1A: Core work',
                desiredTitle: 'Track 1A: Core work updated',
                desiredMarker: '<!-- roadmap-gh:id=wi-a1b2c3 -->',
              },
            ],
            issuesClose: [],
            issuesReopen: [],
            projectItemsAdd: [{ workItemId: 'wi-d4e5f6', issueNumber: 102 }],
            fieldUpdates: [
              {
                workItemId: 'wi-d4e5f6',
                issueNumber: 102,
                group: {
                  from: null,
                  to: 'Group 1: Core foundation',
                  optionId: 'opt_group_1',
                },
                seq: {
                  from: null,
                  to: 2,
                },
              },
            ],
            blockedByAdd: [
              {
                workItemId: 'wi-d4e5f6',
                issueNumber: 102,
                blockerWorkItemId: 'wi-a1b2c3',
              },
            ],
            blockedByRemove: [],
          },
          planId: PINNED_PLAN_ID,
          discovery: {
            checked: 3,
            pagesFetched: 1,
          },
          pacing: {
            mutations: 9,
            minDocuments: 1,
            minSeconds: 0,
            runs: 1,
          },
          source: {
            head: null,
            planFiles: 'unknown',
          },
        },
        null,
        2,
      )}\n`,
      stderr: '',
      calls: EXPECTED_PLAN_CALLS,
    },
  };

  test('pre-move byte-identity golden for pull, plan, and plan --json is deterministic and matches pinned digest', () => {
    const h1 = buildExtractionHarness('golden-1');
    const h2 = buildExtractionHarness('golden-2');

    const run1 = {
      pull: h1.runRecorded(['pull', '--staging-dir', h1.staging, h1.repo]),
      plan: h1.runRecorded(['plan', h1.repo]),
      planJson: h1.runRecorded(['plan', '--json', h1.repo]),
    };
    const run2 = {
      pull: h2.runRecorded(['pull', '--staging-dir', h2.staging, h2.repo]),
      plan: h2.runRecorded(['plan', h2.repo]),
      planJson: h2.runRecorded(['plan', '--json', h2.repo]),
    };

    expect(run1).toEqual(run2);
    expect(run1).toEqual(PRE_MOVE_GOLDEN);
    const parsed = JSON.parse(run1.planJson.stdout) as PlanDiff;
    expect(parsed.planId).toBe(PINNED_PLAN_ID);
  });

  test('pull --json prints the staged snapshot and staging paths', () => {
    const h = buildExtractionHarness('pull-json');
    const result = h.runRecorded(['pull', '--json', '--staging-dir', h.staging, h.repo]);
    const snapshot = JSON.parse(readFileSync(join(h.staging, 'snapshot.json'), 'utf8')) as RemotePlanSnapshot;
    const printed = {
      ...snapshot,
      staging: {
        stagingDir: '<STAGING_DIR>',
        snapshotPath: '<STAGING_DIR>/snapshot.json',
        roadmapPath: '<STAGING_DIR>/ROADMAP.md',
      },
    };

    expect(result).toEqual({
      exitCode: 0,
      stdout: `${JSON.stringify(printed, null, 2)}\n`,
      stderr: '',
      calls: EXPECTED_PULL_CALLS,
    });
  });

  test('a missing default ID map has no bytes or blob ID', () => {
    const result = readIdMap(freshDir('without-id-map'));
    expect(result).toMatchObject({ ok: true, exists: false, bytes: null, blobId: null });
  });

  test('buildPlanDiff() returns the same planId as plan --json and exposes internal apply fields', () => {
    const h = buildExtractionHarness('same-plan-id');
    const cliRes = h.runRecorded(['plan', '--json', h.repo]);
    expect(cliRes.exitCode, cliRes.stderr).toBe(0);
    const cliPlan = JSON.parse(cliRes.stdout) as PlanDiff;

    const pipeRes = buildPlanDiff({
      repoRoot: h.repo,
      cwd: h.repo,
      env: {},
      ghRunner: h.fake.ghRunner,
      gitRunner: h.fake.gitRunner,
      trustedLogins: [],
    });
    expect(pipeRes.ok).toBe(true);
    if (!pipeRes.ok) return;

    expect(pipeRes.diff.planId).toBe(cliPlan.planId);
    expect(pipeRes.diff.planId).toBe(PINNED_PLAN_ID);
    expect(pipeRes.diff).toEqual(cliPlan);
    expect(pipeRes.repoRef.slug).toBe('example-org/example-repo');
    expect(pipeRes.viewer).toBe('example-maintainer');
    expect(pipeRes.trustedLoginsSource).toBe('id-map');
    expect(pipeRes.idMapPath).toBe(join(h.repo, '.gstack', 'roadmap-gh-map.json'));
    const mapBytes = readFileSync(pipeRes.idMapPath);
    expect(pipeRes.idMapBytes).toEqual(mapBytes);
    expect(pipeRes.idMapBlobId).toBe(computeGitBlobId(mapBytes));
    expect(pipeRes.idMap.items['wi-a1b2c3']?.issueNumber).toBe(101);
    expect(pipeRes.snapshot.project?.id).toBe('PVT_kwDOFakeProj01');
    expect(pipeRes.snapshot.members.map((m) => m.workItemId).sort()).toEqual(['wi-a1b2c3', 'wi-d4e5f6']);
    expect(pipeRes.remoteState.issues.some((issue) => issue.number === 102)).toBe(true);
  });

  test('plan-pipeline.ts imports only allowed read-only modules and node: built-ins', () => {
    const pipelineSource = readFileSync(join(ROOT, 'src', 'roadmap-gh', 'plan-pipeline.ts'), 'utf8');
    const allowedLocal = new Set(['./config.ts', './gh.ts', './model.ts']);
    const specifiers = new Bun.Transpiler({ loader: 'ts' })
      .scanImports(pipelineSource)
      .map(({ path }) => path);
    // The transpiler elides type-only imports. Check their specifiers too.
    const typeOnly = /^[ \t]*(?:import|export)\s+type\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)\s*from\s*['"]([^'"]+)['"]/gm;
    for (const [, specifier] of pipelineSource.matchAll(typeOnly)) specifiers.push(specifier!);

    expect(pipelineSource).not.toMatch(/\b(?:import|require)\s*\(/);
    expect(specifiers.length).toBeGreaterThan(0);
    for (const spec of specifiers) {
      const ok = spec.startsWith('node:') || allowedLocal.has(spec);
      expect(ok, `Disallowed import specifier in plan-pipeline.ts: ${spec}`).toBe(true);
    }
  });
});

describe('Track 118A-1d: write readiness for mirror mode (read-only)', () => {
  const makeIsolatedGitEnv = (): NodeJS.ProcessEnv => {
    const fakeHome = freshDir('git-home');
    return {
      PATH: process.env.PATH ?? '',
      HOME: fakeHome,
      XDG_CONFIG_HOME: join(fakeHome, '.config'),
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
    };
  };

  const runGit = (cwd: string, args: string[], env: NodeJS.ProcessEnv): string => {
    const res = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    if (res.status !== 0) {
      throw new Error(`git ${args.join(' ')} failed (${res.status}): ${res.stderr}`);
    }
    return res.stdout;
  };

  const makeRepo = (opts: {
    name: string;
    backend?: 'files' | 'mirror';
    roadmap?: string;
    future?: string;
    map?: SyncIdMap;
    realGit?: boolean;
    env?: NodeJS.ProcessEnv;
  }) => {
    const repo = freshDir(opts.name);
    if (opts.realGit) {
      const env = opts.env ?? makeIsolatedGitEnv();
      runGit(repo, ['init'], env);
      runGit(repo, ['config', 'user.email', `test\x40example.invalid`], env);
      runGit(repo, ['config', 'user.name', 'Example Test'], env);
    } else {
      mkdirSync(join(repo, '.git'), { recursive: true });
    }
    mkdirSync(join(repo, 'docs'), { recursive: true });
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    const backend = opts.backend ?? 'mirror';
    writeFileSync(join(repo, 'CLAUDE.md'), `# Project\n<!-- roadmap:plan_backend=${backend} -->\n`);
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      opts.roadmap ??
        '# Roadmap\n\n## Current Plan\n\n### Group 1: Core foundation\n\n##### Track 1A: Core work\n_id: wi-a1b2c3_\n',
    );
    if (opts.future !== undefined) {
      writeFileSync(join(repo, 'docs', 'roadmap-future.md'), opts.future);
    }
    if (opts.map) {
      writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(opts.map, null, 2)}\n`);
    }
    return repo;
  };

  // --- T1: Scope parsing and person-run read-path FIX lines ---

  test('T1: Token scopes: none parses to scopes: [] and doctor gh-auth returns ok', () => {
    const runner: GhRunner = (args) => {
      if (args[0] === '--version') return { ok: true, exitCode: 0, stdout: 'gh version 2.65.0\n', stderr: '' };
      if (args[0] === 'auth' && args[1] === 'status') {
        return { ok: true, exitCode: 0, stdout: AUTH_STATUS_NO_SCOPES_TXT, stderr: '' };
      }
      return makeFixtureGhRunner()(args);
    };

    const parsed = checkGhAuth(runner, { env: {} });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.scopes).toEqual([]);
      expect(parsed.account).toBe('example-maintainer');
    }

    const repo = makeRepo({ name: 't1-no-scopes', backend: 'files' });
    const report = runDoctor({
      repoRoot: repo,
      env: {},
      ghRunner: runner,
      gitRunner: () => ({ ok: true, exitCode: 0, stdout: 'https://github.com/example-org/example-repo.git\n', stderr: '' }),
    });
    const authCheck = report.checks.find((c) => c.name === 'gh-auth');
    expect(authCheck?.status).toBe('ok');
  });

  test('T1: an empty scope heading does not consume the next status line', () => {
    const status = AUTH_STATUS_NO_SCOPES_TXT.replace('Token scopes: none', 'Token scopes: \n  - Status: active');
    const runner: GhRunner = () => ({ ok: true, exitCode: 0, stdout: status, stderr: '' });
    expect(checkGhAuth(runner, { env: {} })).toMatchObject({ ok: true, scopes: [] });
  });

  test('T1: four gh.ts FIX lines and doctor gh-auth FIX are person-run, mode-neutral, and respect token env vars', () => {
    const CANARY = 'CANARY_TOKEN_VALUE_DO_NOT_LEAK_999';

    const getFourGhFixes = (env: NodeJS.ProcessEnv): string[] => {
      // 1. gh_auth_failed
      const authFail = checkGhAuth(
        () => ({ ok: false, exitCode: 1, stdout: '', stderr: 'not logged in' }),
        { env },
      );
      expect(authFail.ok).toBe(false);

      // 2. gh_failed (non-zero gh api exit)
      const ghFail = runGraphQLRead(
        () => ({ ok: false, exitCode: 1, stdout: '', stderr: 'HTTP 403 Forbidden' }),
        'query Q { viewer { login } }',
        {},
        { env },
      );
      expect(ghFail.ok).toBe(false);

      // 3. graphql_error (GraphQL errors envelope)
      const gqlErr = runGraphQLRead(
        () => ({
          ok: true,
          exitCode: 0,
          stdout: JSON.stringify({ errors: [{ type: 'FORBIDDEN', message: 'missing scope' }] }),
          stderr: '',
        }),
        'query Q { viewer { login } }',
        {},
        { env },
      );
      expect(gqlErr.ok).toBe(false);

      // 4. items node missing (null node in Project items query)
      let callIdx = 0;
      const itemsNull = fetchRemotePlanState(
        () => {
          callIdx++;
          if (callIdx === 1) {
            return { ok: true, exitCode: 0, stdout: JSON.stringify(PROJECT_PULL.repoProjects), stderr: '' };
          }
          return { ok: true, exitCode: 0, stdout: JSON.stringify({ data: { node: null } }), stderr: '' };
        },
        { owner: 'example-org', name: 'example-repo', mappedIssueNumbers: [], includeItems: true },
        { env },
      );
      expect(itemsNull.ok).toBe(false);

      return [
        !authFail.ok ? authFail.fix : '',
        !ghFail.ok ? ghFail.fix : '',
        !gqlErr.ok ? gqlErr.fix : '',
        !itemsNull.ok ? itemsNull.fix : '',
      ];
    };

    const getDoctorAuthWarn = (env: NodeJS.ProcessEnv) => {
      const repo = makeRepo({ name: 't1-doc-warn', backend: 'files' });
      const noProjAuth =
        'github.com\n  ✓ Logged in to github.com account example-maintainer (keyring)\n  - Active account: true\n  - Token scopes: \'gist\', \'repo\'\n';
      const runner: GhRunner = (args) => {
        if (args[0] === '--version') return { ok: true, exitCode: 0, stdout: 'gh version 2.65.0\n', stderr: '' };
        if (args[0] === 'auth' && args[1] === 'status') return { ok: true, exitCode: 0, stdout: noProjAuth, stderr: '' };
        return makeFixtureGhRunner()(args);
      };
      const report = runDoctor({
        repoRoot: repo,
        env,
        ghRunner: runner,
        gitRunner: () => ({ ok: true, exitCode: 0, stdout: 'https://github.com/example-org/example-repo.git\n', stderr: '' }),
      });
      const check = report.checks.find((c) => c.name === 'gh-auth');
      expect(check?.status).toBe('warn');
      return check!;
    };

    // Under env: {}
    const emptyFixes = [...getFourGhFixes({}), getDoctorAuthWarn({}).fix ?? ''];
    for (const fix of emptyFixes) {
      expect(fix).toContain('a person runs in a terminal:');
      expect(fix).toContain('-h github.com');
      expect(fix).toContain('read:project');
      expect(fix).toContain('project');
    }
    expect(getDoctorAuthWarn({}).recovery).toBe('ask_human');

    // Under GH_TOKEN
    const ghTokFixes = [...getFourGhFixes({ GH_TOKEN: CANARY }), getDoctorAuthWarn({ GH_TOKEN: CANARY }).fix ?? ''];
    for (const fix of ghTokFixes) {
      expect(fix).toContain('GH_TOKEN');
      expect(fix).not.toContain('gh auth refresh');
      expect(fix).not.toContain(CANARY);
    }

    // Under GITHUB_TOKEN alone
    const githubTokFixes = [
      ...getFourGhFixes({ GITHUB_TOKEN: CANARY }),
      getDoctorAuthWarn({ GITHUB_TOKEN: CANARY }).fix ?? '',
    ];
    for (const fix of githubTokFixes) {
      expect(fix).toContain('GITHUB_TOKEN');
      expect(fix).not.toContain('GH_TOKEN');
      expect(fix).not.toContain('gh auth refresh');
      expect(fix).not.toContain(CANARY);
    }

    // With both set, GH_TOKEN wins
    expect(tokenEnvVarName({ GH_TOKEN: CANARY, GITHUB_TOKEN: 'other' })).toBe('GH_TOKEN');
    const bothFixes = [
      ...getFourGhFixes({ GH_TOKEN: CANARY, GITHUB_TOKEN: 'other' }),
      getDoctorAuthWarn({ GH_TOKEN: CANARY, GITHUB_TOKEN: 'other' }).fix ?? '',
    ];
    for (const fix of bothFixes) {
      expect(fix).toContain('GH_TOKEN');
      expect(fix).not.toContain(CANARY);
    }
  });

  test('T1: renderCommand leaves plain tokens bare and quotes shell metacharacters', () => {
    expect(renderCommand(['gh', 'auth', 'refresh', '-h', 'github.com', '-s', 'project,repo'])).toBe(
      'gh auth refresh -h github.com -s project,repo',
    );
    expect(renderCommand(['echo', '$(rm -rf /)', '`id`', "a'b"])).toBe(
      "echo '$(rm -rf /)' '`id`' 'a'\\''b'",
    );
    expect(readPathScopeFix({})).toContain('gh auth refresh -h github.com -s read:project');
  });

  test('T1: every gh auth refresh in docs/plan-backends.md is followed by -h github.com', () => {
    const doc = readFileSync(join(ROOT, 'docs', 'plan-backends.md'), 'utf8');
    const matches = [...doc.matchAll(/gh auth refresh([^\n`]*)/g)];
    expect(matches.length).toBeGreaterThan(0);
    for (const m of matches) {
      expect(m[0]).toMatch(/^gh auth refresh -h github\.com\b/);
    }
  });

  // --- T2: Write scope in mirror-mode plan and doctor ---

  test('T2: mirror-mode plan reports missing_write_scope blocker with auth-status.txt', () => {
    const fake = createFakeGitHub({ authStatus: AUTH_STATUS_TXT });
    const repo = makeRepo({
      name: 't2-missing-scope',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });

    const textRes = runCli(['plan', repo], { env: {}, ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(textRes.exitCode, textRes.stderr).toBe(0);
    expect(textRes.stdout).toContain('BLOCKER missing_write_scope:');
    expect(textRes.stdout).toContain('anchor=docs/plan-backends.md#missing_write_scope');
    expect(textRes.stdout).toContain('FIX: a person runs in a terminal: gh auth refresh -h github.com -s project');
    expect(textRes.stdout).toContain('STATUS: changes');

    const jsonRes = runCli(['plan', '--json', repo], { env: {}, ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(jsonRes.exitCode, jsonRes.stderr).toBe(0);
    const diff = JSON.parse(jsonRes.stdout) as PlanDiff;
    const blocker = diff.blockers.find((b) => b.code === 'missing_write_scope');
    expect(blocker).toBeDefined();
    expect(blocker?.recovery).toBe('ask_human');
    expect(blocker?.sideEffects).toBe('none');
    expect(blocker?.anchor).toBe('docs/plan-backends.md#missing_write_scope');
  });

  test('T2: unlisted scopes (none) and failed gh auth status emit no missing_write_scope blocker', () => {
    const repo = makeRepo({
      name: 't2-unlisted',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });

    const fakeNone = createFakeGitHub({ authStatus: AUTH_STATUS_NO_SCOPES_TXT });
    const noneRes = runCli(['plan', '--json', repo], { env: {}, ghRunner: fakeNone.ghRunner, gitRunner: fakeNone.gitRunner });
    expect(noneRes.exitCode, noneRes.stderr).toBe(0);
    const noneDiff = JSON.parse(noneRes.stdout) as PlanDiff;
    expect(noneDiff.blockers.some((b) => b.code === 'missing_write_scope')).toBe(false);

    const fakeBase = createFakeGitHub();
    const failingAuthGh: GhRunner = (args, opts) => {
      if (args[0] === 'auth' && args[1] === 'status') {
        return { ok: false, exitCode: 1, stdout: '', stderr: 'auth check failed' };
      }
      return fakeBase.ghRunner(args, opts);
    };
    const failRes = runCli(['plan', '--json', repo], { env: {}, ghRunner: failingAuthGh, gitRunner: fakeBase.gitRunner });
    expect(failRes.exitCode, failRes.stderr).toBe(0);
    const failDiff = JSON.parse(failRes.stdout) as PlanDiff;
    expect(failDiff.blockers.some((b) => b.code === 'missing_write_scope')).toBe(false);
  });

  test('T2: project without repo/public_repo reports missing repo; public_repo satisfies it', () => {
    expect(missingWriteScopes([])).toEqual([]);
    expect(missingWriteScopes(['project', 'repo'])).toEqual([]);
    expect(missingWriteScopes(['project', 'public_repo'])).toEqual([]);
    expect(missingWriteScopes(['read:project', 'repo'])).toEqual(['project']);
    expect(missingWriteScopes(['project'])).toEqual(['repo']);
    expect(missingWriteScopes(['gist'])).toEqual(['project', 'repo']);

    const projectOnlyAuth =
      'github.com\n  ✓ Logged in to github.com account example-maintainer (keyring)\n  - Active account: true\n  - Token scopes: \'project\'\n';
    const fakeProjOnly = createFakeGitHub({ authStatus: projectOnlyAuth });
    const repo = makeRepo({
      name: 't2-project-only',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const res = runCli(['plan', repo], { env: {}, ghRunner: fakeProjOnly.ghRunner, gitRunner: fakeProjOnly.gitRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(res.stdout).toContain('BLOCKER missing_write_scope:');
    expect(res.stdout).toContain('gh auth refresh -h github.com -s repo');

    const publicRepoAuth =
      'github.com\n  ✓ Logged in to github.com account example-maintainer (keyring)\n  - Active account: true\n  - Token scopes: \'project\', \'public_repo\'\n';
    const fakePub = createFakeGitHub({ authStatus: publicRepoAuth });
    const pubRes = runCli(['plan', '--json', repo], { env: {}, ghRunner: fakePub.ghRunner, gitRunner: fakePub.gitRunner });
    expect(pubRes.exitCode, pubRes.stderr).toBe(0);
    const pubDiff = JSON.parse(pubRes.stdout) as PlanDiff;
    expect(pubDiff.blockers.some((b) => b.code === 'missing_write_scope')).toBe(false);
  });

  test('T2: GH_TOKEN in env makes missing_write_scope FIX name GH_TOKEN and never leaks canary', () => {
    const CANARY = 'PLAN_CANARY_SECRET_777';
    const fake = createFakeGitHub({ authStatus: AUTH_STATUS_TXT });
    const repo = makeRepo({
      name: 't2-gh-token',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });

    const textRes = runCli(['plan', repo], {
      env: { GH_TOKEN: CANARY },
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(textRes.exitCode, textRes.stderr).toBe(0);
    expect(textRes.stdout).toContain('GH_TOKEN');
    expect(textRes.stdout).not.toContain('gh auth refresh');
    expect(textRes.stdout).not.toContain(CANARY);

    const jsonRes = runCli(['plan', '--json', repo], {
      env: { GH_TOKEN: CANARY },
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(jsonRes.exitCode, jsonRes.stderr).toBe(0);
    expect(jsonRes.stdout).toContain('GH_TOKEN');
    expect(jsonRes.stdout).not.toContain('gh auth refresh');
    expect(jsonRes.stdout).not.toContain(CANARY);
    expect(scopeFix(['project'], { GH_TOKEN: CANARY })).toContain('GH_TOKEN');
  });

  test('T2: doctor write-scope returns ok, fail, and warn and agrees with plan blocker', () => {
    const repo = makeRepo({
      name: 't2-doctor-write-scope',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const notIgnoredGit: GitRunner = (args) => {
      if (args.includes('check-ignore')) return { ok: false, exitCode: 1, stdout: '', stderr: '' };
      return { ok: true, exitCode: 0, stdout: 'https://github.com/example-org/example-repo.git\n', stderr: '' };
    };

    // ok
    const fakeOk = createFakeGitHub({ authStatus: AUTH_STATUS_WRITE_TXT });
    const repOk = runDoctor({ repoRoot: repo, env: {}, ghRunner: fakeOk.ghRunner, gitRunner: notIgnoredGit });
    expect(repOk.checks.find((c) => c.name === 'write-scope')?.status).toBe('ok');

    // fail (agrees with plan blocker)
    const fakeFail = createFakeGitHub({ authStatus: AUTH_STATUS_TXT });
    const repFail = runDoctor({ repoRoot: repo, env: {}, ghRunner: fakeFail.ghRunner, gitRunner: notIgnoredGit });
    const wsFail = repFail.checks.find((c) => c.name === 'write-scope');
    expect(wsFail?.status).toBe('fail');
    expect(wsFail?.recovery).toBe('ask_human');
    expect(wsFail?.fix).toContain('gh auth refresh -h github.com -s project');
    const cliDocFail = runCli(['doctor', repo], { env: {}, ghRunner: fakeFail.ghRunner, gitRunner: notIgnoredGit });
    expect(cliDocFail.exitCode).toBe(1);

    // warn (unlisted)
    const fakeWarn = createFakeGitHub({ authStatus: AUTH_STATUS_NO_SCOPES_TXT });
    const repWarn = runDoctor({ repoRoot: repo, env: {}, ghRunner: fakeWarn.ghRunner, gitRunner: notIgnoredGit });
    const wsWarn = repWarn.checks.find((c) => c.name === 'write-scope');
    expect(wsWarn?.status).toBe('warn');
    expect(wsWarn?.fix).toBeUndefined();

    // warn with GH_TOKEN gets token-replacement fix
    const repWarnTok = runDoctor({
      repoRoot: repo,
      env: { GH_TOKEN: 'canary_tok' },
      ghRunner: fakeWarn.ghRunner,
      gitRunner: notIgnoredGit,
    });
    const wsWarnTok = repWarnTok.checks.find((c) => c.name === 'write-scope');
    expect(wsWarnTok?.status).toBe('warn');
    expect(wsWarnTok?.fix).toContain('GH_TOKEN');
    expect(wsWarnTok?.recovery).toBe('ask_human');
  });

  test('T2: files-mode plan records no auth status call and shows no blocker', () => {
    const fake = createFakeGitHub({ authStatus: AUTH_STATUS_TXT });
    const repo = makeRepo({
      name: 't2-files-mode',
      backend: 'files',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const res = runCli(['plan', '--json', repo], { env: {}, ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(fake.requests.some((r) => r.args[0] === 'auth' && r.args[1] === 'status')).toBe(false);
    const diff = JSON.parse(res.stdout) as PlanDiff;
    expect(diff.blockers).toEqual([]);
  });

  // --- T3: Doctor trusted-viewer and map-tracking checks ---

  test('T3: trusted-viewer ok via map, viewer default, and case difference; fail agrees with plan', () => {
    const notIgnoredGit: GitRunner = (args) => {
      if (args.includes('check-ignore')) return { ok: false, exitCode: 1, stdout: '', stderr: '' };
      return { ok: true, exitCode: 0, stdout: 'https://github.com/example-org/example-repo.git\n', stderr: '' };
    };

    // 1. ok via map's trustedLogins (with case difference)
    const fakeCase = createFakeGitHub({ viewerLogin: 'Example-Maintainer' });
    const repoMap = makeRepo({
      name: 't3-tv-map',
      backend: 'mirror',
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: {},
      },
    });
    const repMap = runDoctor({ repoRoot: repoMap, env: {}, ghRunner: fakeCase.ghRunner, gitRunner: notIgnoredGit });
    const tvMap = repMap.checks.find((c) => c.name === 'trusted-viewer');
    expect(tvMap?.status).toBe('ok');
    expect(tvMap?.detail).toContain('Example-Maintainer');
    expect(tvMap?.detail).toContain('id-map');

    // 2. ok via viewer default
    const fakeDef = createFakeGitHub({ viewerLogin: 'example-maintainer' });
    const repoDef = makeRepo({
      name: 't3-tv-default',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const repDef = runDoctor({ repoRoot: repoDef, env: {}, ghRunner: fakeDef.ghRunner, gitRunner: notIgnoredGit });
    const tvDef = repDef.checks.find((c) => c.name === 'trusted-viewer');
    expect(tvDef?.status).toBe('ok');
    expect(tvDef?.detail).toContain('viewer-default');

    // 3. fail with --trusted-login other-login, agreeing with plan's viewer_not_trusted blocker
    const repFail = runDoctor({
      repoRoot: repoDef,
      env: {},
      trustedLogins: ['other-login'],
      ghRunner: fakeDef.ghRunner,
      gitRunner: notIgnoredGit,
    });
    const tvFail = repFail.checks.find((c) => c.name === 'trusted-viewer');
    expect(tvFail?.status).toBe('fail');
    expect(tvFail?.detail).toContain('example-maintainer');
    expect(tvFail?.detail).toContain('other-login');
    expect(tvFail?.fix).toContain('--trusted-login example-maintainer');

    const planRes = runCli(['plan', '--json', '--trusted-login', 'other-login', repoDef], {
      env: {},
      ghRunner: fakeDef.ghRunner,
      gitRunner: fakeDef.gitRunner,
    });
    expect(planRes.exitCode, planRes.stderr).toBe(0);
    const planDiff = JSON.parse(planRes.stdout) as PlanDiff;
    expect(planDiff.blockers.some((b) => b.code === 'viewer_not_trusted')).toBe(true);

    // 4. resolveTrustedLogins normalization
    expect(resolveTrustedLogins([' Bob ', 'alice', 'BOB'], { trustedLogins: ['x'] }, 'viewer')).toEqual({
      logins: ['alice', 'bob'],
      source: '--trusted-login',
    });

    // 5. files-mode doctor lists exactly 8 checks
    const filesRepo = makeRepo({ name: 't3-files-doc', backend: 'files' });
    const filesRep = runDoctor({ repoRoot: filesRepo, env: {}, ghRunner: fakeDef.ghRunner, gitRunner: notIgnoredGit });
    expect(filesRep.checks.map((c) => c.name)).toEqual([
      'backend',
      'gh-cli',
      'gh-auth',
      'id-map',
      'repo',
      'project',
      'project-fields',
      'trusted-logins',
    ]);
  });

  test('T3: map-tracking with real git covers .gstack/, negation, .gstack/*, committed map, and non-git dir', () => {
    const gitEnv = makeIsolatedGitEnv();
    const fake = createFakeGitHub();
    const baseMap: SyncIdMap = {
      schema: ID_MAP_SCHEMA,
      repo: 'example-org/example-repo',
      projectNumber: 1,
      items: {},
    };

    // 1. .gstack/ -> warn naming .gitignore:1:.gstack/ and fix has .gstack/* and !/.gstack/roadmap-gh-map.json
    const r1 = makeRepo({ name: 't3-git-dir-rule', backend: 'mirror', map: baseMap, realGit: true, env: gitEnv });
    writeFileSync(join(r1, '.gitignore'), '.gstack/\n');
    const doc1 = runDoctor({ repoRoot: r1, env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    const mt1 = doc1.checks.find((c) => c.name === 'map-tracking');
    expect(mt1?.status).toBe('warn');
    expect(mt1?.detail).toContain('.gitignore:1:.gstack/');
    expect(mt1?.fix).toContain('.gstack/*');
    expect(mt1?.fix).toContain('!/.gstack/roadmap-gh-map.json');

    // 2. .gstack/ followed by negation still gives warn
    writeFileSync(join(r1, '.gitignore'), '.gstack/\n!/.gstack/roadmap-gh-map.json\n');
    const doc2 = runDoctor({ repoRoot: r1, env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    expect(doc2.checks.find((c) => c.name === 'map-tracking')?.status).toBe('warn');

    // 3. .gstack/* followed by negation gives ok
    writeFileSync(join(r1, '.gitignore'), '.gstack/*\n!/.gstack/roadmap-gh-map.json\n');
    const doc3 = runDoctor({ repoRoot: r1, env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    expect(doc3.checks.find((c) => c.name === 'map-tracking')?.status).toBe('ok');

    // 4. no ignore rule gives ok
    rmSync(join(r1, '.gitignore'));
    const doc4 = runDoctor({ repoRoot: r1, env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    expect(doc4.checks.find((c) => c.name === 'map-tracking')?.status).toBe('ok');

    // 5. ignored but force-added and committed map gives ok
    writeFileSync(join(r1, '.gitignore'), '.gstack/\n');
    runGit(r1, ['add', '-f', '.gstack/roadmap-gh-map.json'], gitEnv);
    runGit(r1, ['commit', '-m', 'track map'], gitEnv);
    const doc5 = runDoctor({ repoRoot: r1, env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    expect(doc5.checks.find((c) => c.name === 'map-tracking')?.status).toBe('ok');

    // 6. non-git directory gives warn with no fix
    const nonGit = freshDir('t3-non-git');
    mkdirSync(join(nonGit, 'docs'), { recursive: true });
    mkdirSync(join(nonGit, '.gstack'), { recursive: true });
    writeFileSync(join(nonGit, 'CLAUDE.md'), '<!-- roadmap:plan_backend=mirror -->\n');
    writeFileSync(join(nonGit, '.gstack', 'roadmap-gh-map.json'), `${JSON.stringify(baseMap, null, 2)}\n`);
    const doc6 = runDoctor({ repoRoot: nonGit, env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    const mt6 = doc6.checks.find((c) => c.name === 'map-tracking');
    expect(mt6?.status).toBe('warn');
    expect(mt6?.fix).toBeUndefined();
  });

  test('T3: checkMapIgnored parser handles source path with colon and ! negation pattern', () => {
    const repoRoot = '/tmp/example-repo';
    const mapPath = '/tmp/example-repo/.gstack/roadmap-gh-map.json';

    function ignoreRunner(source: string, line: string, pattern: string): GitRunner {
      return (args, _cwd, _env, input) => {
        if (args.includes('--show-prefix')) {
          return { ok: true, exitCode: 0, stdout: '\n', stderr: '' };
        }
        expect(args).toContain('core.fsmonitor=false');
        expect(args).toContain('--no-optional-locks');
        expect(input).toBe('.gstack/roadmap-gh-map.json\0');
        return {
          ok: true,
          exitCode: 0,
          stdout: [source, line, pattern, '.gstack/roadmap-gh-map.json', ''].join('\0'),
          stderr: '',
        };
      };
    }
    const colonRunner = ignoreRunner('/tmp/dir:12:example/.gitignore', '3', '.gstack/');
    expect(checkMapIgnored(repoRoot, mapPath, colonRunner, {})).toEqual({
      status: 'ignored',
      source: '/tmp/dir:12:example/.gitignore',
      line: 3,
      pattern: '.gstack/',
      path: '.gstack/roadmap-gh-map.json',
    });

    const negationRunner = ignoreRunner('.gitignore', '2', '!/.gstack/roadmap-gh-map.json');
    expect(checkMapIgnored(repoRoot, mapPath, negationRunner, {})).toEqual({
      status: 'not_ignored',
    });
  });

  test('T3: map-tracking anchors the exception in its ignore file and checks only the named worktree', () => {
    const env = makeIsolatedGitEnv();
    const map: SyncIdMap = { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} };
    const repo = makeRepo({ name: 't3-nested-ignore', backend: 'mirror', realGit: true, env, map });
    const { ghRunner } = createFakeGitHub();
    const nestedIgnore = join(repo, '.gstack', '.gitignore');
    const mapTracking = () => runDoctor({ repoRoot: repo, env, ghRunner })
      .checks.find((check) => check.name === 'map-tracking');
    writeFileSync(nestedIgnore, '*.json\n');
    expect(mapTracking()?.fix).toContain('Add !/roadmap-gh-map.json after that rule in .gstack/.gitignore.');
    writeFileSync(nestedIgnore, '*.json\n!/roadmap-gh-map.json\n');
    expect(mapTracking()?.status).toBe('ok');

    const nested = join(repo, 'nested');
    mkdirSync(nested);
    expect(checkMapIgnored(nested, join(nested, 'map.json'), defaultGitRunner, env).status).toBe('error');

    rmSync(nestedIgnore);
    mkdirSync(join(repo, 'config'));
    const globalIgnore = join(repo, 'config', '.gitignore');
    const gitRunner: GitRunner = (args, cwd, gitEnv, input) =>
      defaultGitRunner(['-c', 'core.excludesFile=config/.gitignore', ...args], cwd, gitEnv, input);
    const globalTracking = () => runDoctor({ repoRoot: repo, env, ghRunner, gitRunner })
      .checks.find((check) => check.name === 'map-tracking');
    writeFileSync(globalIgnore, '*.json\n');
    expect(globalTracking()?.fix).toContain('Add !/.gstack/roadmap-gh-map.json after that rule in config/.gitignore.');
    writeFileSync(globalIgnore, '*.json\n!/.gstack/roadmap-gh-map.json\n');
    expect(globalTracking()?.status).toBe('ok');
  });

  // --- T4: VISIBILITY, SOURCE and PACING in mirror-mode plan ---

  test('T4: PUBLIC fake prints VISIBILITY: PUBLIC', () => {
    const fake = createFakeGitHub({ visibility: 'PUBLIC' });
    const repo = makeRepo({
      name: 't4-public-vis',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const res = runCli(['plan', repo], { env: {}, ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(res.stdout).toContain('VISIBILITY: PUBLIC\n');
  });

  test('T4: SOURCE with real git handles unborn HEAD, clean, dirty, unrelated commit, and leaves repo byte-identical', () => {
    const gitEnv = makeIsolatedGitEnv();
    const fake = createFakeGitHub();
    const repo = makeRepo({
      name: 't4-real-git-source',
      backend: 'mirror',
      realGit: true,
      env: gitEnv,
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });

    // 1. unborn HEAD -> SOURCE: none plan_files=unknown
    const unbornRes = runCli(['plan', repo], { env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    expect(unbornRes.exitCode, unbornRes.stderr).toBe(0);
    expect(unbornRes.stdout).toContain('SOURCE: none plan_files=unknown\n');

    // 2. commit all plan inputs -> SOURCE: <HEAD> plan_files=clean
    runGit(repo, ['add', 'CLAUDE.md', 'docs/ROADMAP.md', '.gstack/roadmap-gh-map.json'], gitEnv);
    runGit(repo, ['commit', '-m', 'initial plan'], gitEnv);
    const head1 = runGit(repo, ['rev-parse', 'HEAD'], gitEnv).trim();

    // Verify repo tree including .git/index is byte-identical before and after plan
    const beforeSnapshot = treeSnapshot(repo);
    const cleanText = runCli(['plan', repo], { env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    const afterSnapshot = treeSnapshot(repo);
    expect(afterSnapshot).toEqual(beforeSnapshot);
    expect(cleanText.exitCode, cleanText.stderr).toBe(0);
    expect(cleanText.stdout).toContain(`SOURCE: ${head1} plan_files=clean\n`);

    const cleanJson = runCli(['plan', '--json', repo], { env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    const cleanDiff = JSON.parse(cleanJson.stdout) as PlanDiff;
    expect(cleanDiff.source).toEqual({ head: head1, planFiles: 'clean' });

    // 3. unrelated commit changes SOURCE head but NOT planId
    writeFileSync(join(repo, 'README.md'), '# Unrelated\n');
    runGit(repo, ['add', 'README.md'], gitEnv);
    runGit(repo, ['commit', '-m', 'unrelated'], gitEnv);
    const head2 = runGit(repo, ['rev-parse', 'HEAD'], gitEnv).trim();
    expect(head2).not.toBe(head1);

    const afterCommitJson = runCli(['plan', '--json', repo], {
      env: gitEnv,
      ghRunner: fake.ghRunner,
      gitRunner: defaultGitRunner,
    });
    const afterCommitDiff = JSON.parse(afterCommitJson.stdout) as PlanDiff;
    expect(afterCommitDiff.source).toEqual({ head: head2, planFiles: 'clean' });
    expect(afterCommitDiff.planId).toBe(cleanDiff.planId);

    // 4. edited docs/ROADMAP.md gives plan_files=dirty
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      '# Roadmap\n\n## Current Plan\n\n### Group 1: Core foundation\n\n##### Track 1A: Core work edited\n_id: wi-a1b2c3_\n',
    );
    const dirtyEdit = runCli(['plan', repo], { env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    expect(dirtyEdit.exitCode, dirtyEdit.stderr).toBe(0);
    expect(dirtyEdit.stdout).toContain(`SOURCE: ${head2} plan_files=dirty\n`);

    // 5. untracked map gives plan_files=dirty
    runGit(repo, ['checkout', '--', 'docs/ROADMAP.md'], gitEnv);
    runGit(repo, ['rm', '--cached', '.gstack/roadmap-gh-map.json'], gitEnv);
    runGit(repo, ['commit', '-m', 'untrack map'], gitEnv);
    const head3 = runGit(repo, ['rev-parse', 'HEAD'], gitEnv).trim();
    const dirtyUntracked = runCli(['plan', repo], { env: gitEnv, ghRunner: fake.ghRunner, gitRunner: defaultGitRunner });
    expect(dirtyUntracked.exitCode, dirtyUntracked.stderr).toBe(0);
    expect(dirtyUntracked.stdout).toContain(`SOURCE: ${head3} plan_files=dirty\n`);
  });

  test('T4: readPlanSource scripted git failures fall back and plan exits 0', () => {
    const repo = makeRepo({
      name: 't4-source-fallbacks',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const canonicalRepo = realpathSync(repo);
    const validSha = 'a'.repeat(40);

    // rev-parse fails
    expect(
      readPlanSource(repo, ['docs/ROADMAP.md'], () => ({ ok: false, exitCode: 128, stdout: '', stderr: 'fatal' }), {}),
    ).toEqual({ head: null, planFiles: 'unknown' });

    // toplevel differs
    const otherDir = freshDir('t4-other-top');
    expect(
      readPlanSource(
        repo,
        ['docs/ROADMAP.md'],
        () => ({ ok: true, exitCode: 0, stdout: `${otherDir}\n${validSha}\n`, stderr: '' }),
        {},
      ),
    ).toEqual({ head: null, planFiles: 'unknown' });

    // head is not hex
    expect(
      readPlanSource(
        repo,
        ['docs/ROADMAP.md'],
        () => ({ ok: true, exitCode: 0, stdout: `${canonicalRepo}\nnot-a-sha\n`, stderr: '' }),
        {},
      ),
    ).toEqual({ head: null, planFiles: 'unknown' });

    // status fails
    const statusFailRunner: GitRunner = (args) => {
      if (args.includes('rev-parse')) {
        return { ok: true, exitCode: 0, stdout: `${canonicalRepo}\n${validSha}\n`, stderr: '' };
      }
      if (args.includes('check-attr')) return { ok: true, exitCode: 0, stdout: '', stderr: '' };
      return { ok: false, exitCode: 128, stdout: '', stderr: 'status failed' };
    };
    expect(readPlanSource(repo, ['docs/ROADMAP.md'], statusFailRunner, {})).toEqual({
      head: null,
      planFiles: 'unknown',
    });

    // end-to-end plan still exits 0 with fallback
    const fake = createFakeGitHub();
    const res = runCli(['plan', repo], { env: {}, ghRunner: fake.ghRunner, gitRunner: statusFailRunner });
    expect(res.exitCode, res.stderr).toBe(0);
    expect(res.stdout).toContain('SOURCE: none plan_files=unknown\n');
  });

  test('T4: SOURCE returns unknown before status when a plan input has a filter', () => {
    const env = makeIsolatedGitEnv();
    const repo = makeRepo({ name: 't4-filtered-source', backend: 'mirror', realGit: true, env });
    runGit(repo, ['add', 'docs/ROADMAP.md'], env);
    runGit(repo, ['commit', '-m', 'add roadmap'], env);
    writeFileSync(join(repo, '.gitattributes'), 'docs/ROADMAP.md filter=unspecified\n');
    const runner: GitRunner = (args, cwd, gitEnv, input) => {
      expect(args).not.toContain('status');
      if (args.includes('check-attr')) {
        expect(args).toContain('core.fsmonitor=false');
        expect(args).toContain('--no-optional-locks');
      }
      return defaultGitRunner(args, cwd, gitEnv, input);
    };
    expect(readPlanSource(repo, ['docs/ROADMAP.md'], runner, env))
      .toEqual({ head: null, planFiles: 'unknown' });
  });

  test('T4: SOURCE checks literal input names and the file a tracked link reads', () => {
    const env = makeIsolatedGitEnv();
    const repo = makeRepo({ name: 't4-literal-source', backend: 'mirror', realGit: true, env });
    mkdirSync(join(repo, '..settings'));
    writeFileSync(join(repo, '..settings/map[1].json'), '{}\n');
    writeFileSync(join(repo, '..settings/map1.json'), '{}\n');
    writeFileSync(join(repo, 'docs/backend.md'), 'backend\n');
    symlinkSync('docs/backend.md', join(repo, 'backend-link.md'));
    runGit(repo, ['--literal-pathspecs', 'add', '--', '..settings', 'docs/backend.md', 'backend-link.md'], env);
    runGit(repo, ['commit', '-m', 'add inputs'], env);
    const source = () => readPlanSource(repo, ['..settings/map[1].json', 'backend-link.md'], defaultGitRunner, env);
    writeFileSync(join(repo, '..settings/map1.json'), '{"unrelated":true}\n');
    expect(source().planFiles).toBe('clean');
    writeFileSync(join(repo, '..settings/map[1].json'), '{"changed":true}\n');
    expect(source().planFiles).toBe('dirty');
    runGit(repo, ['--literal-pathspecs', 'restore', '--', '..settings/map[1].json'], env);
    writeFileSync(join(repo, 'docs/backend.md'), 'edited backend\n');
    expect(source().planFiles).toBe('dirty');

    symlinkSync('backend-link.md', join(repo, 'indirect-link.md'));
    expect(readPlanSource(repo, ['indirect-link.md'], defaultGitRunner, env))
      .toEqual({ head: null, planFiles: 'unknown' });

    const nested = join(repo, 'nested');
    mkdirSync(nested);
    runGit(nested, ['init'], env);
    writeFileSync(join(nested, 'map.json'), '{}\n');
    expect(readPlanSource(repo, ['nested/map.json'], defaultGitRunner, env))
      .toEqual({ head: null, planFiles: 'unknown' });
  });

  test('T4: computePlanPacing unit tests and end-to-end 0, 450, 451, adopts-only plans', () => {
    expect(MAX_CREATES_PER_DOCUMENT).toBe(5);
    expect(MIN_DOCUMENT_SPACING_SECONDS).toBe(1);
    expect(MAX_ALIASES_PER_MINUTE).toBe(60);
    expect(MAX_ALIASES_PER_HOUR).toBe(450);
    expect(MAX_MUTATIONS_PER_DOCUMENT).toBe(20);

    expect(computePlanPacing([])).toEqual({ mutations: 0, minDocuments: 0, minSeconds: 0, runs: 0 });
    expect(
      computePlanPacing([{ id: 'adopt:wi-a1b2c3=#101', kind: 'adopt', workItemId: 'wi-a1b2c3', issueNumber: 101 }]),
    ).toEqual({ mutations: 0, minDocuments: 0, minSeconds: 0, runs: 1 });

    const makeFutureBullets = (count: number) => {
      const lines = ['# Future', '', '## Future', ''];
      for (let i = 1; i <= count; i++) {
        const hex = i.toString(16).padStart(6, '0');
        lines.push(`- **Future item ${i}** — **ID:** wi-${hex} — body`);
      }
      return `${lines.join('\n')}\n`;
    };

    const assertHashExcludesUnbound = (diff: PlanDiff) => {
      const { planId, discovery, source, pacing, ...approved } = diff;
      expect(planId).toBe(createHash('sha256').update(canonicalJson(approved)).digest('hex'));
    };

    // 1. Zero operations
    const fakeZero = createFakeGitHub();
    fakeZero.createIssue({
      number: 101,
      title: 'Track 1A: Core work',
      body: '<!-- roadmap-gh:id=wi-a1b2c3 -->',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 1,
    });
    const repoZero = makeRepo({
      name: 't4-pacing-zero',
      backend: 'mirror',
      map: {
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        items: { 'wi-a1b2c3': { issueNumber: 101, kind: 'track' } },
      },
    });
    const zeroText = runCli(['plan', repoZero], { env: {}, ghRunner: fakeZero.ghRunner, gitRunner: fakeZero.gitRunner });
    expect(zeroText.exitCode, zeroText.stderr).toBe(0);
    expect(zeroText.stdout).toContain('PACING: mutations=0 min_documents=0 min_seconds=0 runs=0\n');
    const zeroDiff = JSON.parse(
      runCli(['plan', '--json', repoZero], { env: {}, ghRunner: fakeZero.ghRunner, gitRunner: fakeZero.gitRunner }).stdout,
    ) as PlanDiff;
    expect(zeroDiff.pacing).toEqual({ mutations: 0, minDocuments: 0, minSeconds: 0, runs: 0 });
    assertHashExcludesUnbound(zeroDiff);

    // 2. Adopts only
    const fakeAdopt = createFakeGitHub();
    fakeAdopt.createIssue({
      number: 101,
      title: 'Track 1A: Core work',
      body: '<!-- roadmap-gh:id=wi-a1b2c3 -->',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 1,
    });
    const repoAdopt = makeRepo({
      name: 't4-pacing-adopt',
      backend: 'mirror',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const adoptText = runCli(['plan', repoAdopt], { env: {}, ghRunner: fakeAdopt.ghRunner, gitRunner: fakeAdopt.gitRunner });
    expect(adoptText.exitCode, adoptText.stderr).toBe(0);
    expect(adoptText.stdout).toContain('PACING: mutations=0 min_documents=0 min_seconds=0 runs=1\n');
    const adoptDiff = JSON.parse(
      runCli(['plan', '--json', repoAdopt], { env: {}, ghRunner: fakeAdopt.ghRunner, gitRunner: fakeAdopt.gitRunner }).stdout,
    ) as PlanDiff;
    expect(adoptDiff.pacing).toEqual({ mutations: 0, minDocuments: 0, minSeconds: 0, runs: 1 });
    assertHashExcludesUnbound(adoptDiff);

    // 3. 450 Future creates
    const fake450 = createFakeGitHub();
    const repo450 = makeRepo({
      name: 't4-pacing-450',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Current Plan\n',
      future: makeFutureBullets(450),
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const text450 = runCli(['plan', repo450], { env: {}, ghRunner: fake450.ghRunner, gitRunner: fake450.gitRunner });
    expect(text450.exitCode, text450.stderr).toBe(0);
    expect(text450.stdout).toContain('PACING: mutations=450 min_documents=90 min_seconds=420 runs=1\n');
    const diff450 = JSON.parse(
      runCli(['plan', '--json', repo450], { env: {}, ghRunner: fake450.ghRunner, gitRunner: fake450.gitRunner }).stdout,
    ) as PlanDiff;
    expect(diff450.pacing).toEqual({ mutations: 450, minDocuments: 90, minSeconds: 420, runs: 1 });
    assertHashExcludesUnbound(diff450);

    // 4. 451 Future creates
    const fake451 = createFakeGitHub();
    const repo451 = makeRepo({
      name: 't4-pacing-451',
      backend: 'mirror',
      roadmap: '# Roadmap\n\n## Current Plan\n',
      future: makeFutureBullets(451),
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const text451 = runCli(['plan', repo451], { env: {}, ghRunner: fake451.ghRunner, gitRunner: fake451.gitRunner });
    expect(text451.exitCode, text451.stderr).toBe(0);
    expect(text451.stdout).toContain('PACING: mutations=451 min_documents=91 min_seconds=3600 runs=2\n');
    const diff451 = JSON.parse(
      runCli(['plan', '--json', repo451], { env: {}, ghRunner: fake451.ghRunner, gitRunner: fake451.gitRunner }).stdout,
    ) as PlanDiff;
    expect(diff451.pacing).toEqual({ mutations: 451, minDocuments: 91, minSeconds: 3600, runs: 2 });
    assertHashExcludesUnbound(diff451);
  });

  test('T4: files-mode plan prints none of VISIBILITY/SOURCE/PACING and has no source or pacing JSON keys', () => {
    const fake = createFakeGitHub();
    const repo = makeRepo({
      name: 't4-files-no-lines',
      backend: 'files',
      map: { schema: ID_MAP_SCHEMA, repo: 'example-org/example-repo', projectNumber: 1, items: {} },
    });
    const textRes = runCli(['plan', repo], { env: {}, ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(textRes.exitCode, textRes.stderr).toBe(0);
    expect(textRes.stdout).not.toContain('VISIBILITY:');
    expect(textRes.stdout).not.toContain('SOURCE:');
    expect(textRes.stdout).not.toContain('PACING:');

    const jsonRes = runCli(['plan', '--json', repo], { env: {}, ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
    expect(jsonRes.exitCode, jsonRes.stderr).toBe(0);
    const diff = JSON.parse(jsonRes.stdout) as Record<string, unknown>;
    expect('source' in diff).toBe(false);
    expect('pacing' in diff).toBe(false);
  });
});

describe('Track 118A-1e: map writer, trust pinning and lock path', () => {
  test('serializeIdMap produces exact canonical bytes from shuffled, 4-space, no-trailing-newline input', () => {
    const handWritten = [
      '{',
      '    "items": {',
      '        "wi-b2c3d4": {',
      '            "kind": "future",',
      '            "projectItemId": "PVTI_2",',
      '            "issueNodeId": "I_2",',
      '            "issueNumber": 20',
      '        },',
      '        "wi-a1b2c3": {',
      '            "issueNumber": 10,',
      '            "kind": "track"',
      '        }',
      '    },',
      '    "localOnly": ["wi-ffff", "wi-aaaa", "wi-ffff"],',
      '    "trustedLogins": ["Zed", "alice"],',
      '    "projectNumber": 7,',
      '    "repo": "acme/widget",',
      '    "schema": "roadmap-gh-map/v1"',
      '}',
    ].join('\n');

    const expected =
      '{\n' +
      '  "schema": "roadmap-gh-map/v1",\n' +
      '  "repo": "acme/widget",\n' +
      '  "projectNumber": 7,\n' +
      '  "trustedLogins": [\n' +
      '    "Zed",\n' +
      '    "alice"\n' +
      '  ],\n' +
      '  "localOnly": [\n' +
      '    "wi-aaaa",\n' +
      '    "wi-ffff"\n' +
      '  ],\n' +
      '  "items": {\n' +
      '    "wi-a1b2c3": {\n' +
      '      "issueNumber": 10,\n' +
      '      "kind": "track"\n' +
      '    },\n' +
      '    "wi-b2c3d4": {\n' +
      '      "issueNumber": 20,\n' +
      '      "issueNodeId": "I_2",\n' +
      '      "projectItemId": "PVTI_2",\n' +
      '      "kind": "future"\n' +
      '    }\n' +
      '  }\n' +
      '}\n';

    expect(serializeIdMap(JSON.parse(handWritten) as SyncIdMap)).toBe(expected);
  });

  test('two branches that adopt the same issues in different orders produce identical bytes', () => {
    const repoA = freshDir('1e-branch-a');
    const repoB = freshDir('1e-branch-b');
    mkdirSync(join(repoA, '.gstack'), { recursive: true });
    mkdirSync(join(repoB, '.gstack'), { recursive: true });

    // Differently formatted starting maps
    writeFileSync(
      join(repoA, '.gstack', 'roadmap-gh-map.json'),
      JSON.stringify({ schema: ID_MAP_SCHEMA, repo: 'acme/app', projectNumber: 3, trustedLogins: ['alice'], items: {} }, null, 4),
      'utf8',
    );
    writeFileSync(
      join(repoB, '.gstack', 'roadmap-gh-map.json'),
      '{"items":{},"trustedLogins":["alice"],"projectNumber":3,"repo":"acme/app","schema":"roadmap-gh-map/v1"}',
      'utf8',
    );

    const prepA = prepareIdMapWrite(repoA);
    const prepB = prepareIdMapWrite(repoB);
    expect(prepA.ok).toBe(true);
    expect(prepB.ok).toBe(true);
    if (!prepA.ok || !prepB.ok) throw new Error('prepare failed');

    const item1 = { issueNumber: 101, issueNodeId: 'I_101', projectItemId: 'PVTI_101', kind: 'track' as const };
    const item2 = { issueNumber: 102, issueNodeId: 'I_102', kind: 'future' as const };

    const wA1 = writeIdMap(prepA.session, { items: { 'wi-a1a1': item1 }, trustedLogins: ['alice'], repo: 'acme/app', projectNumber: 3 });
    expect(wA1.ok).toBe(true);
    if (!wA1.ok) throw new Error(wA1.detail);
    const wA2 = writeIdMap(wA1.session, { items: { 'wi-b2b2': item2 }, trustedLogins: ['alice'], repo: 'acme/app', projectNumber: 3 });
    expect(wA2.ok).toBe(true);
    if (!wA2.ok) throw new Error(wA2.detail);

    const wB1 = writeIdMap(prepB.session, { items: { 'wi-b2b2': item2 }, trustedLogins: ['alice'], repo: 'acme/app', projectNumber: 3 });
    expect(wB1.ok).toBe(true);
    if (!wB1.ok) throw new Error(wB1.detail);
    const wB2 = writeIdMap(wB1.session, { items: { 'wi-a1a1': item1 }, trustedLogins: ['alice'], repo: 'acme/app', projectNumber: 3 });
    expect(wB2.ok).toBe(true);
    if (!wB2.ok) throw new Error(wB2.detail);

    const bytesA = readFileSync(join(repoA, '.gstack', 'roadmap-gh-map.json'));
    const bytesB = readFileSync(join(repoB, '.gstack', 'roadmap-gh-map.json'));
    expect(bytesA.equals(bytesB)).toBe(true);
  });

  test('prepareIdMapWrite refuses unknown top-level and item keys with invalid_map and leaves bytes unchanged', () => {
    const repoTop = freshDir('1e-unk-top');
    mkdirSync(join(repoTop, '.gstack'), { recursive: true });
    const topPath = join(repoTop, '.gstack', 'roadmap-gh-map.json');
    const topRaw = JSON.stringify({ schema: ID_MAP_SCHEMA, extraTopField: true, items: {} }, null, 2);
    writeFileSync(topPath, topRaw, 'utf8');

    const resTop = prepareIdMapWrite(repoTop);
    expect(resTop.ok).toBe(false);
    if (!resTop.ok) {
      expect(resTop.code).toBe('invalid_map');
      expect(resTop.detail).toContain('extraTopField');
    }
    expect(readFileSync(topPath, 'utf8')).toBe(topRaw);

    const repoItem = freshDir('1e-unk-item');
    mkdirSync(join(repoItem, '.gstack'), { recursive: true });
    const itemPath = join(repoItem, '.gstack', 'roadmap-gh-map.json');
    const itemRaw = JSON.stringify({
      schema: ID_MAP_SCHEMA,
      items: { 'wi-1234': { issueNumber: 5, customNote: 'keep me' } },
    });
    writeFileSync(itemPath, itemRaw, 'utf8');

    const resItem = prepareIdMapWrite(repoItem);
    expect(resItem.ok).toBe(false);
    if (!resItem.ok) {
      expect(resItem.code).toBe('invalid_map');
      expect(resItem.detail).toContain('items["wi-1234"].customNote');
    }
    expect(readFileSync(itemPath, 'utf8')).toBe(itemRaw);
  });

  test('prepareIdMapWrite refuses symlinked .gstack (outside or inside repo) without creating files', () => {
    const outside = freshDir('1e-outside');
    const repoOut = freshDir('1e-sym-out');
    symlinkSync(outside, join(repoOut, '.gstack'));
    const resOut = prepareIdMapWrite(repoOut);
    expect(resOut.ok).toBe(false);
    if (!resOut.ok) expect(resOut.code).toBe('invalid_map');
    expect(readdirSync(outside)).toEqual([]);

    const repoIn = freshDir('1e-sym-in');
    const internalTarget = join(repoIn, 'real-gstack');
    mkdirSync(internalTarget, { recursive: true });
    symlinkSync(internalTarget, join(repoIn, '.gstack'));
    const resIn = prepareIdMapWrite(repoIn);
    expect(resIn.ok).toBe(false);
    if (!resIn.ok) expect(resIn.code).toBe('invalid_map');
    expect(readdirSync(internalTarget)).toEqual([]);

    const mapPath = join(internalTarget, 'roadmap-gh-map.json');
    const bytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: {} });
    writeFileSync(mapPath, bytes);
    expect(readIdMap(repoIn)).toMatchObject({ ok: true, exists: true });
    expect(prepareIdMapWrite(repoIn)).toMatchObject({ ok: false, code: 'invalid_map' });
    expect(readFileSync(mapPath, 'utf8')).toBe(bytes);
    expect(readdirSync(internalTarget)).toEqual(['roadmap-gh-map.json']);
  });

  test('prepareIdMapWrite refuses symlinked or missing explicit --map and prepares absent default without creating .gstack', () => {
    const repo = freshDir('1e-explicit');
    const targetFile = join(repo, 'real-map.json');
    writeFileSync(targetFile, JSON.stringify({ schema: ID_MAP_SCHEMA, items: {} }), 'utf8');
    const linkFile = join(repo, 'link-map.json');
    symlinkSync(targetFile, linkFile);
    expect(readIdMap(repo, linkFile)).toMatchObject({ ok: true, exists: true });

    const resLink = prepareIdMapWrite(repo, linkFile);
    expect(resLink.ok).toBe(false);
    if (!resLink.ok) expect(resLink.code).toBe('invalid_map');

    const resMissing = prepareIdMapWrite(repo, join(repo, 'does-not-exist.json'));
    expect(resMissing.ok).toBe(false);
    if (!resMissing.ok) expect(resMissing.code).toBe('invalid_map');

    const resAbsent = prepareIdMapWrite(repo);
    expect(resAbsent.ok).toBe(true);
    if (resAbsent.ok) {
      expect(resAbsent.session.exists).toBe(false);
      expect(resAbsent.session.bytes).toBeNull();
      expect(resAbsent.session.repoRoot).toBe(realpathSync(repo));
      expect(resAbsent.session.parentRealPath).toBe(join(realpathSync(repo), '.gstack'));
    }
    expect(existsSync(join(repo, '.gstack'))).toBe(false);
  });

  test('explicit map preparation rejects a directory as a non-regular file', () => {
    const repo = freshDir('1e-explicit-directory');
    const directoryPath = join(repo, 'map-directory');
    mkdirSync(directoryPath);
    const prepared = prepareIdMapWrite(repo, directoryPath);
    expect(prepared.ok).toBe(false);
    if (prepared.ok) throw new Error('Expected the map directory to be refused');
    expect(prepared.code).toBe('invalid_map');
    expect(prepared.detail).toContain('non-regular explicit ID map');
    expect(readdirSync(directoryPath)).toEqual([]);
  });

  test('map preparation refuses ambiguous roots and accepts the canonical repository path', () => {
    const repo = freshDir('1e-physical-repo');
    const nested = join(repo, 'nested');
    mkdirSync(nested);
    const alias = join(freshDir('1e-physical-repo-parent'), 'alias');
    symlinkSync(nested, alias);
    const mapDir = join(repo, '.gstack');
    mkdirSync(mapDir);
    const mapPath = join(mapDir, 'roadmap-gh-map.json');
    const bytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: { 'wi-1111': { issueNumber: 1 } } });
    writeFileSync(mapPath, bytes);

    expect(prepareIdMapWrite(`${alias}/..`)).toMatchObject({ ok: false, code: 'invalid_map' });
    expect(prepareIdMapWrite(`${repo}/missing/..`)).toMatchObject({ ok: false, code: 'invalid_map' });
    const prepared = prepareIdMapWrite(repo);
    if (!prepared.ok) throw new Error(prepared.detail);
    expect(prepared.session.repoRoot).toBe(realpathSync(repo));
    expect(prepared.session.path).toBe(realpathSync(mapPath));
    expect(prepared.session.bytes?.toString()).toBe(bytes);
  });

  test('relative explicit map preparation keeps the reader path through a repository alias', () => {
    const physicalParent = freshDir('1e-explicit-physical');
    const repo = join(physicalParent, 'repo');
    mkdirSync(repo);
    const aliasParent = freshDir('1e-explicit-logical');
    const alias = join(aliasParent, 'repo');
    symlinkSync(repo, alias);
    const expectedPath = join(aliasParent, 'map.json');
    const expectedBytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: {} });
    const otherBytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: { 'wi-1111': { issueNumber: 1 } } });
    writeFileSync(expectedPath, expectedBytes);
    writeFileSync(join(physicalParent, 'map.json'), otherBytes);

    const read = readIdMap(alias, '../map.json');
    const prepared = prepareIdMapWrite(alias, '../map.json');
    if (!read.ok) throw new Error(read.detail);
    if (!prepared.ok) throw new Error(prepared.detail);
    expect(read.path).toBe(expectedPath);
    expect(prepared.session.path).toBe(read.path);
    expect(prepared.session.bytes).toEqual(read.bytes);
  });

  test('missing map is created by exclusive create, round-trips through readIdMap, and leaves no tmp files', () => {
    const repo = freshDir('1e-create');
    const prep = prepareIdMapWrite(repo);
    expect(prep.ok).toBe(true);
    if (!prep.ok) throw new Error(prep.detail);

    const res = writeIdMap(prep.session, {
      items: { 'wi-a1b2': { issueNumber: 42, issueNodeId: 'I_42', kind: 'track' } },
      trustedLogins: ['Alice'],
      repo: 'acme/repo',
      projectNumber: 9,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.detail);
    expect(res.created).toBe(true);
    expect(res.changed).toBe(true);
    expect(res.pinnedTrustedLogins).toEqual(['alice']);
    expect(existsSync(join(repo, '.gstack'))).toBe(true);

    const gstackEntries = readdirSync(join(repo, '.gstack'));
    expect(gstackEntries.some((name) => name.endsWith('.tmp'))).toBe(false);
    expect(gstackEntries).toContain('roadmap-gh-map.json');

    const roundTrip = readIdMap(repo);
    expect(roundTrip.ok).toBe(true);
    if (!roundTrip.ok) throw new Error(roundTrip.detail);
    expect(roundTrip.exists).toBe(true);
    expect(roundTrip.map).toEqual({
      schema: ID_MAP_SCHEMA,
      repo: 'acme/repo',
      projectNumber: 9,
      trustedLogins: ['alice'],
      items: { 'wi-a1b2': { issueNumber: 42, issueNodeId: 'I_42', kind: 'track' } },
    });
  });

  test('map appearing between read and create is reported as map_changed without overwriting (post-prepare and beforeCommit)', () => {
    // Case 1: file appears after prepareIdMapWrite
    const repo1 = freshDir('1e-appear-1');
    const prep1 = prepareIdMapWrite(repo1);
    expect(prep1.ok).toBe(true);
    if (!prep1.ok) throw new Error(prep1.detail);

    mkdirSync(join(repo1, '.gstack'), { recursive: true });
    const appearedBytes1 = '{"schema":"roadmap-gh-map/v1","items":{"wi-9999":{"issueNumber":99}}}\n';
    const mapPath1 = join(repo1, '.gstack', 'roadmap-gh-map.json');
    writeFileSync(mapPath1, appearedBytes1, 'utf8');

    const res1 = writeIdMap(prep1.session, {
      items: { 'wi-1111': { issueNumber: 11 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(res1.ok).toBe(false);
    if (!res1.ok) expect(res1.code).toBe('map_changed');
    expect(readFileSync(mapPath1, 'utf8')).toBe(appearedBytes1);
    expect(readdirSync(join(repo1, '.gstack')).some((f) => f.endsWith('.tmp'))).toBe(false);

    // Case 2: file appears inside beforeCommit (exercises linkSync EEXIST)
    const repo2 = freshDir('1e-appear-2');
    const prep2 = prepareIdMapWrite(repo2);
    expect(prep2.ok).toBe(true);
    if (!prep2.ok) throw new Error(prep2.detail);

    const appearedBytes2 = '{"schema":"roadmap-gh-map/v1","items":{"wi-8888":{"issueNumber":88}}}\n';
    const mapPath2 = join(repo2, '.gstack', 'roadmap-gh-map.json');

    const res2 = writeIdMap(
      prep2.session,
      {
        items: { 'wi-2222': { issueNumber: 22 } },
        trustedLogins: ['alice'],
        repo: 'acme/repo',
        projectNumber: 1,
      },
      {
        beforeCommit: () => {
          writeFileSync(mapPath2, appearedBytes2, 'utf8');
        },
      },
    );
    expect(res2.ok).toBe(false);
    if (!res2.ok) expect(res2.code).toBe('map_changed');
    expect(readFileSync(mapPath2, 'utf8')).toBe(appearedBytes2);
    expect(readdirSync(join(repo2, '.gstack')).some((f) => f.endsWith('.tmp'))).toBe(false);
  });

  test('existing map edited after prepare or between chained writes returns map_changed and preserves edits; chained write succeeds otherwise', () => {
    const repo = freshDir('1e-chain');
    const prep = prepareIdMapWrite(repo);
    expect(prep.ok).toBe(true);
    if (!prep.ok) throw new Error(prep.detail);

    const w1 = writeIdMap(prep.session, {
      items: { 'wi-1111': { issueNumber: 1 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 2,
    });
    expect(w1.ok).toBe(true);
    if (!w1.ok) throw new Error(w1.detail);

    // Chained second write succeeds against w1's bytes
    const w2 = writeIdMap(w1.session, {
      items: { 'wi-2222': { issueNumber: 2 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 2,
    });
    expect(w2.ok).toBe(true);
    if (!w2.ok) throw new Error(w2.detail);
    expect(w2.created).toBe(false);
    expect(w2.changed).toBe(true);

    // Edit between chained writes -> map_changed and edited bytes survive
    const mapPath = join(repo, '.gstack', 'roadmap-gh-map.json');
    const concurrentEdit = `${readFileSync(mapPath, 'utf8')}\n`;
    writeFileSync(mapPath, concurrentEdit, 'utf8');

    const w3 = writeIdMap(w2.session, {
      items: { 'wi-3333': { issueNumber: 3 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 2,
    });
    expect(w3.ok).toBe(false);
    if (!w3.ok) expect(w3.code).toBe('map_changed');
    expect(readFileSync(mapPath, 'utf8')).toBe(concurrentEdit);

    // Existing map edited right after prepare
    const prep2 = prepareIdMapWrite(repo);
    expect(prep2.ok).toBe(true);
    if (!prep2.ok) throw new Error(prep2.detail);
    const editAfterPrep = `${concurrentEdit}\n`;
    writeFileSync(mapPath, editAfterPrep, 'utf8');

    const w4 = writeIdMap(prep2.session, {
      items: { 'wi-4444': { issueNumber: 4 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 2,
    });
    expect(w4.ok).toBe(false);
    if (!w4.ok) expect(w4.code).toBe('map_changed');
    expect(readFileSync(mapPath, 'utf8')).toBe(editAfterPrep);
  });

  test('replacing .gstack with a symlink after prepare returns map_changed and writes nothing at either location', () => {
    const repo = freshDir('1e-swap-parent');
    const gstackDir = join(repo, '.gstack');
    mkdirSync(gstackDir, { recursive: true });
    const initial = serializeIdMap({ schema: ID_MAP_SCHEMA, trustedLogins: ['alice'], items: {} });
    writeFileSync(join(gstackDir, 'roadmap-gh-map.json'), initial, 'utf8');

    const prep = prepareIdMapWrite(repo);
    expect(prep.ok).toBe(true);
    if (!prep.ok) throw new Error(prep.detail);

    const movedDir = join(repo, 'moved-gstack');
    renameSync(gstackDir, movedDir);
    symlinkSync(movedDir, gstackDir);

    const res = writeIdMap(prep.session, {
      items: { 'wi-1234': { issueNumber: 12 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('map_changed');
    expect(readFileSync(join(movedDir, 'roadmap-gh-map.json'), 'utf8')).toBe(initial);
    expect(readdirSync(movedDir)).toEqual(['roadmap-gh-map.json']);
  });

  test('a prepared default map reports map_changed if the repository was moved before first write', () => {
    const repo = freshDir('1e-moved-repo');
    const prepared = prepareIdMapWrite(repo);
    if (!prepared.ok) throw new Error(prepared.detail);
    const moved = join(freshDir('1e-moved-repo-parent'), 'moved');
    renameSync(repo, moved);

    const result = writeIdMap(prepared.session, {
      items: { 'wi-1111': { issueNumber: 1 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('map_changed');
    expect(readdirSync(moved)).toEqual([]);
    expect(existsSync(repo)).toBe(false);
  });

  test('replace preserves a private explicit map and pins trust for an existing map without the field', () => {
    const repo = freshDir('1e-explicit-private');
    const mapPath = join(repo, 'map.json');
    writeFileSync(mapPath, serializeIdMap({ schema: ID_MAP_SCHEMA, items: {} }));
    chmodSync(mapPath, 0o400);
    const originalMode = statSync(mapPath).mode & 0o777;
    const prepared = prepareIdMapWrite(repo, mapPath);
    if (!prepared.ok) throw new Error(prepared.detail);

    const result = writeIdMap(prepared.session, {
      items: { 'wi-1111': { issueNumber: 1 } },
      trustedLogins: ['Bob', ' alice ', 'bob'],
      repo: 'acme/repo',
      projectNumber: 1,
    });

    if (!result.ok) throw new Error(result.detail);
    expect(result.changed).toBe(true);
    expect(result.created).toBe(false);
    expect(result.pinnedTrustedLogins).toEqual(['alice', 'bob']);
    const reread = readIdMap(repo, mapPath);
    if (!reread.ok) throw new Error(reread.detail);
    expect(reread.map.trustedLogins).toEqual(['alice', 'bob']);
    expect(reread.map.repo).toBeUndefined();
    expect(reread.map.projectNumber).toBeUndefined();
    expect(statSync(mapPath).mode & 0o777).toBe(originalMode);
    expect(readdirSync(repo)).toEqual(['map.json']);
  });

  test('explicit map replacement also respects a restrictive umask', () => {
    const repo = freshDir('1e-map-umask');
    const mapPath = join(repo, 'map.json');
    writeFileSync(mapPath, serializeIdMap({ schema: ID_MAP_SCHEMA, items: {} }));
    chmodSync(mapPath, 0o644);
    const prepared = prepareIdMapWrite(repo, mapPath);
    if (!prepared.ok) throw new Error(prepared.detail);

    const previousUmask = process.umask(0o077);
    try {
      const result = writeIdMap(prepared.session, {
        items: { 'wi-1111': { issueNumber: 1 } },
        trustedLogins: ['alice'],
        repo: 'acme/repo',
        projectNumber: 1,
      });
      expect(result).toMatchObject({ ok: true, changed: true });
    } finally {
      process.umask(previousUmask);
    }
    expect(statSync(mapPath).mode & 0o777).toBe(0o600);
  });

  test('an unchanged map succeeds without creating a temporary file', () => {
    const repo = freshDir('1e-noop-umask');
    const mapPath = join(repo, 'map.json');
    const bytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: {}, trustedLogins: ['alice'] });
    writeFileSync(mapPath, bytes);
    chmodSync(mapPath, 0o600);
    const prepared = prepareIdMapWrite(repo, mapPath);
    if (!prepared.ok) throw new Error(prepared.detail);
    const originalMtime = statSync(mapPath).mtimeMs;

    const update = { items: {}, trustedLogins: ['alice'], repo: 'acme/repo', projectNumber: 1 };
    const previousUmask = process.umask(0o400);
    try {
      chmodSync(repo, 0o500);
      const result = writeIdMap(prepared.session, update);
      expect(result).toMatchObject({ ok: true, changed: false, created: false });
    } finally {
      chmodSync(repo, 0o700);
      process.umask(previousUmask);
    }
    expect(readFileSync(mapPath, 'utf8')).toBe(bytes);
    expect(statSync(mapPath).mtimeMs).toBe(originalMtime);
    expect(readdirSync(repo)).toEqual(['map.json']);
  });

  test('the writer preserves an existing map if the umask would make its replacement unreadable', () => {
    const repo = freshDir('1e-unreadable-replacement');
    const mapPath = join(repo, 'map.json');
    const bytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: {} });
    writeFileSync(mapPath, bytes);
    chmodSync(mapPath, 0o600);
    const prepared = prepareIdMapWrite(repo, mapPath);
    if (!prepared.ok) throw new Error(prepared.detail);

    const previousUmask = process.umask(0o400);
    try {
      expect(() => writeIdMap(prepared.session, {
        items: { 'wi-1111': { issueNumber: 1 } },
        trustedLogins: ['alice'],
        repo: 'acme/repo',
        projectNumber: 1,
      })).toThrow('lacks owner read permission');
    } finally {
      process.umask(previousUmask);
      // Restore readability for the comparison even on a failing-before run.
      chmodSync(mapPath, 0o600);
    }
    expect(readFileSync(mapPath, 'utf8')).toBe(bytes);
    expect(readdirSync(repo)).toEqual(['map.json']);
  });

  test('the original explicit map directory is cleaned if its alias changes during the write', () => {
    const repo = freshDir('1e-retarget-repo');
    const originalDir = freshDir('1e-retarget-original');
    const newDir = freshDir('1e-retarget-new');
    const alias = join(repo, 'map-dir');
    symlinkSync(originalDir, alias);
    const bytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: {} });
    const physicalMap = join(originalDir, 'map.json');
    writeFileSync(physicalMap, bytes);
    const prepared = prepareIdMapWrite(repo, join(alias, 'map.json'));
    if (!prepared.ok) throw new Error(prepared.detail);

    const result = writeIdMap(prepared.session, {
      items: { 'wi-1111': { issueNumber: 1 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    }, {
      beforeCommit: () => {
        rmSync(alias);
        symlinkSync(newDir, alias);
      },
    });
    expect(result).toMatchObject({ ok: false, code: 'map_changed' });
    expect(readFileSync(physicalMap, 'utf8')).toBe(bytes);
    expect(readdirSync(originalDir)).toEqual(['map.json']);
    expect(readdirSync(newDir)).toEqual([]);
  });

  test('a failed commit callback leaves the existing map bytes and removes the temp file', () => {
    const repo = freshDir('1e-callback-error');
    const mapPath = join(repo, 'map.json');
    const bytes = serializeIdMap({ schema: ID_MAP_SCHEMA, items: {} });
    writeFileSync(mapPath, bytes);
    const prepared = prepareIdMapWrite(repo, mapPath);
    if (!prepared.ok) throw new Error(prepared.detail);

    expect(() => writeIdMap(prepared.session, {
      items: { 'wi-1111': { issueNumber: 1 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    }, {
      beforeCommit: () => { throw new Error('commit callback failed'); },
    })).toThrow('commit callback failed');
    expect(readFileSync(mapPath, 'utf8')).toBe(bytes);
    expect(readdirSync(repo)).toEqual(['map.json']);
  });

  test('trust pinning normalizes multiple logins, keeps existing lists untouched, and refuses empty list', () => {
    // Pins ['Bob', 'alice', 'bob'] -> ['alice', 'bob']
    const repo1 = freshDir('1e-pin-1');
    const prep1 = prepareIdMapWrite(repo1);
    expect(prep1.ok).toBe(true);
    if (!prep1.ok) throw new Error(prep1.detail);

    const w1 = writeIdMap(prep1.session, {
      items: { 'wi-1111': { issueNumber: 1 } },
      trustedLogins: ['Bob', 'alice', 'bob'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(w1.ok).toBe(true);
    if (!w1.ok) throw new Error(w1.detail);
    expect(w1.pinnedTrustedLogins).toEqual(['alice', 'bob']);
    expect(w1.session.map.trustedLogins).toEqual(['alice', 'bob']);

    // Existing list ['Zed', 'alice'] stays untouched and pinnedTrustedLogins is null
    const repo2 = freshDir('1e-pin-2');
    mkdirSync(join(repo2, '.gstack'), { recursive: true });
    writeFileSync(
      join(repo2, '.gstack', 'roadmap-gh-map.json'),
      serializeIdMap({ schema: ID_MAP_SCHEMA, trustedLogins: ['Zed', 'alice'], items: {} }),
      'utf8',
    );
    const prep2 = prepareIdMapWrite(repo2);
    expect(prep2.ok).toBe(true);
    if (!prep2.ok) throw new Error(prep2.detail);

    const w2 = writeIdMap(prep2.session, {
      items: { 'wi-2222': { issueNumber: 2 } },
      trustedLogins: ['bob'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(w2.ok).toBe(true);
    if (!w2.ok) throw new Error(w2.detail);
    expect(w2.pinnedTrustedLogins).toBeNull();
    expect(w2.session.map.trustedLogins).toEqual(['Zed', 'alice']);

    // Empty normalized list returns invalid_update and writes nothing
    const repo3 = freshDir('1e-pin-empty');
    const prep3 = prepareIdMapWrite(repo3);
    expect(prep3.ok).toBe(true);
    if (!prep3.ok) throw new Error(prep3.detail);

    const w3 = writeIdMap(prep3.session, {
      items: { 'wi-3333': { issueNumber: 3 } },
      trustedLogins: ['  ', ''],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(w3.ok).toBe(false);
    if (!w3.ok) expect(w3.code).toBe('invalid_update');
    expect(existsSync(join(repo3, '.gstack'))).toBe(false);
  });

  test('invalid_update rejects duplicate issueNumber and invalid work-item ID without changing file', () => {
    const repo = freshDir('1e-invalid-upd');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    const mapPath = join(repo, '.gstack', 'roadmap-gh-map.json');
    const initial = serializeIdMap({
      schema: ID_MAP_SCHEMA,
      trustedLogins: ['alice'],
      items: { 'wi-1111': { issueNumber: 77 } },
    });
    writeFileSync(mapPath, initial, 'utf8');

    const prep = prepareIdMapWrite(repo);
    expect(prep.ok).toBe(true);
    if (!prep.ok) throw new Error(prep.detail);

    const dupRes = writeIdMap(prep.session, {
      items: { 'wi-2222': { issueNumber: 77 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) expect(dupRes.code).toBe('invalid_update');
    expect(readFileSync(mapPath, 'utf8')).toBe(initial);

    const badIdRes = writeIdMap(prep.session, {
      items: { 'not-a-wi': { issueNumber: 78 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(badIdRes.ok).toBe(false);
    if (!badIdRes.ok) expect(badIdRes.code).toBe('invalid_update');
    expect(readFileSync(mapPath, 'utf8')).toBe(initial);
  });

  test('no-op canonical write returns changed: false and leaves bytes and mtime unchanged; hand-written map reformats and collapses duplicate localOnly', () => {
    const repo = freshDir('1e-noop-reformat');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    const mapPath = join(repo, '.gstack', 'roadmap-gh-map.json');
    const handWritten = '{"items":{"wi-1111":{"issueNumber":5}},"localOnly":["wi-bbbb","wi-aaaa","wi-bbbb"],"trustedLogins":["alice"],"schema":"roadmap-gh-map/v1"}';
    writeFileSync(mapPath, handWritten, 'utf8');

    const prep1 = prepareIdMapWrite(repo);
    expect(prep1.ok).toBe(true);
    if (!prep1.ok) throw new Error(prep1.detail);

    const w1 = writeIdMap(prep1.session, {
      items: {},
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(w1.ok).toBe(true);
    if (!w1.ok) throw new Error(w1.detail);
    expect(w1.changed).toBe(true);
    const formatted = readFileSync(mapPath, 'utf8');
    expect(formatted).toBe(serializeIdMap({
      schema: ID_MAP_SCHEMA,
      trustedLogins: ['alice'],
      localOnly: ['wi-aaaa', 'wi-bbbb'],
      items: { 'wi-1111': { issueNumber: 5 } },
    }));

    const mtimeBefore = statSync(mapPath).mtimeMs;
    const w2 = writeIdMap(w1.session, {
      items: { 'wi-1111': { issueNumber: 5 } },
      trustedLogins: ['alice'],
      repo: 'acme/repo',
      projectNumber: 1,
    });
    expect(w2.ok).toBe(true);
    if (!w2.ok) throw new Error(w2.detail);
    expect(w2.changed).toBe(false);
    expect(w2.created).toBe(false);
    expect(readFileSync(mapPath, 'utf8')).toBe(formatted);
    expect(statSync(mapPath).mtimeMs).toBe(mtimeBefore);
  });

  test('resolveApplyStateRoot enforces precedence and skips relative values', () => {
    const gstackHome = freshDir('1e-gstack-home');
    const stateRoot = freshDir('1e-state-root');
    const fakeHome = freshDir('1e-fake-home');

    // Relative GSTACK_STATE_ROOT with absolute GSTACK_HOME uses GSTACK_HOME
    const relState = resolveApplyStateRoot({
      GSTACK_STATE_ROOT: 'relative/state',
      GSTACK_HOME: gstackHome,
      HOME: fakeHome,
    });
    expect(relState).toEqual({
      ok: true,
      root: gstackHome,
      source: 'GSTACK_HOME',
      skippedRelative: ['GSTACK_STATE_ROOT'],
    });

    // Absolute GSTACK_STATE_ROOT wins
    const absState = resolveApplyStateRoot({
      GSTACK_STATE_ROOT: `  ${stateRoot}  `,
      GSTACK_HOME: gstackHome,
      HOME: fakeHome,
    });
    expect(absState).toEqual({
      ok: true,
      root: stateRoot,
      source: 'GSTACK_STATE_ROOT',
      skippedRelative: [],
    });

    // Empty or whitespace values fall through to HOME -> $HOME/.gstack
    const fallthrough = resolveApplyStateRoot({
      GSTACK_STATE_ROOT: '   ',
      GSTACK_HOME: '',
      HOME: fakeHome,
    });
    expect(fallthrough).toEqual({
      ok: true,
      root: join(fakeHome, '.gstack'),
      source: 'HOME',
      skippedRelative: [],
    });

    const relativeOverrides = resolveApplyStateRoot({ GSTACK_HOME: 'relative/home', HOME: ` ${fakeHome}` });
    expect(relativeOverrides.skippedRelative).toEqual(['GSTACK_HOME', 'HOME']);
  });

  test('applyLockKey hashes node ID deterministically and throws TypeError on empty input', () => {
    const id1 = 'R_kgDOExample1';
    const id2 = 'R_kgDOExample2';
    const expected1 = createHash('sha256').update(id1, 'utf8').digest('hex');
    const key1 = applyLockKey(id1);
    const key2 = applyLockKey(id2);

    expect(key1).toBe(expected1);
    expect(key1).toMatch(/^[0-9a-f]{64}$/);
    expect(applyLockKey(id1)).toBe(key1);
    expect(key2).not.toBe(key1);

    expect(() => applyLockKey('')).toThrow(TypeError);
    expect(() => applyLockKey('   ')).toThrow(TypeError);
  });

  test('resolveApplyLockPaths returns canonical paths without creating them and refuses work-tree lock paths', () => {
    const repo = freshDir('1e-lock-repo');
    mkdirSync(join(repo, '.git'), { recursive: true });
    const subDir = join(repo, 'packages', 'sub');
    mkdirSync(subDir, { recursive: true });
    const externalState = freshDir('1e-lock-ext');
    const nodeId = 'R_kgDOLockTest';

    // Valid external state root: returns canonical paths and creates nothing
    const okRes = resolveApplyLockPaths(repo, nodeId, { env: { GSTACK_STATE_ROOT: externalState } });
    expect(okRes.ok).toBe(true);
    if (!okRes.ok) throw new Error(okRes.detail);
    const expectedDir = join(realpathSync(externalState), 'roadmap-gh', 'locks');
    expect(okRes.dir).toBe(expectedDir);
    expect(okRes.lock).toBe(join(expectedDir, `${okRes.key}.lock`));
    expect(okRes.pacing).toBe(join(expectedDir, `${okRes.key}.pacing.jsonl`));
    expect(okRes.creates).toBe(join(expectedDir, `${okRes.key}.creates.jsonl`));
    expect(existsSync(join(externalState, 'roadmap-gh'))).toBe(false);

    // 1. GSTACK_STATE_ROOT inside .git repo
    const insideState = join(repo, 'state-inside');
    const r1 = resolveApplyLockPaths(repo, nodeId, { env: { GSTACK_STATE_ROOT: insideState } });
    expect(r1.ok).toBe(false);
    if (!r1.ok) {
      expect(r1.code).toBe('invalid_lock_path');
      expect(r1.source).toBe('GSTACK_STATE_ROOT');
    }
    expect(existsSync(insideState)).toBe(false);

    // 2. Subdirectory repoRoot with state root elsewhere in the same worktree
    const elsewhereInWorktree = join(repo, 'other-dir');
    const r2 = resolveApplyLockPaths(subDir, nodeId, { env: { GSTACK_STATE_ROOT: elsewhereInWorktree } });
    expect(r2.ok).toBe(false);
    if (!r2.ok) {
      expect(r2.code).toBe('invalid_lock_path');
      expect(r2.source).toBe('GSTACK_STATE_ROOT');
    }
    expect(existsSync(elsewhereInWorktree)).toBe(false);

    // 3. State-root symlink pointing into the repository
    const linkParent = freshDir('1e-lock-sym');
    const symState = join(linkParent, 'sym-state');
    symlinkSync(repo, symState);
    const r3 = resolveApplyLockPaths(repo, nodeId, { env: { GSTACK_STATE_ROOT: symState } });
    expect(r3.ok).toBe(false);
    if (!r3.ok) {
      expect(r3.code).toBe('invalid_lock_path');
      expect(r3.source).toBe('GSTACK_STATE_ROOT');
    }
    expect(existsSync(join(repo, 'roadmap-gh'))).toBe(false);

    // 4. HOME set to the repository root
    const r4 = resolveApplyLockPaths(repo, nodeId, { env: { HOME: repo } });
    expect(r4.ok).toBe(false);
    if (!r4.ok) {
      expect(r4.code).toBe('invalid_lock_path');
      expect(r4.source).toBe('HOME');
    }
    expect(existsSync(join(repo, '.gstack'))).toBe(false);

    // 5. Symlink loop (ELOOP) refuses with invalid_lock_path naming ELOOP
    const loopDir = freshDir('1e-lock-loop');
    const loopA = join(loopDir, 'a');
    const loopB = join(loopDir, 'b');
    symlinkSync(loopB, loopA);
    symlinkSync(loopA, loopB);
    const rLoop = resolveApplyLockPaths(repo, nodeId, { env: { GSTACK_STATE_ROOT: loopA } });
    expect(rLoop.ok).toBe(false);
    if (!rLoop.ok) {
      expect(rLoop.code).toBe('invalid_lock_path');
      expect(rLoop.detail).toContain('ELOOP');
    }

    // 6. Empty node ID throws
    expect(() => resolveApplyLockPaths(repo, '', { env: { GSTACK_STATE_ROOT: externalState } })).toThrow(TypeError);
  });

  test('lock paths refuse regular files at each directory level', () => {
    const repo = freshDir('1e-lock-file-repo');
    const stateRoot = join(freshDir('1e-lock-file-root'), 'state');
    const lockParent = join(stateRoot, 'roadmap-gh');
    for (const path of [stateRoot, lockParent, join(lockParent, 'locks')]) {
      writeFileSync(path, 'regular file');
      const result = resolveApplyLockPaths(repo, 'R_example', { env: { GSTACK_STATE_ROOT: stateRoot } });
      expect(result).toMatchObject({ ok: false, code: 'invalid_lock_path', source: 'GSTACK_STATE_ROOT' });
      if (result.ok) throw new Error(`Expected non-directory ${path} to be refused`);
      expect(result.detail).toContain('ENOTDIR');
      expect(readFileSync(path, 'utf8')).toBe('regular file');
      rmSync(path);
      mkdirSync(path);
    }
  });

  test('lock paths refuse parent traversal through a missing directory', () => {
    const repo = freshDir('1e-lock-missing-repo');
    const stateRoot = freshDir('1e-lock-missing-root');
    const result = resolveApplyLockPaths(repo, 'R_example', {
      env: { GSTACK_STATE_ROOT: `${stateRoot}/missing/..` },
    });
    expect(result).toMatchObject({ ok: false, code: 'invalid_lock_path', source: 'GSTACK_STATE_ROOT' });
    if (!result.ok) expect(result.detail).toContain('ENOENT');
    expect(readdirSync(stateRoot)).toEqual([]);
  });

  test('equivalent physical state roots use the same lock and ledgers', () => {
    const repo = freshDir('1e-alias-repo');
    const stateRoot = freshDir('1e-alias-state');
    const nested = join(stateRoot, 'nested');
    mkdirSync(nested);
    const alias = join(freshDir('1e-alias-parent'), 'alias');
    symlinkSync(nested, alias);
    const nodeId = 'R_example';

    const direct = resolveApplyLockPaths(repo, nodeId, { env: { GSTACK_STATE_ROOT: stateRoot } });
    const indirect = resolveApplyLockPaths(repo, nodeId, { env: { GSTACK_STATE_ROOT: `${alias}/..` } });

    if (!direct.ok) throw new Error(direct.detail);
    if (!indirect.ok) throw new Error(indirect.detail);
    expect(indirect.dir).toBe(direct.dir);
    expect(indirect.lock).toBe(direct.lock);
    expect(indirect.pacing).toBe(direct.pacing);
    expect(indirect.creates).toBe(direct.creates);
    expect(existsSync(direct.dir)).toBe(false);
  });

  test('a worktree state root is refused even when its lock directory resolves elsewhere', () => {
    const repo = freshDir('1e-internal-root');
    const external = freshDir('1e-external-locks');
    symlinkSync(external, join(repo, '.gstack'));
    const result = resolveApplyLockPaths(repo, 'R_example', { env: { HOME: repo } });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('Expected the worktree root to be refused');
    expect(result.code).toBe('invalid_lock_path');
    expect(result.source).toBe('HOME');
    expect(readdirSync(external)).toEqual([]);
  });
});

// ─── Track 118A-1f: Mutation harness self-tests & mutation runner tests ─

const FAKE_GH_DIR = join(FIXTURES, 'fake-gh');
const MUTATION_SCHEMA_FIXTURE = JSON.parse(
  readFileSync(join(FIXTURES, 'mutation-input-schema.json'), 'utf8'),
) as {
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

const FIXTURE_TIMEOUT_502_GRAPHQL = readFileSync(join(FIXTURES, 'mutation-timeout-502-graphql.json'), 'utf8');
const FIXTURE_TIMEOUT_502_REST = readFileSync(join(FIXTURES, 'mutation-timeout-502-rest.json'), 'utf8');
const FIXTURE_SECONDARY_403_RETRY = readFileSync(
  join(FIXTURES, 'mutation-secondary-limit-403-retry-after.txt'),
  'utf8',
);
const FIXTURE_SECONDARY_403_NO_RETRY = readFileSync(
  join(FIXTURES, 'mutation-secondary-limit-403-no-retry-after.txt'),
  'utf8',
);
const FIXTURE_RATE_LIMITED = readFileSync(join(FIXTURES, 'mutation-rate-limited.json'), 'utf8');
const FIXTURE_VALIDATION_ERROR = readFileSync(join(FIXTURES, 'mutation-validation-error.json'), 'utf8');
const FIXTURE_ALIAS_ERROR = readFileSync(join(FIXTURES, 'mutation-alias-error.json'), 'utf8');
const FIXTURE_NESTED_PAYLOAD_ERROR = readFileSync(join(FIXTURES, 'mutation-nested-payload-error.json'), 'utf8');

function collectAllStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectAllStrings(item, out);
  } else if (typeof value === 'object' && value !== null) {
    for (const v of Object.values(value)) collectAllStrings(v, out);
  }
  return out;
}

describe('Track 118A-1f (T1): fake GitHub mutation harness & fake gh executable', () => {
  test('validates even scripted writes and projects successful payloads onto their selection', () => {
    const fake = createFakeGitHub({ authStatus: 'fixture auth status' });
    const built = buildMutationDocument([
      { key: 'create', kind: 'create', input: { repositoryId: fake.getRepoId(), title: 'Fixture title' } },
    ]);
    if (!built.ok) throw new Error(built.detail);
    const { query, variables } = built.document;
    const send = (document: string) =>
      fake.ghRunner(['api', 'graphql', '--input', '-'], { input: JSON.stringify({ query: document, variables }) });

    fake.scriptNextMutationResponse({ mode: 'raw', body: '{"fixture":true}' });
    expect(send(query.replace('issue { id number }', 'issue')).stdout).toContain('undefinedField');
    expect(fake.listIssues()).toHaveLength(0);
    expect(send(query).stdout).toBe('{"fixture":true}');
    const data = JSON.parse(send(query).stdout).data;
    expect(Object.keys(data.m0.issue)).toEqual(['id', 'number']);

    const restored = createFakeGitHub({ initialState: JSON.parse(JSON.stringify(fake.exportState())) });
    expect(restored.ghRunner(['auth', 'status']).stdout).toBe('fixture auth status');
    expect(restored.listIssues()).toEqual(fake.listIssues());
  });

  test('advances a touched issue timestamp past its seeded value', () => {
    const fake = createFakeGitHub();
    const issue = fake.createIssue({ title: 'Fixture issue', state: 'CLOSED', updatedAt: '2026-12-03T12:00:00Z' });
    const previous = Date.parse(issue.updatedAt);
    const built = buildMutationDocument([{ key: 'reopen', kind: 'reopen', input: { issueId: issue.id } }]);
    if (!built.ok) throw new Error(built.detail);
    expect(sendMutationDocument(built.document, fake.ghRunner).outcomes['reopen']?.status).toBe('done');
    expect(Date.parse(issue.updatedAt)).toBeGreaterThan(previous);
  });

  test('all nine allowlisted mutations apply to fake state and return success evidence', () => {
    const fake = createFakeGitHub();
    const repoId = fake.getRepoId();
    const projectId = fake.getProjectId();
    const groupFieldId = fake.getGroupFieldId();
    const seqFieldId = fake.getSeqFieldId();

    // 1. createIssue (two issues so we can test blockedBy)
    const createBuilt = buildMutationDocument([
      { key: 'c1', kind: 'create', input: { repositoryId: repoId, title: 'Track 1A: First', body: '<!-- wi-aaaaaa -->' } },
      { key: 'c2', kind: 'create', input: { repositoryId: repoId, title: 'Track 1B: Second', body: '<!-- wi-bbbbbb -->' } },
    ]);
    expect(createBuilt.ok).toBe(true);
    if (!createBuilt.ok) return;
    const createRes = sendMutationDocument(createBuilt.document, fake.ghRunner);
    expect(createRes.refused).toBe(false);
    expect(createRes.outcomes['c1']?.status).toBe('done');
    expect(createRes.outcomes['c2']?.status).toBe('done');
    if (createRes.outcomes['c1']?.status !== 'done' || createRes.outcomes['c1'].evidence.kind !== 'create') return;
    if (createRes.outcomes['c2']?.status !== 'done' || createRes.outcomes['c2'].evidence.kind !== 'create') return;
    const id1 = createRes.outcomes['c1'].evidence.issueId;
    const num1 = createRes.outcomes['c1'].evidence.issueNumber;
    const id2 = createRes.outcomes['c2'].evidence.issueId;
    const num2 = createRes.outcomes['c2'].evidence.issueNumber;
    expect(fake.getIssue(num1)?.title).toBe('Track 1A: First');

    // 2. addProjectV2ItemById
    const addProjBuilt = buildMutationDocument([
      { key: 'p1', kind: 'project-add', input: { projectId, contentId: id1 } },
    ]);
    expect(addProjBuilt.ok).toBe(true);
    if (!addProjBuilt.ok) return;
    const addProjRes = sendMutationDocument(addProjBuilt.document, fake.ghRunner);
    expect(addProjRes.outcomes['p1']?.status).toBe('done');
    if (addProjRes.outcomes['p1']?.status !== 'done' || addProjRes.outcomes['p1'].evidence.kind !== 'project-item') return;
    const itemId1 = addProjRes.outcomes['p1'].evidence.projectItemId;
    expect(fake.getIssue(num1)?.inProject).toBe(true);
    expect(fake.getIssue(num1)?.projectItemId).toBe(itemId1);

    // 3 & 4. updateProjectV2ItemFieldValue (Group + Seq) and clearProjectV2ItemFieldValue
    const fieldSetBuilt = buildMutationDocument([
      {
        key: 'fg',
        kind: 'field-set',
        input: { projectId, itemId: itemId1, fieldId: groupFieldId, value: { singleSelectOptionId: 'opt_group_1' } },
      },
      {
        key: 'fs',
        kind: 'field-set',
        input: { projectId, itemId: itemId1, fieldId: seqFieldId, value: { number: 3 } },
      },
    ]);
    expect(fieldSetBuilt.ok).toBe(true);
    if (!fieldSetBuilt.ok) return;
    const fieldSetRes = sendMutationDocument(fieldSetBuilt.document, fake.ghRunner);
    expect(fieldSetRes.outcomes['fg']?.status).toBe('done');
    expect(fieldSetRes.outcomes['fs']?.status).toBe('done');
    expect(fake.getIssue(num1)?.groupOptionId).toBe('opt_group_1');
    expect(fake.getIssue(num1)?.seq).toBe(3);

    const fieldClearBuilt = buildMutationDocument([
      { key: 'fc', kind: 'field-clear', input: { projectId, itemId: itemId1, fieldId: seqFieldId } },
    ]);
    expect(fieldClearBuilt.ok).toBe(true);
    if (!fieldClearBuilt.ok) return;
    const fieldClearRes = sendMutationDocument(fieldClearBuilt.document, fake.ghRunner);
    expect(fieldClearRes.outcomes['fc']?.status).toBe('done');
    expect(fake.getIssue(num1)?.seq).toBeNull();

    // 5 & 6. addBlockedBy and removeBlockedBy
    const blockAddBuilt = buildMutationDocument([
      { key: 'ba', kind: 'blocked-by-add', input: { issueId: id2, blockingIssueId: id1 } },
    ]);
    expect(blockAddBuilt.ok).toBe(true);
    if (!blockAddBuilt.ok) return;
    const blockAddRes = sendMutationDocument(blockAddBuilt.document, fake.ghRunner);
    expect(blockAddRes.outcomes['ba']?.status).toBe('done');
    expect(fake.getIssue(num2)?.blockedBy).toEqual([num1]);

    const blockRemBuilt = buildMutationDocument([
      { key: 'br', kind: 'blocked-by-remove', input: { issueId: id2, blockingIssueId: id1 } },
    ]);
    expect(blockRemBuilt.ok).toBe(true);
    if (!blockRemBuilt.ok) return;
    const blockRemRes = sendMutationDocument(blockRemBuilt.document, fake.ghRunner);
    expect(blockRemRes.outcomes['br']?.status).toBe('done');
    expect(fake.getIssue(num2)?.blockedBy).toEqual([]);

    // 7, 8, 9. updateIssue, closeIssue, reopenIssue
    const lifecycleBuilt = buildMutationDocument([
      { key: 'u1', kind: 'update', input: { id: id1, title: 'Track 1A: Renamed', body: '<!-- wi-aaaaaa -->\nUpdated' } },
      { key: 'cl1', kind: 'close', input: { issueId: id1, stateReason: 'COMPLETED' } },
      { key: 're1', kind: 'reopen', input: { issueId: id1 } },
    ]);
    expect(lifecycleBuilt.ok).toBe(true);
    if (!lifecycleBuilt.ok) return;
    const lifecycleRes = sendMutationDocument(lifecycleBuilt.document, fake.ghRunner);
    expect(lifecycleRes.outcomes['u1']?.status).toBe('done');
    expect(lifecycleRes.outcomes['cl1']?.status).toBe('done');
    expect(lifecycleRes.outcomes['re1']?.status).toBe('done');
    expect(fake.getIssue(num1)?.title).toBe('Track 1A: Renamed');
    expect(fake.getIssue(num1)?.state).toBe('OPEN');
  });

  test('rejects documents with input or payload fields missing from schema fixture before changing state', () => {
    const fake = createFakeGitHub();
    const issue = fake.createIssue({ title: 'Existing', inProject: true });
    const beforeState = JSON.stringify(fake.listIssues());

    const sendRaw = (query: string, variables: Record<string, unknown>) =>
      fake.ghRunner([...MUTATION_GH_ARGV], { input: JSON.stringify({ query, variables }) });

    // 1. Unknown top-level input field
    const badTop = sendRaw(
      'mutation BadTop($input_0: CreateIssueInput!) { m0: createIssue(input: $input_0) { issue { id number } } }',
      { input_0: { repositoryId: fake.getRepoId(), title: 'Nope', unknownTopField: 'bad' } },
    );
    expect(badTop.ok).toBe(false);
    expect(badTop.stdout).toContain('invalidInputObjectField');

    // 2. Unknown nested ProjectV2FieldValue field
    const badNested = sendRaw(
      'mutation BadNested($input_0: UpdateProjectV2ItemFieldValueInput!) { m0: updateProjectV2ItemFieldValue(input: $input_0) { projectV2Item { id } } }',
      {
        input_0: {
          projectId: fake.getProjectId(),
          itemId: issue.projectItemId!,
          fieldId: fake.getSeqFieldId(),
          value: { bogusNested: 123 },
        },
      },
    );
    expect(badNested.ok).toBe(false);
    expect(badNested.stdout).toContain('invalidInputObjectField');

    // 3. Invalid CloseIssueInput.stateReason enum value
    const badEnum = sendRaw(
      'mutation BadEnum($input_0: CloseIssueInput!) { m0: closeIssue(input: $input_0) { issue { id } } }',
      { input_0: { issueId: issue.id, stateReason: 'INVALID_REASON' } },
    );
    expect(badEnum.ok).toBe(false);
    expect(badEnum.stdout).toContain('variableMismatch');

    // 4. Unknown payload selection field
    const badPayload = sendRaw(
      'mutation BadPayload($input_0: ReopenIssueInput!) { m0: reopenIssue(input: $input_0) { nonexistentField { id } } }',
      { input_0: { issueId: issue.id } },
    );
    expect(badPayload.ok).toBe(false);
    expect(badPayload.stdout).toContain('undefinedField');

    // State must be completely untouched after all four rejected documents.
    expect(JSON.stringify(fake.listIssues())).toBe(beforeState);
  });

  test('blocked-by add bumps updatedAt on both issues and autoAddToProject adds created issues', () => {
    const fake = createFakeGitHub({ autoAddToProject: true });
    const builtCreate = buildMutationDocument([
      { key: 'c1', kind: 'create', input: { repositoryId: fake.getRepoId(), title: 'Auto 1' } },
      { key: 'c2', kind: 'create', input: { repositoryId: fake.getRepoId(), title: 'Auto 2' } },
    ]);
    expect(builtCreate.ok).toBe(true);
    if (!builtCreate.ok) return;
    const createRes = sendMutationDocument(builtCreate.document, fake.ghRunner);
    expect(createRes.outcomes['c1']?.status).toBe('done');
    expect(createRes.outcomes['c2']?.status).toBe('done');
    if (createRes.outcomes['c1']?.status !== 'done' || createRes.outcomes['c1'].evidence.kind !== 'create') return;
    if (createRes.outcomes['c2']?.status !== 'done' || createRes.outcomes['c2'].evidence.kind !== 'create') return;

    const i1 = fake.getIssue(createRes.outcomes['c1'].evidence.issueNumber)!;
    const i2 = fake.getIssue(createRes.outcomes['c2'].evidence.issueNumber)!;
    expect(i1.inProject).toBe(true);
    expect(i1.projectItemId).toBeTruthy();
    expect(i2.inProject).toBe(true);

    const before1 = i1.updatedAt;
    const before2 = i2.updatedAt;

    const builtBlock = buildMutationDocument([
      { key: 'b1', kind: 'blocked-by-add', input: { issueId: i2.id, blockingIssueId: i1.id } },
    ]);
    expect(builtBlock.ok).toBe(true);
    if (!builtBlock.ok) return;
    const blockRes = sendMutationDocument(builtBlock.document, fake.ghRunner);
    expect(blockRes.outcomes['b1']?.status).toBe('done');

    const after1 = fake.getIssue(i1.number)!.updatedAt;
    const after2 = fake.getIssue(i2.number)!.updatedAt;
    expect(after1 > before1).toBe(true);
    expect(after2 > before2).toBe(true);
  });

  test('mutation sent through -f query= still throws', () => {
    const fake = createFakeGitHub();
    expect(() =>
      fake.ghRunner([
        'api',
        'graphql',
        '-f',
        'query=mutation M { createIssue(input: { repositoryId: "R_1", title: "x" }) { issue { id } } }',
      ]),
    ).toThrow(/refused non-read-only/);
  });

  test('fake gh executable persists state across two subprocess invocations', () => {
    const stateDir = freshDir('fake-gh-persist');
    const stateFile = join(stateDir, 'state.json');
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${FAKE_GH_DIR}:${process.env.PATH ?? ''}`,
      FAKE_GH_STATE_FILE: stateFile,
    };

    const doc1 = buildMutationDocument([
      { key: 'c1', kind: 'create', input: { repositoryId: 'R_kgDOFakeRepo01', title: 'Persisted Issue' } },
    ]);
    expect(doc1.ok).toBe(true);
    if (!doc1.ok) return;
    const r1 = sendMutationDocument(doc1.document, defaultGhRunner, { env });
    expect(r1.outcomes['c1']?.status).toBe('done');
    if (r1.outcomes['c1']?.status !== 'done' || r1.outcomes['c1'].evidence.kind !== 'create') return;
    const createdId = r1.outcomes['c1'].evidence.issueId;
    const createdNumber = r1.outcomes['c1'].evidence.issueNumber;

    // Second invocation updates the issue created in the first invocation.
    const doc2 = buildMutationDocument([
      { key: 'u1', kind: 'update', input: { id: createdId, title: 'Persisted Issue Renamed' } },
    ]);
    expect(doc2.ok).toBe(true);
    if (!doc2.ok) return;
    const r2 = sendMutationDocument(doc2.document, defaultGhRunner, { env });
    expect(r2.outcomes['u1']?.status).toBe('done');

    const persisted = JSON.parse(readFileSync(stateFile, 'utf8')) as {
      issues: Array<{ number: number; title: string }>;
    };
    expect(persisted.issues.find((i) => i.number === createdNumber)?.title).toBe('Persisted Issue Renamed');
  });

  test('fake gh paused on a named mutation writes ready marker after applying and SIGTERM leaves state applied', async () => {
    const stateDir = freshDir('fake-gh-pause');
    const stateFile = join(stateDir, 'state.json');
    const readyMarker = join(stateDir, 'ready.marker');

    const doc = buildMutationDocument([
      { key: 'c1', kind: 'create', input: { repositoryId: 'R_kgDOFakeRepo01', title: 'Paused Create' } },
    ]);
    expect(doc.ok).toBe(true);
    if (!doc.ok) return;

    const child = spawn(join(FAKE_GH_DIR, 'gh'), [...MUTATION_GH_ARGV], {
      env: {
        ...process.env,
        FAKE_GH_STATE_FILE: stateFile,
        FAKE_GH_PAUSE_ON_MUTATION: 'createIssue',
        FAKE_GH_READY_MARKER: readyMarker,
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    child.stdin.end(JSON.stringify({ query: doc.document.query, variables: doc.document.variables }));

    try {
      const deadline = Date.now() + 15_000;
      while (!existsSync(readyMarker) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 25));
      }
      expect(existsSync(readyMarker)).toBe(true);
      expect(readFileSync(readyMarker, 'utf8')).toContain('paused:createIssue:');

      const exitPromise = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolveExit) => {
        child.once('exit', (code, signal) => resolveExit({ code, signal }));
      });
      child.kill('SIGTERM');
      const exitInfo = await exitPromise;
      expect(exitInfo.signal === 'SIGTERM' || exitInfo.code !== 0).toBe(true);

      const persisted = JSON.parse(readFileSync(stateFile, 'utf8')) as {
        issues: Array<{ title: string }>;
      };
      expect(persisted.issues.some((i) => i.title === 'Paused Create')).toBe(true);
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
    }
  });
});

describe('Track 118A-1f (T2): mutation runner gateway, builder, transport, classification, and redaction', () => {
  test('accepts only the built document and preserves every caller key in the result', () => {
    const built = buildMutationDocument([
      { key: '__proto__', kind: 'reopen', input: { issueId: 'I_Expected' } },
    ]);
    if (!built.ok) throw new Error(built.detail);
    let calls = 0;
    const runner: GhRunner = () => {
      calls++;
      return { ok: true, exitCode: 0, stdout: '{"data":{"m0":{"issue":{"id":"I_Expected"}}}}', stderr: '' };
    };
    const altered = { ...built.document, query: built.document.query.replace('m0:', 'm1:') };
    expect(sendMutationDocument(altered, runner).refused).toBe(true);
    expect(calls).toBe(0);
    const result = sendMutationDocument(built.document, runner);
    expect(Object.keys(result.outcomes)).toEqual(['__proto__']);
    expect(result.outcomes['__proto__']?.status).toBe('done');
    expect(calls).toBe(1);

    const invalidInput = { issueId: 'I_Expected', toString: 'not a schema field' };
    expect(buildMutationDocument([{ key: 'reopen', kind: 'reopen', input: invalidInput }]).ok).toBe(false);
    const wrongTarget = sendMutationDocument(built.document, () => ({
      ok: true, exitCode: 0, stdout: '{"data":{"m0":{"issue":{"id":"I_Different"}}}}', stderr: '',
    }));
    expect(wrongTarget.outcomes['__proto__']?.status).toBe('uncertain');
  });

  test('keeps ambiguous batches uncertain and preserves positive rate-limit evidence', () => {
    const built = buildMutationDocument([
      { key: 'create', kind: 'create', input: { repositoryId: 'R_Fake', title: 'Offline create' } },
      { key: 'reopen', kind: 'reopen', input: { issueId: 'I_Expected' } },
    ]);
    if (!built.ok) throw new Error(built.detail);
    const data = { m0: { issue: { id: 'I_New', number: 31 } }, m1: { issue: { id: 'I_Expected' } } };
    const send = (body: unknown, status = 200, headers = '') =>
      sendMutationDocument(built.document, () => ({
        ok: false, exitCode: 1, stderr: '', stdout: `HTTP/2 ${status}\r\n${headers}\r\n${JSON.stringify(body)}`,
      }));
    const states = (result: ReturnType<typeof sendMutationDocument>) =>
      [result.outcomes['create']?.status, result.outcomes['reopen']?.status];

    expect(states(send({ data: { m0: null, m1: null }, errors: [
      { path: ['m0'], type: 'NOT_FOUND' },
      { path: ['m1'], type: 'NOT_FOUND' },
    ] }))).toEqual(['uncertain', 'failed']);
    expect(states(send({ data: { ...data, m1: null }, errors: [
      { path: ['m1', 'issue'], type: 'INTERNAL' },
    ] }))).toEqual(['done', 'uncertain']);
    for (const errors of [{ message: 'Malformed' }, ['Malformed'], [{ path: [null, 'm0'], type: 'NOT_FOUND' }]]) {
      expect(states(send({ data, errors }))).toEqual(['uncertain', 'uncertain']);
    }
    expect(states(send({ data }))).toEqual(['uncertain', 'uncertain']);
    expect(states(send({ message: 'Access denied' }, 403, 'x-ratelimit-remaining: 0\r\n'))).toEqual(['uncertain', 'uncertain']);
    expect(states(send({ errors: [{ type: 'RATE_LIMITED' }, { type: 'INTERNAL' }] }))).toEqual(['uncertain', 'uncertain']);

    const partialLimit = send({ data: { ...data, m1: null }, errors: [
      { path: ['m1'], type: 'RATE_LIMITED', message: 'You have exceeded a secondary rate limit.' },
    ] });
    expect(states(partialLimit)).toEqual(['done', 'uncertain']);
    expect(partialLimit.evidence.rateLimitKind).toBe('secondary');
    expect(partialLimit.evidence.requiredWaitSeconds).toBe(SECONDARY_RATE_LIMIT_MIN_WAIT_SECONDS);
    const malformedThrottle = sendMutationDocument(built.document, () => ({
      ok: false, exitCode: 1, stderr: '', stdout: 'HTTP/2 429\r\nretry-after: 120\r\n\r\nPlease wait',
    }));
    expect(states(malformedThrottle)).toEqual(['uncertain', 'uncertain']);
    expect(malformedThrottle.evidence.rateLimited).toBe(true);
    expect(malformedThrottle.evidence.requiredWaitSeconds).toBe(120);
  });

  test('keeps the terminal HTTP status and drops free-text evidence', () => {
    const built = buildMutationDocument([
      { key: 'reopen', kind: 'reopen', input: { issueId: 'I_Expected' } },
    ]);
    if (!built.ok) throw new Error(built.detail);
    const result = sendMutationDocument(built.document, () => ({
      ok: false, exitCode: 1, stderr: '',
      stdout: 'HTTP/2 502 fixture excerpt\r\nx-github-request-id: fixture excerpt\r\nx-ratelimit-resource: fixture excerpt\r\n\r\nHTTP/2 200 OK\r\n\r\n{}',
    }));
    expect(result.evidence.httpStatusLine).toBe('HTTP 502');
    expect(result.evidence.requestId).toBeNull();
    expect(result.evidence.rateLimit.resource).toBeNull();
    expect(JSON.stringify(result)).not.toContain('fixture excerpt');
    expect(result.outcomes['reopen']?.status).toBe('uncertain');
  });

  test('keeps incomplete HTTP preambles and throttled aliases uncertain', () => {
    const built = buildMutationDocument([
      { key: 'reopen', kind: 'reopen', input: { issueId: 'I_Expected' } },
    ]);
    if (!built.ok) throw new Error(built.detail);
    const send = (stdout: string, stderr = '') =>
      sendMutationDocument(built.document, () => ({ ok: false, exitCode: 1, stdout, stderr }));
    const rejection = '{"errors":[{"type":"RATE_LIMITED"}]}';
    const timeout = send('HTTP/1.1 200 Connection established\r\n\r\n' + rejection, 'gh: HTTP 502 Bad Gateway');
    expect(timeout.evidence.httpStatus).toBe(502);
    expect(timeout.evidence.httpStatusLine).toBe('HTTP 502');
    expect(timeout.outcomes['reopen']?.status).toBe('uncertain');
    const incomplete = send('HTTP/1.1 200 Connection established\r\n\r\n' + rejection);
    expect(incomplete.evidence.httpStatus).toBeNull();
    expect(incomplete.outcomes['reopen']?.status).toBe('uncertain');

    const secondary = send('HTTP/2 403 Forbidden\r\nretry-after: 0\r\n\r\n' + JSON.stringify({
      message: 'You have exceeded a secondary rate limit. Please wait a few minutes before you try again. Contact support for details.',
    }));
    expect(secondary.outcomes['reopen']?.status).toBe('uncertain');
    expect(secondary.evidence.retryAfterSeconds).toBe(0);
    expect(secondary.evidence.requiredWaitSeconds).toBe(SECONDARY_RATE_LIMIT_MIN_WAIT_SECONDS);
    expect(JSON.stringify(secondary)).not.toContain('Contact support');

    const partial = send('HTTP/2 429 Too Many Requests\r\n\r\n' +
      '{"data":{"m0":null},"errors":[{"path":["m0"],"message":"Too many requests"}]}');
    expect(partial.evidence.rateLimited).toBe(true);
    expect(partial.outcomes['reopen']?.status).toBe('uncertain');
    const forbiddenWithWait = send('HTTP/2 403 Forbidden\r\nretry-after: 120\r\n\r\nPlease wait');
    expect(forbiddenWithWait.evidence.requiredWaitSeconds).toBe(120);
    expect(forbiddenWithWait.outcomes['reopen']?.status).toBe('uncertain');
    const restPrimary = send('HTTP/2 403 Forbidden\r\n\r\n' +
      '{"message":"API rate limit exceeded for installation ID 12345."}');
    expect(restPrimary.evidence.rateLimitKind).toBe('primary');
    expect(restPrimary.outcomes['reopen']?.status).toBe('uncertain');
    const primaryWithGuidance = send('HTTP/2 403 Forbidden\r\n\r\n' +
      '{"message":"API rate limit exceeded. Contact support for details."}');
    expect(primaryWithGuidance.evidence.rateLimitKind).toBe('primary');
    expect(primaryWithGuidance.outcomes['reopen']?.status).toBe('uncertain');
    expect(JSON.stringify(primaryWithGuidance)).not.toContain('Contact support');
  });

  test('read path runs with no input and default 30 s timeout', () => {
    const seenOpts: Array<{ input?: string; timeoutMs?: number } | undefined> = [];
    const recordingRunner: GhRunner = (args, options) => {
      seenOpts.push(options ? { input: options.input, timeoutMs: options.timeoutMs } : undefined);
      return makeFixtureGhRunner()(args, options);
    };
    const res = runGraphQLRead(recordingRunner, 'query RoadmapGhPing { __typename }', {});
    expect(res.ok).toBe(false); // fixture runner doesn't serve Ping, we only check options passed
    expect(seenOpts.length).toBe(1);
    expect(seenOpts[0]?.input).toBeUndefined();
    expect(seenOpts[0]?.timeoutMs).toBeUndefined();
  });

  test('allowlist and schema fixture both read MUTATION_TABLE and every entry matches mutation-input-schema.json', () => {
    expect(MUTATION_SCHEMA_FIXTURE.schema).toBe('roadmap-gh-mutation-input-schema/v1');
    expect(MUTATION_SCHEMA_FIXTURE.ghVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(MUTATION_SCHEMA_FIXTURE.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(['read-only introspection', 'published reference']).toContain(MUTATION_SCHEMA_FIXTURE.source);

    const tableEntries = Object.values(MUTATION_TABLE);
    expect(tableEntries.length).toBe(9);
    expect(ALLOWED_MUTATION_NAMES.size).toBe(9);

    for (const entry of tableEntries) {
      expect(ALLOWED_MUTATION_NAMES.has(entry.mutationName)).toBe(true);
      const schemaMut = MUTATION_SCHEMA_FIXTURE.mutations[entry.mutationName];
      expect(schemaMut, `missing mutation ${entry.mutationName} in schema fixture`).toBeDefined();
      expect(schemaMut!.inputType).toBe(entry.inputType);
      expect(schemaMut!.payloadType).toBe(entry.payloadType);

      const schemaInput = MUTATION_SCHEMA_FIXTURE.inputTypes[entry.inputType];
      expect(schemaInput, `missing inputType ${entry.inputType}`).toBeDefined();
      const allowedInputFields = new Set(schemaInput!.fields);
      for (const fieldName of Object.keys(entry.inputFields)) {
        expect(allowedInputFields.has(fieldName), `input field ${entry.inputType}.${fieldName}`).toBe(true);
      }

      const schemaPayload = MUTATION_SCHEMA_FIXTURE.payloadTypes[entry.payloadType];
      expect(schemaPayload, `missing payloadType ${entry.payloadType}`).toBeDefined();
      for (const [selName, subfields] of Object.entries(entry.payloadFields)) {
        const allowedSubs = schemaPayload!.fields[selName];
        expect(allowedSubs, `payload field ${entry.payloadType}.${selName}`).toBeDefined();
        for (const sub of subfields) {
          expect(allowedSubs!.includes(sub), `payload subfield ${entry.payloadType}.${selName}.${sub}`).toBe(true);
        }
      }
    }
  });

  test('document naming a mutation field outside MUTATION_TABLE is refused before gh runs', () => {
    let runnerCalls = 0;
    const spyRunner: GhRunner = () => {
      runnerCalls++;
      return { ok: true, exitCode: 0, stdout: '{}', stderr: '' };
    };
    const forged: BuiltMutationDocument = {
      operationName: 'Forged',
      query: 'mutation Forged($input_0: DeleteIssueInput!) { m0: deleteIssue(input: $input_0) { clientMutationId } }',
      variables: { input_0: { issueId: 'I_1' } },
      aliasToKey: { m0: 'k0' },
      entries: [{ alias: 'm0', key: 'k0', kind: 'close', mutationName: 'deleteIssue', variableName: 'input_0' }],
    };
    expect(assertAllowlistedMutationDocument(forged.query).ok).toBe(false);
    const res = sendMutationDocument(forged, spyRunner);
    expect(res.refused).toBe(true);
    expect(res.outcomes['k0']?.status).toBe('not_sent');
    expect(runnerCalls).toBe(0);
  });

  test('title containing GraphQL syntax reaches gh only as a variable value', () => {
    const fake = createFakeGitHub();
    const adversarialTitle = 'Track 1A: "bad" } m9: deleteIssue(input: {issueId: "I_1"}) { clientMutationId }';
    const built = buildMutationDocument([
      { key: 'c1', kind: 'create', input: { repositoryId: fake.getRepoId(), title: adversarialTitle } },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.document.query).not.toContain('deleteIssue');
    expect(built.document.query).not.toContain('Track 1A');
    const res = sendMutationDocument(built.document, fake.ghRunner);
    expect(res.outcomes['c1']?.status).toBe('done');
    expect(fake.mutationRequests.length).toBe(1);
    expect(fake.mutationRequests[0]!.query).not.toContain('deleteIssue');
    expect((fake.mutationRequests[0]!.variables.input_0 as { title: string }).title).toBe(adversarialTitle);
  });

  test('static import check: no module under src/ imports mutate.ts yet', () => {
    const srcRoot = join(ROOT, 'src');
    const tsFiles: string[] = [];
    for (const entry of readdirSync(srcRoot, { withFileTypes: true, recursive: true })) {
      if (!entry.isDirectory() && entry.name.endsWith('.ts')) {
        tsFiles.push(join(entry.parentPath, entry.name));
      }
    }
    const transpiler = new Bun.Transpiler({ loader: 'ts' });
    // Bun omits both declaration-level and specifier-level type-only imports.
    const staticFromRe =
      /^[ \t]*(?:import|export)\s+(?:type\s+)?(?:\w+\s*,\s*)?(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?|\w+)\s*from\s*['"]([^'"]+)['"]/gm;
    const dynamicRe = /\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    const staticSpecifiers = (source: string) => Array.from(source.matchAll(staticFromRe), (match) => match[1]!);
    const fixtureSpecifier = './mutate.ts';
    expect(staticSpecifiers(`import { type MutationKind } from "${fixtureSpecifier}"`)).toEqual([fixtureSpecifier]);
    expect(staticSpecifiers(`export { type MutationKind } from "${fixtureSpecifier}"`)).toEqual([fixtureSpecifier]);
    expect(staticSpecifiers(`export type * from "${fixtureSpecifier}"`)).toEqual([fixtureSpecifier]);
    expect(staticSpecifiers(`import Fixture, { type MutationKind } from "${fixtureSpecifier}"`)).toEqual([fixtureSpecifier]);

    for (const filePath of tsFiles) {
      if (filePath === join(ROOT, 'src', 'roadmap-gh', 'mutate.ts')) continue;
      const source = readFileSync(filePath, 'utf8').replace(/^#![^\n]*\n/, '');
      const specifiers = transpiler.scanImports(source).map(({ path }) => path);
      specifiers.push(...staticSpecifiers(source));
      for (const [, spec] of source.matchAll(dynamicRe)) specifiers.push(spec!);
      for (const spec of specifiers) {
        const referencesMutate = /(?:^|\/)mutate(?:\.[jt]s)?$/.test(spec);
        expect(referencesMutate, `${relative(ROOT, filePath)} must not import mutate.ts (${spec})`).toBe(false);
      }
    }
  });

  test('pull, plan, doctor, and backend against the fake record zero mutation documents', () => {
    const fake = createFakeGitHub();
    fake.createIssue({
      number: 101,
      title: 'Track 1A: Existing',
      body: '<!-- wi-a1b2c3 -->',
      inProject: true,
      groupOptionName: 'Group 1: Core foundation',
      seq: 1,
    });
    const repo = freshDir('1f-readonly-cmds');
    mkdirSync(join(repo, 'docs'), { recursive: true });
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      [
        '<!-- roadmap:plan_backend=mirror -->',
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core foundation',
        '',
        '- **Track 1A:** Existing `wi-a1b2c3`',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(repo, '.gstack', 'roadmap-gh-map.json'),
      serializeIdMap({
        schema: ID_MAP_SCHEMA,
        repo: 'example-org/example-repo',
        projectNumber: 1,
        trustedLogins: ['example-maintainer'],
        items: { 'wi-a1b2c3': { issueNumber: 101, kind: 'track' } },
      }),
    );

    const deps = { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner };
    expect(runCli(['backend', repo], deps).exitCode).toBe(0);
    expect(runCli(['doctor', repo], deps).exitCode).toBe(0);
    expect(runCli(['pull', repo], deps).exitCode).toBe(0);
    expect(runCli(['plan', repo], deps).exitCode).toBe(0);
    expect(fake.mutationRequests).toEqual([]);
  });

  test('document builder enforces stable aliases, max 20 mutations, max 5 creates, and variable type validation', () => {
    // Stable aliases
    const stable = buildMutationDocument([
      { key: 'k-alpha', kind: 'reopen', input: { issueId: 'I_1' } },
      { key: 'k-beta', kind: 'close', input: { issueId: 'I_2' } },
    ]);
    expect(stable.ok).toBe(true);
    if (!stable.ok) return;
    expect(stable.document.aliasToKey).toEqual({ m0: 'k-alpha', m1: 'k-beta' });
    expect(stable.document.entries.map((e) => e.alias)).toEqual(['m0', 'm1']);

    // 20 mutations allowed, 21 refused
    const twenty: MutationRequest[] = Array.from({ length: 20 }, (_, idx) => ({
      key: 'op-' + idx,
      kind: 'reopen' as const,
      input: { issueId: `I_${idx}` },
    }));
    expect(buildMutationDocument(twenty).ok).toBe(true);

    const twentyOne: MutationRequest[] = [
      ...twenty,
      { key: 'op-20', kind: 'reopen', input: { issueId: 'I_20' } },
    ];
    const tooMany = buildMutationDocument(twentyOne);
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.code).toBe('too_many_mutations');

    // 5 creates allowed, 6 creates refused
    const fiveCreates: MutationRequest[] = Array.from({ length: 5 }, (_, idx) => ({
      key: 'c-' + idx,
      kind: 'create' as const,
      input: { repositoryId: 'R_1', title: `Title ${idx}` },
    }));
    expect(buildMutationDocument(fiveCreates).ok).toBe(true);

    const sixCreates: MutationRequest[] = [
      ...fiveCreates,
      { key: 'c-5', kind: 'create', input: { repositoryId: 'R_1', title: 'Title 5' } },
    ];
    const tooManyCreates = buildMutationDocument(sixCreates);
    expect(tooManyCreates.ok).toBe(false);
    if (!tooManyCreates.ok) expect(tooManyCreates.code).toBe('too_many_creates');

    // Wrong variable type refused
    const wrongType = buildMutationDocument([
      { key: 'bad-type', kind: 'create', input: { repositoryId: 'R_1', title: 12345 as unknown as string } },
    ]);
    expect(wrongType.ok).toBe(false);
    if (!wrongType.ok) expect(wrongType.code).toBe('invalid_variable_type');

    // Unknown kind refused
    const unknownKind = buildMutationDocument([
      { key: 'bad-kind', kind: 'delete' as unknown as 'close', input: { issueId: 'I_1' } },
    ]);
    expect(unknownKind.ok).toBe(false);
    if (!unknownKind.ok) expect(unknownKind.code).toBe('unknown_mutation_kind');
  });

  test('transport sends exact argv without -f/-F, body on stdin, timeoutMs=MUTATION_TIMEOUT_MS, and preserves @/etc/hostname via defaultGhRunner', () => {
    expect(MUTATION_TIMEOUT_MS).toBe(120_000);
    expect([...MUTATION_GH_ARGV]).toEqual([
      'api',
      'graphql',
      '--hostname',
      'github.com',
      '--include',
      '--input',
      '-',
    ]);

    const recordedCalls: Array<{ args: string[]; input?: string; timeoutMs?: number }> = [];
    const fake = createFakeGitHub();
    const recordingRunner: GhRunner = (args, options) => {
      recordedCalls.push({ args: [...args], input: options?.input, timeoutMs: options?.timeoutMs });
      return fake.ghRunner(args, options);
    };

    const built = buildMutationDocument([
      { key: 'c1', kind: 'create', input: { repositoryId: fake.getRepoId(), title: 'Normal Title' } },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    sendMutationDocument(built.document, recordingRunner);

    expect(recordedCalls.length).toBe(1);
    expect(recordedCalls[0]!.args).toEqual([...MUTATION_GH_ARGV]);
    expect(recordedCalls[0]!.args).not.toContain('-f');
    expect(recordedCalls[0]!.args).not.toContain('-F');
    expect(recordedCalls[0]!.timeoutMs).toBe(MUTATION_TIMEOUT_MS);
    expect(JSON.parse(recordedCalls[0]!.input!)).toEqual({
      query: built.document.query,
      variables: built.document.variables,
    });

    // End-to-end through real defaultGhRunner + fake gh on PATH with @/etc/hostname
    const stateDir = freshDir('fake-gh-atfile');
    const stateFile = join(stateDir, 'state.json');
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${FAKE_GH_DIR}:${process.env.PATH ?? ''}`,
      FAKE_GH_STATE_FILE: stateFile,
    };
    const atTitle = '@/etc/hostname should not be read as a file';
    const atBuilt = buildMutationDocument([
      { key: 'at1', kind: 'create', input: { repositoryId: 'R_kgDOFakeRepo01', title: atTitle } },
    ]);
    expect(atBuilt.ok).toBe(true);
    if (!atBuilt.ok) return;
    const atRes = sendMutationDocument(atBuilt.document, defaultGhRunner, { env });
    expect(atRes.outcomes['at1']?.status).toBe('done');
    const persisted = JSON.parse(readFileSync(stateFile, 'utf8')) as {
      issues: Array<{ title: string }>;
    };
    expect(persisted.issues.some((i) => i.title === atTitle)).toBe(true);
  });

  test('classification covers alias error, nested error, missing evidence, 502 timeouts, non-object data, unscoped error, and pre-execution rejections', () => {
    const fake = createFakeGitHub();
    const built = buildMutationDocument([
      { key: 'op0', kind: 'reopen', input: { issueId: 'I_missing_999' } },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    // 1. Alias error with no data -> failed
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      httpStatus: 200,
      httpStatusText: 'OK',
      body: FIXTURE_ALIAS_ERROR,
    });
    const aliasErrRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(aliasErrRes.outcomes['op0']?.status).toBe('failed');

    // 2. Alias with both data and nested payload error -> uncertain
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      httpStatus: 200,
      httpStatusText: 'OK',
      body: FIXTURE_NESTED_PAYLOAD_ERROR,
    });
    const nestedErrRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(nestedErrRes.outcomes['op0']?.status).toBe('uncertain');

    // 3. Alias with data lacking success evidence -> uncertain
    fake.scriptNextMutationResponse({
      mode: 'alias-override',
      overrides: { m0: { kind: 'missing-evidence', data: { issue: {} } } },
    });
    const missingEvRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(missingEvRes.outcomes['op0']?.status).toBe('uncertain');

    // 4. Both observed HTTP 502 timeout bodies -> uncertain (never not_sent)
    for (const timeoutBody of [FIXTURE_TIMEOUT_502_GRAPHQL, FIXTURE_TIMEOUT_502_REST]) {
      fake.scriptNextMutationResponse({
        mode: 'raw',
        ok: false,
        exitCode: 1,
        httpStatus: 502,
        httpStatusText: 'Bad Gateway',
        body: timeoutBody,
        stderr: 'gh: Something went wrong while executing your query. (HTTP 502)\n',
      });
      const res502 = sendMutationDocument(built.document, fake.ghRunner);
      expect(res502.outcomes['op0']?.status).toBe('uncertain');
      expect(res502.evidence.httpStatus).toBe(502);
    }

    // 5. data null, data absent (unknown error), data string, non-GraphQL JSON, non-JSON, unscoped error -> uncertain
    const uncertainBodies = [
      JSON.stringify({ data: null, errors: [{ message: 'Transient failure' }] }),
      JSON.stringify({ errors: [{ message: 'Unrecognized server error' }] }),
      JSON.stringify({ data: 'unexpected-string' }),
      JSON.stringify({ message: 'Non-GraphQL JSON object' }),
      '<html>502 Bad Gateway</html>',
      JSON.stringify({ data: { m0: { issue: { id: 'I_1' } } }, errors: [{ message: 'Unscoped error' }] }),
    ];
    for (const body of uncertainBodies) {
      fake.scriptNextMutationResponse({
        mode: 'raw',
        ok: false,
        exitCode: 1,
        httpStatus: 200,
        httpStatusText: 'OK',
        body,
      });
      const r = sendMutationDocument(built.document, fake.ghRunner);
      expect(r.outcomes['op0']?.status).toBe('uncertain');
    }

    // 6. Top-level RATE_LIMITED with no data -> uncertain + rateLimited
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      httpStatus: 200,
      httpStatusText: 'OK',
      body: FIXTURE_RATE_LIMITED,
    });
    const rlRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(rlRes.outcomes['op0']?.status).toBe('uncertain');
    expect(rlRes.evidence.rateLimited).toBe(true);
    expect(rlRes.evidence.rateLimitKind).toBe('primary');

    // 7. Validation error without path -> uncertain
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      httpStatus: 200,
      httpStatusText: 'OK',
      body: FIXTURE_VALIDATION_ERROR,
    });
    const valRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(valRes.outcomes['op0']?.status).toBe('uncertain');
    expect(valRes.evidence.rateLimited).toBe(false);

    // 8. REST-shaped secondary-limit 403 -> uncertain + rateLimited
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      rawStdout: FIXTURE_SECONDARY_403_RETRY,
      stderr: 'gh: You have exceeded a secondary rate limit (HTTP 403)\n',
    });
    const secRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(secRes.outcomes['op0']?.status).toBe('uncertain');
    expect(secRes.evidence.rateLimited).toBe(true);
    expect(secRes.evidence.rateLimitKind).toBe('secondary');
    expect(secRes.evidence.requiredWaitSeconds).toBe(120);
  });

  test('only a proven local launch failure is not_sent after invoking the runner', () => {
    const built = buildMutationDocument([
      { key: 'create', kind: 'create', input: { repositoryId: 'R_Fake', title: 'Offline create' } },
    ]);
    if (!built.ok) throw new Error(built.detail);
    const localFailure = { ok: false, exitCode: null, stdout: '', stderr: 'could not launch gh' };
    for (const errorCode of ['ENOENT', 'EACCES']) {
      const send = (overrides: Partial<GhRunResult> = {}) =>
        sendMutationDocument(built.document, () => ({ ...localFailure, errorCode, ...overrides }));
      expect(send().outcomes['create']?.status).toBe('not_sent');
      expect(send({ stdout: 'HTTP/2 403 Forbidden\r\n\r\n{}' }).outcomes['create']?.status).toBe('uncertain');
      expect(send({ stderr: 'gh: HTTP 403' }).outcomes['create']?.status).toBe('uncertain');
      expect(send({ signal: 'SIGTERM' }).outcomes['create']?.status).toBe('uncertain');
      expect(send({ exitCode: 127 }).outcomes['create']?.status).toBe('uncertain');
    }
    expect(sendMutationDocument(built.document, () => { throw new Error('runner failed'); })
      .outcomes['create']?.status).toBe('uncertain');
  });

  test('spawn timeout is classified uncertain from errorCode/signal even when stderr has text, including through defaultGhRunner', () => {
    const built = buildMutationDocument([
      { key: 'c1', kind: 'create', input: { repositoryId: 'R_kgDOFakeRepo01', title: 'Timeout Test' } },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    // In-process synthetic ETIMEDOUT with stderr text
    const fake = createFakeGitHub();
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: null,
      signal: 'SIGTERM',
      errorCode: 'ETIMEDOUT',
      body: FIXTURE_RATE_LIMITED,
      stderr: 'gh: timed out waiting for response',
    });
    const synthetic = sendMutationDocument(built.document, fake.ghRunner);
    expect(synthetic.outcomes['c1']?.status).toBe('uncertain');
    expect(synthetic.evidence.errorCode).toBe('ETIMEDOUT');
    expect(synthetic.evidence.signal).toBe('SIGTERM');

    // Real defaultGhRunner against paused fake gh with short timeoutMs
    const stateDir = freshDir('fake-gh-timeout');
    const stateFile = join(stateDir, 'state.json');
    const readyMarker = join(stateDir, 'ready.marker');
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${FAKE_GH_DIR}:${process.env.PATH ?? ''}`,
      FAKE_GH_STATE_FILE: stateFile,
      FAKE_GH_PAUSE_ON_MUTATION: 'createIssue',
      FAKE_GH_READY_MARKER: readyMarker,
    };
    const realTimeout = sendMutationDocument(built.document, defaultGhRunner, {
      env,
      timeoutMs: 1_500,
    });
    expect(realTimeout.outcomes['c1']?.status).toBe('uncertain');
    expect(realTimeout.evidence.errorCode === 'ETIMEDOUT' || realTimeout.evidence.signal !== null).toBe(true);
  });

  test('rate-limit evidence parses --include headers, retry-after, secondary 60s floor, and never retries or sleeps', () => {
    // Proxy preamble + final response parsing
    const parsed = parseIncludedHttpResponse(
      [
        'HTTP/1.1 200 Connection established',
        '',
        'HTTP/2.0 403 Forbidden',
        'retry-after: 120',
        'x-ratelimit-limit: 5000',
        'x-ratelimit-remaining: 4800',
        'x-ratelimit-used: 200',
        'x-ratelimit-reset: 1800000120',
        'x-ratelimit-resource: graphql',
        'x-github-request-id: FAKE:PROXY:1',
        '',
        '{"message":"You have exceeded a secondary rate limit."}',
      ].join('\r\n'),
    );
    expect(parsed.httpStatus).toBe(403);
    expect(parsed.retryAfterSeconds).toBe(120);
    expect(parsed.rateLimit).toEqual({
      limit: 5000,
      remaining: 4800,
      used: 200,
      reset: 1800000120,
      resource: 'graphql',
    });
    expect(parsed.requestId).toBe('FAKE:PROXY:1');

    const built = buildMutationDocument([
      { key: 'op0', kind: 'reopen', input: { issueId: 'I_1' } },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    // 403 with retry-after: 120 -> 120s wait, exactly one runner call
    let callCount = 0;
    const runnerWithRetryAfter: GhRunner = () => {
      callCount++;
      return {
        ok: false,
        exitCode: 1,
        stdout: FIXTURE_SECONDARY_403_RETRY,
        stderr: 'gh: HTTP 403\n',
      };
    };
    const r120 = sendMutationDocument(built.document, runnerWithRetryAfter);
    expect(callCount).toBe(1);
    expect(r120.evidence.rateLimited).toBe(true);
    expect(r120.evidence.requiredWaitSeconds).toBe(120);
    expect(r120.evidence.rateLimit.limit).toBe(5000);
    expect(r120.evidence.rateLimit.remaining).toBe(4800);

    // Secondary limit without retry-after -> at least 60s wait, exactly one runner call
    callCount = 0;
    const runnerNoRetryAfter: GhRunner = () => {
      callCount++;
      return {
        ok: false,
        exitCode: 1,
        stdout: FIXTURE_SECONDARY_403_NO_RETRY,
        stderr: 'gh: HTTP 403\n',
      };
    };
    const r60 = sendMutationDocument(built.document, runnerNoRetryAfter);
    expect(callCount).toBe(1);
    expect(r60.evidence.rateLimited).toBe(true);
    expect(r60.evidence.requiredWaitSeconds).toBeGreaterThanOrEqual(SECONDARY_RATE_LIMIT_MIN_WAIT_SECONDS);
    expect(r60.evidence.requiredWaitSeconds).toBe(60);
  });

  test('redaction strips private canaries (quote, backslash, newline; JSON-escaped, truncated, multi-line) from all returned strings', () => {
    const canaryCore = 'SECRET_CANARY_Z9Q';
    const canaryLine = `Private "quoted" \\backslash\\ ${canaryCore}`;
    const fullCanary = `${canaryLine}\nsecond line with ${canaryCore}_TAIL`;

    const built = buildMutationDocument([
      { key: 'c1', kind: 'update', input: { id: 'I_Fixture', title: canaryLine, body: fullCanary } },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const fake = createFakeGitHub();
    const jsonEscapedCanary = JSON.stringify(fullCanary);
    const truncatedCanary = canaryLine.slice(0, 28);

    // Echo canary in GraphQL error message (JSON-escaped, truncated, multi-line) AND in stderr
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      httpStatus: 422,
      httpStatusText: 'Unprocessable Entity',
      headers: { 'x-github-request-id': 'FAKE:REDACT:1' },
      body: JSON.stringify({
        data: { m0: null },
        errors: [
          {
            type: 'UNPROCESSABLE',
            path: ['m0'],
            extensions: { code: 'INVALID_TITLE' },
            message: `Validation failed for ${jsonEscapedCanary} and ${truncatedCanary} and ${fullCanary}`,
          },
        ],
      }),
      stderr: `gh: Validation failed: ${canaryLine} (HTTP 422)\nline2: ${fullCanary}\n`,
    });

    const res = sendMutationDocument(built.document, fake.ghRunner);
    expect(res.outcomes['c1']?.status).toBe('failed');
    if (res.outcomes['c1']?.status !== 'failed') return;

    // Structured fields are preserved
    expect(res.outcomes['c1'].error.type).toBe('UNPROCESSABLE');
    expect(res.outcomes['c1'].error.extensionCode).toBe('INVALID_TITLE');
    expect(res.outcomes['c1'].error.path).toEqual(['m0']);
    expect(res.outcomes['c1'].error.alias).toBe('m0');
    expect(res.outcomes['c1'].error.requestId).toBe('FAKE:REDACT:1');
    expect(res.outcomes['c1'].diagnostic).toContain('UNPROCESSABLE');
    expect(res.outcomes['c1'].diagnostic).toContain('INVALID_TITLE');
    expect(res.outcomes['c1'].diagnostic).toContain('FAKE:REDACT:1');

    // No returned string anywhere in result contains any form of the canary
    const allStrings = collectAllStrings(res);
    expect(allStrings.length).toBeGreaterThan(0);
    for (const s of allStrings) {
      expect(s).not.toContain(canaryCore);
      expect(s).not.toContain('Private');
      expect(s).not.toContain('quoted');
      expect(s).not.toContain('backslash');
    }

    // Non-JSON stderr with canary: only HTTP status line is kept
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      rawStdout: `broken ${fullCanary}`,
      stderr: `gh: failure echoing ${canaryLine} (HTTP 502)\n`,
    });
    const resStderr = sendMutationDocument(built.document, fake.ghRunner);
    expect(resStderr.outcomes['c1']?.status).toBe('uncertain');
    expect(resStderr.evidence.httpStatusLine).toBe('HTTP 502');
    for (const s of collectAllStrings(resStderr)) {
      expect(s).not.toContain(canaryCore);
      expect(s).not.toContain('Private');
    }
  });
});

describe('Track 119A: harden roadmap-gh contracts, auth-env threading and state-root resolution', () => {
  test('T1.1 state root: resolveStagingDir and resolveDefaultStagingRawPath skip relative GSTACK_STATE_ROOT and GSTACK_HOME', () => {
    const tmpHome = freshDir('t119a-home');
    const tmpGstackHome = freshDir('t119a-gstack-home');
    const repo = freshDir('t119a-repo');
    const slug = 'sample-slug';

    // (a) Relative GSTACK_STATE_ROOT + absolute GSTACK_HOME with projects/<slug> present
    const ghProjectDir = join(tmpGstackHome, 'projects', slug);
    mkdirSync(ghProjectDir, { recursive: true });
    const envA: NodeJS.ProcessEnv = {
      HOME: tmpHome,
      GSTACK_STATE_ROOT: 'relative/state-root',
      GSTACK_HOME: tmpGstackHome,
    };
    const expectedA = join(realpathSync(ghProjectDir), 'roadmap-gh', 'staging');
    const rawA = resolveDefaultStagingRawPath(repo, { slug, env: envA });
    const resA = resolveStagingDir(repo, { slug, env: envA });
    expect(rawA).toBe(join(ghProjectDir, 'roadmap-gh', 'staging'));
    expect(resA.ok).toBe(true);
    if (resA.ok) expect(resA.path).toBe(expectedA);

    // (b) Relative GSTACK_HOME alone with $HOME/.gstack/projects/<slug> present
    const homeProjectDir = join(tmpHome, '.gstack', 'projects', slug);
    mkdirSync(homeProjectDir, { recursive: true });
    const envB: NodeJS.ProcessEnv = {
      HOME: tmpHome,
      GSTACK_HOME: 'relative/gstack-home',
    };
    const expectedB = join(realpathSync(homeProjectDir), 'roadmap-gh', 'staging');
    const rawB = resolveDefaultStagingRawPath(repo, { slug, env: envB });
    const resB = resolveStagingDir(repo, { slug, env: envB });
    expect(rawB).toBe(join(homeProjectDir, 'roadmap-gh', 'staging'));
    expect(resB.ok).toBe(true);
    if (resB.ok) expect(resB.path).toBe(expectedB);

    // (c) Both relative with no project directory -> scratch fallback
    const slugMissing = 'missing-slug';
    const envC: NodeJS.ProcessEnv = {
      HOME: tmpHome,
      GSTACK_STATE_ROOT: 'rel/state',
      GSTACK_HOME: 'rel/home',
    };
    const expectedScratchRaw = join(tmpHome, 'scratch', 'gstack-roadmap-gh', slugMissing, 'staging');
    const expectedScratchReal = join(realpathSync(tmpHome), 'scratch', 'gstack-roadmap-gh', slugMissing, 'staging');
    expect(resolveDefaultStagingRawPath(repo, { slug: slugMissing, env: envC })).toBe(expectedScratchRaw);
    const resC = resolveStagingDir(repo, { slug: slugMissing, env: envC });
    expect(resC.ok).toBe(true);
    if (resC.ok) expect(resC.path).toBe(expectedScratchReal);
  });

  test('T1.4 trusted logins: runDoctor normalizes check 8, agrees with check 10, and fetchLiveSnapshot reports all three sources', () => {
    const repo = freshDir('t119a-trusted-repo');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    writeFileSync(join(repo, 'CLAUDE.md'), '<!-- roadmap:plan_backend=mirror -->\n');
    const baseMap: SyncIdMap = {
      schema: ID_MAP_SCHEMA,
      repo: 'example-org/example-repo',
      projectNumber: 1,
      trustedLogins: ['Zeta-Dev', 'Example-Maintainer', 'example-maintainer'],
      items: {},
    };
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(baseMap, null, 2));

    const fake = createFakeGitHub();
    const gitRunner: GitRunner = (args) => {
      if (args.includes('check-ignore')) return { ok: false, exitCode: 1, stdout: '', stderr: '' };
      return { ok: true, exitCode: 0, stdout: 'https://github.com/example-org/example-repo.git\n', stderr: '' };
    };

    // Flag override with mixed-case duplicates
    const docFlag = runDoctor({
      repoRoot: repo,
      ghRunner: fake.ghRunner,
      gitRunner,
      trustedLogins: ['Example-Maintainer', 'example-maintainer'],
    });
    const check8Flag = docFlag.checks.find((c) => c.name === 'trusted-logins');
    const check10Flag = docFlag.checks.find((c) => c.name === 'trusted-viewer');
    expect(check8Flag?.status).toBe('ok');
    expect(check8Flag?.detail).toBe('example-maintainer (--trusted-login)');
    expect(check10Flag?.status).toBe('ok');
    expect(check10Flag?.detail).toContain('(--trusted-login)');

    // ID map with mixed-case duplicates
    const docMap = runDoctor({
      repoRoot: repo,
      ghRunner: fake.ghRunner,
      gitRunner,
    });
    const check8Map = docMap.checks.find((c) => c.name === 'trusted-logins');
    const check10Map = docMap.checks.find((c) => c.name === 'trusted-viewer');
    expect(check8Map?.status).toBe('ok');
    expect(check8Map?.detail).toBe('example-maintainer, zeta-dev (ID map)');
    expect(check10Map?.status).toBe('ok');
    expect(check10Map?.detail).toContain('(id-map)');

    // fetchLiveSnapshot reports all three trustedLoginsSource values
    const snapFlag = fetchLiveSnapshot({
      repoRoot: repo,
      cwd: repo,
      env: process.env,
      ghRunner: fake.ghRunner,
      gitRunner,
      trustedLogins: ['Example-Maintainer'],
    });
    expect(snapFlag.ok).toBe(true);
    if (snapFlag.ok) expect(snapFlag.trustedLoginsSource).toBe('--trusted-login');

    const snapMap = fetchLiveSnapshot({
      repoRoot: repo,
      cwd: repo,
      env: process.env,
      ghRunner: fake.ghRunner,
      gitRunner,
      trustedLogins: [],
    });
    expect(snapMap.ok).toBe(true);
    if (snapMap.ok) expect(snapMap.trustedLoginsSource).toBe('id-map');

    const mapNoTrusted: SyncIdMap = {
      schema: ID_MAP_SCHEMA,
      repo: 'example-org/example-repo',
      projectNumber: 1,
      items: {},
    };
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(mapNoTrusted, null, 2));
    const snapViewer = fetchLiveSnapshot({
      repoRoot: repo,
      cwd: repo,
      env: process.env,
      ghRunner: fake.ghRunner,
      gitRunner,
      trustedLogins: [],
    });
    expect(snapViewer.ok).toBe(true);
    if (snapViewer.ok) expect(snapViewer.trustedLoginsSource).toBe('viewer-default');
  });

  test('T1.2 env threading: runDoctor and buildPlanDiff thread injected env to every gh and git call and FIX hint', () => {
    const repo = freshDir('t119a-env-repo');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'CLAUDE.md'), '<!-- roadmap:plan_backend=mirror -->\n');
    writeFileSync(
      join(repo, 'docs', 'ROADMAP.md'),
      [
        '# Roadmap',
        '',
        '## Current Plan',
        '',
        '### Group 1: Core',
        '',
        '#### Track 1A: Adopted item',
        '_id: wi-aaaaaa_',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(repo, 'docs', 'roadmap-future.md'),
      [
        '# Future',
        '',
        '## Future',
        '',
        '- **Pointer item** — **ID:** wi-bbbbbb — https://github.com/example-org/example-repo/issues/99',
        '',
      ].join('\n'),
    );
    // Map has no repo so detectRepoFromGit runs in both doctor and fetchLiveSnapshot
    const emptyMap: SyncIdMap = {
      schema: ID_MAP_SCHEMA,
      projectNumber: 1,
      trustedLogins: ['example-maintainer'],
      items: {},
    };
    writeFileSync(join(repo, '.gstack', 'roadmap-gh-map.json'), JSON.stringify(emptyMap, null, 2));

    const sentinelEnv: NodeJS.ProcessEnv = { ...process.env, ROADMAP_GH_ENV_SENTINEL: '1' };
    const fake = createFakeGitHub();
    fake.createIssue({
      number: 50,
      title: 'Track 1A: Adopted item',
      body: `${formatWorkItemMarker('wi-aaaaaa')}\nAdopted body`,
      state: 'OPEN',
      authorLogin: 'example-maintainer',
      inProject: false,
    });
    fake.createIssue({
      number: 99,
      title: 'Pointer item',
      body: '<!-- roadmap-dedup:example-org/example-repo:a1b2c3d4e5f6 -->\nPointer body',
      state: 'OPEN',
      authorLogin: 'example-maintainer',
      inProject: false,
    });

    const ghSeenEnvs: Array<{ args: string[]; sentinel: string | undefined }> = [];
    const recordingGhRunner: GhRunner = (args, opts) => {
      ghSeenEnvs.push({ args: [...args], sentinel: opts?.env?.ROADMAP_GH_ENV_SENTINEL });
      return fake.ghRunner(args, opts);
    };
    const gitSeenEnvs: Array<{ args: string[]; sentinel: string | undefined }> = [];
    const recordingGitRunner: GitRunner = (args, _cwd, env) => {
      gitSeenEnvs.push({ args: [...args], sentinel: env?.ROADMAP_GH_ENV_SENTINEL });
      if (args.includes('--show-prefix')) return { ok: true, exitCode: 0, stdout: '\n', stderr: '' };
      if (args.includes('check-ignore')) return { ok: false, exitCode: 1, stdout: '', stderr: '' };
      return { ok: true, exitCode: 0, stdout: 'https://github.com/example-org/example-repo.git\n', stderr: '' };
    };

    const docRes = runDoctor({
      repoRoot: repo,
      env: sentinelEnv,
      ghRunner: recordingGhRunner,
      gitRunner: recordingGitRunner,
    });
    expect(docRes.checks.length).toBeGreaterThan(0);
    expect(ghSeenEnvs.length).toBeGreaterThanOrEqual(3); // --version, auth status, graphql
    expect(gitSeenEnvs.some((c) => c.args.includes('remote'))).toBe(true);
    expect(gitSeenEnvs.some((c) => c.args.includes('check-ignore'))).toBe(true);
    for (const call of ghSeenEnvs) {
      expect(call.sentinel).toBe('1');
    }
    for (const call of gitSeenEnvs) {
      expect(call.sentinel).toBe('1');
    }

    ghSeenEnvs.length = 0;
    gitSeenEnvs.length = 0;
    const planRes = buildPlanDiff({
      repoRoot: repo,
      cwd: repo,
      env: sentinelEnv,
      ghRunner: recordingGhRunner,
      gitRunner: recordingGitRunner,
      trustedLogins: [],
    });
    expect(planRes.ok).toBe(true);
    // Must have reached discovery, verifyFiledPointers, and fetchMappedIssuesByNumber
    const graphqlOps = ghSeenEnvs
      .filter((c) => c.args[0] === 'api' && c.args[1] === 'graphql')
      .map((c) => c.args.find((a) => a.startsWith('query=')) ?? '');
    expect(graphqlOps.some((q) => q.includes('RoadmapGhDiscoveryIssues'))).toBe(true);
    expect(graphqlOps.some((q) => q.includes('RoadmapGhVerifyPointers'))).toBe(true);
    expect(graphqlOps.some((q) => q.includes('RoadmapGhMappedIssues'))).toBe(true);
    expect(gitSeenEnvs.length).toBeGreaterThanOrEqual(2); // fetchLiveSnapshot + pointer verification
    for (const call of ghSeenEnvs) {
      expect(call.sentinel).toBe('1');
    }
    for (const call of gitSeenEnvs) {
      expect(call.sentinel).toBe('1');
    }

    // FIX hint: failing GraphQL read via fetchLiveSnapshot uses injected env rather than process.env
    const failingScopeGh: GhRunner = () => ({
      ok: false,
      exitCode: 1,
      stdout: JSON.stringify({
        errors: [{ type: 'INSUFFICIENT_SCOPES', message: 'Your token has not been granted the required scopes: read:project' }],
      }),
      stderr: '',
    });
    const envWithToken: NodeJS.ProcessEnv = { PATH: process.env.PATH, GH_TOKEN: 'placeholder-token-value' };
    const envWithoutToken: NodeJS.ProcessEnv = { PATH: process.env.PATH };

    const failWithToken = fetchLiveSnapshot({
      repoRoot: repo,
      cwd: repo,
      env: envWithToken,
      ghRunner: failingScopeGh,
      gitRunner: recordingGitRunner,
      trustedLogins: [],
    });
    expect(failWithToken.ok).toBe(false);
    if (!failWithToken.ok) {
      expect(failWithToken.fix).toBe(
        `Check \`gh auth status\` and ensure your account has access to the repository and Project; for scopes, ${readPathScopeFix(envWithToken)}`,
      );
    }

    const failWithoutToken = fetchLiveSnapshot({
      repoRoot: repo,
      cwd: repo,
      env: envWithoutToken,
      ghRunner: failingScopeGh,
      gitRunner: recordingGitRunner,
      trustedLogins: [],
    });
    expect(failWithoutToken.ok).toBe(false);
    if (!failWithoutToken.ok) {
      expect(failWithoutToken.fix).toBe(
        `Check \`gh auth status\` and ensure your account has access to the repository and Project; for scopes, ${readPathScopeFix(envWithoutToken)}`,
      );
    }
  });

  test('T1.3 repo resolver: resolveRepoTarget handles mismatch, case-only match, invalid slug fixes, map source, git fallback, and exact doctor/plan text', async () => {
    const { resolveRepoTarget } = await import('../src/roadmap-gh/gh.ts');
    const repo = freshDir('t119a-repo-resolver');
    let gitEnvSeen: NodeJS.ProcessEnv | undefined;
    const recordingGit: GitRunner = (_args, _cwd, env) => {
      gitEnvSeen = env;
      return { ok: true, exitCode: 0, stdout: 'https://github.com/example-org/example-repo.git\n', stderr: '' };
    };

    // Mismatch
    const mismatch = resolveRepoTarget({
      repoSlug: 'example-org/example-repo',
      mapRepo: 'example-org/other-repo',
      repoRoot: repo,
      gitRunner: recordingGit,
    });
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) {
      expect(mismatch.code).toBe('repo_mismatch');
      expect(mismatch.detail).toBe('--repo "example-org/example-repo" conflicts with ID map repo "example-org/other-repo".');
      expect(mismatch.fix).toBe('Use matching --repo and ID map repo values, or pass a repo-specific --map <path>.');
    }

    // Case-only difference is accepted
    const caseMatch = resolveRepoTarget({
      repoSlug: 'Example-Org/Example-Repo',
      mapRepo: 'example-org/example-repo',
      repoRoot: repo,
      gitRunner: recordingGit,
    });
    expect(caseMatch).toEqual({
      ok: true,
      repo: { owner: 'Example-Org', name: 'Example-Repo', slug: 'Example-Org/Example-Repo' },
      source: 'repo-flag',
    });

    // Invalid slug with default fix and doctor fix
    const badDefault = resolveRepoTarget({ repoSlug: 'bad', repoRoot: repo, gitRunner: recordingGit });
    expect(badDefault).toEqual({
      ok: false,
      code: 'invalid_repo',
      detail: 'Invalid repository slug "bad" (expected owner/repo).',
      fix: 'Pass --repo owner/repo.',
    });
    const badDoctor = resolveRepoTarget({
      repoSlug: 'bad',
      repoRoot: repo,
      gitRunner: recordingGit,
      invalidSlugFix: 'Pass --repo owner/repo with a valid GitHub repository slug.',
    });
    expect(badDoctor).toEqual({
      ok: false,
      code: 'invalid_repo',
      detail: 'Invalid repository slug "bad" (expected owner/repo).',
      fix: 'Pass --repo owner/repo with a valid GitHub repository slug.',
    });

    // Empty-string slug is treated as given, not absent
    let emptySlugGitCalls = 0;
    const emptySlug = resolveRepoTarget({
      repoSlug: '',
      repoRoot: repo,
      gitRunner: (...args) => {
        emptySlugGitCalls++;
        return recordingGit(...args);
      },
    });
    expect(emptySlug).toEqual({
      ok: false,
      code: 'invalid_repo',
      detail: 'Invalid repository slug "" (expected owner/repo).',
      fix: 'Pass --repo owner/repo.',
    });
    expect(emptySlugGitCalls).toBe(0);

    // Map source
    const fromMap = resolveRepoTarget({ mapRepo: 'example-org/map-repo', repoRoot: repo, gitRunner: recordingGit });
    expect(fromMap).toEqual({
      ok: true,
      repo: { owner: 'example-org', name: 'map-repo', slug: 'example-org/map-repo' },
      source: 'id-map',
    });

    // Git fallback threads env
    const customEnv: NodeJS.ProcessEnv = { ROADMAP_GH_ENV_SENTINEL: 'git-fallback' };
    const fromGit = resolveRepoTarget({ repoRoot: repo, gitRunner: recordingGit, env: customEnv });
    expect(fromGit).toEqual({
      ok: true,
      repo: { owner: 'example-org', name: 'example-repo', slug: 'example-org/example-repo' },
      source: 'git-origin',
    });
    expect(gitEnvSeen?.ROADMAP_GH_ENV_SENTINEL).toBe('git-fallback');

    // Exact doctor FIX text and plan stderr for --repo bad remain unchanged
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'CLAUDE.md'), '<!-- roadmap:plan_backend=mirror -->\n');
    writeFileSync(join(repo, 'docs', 'ROADMAP.md'), '# Roadmap\n\n## Current Plan\n');
    const fake = createFakeGitHub();
    const docBad = runDoctor({ repoRoot: repo, repoSlug: 'bad', ghRunner: fake.ghRunner, gitRunner: recordingGit });
    const repoCheck = docBad.checks.find((c) => c.name === 'repo');
    expect(repoCheck?.status).toBe('fail');
    expect(repoCheck?.detail).toBe('Invalid repository slug "bad" (expected owner/repo).');
    expect(repoCheck?.fix).toBe('Pass --repo owner/repo with a valid GitHub repository slug.');

    const planBad = runCli(['plan', '--repo', 'bad', repo], {
      ghRunner: fake.ghRunner,
      gitRunner: recordingGit,
    });
    expect(planBad.exitCode).toBe(2);
    expect(planBad.stderr).toBe('ERROR invalid_repo: Invalid repository slug "bad" (expected owner/repo).\nFIX: Pass --repo owner/repo.\n');

    const planEmpty = runCli(['plan', '--repo', '', repo], {
      ghRunner: fake.ghRunner,
      gitRunner: recordingGit,
    });
    expect(planEmpty.exitCode).toBe(2);
    expect(planEmpty.stderr).toBe(
      'ERROR invalid_usage: Flag --repo requires a non-empty value.\nFIX: Run `roadmap-gh --help` to see flag usage.\n',
    );
  });

  // Value: protects=the resolver's missing-origin diagnostic; fails_when=the resolver drops the code, git detail, or recovery hint; why_new=the existing git fallback fixture succeeds; seam=none; no_claim=live git behavior
  test('T1.3 resolveRepoTarget preserves the complete error when origin lookup fails', async () => {
    const { resolveRepoTarget } = await import('../src/roadmap-gh/gh.ts');
    const repo = '/fixture/repo';
    const gitRunner: GitRunner = () => ({ ok: false, exitCode: 2, stdout: '', stderr: 'origin lookup failed\n' });

    expect(resolveRepoTarget({ repoRoot: repo, gitRunner })).toEqual({
      ok: false,
      code: 'repo_undetected',
      detail: `Could not read git origin remote in ${repo}: origin lookup failed`,
      fix: 'Pass --repo owner/repo explicitly or configure a GitHub `origin` remote.',
    });
  });

  for (const field of ['repo', 'projectNumber'] as const) {
    test(`T2.1 writeIdMap refuses a mismatched ${field} without changing map bytes`, () => {
      const repo = freshDir('t119a-idmap-mismatch');
      mkdirSync(join(repo, '.gstack'));
      const mapPath = join(realpathSync(repo), '.gstack', 'roadmap-gh-map.json');
      const recordedRepo = 'Example-Org/Example-Repo';
      const recordedProject = 1;
      const initialMap = {
        schema: ID_MAP_SCHEMA,
        ...(field === 'repo' ? { repo: recordedRepo } : { projectNumber: recordedProject }),
        trustedLogins: ['example-maintainer'],
        items: {},
      } satisfies SyncIdMap;
      const initialBytes = serializeIdMap(initialMap);
      writeFileSync(mapPath, initialBytes);
      const prepared = prepareIdMapWrite(repo);
      expect(prepared.ok).toBe(true);
      if (!prepared.ok) return;

      const update = {
        repo: field === 'repo' ? 'other-org/other-repo' : recordedRepo,
        projectNumber: field === 'projectNumber' ? 2 : recordedProject,
        trustedLogins: initialMap.trustedLogins,
        items: { 'wi-aaaaaa': { issueNumber: 10, kind: 'track' as const } },
      };
      const mismatch = writeIdMap(prepared.session, update);
      expect(mismatch).toMatchObject({
        ok: false,
        code: 'invalid_update',
        path: mapPath,
        detail: field === 'repo'
          ? `Update repo "${update.repo}" conflicts with recorded ID map repo "${recordedRepo}" in ${mapPath}.`
          : `Update projectNumber ${update.projectNumber} conflicts with recorded ID map projectNumber ${recordedProject} in ${mapPath}.`,
      });
      expect(readFileSync(mapPath, 'utf8')).toBe(initialBytes);
    });
  }

  test('T2.1 writeIdMap preserves stored repo spelling and omitted legacy fields', () => {
    const repo = freshDir('t119a-idmap-mismatch');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    const mapPath = join(repo, '.gstack', 'roadmap-gh-map.json');
    const initialMap: SyncIdMap = {
      schema: ID_MAP_SCHEMA,
      repo: 'Example-Org/Example-Repo',
      projectNumber: 1,
      trustedLogins: ['example-maintainer'],
      items: {},
    };
    const initialBytes = serializeIdMap(initialMap);
    writeFileSync(mapPath, initialBytes);

    const prep1 = prepareIdMapWrite(repo);
    expect(prep1.ok).toBe(true);
    if (!prep1.ok) return;

    // Case-only repo difference succeeds and preserves stored spelling
    const caseOk = writeIdMap(prep1.session, {
      repo: 'example-org/example-repo',
      projectNumber: 1,
      trustedLogins: ['example-maintainer'],
      items: { 'wi-aaaaaa': { issueNumber: 10, kind: 'track' } },
    });
    expect(caseOk.ok).toBe(true);
    if (caseOk.ok) {
      expect(caseOk.session.map.repo).toBe('Example-Org/Example-Repo');
      expect(caseOk.session.map.projectNumber).toBe(1);
    }

    // Legacy map omitting repo and projectNumber succeeds and still omits both
    const legacyRepo = freshDir('t119a-idmap-legacy');
    mkdirSync(join(legacyRepo, '.gstack'), { recursive: true });
    const legacyPath = join(legacyRepo, '.gstack', 'roadmap-gh-map.json');
    writeFileSync(legacyPath, `${JSON.stringify({ schema: ID_MAP_SCHEMA, trustedLogins: ['example-maintainer'], items: {} }, null, 2)}\n`);
    const prepLegacy = prepareIdMapWrite(legacyRepo);
    expect(prepLegacy.ok).toBe(true);
    if (!prepLegacy.ok) return;
    const legacyOk = writeIdMap(prepLegacy.session, {
      repo: 'example-org/example-repo',
      projectNumber: 1,
      trustedLogins: ['example-maintainer'],
      items: { 'wi-bbbbbb': { issueNumber: 11, kind: 'track' } },
    });
    expect(legacyOk.ok).toBe(true);
    if (legacyOk.ok) {
      expect(legacyOk.session.map.repo).toBeUndefined();
      expect(legacyOk.session.map.projectNumber).toBeUndefined();
    }
  });

  test('T2.2 prepareIdMapWrite: preserves unknown-key refusal, symlink refusal, and default/explicit session paths', () => {
    const repo = freshDir('t119a-prep-write');
    mkdirSync(join(repo, '.gstack'), { recursive: true });
    const defaultPath = join(repo, '.gstack', 'roadmap-gh-map.json');
    const mapWithExtras = `${JSON.stringify({
      schema: ID_MAP_SCHEMA,
      extraKey: 123,
      items: { 'wi-aaaaaa': { issueNumber: 1, extraField: true } },
    }, null, 2)}\n`;
    writeFileSync(defaultPath, mapWithExtras);
    const publicRead = readIdMap(repo);
    expect(publicRead).toEqual({
      ok: true,
      exists: true,
      path: defaultPath,
      map: { schema: ID_MAP_SCHEMA, items: { 'wi-aaaaaa': { issueNumber: 1 } } },
      blobId: computeGitBlobId(mapWithExtras),
      bytes: Buffer.from(mapWithExtras),
    });

    const unknownRes = prepareIdMapWrite(repo);
    expect(unknownRes.ok).toBe(false);
    if (!unknownRes.ok) {
      expect(unknownRes.code).toBe('invalid_map');
      const unknownKeys = 'extraKey, items["wi-aaaaaa"].extraField';
      expect(unknownRes.detail).toBe(`${realpathSync(defaultPath)}: unknown key(s) that the writer would drop: ${unknownKeys}`);
      expect(unknownRes.fix).toBe(`Remove the keys the writer would drop (${unknownKeys}) from ${realpathSync(defaultPath)}.`);
    }

    // Valid default session
    writeFileSync(defaultPath, `${JSON.stringify({ schema: ID_MAP_SCHEMA, items: {} }, null, 2)}\n`);
    const defaultOk = prepareIdMapWrite(repo);
    expect(defaultOk.ok).toBe(true);
    if (defaultOk.ok) {
      expect(defaultOk.session.repoRoot).toBe(realpathSync(repo));
      expect(defaultOk.session.parentRealPath).toBe(realpathSync(join(repo, '.gstack')));
    }

    // Explicit symlink refused
    const outsideDir = freshDir('t119a-prep-outside');
    const targetFile = join(outsideDir, 'real-map.json');
    const linkFile = join(outsideDir, 'link-map.json');
    writeFileSync(targetFile, `${JSON.stringify({ schema: ID_MAP_SCHEMA, items: {} }, null, 2)}\n`);
    symlinkSync(targetFile, linkFile);
    const linkRes = prepareIdMapWrite(repo, linkFile);
    expect(linkRes.ok).toBe(false);
    if (!linkRes.ok) {
      expect(linkRes.code).toBe('invalid_map');
      expect(linkRes.detail).toContain('Refusing symlinked or non-regular explicit ID map');
    }

    // Valid explicit session
    const explicitOk = prepareIdMapWrite(repo, targetFile);
    expect(explicitOk.ok).toBe(true);
    if (explicitOk.ok) {
      expect(explicitOk.session.repoRoot).toBe(realpathSync(repo));
      expect(explicitOk.session.parentRealPath).toBe(realpathSync(outsideDir));
    }
  });

  const escapedBlockLiteral = '"""hello \\""" world"""';
  const escapedQuoteLiteral = '"hello \\"world\\""';
  const lexerCases: Array<{
    name: string;
    doc: string;
    expectedError?: string;
    literalTokens?: Array<{ kind: 'number' | 'string'; value: string }>;
  }> = [
    { name: 'comment hiding mutation', doc: '# mutation { x }\nquery { viewer { login } }' },
    {
      name: 'block string with escaped triple quotes',
      doc: `query { f(a: ${escapedBlockLiteral}) }`,
      literalTokens: [{ kind: 'string', value: escapedBlockLiteral }],
    },
    { name: 'unterminated block string', doc: 'query { f(a: """unterminated) }', expectedError: 'Unterminated GraphQL block string literal.' },
    {
      name: 'escaped quote in string',
      doc: `query { f(a: ${escapedQuoteLiteral}) }`,
      literalTokens: [{ kind: 'string', value: escapedQuoteLiteral }],
    },
    { name: 'trailing backslash in string', doc: 'query { f(a: "abc\\', expectedError: 'Unterminated GraphQL string literal.' },
    { name: 'backslash plus LF in string', doc: 'query { f(a: "abc\\\n") }', expectedError: 'Unterminated GraphQL string literal.' },
    { name: 'backslash plus CR in string', doc: 'query { f(a: "abc\\\r") }', expectedError: 'Unterminated GraphQL string literal.' },
    { name: 'raw LF in string', doc: 'query { f(a: "abc\n") }', expectedError: 'Unterminated GraphQL string literal.' },
    { name: 'BOM prefix', doc: '\ufeffquery { viewer { login } }' },
    {
      name: 'numbers with exponents',
      doc: 'query { f(a: -12.34e+5, b: 1E-2) }',
      literalTokens: [{ kind: 'number', value: '-12.34e+5' }, { kind: 'number', value: '1E-2' }],
    },
  ];

  for (const { name, doc, expectedError, literalTokens = [] } of lexerCases) {
    test(`T2.3 shared GraphQL lexer: ${name}`, async () => {
      const readRes = assertReadOnlyGraphQL(doc);
      const mutRes = assertAllowlistedMutationDocument(doc);
      const { lexGraphQL } = await import('../src/roadmap-gh/gh.ts');
      if (expectedError !== undefined) {
        const refused = { ok: false as const, detail: expectedError };
        expect(readRes).toEqual(refused);
        expect(mutRes).toEqual(refused);
        expect(lexGraphQL?.(doc)).toEqual(refused);
        return;
      }

      expect(readRes).toEqual({ ok: true });
      expect(mutRes).toEqual({ ok: false, detail: 'document must start with a single mutation operation' });
      const lexed = lexGraphQL?.(doc);
      expect(lexed?.ok).toBe(true);
      if (lexed?.ok) {
        expect(lexed.tokens.filter((token) => token.kind === 'string' || token.kind === 'number')).toEqual(literalTokens);
      }
    });
  }

  test('T2.3 the mutation allowlist accepts a valid string argument', () => {
    const mutation = 'mutation UpdateTitle { updateIssue(input: {id: "I_Fixture", title: "New title"}) { issue { id } } }';
    expect(assertAllowlistedMutationDocument(mutation)).toEqual({ ok: true, mutationNames: ['updateIssue'] });
  });

  test('T2.3 the read-only document must start with a query token', () => {
    expect(assertReadOnlyGraphQL('1e2 query { viewer { login } }')).toEqual({
      ok: false,
      detail: 'GraphQL document must start with a read-only `query` operation.',
    });
  });

  // Value: protects=read-only rejection before a runner call; fails_when=a top-level subscription reaches the runner or loses its refusal details; why_new=the existing runner fixture checks a mutation; seam=none; no_claim=live GraphQL behavior
  test('T2.3 runGraphQLRead refuses a subscription following a query before invoking gh', () => {
    let called = false;
    const runner: GhRunner = () => {
      called = true;
      return { ok: true, exitCode: 0, stdout: '{}', stderr: '' };
    };
    const doc = 'query FixtureRead { __typename }\nsubscription FixtureEvents { event { id } }';

    const res = runGraphQLRead(runner, doc);
    expect(called).toBe(false);
    expect(res).toEqual({
      ok: false,
      code: 'mutation_refused',
      detail: 'Refusing non-read-only GraphQL operation "subscription".',
      fix: 'bin/roadmap-gh is strictly read-only and only executes GraphQL `query` operations.',
    });
  });

  test('T2.4 error alias: formatRedactedGraphQLError supports pathAlias mutation-root and sendMutationDocument uses it', () => {
    // Mutation root alias on nested path
    const nestedMut = formatRedactedGraphQLError({
      operationName: 'RoadmapGhBatch',
      exitCode: 1,
      pathAlias: 'mutation-root',
      envelope: { errors: [{ type: 'UNPROCESSABLE', path: ['m0', 'issue'], message: 'bad title' }] },
    });
    expect(nestedMut).toContain('path=m0.issue alias=m0');
    expect(nestedMut).not.toContain('alias=issue');

    // Mutation root alias on single-segment path
    const singleMut = formatRedactedGraphQLError({
      operationName: 'RoadmapGhBatch',
      exitCode: 1,
      pathAlias: 'mutation-root',
      envelope: { errors: [{ type: 'UNPROCESSABLE', path: ['m0'], message: 'bad title' }] },
    });
    expect(singleMut).toContain('path=m0 alias=m0');

    // Default read-nested behavior preserved
    const readDefault = formatRedactedGraphQLError({
      operationName: 'RoadmapGhMappedIssues',
      exitCode: 1,
      envelope: { errors: [{ type: 'NOT_FOUND', path: ['repository', 'issue_0'], message: 'not found' }] },
    });
    expect(readDefault).toContain('path=repository.issue_0 alias=issue_0');

    // sendMutationDocument with FIXTURE_NESTED_PAYLOAD_ERROR
    const built = buildMutationDocument([
      { key: 'c1', kind: 'update', input: { id: 'I_Fixture', title: 'New title', body: 'New body' } },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const fake = createFakeGitHub();
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      httpStatus: 200,
      httpStatusText: 'OK',
      headers: { 'x-github-request-id': 'FAKE:NESTED:1' },
      body: FIXTURE_NESTED_PAYLOAD_ERROR,
      stderr: '',
    });
    const nestedRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(nestedRes.evidence.diagnostic).toContain('path=m0.issue alias=m0');
    expect(nestedRes.evidence.diagnostic).not.toContain('alias=issue');

    // sendMutationDocument with FIXTURE_ALIAS_ERROR
    fake.scriptNextMutationResponse({
      mode: 'raw',
      ok: false,
      exitCode: 1,
      httpStatus: 200,
      httpStatusText: 'OK',
      headers: { 'x-github-request-id': 'FAKE:ALIAS:1' },
      body: FIXTURE_ALIAS_ERROR,
      stderr: '',
    });
    const aliasRes = sendMutationDocument(built.document, fake.ghRunner);
    expect(aliasRes.outcomes['c1']?.status).toBe('failed');
    if (aliasRes.outcomes['c1']?.status === 'failed') {
      expect(aliasRes.outcomes['c1'].diagnostic).toContain('path=m0 alias=m0');
    }
  });

  test('T2.4 a malformed response path does not promote a nested field to the alias', () => {
    const diagnostic = formatRedactedGraphQLError({
      operationName: 'RoadmapGhBatch',
      exitCode: 1,
      pathAlias: 'mutation-root',
      envelope: { errors: [{ path: [null, 'issue'] }] },
    });
    expect(diagnostic).toContain('path=issue');
    expect(diagnostic).not.toContain('alias=');
  });

  for (const [reason, data] of [
    ['missing_or_invalid_data', null],
    ['unscoped_graphql_error', { m0: null }],
  ] as const) {
    test(`T2.4 an uncertain batch retains recognized aliases for ${reason}`, () => {
      const built = buildMutationDocument([
        { key: 'c1', kind: 'update', input: { id: 'I_Fixture', title: 'New title' } },
      ]);
      expect(built.ok).toBe(true);
      if (!built.ok) return;
      const fake = createFakeGitHub();
      fake.scriptNextMutationResponse({
        mode: 'raw',
        ok: false,
        exitCode: 1,
        httpStatus: 200,
        httpStatusText: 'OK',
        headers: {},
        body: JSON.stringify({ data, errors: [{ path: ['m0', 'issue'] }, { path: ['updateIssue', 'issue'] }] }),
        stderr: '',
      });
      const uncertain = sendMutationDocument(built.document, fake.ghRunner);
      expect(uncertain.outcomes['c1']).toMatchObject({ status: 'uncertain', reason });
      expect(uncertain.evidence.diagnostic).toContain('path=m0.issue alias=m0');
      expect(uncertain.evidence.diagnostic).toContain('path=updateIssue.issue message=');
      expect(uncertain.evidence.diagnostic).not.toContain('alias=updateIssue');
    });
  }

  test('T3.1 cli.ts: positive-int32 flag parsing and pull staging failure diagnostics stay byte-identical', () => {
    const repo = freshDir('t119a-cli-repo');
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'CLAUDE.md'), '<!-- roadmap:plan_backend=mirror -->\n');
    writeFileSync(join(repo, 'docs', 'ROADMAP.md'), '# Roadmap\n\n## Current Plan\n');
    const fake = createFakeGitHub();

    for (const bad of ['0', '01', '1.5', '2147483648']) {
      const projRes = runCli(['doctor', '--project', bad, repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
      expect(projRes.exitCode).toBe(2);
      expect(projRes.stderr).toBe(
        `ERROR invalid_usage: --project must be a positive 32-bit integer, got "${bad}".\nFIX: Pass a positive integer Project number (e.g. --project 1).\n`,
      );

      const discRes = runCli(['plan', '--discovery-pages', bad, repo], { ghRunner: fake.ghRunner, gitRunner: fake.gitRunner });
      expect(discRes.exitCode).toBe(2);
      expect(discRes.stderr).toBe(
        `ERROR invalid_usage: --discovery-pages must be a positive 32-bit integer, got "${bad}".\nFIX: Pass a positive integer page bound (e.g. --discovery-pages 40).\n`,
      );
    }

    // Acceptance of MAX_GRAPHQL_INT32 (2147483647)
    const maxProjRes = runCli(['doctor', '--project', '2147483647', repo], {
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(maxProjRes.stderr).not.toContain('invalid_usage');

    const maxDiscRes = runCli(['plan', '--discovery-pages', '2147483647', repo], {
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(maxDiscRes.stderr).not.toContain('invalid_usage');

    // Unsafe explicit staging path at validate site
    const unsafeDir = freshDir('t119a-cli-unsafe');
    chmodSync(unsafeDir, 0o777);
    const validateFail = runCli(['pull', '--staging-dir', unsafeDir, repo], {
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(validateFail.exitCode).toBe(2);
    expect(validateFail.stderr).toBe(
      `ERROR unsafe_staging_dir: Staging directory "${realpathSync(unsafeDir)}" is group- or world-writable; pass a private (0700) directory.\nFIX: Pass --staging-dir <path> under directories that only you or root can modify (for example a path in your home directory).\n`,
    );

    // Unsafe staging path at write site (default staging dir made group-writable before pull)
    const writeHome = freshDir('t119a-cli-write-home');
    const writeStaging = join(writeHome, 'scratch', 'gstack-roadmap-gh', 'example-org-example-repo', 'staging');
    mkdirSync(writeStaging, { recursive: true });
    chmodSync(writeStaging, 0o777);
    const writeFail = runCli(['pull', repo], {
      env: { HOME: writeHome },
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(writeFail.exitCode).toBe(2);
    expect(writeFail.stderr).toBe(
      `ERROR unsafe_staging_dir: Staging directory "${realpathSync(writeStaging)}" is group- or world-writable; pass a private (0700) directory.\nFIX: Pass --staging-dir <path> under directories that only you or root can modify (for example a path in your home directory).\n`,
    );

    const staging = realpathSync(freshDir('t119a-cli-non-file-target'));
    mkdirSync(join(staging, 'snapshot.json'));
    const invalidTarget = runCli(['pull', '--staging-dir', staging, repo], {
      ghRunner: fake.ghRunner,
      gitRunner: fake.gitRunner,
    });
    expect(invalidTarget.exitCode).toBe(2);
    expect(invalidTarget.stderr).toBe(
      `ERROR staging_write_failed: Failed to write staging files in ${staging}: Refusing non-regular or symlinked staging target "${join(staging, 'snapshot.json')}".\nFIX: Ensure the staging directory is writable and outside the repository work tree.\n`,
    );
    expect(existsSync(join(staging, 'ROADMAP.md'))).toBe(false);
  });

  test('T3.2 model.ts: loadFilesPlan emits POSIX repo-relative input paths for root and docs/ roadmaps', () => {
    const rootRepo = freshDir('t119a-model-root');
    writeFileSync(join(rootRepo, 'ROADMAP.md'), '# Roadmap\n\n## Current Plan\n');
    const rootRes = loadFilesPlan(rootRepo);
    expect(rootRes.ok).toBe(true);
    if (rootRes.ok) {
      expect(rootRes.plan.inputs?.map((i) => i.path)).toEqual(['ROADMAP.md']);
    }

    const docsRepo = freshDir('t119a-model-docs');
    mkdirSync(join(docsRepo, 'docs'), { recursive: true });
    writeFileSync(join(docsRepo, 'docs', 'ROADMAP.md'), '# Roadmap\n\n## Current Plan\n');
    writeFileSync(join(docsRepo, 'docs', 'roadmap-future.md'), '# Future\n');
    const docsRes = loadFilesPlan(docsRepo);
    expect(docsRes.ok).toBe(true);
    if (docsRes.ok) {
      expect(docsRes.plan.inputs?.map((i) => i.path)).toEqual(['docs/ROADMAP.md', 'docs/roadmap-future.md']);
    }
  });

  test('T3.3 model.ts staging checks: exact error messages and chmod/sticky behavior are preserved', () => {
    const base = freshDir('t119a-staging-checks');
    const payload: Omit<RemotePlanSnapshot, 'fingerprint'> = {
      schema: SNAPSHOT_SCHEMA,
      repo: 'example-org/example-repo',
      project: null,
      groupOptions: [],
      trustedLogins: ['example-maintainer'],
      members: [],
      excluded: { unmapped: [], untrustedAuthor: [], missingFromGitHub: [] },
      markerMismatches: [],
    };
    const snap: RemotePlanSnapshot = { ...payload, fingerprint: computeSnapshotFingerprint(payload) };

    // 1. Symlinked leaf (not a regular directory)
    const realLeaf = join(base, 'real-leaf');
    mkdirSync(realLeaf, { mode: 0o700 });
    const symlinkLeaf = join(base, 'link-leaf');
    symlinkSync(realLeaf, symlinkLeaf);
    expect(() => assertSafeStagingPath(symlinkLeaf)).toThrow(
      new UnsafeStagingDirError(`Staging path "${join(realpathSync(base), 'link-leaf')}" is not a regular directory.`),
    );

    // 2. Existing group-writable leaf
    const writableLeaf = join(base, 'writable-leaf');
    mkdirSync(writableLeaf);
    chmodSync(writableLeaf, 0o770);
    expect(() => assertSafeStagingPath(writableLeaf)).toThrow(
      new UnsafeStagingDirError(
        `Staging directory "${realpathSync(writableLeaf)}" is group- or world-writable; pass a private (0700) directory.`,
      ),
    );

    // 3. Group-writable ancestor without sticky bit (names ancestor)
    const badAncestor = join(base, 'bad-ancestor');
    mkdirSync(badAncestor);
    chmodSync(badAncestor, 0o770);
    const underBadAncestor = join(badAncestor, 'child', 'staging');
    expect(() => assertSafeStagingPath(underBadAncestor)).toThrow(
      new UnsafeStagingDirError(
        `Staging directory "${underBadAncestor}" has group- or world-writable ancestor "${realpathSync(badAncestor)}" without sticky bit.`,
      ),
    );

    // 4. Allowed sticky ancestor + writable created leaf chmodded to 0700
    const stickyAncestor = join(base, 'sticky-ancestor');
    mkdirSync(stickyAncestor);
    chmodSync(stickyAncestor, 0o1777);
    const createdLeaf = join(stickyAncestor, 'nested', 'staging');
    let perturbedMode = false;
    const res = writeStagingFiles(createdLeaf, snap, {
      verifyContainment: () => {
        if (existsSync(createdLeaf)) {
          chmodSync(createdLeaf, 0o770);
          perturbedMode = true;
        }
      },
    });
    expect(perturbedMode).toBe(true);
    expect(JSON.parse(readFileSync(res.snapshotPath, 'utf8'))).toEqual(snap);
    expect(existsSync(res.roadmapPath)).toBe(true);
    expect(lstatSync(createdLeaf).mode & 0o777).toBe(0o700);
  });

  test('T3.4 model.ts canon: canonicalJson preserves code-unit key order (including integer-like keys) and nullifies undefined array elements', () => {
    expect(canonicalJson({ '10': 1, '2': 2, b: [undefined], a: { d: 1, c: 2 } })).toBe(
      '{"10":1,"2":2,"a":{"c":2,"d":1},"b":[null]}',
    );
  });
});
