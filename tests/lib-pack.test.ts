import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import {
  COLLISION_CONTRACT,
  SHARED_DOC_PATHS,
  collisionKind,
  collisionMatches,
  fillCap,
  folderOnlyCollisions,
  formatPackOutput,
  formatTrackEdgeLines,
  identCollisions,
  isSharedDoc,
  packIdent,
  packTracks,
  packingDrift,
  sharedDocsMarker,
  touchesIntersect,
  trackEdges,
  unorderedCollisions,
  type PackTrack,
} from '../src/audit/lib/pack.ts';

const REPO_ROOT = join(import.meta.dir, '..');

function t(
  id: string,
  touches: string[],
  blockedBy: string[] = [],
  title = '',
): PackTrack {
  return { id, touches, blockedBy, title };
}

describe('fillCap', () => {
  test('default is 6, never above hard max 8', () => {
    expect(fillCap()).toBe(6);
    expect(fillCap(6, 8)).toBe(6);
    expect(fillCap(8, 8)).toBe(8);
    expect(fillCap(10, 8)).toBe(8);
    expect(fillCap(4, 8)).toBe(4);
  });
});

describe('touchesIntersect', () => {
  test('disjoint files', () => {
    expect(touchesIntersect(['src/a.ts'], ['src/b.ts'])).toBe(false);
  });

  test('same file', () => {
    expect(touchesIntersect(['src/a.ts'], ['src/a.ts'])).toBe(true);
  });

  test('shared docs do not collide', () => {
    expect(touchesIntersect(['docs/ROADMAP.md', 'src/a.ts'], ['docs/ROADMAP.md', 'src/b.ts'])).toBe(
      false,
    );
  });

  test('docs/roadmap-future.md is a shared doc and does not collide', () => {
    expect(isSharedDoc('docs/roadmap-future.md')).toBe(true);
    expect(isSharedDoc('docs/roadmap-shipped.md')).toBe(true);
    expect(
      touchesIntersect(
        ['docs/roadmap-future.md', 'src/a.ts'],
        ['docs/roadmap-future.md', 'src/b.ts'],
      ),
    ).toBe(false);
  });

  test('directory prefix', () => {
    expect(touchesIntersect(['src/'], ['src/audit/cli.ts'])).toBe(true);
    expect(touchesIntersect(['src/audit/cli.ts'], ['src/'])).toBe(true);
    expect(touchesIntersect(['src/'], ['tests/foo.ts'])).toBe(false);
  });

  test('(new) marker is ignored', () => {
    expect(touchesIntersect(['src/a.ts (new)'], ['src/a.ts'])).toBe(true);
  });
});

