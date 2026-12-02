/**
 * model.ts — pure plan model, strict membership filter, atomic external staging
 * writer, and minimal read-only diff engine for `bin/roadmap-gh`.
 */

import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, parse } from 'node:path';
import { findDoc } from '../audit/lib/planning-docs.ts';
import { extractInlineBulletId, futureBulletParts, isValidWorkItemId } from '../audit/lib/work-item-id.ts';
import {
  mergeFutureArchive,
  mergeShippedArchive,
  parseRoadmap,
  type ParsedRoadmap,
} from '../audit/parsers/roadmap.ts';
import { collectMarkdownHtmlTokens, type SyncIdMap } from './config.ts';
import type { ProjectSingleSelectOption, RemoteIssue, RemotePlanState } from './gh.ts';

export const SNAPSHOT_SCHEMA = 'roadmap-gh-snapshot/v1' as const;
export const PLAN_SCHEMA = 'roadmap-gh-plan/v1' as const;

const HIDDEN_MARKER_COMMENT_RE = /^\s*roadmap-gh:id=([^\n]*)(?:\n\s*)?$/;
const GROUP_LABEL_PREFIX_RE = /^Group\s+(\d+)\b/i;

export type ExtractedMarker = {
  id: string | null;
  duplicate: boolean;
  malformed: string[];
};

/** Format the invisible GitHub Markdown marker linking an issue to its `wi-<hex>` ID. */
export function formatWorkItemMarker(id: string): string {
  return `<!-- roadmap-gh:id=${id} -->`;
}

/**
 * Extract and validate `<!-- roadmap-gh:id=wi-<hex> -->` markers from an issue body,
 * using the shared `marked` lexer to ignore markers inside fenced/indented code blocks,
 * inline code spans, and blockquotes.
 */
export function extractWorkItemMarker(body: string): ExtractedMarker {
  const valid: string[] = [];
  const malformed: string[] = [];

  for (const tok of collectMarkdownHtmlTokens(body)) {
    if (tok.indentedCode) continue;
    const match = HIDDEN_MARKER_COMMENT_RE.exec(tok.text);
    if (!match) continue;
    const raw = (match[1] ?? '').trim();
    if (isValidWorkItemId(raw)) {
      valid.push(raw);
    } else {
      malformed.push(raw);
    }
  }

  if (valid.length === 0) {
    return { id: null, duplicate: false, malformed };
  }

  const uniqueValid = [...new Set(valid)];
  const duplicate = valid.length > 1;
  return {
    id: uniqueValid.length === 1 ? uniqueValid[0]! : null,
    duplicate,
    malformed,
  };
}

export type PlanMember = {
  workItemId: string;
  kind?: 'track' | 'future';
  issueNumber: number;
  issueNodeId: string;
  title: string;
  state: 'OPEN' | 'CLOSED' | string;
  url: string;
  authorLogin: string;
  updatedAt: string;
  inProject: boolean;
  projectItemId: string | null;
  groupOptionId: string | null;
  groupOptionName: string | null;
  seq: number | null;
  blockedByWorkItemIds: string[];
  blockedByIssueNumbers: number[];
  markerId: string | null;
  markerValid: boolean;
  groupFieldCreator: string | null;
  seqFieldCreator: string | null;
};

export type MarkerMismatch = {
  workItemId: string;
  issueNumber: number;
  expected: string;
  found: string | null;
  duplicate: boolean;
  malformed: string[];
};

export type ExcludedSummary = {
  unmapped: Array<{ issueNumber: number; title: string; authorLogin: string | null }>;
  untrustedAuthor: Array<{ workItemId: string; issueNumber: number; authorLogin: string | null }>;
  missingFromGitHub: Array<{ workItemId: string; issueNumber: number }>;
  nodeIdMismatch?: Array<{
    workItemId: string;
    issueNumber: number;
    expectedNodeId: string;
    actualNodeId: string;
  }>;
};

export type RemotePlanSnapshot = {
  schema: typeof SNAPSHOT_SCHEMA;
  repo: string;
  project: {
    id: string;
    number: number;
    title: string;
    url: string;
    groupFieldId: string | null;
    seqFieldId: string | null;
    dueDateFieldsUntouched: string[];
  } | null;
  trustedLogins: string[];
  groupOptions: ProjectSingleSelectOption[];
  members: PlanMember[];
  excluded: ExcludedSummary;
  markerMismatches: MarkerMismatch[];
  fingerprint: string;
};

export type FilterMembersResult =
  | { ok: true; snapshot: RemotePlanSnapshot }
  | { ok: false; code: 'no_trusted_logins'; detail: string; fix: string };

/**
 * Compute a deterministic SHA-256 fingerprint over the normalized remote plan state.
 */
