/**
 * cli.ts — read-only CLI for `bin/roadmap-gh` (`pull`, `plan`, `doctor`).
 *
 * Exit codes:
 *   0 — success (including valid `plan` with `STATUS: in-sync | changes`, or healthy/warn `doctor`)
 *   1 — failing `doctor` check (or Bun prerequisite refusal from the shell wrapper)
 *   2 — usage, config, auth, or GitHub API refusal (`ERROR <code>:` + `FIX:` on stderr)
 */

import { isAbsolute, relative, resolve, sep } from 'node:path';
import {
  DEFAULT_ID_MAP_REL,
  ID_MAP_SCHEMA,
  isValidGitHubLogin,
  MAX_GRAPHQL_INT32,
  planBackendForRepo,
  readIdMap,
  resolveDefaultStagingRawPath,
  resolveRepoRoot,
  resolveStagingDir,
  type SyncIdMap,
} from './config.ts';
import { DOCTOR_SCHEMA, formatDoctorText, runDoctor } from './doctor.ts';
import {
  DEFAULT_DISCOVERY_MAX_PAGES,
  defaultGhRunner,
  defaultGitRunner,
  detectRepoFromGit,
  discoverTrustedIssues,
  fetchMappedIssuesByNumber,
  fetchRemotePlanState,
  parseRepoSlug,
  verifyFiledPointers,
  type GhRunner,
  type GitRunner,
  type RemotePlanState,
  type RepoRef,
} from './gh.ts';
import {
  assertSafeStagingPath,
  computePlanDiff,
  extractRoadmapDedupMarkers,
  extractWorkItemMarker,
  filterPlanMembers,
  loadFilesPlan,
  PLAN_SCHEMA,
  SNAPSHOT_SCHEMA,
  UnsafeStagingDirError,
  writeStagingFiles,
  type PlanAdopt,
  type PlanBlockerContext,
  type PlanDiff,
  type PlanFiledElsewhere,
  type PlanIgnoredMarker,
  type PlanInputBlob,
  type RemotePlanSnapshot,
} from './model.ts';

export const BACKEND_SCHEMA = 'roadmap-gh-backend/v1' as const;
export const READ_ONLY_SUBCOMMANDS = ['pull', 'plan', 'doctor', 'backend'] as const;