describe('packTracks', () => {
  test('disjoint tracks pack into one bin', () => {
    const r = packTracks([t('1A', ['a.ts']), t('1B', ['b.ts']), t('1C', ['c.ts'])]);
    expect(r.bins).toHaveLength(1);
    expect(r.bins[0]!.trackIds).toEqual(['1A', '1B', '1C']);
    expect(r.bins[0]!.layer).toBe(0);
  });

  test('colliding tracks spill to a later layer, not a ready sibling', () => {
    const r = packTracks([t('1A', ['shared.ts']), t('1B', ['shared.ts']), t('1C', ['other.ts'])]);
    expect(r.bins).toHaveLength(2);
    const ready = r.bins.find((b) => b.trackIds.includes('1A'))!;
    const later = r.bins.find((b) => b.trackIds.includes('1B'))!;
    expect([...ready.trackIds].sort()).toEqual(['1A', '1C']);
    expect(ready.layer).toBe(0);
    expect(later.trackIds).toEqual(['1B']);
    expect(later.layer).toBe(1);
    expect(later.blockedByTracks).toEqual(['1A']);
  });

  test('blocked-by creates a later layer', () => {
    const r = packTracks([t('2A', ['b.ts'], ['1A']), t('1A', ['a.ts'])]);
    expect(r.bins).toHaveLength(2);
    const l0 = r.bins.find((b) => b.layer === 0)!;
    const l1 = r.bins.find((b) => b.layer === 1)!;
    expect(l0.trackIds).toEqual(['1A']);
    expect(l1.trackIds).toEqual(['2A']);
    expect(l1.blockedByTracks).toEqual(['1A']);
  });

  test('scan-scope directory cannot room with anything under it', () => {
    const r = packTracks([
      t('1A', ['src/']),
      t('1B', ['src/audit/cli.ts']),
      t('1C', ['docs/foo.md']),
    ]);
    const withScan = r.bins.find((b) => b.trackIds.includes('1A'))!;
    expect(withScan.trackIds).not.toContain('1B');
    expect(withScan.trackIds).toContain('1A');
    expect(withScan.trackIds).toContain('1C');
    const later = r.bins.find((b) => b.trackIds.includes('1B'))!;
    expect(later.trackIds).toEqual(['1B']);
    expect(later.layer).toBeGreaterThan(withScan.layer);
    expect(later.blockedByTracks).toContain('1A');
  });

  test('seven disjoint tracks stay [6,1] — fill cap is one number, not absorb-to-8', () => {
    const tracks = Array.from({ length: 7 }, (_, i) => t(`${i}A`, [`f${i}.ts`]));
    const r = packTracks(tracks, { target: 6, maxPerBin: 8 });
    expect(r.bins).toHaveLength(2);
    expect(r.bins.every((b) => b.layer === 0)).toBe(true);
    const sizes = r.bins.map((b) => b.trackIds.length).sort((a, b) => b - a);
    expect(sizes).toEqual([6, 1]);
  });

  test('collision displacement re-layers dependents', () => {
    const r = packTracks([
      t('102A', ['sparkle.ts']),
      t('102B', ['sparkle.ts']),
      t('103A.1', ['dmg.ts'], ['102B']),
    ]);
    const blocker = r.bins.find((b) => b.trackIds.includes('102B'))!;
    const child = r.bins.find((b) => b.trackIds.includes('103A.1'))!;
    expect(blocker.layer).toBeLessThan(child.layer);
    expect(child.blockedByTracks).toContain('102B');
    const out = formatPackOutput(r);
    expect(out.indexOf('102B')).toBeLessThan(out.indexOf('103A.1'));
    expect(out).toMatch(/bin 3:.*_Depends on: Group <bin 2>_/);
  });

  test('overflow of 10 disjoint tracks yields two ready bins, not a chain', () => {
    const tracks = Array.from({ length: 10 }, (_, i) => t(`${i}A`, [`f${i}.ts`]));
    const r = packTracks(tracks, { target: 6, maxPerBin: 8 });
    expect(r.bins).toHaveLength(2);
    expect(r.bins.every((b) => b.layer === 0)).toBe(true);
    expect(r.bins.every((b) => b.blockedByTracks.length === 0)).toBe(true);
    const sizes = r.bins.map((b) => b.trackIds.length).sort((a, b) => b - a);
    expect(sizes).toEqual([6, 4]);
  });

  test('three-way same-file chain is layers 0, 1, 2', () => {
    const r = packTracks([
      t('1A', ['shared.ts']),
      t('1B', ['shared.ts']),
      t('1C', ['shared.ts']),
    ]);
    expect(r.bins).toHaveLength(3);
    const a = r.bins.find((b) => b.trackIds.includes('1A'))!;
    const b = r.bins.find((b) => b.trackIds.includes('1B'))!;
    const c = r.bins.find((b) => b.trackIds.includes('1C'))!;
    expect(a.layer).toBe(0);
    expect(b.layer).toBe(1);
    expect(c.layer).toBe(2);
    expect(b.blockedByTracks).toEqual(['1A']);
    expect(c.blockedByTracks).toEqual(['1A', '1B']);
  });

  test('critical path follows the longest blocked-by chain', () => {
    const r = packTracks([
      t('1A', ['a.ts']),
      t('2A', ['b.ts'], ['1A']),
      t('3A', ['c.ts'], ['2A']),
    ]);
    expect(r.criticalPath).toEqual(['1A', '2A', '3A']);
    expect(formatPackOutput(r)).toContain('CRITICAL_PATH: 3 waves through 1A → 2A → 3A');
  });

  test('empty pack is EMPTY not (none)', () => {
    const r = packTracks([]);
    expect(formatPackOutput(r)).toContain('BINS: EMPTY');
  });

  test('blocked-by loop is BINS: CYCLE, not a schedule', () => {
    const r = packTracks([t('1A', ['a.ts'], ['1B']), t('1B', ['b.ts'], ['1A'])]);
    expect(r.cycles.length).toBeGreaterThan(0);
    const out = formatPackOutput(r);
    expect(out).toContain('BINS: CYCLE');
    expect(out).toMatch(/1A.*1B|1B.*1A/);
    expect(out).not.toContain('bin 1');
  });

  test('DEPENDS paste line names the earlier bin', () => {
    const r = packTracks([t('1A', ['a.ts']), t('2A', ['b.ts'], ['1A'])]);
    const out = formatPackOutput(r);
    expect(out).toContain('_Depends on: Group <bin 1>_');
    expect(out).toContain('bin 2:');
  });

  test('packer collision-spill orders a same-file pair — no STYLE_LINT', () => {
    const colliding = [t('1A', ['shared.ts']), t('1B', ['shared.ts'])];
    expect(unorderedCollisions(colliding)).toEqual([]);
    const ordered = [t('1A', ['shared.ts']), t('1B', ['shared.ts'], ['1A'])];
    expect(unorderedCollisions(ordered)).toEqual([]);
  });

  test('unordered collision warns only when no track or bin path', () => {
    // Fill the first layer-0 bin (cap 6) so 8A is a ready sibling of 1A,
    // not a roommate. 9A chains off 8A and also touches 1A's file — the
    // packer never sees them in the same layer, so only an explicit
    // _blocked-by can order the pair (a written Group DAG no longer suppresses).
    const tracks = [
      t('1A', ['shared.ts']),
      t('0A', ['a.ts']),
      t('0B', ['b.ts']),
      t('0C', ['c.ts']),
      t('0D', ['d.ts']),
      t('0E', ['e.ts']),
      t('8A', ['f.ts']),
      t('8B', ['g.ts'], ['8A']),
      t('9A', ['shared.ts'], ['8B']),
    ];
    expect(unorderedCollisions(tracks)).toEqual([
      'unordered collision 1A ∥ 9A — declare _blocked-by or accept arbitrary order',
    ]);
    const ordered = tracks.map((x) => (x.id === '9A' ? t('9A', ['shared.ts'], ['8B', '1A']) : x));
    expect(unorderedCollisions(ordered)).toEqual([]);
  });

  test('closed DAG suppresses a 2-edge chain, not just a direct edge', () => {
    const chained = [
      t('1A', ['shared.ts']),
      t('8B', ['g.ts'], ['1A']),
      t('9A', ['shared.ts'], ['8B']),
    ];
    expect(unorderedCollisions(chained)).toEqual([]);
    const hop = [t('1A', ['shared.ts']), t('8A', ['f.ts']), t('9A', ['shared.ts'], ['8A'])];
    expect(unorderedCollisions(hop)).toEqual([]);
  });

  test('unorderedCollisions uses packOpts cap for the bin DAG', () => {
    const tracks = [
      t('1A', ['shared.ts']),
      t('0A', ['a.ts']),
      t('0B', ['b.ts']),
      t('0C', ['c.ts']),
      t('0D', ['d.ts']),
      t('0E', ['e.ts']),
      t('8A', ['f.ts']),
      t('9A', ['shared.ts'], ['8A']),
    ];
    expect(unorderedCollisions(tracks, { packOpts: { target: 8, maxPerBin: 8 } })).toEqual([]);
    expect(unorderedCollisions(tracks, { packOpts: { target: 6, maxPerBin: 6 } })).toEqual([
      'unordered collision 1A ∥ 9A — declare _blocked-by or accept arbitrary order',
    ]);
  });

  test('packing is invariant under bijective ID rename', () => {
    const tracks = [
      t('95A', ['a.ts'], [], 'alpha'),
      t('93A', ['b.ts'], [], 'bravo'),
      t('95B', ['c.ts'], [], 'charlie'),
      t('93B', ['d.ts'], [], 'delta'),
      t('95C', ['e.ts'], [], 'echo'),
      t('93C', ['f.ts'], [], 'foxtrot'),
    ];
    const map: Record<string, string> = {
      '95A': 'A1',
      '93A': 'Z9',
      '95B': 'A2',
      '93B': 'Z8',
      '95C': 'A3',
      '93C': 'Z7',
    };
    const renamed = tracks.map((x) => ({
      ...x,
      id: map[x.id]!,
      blockedBy: x.blockedBy.map((id) => map[id] ?? id),
    }));
    const opts = { target: 4, maxPerBin: 4 };
    const before = packTracks(tracks, opts);
    const after = packTracks(renamed, opts);
    const norm = (bins: { trackIds: string[] }[], remap?: Record<string, string>) =>
      bins
        .map((bin) =>
          bin.trackIds
            .map((id) => remap?.[id] ?? id)
            .sort()
            .join(','),
        )
        .sort();
    expect(norm(after.bins)).toEqual(norm(before.bins, map));
  });

  test('packing is invariant under document reorder', () => {
    const tracks = [
      t('95A', ['a.ts'], [], 'alpha'),
      t('93A', ['b.ts'], [], 'bravo'),
      t('95B', ['c.ts'], [], 'charlie'),
      t('93B', ['d.ts'], [], 'delta'),
    ];
    const shuffled = [tracks[3]!, tracks[0]!, tracks[2]!, tracks[1]!];
    const opts = { target: 2, maxPerBin: 2 };
    const norm = (bins: { trackIds: string[] }[]) =>
      bins
        .map((bin) => [...bin.trackIds].sort().join(','))
        .sort();
    expect(norm(packTracks(shuffled, opts).bins)).toEqual(norm(packTracks(tracks, opts).bins));
  });

  test('FFD tie-breaks by packIdent, not ID or document order', () => {
    // Same touch-count. Document order and ID order both put Z1 first.
    // packIdent sorts by path, so a.ts (A1) places before z.ts (Z1).
    const tracks = [t('Z1', ['z.ts'], [], 'zeta'), t('A1', ['a.ts'], [], 'alpha')];
    const r = packTracks(tracks, { target: 1, maxPerBin: 1 });
    expect(r.bins).toHaveLength(2);
    expect(r.bins[0]!.trackIds).toEqual(['A1']);
    expect(r.bins[1]!.trackIds).toEqual(['Z1']);
    expect(packIdent(tracks[1]!) < packIdent(tracks[0]!)).toBe(true);
  });

  test('identical packIdent warns', () => {
    const tracks = [t('1A', ['same.ts'], [], 'Twin'), t('1B', ['same.ts'], [], 'Twin')];
    expect(identCollisions(tracks)).toEqual([
      'identical pack identity 1A ∥ 1B — same touches and title; FFD order is arbitrary',
    ]);
  });

  test('empty title keys on touches; IDs in titles are paint', () => {
    expect(packIdent({ touches: ['a.ts'] })).toBe(packIdent({ touches: ['a.ts'], title: '' }));
    expect(packIdent({ touches: ['b.ts'] })).not.toBe(packIdent({ touches: ['a.ts'] }));
    expect(packIdent({ touches: ['a.ts (new)'] })).toBe(
      packIdent({ touches: ['a.ts'], title: '' }),
    );
    expect(packIdent({ touches: ['x.ts'], title: 'Follow-up to 101B' })).toBe(
      packIdent({ touches: ['x.ts'], title: 'Follow-up to 91B' }),
    );
    expect(identCollisions([t('1A', ['same.ts']), t('1B', ['same.ts'])])).toHaveLength(1);
    expect(identCollisions([t('1A', ['a.ts']), t('1B', ['b.ts'])])).toEqual([]);
  });

  test('identCollisions uses normalized title and ignores empty ids', () => {
    expect(
      identCollisions([
        t('1A', ['same.ts'], [], 'Hotfix: Twin'),
        t('1B', ['same.ts'], [], 'twin ✓ Shipped'),
        { id: '', touches: ['same.ts'], blockedBy: [], title: 'twin' },
      ]),
    ).toEqual([
      'identical pack identity 1A ∥ 1B — same touches and title; FFD order is arbitrary',
    ]);
    expect(identCollisions([t('1A', ['same.ts'], [], 'alpha'), t('1B', ['same.ts'], [], 'bravo')])).toEqual(
      [],
    );
  });

  test('hotfix sits alone', () => {
    const r = packTracks([
      { id: '1A', touches: ['a.ts'], blockedBy: [], isHotfix: true },
      t('1B', ['b.ts']),
    ]);
    expect(r.bins.find((b) => b.trackIds.includes('1A'))!.trackIds).toEqual(['1A']);
  });
});

