import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join, relative } from 'node:path';
import { loadFixtures, makeBaseTmp, setupRepo } from './helpers/fixture-repo.ts';
import { runBin, type RunBinResult } from './helpers/run-bin.ts';

const ROOT = join(import.meta.dir, '..');
const FIXTURES = join(import.meta.dir, 'fixtures', 'plan-backend-golden');
const UPDATE = process.env.UPDATE_SNAPSHOTS === '1';

const COMMANDS = [
  { bin: 'roadmap-pack', args: [], golden: 'pack' },
  { bin: 'roadmap-audit', args: [], golden: 'audit' },
  { bin: 'roadmap-id', args: ['migrate', '--dry-run'], golden: 'id-migrate' },
];

const IDENTIFIER_PATTERNS = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  'home path': /\/(?:Users|home)\/[^\s/`]+|\b[A-Z]:\\Users\\[^\s\\`]+/i,
  'private hostname': /\b(?:[a-z\d-]+\.(?:local|internal|corp|lan|home)(?![\w.-])|localhost\b)/i,
  'SSH address': /\b(?:git@[^\s:]+:|ssh:\/\/)/i,
  login: /(?<![\w@])@[a-z\d][a-z\d_-]*/i,
  UUID: /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i,
  'store or external item ID': /\b(?:store(?:[-_\s]+message)?|work[-_\s]+item)\s*(?:ID\s*)?[:=#]?\s*`?[\da-f]{8}\b/i,
  'token prefix': /\b(?:gh[pousr]_\w+|github_pat_\w+|eyJ[\w-]+|sk-[\w-]+)/,
};

// Names and project-specific prose still require manual review when adding fixtures.
function findPersonalIdentifiers(text: string): string[] {
  const findings = Object.entries(IDENTIFIER_PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([kind]) => kind);

  const forgeOwners = text.matchAll(/\b(?:github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)\/([\w.-]+)\/[\w.-]+/gi);
  const exampleOwners = new Set(['example', 'example-org', 'example-owner']);
  if (Array.from(forgeOwners).some(([, owner]) => !exampleOwners.has(owner.toLowerCase()))) {
    findings.push('forge repository');
  }

  const addresses = text.match(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?!\d|\.\d)/g) ?? [];
  if (addresses.some((address) => {
    if (isIP(address) !== 4) return false;
    const [first, second] = address.split('.').map(Number);
    return first === 10 || first === 127 || (first === 172 && second >= 16 && second <= 31)
      || (first === 192 && second === 168);
  })) {
    findings.push('private IPv4 address');
  }

  return findings;
}

function assertScrubbed(text: string, label: string): void {
  const findings = findPersonalIdentifiers(text);
  if (findings.length > 0) throw new Error(`[${label}] forbidden identifier classes: ${findings.join(', ')}`);
}

