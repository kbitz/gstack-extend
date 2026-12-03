/**
 * doctor.ts — read-only diagnostics for `bin/roadmap-gh doctor`.
 */

import { basename, dirname, isAbsolute, relative, sep } from 'node:path';
import { DEFAULT_ID_MAP_REL, planBackendForRepo, readIdMap, repoRelativePath } from './config.ts';
import {
  boundedDiagnostic,
  checkGhAuth,
  checkGhVersion,
  checkMapIgnored,
  defaultGhRunner,
  defaultGitRunner,
  detectRepoFromGit,
  fetchRemotePlanState,
  missingWriteScopes,
  parseRepoSlug,
  readPathScopeFix,
  scopeFix,
  tokenEnvVarName,
  type GhAuthResult,
  type GhRunner,
  type GitRunner,
  type RepoRef,
} from './gh.ts';
import { resolveTrustedLogins } from './model.ts';

export const DOCTOR_SCHEMA = 'roadmap-gh-doctor/v1' as const;

export type DoctorCheckStatus = 'ok' | 'warn' | 'fail';

export type DoctorCheck = {
  name:
    | 'backend'
    | 'gh-cli'
    | 'gh-auth'
    | 'repo'
    | 'id-map'
    | 'project'
    | 'project-fields'
    | 'trusted-logins'
    | 'write-scope'
    | 'trusted-viewer'
    | 'map-tracking';
  status: DoctorCheckStatus;
  detail: string;
  fix?: string;
  recovery?: 'ask_human';
};

export type DoctorReport = {
  schema: typeof DOCTOR_SCHEMA;
  status: DoctorCheckStatus;
  repo: string | null;
  projectNumber: number | null;
  dueDatePolicy: 'untouched';
  checks: DoctorCheck[];
};

export type RunDoctorOptions = {
  repoRoot: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  repoSlug?: string;
  projectNumber?: number;
  mapPath?: string;
  trustedLogins?: string[];
  ghRunner?: GhRunner;
  gitRunner?: GitRunner;
};