export function helpText(): string {
  return `Usage: roadmap-gh <pull|plan|doctor|backend> [options] [repo-path]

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
  backend   Print the configured plan backend (files|mirror|github) locally
            without calling \`gh\` or the network.

Options:
  --repo <owner/repo>         GitHub repository slug (must match ID map repo if set; default: ID map or git origin)
  --project <number>          Select GitHub Project v2 number (default: ID map or unique linked Project)
  --map <path>                Path to sync ID map (default: ${DEFAULT_ID_MAP_REL})
  --trusted-login <login>     Trusted GitHub author login (repeatable; default: ID map or gh viewer)
  --staging-dir <path>        External staging directory for \`pull\` (refuses paths inside repo)
  --discovery-pages <n>       Max pages (50 issues/page) per trusted login in mirror-mode \`plan\` (default: ${DEFAULT_DISCOVERY_MAX_PAGES})
  --json                      Emit machine-readable JSON output
  -h, --help                  Print this help text and exit 0

Schemas:
  ID map:    ${ID_MAP_SCHEMA}
  Snapshot:  ${SNAPSHOT_SCHEMA}
  Plan diff: ${PLAN_SCHEMA}
  Doctor:    ${DOCTOR_SCHEMA}
  Backend:   ${BACKEND_SCHEMA}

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
  discoveryPages?: number;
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
  let discoveryPages: number | undefined;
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
      arg === '--discovery-pages'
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
      } else if (arg === '--discovery-pages') {
        const n = Number(value);
        if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(n) || n > MAX_GRAPHQL_INT32) {
          return {
            ok: false,
            code: 'invalid_usage',
            detail: `--discovery-pages must be a positive 32-bit integer, got "${value}".`,
            fix: 'Pass a positive integer page bound (e.g. --discovery-pages 40).',
          };
        }
        discoveryPages = n;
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
      detail: 'Missing subcommand (expected pull, plan, doctor, or backend).',
      fix: 'Run `roadmap-gh --help` for usage.',
    };
  }

  if (!(READ_ONLY_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return {
      ok: false,
      code: 'unsupported_subcommand',
      detail: `Unsupported subcommand "${subcommand}".`,
      fix: 'bin/roadmap-gh is read-only and supports only `pull`, `plan`, `doctor`, and `backend` (write commands such as `apply` and `migrate` are not supported here).',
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

  if (stagingDir !== undefined && subcommand !== 'pull') {
    return {
      ok: false,
      code: 'invalid_usage',
      detail: `Flag --staging-dir is only valid with the \`pull\` subcommand (not \`${subcommand}\`).`,
      fix: 'Remove --staging-dir or use `roadmap-gh pull --staging-dir <path>`.',
    };
  }

  if (discoveryPages !== undefined && subcommand !== 'plan') {
    return {
      ok: false,
      code: 'invalid_usage',
      detail: `Flag --discovery-pages is only valid with the \`plan\` subcommand (not \`${subcommand}\`).`,
      fix: 'Remove --discovery-pages or use `roadmap-gh plan --discovery-pages <n>`.',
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
      discoveryPages,
      json,
      repoRoot: resolveRepoRoot(positionals[0] ? resolve(cwd, positionals[0]!) : cwd),
    },
  };
}

function formatError(code: string, detail: string, fix: string): string {
  return `ERROR ${code}: ${detail}\nFIX: ${fix}\n`;
}

function formatContextInline(ctx: PlanBlockerContext): string {
  const proj = ctx.projectNumber !== null ? `#${ctx.projectNumber}` : 'none';
  const viewer = ctx.viewer ?? 'unknown';
  const trusted = ctx.trustedLogins.length > 0 ? ctx.trustedLogins.join(',') : 'none';
  return `repo=${ctx.repo} project=${proj} map=${ctx.mapPath} viewer=${viewer} trusted=${trusted} (${ctx.trustedLoginsSource})`;
}

function formatAgentRefusal(
  code: string,
  detail: string,
  context: PlanBlockerContext,
  anchor: string,
  fix: string,
): string {
  return [
    `ERROR ${code}: ${detail}`,
    `CONTEXT: ${formatContextInline(context)}`,
    `SIDE_EFFECTS: none`,
    `ANCHOR: ${anchor}`,
    `FIX: ${fix}`,
  ].join('\n') + '\n';
}