function filePaths(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function checkGolden(path: string, label: string, result: RunBinResult, repo: string, update: boolean): void {
  if (result.exitCode !== 0 || result.stderr !== '' || result.stdout.length === 0) {
    const action = update ? 'refusing to update golden' : 'invalid command output';
    throw new Error(
      `[${label}] ${action} (exit=${result.exitCode}, stderr bytes=${Buffer.byteLength(result.stderr)}, ` +
      `stdout bytes=${Buffer.byteLength(result.stdout)})`,
    );
  }

  const stdout = result.stdout.replace(new RegExp(escapeRegExp(repo), 'g'), '<TMPDIR>');
  assertScrubbed(stdout, label);
  if (update) {
    writeFileSync(path, stdout);
    return;
  }

  if (!existsSync(path)) {
    throw new Error(`[${label}] missing ${path} (run with UPDATE_SNAPSHOTS=1 to seed)`);
  }
  const expected = readFileSync(path);
  if (!expected.equals(Buffer.from(stdout))) {
    const expectedText = expected.toString('utf8');
    assertScrubbed(expectedText, label);
    throw new Error(
      `[${label}] golden drift (run with UPDATE_SNAPSHOTS=1 to accept):\n` +
      `--- expected\n${JSON.stringify(expectedText)}\n--- actual\n${JSON.stringify(stdout)}`,
    );
  }
}

describe('files-mode planning goldens', () => {
  const baseTmp = makeBaseTmp('plan-backend-golden-');
  const homeDir = join(baseTmp, 'home');
  const stateDir = join(baseTmp, 'state');
  mkdirSync(homeDir);
  mkdirSync(stateDir);
  afterAll(() => rmSync(baseTmp, { recursive: true, force: true }));

  const fixtures = loadFixtures(FIXTURES);

  test('fixture tree includes the repository snapshot and uses generic names', () => {
    expect(fixtures.map(({ name }) => name)).toContain('repo-snapshot');
    for (const { name, dir } of fixtures) {
      expect(name).toMatch(/^[a-z0-9-]+$/);
      expect(statSync(join(dir, 'files')).isDirectory()).toBe(true);
    }
  });

  test('all fixture inputs and golden outputs are scrubbed', () => {
    for (const path of filePaths(FIXTURES)) {
      assertScrubbed(path, 'fixture path');
      assertScrubbed(readFileSync(join(FIXTURES, path), 'utf8'), path);
    }
  });

  for (const fix of fixtures) {
    for (const { bin, args, golden } of COMMANDS) {
      const label = `${fix.name} / ${[bin, ...args].join(' ')}`;
      test(label, () => {
        const repo = setupRepo(fix.dir, baseTmp);
        const paths = golden === 'id-migrate' ? filePaths(repo) : [];
        const before = paths.map((path) => readFileSync(join(repo, path)));
        const result = runBin(join(ROOT, 'bin', bin), [...args, repo], {
          home: homeDir,
          gstackExtendDir: ROOT,
          gstackExtendStateDir: stateDir,
        });
        if (golden === 'id-migrate') {
          expect(filePaths(repo)).toEqual(paths);
          for (const [index, path] of paths.entries()) {
            expect(readFileSync(join(repo, path)).equals(before[index]), path).toBe(true);
          }
        }
        checkGolden(join(fix.dir, `${golden}.expected.txt`), label, result, repo, UPDATE);
      }, 60_000);
    }
  }

  test.each([
    { stdout: 'output\n', stderr: '', exitCode: 1 },
    { stdout: 'output\n', stderr: 'warning\n', exitCode: 0 },
    { stdout: '', stderr: '', exitCode: 0 },
  ])('snapshot accept preserves the golden on invalid output (%j)', (result) => {
    const path = join(baseTmp, 'existing.expected.txt');
    const original = 'original\r\n\n';
    writeFileSync(path, original);
    expect(() => checkGolden(path, 'test', result, baseTmp, true)).toThrow('refusing to update golden');
    expect(readFileSync(path, 'utf8')).toBe(original);
  });

  test('snapshot accept preserves trailing bytes and replaces literal repo paths', () => {
    const path = join(baseTmp, 'line-endings.expected.txt');
    const repo = join(baseTmp, 'test.[repo]');
    const result = { stdout: `${repo}\r\n${repo}\n\n`, stderr: '', exitCode: 0 };
    checkGolden(path, 'test', result, repo, true);
    expect(readFileSync(path, 'utf8')).toBe('<TMPDIR>\r\n<TMPDIR>\n\n');
    expect(() => checkGolden(path, 'test', { ...result, stdout: result.stdout.slice(0, -1) }, repo, false))
      .toThrow('golden drift');
  });

  test('snapshot drift reports the identifier class without echoing unsanitized expected output', () => {
    const path = join(baseTmp, 'unscrubbed.expected.txt');
    writeFileSync(path, 'author@fixture.invalid\n');
    const result = { stdout: 'scrubbed\n', stderr: '', exitCode: 0 };

    expect(() => checkGolden(path, 'test', result, baseTmp, false))
      .toThrow(new Error('[test] forbidden identifier classes: email'));
  });
});

describe('planning fixture identifier guard', () => {
  test.each([
    ['email', 'author@fixture.invalid'],
    ['home path', '/home/fixture-user/project'],
    ['home path', '/Users/fixture-user/project'],
    ['home path', 'C:\\Users\\fixture-user\\project'],
    ...['local', 'internal', 'corp', 'lan', 'home'].map((suffix) => ['private hostname', `host.${suffix}`]),
    ['private hostname', 'localhost'],
    ...['10.1.2.3', '172.31.5.6', '192.168.3.4', '127.0.0.1'].map((ip) => ['private IPv4 address', ip]),
    ['SSH address', 'git@fixture.invalid:sample/repo.git'],
    ['SSH address', 'ssh://fixture.invalid/sample/repo'],
    ['forge repository', 'https://github.com/fixture-owner/sample'],
    ['forge repository', 'https://gitlab.com/fixture-owner/sample'],
    ['login', '@fixture-user'],
    ['UUID', '12345678-1234-1234-1234-123456789abc'],
    ['store or external item ID', 'store message a1b2c3d4'],
    ['store or external item ID', 'work_item: a1b2c3d4'],
    ['store or external item ID', 'work-item ID a1b2c3d4'],
    ...['ghp_', 'gho_', 'ghu_', 'ghs_', 'ghr_', 'github_pat_', 'eyJ', 'sk-'].map((prefix) => [
      'token prefix',
      `${prefix}sample`,
    ]),
  ])('flags %s in %s', (kind, text) => {
    expect(findPersonalIdentifiers(text)).toContain(kind);
  });

  test('allows canonical planning IDs and example domains and repositories', () => {
    expect(findPersonalIdentifiers([
      '##### Track 1A: Example',
      '_id: wi-a1b2c3_',
      '_blocked-by: wi-cafe, wi-deadbeef_',
      'Work item ID: wi-deadbeef',
      'See example.com, example.org, and https://github.com/example-org/example-app.',
    ].join('\n'))).toEqual([]);
  });
});