export function computeSnapshotFingerprint(
  payload: Omit<RemotePlanSnapshot, 'fingerprint'>,
): string {
  const canonical = JSON.stringify(payload);
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Filter remote GitHub issues into plan members.
 *
 * An issue is admitted if and only if:
 *   1. Its `issueNumber` is present in `idMap.items`, AND
 *   2. Its `authorLogin` matches `trustedLogins` (case-insensitive ASCII).
 *
 * Defaults `trustedLogins` to `[remote.viewerLogin]` when unconfigured; fails closed if empty.
 */
export function filterPlanMembers(
  remote: RemotePlanState,
  idMap: SyncIdMap,
  explicitTrustedLogins?: string[],
): FilterMembersResult {
  const rawLogins =
    explicitTrustedLogins && explicitTrustedLogins.length > 0
      ? explicitTrustedLogins
      : idMap.trustedLogins !== undefined
        ? idMap.trustedLogins
        : remote.viewerLogin
          ? [remote.viewerLogin]
          : [];

  const normalizedLogins = [...new Set(rawLogins.map((l) => l.trim().toLowerCase()).filter(Boolean))].sort();
  if (normalizedLogins.length === 0) {
    return {
      ok: false,
      code: 'no_trusted_logins',
      detail: 'No trusted GitHub logins could be resolved (empty allowlist or viewer login unavailable).',
      fix: 'Pass --trusted-login <login>, configure non-empty trustedLogins in .gstack/roadmap-gh-map.json, or authenticate with `gh auth login`.',
    };
  }
  const trustedSet = new Set(normalizedLogins);

  const issueToWorkItem = new Map<number, { workItemId: string; issueNodeId?: string; kind: 'track' | 'future' }>();
  for (const [workItemId, entry] of Object.entries(idMap.items)) {
    issueToWorkItem.set(entry.issueNumber, {
      workItemId,
      issueNodeId: entry.issueNodeId,
      kind: entry.kind ?? 'track',
    });
  }

  const excluded: ExcludedSummary = {
    unmapped: [],
    untrustedAuthor: [],
    missingFromGitHub: [],
    nodeIdMismatch: [],
  };
  const markerMismatches: MarkerMismatch[] = [];
  const admittedIssues: Array<{ workItemId: string; kind: 'track' | 'future'; issue: RemoteIssue }> = [];
  const seenIssueNumbers = new Set<number>();

  for (const issue of remote.issues) {
    const mapping = issueToWorkItem.get(issue.number);
    if (mapping === undefined) {
      seenIssueNumbers.add(issue.number);
      excluded.unmapped.push({
        issueNumber: issue.number,
        title: issue.title,
        authorLogin: issue.authorLogin,
      });
      continue;
    }

    if (mapping.issueNodeId !== undefined && issue.id !== mapping.issueNodeId) {
      // Node ID mismatch: record explicit conflict so plan never proposes a duplicate issue create.
      seenIssueNumbers.add(issue.number);
      excluded.nodeIdMismatch!.push({
        workItemId: mapping.workItemId,
        issueNumber: issue.number,
        expectedNodeId: mapping.issueNodeId,
        actualNodeId: issue.id,
      });
      continue;
    }

    seenIssueNumbers.add(issue.number);
    const workItemId = mapping.workItemId;

    if (!issue.authorLogin || !trustedSet.has(issue.authorLogin.toLowerCase())) {
      excluded.untrustedAuthor.push({
        workItemId,
        issueNumber: issue.number,
        authorLogin: issue.authorLogin,
      });
      continue;
    }

    admittedIssues.push({ workItemId, kind: mapping.kind, issue });
  }

  for (const [workItemId, entry] of Object.entries(idMap.items)) {
    if (!seenIssueNumbers.has(entry.issueNumber)) {
      excluded.missingFromGitHub.push({
        workItemId,
        issueNumber: entry.issueNumber,
      });
    }
  }
  excluded.missingFromGitHub.sort((a, b) => a.workItemId.localeCompare(b.workItemId));

  const admittedByIssueNumber = new Map<number, string>();
  const admittedByNodeId = new Map<string, string>();
  for (const { workItemId, issue } of admittedIssues) {
    admittedByIssueNumber.set(issue.number, workItemId);
    admittedByNodeId.set(issue.id, workItemId);
  }

  const groupOptions = remote.selectedProject?.groupField?.options ?? [];
  const groupOrder = new Map<string, number>();
  groupOptions.forEach((opt, idx) => groupOrder.set(opt.name, idx));

  const members: PlanMember[] = admittedIssues.map(({ workItemId, kind, issue }) => {
    const marker = extractWorkItemMarker(issue.body);
    const markerValid = marker.id === workItemId && !marker.duplicate && marker.malformed.length === 0;
    if (!markerValid) {
      markerMismatches.push({
        workItemId,
        issueNumber: issue.number,
        expected: workItemId,
        found: marker.id,
        duplicate: marker.duplicate,
        malformed: marker.malformed,
      });
    }

    const blockedByIssueNumbers = issue.blockedBy.map((b) => b.number).sort((a, b) => a - b);
    const blockedByWorkItemIds = [
      ...new Set(
        issue.blockedBy
          .map((b) => (b.id ? admittedByNodeId.get(b.id) : admittedByIssueNumber.get(b.number)))
          .filter((id): id is string => id !== undefined),
      ),
    ].sort();

    return {
      workItemId,
      kind,
      issueNumber: issue.number,
      issueNodeId: issue.id,
      title: issue.title,
      state: issue.state,
      url: issue.url,
      authorLogin: issue.authorLogin!,
      updatedAt: issue.updatedAt,
      inProject: issue.inProject,
      projectItemId: issue.projectItemId,
      groupOptionId: issue.groupOptionId,
      groupOptionName: issue.groupOptionName,
      seq: issue.seq,
      blockedByWorkItemIds,
      blockedByIssueNumbers,
      markerId: marker.id,
      markerValid,
      groupFieldCreator: issue.groupFieldCreator,
      seqFieldCreator: issue.seqFieldCreator,
    };
  });

  members.sort((a, b) => {
    const ga = a.groupOptionName !== null ? (groupOrder.get(a.groupOptionName) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
    const gb = b.groupOptionName !== null ? (groupOrder.get(b.groupOptionName) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
    if (ga !== gb) return ga - gb;
    const sa = a.seq ?? Number.MAX_SAFE_INTEGER;
    const sb = b.seq ?? Number.MAX_SAFE_INTEGER;
    if (sa !== sb) return sa - sb;
    return a.workItemId.localeCompare(b.workItemId);
  });

  markerMismatches.sort((a, b) => a.workItemId.localeCompare(b.workItemId));

  const withoutFingerprint: Omit<RemotePlanSnapshot, 'fingerprint'> = {
    schema: SNAPSHOT_SCHEMA,
    repo: remote.repo.slug,
    project: remote.selectedProject
      ? {
          id: remote.selectedProject.id,
          number: remote.selectedProject.number,
          title: remote.selectedProject.title,
          url: remote.selectedProject.url,
          groupFieldId: remote.selectedProject.groupField?.id ?? null,
          seqFieldId: remote.selectedProject.seqField?.id ?? null,
          dueDateFieldsUntouched: remote.selectedProject.dueDateFields.map((f) => f.name),
        }
      : null,
    trustedLogins: normalizedLogins,
    groupOptions,
    members,
    excluded,
    markerMismatches,
  };

  return {
    ok: true,
    snapshot: {
      ...withoutFingerprint,
      fingerprint: computeSnapshotFingerprint(withoutFingerprint),
    },
  };
}

// ─── Files plan loader ──────────────────────────────────────────────────

export type FilesPlanGroup = {
  num: string;
  name: string;
  label: string;
  state: 'in-progress' | 'current-plan';
};

export type FilesPlanItem = {
  workItemId: string;
  kind?: 'track' | 'future';
  trackId: string;
  title: string;
  groupNum: string;
  groupLabel: string | null;
  seq: number | null;
  state: 'OPEN' | 'CLOSED';
  blockedBy: string[];
};

export type FilesPlan = {
  roadmapPath: string;
  groups: FilesPlanGroup[];
  items: FilesPlanItem[];
};

export type LoadFilesPlanResult =
  | { ok: true; plan: FilesPlan }
  | {
      ok: false;
      code:
        | 'missing_roadmap'
        | 'roadmap_read_error'
        | 'roadmap_parse_error'
        | 'missing_work_item_id'
        | 'invalid_work_item_id'
        | 'duplicate_work_item_id'
        | 'duplicate_track_heading'
        | 'unresolved_blocker'
        | 'ambiguous_blocker';
      detail: string;
      fix: string;
    };

/**
 * Load the files-mode ROADMAP (plus optional shipped/future archives) and project
 * active Groups, 1-based Seq within each Group, issue state, and resolved `blockedBy`
 * work-item IDs. Fails closed on read/parse errors, missing active `_id:`, or duplicate IDs.
 */
export function loadFilesPlan(repoRoot: string): LoadFilesPlanResult {
  const roadmapPath = findDoc(repoRoot, 'ROADMAP.md');
  if (roadmapPath === null) {
    return {
      ok: false,
      code: 'missing_roadmap',
      detail: `No ROADMAP.md found under ${repoRoot} (checked ROADMAP.md and docs/ROADMAP.md).`,
      fix: 'Run in a repository with ROADMAP.md or docs/ROADMAP.md.',
    };
  }

  let parsed: ReturnType<typeof parseRoadmap>;
  try {
    parsed = parseRoadmap(readFileSync(roadmapPath, 'utf8'));
    const shippedPath = findDoc(repoRoot, 'roadmap-shipped.md');
    if (shippedPath !== null) {
      const shippedParsed = parseRoadmap(readFileSync(shippedPath, 'utf8'), { fromShippedArchive: true });
      parsed = mergeShippedArchive(parsed, shippedParsed);
    }
    const futurePath = findDoc(repoRoot, 'roadmap-future.md');
    if (futurePath !== null) {
      const futureParsed = parseRoadmap(readFileSync(futurePath, 'utf8'));
      parsed = mergeFutureArchive(parsed, futureParsed);
    }
  } catch (error) {
    return {
      ok: false,
      code: 'roadmap_read_error',
      detail: `Failed to read roadmap files under ${repoRoot}: ${error instanceof Error ? error.message : String(error)}`,
      fix: 'Ensure ROADMAP.md and any roadmap archive files are readable UTF-8 text files.',
    };
  }

  if (parsed.errors && parsed.errors.length > 0) {
    const first = parsed.errors[0]!;
    return {
      ok: false,
      code: 'roadmap_parse_error',
      detail: `ROADMAP parse error (${parsed.errors.length} error(s), first: ${first.message}).`,
      fix: 'Run `bin/roadmap-audit` and fix ROADMAP.md structure errors before planning GitHub sync.',
    };
  }

  return projectFilesPlan(roadmapPath, parsed.value);
}

function projectFilesPlan(roadmapPath: string, roadmap: ParsedRoadmap): LoadFilesPlanResult {
  const groups: FilesPlanGroup[] = [];
  const groupByNum = new Map<string, FilesPlanGroup>();

  for (const g of roadmap.groups) {
    if (g.state === 'in-progress' || g.state === 'current-plan') {
      const entry: FilesPlanGroup = {
        num: g.num,
        name: g.name,
        label: `Group ${g.num}: ${g.name}`,
        state: g.state,
      };
      groups.push(entry);
      groupByNum.set(g.num, entry);
    }
  }

  // Map Track labels (e.g. "1A") to all distinct valid work-item IDs for `_blocked-by:` resolution.
  const trackLabelToWorkItemIds = new Map<string, Set<string>>();
  const recordTrackLabelId = (label: string, workItemId: string | undefined): void => {
    if (!workItemId || !isValidWorkItemId(workItemId)) return;
    const key = label.toUpperCase();
    let ids = trackLabelToWorkItemIds.get(key);
    if (!ids) {
      ids = new Set<string>();
      trackLabelToWorkItemIds.set(key, ids);
    }
    ids.add(workItemId);
  };
  for (const t of roadmap.tracks) {
    recordTrackLabelId(t.id, t.workItemId);
  }
  for (const legacy of roadmap.legacyShippedTracks ?? []) {
    recordTrackLabelId(legacy.label, legacy.workItemId);
  }
  for (const extra of roadmap.extraTrackWorkItems ?? []) {
    recordTrackLabelId(extra.label, extra.workItemId);
  }

  // Reject parser-recorded duplicate/malformed _id: diagnostics and repeated Track headings.
  for (const t of roadmap.tracks) {
    if (t.workItemIdError) {
      return {
        ok: false,
        code: 'invalid_work_item_id',
        detail: `Track ${t.id} has a ${t.workItemIdError} _id: line in ROADMAP.md.`,
        fix: 'Keep exactly one valid _id: wi-<hex>_ line per Track in ROADMAP.md.',
      };
    }
  }
  const activeTrackLabels = new Set<string>();
  const shippedTrackLabels = new Set<string>();
  for (const t of roadmap.tracks) {
    if (t.state !== 'shipped') activeTrackLabels.add(t.id.toUpperCase());
    else shippedTrackLabels.add(t.id.toUpperCase());
  }
  for (const legacy of roadmap.legacyShippedTracks ?? []) {
    shippedTrackLabels.add(legacy.label.toUpperCase());
  }

  for (const extra of roadmap.extraTrackWorkItems ?? []) {
    if (extra.workItemIdError) {
      return {
        ok: false,
        code: 'invalid_work_item_id',
        detail: `Track ${extra.label} has a ${extra.workItemIdError} _id: line.`,
        fix: 'Keep exactly one valid _id: wi-<hex>_ line per Track.',
      };
    }
    const label = extra.label.toUpperCase();
    const isExtraShipped = extra.fromShippedArchive === true || extra.shipped === true;
    if (isExtraShipped) {
      shippedTrackLabels.add(label);
    }
    if (activeTrackLabels.has(label) || !isExtraShipped) {
      return {
        ok: false,
        code: 'duplicate_track_heading',
        detail: `Duplicate Track heading "Track ${extra.label}" collides with an active Track.`,
        fix: 'Give every active Track a unique Track heading and _id: wi-<hex>_ line.',
      };
    }
  }
  for (const legacy of roadmap.legacyShippedTracks ?? []) {
    if (legacy.workItemIdError) {
      return {
        ok: false,
        code: 'invalid_work_item_id',
        detail: `Legacy shipped Track ${legacy.label} has a ${legacy.workItemIdError} ID field.`,
        fix: 'Keep at most one valid **ID:** wi-<hex> per legacy shipped Track bullet.',
      };
    }
  }

  // Build set of all known work-item IDs across Tracks, legacy shipped Tracks, and authoritative Future bullets.
  const futureBullets = roadmap.futureBullets ?? [];
  const knownWorkItemIds = new Set<string>();
  for (const t of roadmap.tracks) {
    if (t.workItemId && isValidWorkItemId(t.workItemId)) knownWorkItemIds.add(t.workItemId);
  }
  for (const legacy of roadmap.legacyShippedTracks ?? []) {
    if (legacy.workItemId && isValidWorkItemId(legacy.workItemId)) knownWorkItemIds.add(legacy.workItemId);
  }
  for (const extra of roadmap.extraTrackWorkItems ?? []) {
    if (extra.workItemId && isValidWorkItemId(extra.workItemId)) knownWorkItemIds.add(extra.workItemId);
  }
  for (const bullet of futureBullets) {
    const parsedId = extractInlineBulletId(bullet);
    if (parsedId?.id && !parsedId.duplicate && isValidWorkItemId(parsedId.id)) {
      knownWorkItemIds.add(parsedId.id);
    }
  }

  const missingIds: string[] = [];
  for (const t of roadmap.tracks) {
    if (t.state !== 'shipped' && (!t.workItemId || !isValidWorkItemId(t.workItemId))) {
      missingIds.push(`Track ${t.id}`);
    }
  }
  if (missingIds.length > 0) {
    return {
      ok: false,
      code: 'missing_work_item_id',
      detail: `Active Track(s) missing a valid _id: wi-<hex>_ line: ${missingIds.join(', ')}`,
      fix: 'Run `bin/roadmap-id migrate <repo>` to assign canonical work-item IDs before planning GitHub sync.',
    };
  }

  const seqByGroup = new Map<string, number>();
  const items: FilesPlanItem[] = [];
  const seenWorkItemIds = new Map<string, string>();

  for (const t of roadmap.tracks) {
    if (!t.workItemId || !isValidWorkItemId(t.workItemId)) continue;
    const prevOwner = seenWorkItemIds.get(t.workItemId);
    if (prevOwner !== undefined) {
      return {
        ok: false,
        code: 'duplicate_work_item_id',
        detail: `Duplicate work-item ID "${t.workItemId}" on Track ${prevOwner} and Track ${t.id}.`,
        fix: 'Ensure every Track in ROADMAP.md and shipped archives has a unique _id: wi-<hex>_ line.',
      };
    }
    seenWorkItemIds.set(t.workItemId, t.id);

    const isActive = t.state !== 'shipped';
    let seq: number | null = null;
    let groupLabel: string | null = null;

    if (isActive) {
      const nextSeq = (seqByGroup.get(t.groupNum) ?? 0) + 1;
      seqByGroup.set(t.groupNum, nextSeq);
      seq = nextSeq;
      groupLabel = groupByNum.get(t.groupNum)?.label ?? `Group ${t.groupNum}`;
    }

    if (isActive && t.blockedByMalformed && t.blockedByMalformed.length > 0) {
      return {
        ok: false,
        code: 'unresolved_blocker',
        detail: `Track ${t.id} declares malformed _blocked-by: reference(s): ${t.blockedByMalformed.join(', ')}.`,
        fix: 'Fix malformed _blocked-by: entries to reference valid Track labels or canonical wi-<hex> IDs.',
      };
    }

    const blockedByResolved = new Set<string>();
    for (const rawRef of t.blockedBy) {
      const trimmed = rawRef.trim();
      if (trimmed === '') continue;
      if (isValidWorkItemId(trimmed)) {
        if (isActive && trimmed === t.workItemId) {
          return {
            ok: false,
            code: 'unresolved_blocker',
            detail: `Track ${t.id} declares self-referential _blocked-by: "${trimmed}".`,
            fix: 'Remove the self-reference from _blocked-by:.',
          };
        }
        if (isActive && !knownWorkItemIds.has(trimmed)) {
          return {
            ok: false,
            code: 'unresolved_blocker',
            detail: `Track ${t.id} declares unknown _blocked-by: work-item ID "${trimmed}".`,
            fix: 'Reference an existing Track or Future work-item ID in _blocked-by:.',
          };
        }
        blockedByResolved.add(trimmed);
        continue;
      }
      const trackMatch = /^(?:Track\s+)?([0-9]+[A-Z](?:\.[0-9]+)?)$/i.exec(trimmed);
      if (trackMatch) {
        const labelKey = trackMatch[1]!.toUpperCase();
        const mappedIds = trackLabelToWorkItemIds.get(labelKey);
        if (mappedIds && mappedIds.size > 1) {
          if (isActive) {
            const sortedIds = [...mappedIds].sort().join(', ');
            return {
              ok: false,
              code: 'ambiguous_blocker',
              detail: `Track ${t.id} declares _blocked-by: "${trimmed}", but Track ${labelKey} labels ${mappedIds.size} work items (${sortedIds}).`,
              fix: 'Name the intended blocker by its canonical wi-<hex> ID in _blocked-by:.',
            };
          }
          continue;
        }
        if (mappedIds && mappedIds.size === 1) {
          const [mapped] = mappedIds;
          if (isActive && mapped === t.workItemId) {
            return {
              ok: false,
              code: 'unresolved_blocker',
              detail: `Track ${t.id} declares self-referential _blocked-by: "${trimmed}".`,
              fix: 'Remove the self-reference from _blocked-by:.',
            };
          }
          blockedByResolved.add(mapped!);
          continue;
        }
        // A shipped/archived Track that predates work-item IDs is already landed.
        if (shippedTrackLabels.has(labelKey)) {
          continue;
        }
      }
      if (isActive) {
        return {
          ok: false,
          code: 'unresolved_blocker',
          detail: `Track ${t.id} declares unresolved _blocked-by: reference "${trimmed}".`,
          fix: 'Reference an existing Track label with a valid _id: or a canonical wi-<hex> ID in _blocked-by:.',
        };
      }
    }

    items.push({
      workItemId: t.workItemId,
      kind: 'track',
      trackId: t.id,
      title: `Track ${t.id}: ${t.title}`,
      groupNum: t.groupNum,
      groupLabel,
      seq,
      state: isActive ? 'OPEN' : 'CLOSED',
      blockedBy: [...blockedByResolved].sort(),
    });
  }

  for (const legacy of roadmap.legacyShippedTracks ?? []) {
    if (!legacy.workItemId || !isValidWorkItemId(legacy.workItemId)) continue;
    const prevOwner = seenWorkItemIds.get(legacy.workItemId);
    if (prevOwner !== undefined) {
      return {
        ok: false,
        code: 'duplicate_work_item_id',
        detail: `Duplicate work-item ID "${legacy.workItemId}" on Track ${prevOwner} and legacy shipped Track ${legacy.label}.`,
        fix: 'Ensure every Track in ROADMAP.md and shipped archives has a unique work-item ID.',
      };
    }
    seenWorkItemIds.set(legacy.workItemId, legacy.label);
    items.push({
      workItemId: legacy.workItemId,
      kind: 'track',
      trackId: legacy.label,
      title: `Track ${legacy.label}`,
      groupNum: '0',
      groupLabel: null,
      seq: null,
      state: 'CLOSED',
      blockedBy: [],
    });
  }

  for (const extra of roadmap.extraTrackWorkItems ?? []) {
    if (!extra.workItemId || !isValidWorkItemId(extra.workItemId)) continue;
    const prevOwner = seenWorkItemIds.get(extra.workItemId);
    if (prevOwner !== undefined) {
      return {
        ok: false,
        code: 'duplicate_work_item_id',
        detail: `Duplicate work-item ID "${extra.workItemId}" on Track ${prevOwner} and recycled shipped Track ${extra.label}.`,
        fix: 'Ensure every Track in ROADMAP.md and shipped archives has a unique work-item ID.',
      };
    }
    seenWorkItemIds.set(extra.workItemId, extra.label);
    items.push({
      workItemId: extra.workItemId,
      kind: 'track',
      trackId: extra.label,
      title: `Track ${extra.label}`,
      groupNum: '0',
      groupLabel: null,
      seq: null,
      state: 'CLOSED',
      blockedBy: [],
    });
  }

  // Project authoritative Future bullets that carry a valid canonical work-item ID.
  for (const bullet of futureBullets) {
    const parsedId = extractInlineBulletId(bullet);
    if (parsedId === null) continue;
    if (parsedId.duplicate || parsedId.id === null || !isValidWorkItemId(parsedId.id)) {
      return {
        ok: false,
        code: 'invalid_work_item_id',
        detail: `Future bullet has a malformed or duplicate _id: in ROADMAP.md / roadmap-future.md.`,
        fix: 'Keep at most one valid _id: wi-<hex>_ per Future bullet.',
      };
    }
    const prevOwner = seenWorkItemIds.get(parsedId.id);
    if (prevOwner !== undefined) {
      return {
        ok: false,
        code: 'duplicate_work_item_id',
        detail: `Duplicate work-item ID "${parsedId.id}" on ${prevOwner} and Future bullet.`,
        fix: 'Ensure every Track and Future item has a unique _id: wi-<hex>_.',
      };
    }
    seenWorkItemIds.set(parsedId.id, `Future(${parsedId.id})`);
    const parts = futureBulletParts(bullet);
    const title = parts.title.trim() || parsedId.id;
    items.push({
      workItemId: parsedId.id,
      kind: 'future',
      trackId: 'Future',
      title,
      groupNum: 'future',
      groupLabel: null,
      seq: null,
      state: 'OPEN',
      blockedBy: [],
    });
  }

  return {
    ok: true,
    plan: {
      roadmapPath,
      groups,
      items,
    },
  };
}

// ─── External staging writer ────────────────────────────────────────────

function sanitizeHeadingText(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function sanitizeOpenTrackTitle(raw: string): string {
  return sanitizeHeadingText(raw)
    .replace(/(?:✓\s*)+(Complete|Shipped)(?:\s*\([^)]*\))?/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeFutureBulletTitle(raw: string): string {
  return sanitizeHeadingText(raw)
    .replace(/\*\*/g, '')
    .replace(/(?<![A-Za-z0-9])[_*]*id[_*]*:[\s*_]*wi-[A-Za-z0-9-]+[*_]*/gi, '[id-removed]')
    .trim();
}

function stripTrackHeadingPrefix(title: string): { trackId: string | null; cleanTitle: string } {
  const normalized = sanitizeHeadingText(title);
  const m = /^Track\s+([0-9]+[A-Z](?:\.[0-9]+)?)\s*[:—–-]\s*(.+)$/i.exec(normalized);
  if (!m) return { trackId: null, cleanTitle: normalized };
  return { trackId: m[1]!.toUpperCase(), cleanTitle: m[2]!.trim() };
}

function indexToTrackSuffix(index: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const base = letters[index % 26]!;
  const cycle = Math.floor(index / 26);
  return cycle === 0 ? base : `${base}.${cycle}`;
}

function allocateTrackId(
  groupNum: string,
  parsedTrackId: string | null,
  startIdx: number,
  usedTrackIds: Set<string>,
): string {
  if (parsedTrackId !== null && !usedTrackIds.has(parsedTrackId)) {
    usedTrackIds.add(parsedTrackId);
    return parsedTrackId;
  }
  let candidateIdx = startIdx;
  let trackId = `${groupNum}${indexToTrackSuffix(candidateIdx++)}`;
  while (usedTrackIds.has(trackId)) {
    trackId = `${groupNum}${indexToTrackSuffix(candidateIdx++)}`;
  }
  usedTrackIds.add(trackId);
  return trackId;
}

/**
 * Render a staged v2 `ROADMAP.md` from a `RemotePlanSnapshot` that `parseRoadmap()`
 * parses cleanly, ordered by Project `Group` single-select option order and ascending `Seq`.
 */
export function renderStagedRoadmap(snapshot: RemotePlanSnapshot): string {
  const lines: string[] = [
    '# Roadmap (Staged from GitHub)',
    '',
    `<!-- roadmap-gh:snapshot-fingerprint=${snapshot.fingerprint} -->`,
    '',
  ];

  const openTrackMembers = snapshot.members.filter((m) => m.state !== 'CLOSED' && m.kind !== 'future');
  const openFutureMembers = snapshot.members.filter((m) => m.state !== 'CLOSED' && m.kind === 'future');
  const closedMembers = snapshot.members.filter((m) => m.state === 'CLOSED');

  lines.push('## Current Plan', '');

  // Group open track members by Group option order, plus an Unassigned bucket if needed.
  const orderedGroups: Array<{ label: string; members: PlanMember[] }> = [];
  const byGroup = new Map<string, PlanMember[]>();
  for (const opt of snapshot.groupOptions) {
    const bucket: PlanMember[] = [];
    byGroup.set(opt.name, bucket);
    orderedGroups.push({ label: opt.name, members: bucket });
  }
  const unassigned: PlanMember[] = [];
  for (const m of openTrackMembers) {
    if (m.groupOptionName && byGroup.has(m.groupOptionName)) {
      byGroup.get(m.groupOptionName)!.push(m);
    } else if (m.groupOptionName) {
      const bucket = [m];
      byGroup.set(m.groupOptionName, bucket);
      orderedGroups.push({ label: m.groupOptionName, members: bucket });
    } else {
      unassigned.push(m);
    }
  }
  if (unassigned.length > 0) {
    orderedGroups.push({ label: 'Unassigned', members: unassigned });
  }

  let fallbackGroupNum = 1;
  const usedGroupNums = new Set<string>();
  const usedTrackIds = new Set<string>();

  for (const group of orderedGroups) {
    if (group.members.length === 0) continue;

    let groupNum: string;
    let groupTitle: string;
    const cleanLabel = sanitizeHeadingText(group.label);
    const prefix = /^Group\s+(\d+)\s*[:—–-]\s*(.+)$/i.exec(cleanLabel);
    if (prefix && !usedGroupNums.has(prefix[1]!)) {
      groupNum = prefix[1]!;
      groupTitle = sanitizeOpenTrackTitle(prefix[2]!.trim());
    } else {
      while (usedGroupNums.has(String(fallbackGroupNum))) fallbackGroupNum++;
      groupNum = String(fallbackGroupNum++);
      groupTitle = sanitizeOpenTrackTitle(cleanLabel);
    }
    usedGroupNums.add(groupNum);

    lines.push(`### Group ${groupNum}: ${groupTitle}`, '');

    const sortedMembers = [...group.members].sort((a, b) => {
      const sa = a.seq ?? Number.MAX_SAFE_INTEGER;
      const sb = b.seq ?? Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return a.workItemId.localeCompare(b.workItemId);
    });

    sortedMembers.forEach((member, idx) => {
      const { trackId: parsedTrackId, cleanTitle } = stripTrackHeadingPrefix(member.title);
      const trackId = allocateTrackId(groupNum, parsedTrackId, idx, usedTrackIds);
      const safeTitle = sanitizeOpenTrackTitle(cleanTitle);

      lines.push(`#### Track ${trackId}: ${safeTitle}`);
      lines.push(`_id: ${member.workItemId}_`);
      if (member.blockedByWorkItemIds.length > 0) {
        lines.push(`_blocked-by: ${member.blockedByWorkItemIds.join(', ')}_`);
      }
      lines.push('');
    });
  }

  if (openFutureMembers.length > 0) {
    lines.push('## Future', '');
    for (const member of openFutureMembers) {
      const safeTitle = sanitizeFutureBulletTitle(member.title) || member.workItemId;
      lines.push(`- **${safeTitle}** — **ID:** ${member.workItemId}`);
    }
    lines.push('');
  }

  if (closedMembers.length > 0) {
    lines.push('## Shipped', '');
    let shippedGroupNum = 900;
    while (usedGroupNums.has(String(shippedGroupNum))) shippedGroupNum++;
    lines.push(`### Group ${shippedGroupNum}: Closed on GitHub`, '');
    closedMembers.forEach((member, idx) => {
      const { trackId: parsedTrackId, cleanTitle } = stripTrackHeadingPrefix(member.title);
      const trackId = allocateTrackId(String(shippedGroupNum), parsedTrackId, idx, usedTrackIds);
      lines.push(`#### Track ${trackId}: ${sanitizeHeadingText(cleanTitle)} ✓ Shipped`);
      lines.push(`_id: ${member.workItemId}_`);
      lines.push('');
    });
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

export type WriteStagingResult = {
  stagingDir: string;
  snapshotPath: string;
  roadmapPath: string;
};

function assertSafeTargetFile(filePath: string): void {
  try {
    const st = lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile()) {
      throw new Error(`Refusing non-regular or symlinked staging target "${filePath}".`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code === 'ENOENT') {
      return;
    }
    throw error;
  }
}

export class UnsafeStagingDirError extends Error {
  override name = 'UnsafeStagingDirError';
}

const MAX_STAGING_SYMLINK_HOPS = 40;

function checkAncestorDirSafety(
  stagingDir: string,
  dirPath: string,
  st: ReturnType<typeof lstatSync>,
  currentUid: number | null,
): void {
  if ((st.mode & 0o022) !== 0 && (st.mode & 0o1000) === 0) {
    throw new UnsafeStagingDirError(
      `Staging directory "${stagingDir}" has group- or world-writable ancestor "${dirPath}" without sticky bit.`,
    );
  }
  if (currentUid !== null && st.uid !== currentUid && st.uid !== 0) {
    throw new UnsafeStagingDirError(
      `Staging directory "${stagingDir}" has ancestor "${dirPath}" owned by another user (uid ${st.uid}).`,
    );
  }
}

function stripTrailingDotSegments(p: string): string {
  const root = parse(p).root;
  const isWin = process.platform === 'win32';
  let s = p;
  while (s.length > root.length) {
    if (s.endsWith('/') || (isWin && s.endsWith('\\'))) {
      s = s.slice(0, -1);
    } else if (s.endsWith('/.') || (isWin && s.endsWith('\\.'))) {
      s = s.slice(0, -2);
    } else {
      break;
    }
  }
  return s.length < root.length ? root : s;
}

export function assertNoReplaceableAncestor(stagingDir: string): string {
  const absRaw = stripTrailingDotSegments(
    isAbsolute(stagingDir) ? stagingDir : `${process.cwd()}/${stagingDir}`,
  );
  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  const splitRe = process.platform === 'win32' ? /[\\/]+/ : /\/+/;

  // Split raw path without collapsing `..` lexically, so `symlink/..` is checked physically.
  let cur = parse(absRaw).root;
  const allSegs = absRaw.slice(cur.length).split(splitRe).filter((seg) => seg !== '' && seg !== '.');
  if (allSegs.length === 0) return cur;

  // Walk all ancestor segments. If the final segment is `..`, walk every segment so the
  // physical target directory is resolved accurately rather than dropping `..`.
  const endsWithParentRef = allSegs[allSegs.length - 1] === '..';
  const leafSeg = endsWithParentRef ? null : allSegs[allSegs.length - 1]!;
  const queue = endsWithParentRef ? [...allSegs] : allSegs.slice(0, -1);

  try {
    const rootStat = lstatSync(cur);
    checkAncestorDirSafety(stagingDir, cur, rootStat, currentUid);
  } catch (error) {
    if (error instanceof UnsafeStagingDirError) throw error;
    if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') throw error;
  }

  let hops = 0;

  while (queue.length > 0) {
    const seg = queue.shift()!;
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      cur = dirname(cur);
      try {
        const upStat = lstatSync(cur);
        checkAncestorDirSafety(stagingDir, cur, upStat, currentUid);
      } catch (error) {
        if (error instanceof UnsafeStagingDirError) throw error;
        if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') throw error;
      }
      continue;
    }

    const next = join(cur, seg);
    let st: ReturnType<typeof lstatSync>;
    try {
      st = lstatSync(next);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT') {
        // Refuse `..` after a missing component so lexical/physical resolution cannot diverge.
        if (queue.includes('..')) {
          throw new UnsafeStagingDirError(
            `Staging directory "${stagingDir}" traverses ".." after missing ancestor "${next}".`,
          );
        }
        cur = join(next, ...queue.filter((s) => s !== '' && s !== '.'));
        break;
      }
      throw error;
    }

    if (st.isSymbolicLink()) {
      if (currentUid !== null && st.uid !== currentUid && st.uid !== 0) {
        throw new UnsafeStagingDirError(
          `Staging directory "${stagingDir}" traverses symlink "${next}" owned by another user (uid ${st.uid}).`,
        );
      }
      if (++hops > MAX_STAGING_SYMLINK_HOPS) {
        throw new UnsafeStagingDirError(
          `Staging directory "${stagingDir}" has too many levels of symbolic links at "${next}".`,
        );
      }
      const linkTarget = readlinkSync(next);
      if (isAbsolute(linkTarget)) {
        cur = parse(linkTarget).root;
        try {
          const rootStat = lstatSync(cur);
          checkAncestorDirSafety(stagingDir, cur, rootStat, currentUid);
        } catch (error) {
          if (error instanceof UnsafeStagingDirError) throw error;
          if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') throw error;
        }
        queue.unshift(...linkTarget.slice(cur.length).split(splitRe));
      } else {
        queue.unshift(...linkTarget.split(splitRe));
      }
      continue;
    }

    if (!st.isDirectory()) {
      throw new UnsafeStagingDirError(
        `Staging directory "${stagingDir}" has non-directory ancestor "${next}".`,
      );
    }
    checkAncestorDirSafety(stagingDir, next, st, currentUid);
    cur = realpathSync(next);
  }

  return leafSeg === null ? cur : join(cur, leafSeg);
}

export function assertSafeStagingPath(stagingDir: string): string {
  const physicalTarget = assertNoReplaceableAncestor(stagingDir);
  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  try {
    const st = lstatSync(physicalTarget);
    if (st.isSymbolicLink() || !st.isDirectory()) {
      throw new UnsafeStagingDirError(`Staging path "${physicalTarget}" is not a regular directory.`);
    }
    if (currentUid !== null && st.uid !== currentUid && st.uid !== 0) {
      throw new UnsafeStagingDirError(
        `Staging directory "${physicalTarget}" is owned by another user (uid ${st.uid}).`,
      );
    }
    if ((st.mode & 0o022) !== 0) {
      throw new UnsafeStagingDirError(
        `Staging directory "${physicalTarget}" is group- or world-writable; pass a private (0700) directory.`,
      );
    }
    return realpathSync(physicalTarget);
  } catch (error) {
    if (error instanceof UnsafeStagingDirError) throw error;
    if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') {
      throw error;
    }
  }
  return physicalTarget;
}

function mkdirStagingPathSafely(stagingDir: string, currentUid: number | null): boolean {
  const missing: string[] = [];
  let cursor = stagingDir;
  while (true) {
    try {
      const existingStat = lstatSync(cursor);
      if (existingStat.isSymbolicLink() || !existingStat.isDirectory()) {
        throw new UnsafeStagingDirError(`Staging path component "${cursor}" is not a regular directory.`);
      }
      if (currentUid !== null && existingStat.uid !== currentUid && existingStat.uid !== 0) {
        throw new UnsafeStagingDirError(
          `Staging path component "${cursor}" is owned by another user (uid ${existingStat.uid}).`,
        );
      }
      if (cursor === stagingDir) {
        if ((existingStat.mode & 0o022) !== 0) {
          throw new UnsafeStagingDirError(
            `Staging directory "${cursor}" is group- or world-writable; pass a private (0700) directory.`,
          );
        }
      } else if ((existingStat.mode & 0o022) !== 0 && (existingStat.mode & 0o1000) === 0) {
        throw new UnsafeStagingDirError(
          `Staging directory "${stagingDir}" has group- or world-writable ancestor "${cursor}" without sticky bit.`,
        );
      }
      break;
    } catch (error) {
      if (error instanceof UnsafeStagingDirError) throw error;
      if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') {
        throw error;
      }
      missing.push(cursor);
      const parent = dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
  }
  let createdLeaf = false;
  for (let i = missing.length - 1; i >= 0; i--) {
    const seg = missing[i]!;
    try {
      mkdirSync(seg, { mode: 0o700 });
      const createdStat = lstatSync(seg);
      if (createdStat.isSymbolicLink() || !createdStat.isDirectory()) {
        throw new UnsafeStagingDirError(`Staging path component "${seg}" is not a regular directory.`);
      }
      if (currentUid !== null && createdStat.uid !== currentUid && createdStat.uid !== 0) {
        throw new UnsafeStagingDirError(
          `Staging path component "${seg}" is owned by another user (uid ${createdStat.uid}).`,
        );
      }
      if ((createdStat.mode & 0o777) !== 0o700) {
        chmodSync(seg, 0o700);
      }
      if (seg === stagingDir) {
        createdLeaf = true;
      }
    } catch (error) {
      if (error instanceof UnsafeStagingDirError) throw error;
      if ((error as NodeJS.ErrnoException | null)?.code !== 'EEXIST') {
        throw error;
      }
      const st = lstatSync(seg);
      if (st.isSymbolicLink() || !st.isDirectory()) {
        throw new UnsafeStagingDirError(`Staging path component "${seg}" is not a regular directory.`);
      }
      if (currentUid !== null && st.uid !== currentUid && st.uid !== 0) {
        throw new UnsafeStagingDirError(
          `Staging path component "${seg}" is owned by another user (uid ${st.uid}).`,
        );
      }
      if ((st.mode & 0o022) !== 0) {
        throw new UnsafeStagingDirError(
          `Staging path component "${seg}" is group- or world-writable; pass a private (0700) directory.`,
        );
      }
    }
  }
  return createdLeaf;
}

/**
 * Write `snapshot.json` and `ROADMAP.md` as plain files in `stagingDir` via
 * temp-file write (mode `0600`) + rename, with owner-only directory permissions (`0700`).
 * Uses no symlinks, no generations directory, and no recursive or directory-wide deletes.
 */
export function writeStagingFiles(
  stagingDir: string,
  snapshot: RemotePlanSnapshot,
  options?: { verifyContainment?: () => void; rawStagingPath?: string },
): WriteStagingResult {
  if (stagingDir.trim() === '') {
    throw new Error('Staging path cannot be empty.');
  }
  const rawInputStagingDir = stagingDir;
  // Render both payloads completely before touching the filesystem.
  const snapshotContent = `${JSON.stringify(snapshot, null, 2)}\n`;
  const roadmapContent = renderStagedRoadmap(snapshot);

  // Verify containment and path safety before touching the filesystem.
  if (options?.verifyContainment) {
    options.verifyContainment();
  }
  const rawPhysical =
    options?.rawStagingPath !== undefined ? assertSafeStagingPath(options.rawStagingPath) : null;
  stagingDir = assertSafeStagingPath(rawInputStagingDir);
  if (rawPhysical !== null && rawPhysical !== stagingDir) {
    throw new UnsafeStagingDirError(
      `Staging path "${options!.rawStagingPath}" resolved to "${rawPhysical}", which differs from verified staging directory "${stagingDir}".`,
    );
  }
  let existedBefore = false;
  try {
    const pre = lstatSync(stagingDir);
    if (pre.isSymbolicLink() || !pre.isDirectory()) {
      throw new UnsafeStagingDirError(`Staging path "${stagingDir}" is not a regular directory.`);
    }
    existedBefore = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') {
      throw error;
    }
  }

  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  let createdLeaf = false;
  if (!existedBefore) {
    createdLeaf = mkdirStagingPathSafely(stagingDir, currentUid);
  }
  if (options?.verifyContainment) {
    options.verifyContainment();
  }
  if (options?.rawStagingPath !== undefined) {
    assertNoReplaceableAncestor(options.rawStagingPath);
  }
  assertNoReplaceableAncestor(stagingDir);
  const stagingLstat = lstatSync(stagingDir);
  if (stagingLstat.isSymbolicLink() || !stagingLstat.isDirectory()) {
    throw new UnsafeStagingDirError(`Staging path "${stagingDir}" is not a regular directory.`);
  }
  if (currentUid !== null && stagingLstat.uid !== currentUid && stagingLstat.uid !== 0) {
    throw new UnsafeStagingDirError(
      `Staging directory "${stagingDir}" is owned by another user (uid ${stagingLstat.uid}).`,
    );
  }
  if (createdLeaf) {
    if ((stagingLstat.mode & 0o777) !== 0o700) {
      chmodSync(stagingDir, 0o700);
    }
  } else if ((stagingLstat.mode & 0o022) !== 0) {
    throw new UnsafeStagingDirError(
      `Staging directory "${stagingDir}" is group- or world-writable; pass a private (0700) directory.`,
    );
  }

  const snapshotPath = join(stagingDir, 'snapshot.json');
  const roadmapPath = join(stagingDir, 'ROADMAP.md');
  assertSafeTargetFile(snapshotPath);
  assertSafeTargetFile(roadmapPath);

  const suffix = randomBytes(6).toString('hex');
  const snapshotTmp = `${snapshotPath}.tmp.${suffix}`;
  const roadmapTmp = `${roadmapPath}.tmp.${suffix}`;

  try {
    writeFileSync(snapshotTmp, snapshotContent, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    writeFileSync(roadmapTmp, roadmapContent, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    renameSync(snapshotTmp, snapshotPath);
    renameSync(roadmapTmp, roadmapPath);
  } catch (error) {
    rmSync(snapshotTmp, { force: true });
    rmSync(roadmapTmp, { force: true });
    throw error;
  }

  return { stagingDir, snapshotPath, roadmapPath };
}

// ─── Minimal diff engine (`plan`) ───────────────────────────────────────

export type GroupOptionPlanEntry = {
  id: string | null;
  name: string;
  action: 'keep' | 'rename' | 'add';
  previousName?: string;
};

export type GroupFieldOptionsDiff = {
  changed: boolean;
  reordered: boolean;
  options: GroupOptionPlanEntry[];
};

export type PlanDiff = {
  schema: typeof PLAN_SCHEMA;
  status: 'in-sync' | 'changes';
  repo: string;
  projectNumber: number | null;
  snapshotFingerprint: string;
  dueDateFieldsUntouched: string[];
  excludedSummary: {
    unmapped: number;
    untrustedAuthor: number;
    missingFromGitHub: number;
    nodeIdMismatch: number;
  };
  totalOperations: number;
  operations: {
    groupFieldOptions: GroupFieldOptionsDiff;
    issuesCreate: Array<{
      workItemId: string;
      trackId: string;
      title: string;
      bodyMarker: string;
      group: string | null;
      seq: number | null;
      blockedBy: string[];
    }>;
    issuesUpdate: Array<{
      workItemId: string;
      issueNumber: number;
      titleChanged: boolean;
      markerFixNeeded: boolean;
      currentTitle: string;
      desiredTitle: string;
      desiredMarker: string;
    }>;
    issuesClose: Array<{
      workItemId: string;
      issueNumber: number;
      title: string;
    }>;
    issuesReopen: Array<{
      workItemId: string;
      issueNumber: number;
      title: string;
    }>;
    projectItemsAdd: Array<{
      workItemId: string;
      issueNumber: number;
    }>;
    fieldUpdates: Array<{
      workItemId: string;
      issueNumber: number;
      group?: { from: string | null; to: string | null };
      seq?: { from: number | null; to: number | null };
    }>;
    blockedByAdd: Array<{
      workItemId: string;
      issueNumber: number;
      blockerWorkItemId: string;
    }>;
    blockedByRemove: Array<{
      workItemId: string;
      issueNumber: number;
      blockerWorkItemId: string;
    }>;
  };
};

function groupPrefixKey(label: string): string | null {
  const m = GROUP_LABEL_PREFIX_RE.exec(label.trim());
  return m ? `group:${m[1]!}` : null;
}

function computeGroupFieldOptionsDiff(
  desiredGroups: FilesPlanGroup[],
  existingOptions: ProjectSingleSelectOption[],
): GroupFieldOptionsDiff {
  const byExactName = new Map<string, ProjectSingleSelectOption>();
  const byPrefix = new Map<string, ProjectSingleSelectOption>();

  for (const opt of existingOptions) {
    byExactName.set(opt.name, opt);
    const key = groupPrefixKey(opt.name);
    if (key !== null && !byPrefix.has(key)) {
      byPrefix.set(key, opt);
    }
  }

  const desiredEntries: GroupOptionPlanEntry[] = [];
  const usedIds = new Set<string>();

  for (const g of desiredGroups) {
    const exact = byExactName.get(g.label);
    if (exact && !usedIds.has(exact.id)) {
      usedIds.add(exact.id);
      desiredEntries.push({ id: exact.id, name: g.label, action: 'keep' });
      continue;
    }
    const prefixKey = groupPrefixKey(g.label);
    const byNum = prefixKey ? byPrefix.get(prefixKey) : undefined;
    if (byNum && !usedIds.has(byNum.id)) {
      usedIds.add(byNum.id);
      desiredEntries.push({
        id: byNum.id,
        name: g.label,
        action: byNum.name === g.label ? 'keep' : 'rename',
        ...(byNum.name !== g.label ? { previousName: byNum.name } : {}),
      });
      continue;
    }
    desiredEntries.push({ id: null, name: g.label, action: 'add' });
  }

  // Interleave matched roadmap options (in desiredGroups order) into the existing
  // roadmap-occupied slots and insert new (`action === 'add'`) Groups at their ROADMAP.md
  // position immediately before the next matched roadmap slot, preserving unrelated
  // non-roadmap board options (e.g. "Triage") in their original positions.
  const matchedDesired = desiredEntries.filter((e) => e.id !== null);
  const addsBeforeMatch: GroupOptionPlanEntry[][] = Array.from(
    { length: matchedDesired.length + 1 },
    () => [],
  );
  let slotIdx = 0;
  for (const entry of desiredEntries) {
    if (entry.id === null) {
      addsBeforeMatch[slotIdx]!.push(entry);
    } else {
      slotIdx += 1;
    }
  }

  const planned: GroupOptionPlanEntry[] = [];
  let matchedCursor = 0;
  for (const opt of existingOptions) {
    if (usedIds.has(opt.id)) {
      for (const added of addsBeforeMatch[matchedCursor]!) {
        planned.push(added);
      }
      planned.push(matchedDesired[matchedCursor]!);
      matchedCursor += 1;
    } else {
      planned.push({ id: opt.id, name: opt.name, action: 'keep' });
    }
  }
  for (const added of addsBeforeMatch[matchedDesired.length]!) {
    planned.push(added);
  }

  // Check whether the ordered sequence of desired roadmap options changed.
  const hasAddOrRename = desiredEntries.some((p) => p.action !== 'keep');
  const existingOrder = existingOptions.map((o) => o.id);
  const matchedOrder = matchedDesired.map((p) => p.id!);
  let reordered = false;
  let lastIdx = -1;
  for (const id of matchedOrder) {
    const idx = existingOrder.indexOf(id);
    if (idx < lastIdx) {
      reordered = true;
      break;
    }
    lastIdx = idx;
  }

  return {
    changed: hasAddOrRename || reordered,
    reordered,
    options: planned,
  };
}

/**
 * Compute the minimal diff from `filesPlan` against `remoteSnapshot`.
 *
 * Never emits operations on GitHub's due-date / Date field and never touches
 * unmapped or untrusted issues.
 */
export function computePlanDiff(
  filesPlan: FilesPlan,
  snapshot: RemotePlanSnapshot,
): PlanDiff {
  const groupFieldOptions = computeGroupFieldOptionsDiff(filesPlan.groups, snapshot.groupOptions);
  const plannedOptionIdByLabel = new Map<string, string>();
  for (const opt of groupFieldOptions.options) {
    if (opt.id !== null) {
      plannedOptionIdByLabel.set(opt.name, opt.id);
    }
  }

  const memberById = new Map<string, PlanMember>();
  for (const m of snapshot.members) {
    memberById.set(m.workItemId, m);
  }
  const excludedMappedIds = new Set<string>([
    ...snapshot.excluded.untrustedAuthor.map((e) => e.workItemId),
    ...(snapshot.excluded.nodeIdMismatch ?? []).map((e) => e.workItemId),
  ]);

  // Precompute valid blocker targets: either an admitted remote member or an active item scheduled for creation.
  const validBlockerTargets = new Set<string>(memberById.keys());
  for (const item of filesPlan.items) {
    if (item.state === 'OPEN' && !memberById.has(item.workItemId) && !excludedMappedIds.has(item.workItemId)) {
      validBlockerTargets.add(item.workItemId);
    }
  }

  const issuesCreate: PlanDiff['operations']['issuesCreate'] = [];
  const issuesUpdate: PlanDiff['operations']['issuesUpdate'] = [];
  const issuesClose: PlanDiff['operations']['issuesClose'] = [];
  const issuesReopen: PlanDiff['operations']['issuesReopen'] = [];
  const projectItemsAdd: PlanDiff['operations']['projectItemsAdd'] = [];
  const fieldUpdates: PlanDiff['operations']['fieldUpdates'] = [];
  const blockedByAdd: PlanDiff['operations']['blockedByAdd'] = [];
  const blockedByRemove: PlanDiff['operations']['blockedByRemove'] = [];

  for (const item of filesPlan.items) {
    const remote = memberById.get(item.workItemId);

    if (item.state === 'CLOSED') {
      if (remote) {
        if (remote.state !== 'CLOSED') {
          issuesClose.push({
            workItemId: item.workItemId,
            issueNumber: remote.issueNumber,
            title: item.title,
          });
        }
        if (!remote.markerValid) {
          issuesUpdate.push({
            workItemId: item.workItemId,
            issueNumber: remote.issueNumber,
            titleChanged: false,
            markerFixNeeded: true,
            currentTitle: remote.title,
            desiredTitle: remote.title,
            desiredMarker: formatWorkItemMarker(item.workItemId),
          });
        }
      }
      continue;
    }

    // Active (OPEN) Track or Future item
    const safeDesiredBlockers = item.blockedBy.filter(
      (bId) => !excludedMappedIds.has(bId) && validBlockerTargets.has(bId),
    );
    if (!remote) {
      // Do not propose creating a duplicate issue if this workItemId is already
      // mapped to an existing issue that was excluded by trust or node-ID policy.
      if (excludedMappedIds.has(item.workItemId)) {
        continue;
      }
      issuesCreate.push({
        workItemId: item.workItemId,
        trackId: item.trackId,
        title: item.title,
        bodyMarker: formatWorkItemMarker(item.workItemId),
        group: item.groupLabel,
        seq: item.seq,
        blockedBy: safeDesiredBlockers,
      });
      continue;
    }

    if (remote.state !== 'OPEN') {
      issuesReopen.push({
        workItemId: item.workItemId,
        issueNumber: remote.issueNumber,
        title: item.title,
      });
    }

    const titleChanged = remote.title !== item.title;
    const markerFixNeeded = !remote.markerValid;
    if (titleChanged || markerFixNeeded) {
      issuesUpdate.push({
        workItemId: item.workItemId,
        issueNumber: remote.issueNumber,
        titleChanged,
        markerFixNeeded,
        currentTitle: remote.title,
        desiredTitle: item.title,
        desiredMarker: formatWorkItemMarker(item.workItemId),
      });
    }

    if (item.kind !== 'future') {
      if (!remote.inProject) {
        projectItemsAdd.push({
          workItemId: item.workItemId,
          issueNumber: remote.issueNumber,
        });
      }

      const plannedGroupOptionId = item.groupLabel !== null ? plannedOptionIdByLabel.get(item.groupLabel) ?? null : null;
      const groupChanged =
        plannedGroupOptionId !== null && remote.groupOptionId !== null
          ? remote.groupOptionId !== plannedGroupOptionId
          : remote.groupOptionName !== item.groupLabel;
      const seqChanged = remote.seq !== item.seq;
      if (groupChanged || seqChanged) {
        fieldUpdates.push({
          workItemId: item.workItemId,
          issueNumber: remote.issueNumber,
          ...(groupChanged ? { group: { from: remote.groupOptionName, to: item.groupLabel } } : {}),
          ...(seqChanged ? { seq: { from: remote.seq, to: item.seq } } : {}),
        });
      }
      const remoteBlockers = new Set(remote.blockedByWorkItemIds);
      const desiredBlockers = new Set(safeDesiredBlockers);
      for (const blockerId of safeDesiredBlockers) {
        if (!remoteBlockers.has(blockerId)) {
          blockedByAdd.push({
            workItemId: item.workItemId,
            issueNumber: remote.issueNumber,
            blockerWorkItemId: blockerId,
          });
        }
      }
      for (const blockerId of remote.blockedByWorkItemIds) {
        if (!desiredBlockers.has(blockerId)) {
          blockedByRemove.push({
            workItemId: item.workItemId,
            issueNumber: remote.issueNumber,
            blockerWorkItemId: blockerId,
          });
        }
      }
    }
  }

  const totalOperations =
    (groupFieldOptions.changed ? 1 : 0) +
    issuesCreate.length +
    issuesUpdate.length +
    issuesClose.length +
    issuesReopen.length +
    projectItemsAdd.length +
    fieldUpdates.length +
    blockedByAdd.length +
    blockedByRemove.length;

  return {
    schema: PLAN_SCHEMA,
    status: totalOperations === 0 ? 'in-sync' : 'changes',
    repo: snapshot.repo,
    projectNumber: snapshot.project?.number ?? null,
    snapshotFingerprint: snapshot.fingerprint,
    dueDateFieldsUntouched: snapshot.project?.dueDateFieldsUntouched ?? [],
    excludedSummary: {
      unmapped: snapshot.excluded.unmapped.length,
      untrustedAuthor: snapshot.excluded.untrustedAuthor.length,
      missingFromGitHub: snapshot.excluded.missingFromGitHub.length,
      nodeIdMismatch: (snapshot.excluded.nodeIdMismatch ?? []).length,
    },
    totalOperations,
    operations: {
      groupFieldOptions,
      issuesCreate,
      issuesUpdate,
      issuesClose,
      issuesReopen,
      projectItemsAdd,
      fieldUpdates,
      blockedByAdd,
      blockedByRemove,
    },
  };
}
