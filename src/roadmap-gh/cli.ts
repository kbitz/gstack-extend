/**
 * cli.ts — read-only CLI for `bin/roadmap-gh` (`pull`, `plan`, `doctor`).
 *
 * Exit codes:
 *   0 — success (including valid `plan` with `STATUS: in-sync | changes`, or healthy/warn `doctor`)
 *   1 — failing `doctor` check (or Bun prerequisite refusal from the shell wrapper)
 *   2 — usage, config, auth, or GitHub API refusal (`ERROR <code>:` + `FIX:` on stderr)
 */

import { isAbsolute, resolve, sep } from 'node:path';
import {
  DEFAULT_ID_MAP_REL,
  ID_MAP_SCHEMA,
  isValidGitHubLogin,
  MAX_GRAPHQL_INT32,
  planBackendForRepo,
  resolveDefaultStagingRawPath,
  resolveRepoRoot,
  resolveStagingDir,
} from './config.ts';
import { DOCTOR_SCHEMA, formatDoctorText, runDoctor } from './doctor.ts';
import {
  DEFAULT_DISCOVERY_MAX_PAGES,
  defaultGhRunner,
  defaultGitRunner,
  type GhRunner,
  type GitRunner,
} from './gh.ts';
import {
  assertSafeStagingPath,
  PLAN_SCHEMA,
  SNAPSHOT_SCHEMA,
  UnsafeStagingDirError,
  writeStagingFiles,
  type PlanBlockerContext,
  type PlanDiff,
} from './model.ts';
import { buildPlanDiff, fetchLiveSnapshot, type PlanPipelineContext } from './plan-pipeline.ts';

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
  ];
  if (diff.backend === 'mirror') {
    lines.push(`VISIBILITY: ${diff.repoVisibility ?? 'unknown'}`);
    lines.push(`SOURCE: ${diff.source?.head ?? 'none'} plan_files=${diff.source?.planFiles ?? 'unknown'}`);
  }
  lines.push(
    `PLAN_ID: ${diff.planId}`,
    `COUNTS: executable=${diff.counts.executable} manual=${diff.counts.manual} deferred=${diff.counts.deferred} creates_track=${diff.counts.createsTrack} creates_future=${diff.counts.createsFuture} adopts=${diff.counts.adopts} updates=${diff.counts.updates} closes=${diff.counts.closes} reopens=${diff.counts.reopens} project_adds=${diff.counts.projectAdds} field_updates=${diff.counts.fieldUpdates} blocked_by_adds=${diff.counts.blockedByAdds} blocked_by_removes=${diff.counts.blockedByRemoves}`,
  );
  if (diff.backend === 'mirror' && diff.pacing) {
    lines.push(
      `PACING: mutations=${diff.pacing.mutations} min_documents=${diff.pacing.minDocuments} min_seconds=${diff.pacing.minSeconds} runs=${diff.pacing.runs}`,
    );
  }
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
      env,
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

  const pipelineCtx: PlanPipelineContext = {
    repoRoot: args.repoRoot,
    cwd,
    env,
    ghRunner,
    gitRunner,
    repoSlug: args.repoSlug,
    projectNumber: args.projectNumber,
    mapPath: args.mapPath,
    trustedLogins: args.trustedLogins,
    discoveryPages: args.discoveryPages,
    backend: backendRes,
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

    const snapRes = fetchLiveSnapshot(pipelineCtx);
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
  const planRes = buildPlanDiff(pipelineCtx);
  if (!planRes.ok) {
    if (planRes.code === 'discovery_incomplete' && 'context' in planRes) {
      const stderr = formatAgentRefusal(planRes.code, planRes.detail, planRes.context, planRes.anchor, planRes.fix);
      const stdout = args.json
        ? `${JSON.stringify(
            {
              code: planRes.code,
              detail: planRes.detail,
              checkedCount: planRes.checkedCount,
              oldestCreatedAt: planRes.oldestCreatedAt,
              maxPages: planRes.maxPages,
              context: planRes.context,
              sideEffects: 'none',
              anchor: planRes.anchor,
              fix: planRes.fix,
            },
            null,
            2,
          )}\n`
        : '';
      return { exitCode: 2, stdout, stderr };
    }
    return { exitCode: 2, stdout: '', stderr: formatError(planRes.code, planRes.detail, planRes.fix) };
  }

  const stdout = args.json ? `${JSON.stringify(planRes.diff, null, 2)}\n` : formatPlanText(planRes.diff);
  return { exitCode: 0, stdout, stderr: '' };
}

if (import.meta.main) {
  const result = runCli(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.exitCode);
}
