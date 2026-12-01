/**
 * skill-protocols-ship-and-land.test.ts — contract guards for skills/ship-and-land.md.
 *
 * Split from tests/skill-protocols.test.ts, which keeps the cross-skill rules.
 * tests/helpers/touchfiles.ts declares every skill file this suite reads, and
 * tests/touchfiles.test.ts checks that declaration against the paths named here.
 */

import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { extractFences, runShell, scopedEnv } from './helpers/extend-root.ts';
import { makeBaseTmp, makeEmptyRepo } from './helpers/fixture-repo.ts';
import { referenceText, skillSection } from './helpers/skill-protocols.ts';

const ROOT = join(import.meta.dir, '..');

const ship = readFileSync(join(ROOT, 'skills', 'ship-and-land.md'), 'utf8');
const review = readFileSync(join(ROOT, 'skills', 'review-and-prep.md'), 'utf8');
const handoffs = readFileSync(join(ROOT, 'docs', 'workflow-handoffs.md'), 'utf8');
const telemetry = readFileSync(join(ROOT, 'docs', 'telemetry.md'), 'utf8');
const handBackFixture = readFileSync(join(ROOT, 'tests', 'fixtures', 'handoffs', 'd-release-only-handback.txt'), 'utf8');

const references = {
  'conditional-docs-profile': referenceText('ship-and-land', 'conditional-docs-profile'),
  'conditional-greptile-feedback': referenceText('ship-and-land', 'conditional-greptile-feedback'),
  'conditional-land-adapters': referenceText('ship-and-land', 'conditional-land-adapters'),
  'conditional-release-only': referenceText('ship-and-land', 'conditional-release-only'),
  'conditional-shared-review': referenceText('ship-and-land', 'conditional-shared-review'),
  'conditional-test-evidence': referenceText('ship-and-land', 'conditional-test-evidence'),
  'conditional-trailer-check': referenceText('ship-and-land', 'conditional-trailer-check'),
  'conditional-workflow-metrics': referenceText('ship-and-land', 'conditional-workflow-metrics'),
};

const documents = { ...references, ship, review, handoffs, telemetry, handBackFixture };
type Documents = typeof documents & Record<string, string>;
type Lock = (docs: Documents) => string[];

function missingTokens(text: string, tokens: string[]): string[] {
  const normalized = text.replace(/\s+/g, ' ');
  return tokens.filter((token) => !normalized.includes(token)).map((token) => `missing ${token}`);
}

function checkWrapperTokensLock({ ship }: Documents): string[] {
  return missingTokens(ship, [
    'userContentEdits', '`autoMergeRequest`', '`mergeQueueEntry`',
    '<!-- review-and-prep:receipt:',
    'covered by verified preparation + release changes', 'trusted preparation + verified deltas',
    'user-attested prior review', '`greptile.json`', '`.greptile.json`',
    'documentation-scope=contracts', 'Documentation scope:',
    '## Ship and land', 'full-receipt-<n>.md',
    '<state-root>/projects/<slug>/ship-and-land/', '~/scratch/ship-and-land/',
  ]);
}

function checkAllowedToolsLock({ ship }: Documents): string[] {
  const frontmatter = /^---\n([\s\S]*?)^---$/m.exec(ship)?.[1] ?? '';
  const tools = /^allowed-tools:\n((?:^ {2}- .+\n)+)/m.exec(frontmatter)?.[1] ?? '';
  return ['Skill', 'Agent', 'AskUserQuestion']
    .filter((tool) => !tools.split('\n').includes(`  - ${tool}`))
    .map((tool) => `missing allowed tool ${tool}`);
}

function checkDestructiveCommandsLock(docs: Documents): string[] {
  const forbidden = /push\s+(?:-f\b|--force)|--force-with-lease|--admin|reset --hard|branch -D\b/;
  return ['ship', ...Object.keys(references)].flatMap((name) => {
    const match = forbidden.exec(docs[name]!);
    return match ? [`${name}: destructive command ${match[0]}`] : [];
  });
}

function checkAuthorizationLock({ ship }: Documents): string[] {
  const paragraph = ship.split(/\n\s*\n/).find((text) => text.startsWith('Invoking this skill authorizes'));
  const sentence = paragraph?.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0];
  return sentence && !/merg|deploy/i.test(sentence)
    ? [] : ['invocation must protect separate merge and deploy authorization'];
}

function checkDocsProfileLock({ ship }: Documents): string[] {
  const profile = skillSection(ship, '### Choose the review profile');
  return missingTokens(profile, [
    'without its `docs-ship:docs` opt-ins', 'Stop if the contract is missing',
    'requires authored prose and supporting static documentation assets only',
    'Executable examples', 'agent instructions', 'require `FULL`',
  ]);
}

function checkGreptilePlacementLock({ ship }: Documents): string[] {
  const section = skillSection(ship, '### Commit without co-author trailers');
  return /^Run .+ --ref conditional-greptile-feedback --expect /m.test(section)
    ? [] : ['the push check must load the Greptile reference'];
}

function checkReleaseOnlyTokensLock(docs: Documents): string[] {
  return [
    ...missingTokens(docs.ship, ['gstack-pregate verify --out', '--no-land', 'stopped at merge gate (caller request)']),
    ...missingTokens(docs['conditional-release-only']!, [
      'gstack-pregate --stage preflight --allow-repo-commands',
      'git diff --name-only <prepared tree> <current tree>',
      'git reset --keep <prepared HEAD>',
      'git restore --source=<prepared HEAD> --staged --worktree -- <owned paths>',
      'path: release-only',
    ]),
    ...missingTokens(docs['conditional-test-evidence']!, ['full-suite=final']),
  ];
}

function textFence(section: string, marker: string): string[] {
  const body = Array.from(section.matchAll(/^```text\n([\s\S]*?)\n```$/gm), (match) => match[1]!)
    .find((text) => text.includes(marker));
  return body?.split('\n') ?? [];
}