describe('packingDrift', () => {
  test('match is empty findings', () => {
    const packed = packTracks([t('1A', ['a.ts']), t('1B', ['b.ts'])]);
    expect(packingDrift([['1A', '1B']], packed)).toEqual([]);
  });

  test('split singletons drift', () => {
    const packed = packTracks([t('1A', ['a.ts']), t('1B', ['b.ts'])]);
    const drift = packingDrift([['1A'], ['1B']], packed);
    expect(drift.length).toBeGreaterThan(0);
  });
});

describe('collision-contract conformance vectors and doc lock', () => {
  type Vector = {
    name: string;
    case: string;
    a: string[];
    b: string[];
    shared_docs: string[];
    collide: boolean;
    folder_only: boolean;
  };
  type VectorFile = {
    schema: string;
    contract: string;
    vectors: Vector[];
  };

  const raw = readFileSync(join(REPO_ROOT, 'tests/fixtures/collision-vectors.json'), 'utf8');
  const parsed = JSON.parse(raw) as VectorFile;

  test('vector file schema, contract version, and case coverage', () => {
    expect(parsed.schema).toBe('collision-vectors/v1');
    expect(parsed.contract).toBe(COLLISION_CONTRACT);
    const cases = new Set(parsed.vectors.map((v) => v.case));
    expect([...cases].sort()).toEqual(['exact', 'folder', 'folder-only', 'new', 'shared-doc']);
  });

  for (const v of parsed.vectors) {
    test(`vector [${v.case}] ${v.name}`, () => {
      const wantKind = !v.collide ? 'none' : v.folder_only ? 'folder-only' : 'file';
      const rules = { sharedDocs: v.shared_docs };
      for (const [left, right] of [
        [v.a, v.b],
        [v.b, v.a],
      ] as const) {
        expect(collisionKind(left, right, rules)).toBe(wantKind);
        expect(touchesIntersect(left, right, rules)).toBe(v.collide);
        const packed = packTracks([t('1A', left), t('1B', right)], rules);
        expect(packed.bins).toHaveLength(v.collide ? 2 : 1);
      }
    });
  }

  test('docs/collision-contract.md locks COLLISION_CONTRACT, SHARED_DOC_PATHS, and marker syntax', () => {
    const doc = readFileSync(join(REPO_ROOT, 'docs/collision-contract.md'), 'utf8');
    expect(doc).toContain(COLLISION_CONTRACT);
    expect(doc).toContain('roadmap:shared_docs=');
    for (const p of SHARED_DOC_PATHS) {
      expect(doc).toContain(p);
    }
  });
});

