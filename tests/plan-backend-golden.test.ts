import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join, relative } from 'node:path';
import { loadFixtures, makeBaseTmp, setupRepo } from './helpers/fixture-repo.ts';
import { runBinRaw, type RunBinRawResult } from './helpers/run-bin.ts';

const ROOT = join(import.meta.dir, '..');
const FIXTURES = join(import.meta.dir, 'fixtures', 'plan-backend-golden');
const UPDATE = process.env.UPDATE_SNAPSHOTS === '1';

const COMMANDS = [
  { bin: 'roadmap-pack', args: [], golden: 'pack' },
  { bin: 'roadmap-audit', args: [], golden: 'audit' },
  { bin: 'roadmap-id', args: ['migrate', '--dry-run'], golden: 'id-migrate' },
];

type GoldenExpectation = {
  exitCode: number;
  stream: 'stdout' | 'stderr';
};

const DEFAULT_EXPECTATION: GoldenExpectation = { exitCode: 0, stream: 'stdout' };

// Refusal goldens lock exact exit code and stderr bytes when a fixture intentionally triggers a refusal.
const EXPECTED_REFUSALS: Record<string, Record<string, number>> = {
  'consumer-snapshot': {
    'id-migrate': 1,
  },
};

const IDENTIFIER_PATTERNS = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  'home path': /\/(?:Users|home)\/[^\s/`]+|\b[A-Z]:\\Users\\[^\s\\`]+/i,
  'private hostname': /\b(?:[a-z\d-]+(?:\.[a-z\d-]+)*\.(?:local|internal|corp|lan|home|home\.arpa|ts\.net)(?![\w-]|\.[a-z\d])|localhost\b)/i,
  'SSH address': /\b(?:git@[^\s:]+:|ssh:\/\/)/i,
  login: /(?<![\w@])@[a-z\d][a-z\d_-]*/i,
  UUID: /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i,
  'store or external item ID': /\b(?:store(?:[-_\s]+message)?|work[-_\s]+item)\s*(?:ID\s*)?[:=#]?\s*`?[\da-f]{8}\b/i,
  'token prefix': /\b(?:gh[pousr]_\w+|github_pat_\w+|eyJ[\w-]+|sk-[\w-]+)/,
};

const FORGE_HOSTS = new Set(['github.com', 'gitlab.com', 'bitbucket.org', 'codeberg.org']);
const EXAMPLE_HOST_RE = /^(?:(?:[a-z\d-]+\.)*example\.(?:com|org|net)|(?:[a-z\d-]+\.)*(?:example|invalid|test))$/i;
const BARE_HOSTNAME_RE =
  /(?<![\w@/-])\b([a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)*\.(?:com|net|org|io|dev|app|cloud|arpa|edu|gov|mil|info|biz|xyz|tech|site|online|uk|ca|de|fr|au|jp|eu|localdomain|private))(?![\w-]|\.[a-z\d])/gi;
