/**
 * plan-pipeline.ts — read-only live snapshot fetch and mirror plan computation
 * for `bin/roadmap-gh`.
 *
 * Shared by `pull`, `plan`, and later `apply` so plan computation and freshness
 * checks always execute the exact same pipeline. Contains no write imports and
 * no module-level state.
 */

import { isAbsolute, relative, sep } from 'node:path';
import {
  planBackendForRepo,
  readIdMap,
  type RepoPlanBackendResult,
  type SyncIdMap,
} from './config.ts';
import {
  checkGhAuth,
  detectRepoFromGit,
  discoverTrustedIssues,
  fetchMappedIssuesByNumber,
  fetchRemotePlanState,
  missingWriteScopes,
  parseRepoSlug,
  readPlanSource,
  scopeFix,
  verifyFiledPointers,
  type GhRunner,
  type GitRunner,
  type RemotePlanState,
  type RepoRef,
} from './gh.ts';
import {
  computePlanDiff,
  extractRoadmapDedupMarkers,
  extractWorkItemMarker,
  filterPlanMembers,
  loadFilesPlan,
  type PlanAdopt,
  type PlanBlockerContext,
  type PlanDiff,
  type PlanFiledElsewhere,
  type PlanIgnoredMarker,
  type PlanInputBlob,
  type RemotePlanSnapshot,
} from './model.ts';

export type TrustedLoginsSource = '--trusted-login' | 'id-map' | 'viewer-default';

export type ValidRepoPlanBackend = Extract<RepoPlanBackendResult, { ok: true }>;

export type PlanPipelineContext = {
  repoRoot: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
  ghRunner: GhRunner;
  gitRunner: GitRunner;
  repoSlug?: string;
  projectNumber?: number;
  mapPath?: string;
  trustedLogins: string[];
  discoveryPages?: number;
  backend?: ValidRepoPlanBackend;
};

export type LiveRemoteResult =
  | {
      ok: true;
      snapshot: RemotePlanSnapshot;
      remoteState: RemotePlanState;
      repoRef: RepoRef;
      idMap: SyncIdMap;
      idMapPath: string;
      idMapBlobId: string | null;
      idMapBytes: Buffer | null;
      viewer: string | null;
      trustedLoginsSource: TrustedLoginsSource;
    }
  | { ok: false; code: string; detail: string; fix: string };

export type BuildPlanDiffFailure =
  | {
      ok: false;
      code: 'discovery_incomplete';
      detail: string;
      fix: string;
      checkedCount?: number;
      oldestCreatedAt?: string | null;
      maxPages?: number;
      context: PlanBlockerContext;
      anchor: string;
    }
  | {
      ok: false;
      code: string;
      detail: string;
      fix: string;
    };

export type BuildPlanDiffResult =
  | {
      ok: true;
      diff: PlanDiff;
      snapshot: RemotePlanSnapshot;
      remoteState: RemotePlanState;
      repoRef: RepoRef;
      idMap: SyncIdMap;
      idMapPath: string;
      idMapBlobId: string | null;
      idMapBytes: Buffer | null;
      viewer: string | null;
      trustedLoginsSource: TrustedLoginsSource;
    }
  | BuildPlanDiffFailure;

function toRelInputPath(repoRoot: string, absPath: string): string {
  const rel = relative(repoRoot, absPath);
  if (rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel)) {
    return rel.split(sep).join('/');
  }
  return absPath;
}