describe('sharedDocsMarker', () => {
  test('parses comma-separated list, ends at whitespace or -->, first marker wins, empty gives []', () => {
    expect(sharedDocsMarker('')).toEqual([]);
    expect(sharedDocsMarker('# CLAUDE.md\nNo markers here.\n')).toEqual([]);
    expect(sharedDocsMarker('<!-- roadmap:shared_docs= -->')).toEqual([]);
    expect(sharedDocsMarker('<!-- roadmap:shared_docs=AGENTS.md,docs/runbook.md -->')).toEqual([
      'AGENTS.md',
      'docs/runbook.md',
    ]);
    expect(sharedDocsMarker('<!-- roadmap:shared_docs=AGENTS.md,docs/runbook.md-->')).toEqual([
      'AGENTS.md',
      'docs/runbook.md',
    ]);
    expect(sharedDocsMarker('<!-- roadmap:shared_docs=a.md,,b.md, extra -->')).toEqual([
      'a.md',
      'b.md',
    ]);
    expect(
      sharedDocsMarker(
        '<!-- roadmap:shared_docs=first.md -->\n<!-- roadmap:shared_docs=second.md -->',
      ),
    ).toEqual(['first.md']);
  });

  test('only an HTML comment is a marker: a prose or inline-code mention before it is ignored', () => {
    expect(
      sharedDocsMarker(
        'Declare `roadmap:shared_docs=` in a comment.\n<!-- roadmap:shared_docs=docs/runbook.md -->\n',
      ),
    ).toEqual(['docs/runbook.md']);
    expect(sharedDocsMarker('roadmap:shared_docs=docs/runbook.md\n')).toEqual([]);
  });
});