export function runDoctor(options: RunDoctorOptions): DoctorReport {
  const env = options.env ?? process.env;
  const ghRunner = options.ghRunner ?? defaultGhRunner;
  const gitRunner = options.gitRunner ?? defaultGitRunner;
  const checks: DoctorCheck[] = [];

  // 1. backend
  const backendRes = planBackendForRepo(options.repoRoot);
  if (backendRes.ok) {
    const source = backendRes.explicit
      ? `explicit "${backendRes.backend}" (${backendRes.path}:${backendRes.line})`
      : `default "${backendRes.backend}" (unset)`;
    checks.push({
      name: 'backend',
      status: 'ok',
      detail: `plan_backend=${backendRes.backend} (${source})`,
    });
  } else {
    checks.push({
      name: 'backend',
      status: 'fail',
      detail: backendRes.detail,
      fix: backendRes.fix,
    });
  }

  // 2. gh-cli
  const ghVer = checkGhVersion(ghRunner);
  if (ghVer.ok) {
    checks.push({
      name: 'gh-cli',
      status: 'ok',
      detail: `gh ${ghVer.version}`,
    });
  } else {
    checks.push({
      name: 'gh-cli',
      status: 'fail',
      detail: ghVer.detail,
      fix: ghVer.fix,
    });
  }

  // 3. gh-auth
  let ghAuthOk = false;
  let ghAuthRes: GhAuthResult | null = null;
  if (ghVer.ok) {
    ghAuthRes = checkGhAuth(ghRunner, { env });
    if (ghAuthRes.ok) {
      ghAuthOk = true;
      const hasProjectScope =
        ghAuthRes.scopes.length === 0 ||
        ghAuthRes.scopes.some((s) => s === 'read:project' || s === 'project');
      checks.push({
        name: 'gh-auth',
        status: hasProjectScope ? 'ok' : 'warn',
        detail: `authenticated${ghAuthRes.account ? ` as ${ghAuthRes.account}` : ''}${ghAuthRes.scopes.length > 0 ? ` (scopes: ${ghAuthRes.scopes.join(', ')})` : ''}`,
        ...(!hasProjectScope
          ? { fix: readPathScopeFix(env), recovery: 'ask_human' as const }
          : {}),
      });
    } else {
      checks.push({
        name: 'gh-auth',
        status: 'fail',
        detail: ghAuthRes.detail,
        fix: ghAuthRes.fix,
      });
    }
  } else {
    checks.push({
      name: 'gh-auth',
      status: 'fail',
      detail: 'skipped because gh CLI is unavailable',
      fix: 'Install gh and authenticate with `gh auth login`.',
    });
  }

  // 4. id-map
  const idMapRes = readIdMap(options.repoRoot, options.mapPath, { cwd: options.cwd });
  if (idMapRes.ok) {
    const count = Object.keys(idMapRes.map.items).length;
    checks.push({
      name: 'id-map',
      status: idMapRes.exists ? 'ok' : 'warn',
      detail: idMapRes.exists
        ? `valid ${idMapRes.map.schema} (${count} mapped item(s)) at ${idMapRes.path}`
        : `no ID map yet at ${idMapRes.path} (0 mapped items)`,
    });
  } else {
    checks.push({
      name: 'id-map',
      status: 'fail',
      detail: idMapRes.detail,
      fix: idMapRes.fix,
    });
  }

  // 5. repo
  let resolvedRepo: RepoRef | null = null;
  const mapRepo = idMapRes.ok ? idMapRes.map.repo : undefined;
  const candidateSlug = options.repoSlug ?? mapRepo;
  if (
    options.repoSlug !== undefined &&
    mapRepo !== undefined &&
    options.repoSlug.toLowerCase() !== mapRepo.toLowerCase()
  ) {
    checks.push({
      name: 'repo',
      status: 'fail',
      detail: `--repo "${options.repoSlug}" conflicts with ID map repo "${mapRepo}".`,
      fix: 'Use matching --repo and ID map repo values, or pass a repo-specific --map <path>.',
    });
  } else if (candidateSlug !== undefined) {
    const parsed = parseRepoSlug(candidateSlug);
    if (parsed !== null) {
      resolvedRepo = parsed;
      checks.push({
        name: 'repo',
        status: 'ok',
        detail: `${parsed.slug} (${options.repoSlug ? 'from --repo' : 'from ID map'})`,
      });
    } else {
      checks.push({
        name: 'repo',
        status: 'fail',
        detail: `Invalid repository slug "${candidateSlug}" (expected owner/repo).`,
        fix: 'Pass --repo owner/repo with a valid GitHub repository slug.',
      });
    }
  } else {
    const detected = detectRepoFromGit(options.repoRoot, gitRunner);
    if (detected.ok) {
      resolvedRepo = detected.repo;
      checks.push({
        name: 'repo',
        status: 'ok',
        detail: `${detected.repo.slug} (from git origin)`,
      });
    } else {
      checks.push({
        name: 'repo',
        status: 'fail',
        detail: detected.detail,
        fix: detected.fix,
      });
    }
  }

  // 6 & 7. project + project-fields + viewerLogin
  const requestedProjectNumber = options.projectNumber ?? (idMapRes.ok ? idMapRes.map.projectNumber : undefined);
  let selectedProjectNumber: number | null = requestedProjectNumber ?? null;
  let viewerLogin: string | null = null;

  if (ghAuthOk && resolvedRepo !== null) {
    const remoteRes = fetchRemotePlanState(ghRunner, {
      owner: resolvedRepo.owner,
      name: resolvedRepo.name,
      projectNumber: requestedProjectNumber,
      mappedIssueNumbers: [],
      includeItems: false,
    });

    if (!remoteRes.ok) {
      checks.push({
        name: 'project',
        status: 'fail',
        detail: remoteRes.detail,
        fix: remoteRes.fix,
      });
      checks.push({
        name: 'project-fields',
        status: 'fail',
        detail: 'skipped because Project query failed',
        fix: remoteRes.fix,
      });
    } else {
      viewerLogin = remoteRes.state.viewerLogin;
      const selected = remoteRes.state.selectedProject;
      if (selected === null) {
        const count = remoteRes.state.projects.length;
        const truncated = remoteRes.state.truncatedProjects === true;
        checks.push({
          name: 'project',
          status: 'fail',
          detail: truncated
            ? `Repository ${resolvedRepo.slug} has more than ${count} linked GitHub Projects (truncated); cannot confirm a unique Project automatically.`
            : count === 0
              ? `No GitHub Project v2 linked to ${resolvedRepo.slug}.`
              : `Found ${count} GitHub Projects linked to ${resolvedRepo.slug}; expected exactly one selected Project per repository.`,
          fix:
            count === 0 && !truncated
              ? 'Link one GitHub Project v2 to the repository or pass --project <number>.'
              : 'Pass --project <number> or set projectNumber in .gstack/roadmap-gh-map.json to select one Project.',
        });
        checks.push({
          name: 'project-fields',
          status: 'fail',
          detail: 'skipped because no single Project was selected',
          fix: 'Select one Project first.',
        });
      } else {
        selectedProjectNumber = selected.number;
        checks.push({
          name: 'project',
          status: 'ok',
          detail: `Project #${selected.number} "${selected.title}" (${selected.id})`,
        });

        const missingFields: string[] = [];
        if (selected.groupField === null) missingFields.push('Group (SINGLE_SELECT)');
        if (selected.seqField === null) missingFields.push('Seq (NUMBER)');

        const dueNote =
          selected.dueDateFields.length > 0
            ? `GitHub due-date field(s) [${selected.dueDateFields.map((f) => f.name).join(', ')}] left untouched`
            : 'GitHub due-date field left untouched';

        if (remoteRes.state.truncatedFields === true) {
          checks.push({
            name: 'project-fields',
            status: 'fail',
            detail: `Project #${selected.number} has more than 50 fields (truncated); cannot verify Group, Seq, and due-date fields safely.`,
            fix: 'Reduce Project fields to <= 50 so all custom and due-date fields fit in the metadata read.',
          });
        } else if (missingFields.length > 0) {
          checks.push({
            name: 'project-fields',
            status: 'fail',
            detail: `Missing required Project field(s): ${missingFields.join(', ')}; ${dueNote}`,
            fix: 'Create a single-select `Group` field and a numeric `Seq` field on the Project (leave GitHub due-date fields for their usual purpose).',
          });
        } else {
          checks.push({
            name: 'project-fields',
            status: 'ok',
            detail: `Group (${selected.groupField!.options.length} option(s), SINGLE_SELECT) and Seq (NUMBER) present; ${dueNote}`,
          });
        }
      }
    }
  } else {
    checks.push({
      name: 'project',
      status: 'fail',
      detail: 'skipped because gh auth or repo resolution failed',
      fix: 'Fix gh-auth and repo checks first.',
    });
    checks.push({
      name: 'project-fields',
      status: 'fail',
      detail: 'skipped because Project was not queried',
      fix: 'Fix project check first.',
    });
  }

  // 8. trusted-logins
  const effectiveLogins =
    options.trustedLogins && options.trustedLogins.length > 0
      ? options.trustedLogins
      : idMapRes.ok && idMapRes.map.trustedLogins !== undefined
        ? idMapRes.map.trustedLogins
        : viewerLogin
          ? [viewerLogin]
          : [];

  if (effectiveLogins.length > 0) {
    const source =
      options.trustedLogins && options.trustedLogins.length > 0
        ? '--trusted-login'
        : idMapRes.ok && idMapRes.map.trustedLogins !== undefined
          ? 'ID map'
          : 'authenticated viewer default';
    checks.push({
      name: 'trusted-logins',
      status: 'ok',
      detail: `${effectiveLogins.join(', ')} (${source})`,
    });
  } else {
    checks.push({
      name: 'trusted-logins',
      status: 'fail',
      detail: 'No trusted GitHub logins could be resolved (empty allowlist or viewer login unavailable).',
      fix: 'Pass --trusted-login <login>, configure non-empty trustedLogins in .gstack/roadmap-gh-map.json, or authenticate with `gh auth login`.',
    });
  }

  // 9. mirror-mode checks
  if (backendRes.ok && backendRes.backend === 'mirror') {
    if (!ghAuthRes || !ghAuthRes.ok) {
      checks.push({
        name: 'write-scope',
        status: 'fail',
        detail: 'skipped because gh auth failed',
        fix: 'Fix the gh-auth check first.',
      });
    } else if (ghAuthRes.scopes.length === 0) {
      const tokenVar = tokenEnvVarName(env);
      checks.push({
        name: 'write-scope',
        status: 'warn',
        detail: 'Token scopes are not listed by gh auth status; write access cannot be confirmed before an apply.',
        ...(tokenVar !== null
          ? { fix: scopeFix(['project', 'repo'], env), recovery: 'ask_human' as const }
          : {}),
      });
    } else {
      const missing = missingWriteScopes(ghAuthRes.scopes);
      if (missing.length > 0) {
        checks.push({
          name: 'write-scope',
          status: 'fail',
          detail: `Token scopes (${ghAuthRes.scopes.join(', ')}) are missing required write scope(s): ${missing.join(', ')}`,
          fix: scopeFix(missing, env),
          recovery: 'ask_human',
        });
      } else {
        checks.push({
          name: 'write-scope',
          status: 'ok',
          detail: `write scopes present (${ghAuthRes.scopes.join(', ')})`,
        });
      }
    }

    // 10. trusted-viewer (mirror mode)
    const mapPath = idMapRes.ok ? idMapRes.path : options.mapPath ?? DEFAULT_ID_MAP_REL;
    const repoRelMap = idMapRes.ok ? repoRelativePath(options.repoRoot, mapPath) : null;
    const mapDisplayPath = boundedDiagnostic(repoRelMap ?? mapPath);

    if (!idMapRes.ok || !viewerLogin) {
      checks.push({
        name: 'trusted-viewer',
        status: 'fail',
        detail: !idMapRes.ok
          ? 'skipped because id-map check failed'
          : 'skipped because viewer login is unavailable',
        fix: 'Fix the id-map, gh-auth, and project checks first.',
      });
    } else {
      const resolved = resolveTrustedLogins(options.trustedLogins, idMapRes.map, viewerLogin);
      if (resolved.logins.length === 0) {
        checks.push({
          name: 'trusted-viewer',
          status: 'fail',
          detail: 'No trusted GitHub logins could be resolved (empty allowlist).',
          fix: `Add "${viewerLogin}" to trustedLogins in ${mapDisplayPath}, or pass --trusted-login ${viewerLogin}.`,
        });
      } else if (resolved.logins.includes(viewerLogin.trim().toLowerCase())) {
        checks.push({
          name: 'trusted-viewer',
          status: 'ok',
          detail: `viewer "${viewerLogin}" is in trustedLogins (${resolved.source})`,
        });
      } else {
        checks.push({
          name: 'trusted-viewer',
          status: 'fail',
          detail: `Authenticated viewer "${viewerLogin}" is not in trustedLogins (${resolved.logins.join(', ')}) (${resolved.source})`,
          fix: `Add "${viewerLogin}" to trustedLogins in ${mapDisplayPath}, or pass --trusted-login ${viewerLogin}.`,
        });
      }
    }

    // 11. map-tracking (mirror mode)
    if (!idMapRes.ok) {
      checks.push({
        name: 'map-tracking',
        status: 'fail',
        detail: 'skipped because id-map check failed',
        fix: 'Fix the id-map check first.',
      });
    } else {
      const ignoreRes = checkMapIgnored(options.repoRoot, idMapRes.path, gitRunner, env);
      if (ignoreRes.status === 'ignored') {
        const sourceDir = dirname(ignoreRes.source).split(sep).join('/');
        const perDirectoryRule = !isAbsolute(ignoreRes.source)
          && basename(ignoreRes.source) === '.gitignore'
          && repoRelMap?.startsWith(`${sourceDir}/`);
        const ruleDir = perDirectoryRule ? sourceDir : '.';
        const rulePath = repoRelMap === null ? null : relative(ruleDir, repoRelMap).split(sep).join('/');
        const source = boundedDiagnostic(ignoreRes.source);
        const parentDir = dirname(rulePath ?? DEFAULT_ID_MAP_REL);
        const parentExample = parentDir && parentDir !== '.' ? parentDir : '.gstack';
        const negation = rulePath !== null && boundedDiagnostic(rulePath) === rulePath
          ? `Add !/${rulePath.replace(/[\\*?\[\] ]/g, '\\$&')} after that rule in ${source}.`
          : `Add an exception for the map after the matching rule in ${source}.`;
        checks.push({
          name: 'map-tracking',
          status: 'warn',
          detail: `Sync ID map ${mapDisplayPath} is git-ignored by ${source}:${ignoreRes.line}:${boundedDiagnostic(ignoreRes.pattern)}; apply's map must be committed.`,
          fix: `${negation} If the rule ignores a parent directory (for example ${boundedDiagnostic(parentExample)}/), first change it to ignore the directory's contents (for example ${boundedDiagnostic(parentExample)}/*), because git cannot re-include a file inside an ignored directory.`,
        });
      } else if (ignoreRes.status === 'not_ignored') {
        checks.push({
          name: 'map-tracking',
          status: 'ok',
          detail: `Sync ID map ${mapDisplayPath} is not git-ignored.`,
        });
      } else {
        checks.push({
          name: 'map-tracking',
          status: 'warn',
          detail: `Could not check git ignore status for ${mapDisplayPath}: ${ignoreRes.detail}`,
        });
      }
    }
  }

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');
  const status: DoctorCheckStatus = hasFail ? 'fail' : hasWarn ? 'warn' : 'ok';

  return {
    schema: DOCTOR_SCHEMA,
    status,
    repo: resolvedRepo?.slug ?? null,
    projectNumber: selectedProjectNumber,
    dueDatePolicy: 'untouched',
    checks,
  };
}

export function formatDoctorText(report: DoctorReport): string {
  const lines: string[] = [];
  for (const check of report.checks) {
    lines.push(`${check.status.toUpperCase()} ${check.name}: ${check.detail}`);
    if (check.fix) {
      lines.push(`  FIX: ${check.fix}`);
    }
  }
  lines.push(`STATUS: ${report.status}`);
  return `${lines.join('\n')}\n`;
}
