import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { runPackCli } from '../src/audit/pack-cli.ts';

const DRAFT = [
  '## Current Plan',
  '##### Track 1A: First',
  '_touches: src/a.ts_',
  '- **Do a** -- body (S)',
  '##### Track 2A: Second',
  '_touches: src/b.ts_',
  '_blocked-by: Track 1A_',
  '- **Do b** -- body (S)',
  '',
].join('\n');

const SHIPPED_HEADINGS = [
  '## Shipped',
  '##### Track 1A: Done ✓ Shipped (v0.1.0.0)',
  '',
].join('\n');

describe('runPackCli', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gse-pack-cli-'));
    mkdirSync(join(dir, 'docs'), { recursive: true });
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test('--from packs a draft and skips the live shipped archive', () => {
    writeFileSync(join(dir, 'docs/ROADMAP.md'), SHIPPED_HEADINGS);
    writeFileSync(join(dir, 'docs/roadmap-shipped.md'), SHIPPED_HEADINGS);
    const draft = join(dir, 'draft.md');
    writeFileSync(draft, DRAFT);
    const out = runPackCli(['--from', draft, dir]);
    expect(out).toContain('BINS:');
    expect(out).toContain('1A');
    expect(out).toContain('2A');
    expect(out).toContain('_Depends on: Group <bin 1>_');
    expect(out).not.toContain('BINS: EMPTY');
  });

  test('--stdin packs the same draft', () => {
    writeFileSync(join(dir, 'docs/ROADMAP.md'), SHIPPED_HEADINGS);
    const out = runPackCli(['--stdin', dir], DRAFT);
    expect(out).toContain('1A');
    expect(out).toContain('2A');
  });

  test.each([
    ['HTML comment', ['<!--', '```md', '##### Track 9Z: Example', '-->']],
    ['closed list example', ['- ```md', '  ##### Track 9Z: Example', '  ```']],
    ['unclosed list example', ['- ```md', '  ##### Track 9Z: Example']],
  ] as const)('packs real Tracks after a %s', (_, example) => {
    const out = runPackCli(['--stdin', dir], [...example, DRAFT].join('\n'));
    expect(out).toBe(runPackCli(['--stdin', dir], DRAFT));
    expect(out).toContain('1A');
    expect(out).toContain('2A');
  });

  test('emptyHint when headings exist but 0 unshipped', () => {
    writeFileSync(join(dir, 'docs/ROADMAP.md'), SHIPPED_HEADINGS);
    const out = runPackCli([dir]);
    expect(out).toContain('BINS: EMPTY');
    expect(out).toContain('Track heading');
  });

  test.each([
    ['a nonbreaking space', '\u00a0', '2A'],
    ['spaces and tabs', ' \t ', '1A'],
  ] as const)('packs the correct Track when a fence line ends with %s', (_, suffix, track) => {
    const roadmap = [
      '# Roadmap',
      '',
      '```md',
      '    ```',
      '```' + suffix,
      '## Current Plan',
      '#### Group 1: Example',
      '##### Track 1A: Example only',
      '_1 task . ~S . low risk . [example.ts]_',
      '_touches: src/example.ts_',
      '- **Show an example** -- body (S)',
      '```',
      '',
      '## Current Plan',
      '#### Group 2: Actual work',
      '##### Track 2A: Actual Track',
      '_1 task . ~S . low risk . [actual.ts]_',
      '_touches: src/actual.ts_',
      '- **Do real work** -- body (S)',
      '',
    ].join('\n');
    writeFileSync(join(dir, 'docs/ROADMAP.md'), roadmap);
    const bins = runPackCli([dir]).split('\n').filter(line => line.startsWith('- bin'));
    expect(bins).toEqual([`- bin 1 layer=0 ← {} : ${track}`]);
  });

  test('--materialize prints implicit previous-Group edges then bins', () => {
    const live = [
      '## Current Plan',
      '### Group 1: First',
      '##### Track 1A: A',
      '_touches: src/a.ts_',
      '- **Do a** -- body (S)',
      '### Group 2: Second',
      '##### Track 2A: B',
      '_touches: src/b.ts_',
      '- **Do b** -- body (S)',
      '',
    ].join('\n');
    writeFileSync(join(dir, 'docs/ROADMAP.md'), live);
    const out = runPackCli(['--materialize', dir]);
    expect(out).toContain('MATERIALIZE');
    expect(out).toContain('Group 2');
    expect(out).toContain('`_blocked-by:`');
    expect(out).toContain('BINS:');
    expect(out).toContain('TRACK_EDGES');
    expect(out).toContain('FOLDER_ONLY');
    expect(out).toContain('- (none)');
  });

  test('draft with collision spill prints TRACK_EDGES same-code item and SAME_CODE_TO_WRITE line', () => {
    const draft = join(dir, 'spill-draft.md');
    writeFileSync(
      draft,
      [
        '## Current Plan',
        '##### Track 1A: First',
        '_touches: src/shared.ts_',
        '- **Do a** -- body (S)',
        '##### Track 1B: Second',
        '_touches: src/shared.ts_',
        '- **Do b** -- body (S)',
        '',
      ].join('\n'),
    );
    const out = runPackCli(['--from', draft, dir]);
    expect(out).toContain('TRACK_EDGES (a Track may start once every Track it lists has landed):');
    expect(out).toContain('- 1B ← {1A same-code}');
    expect(out).toContain(
      "SAME_CODE_TO_WRITE (write each on the later Track's _blocked-by: line, name the shared file in its card, then re-pack):",
    );
    expect(out).toContain('- 1B ← 1A: src/shared.ts');
  });

  test('prints FOLDER_ONLY pair when a draft has a folder Track and a file Track under it', () => {
    const draft = join(dir, 'folder-draft.md');
    writeFileSync(
      draft,
      [
        '## Current Plan',
        '##### Track 1A: Folder owner',
        '_touches: src/audit/_',
        '- **Do a** -- body (S)',
        '##### Track 1B: File owner',
        '_touches: src/audit/cli.ts_',
        '- **Do b** -- body (S)',
        '',
      ].join('\n'),
    );
    const out = runPackCli(['--from', draft, dir]);
    expect(out).toContain(
      'FOLDER_ONLY (collide only through a folder entry; name files where the code shows them, then re-pack):',
    );
    expect(out).toContain('- 1A ∥ 1B: src/audit/ ⊇ src/audit/cli.ts');
  });

  test('CLAUDE.md roadmap:shared_docs marker packs Tracks sharing listed doc into one bin', () => {
    const draft = join(dir, 'shared-docs-draft.md');
    writeFileSync(
      draft,
      [
        '## Current Plan',
        '##### Track 1A: First',
        '_touches: src/a.ts, docs/runbook.md_',
        '- **Do a** -- body (S)',
        '##### Track 1B: Second',
        '_touches: src/b.ts, docs/runbook.md_',
        '- **Do b** -- body (S)',
        '',
      ].join('\n'),
    );
    const withoutMarker = runPackCli(['--from', draft, dir]);
    expect(withoutMarker).toContain('- bin 1 layer=0 ← {} : 1A');
    expect(withoutMarker).toContain('- bin 2 layer=1 ← {1A} : 1B');

    writeFileSync(join(dir, 'CLAUDE.md'), '# Project\n<!-- roadmap:shared_docs=docs/runbook.md -->\n');
    const withMarker = runPackCli(['--from', draft, dir]);
    expect(withMarker).toContain('- bin 1 layer=0 ← {} : 1A 1B');
    expect(withMarker).not.toContain('- bin 2');
  });

  // The audit resolves CLAUDE.md as the root file whenever it is a regular file, else docs/CLAUDE.md;
  // the packer must read the same file, or it emits Groups that COLLISIONS and PACKING then fail.
  test('reads the CLAUDE.md the audit reads: an empty root file wins, a root directory falls back', () => {
    const draft = join(dir, 'shared-docs-draft.md');
    writeFileSync(
      draft,
      [
        '## Current Plan',
        '##### Track 1A: First',
        '_touches: src/a.ts, docs/runbook.md_',
        '- **Do a** -- body (S)',
        '##### Track 1B: Second',
        '_touches: src/b.ts, docs/runbook.md_',
        '- **Do b** -- body (S)',
        '',
      ].join('\n'),
    );
    writeFileSync(join(dir, 'docs', 'CLAUDE.md'), '# Docs\n<!-- roadmap:shared_docs=docs/runbook.md -->\n');

    writeFileSync(join(dir, 'CLAUDE.md'), '');
    const emptyRoot = runPackCli(['--from', draft, dir]);
    expect(emptyRoot).toContain('- bin 1 layer=0 ← {} : 1A');
    expect(emptyRoot).toContain('- bin 2 layer=1 ← {1A} : 1B');

    rmSync(join(dir, 'CLAUDE.md'));
    mkdirSync(join(dir, 'CLAUDE.md'));
    const dirRoot = runPackCli(['--from', draft, dir]);
    expect(dirRoot).toContain('- bin 1 layer=0 ← {} : 1A 1B');
    expect(dirRoot).not.toContain('- bin 2');
  });
});
