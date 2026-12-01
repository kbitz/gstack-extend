/**
 * cli.ts — read-only CLI for `bin/roadmap-gh` (`pull`, `plan`, `doctor`).
 *
 * Exit codes:
 *   0 — success (including valid `plan` with `STATUS: in-sync | changes`, or healthy/warn `doctor`)
 *   1 — failing `doctor` check (or Bun prerequisite refusal from the shell wrapper)
 *   2 — usage, config, auth, or GitHub API refusal (`ERROR <code>:` + `FIX:` on stderr)
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_ID_MAP_REL,
  ID_MAP_SCHEMA,
  isValidGitHubLogin,
  MAX_GRAPHQL_INT32,
  planBackendForRepo,
  readIdMap,
  resolveStagingDir,
} from './config.ts';
import { DOCTOR_SCHEMA, formatDoctorText, runDoctor } from './doctor.ts';
import {
  defaultGhRunner,
  defaultGitRunner,
  detectRepoFromGit,
  fetchRemotePlanState,
  parseRepoSlug,
  type GhRunner,
  type GitRunner,
} from './gh.ts';
import {
  computePlanDiff,
  computeSnapshotFingerprint,
  filterPlanMembers,
  loadFilesPlan,
  PLAN_SCHEMA,
  SNAPSHOT_SCHEMA,
  writeStagingFiles,
  type PlanDiff,
  type RemotePlanSnapshot,
} from './model.ts';

export const READ_ONLY_SUBCOMMANDS = ['pull', 'plan', 'doctor'] as const;

export function helpText(): string {
  return `Usage: roadmap-gh <pull|plan|doctor> [options] [repo-path]

Read-only GitHub Issues + Project v2 inspection for gstack-extend roadmaps.
Never mutates GitHub Issues/Projects, never dirties the repository work tree,
and never reads token or credential files directly (all GitHub reads use \`gh\`).

Subcommands:
  pull      Fetch mapped, trusted issues and Project fields into an external
            staging directory (writes snapshot.json and staged ROADMAP.md).
  plan      Compute the minimal diff from the local files plan against the
            remote GitHub snapshot (leaves GitHub due-date fields untouched).
  doctor    Verify plan_backend config, gh CLI/auth, repo, single Project v2,
            required Group/Seq fields, ID map, and trusted logins.

Options:
  --repo <owner/repo>         Override GitHub repository slug (default: ID map or git origin)
  --project <number>          Select GitHub Project v2 number (default: ID map or unique linked Project)
  --map <path>                Path to sync ID map (default: ${DEFAULT_ID_MAP_REL})
  --trusted-login <login>     Trusted GitHub author login (repeatable; default: ID map or gh viewer)
  --staging-dir <path>        External staging directory for \`pull\` (refuses paths inside repo)
  --from-snapshot <path>      Replay \`plan\` against a saved ${SNAPSHOT_SCHEMA} JSON file (no gh call)
  --json                      Emit machine-readable JSON output
  -h, --help                  Print this help text and exit 0

Schemas:
  ID map:    ${ID_MAP_SCHEMA}
  Snapshot:  ${SNAPSHOT_SCHEMA}
  Plan diff: ${PLAN_SCHEMA}
  Doctor:    ${DOCTOR_SCHEMA}

Exit codes:
  0  Success (including valid \`plan\` output with STATUS: in-sync | changes, or healthy \`doctor\`)
  1  Failing \`doctor\` check (or Bun prerequisite refusal from bin/roadmap-gh)
  2  Usage, configuration, authentication, or GitHub API refusal (ERROR <code>: and FIX: on stderr)
`;
}

type ParsedArgs = {
  help: boolean;
  subcommand: string | null;
  repoSlug?: string;
  projectNumber?: number;
  mapPath?: string;
  trustedLogins: string[];
  stagingDir?: string;
  fromSnapshot?: string;
  json: boolean;
  repoRoot: string;
};

type ParseArgsResult =
  | { ok: true; args: ParsedArgs }
  | { ok: false; code: string; detail: string; fix: string };

function parseCliArgs(argv: string[], cwd: string): ParseArgsResult {
  let help = false;
  let subcommand: string | null = null;
  let repoSlug: string | undefined;
  let projectNumber: number | undefined;
  let mapPath: string | undefined;
  const trustedLogins: string[] = [];
  let stagingDir: string | undefined;
  let fromSnapshot: string | undefined;
  let json = false;
  const positionals: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (
      arg === '--repo' ||
      arg === '--project' ||
      arg === '--map' ||
      arg === '--trusted-login' ||
      arg === '--staging-dir' ||
      arg === '--from-snapshot'
    ) {
      const value = argv[i + 1];
      if (value === undefined || value.trim() === '' || value.startsWith('-')) {
        return {
          ok: false,
          code: 'invalid_usage',
          detail: `Flag ${arg} requires a non-empty value.`,
          fix: 'Run `roadmap-gh --help` to see flag usage.',
        };
      }
      i++;
      if (arg === '--repo') repoSlug = value;
      else if (arg === '--project') {
        const n = Number(value);
        if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(n) || n > MAX_GRAPHQL_INT32) {
          return {
            ok: false,
            code: 'invalid_usage',
            detail: `--project must be a positive 32-bit integer, got "${value}".`,
            fix: 'Pass a positive integer Project number (e.g. --project 1).',
          };
        }
        projectNumber = n;
      } else if (arg === '--map') mapPath = value;
      else if (arg === '--trusted-login') {
        if (!isValidGitHubLogin(value)) {
          return {
            ok: false,
            code: 'invalid_usage',
            detail: `Invalid --trusted-login "${value}" (expected ASCII GitHub login without @).`,
            fix: 'Pass a GitHub login without a leading @ (e.g. --trusted-login example-maintainer).',
          };
        }
        trustedLogins.push(value);
      } else if (arg === '--staging-dir') stagingDir = value;
      else if (arg === '--from-snapshot') fromSnapshot = value;
      continue;
    }
    if (arg.startsWith('-')) {
      return {
        ok: false,
        code: 'invalid_usage',
        detail: `Unknown flag "${arg}".`,
        fix: 'Run `roadmap-gh --help` for supported options.',
      };
    }
    if (subcommand === null) {
      subcommand = arg;
    } else {
      positionals.push(arg);
    }
  }

  if (help) {
    return {
      ok: true,
      args: {
        help: true,
        subcommand,
        trustedLogins,
        json,
        repoRoot: cwd,
      },
    };
  }

  if (subcommand === null) {
    return {
      ok: false,
      code: 'invalid_usage',
      detail: 'Missing subcommand (expected pull, plan, or doctor).',
      fix: 'Run `roadmap-gh --help` for usage.',
    };
  }

  if (!(READ_ONLY_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return {
      ok: false,
      code: 'unsupported_subcommand',
      detail: `Unsupported subcommand "${subcommand}".`,
      fix: 'bin/roadmap-gh is read-only and supports only `pull`, `plan`, and `doctor` (write commands such as `apply` and `migrate` are not supported here).',
    };
  }

  if (positionals.length > 1) {
    return {
      ok: false,
      code: 'invalid_usage',
      detail: `Unexpected extra positional argument(s): ${positionals.slice(1).join(', ')}.`,
      fix: 'Pass at most one repository path after the subcommand.',
    };
  }

  if (fromSnapshot !== undefined && subcommand !== 'plan') {
    return {
      ok: false,
      code: 'invalid_usage',
      detail: `Flag --from-snapshot is only valid with the \`plan\` subcommand (not \`${subcommand}\`).`,
      fix: 'Remove --from-snapshot or use `roadmap-gh plan --from-snapshot <path>`.',
    };
  }

  if (stagingDir !== undefined && subcommand !== 'pull') {
    return {
      ok: false,
      code: 'invalid_usage',
      detail: `Flag --staging-dir is only valid with the \`pull\` subcommand (not \`${subcommand}\`).`,
      fix: 'Remove --staging-dir or use `roadmap-gh pull --staging-dir <path>`.',
    };
  }

  if (fromSnapshot !== undefined && mapPath !== undefined) {
    return {
      ok: false,
      code: 'invalid_usage',
      detail: 'Flag --map cannot be combined with --from-snapshot.',
      fix: 'Omit --map when replaying a saved snapshot, or omit --from-snapshot to fetch live with --map.',
    };
  }

  return {
    ok: true,
    args: {
      help: false,
      subcommand,
      repoSlug,
      projectNumber,
      mapPath,
      trustedLogins,
      stagingDir,
      fromSnapshot,
      json,
      repoRoot: positionals[0] ? resolve(cwd, positionals[0]!) : cwd,
    },
  };
}

function formatError(code: string, detail: string, fix: string): string {
  return `ERROR ${code}: ${detail}\nFIX: ${fix}\n`;
}

function formatPlanText(diff: PlanDiff): string {
  const lines: string[] = [
    `PLAN repo=${diff.repo}${diff.projectNumber !== null ? ` project=#${diff.projectNumber}` : ''} operations=${diff.totalOperations}`,
    `DUE_DATE_POLICY: untouched${diff.dueDateFieldsUntouched.length > 0 ? ` (${diff.dueDateFieldsUntouched.join(', ')})` : ''}`,
    `EXCLUDED: unmapped=${diff.excludedSummary.unmapped} untrusted_author=${diff.excludedSummary.untrustedAuthor} missing_from_github=${diff.excludedSummary.missingFromGitHub}`,
  ];

  if (diff.operations.groupFieldOptions.changed) {
    const summary = diff.operations.groupFieldOptions.options
      .map((o) => `${o.action}:${o.name}`)
      .join(', ');
    lines.push(`GROUP_OPTIONS: ${diff.operations.groupFieldOptions.reordered ? 'reorder/update' : 'update'} [${summary}]`);
  }
  for (const op of diff.operations.issuesCreate) {
    lines.push(`CREATE ${op.workItemId} (${op.trackId}): ${op.title} [group=${op.group ?? 'none'}, seq=${op.seq ?? 'none'}]`);
  }
  for (const op of diff.operations.issuesUpdate) {
    const reasons = [
      ...(op.titleChanged ? ['title'] : []),
      ...(op.markerFixNeeded ? ['marker'] : []),
    ].join('+');
    lines.push(`UPDATE #${op.issueNumber} (${op.workItemId}): ${reasons} -> ${op.desiredTitle}`);
  }
  for (const op of diff.operations.issuesReopen) {
    lines.push(`REOPEN #${op.issueNumber} (${op.workItemId}): ${op.title}`);
  }
  for (const op of diff.operations.issuesClose) {
    lines.push(`CLOSE #${op.issueNumber} (${op.workItemId}): ${op.title}`);
  }
  for (const op of diff.operations.projectItemsAdd) {
    lines.push(`PROJECT_ADD #${op.issueNumber} (${op.workItemId})`);
  }
  for (const op of diff.operations.fieldUpdates) {
    const parts: string[] = [];
    if (op.group) parts.push(`group=${op.group.from ?? 'none'}->${op.group.to ?? 'none'}`);
    if (op.seq) parts.push(`seq=${op.seq.from ?? 'none'}->${op.seq.to ?? 'none'}`);
    lines.push(`FIELD_UPDATE #${op.issueNumber} (${op.workItemId}): ${parts.join(', ')}`);
  }
  for (const op of diff.operations.blockedByAdd) {
    lines.push(`BLOCKED_BY_ADD #${op.issueNumber} (${op.workItemId}) <- ${op.blockerWorkItemId}`);
  }
  for (const op of diff.operations.blockedByRemove) {
    lines.push(`BLOCKED_BY_REMOVE #${op.issueNumber} (${op.workItemId}) -/-> ${op.blockerWorkItemId}`);
  }

  lines.push(`STATUS: ${diff.status}`);
  return `${lines.join('\n')}\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function loadSnapshotFromFile(
  path: string,
  expected?: { repoSlug?: string; projectNumber?: number; trustedLogins?: string[] },
): { ok: true; snapshot: RemotePlanSnapshot } | { ok: false; code: string; detail: string; fix: string } {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (error) {
    return {
      ok: false,
      code: 'invalid_snapshot',
      detail: `Unable to read snapshot file ${path}: ${error instanceof Error ? error.message : String(error)}`,
      fix: 'Pass a readable JSON file written by `roadmap-gh pull` via --from-snapshot <path>.',
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      ok: false,
      code: 'invalid_snapshot',
      detail: `Malformed JSON in snapshot file ${path}: ${error instanceof Error ? error.message : String(error)}`,
      fix: 'Regenerate the snapshot with `roadmap-gh pull`.',
    };
  }

  const invalid = (detail: string) => ({
    ok: false as const,
    code: 'invalid_snapshot',
    detail: `Snapshot ${path}: ${detail}`,
    fix: 'Regenerate the snapshot with `roadmap-gh pull`.',
  });

  if (!isRecord(parsed) || parsed.schema !== SNAPSHOT_SCHEMA) {
    return invalid(`does not have schema "${SNAPSHOT_SCHEMA}".`);
  }
  if (typeof parsed.repo !== 'string' || parsed.repo.trim() === '') {
    return invalid('missing or invalid `repo` string.');
  }
  if (parsed.project !== null) {
    if (
      !isRecord(parsed.project) ||
      typeof parsed.project.id !== 'string' ||
      typeof parsed.project.number !== 'number' ||
      !Number.isInteger(parsed.project.number) ||
      typeof parsed.project.title !== 'string' ||
      typeof parsed.project.url !== 'string' ||
      !Array.isArray(parsed.project.dueDateFieldsUntouched) ||
      !parsed.project.dueDateFieldsUntouched.every((f) => typeof f === 'string')
    ) {
      return invalid('invalid `project` metadata.');
    }
  }
  if (
    !Array.isArray(parsed.trustedLogins) ||
    parsed.trustedLogins.length === 0 ||
    !parsed.trustedLogins.every((l) => typeof l === 'string' && isValidGitHubLogin(l))
  ) {
    return invalid('missing, empty, or invalid `trustedLogins` array.');
  }
  const trustedSet = new Set(parsed.trustedLogins.map((l) => l.trim().toLowerCase()));

  if (
    !Array.isArray(parsed.groupOptions) ||
    !parsed.groupOptions.every((o) => isRecord(o) && typeof o.id === 'string' && typeof o.name === 'string')
  ) {
    return invalid('missing or invalid `groupOptions` array.');
  }
  if (!Array.isArray(parsed.members)) {
    return invalid('missing or invalid `members` array.');
  }
  for (let i = 0; i < parsed.members.length; i++) {
    const m = parsed.members[i];
    if (
      !isRecord(m) ||
      typeof m.workItemId !== 'string' ||
      typeof m.issueNumber !== 'number' ||
      !Number.isInteger(m.issueNumber) ||
      typeof m.issueNodeId !== 'string' ||
      typeof m.title !== 'string' ||
      typeof m.state !== 'string' ||
      typeof m.authorLogin !== 'string' ||
      typeof m.inProject !== 'boolean' ||
      typeof m.markerValid !== 'boolean' ||
      !Array.isArray(m.blockedByWorkItemIds) ||
      !m.blockedByWorkItemIds.every((id) => typeof id === 'string') ||
      !Array.isArray(m.blockedByIssueNumbers) ||
      !m.blockedByIssueNumbers.every((n) => typeof n === 'number')
    ) {
      return invalid(`invalid member entry at index ${i}.`);
    }
    if (!trustedSet.has(m.authorLogin.trim().toLowerCase())) {
      return invalid(`member ${m.workItemId} (#${m.issueNumber}) author "${m.authorLogin}" is not in snapshot trustedLogins.`);
    }
  }
  if (
    !isRecord(parsed.excluded) ||
    !Array.isArray(parsed.excluded.unmapped) ||
    !parsed.excluded.unmapped.every((e) => isRecord(e) && typeof e.issueNumber === 'number') ||
    !Array.isArray(parsed.excluded.untrustedAuthor) ||
    !parsed.excluded.untrustedAuthor.every((e) => isRecord(e) && typeof e.workItemId === 'string' && typeof e.issueNumber === 'number') ||
    !Array.isArray(parsed.excluded.missingFromGitHub) ||
    !parsed.excluded.missingFromGitHub.every((e) => isRecord(e) && typeof e.workItemId === 'string' && typeof e.issueNumber === 'number') ||
    (parsed.excluded.nodeIdMismatch !== undefined &&
      (!Array.isArray(parsed.excluded.nodeIdMismatch) ||
        !parsed.excluded.nodeIdMismatch.every(
          (e) => isRecord(e) && typeof e.workItemId === 'string' && typeof e.issueNumber === 'number',
        )))
  ) {
    return invalid('missing or invalid `excluded` summary.');
  }
  if (
    !Array.isArray(parsed.markerMismatches) ||
    !parsed.markerMismatches.every((e) => isRecord(e) && typeof e.workItemId === 'string' && typeof e.issueNumber === 'number')
  ) {
    return invalid('missing or invalid `markerMismatches` array.');
  }
  if (typeof parsed.fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(parsed.fingerprint)) {
    return invalid('missing or invalid SHA-256 `fingerprint`.');
  }

  // Strip optional top-level `staging` wrapper if user piped `pull --json` directly.
  const { fingerprint: recordedFingerprint, staging: _staging, ...payloadWithoutFingerprint } = parsed as Record<string, unknown>;
  const snapshot = {
    ...(payloadWithoutFingerprint as Omit<RemotePlanSnapshot, 'fingerprint'>),
    fingerprint: recordedFingerprint as string,
  } as RemotePlanSnapshot;
  const expectedFingerprint = computeSnapshotFingerprint(payloadWithoutFingerprint as Omit<RemotePlanSnapshot, 'fingerprint'>);
  if (recordedFingerprint !== expectedFingerprint) {
    return invalid(`fingerprint mismatch (recorded ${recordedFingerprint}, computed ${expectedFingerprint}).`);
  }

  if (expected?.repoSlug && snapshot.repo.toLowerCase() !== expected.repoSlug.toLowerCase()) {
    return invalid(`snapshot repo "${snapshot.repo}" does not match requested --repo "${expected.repoSlug}".`);
  }
  if (expected?.projectNumber !== undefined && snapshot.project?.number !== expected.projectNumber) {
    return invalid(`snapshot project #${snapshot.project?.number ?? 'none'} does not match requested --project ${expected.projectNumber}.`);
  }
  if (expected?.trustedLogins && expected.trustedLogins.length > 0) {
    const reqSorted = [...new Set(expected.trustedLogins.map((l) => l.trim().toLowerCase()))].sort();
    const snapSorted = [...new Set(snapshot.trustedLogins.map((l) => l.trim().toLowerCase()))].sort();
    if (reqSorted.length !== snapSorted.length || reqSorted.some((l, i) => l !== snapSorted[i])) {
      return invalid(`snapshot trustedLogins [${snapSorted.join(', ')}] do not match requested --trusted-login [${reqSorted.join(', ')}].`);
    }
  }

  return { ok: true, snapshot };
}

export type CliDeps = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  ghRunner?: GhRunner;
  gitRunner?: GitRunner;
};

export type CliResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

export function runCli(argv: string[], deps: CliDeps = {}): CliResult {
  const cwd = deps.cwd ?? process.cwd();
  const env = deps.env ?? process.env;
  const ghRunner = deps.ghRunner ?? defaultGhRunner;
  const gitRunner = deps.gitRunner ?? defaultGitRunner;

  const parsed = parseCliArgs(argv, cwd);
  if (!parsed.ok) {
    return { exitCode: 2, stdout: '', stderr: formatError(parsed.code, parsed.detail, parsed.fix) };
  }
  const args = parsed.args;

  if (args.help) {
    return { exitCode: 0, stdout: helpText(), stderr: '' };
  }

  if (args.subcommand === 'doctor') {
    const report = runDoctor({
      repoRoot: args.repoRoot,
      cwd,
      repoSlug: args.repoSlug,
      projectNumber: args.projectNumber,
      mapPath: args.mapPath,
      trustedLogins: args.trustedLogins,
      ghRunner,
      gitRunner,
    });
    const stdout = args.json ? `${JSON.stringify(report, null, 2)}\n` : formatDoctorText(report);
    return { exitCode: report.status === 'fail' ? 1 : 0, stdout, stderr: '' };
  }

  // Validate plan_backend marker in CLAUDE.md (fails closed on malformed/conflicting markers).
  const backendRes = planBackendForRepo(args.repoRoot);
  if (!backendRes.ok) {
    return { exitCode: 2, stdout: '', stderr: formatError(backendRes.code, backendRes.detail, backendRes.fix) };
  }

  const fetchSnapshotLive = (): { ok: true; snapshot: RemotePlanSnapshot } | { ok: false; code: string; detail: string; fix: string } => {
    const idMapRes = readIdMap(args.repoRoot, args.mapPath, { cwd });
    if (!idMapRes.ok) {
      return { ok: false, code: idMapRes.code, detail: idMapRes.detail, fix: idMapRes.fix };
    }

    if (
      args.repoSlug !== undefined &&
      idMapRes.map.repo !== undefined &&
      args.repoSlug.toLowerCase() !== idMapRes.map.repo.toLowerCase()
    ) {
      return {
        ok: false,
        code: 'repo_mismatch',
        detail: `--repo "${args.repoSlug}" conflicts with ID map repo "${idMapRes.map.repo}".`,
        fix: 'Use matching --repo and ID map repo values, or pass a repo-specific --map <path>.',
      };
    }

    const slugCandidate = args.repoSlug ?? idMapRes.map.repo;
    let repoRef = slugCandidate ? parseRepoSlug(slugCandidate) : null;
    if (slugCandidate && repoRef === null) {
      return {
        ok: false,
        code: 'invalid_repo',
        detail: `Invalid repository slug "${slugCandidate}" (expected owner/repo).`,
        fix: 'Pass --repo owner/repo.',
      };
    }
    if (repoRef === null) {
      const detected = detectRepoFromGit(args.repoRoot, gitRunner);
      if (!detected.ok) {
        return { ok: false, code: detected.code, detail: detected.detail, fix: detected.fix };
      }
      repoRef = detected.repo;
    }

    const mappedIssueNumbers = Object.values(idMapRes.map.items).map((item) => item.issueNumber);
    const remoteRes = fetchRemotePlanState(ghRunner, {
      owner: repoRef.owner,
      name: repoRef.name,
      projectNumber: args.projectNumber ?? idMapRes.map.projectNumber,
      mappedIssueNumbers,
    });
    if (!remoteRes.ok) {
      return { ok: false, code: remoteRes.code, detail: remoteRes.detail, fix: remoteRes.fix };
    }

    if (remoteRes.state.selectedProject === null) {
      if (remoteRes.state.truncatedProjects === true) {
        return {
          ok: false,
          code: 'incomplete_project_read',
          detail: `Repository ${repoRef.slug} has more than ${remoteRes.state.projects.length} linked GitHub Projects (truncated); cannot auto-select uniquely.`,
          fix: 'Pass --project <number> or set projectNumber in .gstack/roadmap-gh-map.json.',
        };
      }
      if (remoteRes.state.projects.length === 0) {
        return {
          ok: false,
          code: 'project_not_found',
          detail: `No GitHub Project v2 linked to ${repoRef.slug}.`,
          fix: 'Link one GitHub Project v2 to the repository or pass --project <number>.',
        };
      }
      return {
        ok: false,
        code: 'ambiguous_project',
        detail: `Found ${remoteRes.state.projects.length} GitHub Projects linked to ${repoRef.slug}; cannot select one automatically.`,
        fix: 'Pass --project <number> or set projectNumber in .gstack/roadmap-gh-map.json.',
      };
    }

    if (remoteRes.state.truncatedFields === true) {
      return {
        ok: false,
        code: 'incomplete_project_read',
        detail: `Project #${remoteRes.state.selectedProject.number} has more than 50 fields (truncated); cannot verify Group, Seq, and due-date fields safely.`,
        fix: 'Reduce Project fields to <= 50 so all custom and due-date fields fit in the metadata read.',
      };
    }

    const missingFields: string[] = [];
    if (remoteRes.state.selectedProject.groupField === null) missingFields.push('Group (SINGLE_SELECT)');
    if (remoteRes.state.selectedProject.seqField === null) missingFields.push('Seq (NUMBER)');
    if (missingFields.length > 0) {
      return {
        ok: false,
        code: 'missing_project_fields',
        detail: `Project #${remoteRes.state.selectedProject.number} is missing required field(s): ${missingFields.join(', ')}.`,
        fix: 'Create a single-select `Group` field and a numeric `Seq` field on the Project.',
      };
    }

    if (
      remoteRes.state.truncatedPagination ||
      remoteRes.state.truncatedFieldValues ||
      remoteRes.state.truncatedBlockedBy
    ) {
      const reason = remoteRes.state.truncatedPagination
        ? `Project #${remoteRes.state.selectedProject.number} items exceeded the 50-page read limit or returned an incomplete pagination cursor`
        : remoteRes.state.truncatedFieldValues
          ? `Project #${remoteRes.state.selectedProject.number} item fieldValues exceeded the per-item page limit without returning Group/Seq`
          : `Project #${remoteRes.state.selectedProject.number} issue blockedBy dependencies exceeded the 50-item page limit`;
      return {
        ok: false,
        code: 'incomplete_project_read',
        detail: `Incomplete GitHub Project read: ${reason}.`,
        fix: 'Archive closed items or reduce Project field/blocker counts so all active plan items fit within pagination bounds.',
      };
    }

    const filtered = filterPlanMembers(remoteRes.state, idMapRes.map, args.trustedLogins);
    if (!filtered.ok) {
      return { ok: false, code: filtered.code, detail: filtered.detail, fix: filtered.fix };
    }
    return { ok: true, snapshot: filtered.snapshot };
  };

  if (args.subcommand === 'pull') {
    const preStagingRes = resolveStagingDir(args.repoRoot, {
      stagingDir: args.stagingDir !== undefined ? resolve(cwd, args.stagingDir) : undefined,
      env,
    });
    if (!preStagingRes.ok) {
      return { exitCode: 2, stdout: '', stderr: formatError(preStagingRes.code, preStagingRes.detail, preStagingRes.fix) };
    }

    const snapRes = fetchSnapshotLive();
    if (!snapRes.ok) {
      return { exitCode: 2, stdout: '', stderr: formatError(snapRes.code, snapRes.detail, snapRes.fix) };
    }

    // Re-resolve staging directory using the canonical repo slug (owner-repo) and
    // re-verify containment after the network fetch to prevent symlink-swap races.
    const repoSlugKey = snapRes.snapshot.repo.replace('/', '-');
    const resolveAndVerifyStaging = () =>
      resolveStagingDir(args.repoRoot, {
        stagingDir: args.stagingDir !== undefined ? resolve(cwd, args.stagingDir) : undefined,
        slug: repoSlugKey,
        env,
      });
    const stagingRes = resolveAndVerifyStaging();
    if (!stagingRes.ok) {
      return { exitCode: 2, stdout: '', stderr: formatError(stagingRes.code, stagingRes.detail, stagingRes.fix) };
    }

    let written: ReturnType<typeof writeStagingFiles>;
    try {
      written = writeStagingFiles(stagingRes.path, snapRes.snapshot, {
        verifyContainment: () => {
          const check = resolveAndVerifyStaging();
          if (!check.ok) {
            throw new Error(check.detail);
          }
        },
      });
    } catch (error) {
      return {
        exitCode: 2,
        stdout: '',
        stderr: formatError(
          'staging_write_failed',
          `Failed to write staging files in ${stagingRes.path}: ${error instanceof Error ? error.message : String(error)}`,
          'Ensure the staging directory is writable and outside the repository work tree.',
        ),
      };
    }
    if (args.json) {
      return {
        exitCode: 0,
        stdout: `${JSON.stringify({ ...snapRes.snapshot, staging: written }, null, 2)}\n`,
        stderr: '',
      };
    }

    const lines = [
      `PULL repo=${snapRes.snapshot.repo}${snapRes.snapshot.project ? ` project=#${snapRes.snapshot.project.number}` : ''} members=${snapRes.snapshot.members.length}`,
      `EXCLUDED: unmapped=${snapRes.snapshot.excluded.unmapped.length} untrusted_author=${snapRes.snapshot.excluded.untrustedAuthor.length} missing_from_github=${snapRes.snapshot.excluded.missingFromGitHub.length}`,
      `MARKER_MISMATCHES: ${snapRes.snapshot.markerMismatches.length}`,
      `STAGING_SNAPSHOT: ${written.snapshotPath}`,
      `STAGING_ROADMAP: ${written.roadmapPath}`,
      `FINGERPRINT: ${snapRes.snapshot.fingerprint}`,
      `STATUS: ok`,
    ];
    return { exitCode: 0, stdout: `${lines.join('\n')}\n`, stderr: '' };
  }

  // subcommand === 'plan'
  const filesPlanRes = loadFilesPlan(args.repoRoot);
  if (!filesPlanRes.ok) {
    return { exitCode: 2, stdout: '', stderr: formatError(filesPlanRes.code, filesPlanRes.detail, filesPlanRes.fix) };
  }

  const snapRes = args.fromSnapshot
    ? loadSnapshotFromFile(resolve(cwd, args.fromSnapshot), {
        repoSlug: args.repoSlug,
        projectNumber: args.projectNumber,
        trustedLogins: args.trustedLogins,
      })
    : fetchSnapshotLive();
  if (!snapRes.ok) {
    return { exitCode: 2, stdout: '', stderr: formatError(snapRes.code, snapRes.detail, snapRes.fix) };
  }

  const diff = computePlanDiff(filesPlanRes.plan, snapRes.snapshot);
  const stdout = args.json ? `${JSON.stringify(diff, null, 2)}\n` : formatPlanText(diff);
  return { exitCode: 0, stdout, stderr: '' };
}

if (import.meta.main) {
  const result = runCli(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.exitCode);
}