describe('collision matching with repeated touches', () => {
  test('duplicate entries produce one match per distinct pair', () => {
    expect(collisionMatches(['src/a.ts', 'src/a.ts'], ['src/a.ts', ' src/a.ts '])).toHaveLength(1);
    expect(collisionMatches(['src/', 'src/'], ['src/a.ts', 'src/a.ts'])).toHaveLength(1);
    expect(collisionMatches(['src/a.ts (new)', 'src/a.ts'], ['src/a.ts'])).toHaveLength(2);
  });

  test('many duplicates still give the same kind and verdict', () => {
    const many = Array.from({ length: 2000 }, () => 'src/a.ts');
    expect(collisionKind(many, many)).toBe('file');
    expect(touchesIntersect(many, many)).toBe(true);
    expect(collisionKind(Array.from({ length: 2000 }, () => 'src/'), many)).toBe('folder-only');
  });
});

describe('packing stability with (new), folders, and sharedDocs', () => {
  const sampleTracks = [
    t('95A', ['src/audit/'], [], 'alpha'),
    t('93A', ['src/audit/new-check.ts (new)', 'docs/runbook.md'], [], 'bravo'),
    t('95B', ['src/audit/existing.ts', 'docs/runbook.md'], [], 'charlie'),
    t('93B', ['src/other/ (new)'], [], 'delta'),
    t('95C', ['src/other/file.ts (new)'], [], 'echo'),
    t('93C', ['docs/runbook.md', 'src/z.ts'], [], 'foxtrot'),
  ];
  const opts = { target: 3, maxPerBin: 3, sharedDocs: ['docs/runbook.md'] };

  test('invariant under bijective ID rename with (new), folders, and sharedDocs', () => {
    const map: Record<string, string> = {
      '95A': 'A1',
      '93A': 'Z9',
      '95B': 'A2',
      '93B': 'Z8',
      '95C': 'A3',
      '93C': 'Z7',
    };
    const renamed = sampleTracks.map((x) => ({
      ...x,
      id: map[x.id]!,
      blockedBy: x.blockedBy.map((id) => map[id] ?? id),
    }));
    const before = packTracks(sampleTracks, opts);
    const after = packTracks(renamed, opts);
    const norm = (bins: { trackIds: string[] }[], remap?: Record<string, string>) =>
      bins
        .map((bin) =>
          bin.trackIds
            .map((id) => remap?.[id] ?? id)
            .sort()
            .join(','),
        )
        .sort();
    expect(norm(after.bins)).toEqual(norm(before.bins, map));
  });

  test('invariant under document reorder with (new), folders, and sharedDocs', () => {
    const shuffled = [
      sampleTracks[4]!,
      sampleTracks[1]!,
      sampleTracks[5]!,
      sampleTracks[0]!,
      sampleTracks[3]!,
      sampleTracks[2]!,
    ];
    const norm = (bins: { trackIds: string[] }[]) =>
      bins
        .map((bin) => [...bin.trackIds].sort().join(','))
        .sort();
    expect(norm(packTracks(shuffled, opts).bins)).toEqual(norm(packTracks(sampleTracks, opts).bins));
  });
});

