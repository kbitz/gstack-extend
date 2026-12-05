import { isIP } from 'node:net';

const IDENTIFIER_PATTERNS: Record<string, RegExp> = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  'home path': /\/(?:Users|home)\/[^\s/`]+|\b[A-Z]:\\+Users\\+[^\s\\`"]+/i,
  'private hostname':
    /\b(?:[a-z\d_-]+(?:\.[a-z\d_-]+)*\.(?:local|internal|corp|lan|home|home\.arpa|ts\.net)(?![\w-]|\.[a-z\d_])|localhost\b)/i,
  'SSH address': /\b(?:git@[^\s:]+:|ssh:\/\/)/i,
  login: /(?<![\w@])@[a-z\d][a-z\d_-]*/i,
  UUID: /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i,
  'store or external item ID': /\b(?:store(?:[-_\s]+message)?|work[-_\s]+item)\s*(?:ID\s*)?[:=#]?\s*`?[\da-f]{8}\b/i,
  'token prefix': /\b(?:gh[pousr]_\w+|github_pat_\w+|eyJ[\w-]+|sk-[\w-]+)/,
};

const FORGE_HOSTS = new Set(['github.com', 'gitlab.com', 'bitbucket.org', 'codeberg.org']);
const PUBLIC_FORGE_DOCS_HOSTS = new Set(['cli.github.com', 'docs.github.com']);
const EXAMPLE_HOST_RE =
  /^(?:(?:[a-z\d_-]+\.)*example\.(?:com|org|net)|(?:[a-z\d_-]+\.)*(?:example|invalid|test))$/i;
const BARE_HOSTNAME_RE =
  /(?<![a-z\d_.@-])(-*[a-z\d_](?:[a-z\d_-]*[a-z\d_])?(?:\.[a-z\d_](?:[a-z\d_-]*[a-z\d_])?)*\.(?:com|net|org|io|dev|app|cloud|arpa|edu|gov|mil|info|biz|xyz|tech|site|online|uk|ca|de|fr|au|jp|eu|localdomain|private))(?![\w-]|\.[a-z\d_])/gi;
const URL_HOST_RE =
  /(?:[a-z][a-z\d+.-]*:)?\/\/(?:[^/\s?#@\\]+@)?(\[[0-9a-z:.%_-]+\]|[^/\\?#: \t\r\n"'`<>()[\]{}|^$@]+)/gi;
const FORGE_HOST_PATH_RE =
  /(?<![a-z\d_.-])(-*(?:[a-z\d_-]+\.)*(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org))\.?(?:(?::\d*)?(\/+)|(:))([^\s"'`<>()[\]{}|^\\?#]*)/gi;
const IPV6_CANDIDATE_RE = /(?<![a-z\d:])\[?([0-9a-f]{0,4}(?::[0-9a-f]{0,4}){2,7})\]?(?![a-z\d:])/gi;
const EXAMPLE_OWNERS = new Set(['example', 'example-org', 'example-owner']);
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });

function decodePercentUtf8(input: string): string {
  if (!input.includes('%')) return input;
  const bytes: number[] = [];
  let out = '';
  const flush = () => {
    if (bytes.length > 0) {
      out += UTF8_DECODER.decode(new Uint8Array(bytes));
      bytes.length = 0;
    }
  };
  for (let i = 0; i < input.length; i++) {
    if (input[i] === '%' && i + 2 < input.length) {
      const hex = input.slice(i + 1, i + 3);
      if (/^[0-9a-fA-F]{2}$/.test(hex)) {
        bytes.push(Number.parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    flush();
    out += input[i];
  }
  flush();
  return out;
}

function isAllowedHostname(host: string): boolean {
  const lower = host.toLowerCase();
  return FORGE_HOSTS.has(lower) || PUBLIC_FORGE_DOCS_HOSTS.has(lower) || EXAMPLE_HOST_RE.test(lower);
}

function normalizeUrlHost(raw: string): string | null {
  if (raw.startsWith('[')) return null;
  const decoded = decodePercentUtf8(raw)
    .normalize('NFKC')
    .replace(/[\u3002\uFF0E\uFF61]/g, '.')
    .toLowerCase()
    .replace(/\.$/, '');
  if (decoded === '' || decoded.includes('%') || /[^\x00-\x7f]/.test(decoded)) {
    return null;
  }
  return decoded;
}

function hasDisallowedForgeOwner(text: string): boolean {
  for (const match of text.matchAll(FORGE_HOST_PATH_RE)) {
    const [, rawFullHost, forgeHost, slashes, colon, rawPath = ''] = match;
    if (!rawFullHost || !forgeHost) return true;
    const fullHost = rawFullHost.replace(/^-+/, '').toLowerCase();
    if (PUBLIC_FORGE_DOCS_HOSTS.has(fullHost)) continue;
    if (colon !== undefined && /^\d*$/.test(rawPath)) continue;

    const segments: string[] = [];
    for (const rawSeg of rawPath.split('/')) {
      const decoded = decodePercentUtf8(rawSeg);
      if (decoded === '' || decoded === '.') continue;
      if (decoded === '..') {
        segments.pop();
        continue;
      }
      segments.push(decoded);
    }

    if (segments.length === 0) continue;

    const first = segments[0]!;
    const rawOwner =
      forgeHost.toLowerCase() === 'github.com' &&
      slashes !== undefined &&
      first.toLowerCase() === 'orgs' &&
      segments.length >= 2
        ? segments[1]!
        : first;

    if (rawOwner.startsWith('$') || rawOwner.startsWith('{') || rawOwner.startsWith('<')) continue;
    const owner = rawOwner.replace(/^[^\w.-]+/, '').replace(/[^\w.-].*$/, '').replace(/\.+$/, '');
    if (owner === '') continue;
    if (!EXAMPLE_OWNERS.has(owner.toLowerCase())) return true;
  }
  return false;
}

function expandIpv6Hextets(address: string): string[] | null {
  if (isIP(address) !== 6) return null;
  const parts = address.toLowerCase().split('::');
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts[1] ? parts[1].split(':') : [];
  if (parts.length === 1) {
    return head.map((h) => h.padStart(4, '0'));
  }
  const missing = 8 - head.length - tail.length;
  if (missing < 0) return null;
  return [
    ...head.map((h) => h.padStart(4, '0')),
    ...Array.from({ length: missing }, () => '0000'),
    ...tail.map((h) => h.padStart(4, '0')),
  ];
}

function isTailscaleUlaIpv6(candidate: string): boolean {
  const hextets = expandIpv6Hextets(candidate);
  return hextets !== null && hextets[0] === 'fd7a' && hextets[1] === '115c' && hextets[2] === 'a1e0';
}

// Names and project-specific prose still require manual review when adding fixtures.
export function findPersonalIdentifiers(text: string): string[] {
  const findings = Object.entries(IDENTIFIER_PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([kind]) => kind);

  const bareHosts = Array.from(text.matchAll(BARE_HOSTNAME_RE), ([, host]) => (host ?? '').replace(/^-+/, ''));
  const hasDisallowedBareHost = bareHosts.some((host) => host !== '' && !isAllowedHostname(host));
  const hasDisallowedUrlHost = Array.from(text.matchAll(URL_HOST_RE), ([, host]) => host ?? '').some((host) => {
    if (host === '') return false;
    const normalized = normalizeUrlHost(host);
    return normalized === null || !isAllowedHostname(normalized);
  });
  if (hasDisallowedBareHost || hasDisallowedUrlHost) {
    findings.push('hostname');
  }

  if (hasDisallowedForgeOwner(text)) {
    findings.push('forge repository');
  }

  const addresses = text.match(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?!\d|\.\d)/g) ?? [];
  if (
    addresses.some((address) => {
      if (isIP(address) !== 4) return false;
      const [first, second] = address.split('.').map(Number);
      return (
        first === 10 ||
        first === 127 ||
        (first === 100 && second !== undefined && second >= 64 && second <= 127) ||
        (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
        (first === 192 && second === 168)
      );
    })
  ) {
    findings.push('private IPv4 address');
  }

  const ipv6Candidates = Array.from(text.matchAll(IPV6_CANDIDATE_RE), ([, addr]) => addr ?? '');
  if (ipv6Candidates.some((addr) => addr !== '' && isTailscaleUlaIpv6(addr))) {
    findings.push('private IPv6 address');
  }

  return findings;
}

export function assertScrubbed(text: string, label: string): void {
  const findings = findPersonalIdentifiers(text);
  if (findings.length > 0) throw new Error(`[${label}] forbidden identifier classes: ${findings.join(', ')}`);
}
