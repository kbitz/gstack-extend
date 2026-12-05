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
  /(?<![\p{L}\p{N}\p{M}_.@-])([\p{L}\p{N}\p{M}_.-]+\.(?:com|net|org|io|dev|app|cloud|arpa|edu|gov|mil|info|biz|xyz|tech|site|online|uk|ca|de|fr|au|jp|eu|localdomain|private))(?![\p{L}\p{N}\p{M}_-]|\.[\p{L}\p{N}\p{M}_-])/giu;
const URL_REFERENCE_RE =
  /((?:[a-z][a-z\d+.-]*:)?\/\/(?:[^/\s?#@\\]+@)?(\[[0-9a-z:.%_-]+\]|[^/\\?#:\s"'`<>()[\]{}|^$@]+))(?:(?:(?::\d*)?(\/+)|:)(?=([^\s"'`<>()[\]{}|^\\?#]*)))?/gi;
const BARE_HOST_PATH_RE =
  /(?<![\p{L}\p{N}\p{M}_.-])([\p{L}\p{N}\p{M}_.-]+\.[\p{L}\p{N}\p{M}_-]+)\.?(?=(?:(?::\d*)?(\/+)|:)([^\s"'`<>()[\]{}|^\\?#]*))/giu;
const IPV6_CANDIDATE_RE =
  /(?<![a-z\d:])(?:[a-f\d-]*[g-z_][a-z\d_-]*:)?\[?([0-9a-f]{0,4}(?::[0-9a-f]{0,4}){2,7}(?:\.\d{1,3}){0,3})\]?(?![a-z\d:]|\.\d)/gi;
const EXAMPLE_OWNERS = new Set(['example', 'example-org', 'example-owner']);
const UTF8_DECODER = new TextDecoder('utf-8', { ignoreBOM: true });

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

function normalizeUrlHost(raw: string): string {
  const decoded = decodePercentUtf8(raw).replace(/[\u3002\uFF0E\uFF61]/g, '.');
  // IDNA dots are accepted. Other fullwidth ASCII spellings stay visible to the guard.
  const normalized = /[\uFF01-\uFF5E]/.test(decoded) ? decoded : decoded.normalize('NFKC');
  return normalized.toLowerCase().replace(/\.$/, '');
}

function hasDisallowedForgeOwner(host: string, rawPath: string, slashForm: boolean): boolean {
  if (PUBLIC_FORGE_DOCS_HOSTS.has(host) || (!slashForm && /^\d*$/.test(rawPath))) return false;
  const forgeHost = [...FORGE_HOSTS].find((forge) => host === forge || host.endsWith('.' + forge));
  if (forgeHost === undefined) return false;

  const segments: string[] = [];
  for (const rawSegment of rawPath.split('/')) {
    const segment = decodePercentUtf8(rawSegment);
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      segments.pop();
    } else {
      segments.push(segment);
    }
  }

  const [first, second] = segments;
  const rawOwner = forgeHost === 'github.com' && slashForm && first?.toLowerCase() === 'orgs'
    ? second ?? first
    : first;
  if (rawOwner === undefined || /^[$<{]/.test(rawOwner)) return false;
  const owner = rawOwner.match(/^[^\w.-]*([\w.-]+)/)?.[1]?.replace(/\.+$/, '');
  return !!owner && !EXAMPLE_OWNERS.has(owner.toLowerCase());
}

function findHostIdentifiers(text: string): string[] {
  let disallowedHost = false;
  let disallowedOwner = false;
  const bareParts: string[] = [];
  let end = 0;
  let urlPathEnd = 0;
  const references = new RegExp(URL_REFERENCE_RE);
  for (let match = references.exec(text); match; match = references.exec(text)) {
    const [, authority = '', rawHost = '', slashes, path] = match;
    const { index } = match;
    const schemeLess = authority.startsWith('//');
    // Inside a URL path, repeated slashes are separators. Explicit nested URLs still get checked.
    if (schemeLess && index < urlPathEnd) {
      references.lastIndex = index + 2;
      continue;
    }
    urlPathEnd = Math.max(urlPathEnd, index + match[0].length + (path?.length ?? 0));
    bareParts.push(text.slice(end, index), ' ');
    end = index + authority.length;

    if (path === undefined && schemeLess && /^(?:-+|=+|\*+)$/.test(rawHost)) continue;
    const hostText = path === undefined ? rawHost.replace(/[,;!*\u2019\u201D\u2026]+\.?$/, '') : rawHost;
    const host = normalizeUrlHost(hostText);
    disallowedHost ||= !/^[a-z\d_.-]+$/.test(host) || !isAllowedHostname(host);
    if (path !== undefined) {
      disallowedOwner ||= hasDisallowedForgeOwner(host, path, slashes !== undefined);
    }
  }

  // URL authorities already have a normalized result. Scan the surrounding text and paths independently.
  bareParts.push(text.slice(end));
  const bareText = bareParts.join('');
  disallowedHost ||= Array.from(bareText.matchAll(BARE_HOSTNAME_RE)).some(([, host = '']) =>
    !isAllowedHostname(host.replace(/^[.-]+/, '')));
  disallowedOwner ||= Array.from(bareText.matchAll(BARE_HOST_PATH_RE)).some(([, host = '', slashes, path = '']) =>
    hasDisallowedForgeOwner(host.replace(/^[.-]+/, '').toLowerCase(), path, slashes !== undefined));

  const findings: string[] = [];
  if (disallowedHost) findings.push('hostname');
  if (disallowedOwner) findings.push('forge repository');
  return findings;
}

function isTailscaleUlaIpv6(candidate: string): boolean {
  // After IPv6 validation the three nonzero, four-digit prefix groups must appear literally.
  return isIP(candidate) === 6 && candidate.toLowerCase().startsWith('fd7a:115c:a1e0:');
}

// Names and project-specific prose still require manual review when adding fixtures.
export function findPersonalIdentifiers(text: string): string[] {
  const findings = Object.entries(IDENTIFIER_PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([kind]) => kind);

  findings.push(...findHostIdentifiers(text));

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
