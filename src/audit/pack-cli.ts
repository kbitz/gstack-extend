/**
 * pack-cli.ts — `bin/roadmap-pack` entry.
 *
 * Reads ROADMAP.md (+ optional roadmap-shipped.md), prints packer bins.
 * `--from <path>` / `--stdin` pack a draft without touching the live file.
 * `--materialize` prints implicit previous-Group edges (v3 one-time) AND
 * the packer's ready-to-paste `_Depends on:` lines for the current bins.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import {
  fillCap,
  folderOnlyCollisions,
  formatPackOutput,
  packTracks,
  sharedDocsMarker,
  trackEdges,
} from './lib/pack.ts';
import { tracksForPacker } from './checks/packing.ts';
import { parallelismCap } from './lib/parallelism-cap.ts';
import { mergeShippedArchive, parseRoadmap } from './parsers/roadmap.ts';
import type { AuditCtx } from './types.ts';

function findDoc(repoRoot: string, name: string): string | null {
  const root = join(repoRoot, name);
  if (existsSync(root) && statSync(root).isFile()) return root;
  const docs = join(repoRoot, 'docs', name);
  if (existsSync(docs) && statSync(docs).isFile()) return docs;
  return null;
}

function readMaybe(path: string | null): string {
  if (path === null || !existsSync(path)) return '';
  return readFileSync(path, 'utf8');
}

function takeFlagValue(argv: string[], flag: string): string | null {
  const i = argv.indexOf(flag);
  if (i < 0) return null;
  return argv[i + 1] ?? null;
}

function repoRootFromArgv(argv: string[]): string {
  const rest = argv.filter((a, i) => {
    if (a.startsWith('--')) return false;
    if (i > 0 && (argv[i - 1] === '--from' || argv[i - 1] === '--stdin')) return false;
    return true;
  });
  return rest[0] ?? process.cwd();
}

const USAGE = `Usage: roadmap-pack [repo-path] [--from <path> | --stdin] [--materialize]
       roadmap-pack --help | -h

Pack unshipped roadmap Tracks into dependency-aware parallel bins.

Options:
  [repo-path]    Repository root containing ROADMAP.md (defaults to cwd)
  --from <path>  Pack a draft roadmap file instead of the live ROADMAP.md
  --stdin        Read a draft roadmap from stdin
  --materialize  Print implicit previous-Group edges and packed bins
  -h, --help     Show this help and exit 0
`;

export function runPackCli(argv: string[], stdinText?: string): string {
  if (argv[0] === '--help' || argv[0] === '-h') {
    return USAGE;
  }
  const repoRoot = repoRootFromArgv(argv);
  const materialize = argv.includes('--materialize');
  const fromPath = takeFlagValue(argv, '--from');
  const useStdin = argv.includes('--stdin');

  let draft = '';
  if (useStdin) {
    draft = stdinText ?? readFileSync(0, 'utf8');
  } else if (fromPath !== null) {
    draft = readMaybe(fromPath);
  }

  const roadmapPath = findDoc(repoRoot, 'ROADMAP.md');
  const live = draft !== '' ? draft : readMaybe(roadmapPath);
  let parsed = parseRoadmap(live);
  if (draft === '') {
    const archive = findDoc(repoRoot, 'roadmap-shipped.md');
    if (archive !== null) parsed = mergeShippedArchive(parsed, parseRoadmap(readMaybe(archive), { fromShippedArchive: true }));
  }

  // Same file the audit reads (src/audit/cli.ts findDoc): root CLAUDE.md when it is a regular
  // file, even an empty one, else docs/CLAUDE.md. A different pick would pack Groups that
  // COLLISIONS and PACKING then fail.
  const claude = readMaybe(findDoc(repoRoot, 'CLAUDE.md'));
  const rules = { sharedDocs: sharedDocsMarker(claude) };

  if (materialize) {
    const groups = [...parsed.value.groups].sort(
      (a, b) => Number.parseInt(a.num, 10) - Number.parseInt(b.num, 10),
    );
    const lines = ['MATERIALIZE (old implicit previous-Group edges):'];
    let prev: string | null = null;
    let any = false;
    for (const g of groups) {
      if (g.deps.kind === 'unspecified' && prev !== null) {
        lines.push(
          `- Group ${g.num}: if a Track here still needs Group ${prev}'s Tracks, write \`_blocked-by:\` on that Track naming them (a Group \`_Depends on:\` line adds no wait)`,
        );
        any = true;
      }
      prev = g.num;
    }
    if (!any) lines.push('- (none — every Group already has an explicit annotation or is first)');
    lines.push('');
    const ctx = { roadmap: parsed, parallelismCap: parallelismCap(claude) } as AuditCtx;
    const cap = fillCap(ctx.parallelismCap);
    const input = tracksForPacker(ctx);
    const packed = packTracks(input, { target: cap, maxPerBin: cap, ...rules });
    lines.push(
      formatPackOutput(packed, {
        folderOnly: folderOnlyCollisions(input, rules),
        trackEdges: trackEdges(input, packed, rules),
      }).trimEnd(),
    );
    return lines.join('\n') + '\n';
  }

  const cap = fillCap(parallelismCap(claude));
  const ctx = { roadmap: parsed, parallelismCap: cap } as AuditCtx;
  const input = tracksForPacker(ctx);
  const packed = packTracks(input, { target: cap, maxPerBin: cap, ...rules });
  const headingCount = (live.match(/^#{3,5} Track /gm) ?? []).length;
  let emptyHint = 'no unshipped Tracks';
  if (input.length === 0 && headingCount > 0) {
    emptyHint = `parsed 0 unshipped Tracks; file still has ${headingCount} Track heading(s) — check ✓ Shipped / Hotfix / _touches:`;
  }
  return formatPackOutput(packed, {
    emptyHint,
    folderOnly: folderOnlyCollisions(input, rules),
    trackEdges: trackEdges(input, packed, rules),
  });
}

if (import.meta.main) {
  process.stdout.write(runPackCli(process.argv.slice(2)));
}