export function fetchLiveSnapshot(ctx: PlanPipelineContext): LiveRemoteResult {
  const idMapRes = readIdMap(ctx.repoRoot, ctx.mapPath, { cwd: ctx.cwd });
  if (!idMapRes.ok) {
    return { ok: false, code: idMapRes.code, detail: idMapRes.detail, fix: idMapRes.fix };
  }

  if (
    ctx.repoSlug !== undefined &&
    idMapRes.map.repo !== undefined &&
    ctx.repoSlug.toLowerCase() !== idMapRes.map.repo.toLowerCase()
  ) {
    return {
      ok: false,
      code: 'repo_mismatch',
      detail: `--repo "${ctx.repoSlug}" conflicts with ID map repo "${idMapRes.map.repo}".`,
      fix: 'Use matching --repo and ID map repo values, or pass a repo-specific --map <path>.',
    };
  }

  const slugCandidate = ctx.repoSlug ?? idMapRes.map.repo;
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
    const detected = detectRepoFromGit(ctx.repoRoot, ctx.gitRunner);
    if (!detected.ok) {
      return { ok: false, code: detected.code, detail: detected.detail, fix: detected.fix };
    }
    repoRef = detected.repo;
  }

  const mappedIssueNumbers = Object.values(idMapRes.map.items).map((item) => item.issueNumber);
  const remoteRes = fetchRemotePlanState(ctx.ghRunner, {
    owner: repoRef.owner,
    name: repoRef.name,
    projectNumber: ctx.projectNumber ?? idMapRes.map.projectNumber,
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

  const trustedLoginsSource: TrustedLoginsSource =
    ctx.trustedLogins.length > 0
      ? '--trusted-login'
      : idMapRes.map.trustedLogins !== undefined
        ? 'id-map'
        : 'viewer-default';

  const filtered = filterPlanMembers(remoteRes.state, idMapRes.map, ctx.trustedLogins);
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
    idMapBytes: idMapRes.bytes,
    viewer: remoteRes.state.viewerLogin,
    trustedLoginsSource,
  };
}