describe('folderOnlyCollisions and FOLDER_ONLY output section', () => {
  test('lists folder-only pairs (including blocked-by ordered), omits same-file and non-colliding (new) pairs', () => {
    const tracks = [
      t('90A', ['src/audit/'], [], 'zebra'),
      t('10A', ['src/audit/cli.ts'], ['90A'], 'alpha'),
      t('20A', ['src/audit/new-check.ts (new)'], [], 'beta'),
      t('30A', ['src/audit/', 'src/shared.ts'], [], 'gamma'),
      t('40A', ['src/audit/cli.ts', 'src/shared.ts'], [], 'delta'),
    ];
    const lines = folderOnlyCollisions(tracks);
    // 90A ∥ 10A is folder-only (even though 10A is blocked-by 90A).
    // 90A ∥ 30A is folder-only (same folder src/audit/).
    // 90A ∥ 40A and 30A ∥ 10A are folder-only.
    // 20A does not collide with 90A or 30A (new file under existing folder).
    // 10A ∥ 40A and 30A ∥ 40A share a file (cli.ts or shared.ts), so they are file collisions, not folder-only.
    expect(lines).toEqual([
      '- 90A ∥ 30A: src/audit/ ⊇ src/audit/',
      '- 90A ∥ 10A: src/audit/ ⊇ src/audit/cli.ts',
      '- 90A ∥ 40A: src/audit/ ⊇ src/audit/cli.ts',
      '- 30A ∥ 10A: src/audit/ ⊇ src/audit/cli.ts',
    ]);
  });

  test('formatPackOutput prints FOLDER_ONLY after DEPENDS and omits it on CYCLE or EMPTY', () => {
    const tracks = [t('1A', ['src/audit/']), t('1B', ['src/audit/cli.ts'])];
    const packed = packTracks(tracks);
    const withFolder = formatPackOutput(packed, {
      folderOnly: folderOnlyCollisions(tracks),
    });
    const depIdx = withFolder.indexOf('DEPENDS (write on the later Group after you name the bins):');
    const folderIdx = withFolder.indexOf(
      'FOLDER_ONLY (collide only through a folder entry; name files where the code shows them, then re-pack):',
    );
    expect(depIdx).toBeGreaterThanOrEqual(0);
    expect(folderIdx).toBeGreaterThan(depIdx);
    expect(withFolder).toContain('- 1A ∥ 1B: src/audit/ ⊇ src/audit/cli.ts');

    const withNone = formatPackOutput(packTracks([t('1A', ['src/a.ts']), t('1B', ['src/b.ts'])]), {
      folderOnly: [],
    });
    expect(withNone).toContain(
      'FOLDER_ONLY (collide only through a folder entry; name files where the code shows them, then re-pack):\n- (none)\n',
    );

    const emptyOut = formatPackOutput(packTracks([]), { folderOnly: ['- 1A ∥ 1B: src/ ⊇ src/a.ts'] });
    expect(emptyOut).toBe('BINS: EMPTY (no unshipped Tracks)\n');

    const cycleOut = formatPackOutput(
      packTracks([t('1A', ['src/a.ts'], ['1B']), t('1B', ['src/b.ts'], ['1A'])]),
      { folderOnly: ['- 1A ∥ 1B: src/ ⊇ src/a.ts'] },
    );
    expect(cycleOut).toContain('BINS: CYCLE');
    expect(cycleOut).not.toContain('FOLDER_ONLY');
  });
});