const URL_HOST_RE = /(?:[a-z][a-z\d+.-]*:)?\/\/(?:[^/\s?#@]+@)?(\[[0-9a-z:.%_-]+\]|[a-z\d_](?:[a-z\d._-]*[a-z\d_])?)(?![\w-]|\.[a-z\d_])/gi;

function isAllowedHostname(host: string): boolean {
  const lower = host.toLowerCase();
  return FORGE_HOSTS.has(lower) || EXAMPLE_HOST_RE.test(lower);
}

// Names and project-specific prose still require manual review when adding fixtures.
function findPersonalIdentifiers(text: string): string[] {
  const findings = Object.entries(IDENTIFIER_PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([kind]) => kind);

  const bareHosts = Array.from(text.matchAll(BARE_HOSTNAME_RE), ([, host]) => host!);
  const urlHosts = Array.from(text.matchAll(URL_HOST_RE), ([, host]) => host!);
  if ([...bareHosts, ...urlHosts].some((host) => !isAllowedHostname(host))) {
    findings.push('hostname');
  }

  const forgeOwners = text.matchAll(/\b(?:github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)\.?(?:(?::\d+)?\/+|:)([\w-]+(?:\.[\w-]+)*)(?:\/[\w.-]+)?/gi);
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

function replaceBuffer(haystack: Buffer, needle: Buffer, replacement: Buffer): Buffer {
  if (needle.length === 0) return haystack;
  const parts: Buffer[] = [];
  let offset = 0;
  while (offset <= haystack.length) {
    const idx = haystack.indexOf(needle, offset);
    if (idx === -1) {
      parts.push(haystack.subarray(offset));
      break;
    }
    parts.push(haystack.subarray(offset, idx), replacement);
    offset = idx + needle.length;
  }
  return Buffer.concat(parts);
}

function checkGolden(
  path: string,
  label: string,
  result: RunBinRawResult,
  repo: string,
  update: boolean,
  expectation: GoldenExpectation = DEFAULT_EXPECTATION,
): void {
  const goldenStream = result[expectation.stream];
  const otherStream = expectation.stream === 'stdout' ? result.stderr : result.stdout;
  if (result.exitCode !== expectation.exitCode || otherStream.length !== 0 || goldenStream.length === 0) {
    const action = update ? 'refusing to update golden' : 'invalid command output';
    throw new Error(
      `[${label}] ${action} (exit=${result.exitCode}, stderr bytes=${result.stderr.length}, ` +
      `stdout bytes=${result.stdout.length})`,
    );
  }

  const normalized = replaceBuffer(goldenStream, Buffer.from(repo, 'utf8'), Buffer.from('<TMPDIR>', 'utf8'));
  const normalizedText = normalized.toString('utf8');
  assertScrubbed(normalizedText, label);
  if (update) {
    writeFileSync(path, normalized);
    return;
  }

  if (!existsSync(path)) {
    throw new Error(`[${label}] missing ${path} (run with UPDATE_SNAPSHOTS=1 to seed)`);
  }
  const expected = readFileSync(path);
  if (!expected.equals(normalized)) {
    const expectedText = expected.toString('utf8');
    assertScrubbed(expectedText, label);
    throw new Error(
      `[${label}] golden drift (run with UPDATE_SNAPSHOTS=1 to accept):\n` +
      `--- expected\n${JSON.stringify(expectedText)}\n--- actual\n${JSON.stringify(normalizedText)}`,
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

  test('fixture tree includes repository and consumer snapshots and uses generic names', () => {
    const names = fixtures.map(({ name }) => name);
    expect(names).toContain('repo-snapshot');
    expect(names).toContain('consumer-snapshot');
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
        const result = runBinRaw(join(ROOT, 'bin', bin), [...args, repo], {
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
        const refusalExitCode = EXPECTED_REFUSALS[fix.name]?.[golden];
        const expectation = refusalExitCode !== undefined
          ? { exitCode: refusalExitCode, stream: 'stderr' as const }
          : undefined;
        checkGolden(join(fix.dir, `${golden}.expected.txt`), label, result, repo, UPDATE, expectation);
      }, 60_000);
    }
  }

  test.each([
    { stdout: Buffer.from('output\n'), stderr: Buffer.alloc(0), exitCode: 1 },
    { stdout: Buffer.from('output\n'), stderr: Buffer.from('warning\n'), exitCode: 0 },
    { stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), exitCode: 0 },
  ])('snapshot accept preserves the golden on invalid output (%j)', (result) => {
    const path = join(baseTmp, 'existing.expected.txt');
    const original = 'original\r\n\n';
    writeFileSync(path, original);
    expect(() => checkGolden(path, 'test', result, baseTmp, true)).toThrow('refusing to update golden');
    expect(readFileSync(path, 'utf8')).toBe(original);
  });

  test('refusal expectation seeds and compares stderr bytes for expected non-zero exit', () => {
    const path = join(baseTmp, 'refusal.expected.txt');
    const repo = join(baseTmp, 'refusal-repo');
    const expectation: GoldenExpectation = { exitCode: 1, stream: 'stderr' };
    const result = {
      stdout: Buffer.alloc(0),
      stderr: Buffer.from(`REFUSED ${repo}/docs/roadmap-shipped.md:11\n`),
      exitCode: 1,
    };
    checkGolden(path, 'refusal', result, repo, true, expectation);
    expect(readFileSync(path, 'utf8')).toBe('REFUSED <TMPDIR>/docs/roadmap-shipped.md:11\n');
    expect(() => checkGolden(path, 'refusal', result, repo, false, expectation)).not.toThrow();
    expect(() =>
      checkGolden(path, 'refusal', { ...result, stderr: Buffer.from('other\n') }, repo, false, expectation),
    ).toThrow('golden drift');
  });

  test.each([
    { stdout: Buffer.alloc(0), stderr: Buffer.from('refused\n'), exitCode: 0 },
    { stdout: Buffer.from('unexpected\n'), stderr: Buffer.from('refused\n'), exitCode: 1 },
    { stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), exitCode: 1 },
  ])('refusal expectation preserves the golden on invalid output (%j)', (result) => {
    const path = join(baseTmp, 'existing-refusal.expected.txt');
    const original = 'original refusal\n';
    writeFileSync(path, original);
    const expectation: GoldenExpectation = { exitCode: 1, stream: 'stderr' };
    expect(() => checkGolden(path, 'refusal', result, baseTmp, true, expectation))
      .toThrow('refusing to update golden');
    expect(readFileSync(path, 'utf8')).toBe(original);
  });

  test('snapshot accept preserves trailing bytes and replaces literal repo paths', () => {
    const path = join(baseTmp, 'line-endings.expected.txt');
    const repo = join(baseTmp, 'test.[repo]');
    const result = { stdout: Buffer.from(`${repo}\r\n${repo}\n\n`), stderr: Buffer.alloc(0), exitCode: 0 };
    checkGolden(path, 'test', result, repo, true);
    expect(readFileSync(path, 'utf8')).toBe('<TMPDIR>\r\n<TMPDIR>\n\n');
    expect(() => checkGolden(path, 'test', { ...result, stdout: result.stdout.subarray(0, -1) }, repo, false))
      .toThrow('golden drift');
  });

  test('snapshot drift reports the identifier class without echoing unsanitized expected output', () => {
    const path = join(baseTmp, 'unscrubbed.expected.txt');
    writeFileSync(path, 'author@fixture.invalid\n');
    const result = { stdout: Buffer.from('scrubbed\n'), stderr: Buffer.alloc(0), exitCode: 0 };

    expect(() => checkGolden(path, 'test', result, baseTmp, false))
      .toThrow(new Error('[test] forbidden identifier classes: email'));
  });

  test('raw-byte capture preserves malformed UTF-8 bytes without U+FFFD replacement', () => {
    const binOpts = { home: homeDir, gstackExtendDir: ROOT, gstackExtendStateDir: stateDir };
    const first = runBinRaw(
      process.execPath,
      ['-e', 'process.stdout.write(Buffer.from([0xff, 0xfe, 0x0a]))'],
      binOpts,
    );
    const second = runBinRaw(
      process.execPath,
      ['-e', 'process.stdout.write(Buffer.from([0xfe, 0xff, 0x0a]))'],
      binOpts,
    );
    expect(first.stdout.equals(Buffer.from([0xff, 0xfe, 0x0a]))).toBe(true);
    expect(second.stdout.equals(Buffer.from([0xfe, 0xff, 0x0a]))).toBe(true);

    const path = join(baseTmp, 'raw-bytes.expected.txt');
    checkGolden(path, 'raw-bytes', first, baseTmp, true);
    const stored = readFileSync(path);
    expect(stored.equals(Buffer.from([0xff, 0xfe, 0x0a]))).toBe(true);
    expect(stored.includes(Buffer.from([0xef, 0xbf, 0xbd]))).toBe(false);

    // Identical malformed UTF-8 bytes pass; differing malformed bytes and literal U+FFFD fail as drift.
    expect(() => checkGolden(path, 'raw-bytes', first, baseTmp, false)).not.toThrow();
    expect(() => checkGolden(path, 'raw-bytes', second, baseTmp, false)).toThrow('golden drift');
    expect(() =>
      checkGolden(
        path,
        'raw-bytes',
        { stdout: Buffer.from('\ufffd\ufffd\n', 'utf8'), stderr: Buffer.alloc(0), exitCode: 0 },
        baseTmp,
        false,
      ),
    ).toThrow('golden drift');

    // Malformed UTF-8 bytes adjacent to <TMPDIR> path replacement remain intact.
    const repo = join(baseTmp, 'raw-repo');
    const adjPath = join(baseTmp, 'raw-adj.expected.txt');
    const adjResult = {
      stdout: Buffer.concat([Buffer.from([0xff]), Buffer.from(repo, 'utf8'), Buffer.from([0xfe, 0x0a])]),
      stderr: Buffer.alloc(0),
      exitCode: 0,
    };
    checkGolden(adjPath, 'raw-adj', adjResult, repo, true);
    expect(
      readFileSync(adjPath).equals(
        Buffer.concat([Buffer.from([0xff]), Buffer.from('<TMPDIR>', 'utf8'), Buffer.from([0xfe, 0x0a])]),
      ),
    ).toBe(true);
    expect(() => checkGolden(adjPath, 'raw-adj', adjResult, repo, false)).not.toThrow();
  });
});

describe('planning fixture identifier guard', () => {
  test.each([
    ['email', 'author@fixture.invalid'],
    ['home path', '/home/fixture-user/project'],
    ['home path', '/Users/fixture-user/project'],
    ['home path', 'C:\\Users\\fixture-user\\project'],
    ...['local', 'internal', 'corp', 'lan', 'home', 'home.arpa', 'ts.net'].map((suffix) => [
      'private hostname',
      `host.${suffix}`,
    ]),
    ['private hostname', 'See host.local.'],
    ['private hostname', 'box.tail1234.ts.net'],
    ['private hostname', 'localhost'],
    ['hostname', 'box.fixture-corp.com'],
    ['hostname', 'box.tail1234.ts.net'],
    ['hostname', 'host.home.arpa'],
    ['hostname', 'http://devbox:8080'],
    ['hostname', '[Docs](https://my-company.com)'],
    ['hostname', '"url": "https://my-company.com"'],
    ['hostname', '`http://devbox`'],
    ['hostname', '<https://my-company.io>'],
    ['hostname', 'http://[::1]:8080'],
    ['hostname', 'git://build.fixture-corp.com/x'],
    ['hostname', 'https://devbox?next=a@example'],
    ['hostname', 'http://my_corp_api:8080'],
    ['hostname', '//my-company.com/api'],
    ['hostname', 'http://[fe80::1%25en0]:8080'],
    ['forge repository', 'https://github.com:443/fixture-owner/sample'],
    ['forge repository', 'https://github.com./fixture-owner/sample'],
    ['forge repository', 'https://github.com//fixture-owner/sample'],
    ['forge repository', 'github.com:fixture-owner/sample'],
    ...['10.1.2.3', '172.31.5.6', '192.168.3.4', '127.0.0.1'].map((ip) => ['private IPv4 address', ip]),
    ['SSH address', 'git@fixture.invalid:sample/repo.git'],
    ['SSH address', 'ssh://fixture.invalid/sample/repo'],
    ['forge repository', 'https://github.com/fixture-owner/sample'],
    ['forge repository', 'https://github.com/fixture-owner'],
    ['forge repository', 'https://github.com/fixture-owner/'],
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
      'See example.com, example.org, https://github.com/example-org, and https://github.com/example-org/example-app.',
      'Files: scripts/full-suite.sh and ROADMAP.md.',
    ].join('\n'))).toEqual([]);
  });
});