export function buildPlanDiff(ctx: PlanPipelineContext): BuildPlanDiffResult {
  const backendRes = ctx.backend ?? planBackendForRepo(ctx.repoRoot);
  if (!backendRes.ok) {
    return { ok: false, code: backendRes.code, detail: backendRes.detail, fix: backendRes.fix };
  }

  const filesPlanRes = loadFilesPlan(ctx.repoRoot);
  if (!filesPlanRes.ok) {
    return { ok: false, code: filesPlanRes.code, detail: filesPlanRes.detail, fix: filesPlanRes.fix };
  }

  const snapRes = fetchLiveSnapshot(ctx);
  if (!snapRes.ok) {
    return { ok: false, code: snapRes.code, detail: snapRes.detail, fix: snapRes.fix };
  }

  const inputs: PlanInputBlob[] = [...(filesPlanRes.plan.inputs ?? [])];
  if (snapRes.idMapBlobId !== null) {
    inputs.push({ path: toRelInputPath(ctx.repoRoot, snapRes.idMapPath), blobId: snapRes.idMapBlobId });
  }
  if (backendRes.path !== null && backendRes.blobId !== null) {
    inputs.push({ path: toRelInputPath(ctx.repoRoot, backendRes.path), blobId: backendRes.blobId });
  }

  const blockerContext: PlanBlockerContext = {
    repo: snapRes.snapshot.repo,
    projectNumber: snapRes.snapshot.project?.number ?? null,
    mapPath: toRelInputPath(ctx.repoRoot, snapRes.idMapPath),
    viewer: snapRes.viewer,
    trustedLogins: snapRes.snapshot.trustedLogins,
    trustedLoginsSource: snapRes.trustedLoginsSource,
  };

  let effectiveSnapshot = snapRes.snapshot;
  let effectiveRemoteState = snapRes.remoteState;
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

    const discRes = discoverTrustedIssues(ctx.ghRunner, {
      owner: mirrorOwner,
      name: mirrorName,
      repoNodeId: snapRes.remoteState.repoNodeId,
      trustedLogins: snapRes.snapshot.trustedLogins,
      maxPages: ctx.discoveryPages,
    });
    if (!discRes.ok) {
      if (discRes.code === 'discovery_incomplete') {
        return {
          ok: false,
          code: discRes.code,
          detail: discRes.detail,
          fix: discRes.fix,
          checkedCount: discRes.checkedCount,
          oldestCreatedAt: discRes.oldestCreatedAt,
          maxPages: discRes.maxPages,
          context: blockerContext,
          anchor: 'docs/plan-backends.md#discovery_incomplete',
        };
      }
      return { ok: false, code: discRes.code, detail: discRes.detail, fix: discRes.fix };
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

    const sourceRepo = pointerTargets.length > 0 ? detectRepoFromGit(ctx.repoRoot, ctx.gitRunner) : null;
    const sourceRepoSlug = sourceRepo?.ok ? sourceRepo.repo.slug.toLowerCase() : null;
    if (sourceRepoSlug !== null) {
      const verifiedRes = verifyFiledPointers(ctx.ghRunner, pointerTargets, { mirrorRepoSlug });
      if (!verifiedRes.ok) {
        return { ok: false, code: verifiedRes.code, detail: verifiedRes.detail, fix: verifiedRes.fix };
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
          ok: false,
          code: 'incomplete_project_read',
          detail: `Project data for adopted issue #${incompleteAdopt.issueNumber} has incomplete fields or dependencies.`,
          fix: 'Reduce Project field values or issue dependencies so the complete data fits, then rerun plan.',
        };
      }
      const existingIssueNumbers = new Set(snapRes.remoteState.issues.map((i) => i.number));
      const missingAdoptedNumbers = adopts
        .map((a) => a.issueNumber)
        .filter((n) => !existingIssueNumbers.has(n));

      if (missingAdoptedNumbers.length > 0) {
        const adoptedLiveRes = fetchMappedIssuesByNumber(ctx.ghRunner, {
          owner: mirrorOwner,
          name: mirrorName,
          issueNumbers: missingAdoptedNumbers,
          canonicalRepoId: snapRes.remoteState.repoNodeId,
          canonicalRepoSlug: mirrorRepoSlug,
        });
        if (!adoptedLiveRes.ok) {
          return {
            ok: false,
            code: adoptedLiveRes.code,
            detail: adoptedLiveRes.detail,
            fix: adoptedLiveRes.fix,
          };
        }
        if (adoptedLiveRes.truncatedBlockedBy) {
          return {
            ok: false,
            code: 'incomplete_project_read',
            detail: 'An adopted issue has more than 50 blockedBy dependencies.',
            fix: 'Reduce the issue dependency count so the complete list fits, then rerun plan.',
          };
        }
        const byNum = new Map(snapRes.remoteState.issues.map((i) => [i.number, i]));
        for (const issue of adoptedLiveRes.issues) {
          if (!byNum.has(issue.number)) {
            byNum.set(issue.number, issue);
          }
        }
        const mergedIssues = [...byNum.values()].sort((a, b) => a.number - b.number);
        effectiveRemoteState = { ...snapRes.remoteState, issues: mergedIssues };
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
        effectiveRemoteState,
        augmentedMap,
        ctx.trustedLogins,
      );
      if (!refiltered.ok) {
        return { ok: false, code: refiltered.code, detail: refiltered.detail, fix: refiltered.fix };
      }
      const admittedIds = new Set(refiltered.snapshot.members.map((member) => member.workItemId));
      const liveByNumber = new Map(effectiveRemoteState.issues.map((issue) => [issue.number, issue]));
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
            ok: false,
            code: 'incomplete_project_read',
            detail: 'Could not confirm adoption of #' + adopt.issueNumber + ' for ' + adopt.workItemId + ' on re-read.',
            fix: 'Check the issue repository, author and markers, then rerun plan.',
          };
        }
      }
      effectiveSnapshot = refiltered.snapshot;
    }
  }

  let writeScope: { listed: string[]; missing: Array<'project' | 'repo'>; fix: string } | undefined;
  if (backendRes.backend === 'mirror') {
    const authRes = checkGhAuth(ctx.ghRunner, { env: ctx.env });
    if (authRes.ok) {
      const missing = missingWriteScopes(authRes.scopes);
      writeScope = {
        listed: authRes.scopes,
        missing,
        fix: scopeFix(missing, ctx.env),
      };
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
    writeScope,
  });

  const finalDiff: PlanDiff =
    backendRes.backend === 'mirror'
      ? {
          ...diff,
          source: readPlanSource(
            ctx.repoRoot,
            diff.inputs.map((i) => i.path),
            ctx.gitRunner,
            ctx.env,
          ),
        }
      : diff;

  return {
    ok: true,
    diff: finalDiff,
    snapshot: effectiveSnapshot,
    remoteState: effectiveRemoteState,
    repoRef: snapRes.repoRef,
    idMap: snapRes.idMap,
    idMapPath: snapRes.idMapPath,
    idMapBlobId: snapRes.idMapBlobId,
    idMapBytes: snapRes.idMapBytes,
    viewer: snapRes.viewer,
    trustedLoginsSource: snapRes.trustedLoginsSource,
  };
}