function checkHandBackLock({ ship, handBackFixture }: Documents): string[] {
  const fence = textFence(skillSection(ship, '### Release-only path'), 'Finding:');
  const fixture = handBackFixture.trimEnd().split('\n');
  const labels = (lines: string[]) => lines.flatMap((line) => /^(PR:|Finding:|Release state:)/.exec(line)?.[1] ?? []);
  const order = 'PR:,Finding:,Release state:';
  return fence[0] === fixture[0] && labels(fence).join(',') === order && labels(fixture).join(',') === order
    && fence.slice(-4).join('\n') === fixture.slice(-4).join('\n')
    ? [] : ['release-only hand-back fence differs from the fixture structure'];
}

function checkMergeGateExampleLock({ ship }: Documents): string[] {
  const lines = textFence(ship, 'Land it, or leave it open?');
  if (lines[0] !== 'stopped at merge gate (caller request)' || !lines[1]?.includes('head <full head SHA>: CI NO_CHECKS')) {
    return ['merge-gate fence is missing the stop or readiness line'];
  }
  return missingTokens(lines.at(-1) ?? '', [
    'To land, run `/ship-and-land <PR URL>`',
    'asks you to accept NO_CHECKS on this head and approve the merge',
    'To leave the PR open, do nothing.',
  ]);
}

function checkLandingAdapterLock(docs: Documents): string[] {
  const { ship } = docs;
  const adapter = docs['conditional-land-adapters']!;
  const firstRun = ship.indexOf('### First-run setup when stopping at the merge gate');
  const stop = ship.indexOf('**Stop at the merge gate on request.**');
  const violations = [
    ...missingTokens(ship, [
      '`FIRST_RUN`', '`CONFIG_CHANGED`', 'first-run setup unconfirmed (<token>): the landing run confirms it',
      'land-deploy-confirmed', '`NO_DEPLOY`', 'MERGED — NO DEPLOY NEEDED', '`NOT_NEEDED`',
    ]),
    ...missingTokens(adapter, ['`CONFIRMED`', 'NOT_NO_DEPLOY']),
    ...missingTokens(skillSection(ship, '### Projects with no deploy target'), [
      'record the no-deploy target before approval',
      'Omit the promise of a later production URL question',
      "Landing runs still complete Step 1.5's first-run confirmation",
    ]),
  ];
  if (firstRun < 0 || stop <= firstRun) violations.push('first-run setup must precede the stop');
  for (const text of [ship, adapter]) {
    if (/echo[^\n]*>[^\n]*land-deploy-confirmed|mkdir -p "\$GSTACK_STATE_ROOT"/.test(text)) {
      violations.push('landing adapter bypasses the confirmation or state-root rules');
    }
  }
  return violations;
}

