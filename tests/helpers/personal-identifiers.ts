import { isIP } from 'node:net';

const IDENTIFIER_PATTERNS: Record<string, RegExp> = {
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
const PUBLIC_FORGE_DOCS_HOSTS = new Set(['cli.github.com', 'docs.github.com']);
const EXAMPLE_HOST_RE = /^(?:(?:[a-z\d-]+\.)*example\.(?:com|org|net)|(?:[a-z\d-]+\.)*(?:example|invalid|test))$/i;
const BARE_HOSTNAME_RE =
  /(?<![\w@/-])\b([a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)*\.(?:com|net|org|io|dev|app|cloud|arpa|edu|gov|mil|info|biz|xyz|tech|site|online|uk|ca|de|fr|au|jp|eu|localdomain|private))(?![\w-]|\.[a-z\d])/gi;
const URL_HOST_RE = /(?:[a-z][a-z\d+.-]*:)?\/\/(?:[^/\s?#@]+@)?(\[[0-9a-z:.%_-]+\]|[a-z\d_](?:[a-z\d._-]*[a-z\d_])?)(?![\w-]|\.[a-z\d_])/gi;
const FORGE_OWNER_RE =
  /(?<![\w.-])(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)\.?(?:(?::\d+)?(\/+)|(:))([\w-]+(?:\.[\w-]+)*)(?:(\/+)([\w-]+(?:\.[\w-]+)*))?/gi;
const EXAMPLE_OWNERS = new Set(['example', 'example-org', 'example-owner']);

function isAllowedHostname(host: string): boolean {
  const lower = host.toLowerCase();
  return FORGE_HOSTS.has(lower) || PUBLIC_FORGE_DOCS_HOSTS.has(lower) || EXAMPLE_HOST_RE.test(lower);
}

// Names and project-specific prose still require manual review when adding fixtures.
export function findPersonalIdentifiers(text: string): string[] {
  const findings = Object.entries(IDENTIFIER_PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([kind]) => kind);

  const bareHosts = Array.from(text.matchAll(BARE_HOSTNAME_RE), ([, host]) => host ?? '');
  const urlHosts = Array.from(text.matchAll(URL_HOST_RE), ([, host]) => host ?? '');
  if ([...bareHosts, ...urlHosts].some((host) => host !== '' && !isAllowedHostname(host))) {
    findings.push('hostname');
  }

  const forgeOwners = text.matchAll(FORGE_OWNER_RE);
  if (
    Array.from(forgeOwners).some(([, host, slashes, , firstSegment, secondSlashes, secondSegment]) => {
      if (!host || !firstSegment) return true;
      const owner =
        host.toLowerCase() === 'github.com' &&
        slashes !== undefined &&
        firstSegment.toLowerCase() === 'orgs' &&
        secondSlashes !== undefined &&
        secondSegment !== undefined
          ? secondSegment
          : firstSegment;
      return !EXAMPLE_OWNERS.has(owner.toLowerCase());
    })
  ) {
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
        (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
        (first === 192 && second === 168)
      );
    })
  ) {
    findings.push('private IPv4 address');
  }

  return findings;
}

export function assertScrubbed(text: string, label: string): void {
  const findings = findPersonalIdentifiers(text);
  if (findings.length > 0) throw new Error(`[${label}] forbidden identifier classes: ${findings.join(', ')}`);
}