describe('trackEdges', () => {
  test('declared edges are kinded prerequisite vs same-code by _touches: overlap', () => {
    const tracks = [
      t('1A', ['src/a.ts']),
      t('1B', ['src/b.ts']),
      t('2A', ['src/b.ts'], ['1A', '1B']),
    ];
    const packed = packTracks(tracks);
    const edges = trackEdges(tracks, packed);
    expect(edges.toWrite).toEqual([]);
    expect(edges.rows).toEqual([
      { id: '1A', preds: [] },
      { id: '1B', preds: [] },
      {
        id: '2A',
        preds: [
          { id: '1A', kind: 'prerequisite' },
          { id: '1B', kind: 'same-code' },
        ],
      },
    ]);
    expect(formatTrackEdgeLines(edges.rows)).toEqual([
      '- 1A ← {}',
      '- 1B ← {}',
      '- 2A ← {1A prerequisite, 1B same-code}',
    ]);
  });

  test('same-layer collision spill with no _blocked-by yields one SameCodeGap naming the shared path', () => {
    const tracks = [t('1A', ['src/shared.ts'], [], 'alpha'), t('1B', ['src/shared.ts'], [], 'bravo')];
    const packed = packTracks(tracks);
    const edges = trackEdges(tracks, packed);
    expect(edges.rows).toEqual([
      { id: '1A', preds: [] },
      { id: '1B', preds: [{ id: '1A', kind: 'same-code' }] },
    ]);
    expect(edges.toWrite).toEqual([{ id: '1B', pred: '1A', shared: ['src/shared.ts'] }]);
  });

  test('cap-8 bin-mate barrier case yields 9A ← 1A same-code', () => {
    const tracks = [
      t('1A', ['src/shared.ts']),
      t('0A', ['src/a.ts']),
      t('0B', ['src/b.ts']),
      t('0C', ['src/c.ts']),
      t('0D', ['src/d.ts']),
      t('0E', ['src/e.ts']),
      t('8A', ['src/f.ts']),
      t('9A', ['src/shared.ts'], ['8A']),
    ];
    const packed = packTracks(tracks, { target: 8, maxPerBin: 8 });
    const edges = trackEdges(tracks, packed);
    const row9A = edges.rows.find((r) => r.id === '9A')!;
    expect(row9A.preds).toEqual([
      { id: '8A', kind: 'prerequisite' },
      { id: '1A', kind: 'same-code' },
    ]);
    expect(edges.toWrite).toEqual([{ id: '9A', pred: '1A', shared: ['src/shared.ts'] }]);
  });

  test('later-bin Track lists only its own blocker and not its predecessor bin-mates', () => {
    const tracks = [
      t('1A', ['src/a.ts']),
      t('1B', ['src/b.ts']),
      t('2A', ['src/c.ts'], ['1A']),
      t('2B', ['src/d.ts'], ['1B']),
    ];
    const packed = packTracks(tracks);
    const edges = trackEdges(tracks, packed);
    expect(edges.toWrite).toEqual([]);
    expect(edges.rows).toEqual([
      { id: '1A', preds: [] },
      { id: '1B', preds: [] },
      { id: '2A', preds: [{ id: '1A', kind: 'prerequisite' }] },
      { id: '2B', preds: [{ id: '1B', kind: 'prerequisite' }] },
    ]);
  });

  test('three Tracks chained on one file keep a→b and b→c but not a→c', () => {
    const tracks = [
      t('1A', ['src/shared.ts'], [], 'alpha'),
      t('1B', ['src/shared.ts'], [], 'bravo'),
      t('1C', ['src/shared.ts'], [], 'charlie'),
    ];
    const packed = packTracks(tracks);
    const edges = trackEdges(tracks, packed);
    expect(edges.rows).toEqual([
      { id: '1A', preds: [] },
      { id: '1B', preds: [{ id: '1A', kind: 'same-code' }] },
      { id: '1C', preds: [{ id: '1B', kind: 'same-code' }] },
    ]);
    expect(edges.toWrite).toEqual([
      { id: '1B', pred: '1A', shared: ['src/shared.ts'] },
      { id: '1C', pred: '1B', shared: ['src/shared.ts'] },
    ]);
  });

  test('unordered colliding pair yields no edge', () => {
    const tracks = [
      t('1A', ['src/shared.ts']),
      t('0A', ['src/a.ts']),
      t('0B', ['src/b.ts']),
      t('0C', ['src/c.ts']),
      t('0D', ['src/d.ts']),
      t('0E', ['src/e.ts']),
      t('8A', ['src/f.ts']),
      t('9A', ['src/shared.ts'], ['8A']),
    ];
    const packed = packTracks(tracks, { target: 6, maxPerBin: 6 });
    const edges = trackEdges(tracks, packed);
    expect(edges.rows.find((r) => r.id === '9A')!.preds).toEqual([
      { id: '8A', kind: 'prerequisite' },
    ]);
    expect(edges.toWrite).toEqual([]);
  });

  test('edge rows are invariant under bijective ID rename', () => {
    const tracks = [
      t('1A', ['src/a.ts'], [], 'alpha'),
      t('1B', ['src/b.ts'], [], 'bravo'),
      t('2A', ['src/b.ts'], ['1A'], 'charlie'),
    ];
    const map: Record<string, string> = { '1A': 'Z9', '1B': 'M5', '2A': 'A1' };
    const renamed = tracks.map((x) => ({
      ...x,
      id: map[x.id]!,
      blockedBy: x.blockedBy.map((id) => map[id] ?? id),
    }));
    const before = trackEdges(tracks, packTracks(tracks));
    const after = trackEdges(renamed, packTracks(renamed));
    const remapRows = before.rows.map((r) => ({
      id: map[r.id]!,
      preds: r.preds.map((p) => ({ id: map[p.id]!, kind: p.kind })),
    }));
    expect(after.rows).toEqual(remapRows);
  });

  test('formatPackOutput prints TRACK_EDGES and SAME_CODE_TO_WRITE between CRITICAL_PATH and DEPENDS, and omits on CYCLE/EMPTY/absent', () => {
    const spillTracks = [
      t('1A', ['src/shared.ts'], [], 'alpha'),
      t('1B', ['src/shared.ts'], [], 'bravo'),
    ];
    const spillPacked = packTracks(spillTracks);
    const spillOut = formatPackOutput(spillPacked, {
      trackEdges: trackEdges(spillTracks, spillPacked),
    });
    const critIdx = spillOut.indexOf('CRITICAL_PATH:');
    const edgesIdx = spillOut.indexOf(
      'TRACK_EDGES (a Track may start once every Track it lists has landed):',
    );
    const writeIdx = spillOut.indexOf(
      "SAME_CODE_TO_WRITE (write each on the later Track's _blocked-by: line, name the shared file in its card, then re-pack):",
    );
    const depIdx = spillOut.indexOf('DEPENDS (write on the later Group after you name the bins):');
    expect(critIdx).toBeGreaterThanOrEqual(0);
    expect(edgesIdx).toBeGreaterThan(critIdx);
    expect(writeIdx).toBeGreaterThan(edgesIdx);
    expect(depIdx).toBeGreaterThan(writeIdx);
    expect(spillOut).toContain('- 1B ← {1A same-code}');
    expect(spillOut).toContain('- 1B ← 1A: src/shared.ts');

    const cleanTracks = [t('1A', ['src/a.ts']), t('2A', ['src/b.ts'], ['1A'])];
    const cleanPacked = packTracks(cleanTracks);
    const cleanOut = formatPackOutput(cleanPacked, {
      trackEdges: trackEdges(cleanTracks, cleanPacked),
    });
    expect(cleanOut).toContain(
      "SAME_CODE_TO_WRITE (write each on the later Track's _blocked-by: line, name the shared file in its card, then re-pack):\n- (none)\n",
    );

    const noOptOut = formatPackOutput(cleanPacked);
    expect(noOptOut).not.toContain('TRACK_EDGES');
    expect(noOptOut).not.toContain('SAME_CODE_TO_WRITE');

    const emptyOut = formatPackOutput(packTracks([]), {
      trackEdges: { rows: [], toWrite: [] },
    });
    expect(emptyOut).toBe('BINS: EMPTY (no unshipped Tracks)\n');

    const cycleTracks = [t('1A', ['src/a.ts'], ['1B']), t('1B', ['src/b.ts'], ['1A'])];
    const cyclePacked = packTracks(cycleTracks);
    const cycleOut = formatPackOutput(cyclePacked, {
      trackEdges: trackEdges(cycleTracks, cyclePacked),
    });
    expect(cycleOut).toContain('BINS: CYCLE');
    expect(cycleOut).not.toContain('TRACK_EDGES');
    expect(cycleOut).not.toContain('SAME_CODE_TO_WRITE');
  });
});