function checkReviewHeadingsLock(docs: Documents): string[] {
  const { ship, review } = docs;
  const releaseGates = "### Prove /ship's release gates on this head";
  const repairHeading = '### Configuration repair';
  const auditHeadings = ['Bound the documentation audit', 'Read an optional review policy'];
  const headings = [
    '## Boundaries',
    '## 1. Establish the branch, PR, and review inputs',
    '## 6. Final readiness gate and handoff',
    ...auditHeadings.map((heading) => `### ${heading}`),
    repairHeading,
    releaseGates,
  ];
  const sections = new Map<string, string>();
  const violations: string[] = [];
  for (const heading of headings) {
    try {
      sections.set(heading, skillSection(review, heading));
    } catch {
      violations.push(`unresolved review-and-prep heading: ${heading}`);
    }
  }
  const repairSection = sections.get(repairHeading);
  const repair = repairSection ? review.indexOf('\n' + repairSection) : -1;
  const step4 = review.search(/^## 4\. /m);
  const step5 = review.search(/^## 5\. /m);
  if (step4 < 0 || repair <= step4 || repair >= step5) violations.push('Configuration repair must be in Step 4');
  if (!sections.get(releaseGates)?.includes('**Pregate and test lanes.**')) {
    violations.push('Pregate and test lanes must be in the release-gates section');
  }
  const auditRow = ship.split('\n').find((line) => line.startsWith('| Documentation audit (14.5) |')) ?? '';
  violations.push(...missingTokens(auditRow, auditHeadings.map((heading) => `**${heading}**`)));
  violations.push(...missingTokens(skillSection(ship, '### Greptile and new feedback'), ['**Configuration repair**']));
  violations.push(...missingTokens(docs['conditional-test-evidence']!, [
    '**Pregate and test lanes.**', "**Prove /ship's release gates on this head**",
  ]));
  return violations;
}

function backticked(text: string): string[] {
  return Array.from(text.matchAll(/`([^`]+)`/g), (match) => match[1]!);
}

function checkExitTableLock({ ship, handoffs }: Documents): string[] {
  const grammar = skillSection(handoffs, '### Grammar stage line');
  const fields = grammar.split('\n').filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
  const allowed = (field: string) => backticked(fields.find(([label]) => label === '`' + field + '`')?.[2] ?? '');
  const values = { next: allowed('next'), status: allowed('status') };
  const exitPrefix = '`/ship-and-land` ';
  const exits = fields.filter(([exit]) => exit?.startsWith(exitPrefix));
  const bullets = Array.from(skillSection(ship, '### Stage line').matchAll(/^- \*\*(.+?):\*\* ([^\n]*(?:\n {2}[^\n]*)*)/gm));
  if (exits.length !== 6 || bullets.length !== exits.length || !values.next.length || !values.status.length) {
    return ['ship exit bullets and documented exit table must cover all six exits and declare both fields'];
  }
  const unmatched = new Map(exits.map(([exit, , next, status]) => [
    exit!.slice(exitPrefix.length).toLowerCase(), { next: next!, status: status! },
  ]));
  const violations: string[] = [];
  for (const [, label, body] of bullets) {
    const key = label!.toLowerCase();
    const expected = unmatched.get(key);
    if (!expected) {
      violations.push(`undocumented or duplicated ship exit: ${label}`);
      continue;
    }
    unmatched.delete(key);
    const tokens = backticked(body!.split(/,\s*`head`/)[0]!);
    for (const field of ['next', 'status'] as const) {
      const prefix = `${field}: `;
      const actual = tokens.flatMap((token) => {
        if (token.startsWith(prefix)) return [token.slice(prefix.length)];
        return values[field].includes(token) ? [token] : [];
      });
      const documented = backticked(expected[field]);
      if (JSON.stringify([...new Set(actual)].sort()) !== JSON.stringify([...new Set(documented)].sort())) {
        violations.push(`${label} ${field}: found ${actual.join(', ')}, documented ${documented.join(', ')}`);
      }
    }
  }
  return [...violations, ...Array.from(unmatched.keys(), (label) => `missing ship exit: ${label}`)];
}

const EXTEND_ROOT_DEFINITION = "In this skill, `<extend-root>` is the path on the preamble's `EXTEND_ROOT:` line; when no `EXTEND_ROOT:` line was printed, every `<extend-root>` helper or document counts as missing.";
const STATE_ROOT_DEFINITION = "`<state-root>` is `${GSTACK_STATE_ROOT:-${GSTACK_HOME:-$HOME/.gstack}}` (empty counts as unset); a set absolute root counts as existing and is created, a relative one never does.";

function checkExtendRootLock(docs: Documents): string[] {
  const { ship } = docs;
  const violations: string[] = [];
  const upgrade = ship.indexOf('<!-- SHARED:upgrade-flow -->');
  if (ship.split(EXTEND_ROOT_DEFINITION).length !== 2 || upgrade < 0
    || ship.indexOf(EXTEND_ROOT_DEFINITION) >= upgrade) {
    violations.push('define <extend-root> once before the upgrade flow');
  }
  for (const name of ['ship', ...Object.keys(references)]) {
    if (docs[name]!.includes('.extend-root')) violations.push(`${name}: reads the raw extend-root pointer`);
  }
  return violations;
}

function checkStateRootLock(docs: Documents): string[] {
  const { ship } = docs;
  const definition = /`<state-root>`\s+is\b/g;
  const violations: string[] = [];
  const firstUse = ship.indexOf('<state-root>');
  if (ship.split(STATE_ROOT_DEFINITION).length !== 2 || [...ship.matchAll(definition)].length !== 1
    || !ship.startsWith(STATE_ROOT_DEFINITION, firstUse - 1)) {
    violations.push('define <state-root> once before its first use');
  }
  for (const name of Object.keys(references)) {
    if ([...docs[name]!.matchAll(definition)].length) violations.push(`${name}: redefines <state-root>`);
  }
  return violations;
}

function checkSingleAutoMergeReadbackLock({ ship }: Documents): string[] {
  return ship.split('`autoMergeRequest`').length === 2 ? [] : ['state the auto-merge readback once'];
}

function checkCoreOwnsGatesLock(docs: Documents): string[] {
  const anchors = [
    ['conditional-land-adapters', 'Never guess a token'],
    ['conditional-land-adapters', 'With a blocker, name each blocker'],
    ['conditional-greptile-feedback', 'Never make a ready PR draft'],
    ['conditional-release-only', 'Ship never edits code, tests or docs on this path'],
  ] as const;
  return anchors.flatMap(([name, anchor]) => {
    const violations = missingTokens(docs.ship, [anchor]);
    if (docs[name].replace(/\s+/g, ' ').includes(anchor)) {
      violations.push(`${name}: repeats core gate "${anchor}"`);
    }
    return violations;
  });
}

function checkLegacyPathRuleLock({ ship }: Documents): string[] {
  const normalized = ship.replace(/\s+/g, ' ');
  return normalized.split('a legacy `~/` or absolute path reads as today').length <= 2
    ? [] : ['state the legacy receipt path rule at most once'];
}

function checkReleaseOnlyFinishLock(docs: Documents): string[] {
  const ref = docs['conditional-release-only']!;
  const rows = ref.split('\n');
  const docsRow = rows.find((line) => line.startsWith('| Documentation audit (14.5) |')) ?? '';
  const versionRow = rows.find((line) => line.startsWith('| Version/CHANGELOG (12–13) |')) ?? '';
  const violations = missingTokens(ref, [
    'Do not call `gstack-ship-release finish` on this path',
    '`gstack-evidence check --label <lane> --expect-cmd "$lane_command" --max-age 24 --allow-paths "$release_paths"`',
    'one comma-separated argument of verified release-metadata paths',
    "the validated record's exact command for a qualifying pregate-wrapped `tests` record",
    'the same record passes the same check without `--max-age`',
    'Rerun the documented main command for wrapped `tests` evidence',
    'the required full-form run also refreshes an aged-out `tests` lane',
    "apply Step 3's hunk check to the diff from the prepared tree",
    "A release-record file may change only the selected version's release-history entries",
    'before Step 17, resolve the final preflight gate',
    '--base <base> --out <final preflight record>',
    'Resolve a raw `secrets` failure through **Reviewed secret findings**',
    'Never fall back to a full pregate run on this path',
    '`gstack-ship-receipt write` without its `--pregate` argument pair',
  ]);
  violations.push(...missingTokens(docsRow, ["only after Step 3's hunk check verifies that every change is release metadata"]));
  violations.push(...missingTokens(versionRow, ['project-required release-history entries for this version']));
  if (ref.replace(/\s+/g, ' ').includes('In stage 4, pass `--allow-paths`')) {
    violations.push('conditional-release-only: stale stage-4 --allow-paths instruction remains');
  }
  return violations;
}

function checkFullSuitePolicyLock(docs: Documents): string[] {
  const section = skillSection(docs.ship, '### Release-only path');
  return [
    ...missingTokens(section, [
      'full-suite=final', 'full-suite=external', 'attested pass never',
      "Use the `FULL` path before writes when the project's shipping policy requires a full pregate on the stamped tree",
      '`gstack-ship-policy show-effective --base <base> --json`',
      'Use `FULL` before writes when the effective Plan record mode is `require`',
      "If no lanes are declared, use `FULL` unless Step 5's explicit untested-scope approval is verified",
    ]),
    ...missingTokens(docs.handoffs, ["An attested pass never satisfies `/ship-and-land`'s test gate"]),
    ...missingTokens(docs['conditional-test-evidence']!, ['The release-only path still applies']),
  ];
}

function checkMovedBaseLock(docs: Documents): string[] {
  const section = skillSection(docs.ship, '### Release-only path');
  const mergeRow = docs['conditional-release-only']!.split('\n')
    .find((line) => line.startsWith('| Merge base (3) |')) ?? '';
  return [
    ...missingTokens(section, ['A moved base declines release-only']),
    ...missingTokens(docs.handoffs, ['additionally needs the fetched base tip to equal the reviewed base']),
    ...missingTokens(mergeRow, ['Must be a no-op']),
  ];
}

function checkReleaseRecordsLock({ ship }: Documents): string[] {
  const section = skillSection(ship, '### Release-only path');
  return [
    ...missingTokens(section, ['docs/PROGRESS.md', '`## Acceptance`', 'is never release metadata']),
    ...missingTokens(ship, ['release prose, release-record rows and completed TODO annotations']),
  ];
}

function checkTestAgeLock(docs: Documents): string[] {
  const ref = docs['conditional-test-evidence']!;
  const violations = [
    ...missingTokens(ref, [
      'with that lane, the repository-derived command, the 24-hour test age (`--max-age 24`)',
      "record's exact command as `--expect-cmd` and the 24-hour test age (`--max-age 24`)",
    ]),
    ...missingTokens(skillSection(docs.ship, '### Test evidence'), ['--max-age 24']),
  ];
  if (ref.replace(/\s+/g, ' ').includes('permitted age under **Independently verified reuse**')) {
    violations.push('conditional-test-evidence: still points test age at Independently verified reuse');
  }
  return violations;
}

function checkPreflightSpellingLock(docs: Documents): string[] {
  const bare = /gstack-pregate --stage preflight(?! --allow-repo-commands\b)/;
  const inlinePreflight = /`gstack-pregate\b[^`]* --stage preflight\b[^`]*`/g;
  return ['ship', ...Object.keys(references)].flatMap((name) => {
    const normalized = docs[name]!.replace(/\s+/g, ' ');
    const missingFlag = [...normalized.matchAll(inlinePreflight)]
      .some(([command]) => !/ --allow-repo-commands\b/.test(command));
    return bare.test(normalized) || missingFlag
      ? [`${name}: gstack-pregate --stage preflight missing --allow-repo-commands`] : [];
  });
}

const OVER_BUDGET_RECORD = 'Ship and land receipt: <n> characters; over the 1500 budget';
const FULL_AUDIT = "On `FULL`, run this invocation's audit even when preparation's accepted audit still matches unchanged inputs";
const TODOS_RECORD_AUTHORIZATION = "Only the user's own answer writes the record";

function checkReceiptBudgetLock({ ship }: Documents): string[] {
  const section = skillSection(ship, '## 3. Execute ship and verify its final changes');
  return missingTokens(section, [OVER_BUDGET_RECORD, 'Continue without blocking landing']);
}

function shipOverride(ship: string, heading: string): string {
  const section = skillSection(ship, '### Ship overrides (match by heading, not step number alone)');
  return section.split('\n').find((line) => line.startsWith(`| ${heading} |`)) ?? '';
}

function checkNativeReceiptReuseLock(docs: Documents): string[] {
  return [
    ...missingTokens(shipOverride(docs.ship, 'Bind the reviews (11.5)'), [
      'gstack-review-scope summary', 'without its `--review-loop` argument pair',
      'the native receipt makes no review-loop claim',
      'apply the **Reviewed secret findings** pregate exception on both routes',
    ]),
    ...missingTokens(docs['conditional-release-only'], ['Skip `gstack-review-scope summary`', 'the `--review-loop` pair under row 11.5']),
  ];
}

function checkFullAuditLock({ ship }: Documents): string[] {
  return missingTokens(shipOverride(ship, 'Documentation audit (14.5)'), [FULL_AUDIT, '`--docs-post`']);
}

function checkStoppedTelemetryLock({ ship, telemetry }: Documents): string[] {
  const landing = skillSection(ship, '## 4. Land and verify');
  const beforeStageLine = landing.split('\n### Stage line\n')[0]!;
  const finish = beforeStageLine.trimEnd().split(/\n\s*\n/).at(-1)!.replace(/\s+/g, ' ');
  const coreOutcome = /Finish telemetry with `--outcome (\w+)` for `done`, `done-with-concerns` and `stopped`, and `--outcome error` for `blocked`\./.exec(finish)?.[1];
  const joinContract = skillSection(telemetry, '## Join contract').replace(/\s+/g, ' ');
  const docsOutcome = /`\/ship-and-land` has no deliberate pause or resume\. Its `stopped` exits[^.]*?finish `(\w+)`/.exec(joinContract)?.[1];
  const stop = beforeStageLine.split('**Stop at the merge gate on request.**')[1]?.split(/\n\s*\n/)[0];
  const violations: string[] = [];
  if (coreOutcome !== 'success' || docsOutcome !== coreOutcome) {
    violations.push(`stopped telemetry must agree on success (skill: ${coreOutcome}, docs: ${docsOutcome})`);
  }
  if (!stop || /--outcome/.test(stop)) {
    violations.push('state the merge-gate telemetry outcome only in the shared exit mapping');
  }
  return violations;
}

const TRAILER_SINCE = '<full SHA: local HEAD bound in Step 1, or the last tip this invocation pushed>';
const TRAILER_BASE = '<full SHA: fetched base tip>';
const DEPLOY_HOST = "<bound checkout's host instruction file>";
const DEPLOY_ALT = "<bound checkout's other instruction file>";

function checkTrailerCallLock(docs: Documents): string[] {
  const reference = docs['conditional-trailer-check'];
  const core = skillSection(docs.ship, '### Commit without co-author trailers');
  const fences = extractFences(reference);
  const call = `"<extend-root>/bin/trailer-check" --repo "<bound checkout>" --since "${TRAILER_SINCE}" --base "${TRAILER_BASE}"`;
  const violations = missingTokens(core, [
    "Drop the `Co-Authored-By` line from ship's commit template.",
    'Run this check after each ship step that commits and before every push.',
    'so the check covers only commits this invocation created;',
    '`BLOCKED` stops the push, and so does a missing helper or any result other than `CLEAN` or `STRIPPED`.',
    'Require exit 0 to proceed.',
  ]);
  const markers = reference.match(/^ {0,3}(?:`{3,}|~{3,})/gm) ?? [];
  if (markers.length !== 2 || fences.length !== 1 || fences[0]!.body.trim() !== call) {
    violations.push('the trailer reference must have one fence with the bound trailer-check call');
  }
  if (/git (?:hash-object|update-ref)|re-hashes/i.test(reference + '\n' + core) || /Cursor/i.test(core)) {
    violations.push('the trailer reference and core must delegate rewrite mechanics and the core must omit Cursor');
  }
  return violations;
}

function checkDeployConfigCallLock(docs: Documents): string[] {
  const reference = skillSection(docs['conditional-land-adapters'], '## From Projects with no deploy target');
  const core = skillSection(docs.ship, '### Projects with no deploy target');
  const fences = extractFences(reference);
  const call = `"<extend-root>/bin/deploy-config" --doc "${DEPLOY_HOST}" --alt "${DEPLOY_ALT}"`;
  const violations = missingTokens(core, [
    'A missing helper, a failed run or any other output counts as `NOT_NO_DEPLOY`.',
  ]);
  if (fences.length !== 1 || fences[0]!.body.trim() !== call || /\bawk\b/.test(reference)) {
    violations.push('the classifier reference must delegate parsing to deploy-config with both bound instruction files');
  }
  return violations;
}

function checkDeployInstructionFileLock(docs: Documents): string[] {
  const section = skillSection(docs['conditional-land-adapters'], '## From Projects with no deploy target');
  const lead = section.split('\n```')[0]!;
  return missingTokens(lead, ['CLAUDE.md', 'AGENTS.md', 'discovered land-and-deploy copy']);
}

function checkTodosDeclineLock({ ship }: Documents): string[] {
  return missingTokens(shipOverride(ship, 'Version, CHANGELOG, TODOs, commits (12–15)'), [
    '`todos-declined-<slug>`', 'take Skip without asking', TODOS_RECORD_AUTHORIZATION,
    'create the record exclusively without following symlinks',
    'or `PR: none` with the bound branch before PR creation',
  ]);
}

function replaceIn(name: string, before: string, after: string) {
  return (docs: Documents): Documents => ({ ...docs, [name]: docs[name]!.replace(before, after) });
}

function replaceAllIn(name: string, before: string, after: string) {
  return (docs: Documents): Documents => ({ ...docs, [name]: docs[name]!.replaceAll(before, after) });
}

function appendTo(name: string, extra: string) {
  return (docs: Documents): Documents => ({ ...docs, [name]: docs[name]! + extra });
}

const MUTATION_ROWS: { name: string; lock: Lock; mutate: (docs: Documents) => Documents }[] = [
  { name: 'receipt edit provenance', lock: checkWrapperTokensLock, mutate: replaceAllIn('ship', 'userContentEdits', 'editHistory') },
  { name: 'human question tool', lock: checkAllowedToolsLock, mutate: replaceIn('ship', '  - AskUserQuestion\n', '') },
  { name: 'destructive command in core', lock: checkDestructiveCommandsLock, mutate: appendTo('ship', '\ngit push --force\n') },
  { name: 'destructive command in a reference', lock: checkDestructiveCommandsLock, mutate: appendTo('conditional-docs-profile', '\ngh pr merge --admin\n') },
  { name: 'invocation authorizes merge', lock: checkAuthorizationLock, mutate: replaceIn('ship', 'Invoking this skill authorizes', 'Invoking this skill authorizes merges and') },
  { name: 'invocation authorizes merge after a filename', lock: checkAuthorizationLock, mutate: replaceIn('ship', 'routine feature-branch commits', 'routine edits to CHANGELOG.md and merges, feature-branch commits') },
  { name: 'DOCS profile admits behavioral changes', lock: checkDocsProfileLock, mutate: replaceIn('ship', 'require `FULL`', 'may use `DOCS`') },
  { name: 'DOCS profile admits non-prose assets', lock: checkDocsProfileLock, mutate: replaceIn('ship', 'supporting static documentation assets only', 'supporting assets') },
  { name: 'DOCS profile honors classification opt-ins', lock: checkDocsProfileLock, mutate: replaceIn('ship', 'without its `docs-ship:docs` opt-ins', 'with its `docs-ship:docs` opt-ins') },
  { name: 'Greptile push reference placement', lock: checkGreptilePlacementLock, mutate: replaceIn('ship', '### Commit without co-author trailers\n', '### Commit without co-author trailers\n\n### Detached push check\n') },
  { name: 'release-only rollback command', lock: checkReleaseOnlyTokensLock, mutate: replaceIn('conditional-release-only', 'git reset --keep', 'git reset --soft') },
  { name: 'release-only hand-back label', lock: checkHandBackLock, mutate: replaceIn('handBackFixture', '\nRelease state:', '\nRelease status:') },
  { name: 'merge-gate example', lock: checkMergeGateExampleLock, mutate: replaceIn('ship', 'head <full head SHA>: CI NO_CHECKS', 'head <full head SHA>: CI PENDING') },
  { name: 'trailer helper call loses repository binding', lock: checkTrailerCallLock, mutate: replaceIn('conditional-trailer-check', ' --repo "<bound checkout>"', '') },
  { name: 'trailer reference gains a second fence', lock: checkTrailerCallLock, mutate: appendTo('conditional-trailer-check', '\n```text\nextra example\n```\n') },
  { name: 'trailer reference restores inline rewrite', lock: checkTrailerCallLock, mutate: replaceIn('conditional-trailer-check', 'The check reports', 'Run git hash-object. The check reports') },
  { name: 'trailer core restores rewrite explanation', lock: checkTrailerCallLock, mutate: replaceIn('ship', 'pass the fetched base tip as `--base`.', 'pass the fetched base tip as `--base`. It re-hashes commits.') },
  { name: 'trailer core restores retired host mention', lock: checkTrailerCallLock, mutate: replaceIn('ship', "Some hosts' commit", "Cursor's commit") },
  { name: 'trailer core proceeds on failed helper', lock: checkTrailerCallLock, mutate: replaceIn('ship', 'Require exit 0 to proceed.', '') },
  { name: 'classifier helper call loses alternate binding', lock: checkDeployConfigCallLock, mutate: replaceIn('conditional-land-adapters', ` --alt "${DEPLOY_ALT}"`, '') },
  { name: 'classifier reference restores inline parsing', lock: checkDeployConfigCallLock, mutate: replaceIn('conditional-land-adapters', 'The helper prints', 'Run awk. The helper prints') },
  { name: 'classifier core omits failure fallback', lock: checkDeployConfigCallLock, mutate: replaceIn('ship', 'A missing helper, a failed run or any other output counts as `NOT_NO_DEPLOY`.', '') },
  { name: 'NO_DEPLOY classifier result', lock: checkLandingAdapterLock, mutate: replaceAllIn('conditional-land-adapters', 'NOT_NO_DEPLOY', 'UNKNOWN') },
  { name: 'first-run adapter placement', lock: checkLandingAdapterLock, mutate: replaceIn('ship', '### First-run setup when stopping at the merge gate', '### Removed adapter') },
  { name: 'no-deploy fact omitted before approval', lock: checkLandingAdapterLock, mutate: replaceIn('ship', 'record the no-deploy target before approval', 'record the no-deploy target after approval') },
  { name: 'no-deploy setting skips first-run confirmation', lock: checkLandingAdapterLock, mutate: replaceIn('ship', "Landing runs still complete Step 1.5's first-run confirmation", 'Landing runs skip Step 1.5') },
  { name: 'review-and-prep heading', lock: checkReviewHeadingsLock, mutate: replaceIn('review', '\n### Bound the documentation audit\n', '\n### Bound the audit\n') },
  { name: 'audit omits the cited policy heading', lock: checkReviewHeadingsLock, mutate: replaceIn('ship', '**Read an optional review policy**', 'the policy') },
  { name: 'test evidence cites the wrong pregate item', lock: checkReviewHeadingsLock, mutate: replaceIn('conditional-test-evidence', '**Pregate and test lanes.**', '**Choose the tests.**') },
  { name: 'ship exit next', lock: checkExitTableLock, mutate: replaceIn('ship', '`next: review-and-prep` (`pair-review` for a paused PR)', '`next: ship-and-land` (`pair-review` for a paused PR)') },
  { name: 'documented exit status', lock: checkExitTableLock, mutate: replaceIn('handoffs', '| `review-and-prep` | `stopped` | the hand-back', '| `review-and-prep` | `blocked` | the hand-back') },
  { name: 'missing verified extend root', lock: checkExtendRootLock, mutate: replaceIn('ship', EXTEND_ROOT_DEFINITION, '') },
  { name: 'duplicate verified extend root', lock: checkExtendRootLock, mutate: appendTo('ship', '\n' + EXTEND_ROOT_DEFINITION) },
  { name: 'raw extend-root pointer in a reference', lock: checkExtendRootLock, mutate: appendTo('conditional-shared-review', '\nRead .extend-root.') },
  { name: 'state root used before definition', lock: checkStateRootLock, mutate: replaceIn('ship', STATE_ROOT_DEFINITION, 'Use <state-root>.\n' + STATE_ROOT_DEFINITION) },
  { name: 'duplicate state root in core', lock: checkStateRootLock, mutate: appendTo('ship', '\n' + STATE_ROOT_DEFINITION) },
  { name: 'state root redefined by a reference', lock: checkStateRootLock, mutate: appendTo('conditional-shared-review', '\n' + STATE_ROOT_DEFINITION) },
  { name: 'duplicate auto-merge readback', lock: checkSingleAutoMergeReadbackLock, mutate: appendTo('ship', '\nRead `autoMergeRequest`.') },
  { name: 'duplicated first-run gate', lock: checkCoreOwnsGatesLock, mutate: appendTo('conditional-land-adapters', '\nNever guess a token.') },
  { name: 'duplicated stop gate', lock: checkCoreOwnsGatesLock, mutate: appendTo('conditional-land-adapters', '\nWith a blocker, name each blocker.') },
  { name: 'duplicated Greptile gate', lock: checkCoreOwnsGatesLock, mutate: appendTo('conditional-greptile-feedback', '\nNever make a ready PR draft.') },
  { name: 'duplicated release-only gate', lock: checkCoreOwnsGatesLock, mutate: appendTo('conditional-release-only', '\nShip never edits code, tests or docs on this path.') },
  { name: 'duplicated legacy path rule', lock: checkLegacyPathRuleLock, mutate: appendTo('ship', '\nA receipt with a legacy `~/` or absolute path reads as today.') },
  { name: 'release-only calls finish', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', 'Do not call `gstack-ship-release finish` on this path', 'Call `gstack-ship-release finish` on this path') },
  { name: 'release-only restores stale stage-4 --allow-paths', lock: checkReleaseOnlyFinishLock, mutate: appendTo('conditional-release-only', '\nIn stage 4, pass `--allow-paths` naming release files.') },
  { name: 'release-only drops --max-age 24 from the check', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', ' --max-age 24 --allow-paths', ' --allow-paths') },
  { name: 'release-only drops --allow-paths from the check', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', ' --allow-paths "$release_paths"', '') },
  { name: 'release-only grades wrapped evidence against the main command', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', "the validated record's exact", 'the repository-derived') },
  { name: 'release-only reruns a wrapped pregate instead of its test lane', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', 'Rerun the documented main command for wrapped `tests` evidence', 'Rerun pregate for wrapped `tests` evidence') },
  { name: 'release-only age-out hides a command or tree mismatch', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', 'passes the same check without `--max-age`', 'fails any freshness check') },
  { name: 'release-only reruns an aged-out selected tests lane before the full suite', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', 'the required full-form run also refreshes an aged-out', 'the required full-form run follows a separate check for an aged-out') },
  { name: 'release-only defers unresolved preflight to receipt write', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', 'before Step 17, resolve the final', 'at Step 19, resolve the final') },
  { name: 'release-only trusts audit reuse from filenames alone', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', "only after Step 3's hunk check verifies that every change is release metadata", 'when every changed path looks like release metadata') },
  { name: 'release-only accepts any hunk in a release-record file', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', 'selected version\'s release-history entries. Unexpected changes', 'project\'s progress notes. Unexpected changes') },
  { name: 'release-only omits project release records during stamping', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', 'project-required release-history entries for this version', 'version tool output only') },
  { name: 'release-only drops receipt --pregate omission rule', lock: checkReleaseOnlyFinishLock, mutate: replaceIn('conditional-release-only', '`gstack-ship-receipt write` without its `--pregate` argument', '`gstack-ship-receipt write` with its `--pregate` argument') },
  { name: 'full-suite=external dropped from release-only core', lock: checkFullSuitePolicyLock, mutate: replaceAllIn('ship', 'full-suite=external', 'full-suite=omitted') },
  { name: 'attested pass allowed on release-only path', lock: checkFullSuitePolicyLock, mutate: replaceIn('ship', 'attested pass never', 'attested pass may') },
  { name: 'release-only ignores a downstream full pregate requirement', lock: checkFullSuitePolicyLock, mutate: replaceIn('ship', "before writes when the project's shipping policy requires a full pregate on", "except when the project's shipping policy requires a full pregate on") },
  { name: 'release-only bypasses the installed owner Plan gate', lock: checkFullSuitePolicyLock, mutate: replaceIn('ship', 'before writes when the effective Plan record mode is `require`', 'before writes only when the owner asks') },
  { name: 'release-only bypasses the untested-scope approval', lock: checkFullSuitePolicyLock, mutate: replaceIn('ship', "If no lanes are declared, use `FULL` unless Step 5's", "If no lanes are declared, release-only ignores Step 5's") },
  { name: 'test-evidence reference drops release-only under full-suite=final', lock: checkFullSuitePolicyLock, mutate: replaceIn('conditional-test-evidence', 'release-only path still applies', 'release-only path no longer applies') },
  { name: 'moved base keeps release-only', lock: checkMovedBaseLock, mutate: replaceIn('ship', 'A moved base declines release-only', 'A moved base keeps release-only') },
  { name: 'release records drop docs/PROGRESS.md', lock: checkReleaseRecordsLock, mutate: replaceIn('ship', '`docs/PROGRESS.md` release-history row', 'release-history row') },
  { name: 'acceptance exclusion flipped', lock: checkReleaseRecordsLock, mutate: replaceIn('ship', 'is never release metadata', 'is release metadata') },
  { name: 'release records omitted from the direct bookkeeping check', lock: checkReleaseRecordsLock, mutate: replaceIn('ship', ', release-record rows', '') },
  { name: 'ordinary test evidence loses its explicit test age', lock: checkTestAgeLock, mutate: replaceIn('conditional-test-evidence', 'with that lane, the repository-derived command, the 24-hour test age (`--max-age 24`)', 'with that lane, the repository-derived command, and the permitting review age') },
  { name: 'test age restores Independently verified reuse pointer', lock: checkTestAgeLock, mutate: replaceIn('conditional-test-evidence', 'the 24-hour test age (`--max-age 24`) under **Test evidence** in the core (plus', 'the installed permitted age under **Independently verified reuse** in the core (plus') },
  { name: 'preflight spelling drops --allow-repo-commands', lock: checkPreflightSpellingLock, mutate: replaceIn('ship', 'gstack-pregate --stage preflight --allow-repo-commands', 'gstack-pregate --stage preflight') },
  { name: 'preflight with base first still requires --allow-repo-commands', lock: checkPreflightSpellingLock, mutate: replaceIn('ship', 'gstack-pregate --stage preflight --allow-repo-commands', 'gstack-pregate --base main --stage preflight') },
  // Value: protects=oversized protected receipt fields survive and landing proceeds; fails_when=the oversize message disappears or the budget blocks landing; why_new=existing receipt locks check identity and provenance; seam=Step 3 PR receipt guidance
  { name: 'over-budget protected receipt blocks landing', lock: checkReceiptBudgetLock, mutate: replaceIn('ship', 'without blocking landing', 'and block landing') },
  { name: 'over-budget protected receipt loses its record', lock: checkReceiptBudgetLock, mutate: replaceIn('ship', OVER_BUDGET_RECORD, '') },
  // Value: protects=Step 19 native receipts omit the absent native review loop when reviews were reused; fails_when=core or release-only asks for the loop argument; why_new=the existing receipt lock tracks the pregate argument; seam=Step 11.5 and the release-only reference
  { name: 'reused review requires the review-loop argument', lock: checkNativeReceiptReuseLock, mutate: replaceIn('ship', 'without its `--review-loop`', 'with its `--review-loop`') },
  { name: 'release-only drops the review-loop exception', lock: checkNativeReceiptReuseLock, mutate: replaceIn('conditional-release-only', 'the `--review-loop` pair under row 11.5', 'an optional pair') },
  { name: 'release-only runs the empty summary', lock: checkNativeReceiptReuseLock, mutate: replaceIn('conditional-release-only', 'Skip `gstack-review-scope summary`', 'Run `gstack-review-scope summary`') },
  { name: 'native passes discard the pregate exception', lock: checkNativeReceiptReuseLock, mutate: replaceIn('ship', 'apply the **Reviewed secret findings** pregate exception on both routes', 'apply the pregate exception on the stage-table route only') },
  // Value: protects=FULL makes its own audit snapshot even with identical inputs; fails_when=the preparation audit is accepted for FULL; why_new=existing locks protect the cited audit policy and release-only reuse; seam=Step 14.5 override
  { name: 'FULL reuses the preparation audit', lock: checkFullAuditLock, mutate: replaceIn('ship', FULL_AUDIT, "On `FULL`, reuse preparation's accepted audit if its inputs are unchanged") },
  // Value: protects=stopped exits complete with success in both documents, with one outcome mapping; fails_when=either source says blocked or the merge gate restates the mapping; why_new=existing grammar locks cover handoff fields only; seam=landing exit guidance and telemetry Join contract
  { name: 'telemetry docs say stopped ship exits finish blocked', lock: checkStoppedTelemetryLock, mutate: replaceIn('telemetry', 'complete the invocation and finish `success`', 'complete the invocation and finish `blocked`') },
  { name: 'ship says stopped exits finish blocked', lock: checkStoppedTelemetryLock, mutate: replaceIn('ship', 'Finish telemetry with `--outcome success`', 'Finish telemetry with `--outcome blocked`') },
  { name: 'ship restates the outcome at the merge gate', lock: checkStoppedTelemetryLock, mutate: replaceIn('ship', '**Stop at the merge gate on request.**', '**Stop at the merge gate on request.** Run telemetry finish (`--outcome success` at the gate, `error` with a blocker).') },
  // Value: protects=the discovered host procedure selects the primary instruction file; fails_when=the guidance no longer names either instruction file or the discovered copy; why_new=classifier execution is independent of which paths an agent fills in; seam=landing adapter prose
  { name: 'no-deploy adapter drops the host procedure lookup', lock: checkDeployInstructionFileLock, mutate: replaceIn('conditional-land-adapters', 'discovered land-and-deploy copy', 'default instruction file') },
  // Value: protects=a saved Skip suppresses the question and only the user's answer writes it; fails_when=the question repeats or someone else can persist the answer; why_new=existing locks cover release-only TODO edits only; seam=the release bookkeeping override
  { name: 'unattributed Skip can write the TODOs record', lock: checkTodosDeclineLock, mutate: replaceIn('ship', TODOS_RECORD_AUTHORIZATION, 'Any Skip answer writes the record') },
  { name: 'decline can replace an entry at the record path', lock: checkTodosDeclineLock, mutate: replaceIn('ship', 'create the record exclusively without following symlinks', 'write the record even if one already exists') },
  { name: 'decline persistence waits for PR creation', lock: checkTodosDeclineLock, mutate: replaceIn('ship', ' or `PR: none` with the bound branch before PR creation', '') },
  { name: 'saved TODOs decline still prompts the user', lock: checkTodosDeclineLock, mutate: replaceIn('ship', 'take Skip without asking', 'ask whether to Skip') },
];

describe('ship-and-land kept contract locks fail on mutation', () => {
  // Value: protects=wrapper tokens, procedure references and handoff parity; fails_when=a named mutation removes or contradicts a contract; why_new=the former prose locks could not distinguish reflow from contract drift; seam=checked-in skill, references and handoff inputs; no_claim=installed-agent execution
  test.each(MUTATION_ROWS)('$name', ({ lock, mutate }) => {
    expect(lock(documents)).toEqual([]);
    const mutated = mutate(documents);
    const changed = Object.keys(documents).some((key) => documents[key] !== mutated[key]);
    expect(changed).toBe(true);
    expect(lock(mutated).length).toBeGreaterThan(0);
  });
});

describe('ship-and-land helper calls', () => {
  const trailerCall = extractFences(references['conditional-trailer-check'])[0]!.body;
  const deployCall = extractFences(skillSection(references['conditional-land-adapters'], '## From Projects with no deploy target'))[0]!.body;

  // Value: protects=the skill passes only documented helper flags; fails_when=a reference and its CLI help drift apart; why_new=references now call stable helper interfaces; seam=reference fences and helper help
  test('reference flags appear in helper help', () => {
    for (const [helper, call] of [['trailer-check', trailerCall], ['deploy-config', deployCall]] as const) {
      const result = spawnSync(join(ROOT, 'bin', helper), ['--help'], { encoding: 'utf8', timeout: 15_000 });
      expect(result.status).toBe(0);
      const flags = call.replace(/"[^"]*"/g, '').match(/--[a-z-]+/g) ?? [];
      expect(flags.length).toBeGreaterThan(0);
      const documented = result.stdout.match(/--[a-z-]+/g) ?? [];
      for (const flag of flags) expect(documented).toContain(flag);
    }
  });

  const tmp = makeBaseTmp('ship-and-land-helper-calls-');
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));
  const home = join(tmp, 'home');
  mkdirSync(home);
  const gitEnv = scopedEnv(home, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' });

  // Value: protects=a filled trailer reference fence calls the helper in the bound checkout; fails_when=the documented command cannot check a clean repo; why_new=the caller and rewrite are shipped separately; seam=reference call and executable
  test('the trailer reference reports CLEAN in a clean repo', () => {
    const repo = makeEmptyRepo(tmp);
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, env: gitEnv, encoding: 'utf8' });
    expect(head.status).toBe(0);
    const call = trailerCall.replace('<extend-root>', '$TEST_EXTEND_ROOT')
      .replace('<bound checkout>', '$TEST_REPO')
      .replace(TRAILER_SINCE, '$TEST_HEAD')
      .replace(TRAILER_BASE, '$TEST_HEAD');
    const result = runShell('bash', ['-c'], call, {
      ...gitEnv, TEST_EXTEND_ROOT: ROOT, TEST_REPO: repo, TEST_HEAD: head.stdout.trim(),
    }, tmp);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('TRAILERS: CLEAN\n');
  });

  // Value: protects=a filled classifier reference fence reports the expected token; fails_when=the documented command cannot consume the chosen files; why_new=the caller and parser are shipped separately; seam=reference call and executable
  test('the classifier reference reports NO_DEPLOY for an all-none file', () => {
    const primary = join(tmp, 'host instructions.md');
    writeFileSync(primary, '## Deploy Configuration\n- Platform: none\n- Production URL: none\n');
    const call = deployCall.replace('<extend-root>', '$TEST_EXTEND_ROOT')
      .replace(DEPLOY_HOST, '$TEST_HOST')
      .replace(DEPLOY_ALT, '$TEST_ALT');
    const result = runShell('bash', ['-c'], call, scopedEnv(home, {
      TEST_EXTEND_ROOT: ROOT, TEST_HOST: primary, TEST_ALT: join(tmp, 'other instructions.md'),
    }), tmp);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('NO_DEPLOY\n');
  });
});