function formatPlanText(diff: PlanDiff): string {
  const lines: string[] = [
    `PLAN repo=${diff.repo}${diff.projectNumber !== null ? ` project=#${diff.projectNumber}` : ''} operations=${diff.totalOperations}`,
    `PLAN_ID: ${diff.planId}`,
    `COUNTS: executable=${diff.counts.executable} manual=${diff.counts.manual} deferred=${diff.counts.deferred} creates_track=${diff.counts.createsTrack} creates_future=${diff.counts.createsFuture} adopts=${diff.counts.adopts} updates=${diff.counts.updates} closes=${diff.counts.closes} reopens=${diff.counts.reopens} project_adds=${diff.counts.projectAdds} field_updates=${diff.counts.fieldUpdates} blocked_by_adds=${diff.counts.blockedByAdds} blocked_by_removes=${diff.counts.blockedByRemoves}`,
  ];
  if (diff.discovery) {
    lines.push(`DISCOVERY: checked=${diff.discovery.checked} pages=${diff.discovery.pagesFetched}`);
  }
  lines.push(
    `DUE_DATE_POLICY: untouched${diff.dueDateFieldsUntouched.length > 0 ? ` (${diff.dueDateFieldsUntouched.join(', ')})` : ''}`,
    `EXCLUDED: unmapped=${diff.excludedSummary.unmapped} untrusted_author=${diff.excludedSummary.untrustedAuthor} missing_from_github=${diff.excludedSummary.missingFromGitHub} node_id_mismatch=${diff.excludedSummary.nodeIdMismatch}`,
  );

  for (const inp of diff.inputs) {
    lines.push(`INPUT ${inp.path} ${inp.blobId}`);
  }
  for (const adopt of diff.adopts) {
    lines.push(`ADOPT #${adopt.issueNumber} (${adopt.workItemId}) [source=${adopt.source}]`);
  }
  for (const ig of diff.ignoredMarkers) {
    lines.push(`IGNORED_MARKER #${ig.issueNumber} (${ig.workItemId}) author=${ig.authorLogin}`);
  }
  for (const id of diff.localOnly) {
    lines.push(`LOCAL_ONLY (${id})`);
  }
  for (const fe of diff.filedElsewhere) {
    lines.push(`FILED_ELSEWHERE (${fe.workItemId}) ${fe.url}`);
  }
  for (const m of diff.manual) {
    const orderSuffix = m.finalOrder ? ` [order: ${m.finalOrder.join(' | ')}]` : '';
    lines.push(`MANUAL ${m.kind}: ${m.detail}${orderSuffix}`);
  }
  for (const d of diff.deferred) {
    const issueTag = d.issueNumber !== null ? ` #${d.issueNumber}` : '';
    lines.push(`DEFERRED${issueTag} (${d.workItemId}): ${d.field}=${d.desiredValue} (${d.reason})`);
  }
  for (const op of diff.operations.issuesCreate) {
    const blockersStr = op.blockedBy.length > 0 ? op.blockedBy.join(',') : 'none';
    lines.push(
      `CREATE ${op.workItemId} (${op.trackId}) [kind=${op.kind}]: ${op.title} [group=${op.group ?? 'none'}, seq=${op.seq ?? 'none'}, blocked_by=${blockersStr}]`,
    );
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
  for (const b of diff.blockers) {
    lines.push(
      `BLOCKER ${b.code}: ${b.message} | context: ${formatContextInline(b.context)} | side_effects=${b.sideEffects} | anchor=${b.anchor}`,
    );
    lines.push(`  FIX: ${b.fix}`);
  }

  lines.push(`STATUS: ${diff.status}`);
  return `${lines.join('\n')}\n`;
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

  if (args.subcommand === 'backend') {
    const backendRes = planBackendForRepo(args.repoRoot);
    if (!backendRes.ok) {
      return { exitCode: 2, stdout: '', stderr: formatError(backendRes.code, backendRes.detail, backendRes.fix) };
    }
    if (args.json) {
      return {
        exitCode: 0,
        stdout: `${JSON.stringify({ schema: BACKEND_SCHEMA, backend: backendRes.backend }, null, 2)}\n`,
        stderr: '',
      };
    }
    return {
      exitCode: 0,
      stdout: `PLAN_BACKEND: ${backendRes.backend}\n`,
      stderr: '',
    };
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

  type LiveRemoteResult =
    | {
        ok: true;
        snapshot: RemotePlanSnapshot;
        remoteState: RemotePlanState;
        repoRef: RepoRef;
        idMap: SyncIdMap;
        idMapPath: string;
        idMapBlobId: string | null;
        trustedLoginsSource: '--trusted-login' | 'id-map' | 'viewer-default';
      }
    | { ok: false; code: string; detail: string; fix: string };

  const fetchSnapshotLive = (): LiveRemoteResult => {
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

    const trustedLoginsSource: '--trusted-login' | 'id-map' | 'viewer-default' =
      args.trustedLogins.length > 0
        ? '--trusted-login'
        : idMapRes.map.trustedLogins !== undefined
          ? 'id-map'
          : 'viewer-default';

    const filtered = filterPlanMembers(remoteRes.state, idMapRes.map, args.trustedLogins);
    if (!filtered.ok) {
      return { ok: false, code: filtered.code, detail: filtered.detail, fix: filtered.fix };
    }
    return {
      ok: true,
      snapshot: filtered.snapshot,
      remoteState: remoteRes.state,
      repoRef,
      idMap: idMapRes.map,
      idMapPath: idMapRes.path,
      idMapBlobId: idMapRes.blobId,
      trustedLoginsSource,
    };
  };

  if (args.subcommand === 'pull') {
    const rawExplicitStaging =
      args.stagingDir !== undefined
        ? isAbsolute(args.stagingDir)
          ? args.stagingDir
          : `${cwd}${sep}${args.stagingDir}`
        : undefined;
    const preStagingRes = resolveStagingDir(args.repoRoot, {
      stagingDir: rawExplicitStaging,
      env,
    });
    if (!preStagingRes.ok) {
      return { exitCode: 2, stdout: '', stderr: formatError(preStagingRes.code, preStagingRes.detail, preStagingRes.fix) };
    }
    if (rawExplicitStaging !== undefined) {
      try {
        assertSafeStagingPath(rawExplicitStaging);
        if (preStagingRes.path !== rawExplicitStaging) {
          assertSafeStagingPath(preStagingRes.path);
        }
      } catch (error) {
        if (error instanceof UnsafeStagingDirError) {
          return {
            exitCode: 2,
            stdout: '',
            stderr: formatError(
              'unsafe_staging_dir',
              error.message,
              'Pass --staging-dir <path> under directories that only you or root can modify (for example a path in your home directory).',
            ),
          };
        }
        return {
          exitCode: 2,
          stdout: '',
          stderr: formatError(
            'staging_write_failed',
            `Failed to validate staging path ${rawExplicitStaging}: ${error instanceof Error ? error.message : String(error)}`,
            'Ensure the staging directory is writable and outside the repository work tree.',
          ),
        };
      }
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
        stagingDir: rawExplicitStaging,
        slug: repoSlugKey,
        env,
      });
    const stagingRes = resolveAndVerifyStaging();
    if (!stagingRes.ok) {
      return { exitCode: 2, stdout: '', stderr: formatError(stagingRes.code, stagingRes.detail, stagingRes.fix) };
    }
    const rawStagingPath =
      rawExplicitStaging ?? resolveDefaultStagingRawPath(args.repoRoot, { slug: repoSlugKey, env });
    if (rawStagingPath === null) {
      return {
        exitCode: 2,
        stdout: '',
        stderr: formatError(
          'staging_write_failed',
          `Failed to resolve raw staging path for ${stagingRes.path}.`,
          'Pass --staging-dir <path> under directories that only you or root can modify.',
        ),
      };
    }

    let written: ReturnType<typeof writeStagingFiles>;
    try {
      written = writeStagingFiles(stagingRes.path, snapRes.snapshot, {
        rawStagingPath,
        verifyContainment: () => {
          const check = resolveAndVerifyStaging();
          if (!check.ok) {
            throw new Error(check.detail);
          }
          if (check.path !== stagingRes.path) {
            throw new Error(`Staging path changed during pull (${stagingRes.path} -> ${check.path}).`);
          }
        },
      });
    } catch (error) {
      if (error instanceof UnsafeStagingDirError) {
        return {
          exitCode: 2,
          stdout: '',
          stderr: formatError(
            'unsafe_staging_dir',
            error.message,
            'Pass --staging-dir <path> under directories that only you or root can modify (for example a path in your home directory).',
          ),
        };
      }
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
      `EXCLUDED: unmapped=${snapRes.snapshot.excluded.unmapped.length} untrusted_author=${snapRes.snapshot.excluded.untrustedAuthor.length} missing_from_github=${snapRes.snapshot.excluded.missingFromGitHub.length} node_id_mismatch=${(snapRes.snapshot.excluded.nodeIdMismatch ?? []).length}`,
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

  const snapRes = fetchSnapshotLive();
  if (!snapRes.ok) {
    return { exitCode: 2, stdout: '', stderr: formatError(snapRes.code, snapRes.detail, snapRes.fix) };
  }

  const toRelInputPath = (absPath: string): string => {
    const rel = relative(args.repoRoot, absPath);
    if (rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel)) {
      return rel.split(sep).join('/');
    }
    return absPath;
  };

  const inputs: PlanInputBlob[] = [...(filesPlanRes.plan.inputs ?? [])];
  if (snapRes.idMapBlobId !== null) {
    inputs.push({ path: toRelInputPath(snapRes.idMapPath), blobId: snapRes.idMapBlobId });
  }
  if (backendRes.path !== null && backendRes.blobId !== null) {
    inputs.push({ path: toRelInputPath(backendRes.path), blobId: backendRes.blobId });
  }

  const blockerContext: PlanBlockerContext = {
    repo: snapRes.snapshot.repo,
    projectNumber: snapRes.snapshot.project?.number ?? null,
    mapPath: toRelInputPath(snapRes.idMapPath),
    viewer: snapRes.remoteState.viewerLogin,
    trustedLogins: snapRes.snapshot.trustedLogins,
    trustedLoginsSource: snapRes.trustedLoginsSource,
  };

  let effectiveSnapshot = snapRes.snapshot;
  const adopts: PlanAdopt[] = [];
  const ignoredMarkers: PlanIgnoredMarker[] = [];
  const filedElsewhere: PlanFiledElsewhere[] = [];
  const duplicateMarkers: Array<{ workItemId: string; issueNumbers: number[]; canCloseExtra: boolean }> = [];
  const ambiguousMarkers: Array<{
    workItemId: string;
    issueNumber: number;
    marker: ReturnType<typeof extractWorkItemMarker>;
    mappedTo?: string;
  }> = [];
  let discoveryCounts: { checked: number; pagesFetched: number } | undefined;

  if (backendRes.backend === 'mirror') {
    const mirrorRepoSlug = snapRes.remoteState.canonicalRepoSlug ?? snapRes.repoRef.slug;
    const [mirrorOwner, mirrorName] = mirrorRepoSlug.split('/') as [string, string];
    const trustedSet = new Set(snapRes.snapshot.trustedLogins.map((l) => l.toLowerCase()));
    const mappedByIssue = new Map(Object.entries(snapRes.idMap.items).map(([id, item]) => [item.issueNumber, id]));
    const mappedWorkItemIds = new Set(Object.keys(snapRes.idMap.items));
    const localOnlySet = new Set(snapRes.idMap.localOnly ?? []);
    const filesItemById = new Map(filesPlanRes.plan.items.map((i) => [i.workItemId, i]));

    const discRes = discoverTrustedIssues(ghRunner, {
      owner: mirrorOwner,
      name: mirrorName,
      repoNodeId: snapRes.remoteState.repoNodeId,
      trustedLogins: snapRes.snapshot.trustedLogins,
      maxPages: args.discoveryPages,
    });
    if (!discRes.ok) {
      if (discRes.code === 'discovery_incomplete') {
        const anchor = 'docs/plan-backends.md#discovery_incomplete';
        const stderr = formatAgentRefusal(discRes.code, discRes.detail, blockerContext, anchor, discRes.fix);
        const stdout = args.json
          ? `${JSON.stringify(
              {
                code: discRes.code,
                detail: discRes.detail,
                checkedCount: discRes.checkedCount,
                oldestCreatedAt: discRes.oldestCreatedAt,
                maxPages: discRes.maxPages,
                context: blockerContext,
                sideEffects: 'none',
                anchor,
                fix: discRes.fix,
              },
              null,
              2,
            )}\n`
          : '';
        return { exitCode: 2, stdout, stderr };
      }
      return { exitCode: 2, stdout: '', stderr: formatError(discRes.code, discRes.detail, discRes.fix) };
    }

    discoveryCounts = { checked: discRes.checkedCount, pagesFetched: discRes.pagesFetched };

    // Collect candidate marker issues from both discovery and unmapped Project items.
    type MarkerCandidate = {
      id: string;
      number: number;
      body: string;
      authorLogin: string | null;
      state: string;
    };
    const seenCandidateNumbers = new Set<number>();
    const allCandidates: MarkerCandidate[] = [];
    for (const d of discRes.issues) {
      seenCandidateNumbers.add(d.number);
      allCandidates.push(d);
    }
    for (const issue of snapRes.remoteState.issues) {
      if (!seenCandidateNumbers.has(issue.number)) {
        seenCandidateNumbers.add(issue.number);
        allCandidates.push(issue);
      }
    }

    const trustedByWorkItem = new Map<string, Array<{
      issue: MarkerCandidate;
      marker: ReturnType<typeof extractWorkItemMarker>;
    }>>();
    for (const issue of allCandidates) {
      const marker = extractWorkItemMarker(issue.body);
      const isTrusted = issue.authorLogin !== null && trustedSet.has(issue.authorLogin.toLowerCase());
      for (const id of marker.validIds) {
        if (!filesItemById.has(id) || localOnlySet.has(id)) continue;
        if (!isTrusted) {
          if (!mappedByIssue.has(issue.number)) {
            ignoredMarkers.push({ workItemId: id, issueNumber: issue.number, authorLogin: issue.authorLogin ?? 'unknown' });
          }
          continue;
        }
        const claims = trustedByWorkItem.get(id);
        const claim = { issue, marker };
        if (claims) claims.push(claim);
        else trustedByWorkItem.set(id, [claim]);
      }
    }

    const adoptedByIssue = new Map<number, string>();
    for (const [workItemId, list] of trustedByWorkItem) {
      const mappedNumber = snapRes.idMap.items[workItemId]?.issueNumber;
      // Preserve an existing mapping. Otherwise prefer open claims, falling back
      // to closed claims only when no open issue can be adopted.
      const active = list.filter(({ issue }) => issue.state === 'OPEN' || issue.number === mappedNumber);
      const claims = active.length > 0 || mappedNumber !== undefined ? active : list;
      const issueNumbers = [...new Set([
        ...(mappedNumber !== undefined ? [mappedNumber] : []),
        ...claims.map(({ issue }) => issue.number),
      ])].sort((a, b) => a - b);
      if (issueNumbers.length > 1) {
        duplicateMarkers.push({ workItemId, issueNumbers, canCloseExtra: active.length > 0 });
        continue;
      }
      const [claim] = claims;
      if (!claim || mappedNumber !== undefined) continue;
      const { issue, marker } = claim;
      const mappedTo = mappedByIssue.get(issue.number);
      if (mappedTo !== undefined || marker.id !== workItemId || marker.duplicate || marker.malformed.length > 0) {
        ambiguousMarkers.push({ workItemId, issueNumber: issue.number, marker, mappedTo });
        continue;
      }
      adoptedByIssue.set(issue.number, workItemId);
      adopts.push({
        workItemId,
        issueNumber: issue.number,
        issueNodeId: issue.id,
        kind: filesItemById.get(workItemId)!.kind ?? 'track',
        source: 'marker',
      });
    }

    // Filed backlog pointers verification for Future items not already mapped/adopted/localOnly/duplicate.
    const pointerTargets: Array<{ owner: string; name: string; number: number }> = [];
    const pointerFutureItems = filesPlanRes.plan.items.filter(
      (item) =>
        item.kind === 'future' &&
        item.state === 'OPEN' &&
        item.issueUrls &&
        item.issueUrls.length > 0 &&
        !mappedWorkItemIds.has(item.workItemId) &&
        !localOnlySet.has(item.workItemId) &&
        !trustedByWorkItem.has(item.workItemId),
    );
    for (const item of pointerFutureItems) {
      for (const u of item.issueUrls ?? []) {
        pointerTargets.push({ owner: u.owner, name: u.name, number: u.number });
      }
    }

    const sourceRepo = pointerTargets.length > 0 ? detectRepoFromGit(args.repoRoot, gitRunner) : null;
    const sourceRepoSlug = sourceRepo?.ok ? sourceRepo.repo.slug.toLowerCase() : null;
    if (sourceRepoSlug !== null) {
      const verifiedRes = verifyFiledPointers(ghRunner, pointerTargets, { mirrorRepoSlug });
      if (!verifiedRes.ok) {
        return { exitCode: 2, stdout: '', stderr: formatError(verifiedRes.code, verifiedRes.detail, verifiedRes.fix) };
      }
      const mirrorRepoSlugLower = mirrorRepoSlug.toLowerCase();

      for (const item of pointerFutureItems) {
        let unresolvedClaim: (typeof ambiguousMarkers)[number] | undefined;
        for (const u of item.issueUrls ?? []) {
          const key = `${u.slug.toLowerCase()}#${u.number}`;
          const verified = verifiedRes.issues.get(key);
          if (!verified) continue;
          const isTrusted = verified.authorLogin !== null && trustedSet.has(verified.authorLogin.toLowerCase());
          if (!isTrusted) continue;
          const hasMatchingDedup = extractRoadmapDedupMarkers(verified.body).some(
            (m) => m.repoSlug.toLowerCase() === sourceRepoSlug,
          );
          if (!hasMatchingDedup) continue;

          if (verified.repoSlug.toLowerCase() === mirrorRepoSlugLower) {
            const mappedTo = mappedByIssue.get(verified.number) ?? adoptedByIssue.get(verified.number);
            const marker = extractWorkItemMarker(verified.body);
            if (mappedTo !== undefined || marker.duplicate || marker.malformed.length > 0 ||
                marker.validIds.some((id) => id !== item.workItemId)) {
              unresolvedClaim ??= { workItemId: item.workItemId, issueNumber: verified.number, marker, mappedTo };
              continue;
            }
            adoptedByIssue.set(verified.number, item.workItemId);
            adopts.push({
              workItemId: item.workItemId,
              issueNumber: verified.number,
              issueNodeId: verified.id,
              kind: 'future',
              source: 'filed_pointer',
            });
          } else {
            filedElsewhere.push({
              workItemId: item.workItemId,
              url: u.url,
              repo: verified.repoSlug,
              issueNumber: verified.number,
            });
          }
          unresolvedClaim = undefined;
          break;
        }
        if (unresolvedClaim) ambiguousMarkers.push(unresolvedClaim);
      }
    }

    // Fetch live state (with blockedBy) for any adopted issues not already in remoteState.issues,
    // and re-filter snapshot members so the adopted issues' other operations compute against live state.
    if (adopts.length > 0) {
      const incompleteIssues = new Set(snapRes.remoteState.incompleteProjectIssueNumbers);
      const incompleteAdopt = adopts.find((adopt) => incompleteIssues.has(adopt.issueNumber));
      if (incompleteAdopt) {
        return {
          exitCode: 2, stdout: '',
          stderr: formatError('incomplete_project_read',
            `Project data for adopted issue #${incompleteAdopt.issueNumber} has incomplete fields or dependencies.`,
            'Reduce Project field values or issue dependencies so the complete data fits, then rerun plan.'),
        };
      }
      const existingIssueNumbers = new Set(snapRes.remoteState.issues.map((i) => i.number));
      const missingAdoptedNumbers = adopts
        .map((a) => a.issueNumber)
        .filter((n) => !existingIssueNumbers.has(n));

      let mergedIssues = snapRes.remoteState.issues;
      if (missingAdoptedNumbers.length > 0) {
        const adoptedLiveRes = fetchMappedIssuesByNumber(ghRunner, {
          owner: mirrorOwner,
          name: mirrorName,
          issueNumbers: missingAdoptedNumbers,
          canonicalRepoId: snapRes.remoteState.repoNodeId,
          canonicalRepoSlug: mirrorRepoSlug,
        });
        if (!adoptedLiveRes.ok) {
          return {
            exitCode: 2,
            stdout: '',
            stderr: formatError(adoptedLiveRes.code, adoptedLiveRes.detail, adoptedLiveRes.fix),
          };
        }
        if (adoptedLiveRes.truncatedBlockedBy) {
          return {
            exitCode: 2, stdout: '',
            stderr: formatError('incomplete_project_read', 'An adopted issue has more than 50 blockedBy dependencies.',
              'Reduce the issue dependency count so the complete list fits, then rerun plan.'),
          };
        }
        const byNum = new Map(snapRes.remoteState.issues.map((i) => [i.number, i]));
        for (const issue of adoptedLiveRes.issues) {
          if (!byNum.has(issue.number)) {
            byNum.set(issue.number, issue);
          }
        }
        mergedIssues = [...byNum.values()].sort((a, b) => a.number - b.number);
      }

      const augmentedMap: SyncIdMap = {
        ...snapRes.idMap,
        items: { ...snapRes.idMap.items },
      };
      for (const a of adopts) {
        augmentedMap.items[a.workItemId] = {
          issueNumber: a.issueNumber,
          issueNodeId: a.issueNodeId,
          kind: a.kind,
        };
      }
      const refiltered = filterPlanMembers(
        { ...snapRes.remoteState, issues: mergedIssues },
        augmentedMap,
        args.trustedLogins,
      );
      if (!refiltered.ok) {
        return { exitCode: 2, stdout: '', stderr: formatError(refiltered.code, refiltered.detail, refiltered.fix) };
      }
      const admittedIds = new Set(refiltered.snapshot.members.map((member) => member.workItemId));
      const liveByNumber = new Map(mergedIssues.map((issue) => [issue.number, issue]));
      for (const adopt of adopts) {
        const live = liveByNumber.get(adopt.issueNumber);
        const marker = live && extractWorkItemMarker(live.body);
        const carriesClaim = live && marker && !marker.duplicate && marker.malformed.length === 0 &&
          (adopt.source === 'marker'
            ? marker.id === adopt.workItemId
            : marker.validIds.every((id) => id === adopt.workItemId) &&
              extractRoadmapDedupMarkers(live.body).some((m) => m.repoSlug.toLowerCase() === sourceRepoSlug));
        if (!admittedIds.has(adopt.workItemId) || !carriesClaim) {
          return {
            exitCode: 2, stdout: '',
            stderr: formatError('incomplete_project_read', 'Could not confirm adoption of #' + adopt.issueNumber + ' for ' + adopt.workItemId + ' on re-read.',
              'Check the issue repository, author and markers, then rerun plan.'),
          };
        }
      }
      effectiveSnapshot = refiltered.snapshot;
    }
  }


  const diff = computePlanDiff(filesPlanRes.plan, effectiveSnapshot, {
    backend: backendRes.backend,
    localOnly: snapRes.idMap.localOnly,
    adopts,
    ignoredMarkers,
    filedElsewhere,
    duplicateMarkers,
    ambiguousMarkers,
    inputs,
    discovery: discoveryCounts,
    context: blockerContext,
  });
  const stdout = args.json ? `${JSON.stringify(diff, null, 2)}\n` : formatPlanText(diff);
  return { exitCode: 0, stdout, stderr: '' };
}

if (import.meta.main) {
  const result = runCli(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.exitCode);
}
