/**
 * skill-protocols.test.ts — the cross-skill protocol rules: what every skill,
 * or a named cohort of skills, must carry, and the canonical blocks one skill
 * holds for the others (telemetry start/finish from full-review, the upgrade
 * flow and extend-root resolver from gstack-extend-upgrade).
 *
 * Each skill's own drift-locks live in tests/skill-protocols-<skill>.test.ts,
 * so a change to one skill file selects that skill's suite and this one.
 * tests/helpers/touchfiles.ts declares the skill files each suite reads.
 *
 * Migrated from scripts/test-skill-protocols.sh (deleted in Track 3A).
 */

import { afterAll, describe, expect, test } from 'bun:test';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  CMD_BIN_RE,
  GUARD_COMMENT,
  GUARD_LINE,
  HANDOFF_PARAGRAPH,
  REQUIRED_HELPER_ERROR_STOP,
  MARKER_LINE,
  NO_INSTALL_MESSAGE,
  PREAMBLE_GRANT,
  PREAMBLE_GRANT_OUTCOME,
  RENAMES_ER_LINE,
  ROOT_RESOLVER_SKILLS,
  SKILL_PATH_PREFIXES,
  SKILL_PATH_RE,
  UPGRADE_NO_ROOT,
  agentShells,
  expectedPreambleLine,
  extractFences,
  extractPreambleFence,
  hostDir,
  preambleFailureParagraph,
  runShell,
  scopedEnv,
  strictShells,
  writePointer,
  writeUpdateCheck,
} from './helpers/extend-root.ts';
import { GIT_ENV, makeBaseTmp, makeEmptyRepo } from './helpers/fixture-repo.ts';
import { parseSetupSkills } from './helpers/parse-setup-skills.ts';
import { EXPECTED_SETUP_SKILLS } from './helpers/expected-setup-skills.ts';
import { coreText, referenceText, resolverSkillText, skillSection } from './helpers/skill-protocols.ts';

const ROOT = join(import.meta.dir, '..');

// Orthogonal memberships: SHARED protocol, upgrade preamble, and telemetry.
// Do not derive protocol membership from setup's install list — the seven
// utility/workflow skills carry the upgrade-flow and telemetry SHARED blocks
// without the legacy SHARED protocol blocks. PREAMBLE_SKILLS covers all 11
// setup skills.
const PROTOCOL_SKILLS = [
  'pair-review',
  'roadmap',
  'full-review',
] as const;

const PREAMBLE_SKILLS = [
  'pair-review',
  'roadmap',
  'project-spec',
  'full-review',
  'gstack-extend-upgrade',
  'gstack-extend-init',
  'review-and-prep',
  'implement',
  'ship-and-land',
  'docs-ship',
  'plan-track',
] as const;

const UTILITY_SKILLS = [
  'project-spec',
  'gstack-extend-init',
  'review-and-prep',
  'implement',
  'ship-and-land',
  'docs-ship',
  'plan-track',
] as const;

const TELEMETRY_SKILLS = [...EXPECTED_SETUP_SKILLS];

const SKILLS = PROTOCOL_SKILLS;

const REQUIRED_SECTIONS = [
  '## Completion Status Protocol',
  '### Escalation',
  '## Confusion Protocol',
];

const REQUIRED_STATUS_TOKENS = [
  '**DONE**',
  '**DONE_WITH_CONCERNS**',
  '**BLOCKED**',
  '**NEEDS_CONTEXT**',
];

const REQUIRED_ESCALATION_FIELDS = [
  'STATUS: BLOCKED | NEEDS_CONTEXT',
  'REASON:',
  'ATTEMPTED:',
  'RECOMMENDATION:',
];

const REQUIRED_REPORT_TOKENS = [
  'GSTACK REVIEW REPORT',
  '| Trigger |',
  '| Why |',
  '| Runs |',
  '| Status |',
  '| Findings |',
  '**VERDICT:**',
];

// First-col header: must contain at least one. Roadmap/full-review use "Review"
// (single-row dashboard); pair-review uses "Group" (multi-row session rollup).
const REQUIRED_FIRST_COL_ANY = ['| Review |', '| Group |'];

// ─── Verbatim graft blocks (shared across all 5 skills) ──────────────
//
// These fragments must appear byte-identical in every skill file. They
// represent the shared parts of cross-skill protocol grafts. Per-skill
// customization lives OUTSIDE these blocks. Updates to a shared fragment
// are a deliberate two-step: edit the expected block here, run tests
// (they fail), propagate the new text to all 5 skills.
//
// The <!-- SHARED:... --> HTML markers are part of each block — invisible
// to agents reading the prose but legible to humans, and a future
// SKILL.md.tmpl extraction can grep for them.

const BLOCK_COMPLETION_STATUS_ENUM = `<!-- SHARED:completion-status-enum -->
## Completion Status Protocol

When completing a skill workflow, report status using one of:

- **DONE** — All steps completed successfully. Evidence provided for each claim.
- **DONE_WITH_CONCERNS** — Completed, but with issues the user should know about. List each concern.
- **BLOCKED** — Cannot proceed. State what is blocking and what was tried.
- **NEEDS_CONTEXT** — Missing information required to continue. State exactly what you need.
<!-- /SHARED:completion-status-enum -->`;

const BLOCK_ESCALATION_OPENER = `<!-- SHARED:escalation-opener -->
### Escalation

It is always OK to stop and say "this is too hard for me" or "I'm not confident in this result." Bad work is worse than no work. You will not be penalized for escalating.
<!-- /SHARED:escalation-opener -->`;

const BLOCK_ESCALATION_FORMAT = `<!-- SHARED:escalation-format -->
Escalation format:

\`\`\`
STATUS: BLOCKED | NEEDS_CONTEXT
REASON: [1-2 sentences]
ATTEMPTED: [what you tried]
RECOMMENDATION: [what the user should do next]
\`\`\`
<!-- /SHARED:escalation-format -->`;

const BLOCK_CONFUSION_HEAD = `<!-- SHARED:confusion-head -->
## Confusion Protocol

When you encounter high-stakes ambiguity during this workflow:
<!-- /SHARED:confusion-head -->`;

const VERBATIM_BLOCKS: Array<{ block: string; label: string }> = [
  { block: BLOCK_COMPLETION_STATUS_ENUM, label: 'completion-status-enum' },
  { block: BLOCK_ESCALATION_OPENER, label: 'escalation-opener' },
  { block: BLOCK_ESCALATION_FORMAT, label: 'escalation-format' },
  { block: BLOCK_CONFUSION_HEAD, label: 'confusion-head' },
];

// ─── Track 13A: telemetry-start + telemetry-finish blocks ──────────
//
// All installed extend skills carry two bash blocks each (start + finish) that
// emit telemetry to ~/.gstack/analytics/skill-usage.jsonl with --source
// gstack-extend marking. Only the quoted `--skill "extend:<name>"` argument differs
// per skill; everything else is byte-identical across the cohort.
//
// Rather than redefining the canonical text in TypeScript (escaping bash
// `${...}` interpolations and `\n` printf sequences is fragile), we extract
// each block from skills/full-review.md as the canonical source, then
// template the skill name to match the file under test. Mirrors the
// Track 10A SHARED:upgrade-flow extraction pattern below.
const TELEMETRY_PREAMBLE_RE = /<!-- SHARED:telemetry-start -->[\s\S]*?<!-- \/SHARED:telemetry-start -->/;

const TELEMETRY_EPILOGUE_RE = /<!-- SHARED:telemetry-finish -->[\s\S]*?<!-- \/SHARED:telemetry-finish -->/;

const fullReviewContent = readFileSync(join(ROOT, 'skills', 'full-review.md'), 'utf8');

const TELEMETRY_CALL_HELPER = readFileSync(join(ROOT, 'bin', 'lib', 'telemetry-call.sh'), 'utf8');

const PREAMBLE_MATCH = TELEMETRY_PREAMBLE_RE.exec(fullReviewContent);

const EPILOGUE_MATCH = TELEMETRY_EPILOGUE_RE.exec(fullReviewContent);

const CANONICAL_TELEMETRY_PREAMBLE = PREAMBLE_MATCH ? PREAMBLE_MATCH[0] : '';

const CANONICAL_TELEMETRY_EPILOGUE = EPILOGUE_MATCH ? EPILOGUE_MATCH[0] : '';

function telemetryPreambleFor(skill: string): string {
  return CANONICAL_TELEMETRY_PREAMBLE.replaceAll('"extend:full-review"', `"extend:${skill}"`);
}

function telemetryEpilogueFor(skill: string): string {
  return CANONICAL_TELEMETRY_EPILOGUE.replaceAll('"extend:full-review"', `"extend:${skill}"`);
}

describe('argument-safe executable skill text', () => {
  test('two-word host rendering leaves every bash block unchanged', () => {
    // Model positional replacement only: missing indices stay untouched.
    const args = ['example', 'plan'];
    const render = (text: string) => text.replace(/\$([0-9]+)/g, (token, index) => args[Number(index)] ?? token);
    expect(render('length($0); print $1; print $2')).toBe('length(example); print plan; print $2');
    for (const file of readdirSync(join(ROOT, 'skills')).filter(file => file.endsWith('.md'))) {
      for (const fence of extractFences(readFileSync(join(ROOT, 'skills', file), 'utf8'))) {
        if (fence.lang === 'bash') expect(render(fence.body)).toBe(fence.body);
      }
    }
  });

  for (const awk of ['/usr/bin/awk', 'gawk']) {
    const available = spawnSync(awk, ['BEGIN {exit 0}'], { encoding: 'utf8' });
    test.skipIf((available.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT')(`${awk}: expression field syntax preserves reads and record assignment`, () => {
      expect(available.status).toBe(0);
      const result = spawnSync(awk, ['{ print $(0); print $(1); print $(2); $(0) = "replacement record"; print $(0); print $(2) }'], {
        input: 'version level timestamp\n', encoding: 'utf8',
      });
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
      expect(result.stdout).toBe('version level timestamp\nversion\nlevel\nreplacement record\nrecord\n');
    });
  }
});

// ─── Tests ───────────────────────────────────────────────────────────

describe('skill protocol assertions', () => {
  for (const skill of SKILLS) {
    const file = join(ROOT, 'skills', `${skill}.md`);
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      test(`skills/${skill}.md exists`, () => {
        throw new Error(`Missing: ${file}`);
      });
      continue;
    }

    test(`skills/${skill}.md exists`, () => {
      expect(content.length).toBeGreaterThan(0);
    });

    for (const section of REQUIRED_SECTIONS) {
      test(`${skill} contains section: ${section}`, () => {
        expect(content).toContain(section);
      });
    }

    for (const token of REQUIRED_STATUS_TOKENS) {
      test(`${skill} contains status token: ${token}`, () => {
        expect(content).toContain(token);
      });
    }

    for (const field of REQUIRED_ESCALATION_FIELDS) {
      test(`${skill} contains escalation field: ${field}`, () => {
        expect(content).toContain(field);
      });
    }

    for (const token of REQUIRED_REPORT_TOKENS) {
      test(`${skill} contains REPORT token: ${token}`, () => {
        expect(content).toContain(token);
      });
    }

    test(`${skill} contains first-column header (Review or Group)`, () => {
      const matched = REQUIRED_FIRST_COL_ANY.some((t) => content.includes(t));
      if (!matched) {
        throw new Error(
          `Missing first-column header (expected one of ${REQUIRED_FIRST_COL_ANY.join(', ')}) in ${file}`,
        );
      }
    });
  }
});

describe('verbatim graft blocks (shared across all 5 skills)', () => {
  for (const skill of SKILLS) {
    const file = join(ROOT, 'skills', `${skill}.md`);
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const { block, label } of VERBATIM_BLOCKS) {
      test(`${skill} contains verbatim block: ${label}`, () => {
        if (!content.includes(block)) {
          throw new Error(
            `${skill} drift in '${label}' — propagate canonical text from tests/skill-protocols.test.ts`,
          );
        }
      });
    }
  }
});

describe('Track 13A telemetry blocks (per-skill, byte-identical modulo skill name)', () => {
  test('upgrade preamble precedes its actual upgrade work', () => {
    const content = readFileSync(join(ROOT, 'skills/gstack-extend-upgrade.md'), 'utf8');
    expect(content.indexOf('## Preamble (run first)')).toBeGreaterThan(-1);
    expect(content.indexOf('## Preamble (run first)')).toBeLessThan(content.indexOf('bin/update-run'));
  });
  test('telemetry covers exactly the installed cohort', () => {
    expect([...TELEMETRY_SKILLS].sort()).toEqual(parseSetupSkills(readFileSync(join(ROOT, 'setup'), 'utf8')).sort());
  });
  test('no skill carries SHARED:telemetry-start (moved into ~/.gstack-extend/bin/preamble)', () => {
    for (const skill of TELEMETRY_SKILLS) {
      const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      expect(content, skill).not.toContain('<!-- SHARED:telemetry-start -->');
      expect(content, skill).not.toContain('<!-- /SHARED:telemetry-start -->');
    }
    const docs = readFileSync(join(ROOT, 'docs', 'telemetry.md'), 'utf8');
    expect(docs).not.toContain('<!-- SHARED:telemetry-start -->');
  });
  test('canonical epilogue block extracted from skills/full-review.md', () => {
    expect(CANONICAL_TELEMETRY_EPILOGUE).not.toBe('');
    expect(CANONICAL_TELEMETRY_EPILOGUE).toContain('<!-- SHARED:telemetry-finish -->');
    expect(CANONICAL_TELEMETRY_EPILOGUE).toContain('--skill "extend:full-review"');
    expect(CANONICAL_TELEMETRY_EPILOGUE).toContain('"$_GE_CALL" finish --skill');
    expect(TELEMETRY_CALL_HELPER).toContain('bin/gstack-extend-telemetry');
  });
  test('the shared finish block makes a pause a blocked finish and resumable skills use --resume', () => {
    expect(CANONICAL_TELEMETRY_EPILOGUE).toContain('`blocked`');
    expect(CANONICAL_TELEMETRY_EPILOGUE).toContain('deliberately pauses');
    expect(CANONICAL_TELEMETRY_EPILOGUE).not.toContain('defers finish');
    for (const skill of ['full-review', 'pair-review', 'review-and-prep']) {
      const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      expect(content, skill).toContain(`~/.gstack-extend/bin/preamble ${skill} --resume`);
    }
  });
  test('no skill keeps the old defer-finish or skip-start wording', () => {
    const stale = ['defers finish', 'defer `SHARED:telemetry-finish`', 'defer Telemetry finish', 'skip another start'];
    const hits: string[] = [];
    for (const name of readdirSync(join(ROOT, 'skills'))) {
      if (!name.endsWith('.md')) continue;
      const content = readFileSync(join(ROOT, 'skills', name), 'utf8');
      for (const needle of stale) if (content.includes(needle)) hits.push(`${name}: ${needle}`);
    }
    expect(hits).toEqual([]);
  });
  // Drift locks use content.includes(), which cannot see a duplicated block, a finish that precedes
  // its preamble, or a skill whose frontmatter forbids the Bash tool.
  test('every skill has its preamble before exactly one finish, allows Bash, and docs/telemetry.md copies the canonical finish block', () => {
    const problems: string[] = [];
    for (const skill of TELEMETRY_SKILLS) {
      const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      const count = (needle: string) => content.split(needle).length - 1;
      if (count('<!-- SHARED:telemetry-finish -->') !== 1) problems.push(`${skill}: expected exactly one opening telemetry-finish marker`);
      if (count('<!-- /SHARED:telemetry-finish -->') !== 1) problems.push(`${skill}: expected exactly one closing telemetry-finish marker`);
      if (count(`"$_GE_CALL" finish --skill "extend:${skill}"`) !== 1) problems.push(`${skill}: expected exactly one finish invocation`);
      if (content.indexOf('## Preamble (run first)') > content.indexOf('<!-- SHARED:telemetry-finish -->')) {
        problems.push(`${skill}: finish block precedes preamble`);
      }
      const frontmatter = /^---\n([\s\S]*?)\n---/.exec(content)?.[1] ?? '';
      if (!/^\s+- Bash\s*$/m.test(frontmatter)) problems.push(`${skill}: allowed-tools must include Bash`);
    }
    const docs = readFileSync(join(ROOT, 'docs', 'telemetry.md'), 'utf8');
    if (TELEMETRY_EPILOGUE_RE.exec(docs)?.[0] !== CANONICAL_TELEMETRY_EPILOGUE) problems.push('docs/telemetry.md finish block differs from the canonical block');
    expect(problems).toEqual([]);
  });

  for (const skill of TELEMETRY_SKILLS) {
    const file = join(ROOT, 'skills', `${skill}.md`);
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    test(`${skill} embeds the canonical telemetry-finish block (skill name: extend:${skill})`, () => {
      const expected = telemetryEpilogueFor(skill);
      if (!content.includes(expected)) {
        throw new Error(
          `${skill} drift in SHARED:telemetry-finish — propagate canonical text from skills/full-review.md`,
        );
      }
    });
  }
});

// ─── Track 49A: the blocks call the installed helper ──────────────

const telemetryFence = (content: string, kind: 'start' | 'finish') =>
  new RegExp('<!-- SHARED:telemetry-' + kind + ' -->[\\s\\S]*?(```bash\\n[\\s\\S]*?\\n```)[\\s\\S]*?<!-- /SHARED:telemetry-' + kind + ' -->').exec(content)?.[1] ?? '';

describe('Track 49A telemetry blocks are one call to the installed helper', () => {
  const expectedFence = (kind: 'start' | 'finish', skill: string) => [
    '```bash',
    '_GE_CALL="$HOME/.gstack-extend/bin/telemetry-call"',
    `if [ -f "$_GE_CALL" ] && [ -x "$_GE_CALL" ]; then "$_GE_CALL" ${kind} --skill "extend:${skill}"${kind === 'finish' ? ' --outcome unknown' : ''} || true`,
    `elif [ "\${GSTACK_EXTEND_TELEMETRY_DEBUG:-}" = "1" ]; then echo 'telemetry skipped: gstack-extend-telemetry unresolvable or stale. Fix: re-run ./setup. See docs/telemetry.md.' >&2; fi`,
    'true',
    '```',
  ].join('\n');

  for (const skill of TELEMETRY_SKILLS) {
    test(`${skill}: finish fence is exactly the helper call, and no start fence remains`, () => {
      const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      expect(telemetryFence(content, 'start')).toBe('');
      expect(telemetryFence(content, 'finish')).toBe(expectedFence('finish', skill));
    });
  }

  test('no skill resolves the wrapper itself, and the helper holds the ladder the blocks used to carry', () => {
    for (const skill of TELEMETRY_SKILLS) {
      const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      expect(content, skill).not.toContain('_ge_ok');
      expect(content, skill).not.toContain('start-finish-v1');
    }
    for (const needle of ['_ge_ok()', 'telemetry-protocol: start-finish-v1', 'command -v gstack-extend-telemetry',
      '.claude/skills/*/.extend-root', '.codex/skills/*/.extend-root']) {
      expect(TELEMETRY_CALL_HELPER).toContain(needle);
    }
  });

  test('the helper runs the wrapper in place with exec and prints the path for --resolve', () => {
    expect(TELEMETRY_CALL_HELPER.startsWith('#!/usr/bin/env bash\n')).toBe(true);
    expect(TELEMETRY_CALL_HELPER).toContain('exec "$_GE_BIN" "$@"');
    expect(TELEMETRY_CALL_HELPER).toContain('"--resolve"');
  });

  test('the span-library lookup resolves the launcher through the helper in both skills and the docs', () => {
    const lookup = '_GE_BIN=$("$HOME/.gstack-extend/bin/telemetry-call" --resolve 2>/dev/null)';
    expect(coreText('review-and-prep'), 'review-and-prep').toContain(lookup + '\n  GX_LIB=$(');
    expect(coreText('ship-and-land'), 'ship-and-land').toContain(lookup + '\n  GX_LIB=$(');
    expect(readFileSync(join(ROOT, 'docs', 'telemetry.md'), 'utf8')).toContain(lookup + '\nGX_LIB=$(');
  });
});

describe('Track 49A recorded block sizes', () => {
  const docs = readFileSync(join(ROOT, 'docs', 'telemetry.md'), 'utf8');
  const rows = docs.match(/^\| `[a-z-]+` \| \d+ \| \d+ \| \d+ \|$/gm);

  // Value: protects=the Track 49A historical table retains the published row values and skills retain the one-command start;
  // fails_when=a historical row is changed or removed, or an inline telemetry start fence reappears;
  // why_new=membership and arithmetic allow changes that preserve the difference; seam=none;
  // no_claim=the historical numbers measure the current preamble implementation.
  test('the historical table retains its published rows and no skill carries a start fence', () => {
    // Track 49A measured against a74abf4. These rows are from the committed table at bf12c38.
    expect(rows).toEqual([
      '| `pair-review` | 2341 | 729 | 1612 |',
      '| `roadmap` | 2333 | 721 | 1612 |',
      '| `project-spec` | 2343 | 731 | 1612 |',
      '| `full-review` | 2341 | 729 | 1612 |',
      '| `gstack-extend-upgrade` | 2361 | 749 | 1612 |',
      '| `gstack-extend-init` | 2355 | 743 | 1612 |',
      '| `review-and-prep` | 2349 | 737 | 1612 |',
      '| `implement` | 2337 | 725 | 1612 |',
      '| `ship-and-land` | 2345 | 733 | 1612 |',
      '| `autoplan-lean` | 2345 | 733 | 1612 |',
      '| `docs-ship` | 2337 | 725 | 1612 |',
    ]);
    for (const skill of TELEMETRY_SKILLS) {
      expect(telemetryFence(readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8'), 'start')).toBe('');
    }
  });
});

// ─── Track 49A: one state-root rule for run and handoff paths ─────

describe('Track 49A state root', () => {
  const EXPRESSION = '${GSTACK_STATE_ROOT:-${GSTACK_HOME:-$HOME/.gstack}}';
  const NARROW = '${GSTACK_STATE_ROOT:-$HOME/.gstack}';
  // /implement's start block tests whether a variable was set, which has to name both of them.
  const SET_TEST = '[ -n "${GSTACK_STATE_ROOT:-}${GSTACK_HOME:-}" ]';
  const STAGE_SKILLS = ['implement', 'plan-track', 'review-and-prep', 'ship-and-land', 'docs-ship'] as const;
  const skillNames = readdirSync(join(ROOT, 'skills')).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3));
  const read = (skill: string) => readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
  const stripped = (skill: string) => read(skill).replaceAll(EXPRESSION, '').replaceAll(SET_TEST, '');

  test('no skill hardcodes the default root outside the expression', () => {
    const hardcoded = /(?:~|\$HOME|"\$HOME"|\$\{HOME\})\/\.gstack(?!-)/;
    for (const skill of skillNames) expect(hardcoded.exec(stripped(skill))?.[0], skill).toBeUndefined();
  });
  test('the narrow expression is gone and GSTACK_HOME appears only inside the expression', () => {
    for (const skill of skillNames) {
      expect(read(skill), skill).not.toContain(NARROW);
      expect(stripped(skill), skill).not.toContain('GSTACK_HOME');
    }
  });
  test('the set test is /implement\'s alone', () => {
    for (const skill of skillNames) expect(read(skill).includes(SET_TEST), skill).toBe(skill === 'implement');
  });
  test('each of the five stage skills carries the expression and defines its state root', () => {
    for (const skill of STAGE_SKILLS) {
      expect(read(skill), skill).toContain(EXPRESSION);
      expect(read(skill), skill).toContain('<state-root>/projects/<slug>/');
    }
  });
  test('the lib and the three session skills carry the same expression', () => {
    expect(readFileSync(join(ROOT, 'bin', 'lib', 'session-paths.sh'), 'utf8')).not.toContain(NARROW);
    expect(readFileSync(join(ROOT, 'bin', 'lib', 'session-paths.sh'), 'utf8').split(EXPRESSION)).toHaveLength(3 + 1);
    for (const skill of ['full-review', 'pair-review', 'roadmap']) expect(read(skill), skill).toContain(EXPRESSION);
  });
  test('pair-review names the deploy recipe through its project directory', () => {
    expect(read('pair-review')).toContain('test_deploy_recipe: "<PROJECT_DIR>/deploy.md"');
  });
});

// Track 10A made the upgrade flow byte-identical across the setup skills.
// Track 111A keeps the shared dispatch inline and reads the interactive
// instructions from the upgrade skill's reference only when needed.
const UPGRADE_FLOW_RE = /<!-- SHARED:upgrade-flow -->[\s\S]*?<!-- \/SHARED:upgrade-flow -->/;

const upgradeSkillContent = readFileSync(
  join(ROOT, 'skills', 'gstack-extend-upgrade.md'),
  'utf8',
);

const upgradeFlowMatch = UPGRADE_FLOW_RE.exec(upgradeSkillContent);

const CANONICAL_UPGRADE_FLOW = upgradeFlowMatch ? upgradeFlowMatch[0] : '';

const CANONICAL_UPGRADE_FLOW_REF = referenceText('gstack-extend-upgrade', 'by-hand-upgrade-flow');

describe('Track 10A SHARED:upgrade-flow block', () => {
  // Value: protects=Not now preserves same-version snooze progression, resets new versions and caps the saved level;
  // fails_when=the shipped field reads lose the version or level, or reset/increment/cap changes;
  // why_new=existing update tests consume snooze state but never execute the skill fence that writes it;
  // seam=none; no_claim=installed host argument rendering (isolated shell fixtures and a fixed date command only).
  test('Not now writes the expected snooze state in agent shells', () => {
    const block = extractFences(CANONICAL_UPGRADE_FLOW_REF).find(f => f.body.includes('_SNOOZE_FILE='))?.body;
    expect(block).toBeDefined();
    const tmp = makeBaseTmp('skill-protocols-snooze-');
    const stamp = '1800000000';
    const cases = [
      { name: 'absent', previous: null, level: 1 },
      { name: 'same version', previous: '2.0.0 2 1700000000\n', level: 3 },
      { name: 'capped', previous: '2.0.0 3 1700000000\n', level: 3 },
      { name: 'new version', previous: '1.9.0 3 1700000000\n', level: 1 },
      { name: 'malformed level', previous: '2.0.0 invalid 1700000000\n', level: 1 },
      { name: 'missing level', previous: '2.0.0\n', level: 1 },
    ];
    try {
      const shim = join(tmp, 'shim');
      mkdirSync(shim);
      writeFileSync(join(shim, 'date'), `#!/bin/sh\nprintf '%s\\n' '${stamp}'\n`, { mode: 0o755 });
      for (const shell of agentShells()) for (const c of cases) {
        const home = join(tmp, `${shell.shell}-${c.name}`);
        mkdirSync(join(home, '.gstack-extend'), { recursive: true });
        const state = join(home, '.gstack-extend', 'update-snoozed');
        if (c.previous !== null) writeFileSync(state, c.previous);
        const result = runShell(shell.shell, shell.args, block!.replace('{new}', '2.0.0'), scopedEnv(home, {
          PATH: `${shim}:/usr/bin:/bin`,
        }));
        expect(result.status, `${shell.shell}: ${c.name}`).toBe(0);
        expect(result.stderr).toBe('');
        expect(result.stdout).toBe('');
        expect(readFileSync(state, 'utf8')).toBe(`2.0.0 ${c.level} ${stamp}\n`);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('canonical block is present in skills/gstack-extend-upgrade.md', () => {
    if (!CANONICAL_UPGRADE_FLOW) {
      throw new Error(
        'No <!-- SHARED:upgrade-flow --> ... <!-- /SHARED:upgrade-flow --> block in skills/gstack-extend-upgrade.md',
      );
    }
  });

  test('interactive reference keeps the absent-UPGRADE_OK failure gate (D9)', () => {
    expect(CANONICAL_UPGRADE_FLOW_REF).toContain('Treat absent `UPGRADE_OK` as failure');
  });
  test('interactive reference keeps the auto_upgrade-after-success ordering (D10)', () => {
    expect(CANONICAL_UPGRADE_FLOW_REF).toContain(
      'Only on a confirmed `UPGRADE_OK <old> <new>`, enable auto-upgrade',
    );
  });

  for (const skill of PREAMBLE_SKILLS) {
    const file = join(ROOT, 'skills', `${skill}.md`);
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    test(`${skill} embeds the canonical SHARED:upgrade-flow block`, () => {
      if (!CANONICAL_UPGRADE_FLOW) return; // covered by the presence test above
      if (!content.includes(CANONICAL_UPGRADE_FLOW)) {
        throw new Error(
          `${skill} drift in SHARED:upgrade-flow — propagate canonical text from skills/gstack-extend-upgrade.md`,
        );
      }
      expect(content.split(CANONICAL_UPGRADE_FLOW)).toHaveLength(2);
    });
  }

  test('inline flow skips spawned reads and gates the interactive reference', () => {
    const spawnedAt = CANONICAL_UPGRADE_FLOW.indexOf('**If `UPGRADE_SESSION=spawned`**');
    const interactiveAt = CANONICAL_UPGRADE_FLOW.indexOf('**Otherwise (interactive session):**');
    expect(spawnedAt).toBeGreaterThan(-1);
    expect(interactiveAt).toBeGreaterThan(spawnedAt);
    const spawned = CANONICAL_UPGRADE_FLOW.slice(spawnedAt, interactiveAt);
    for (const wording of [
      '`GSTACK_SESSION_KIND` is `spawned` or `unattended`',
      'even without the line',
      'Ask nothing, skip reading the interactive upgrade flow below',
      'never run `bin/update-run` whatever `auto_upgrade` says',
      'write no snooze or config state, and continue with the skill',
      "Put this line in the run's final message, before any fenced prompt and any result, handoff, stage or pause line the skill ends with, and never inside a fence or a versioned receipt field",
      'gstack-extend v{new} is available (running v{old}); not upgraded in this spawned session. To upgrade, run /gstack-extend-upgrade in an interactive session.',
    ]) {
      expect(spawned).toContain(wording);
    }
    const interactive = CANONICAL_UPGRADE_FLOW.slice(interactiveAt);
    expect(interactive).toMatch(/^Run `~\/\.gstack-extend\/bin\/preamble gstack-extend-upgrade --ref by-hand-upgrade-flow --expect [a-f0-9]{16}` before running the interactive upgrade flow when `UPGRADE_AVAILABLE <old> <new>` was printed and `GSTACK_SESSION_KIND` is neither `spawned` nor `unattended`\.$/m);
    for (const wording of [
      'REFERENCE_END', 'digest', 'lines=<N>', '--lines 1-1', 'SKILL_REFERENCE_*',
      'PREAMBLE_USAGE', '/gstack-extend-upgrade', '"<root>/bin/update-run" "<root>"',
      'continue without upgrading',
    ]) {
      expect(interactive).toContain(wording);
    }
    expect(extractFences(CANONICAL_UPGRADE_FLOW)).toHaveLength(0);
    for (const token of ['AskUserQuestion', '_SNOOZE_FILE=', 'WHATS_NEW_RANGE']) {
      expect(CANONICAL_UPGRADE_FLOW).not.toContain(token);
    }
  });

  test('the reference guard classifies GSTACK_SESSION_KIND and skips update-run even under auto_upgrade=true', () => {
    const fences = extractFences(CANONICAL_UPGRADE_FLOW_REF);
    const gateFence = fences.find((f) => f.body.includes('UPGRADE_SESSION='))?.body;
    const autoRunFence = fences.find((f) => f.body.includes('bin/update-run'))?.body;
    expect(gateFence).toBeDefined();
    expect(autoRunFence).toBeDefined();

    const tmp = makeBaseTmp('skill-protocols-spawned-');
    try {
      const root = join(tmp, 'checkout');
      const home = join(tmp, 'home');
      mkdirSync(home, { recursive: true });
      writeUpdateCheck(root);
      writeFileSync(join(root, 'bin', 'config'), '#!/bin/sh\necho true\n', { mode: 0o755 });
      writeFileSync(
        join(root, 'bin', 'update-run'),
        '#!/bin/sh\nprintf \'%s\\n\' "$1" > "${SENTINEL:?}"\necho "UPGRADE_OK 1.0.0 2.0.0"\n',
        { mode: 0o755 },
      );
      const rootLine = `_EXTEND_ROOT=${JSON.stringify(root)}`;

      for (const sh of agentShells()) {
        for (const kind of ['spawned', 'unattended']) {
          const r = runShell(sh.shell, sh.args, `${rootLine}\n${gateFence!}`, scopedEnv(home, { GSTACK_SESSION_KIND: kind }));
          expect(r.status, `${sh.shell} gate ${kind}`).toBe(0);
          expect(r.stdout).toBe('UPGRADE_SESSION=spawned\nAUTO_UPGRADE=true\n');
        }
        for (const kind of [undefined, '', 'interactive', 'headless']) {
          const extra: Record<string, string> = {};
          if (kind !== undefined) extra.GSTACK_SESSION_KIND = kind;
          const r = runShell(sh.shell, sh.args, `${rootLine}\n${gateFence!}`, scopedEnv(home, extra));
          expect(r.status, `${sh.shell} gate ${String(kind)}`).toBe(0);
          expect(r.stdout).toBe('UPGRADE_SESSION=interactive\nAUTO_UPGRADE=true\n');
        }

        for (const kind of ['spawned', 'unattended']) {
          const sentinel = join(tmp, `sentinel-${sh.shell}-${kind}`);
          rmSync(sentinel, { force: true });
          const r = runShell(
            sh.shell,
            sh.args,
            `${rootLine}\n${autoRunFence!}`,
            scopedEnv(home, { GSTACK_SESSION_KIND: kind, SENTINEL: sentinel }),
          );
          expect(r.status, `${sh.shell} run ${kind}`).toBe(0);
          expect(r.stdout).toBe('UPGRADE_SKIPPED spawned-session\n');
          expect(existsSync(sentinel)).toBe(false);
        }

        const interactiveSentinel = join(tmp, `sentinel-${sh.shell}-unset`);
        rmSync(interactiveSentinel, { force: true });
        const interactiveRun = runShell(
          sh.shell,
          sh.args,
          `${rootLine}\n${autoRunFence!}`,
          scopedEnv(home, { SENTINEL: interactiveSentinel }),
        );
        expect(interactiveRun.status, `${sh.shell} run unset`).toBe(0);
        expect(interactiveRun.stdout).toBe('UPGRADE_OK 1.0.0 2.0.0\n');
        expect(readFileSync(interactiveSentinel, 'utf8').trim()).toBe(root);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('the spawned notice keeps its placement and the guard is not an updater failure', () => {
    const from = CANONICAL_UPGRADE_FLOW_REF.indexOf('**If `UPGRADE_SESSION=spawned`:**');
    const to = CANONICAL_UPGRADE_FLOW_REF.indexOf('**If `AUTO_UPGRADE=true`:**');
    expect(CANONICAL_UPGRADE_FLOW_REF.slice(from, to)).toContain(
      "Put this line in the run's final message, before any fenced prompt and any result, handoff, stage or pause line the skill ends with, and never inside a fence or a versioned receipt field",
    );
    expect(CANONICAL_UPGRADE_FLOW_REF).toContain(
      "The guard's `UPGRADE_SKIPPED spawned-session` line is not `bin/update-run` output and not a failure.",
    );
  });

  test('every preamble has one offer trigger and one just-upgraded trigger before the shared block', () => {
    const offer = 'If output shows `UPGRADE_AVAILABLE <old> <new>`: follow the **Inline upgrade flow** below.';
    const just = 'If `JUST_UPGRADED <from> <to>`: tell user "Running gstack-extend v{to} (just updated!)"';
    for (const skill of PREAMBLE_SKILLS) {
      const lines = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8').split('\n');
      const marker = lines.indexOf('<!-- SHARED:upgrade-flow -->');
      for (const matches of [(line: string) => line === offer, (line: string) => line.startsWith(just)]) {
        const indexes = lines.flatMap((line, index) => matches(line) ? [index] : []);
        expect(indexes, skill).toHaveLength(1);
        expect(indexes[0], skill).toBeLessThan(marker);
      }
    }
  });

  test('the interactive reference has five ordered steps and one guarded updater fence', () => {
    expect(CANONICAL_UPGRADE_FLOW_REF.match(/^#### Step .*$/gm)).toEqual([
      '#### Step 1: Session kind',
      '#### Step 2: Ask the user (or auto-upgrade)',
      '#### Step 3: Upgrade',
      "#### Step 4: Show what's new",
      '#### Step 5: Continue',
    ]);
    for (const wording of [
      'Next reminder in 24h',
      'Auto-upgrade enabled. Future updates will install automatically.',
      'Update checks disabled. Run',
    ]) {
      expect(CANONICAL_UPGRADE_FLOW_REF).toContain(wording);
    }
    const updaterFences = extractFences(CANONICAL_UPGRADE_FLOW_REF).filter(f => f.body.includes('bin/update-run'));
    expect(updaterFences).toHaveLength(1);
    const upgrade = CANONICAL_UPGRADE_FLOW_REF.split('#### Step 3:')[1]!.split('#### Step 4:')[0]!;
    expect(upgrade).toContain(updaterFences[0]!.body.trim());
    expect(updaterFences[0]!.body).toContain('in spawned|unattended) echo "UPGRADE_SKIPPED spawned-session"');
  });

  test('Step 4 reports the installed versions, change sources and host summary', () => {
    const step4 = CANONICAL_UPGRADE_FLOW_REF.split('#### Step 4:')[1]!.split('#### Step 5:')[0]!;
    for (const wording of [
      'gstack-extend v{new} — upgraded from v{old}!',
      "What's new:",
      'CHANGELOG.md',
      '### Upgrade notes',
      'WHATS_NEW_RANGE',
      'Upgrade summary',
    ]) {
      expect(step4).toContain(wording);
    }
  });

  test('interactive reference orders spawned before auto_upgrade and the interactive question', () => {
    const spawnedAt = CANONICAL_UPGRADE_FLOW_REF.indexOf('**If `UPGRADE_SESSION=spawned`:**');
    const autoAt = CANONICAL_UPGRADE_FLOW_REF.indexOf('**If `AUTO_UPGRADE=true`:**');
    const questionAt = CANONICAL_UPGRADE_FLOW_REF.indexOf('**Otherwise**, use AskUserQuestion');
    expect(spawnedAt).toBeGreaterThan(-1);
    expect(autoAt).toBeGreaterThan(spawnedAt);
    expect(questionAt).toBeGreaterThan(autoAt);

    const spawnedPara = CANONICAL_UPGRADE_FLOW_REF.slice(spawnedAt, autoAt);
    expect(spawnedPara).toContain('never run `bin/update-run`');
    expect(spawnedPara).toContain('whatever `AUTO_UPGRADE` says');
    expect(spawnedPara).toContain('write no snooze or config state');
    expect(spawnedPara).toContain(
      'gstack-extend v{new} is available (running v{old}); not upgraded in this spawned session. To upgrade, run /gstack-extend-upgrade in an interactive session.',
    );

    // The guard's own output must not read as a failed upgrade with a retry command.
    const step3At = CANONICAL_UPGRADE_FLOW_REF.indexOf('#### Step 3:');
    expect(step3At).toBeGreaterThan(questionAt);
    const upgrade = CANONICAL_UPGRADE_FLOW_REF.slice(step3At, CANONICAL_UPGRADE_FLOW_REF.indexOf('#### Step 4:'));
    const skippedAt = upgrade.indexOf(
      '- On `UPGRADE_SKIPPED spawned-session`: this is not a failure. Show no retry command; follow the `UPGRADE_SESSION=spawned` branch above.',
    );
    expect(skippedAt).toBeGreaterThan(-1);
    expect(upgrade.indexOf('- On failure:')).toBeGreaterThan(skippedAt);
  });

  test('Never ask again suppresses update offers until the documented re-enable command runs', () => {
    const step2 = skillSection(CANONICAL_UPGRADE_FLOW_REF, '#### Step 2: Ask the user (or auto-upgrade)');
    const never = step2.slice(step2.indexOf('**If "Never ask again":**'));
    const disable = extractFences(never)[0]?.body;
    const enable = never.match(/\x60([^ \n]*bin\/config" set update_check true)\x60/)?.[1];
    expect(never).toContain('Go to Step 5.');
    expect(never).not.toMatch(/go to Step 3/i);
    expect(disable).toBeDefined();
    expect(enable).toBeDefined();

    const tmp = makeBaseTmp('skill-protocols-disable-updates-');
    try {
      const checkout = join(tmp, 'checkout');
      const remote = join(tmp, 'remote-VERSION');
      const sentinel = join(tmp, 'update-run-called');
      mkdirSync(join(checkout, 'bin', 'lib'), { recursive: true });
      for (const file of ['bin/config', 'bin/update-check', 'bin/lib/semver.sh']) {
        copyFileSync(join(ROOT, file), join(checkout, file));
      }
      writeFileSync(join(checkout, 'bin', 'update-run'), '#!/bin/sh\ntouch "$SENTINEL"\n', { mode: 0o755 });
      writeFileSync(join(checkout, 'VERSION'), '1.0.0\n');
      writeFileSync(remote, '2.0.0\n');

      for (const sh of agentShells()) {
        const home = join(tmp, sh.shell);
        mkdirSync(home);
        const env = scopedEnv(home, {
          GSTACK_EXTEND_STATE_DIR: join(home, 'state'),
          GSTACK_EXTEND_REMOTE_URL: 'file://' + remote,
          SENTINEL: sentinel,
        });
        const run = (script: string) =>
          runShell(sh.shell, sh.args, script, { ...env, _EXTEND_ROOT: checkout }, tmp);

        expect(run(disable!).status, sh.shell).toBe(0);
        expect(run('"$_EXTEND_ROOT/bin/config" get update_check').stdout).toBe('false\n');
        const disabled = run('"$_EXTEND_ROOT/bin/update-check" --force');
        expect(disabled.status).toBe(0);
        expect(disabled.stdout).toBe('');
        expect(existsSync(sentinel)).toBe(false);

        expect(run(enable!).status, sh.shell).toBe(0);
        expect(run('"$_EXTEND_ROOT/bin/config" get update_check').stdout).toBe('true\n');
        const enabled = run('"$_EXTEND_ROOT/bin/update-check" --force');
        expect(enabled.status).toBe(0);
        expect(enabled.stdout).toBe('UPGRADE_AVAILABLE 1.0.0 2.0.0\n');
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // Value: no_claim=live agent prompt adherence (shell fences and prose contract only).
  test('failed host rows keep their retry guidance and a legacy success can enable automatic upgrades', () => {
    const step3 = skillSection(CANONICAL_UPGRADE_FLOW_REF, '#### Step 3: Upgrade');
    const step4 = skillSection(CANONICAL_UPGRADE_FLOW_REF, "#### Step 4: Show what's new");
    const after = skillSection(upgradeSkillContent, '## After upgrading').replace(/\s+/g, ' ');
    const [updater, always] = extractFences(step3);
    expect(updater?.body).toContain('UPGRADE_SKIPPED spawned-session');
    expect(always?.body).toContain('set auto_upgrade true');
    expect(step3).toContain('Relay any Upgrade summary as printed.');
    expect(step3).toContain('A `failed` row means the refresh did not finish and may have left previous copies.');
    expect(step3).toContain('Run `"$_EXTEND_ROOT/bin/update-run" "$_EXTEND_ROOT"` to retry.');
    expect(after).toContain('rerun `"<root>/bin/update-run" "<root>"`');
    expect(after).toContain('explain that the host refresh did not finish and give the same updater retry');
    expect(step4).toContain('Omit unavailable parts from older updaters.');
    expect(step4).toContain('gstack-extend v{new} — upgraded from v{old}!');
    expect(step4).toContain('this session keeps v{old} and the next invocation uses v{new}');

    const tmp = makeBaseTmp('skill-protocols-upgrade-results-');
    try {
      const bin = join(tmp, 'checkout', 'bin');
      mkdirSync(bin, { recursive: true });
      copyFileSync(join(ROOT, 'bin', 'config'), join(bin, 'config'));
      const updaterPath = join(bin, 'update-run');
      const failed = [
        'Upgrade summary (NOT every host was refreshed; see skipped and failed rows):',
        'Host\tStatus\tSkills\tPath',
        'claude\trefreshed\t11\t~/.claude/skills',
        'codex\tfailed\t-\t~/.codex/skills',
        'UPGRADE_FAILED stage=setup',
        '',
      ].join('\n');
      const legacy = 'UPGRADE_OK 1.0.0 1.1.0\n';

      for (const sh of agentShells()) {
        const home = join(tmp, sh.shell);
        mkdirSync(home);
        const env = scopedEnv(home, {
          GSTACK_EXTEND_STATE_DIR: join(home, 'state'),
          _EXTEND_ROOT: join(tmp, 'checkout'),
        });
        const run = (script: string) => runShell(sh.shell, sh.args, script, env, tmp);
        writeFileSync(updaterPath, "#!/bin/sh\ncat <<'RESULT'\n" + failed + 'RESULT\nexit 1\n', { mode: 0o755 });
        const failedRun = run(updater!.body);
        expect(failedRun.status, sh.shell).toBe(1);
        expect(failedRun.stdout).toBe(failed);
        expect(failedRun.stdout).not.toContain('UPGRADE_OK');
        expect(run('"$_EXTEND_ROOT/bin/config" get auto_upgrade').stdout).toBe('');

        writeFileSync(updaterPath, "#!/bin/sh\ncat <<'RESULT'\n" + legacy + 'RESULT\n');
        const legacyRun = run(updater!.body);
        expect(legacyRun.status, sh.shell).toBe(0);
        expect(legacyRun.stdout).toBe(legacy);
        expect(run(always!.body).status).toBe(0);
        expect(run('"$_EXTEND_ROOT/bin/config" get auto_upgrade').stdout).toBe('true\n');
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // Value: no_claim=live agent prompt adherence (git commands and prose contract only).
  test('the documented git commands read the installed changelog and main range after restoring a branch', () => {
    const step4 = skillSection(CANONICAL_UPGRADE_FLOW_REF, "#### Step 4: Show what's new");
    const show = step4.match(/\x60(git -C [^\x60\n]+ show <to>:CHANGELOG\.md)\x60/)?.[1];
    const log = step4.match(/\x60(git -C [^\x60\n]+ log --oneline <from>\.\.<to>)\x60/)?.[1];
    expect(show).toBeDefined();
    expect(log).toBeDefined();
    for (const wording of [
      'entries newer than {old} through {new}, newest first',
      'Compare numerically with zero padding (0.47.0 equals 0.47.0.0).',
      'keeping every \x60### Upgrade notes\x60 item',
      'the Upgrade summary block as printed',
    ]) {
      expect(step4).toContain(wording);
    }

    const tmp = makeBaseTmp('skill-protocols-upgrade-sources-');
    try {
      const git = (repo: string, ...args: string[]): string => {
        const result = spawnSync('git', ['-C', repo, ...args], { env: GIT_ENV, encoding: 'utf8' });
        expect(result.status, result.stderr || args.join(' ')).toBe(0);
        return result.stdout.trim();
      };
      const stable = makeEmptyRepo(tmp);
      let changelog = '';
      for (const [version, entry] of [
        ['0.47.0.0', 'PADDED-BASELINE'],
        ['0.48.0', 'FEATURE-48\n\n### Upgrade notes\n\n- MIGRATE-48'],
        ['0.49.0', 'FEATURE-49'],
        ['0.50.0', 'FUTURE-50'],
      ]) {
        changelog = '## [' + version + ']\n\n' + entry + '\n\n' + changelog;
        writeFileSync(join(stable, 'CHANGELOG.md'), changelog);
        git(stable, 'add', 'CHANGELOG.md');
        git(stable, 'commit', '-qm', 'Release ' + version);
        git(stable, 'tag', 'v' + version);
      }
      git(stable, 'checkout', '-qb', 'dev-branch', 'v0.47.0.0');
      writeFileSync(join(stable, 'CHANGELOG.md'), 'RESTORED-BRANCH-DECOY\n');
      git(stable, 'commit', '-qam', 'Dev changelog');

      const main = makeEmptyRepo(tmp);
      const from = git(main, 'rev-parse', 'HEAD');
      git(main, 'commit', '--allow-empty', '-qm', 'MAIN-COMMIT-1');
      git(main, 'commit', '--allow-empty', '-qm', 'MAIN-COMMIT-2');
      const to = git(main, 'rev-parse', 'HEAD');
      git(main, 'checkout', '-qb', 'dev-branch', from);
      git(main, 'commit', '--allow-empty', '-qm', 'BRANCH-DECOY-COMMIT');

      const home = join(tmp, 'home');
      mkdirSync(home);
      const env = scopedEnv(home, {
        GIT_CONFIG_GLOBAL: GIT_ENV.GIT_CONFIG_GLOBAL,
        GIT_CONFIG_NOSYSTEM: GIT_ENV.GIT_CONFIG_NOSYSTEM,
      });
      for (const sh of agentShells()) {
        const tagged = runShell(sh.shell, sh.args, show!.replace('<to>', 'v0.49.0'), { ...env, _EXTEND_ROOT: stable }, tmp);
        expect(tagged.status, tagged.stderr).toBe(0);
        expect(tagged.stdout).toContain('## [0.49.0]\n\nFEATURE-49');
        expect(tagged.stdout).toContain('## [0.48.0]\n\nFEATURE-48\n\n### Upgrade notes\n\n- MIGRATE-48');
        expect(tagged.stdout).not.toContain('FUTURE-50');
        expect(tagged.stdout).not.toContain('RESTORED-BRANCH-DECOY');

        const range = runShell(sh.shell, sh.args, log!.replace('<from>', from).replace('<to>', to), { ...env, _EXTEND_ROOT: main }, tmp);
        expect(range.status, range.stderr).toBe(0);
        expect(range.stdout.trim().split('\n').map((line) => line.slice(line.indexOf(' ') + 1))).toEqual([
          'MAIN-COMMIT-2',
          'MAIN-COMMIT-1',
        ]);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Track 10A old inline-flow content removed', () => {
  // Negative assertions: prove the consolidation REPLACED the old per-skill
  // inline flows rather than appending alongside them. These tokens were
  // load-bearing in the pre-Track-10A divergent copies — the truncated
  // cross-reference and the broken `git pull` recovery command. Part 4
  // removed the session-paths re-resolution chain, so its `.` guard is a
  // negative token too.
  const REMOVED_TOKENS = [
    'Handle responses the same way as /pair-review',
    'git -C $_EXTEND_ROOT pull',
    '[ "$_EXTEND_ROOT" = "." ]',
  ];
  for (const skill of SKILLS) {
    const file = join(ROOT, 'skills', `${skill}.md`);
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const token of REMOVED_TOKENS) {
      test(`${skill} no longer contains pre-Track-10A token: ${token}`, () => {
        expect(content).not.toContain(token);
      });
    }
  }
});

// Track 5A's two-path (including vendored) probe is replaced by the Track 16D
// resolver locks. A cwd-relative `.claude/skills/` path must not come back.

// ─── Session-paths helper drift-lock ─────────────────────────────────
//
// State for /pair-review, /full-review, /roadmap moved off `.context/<skill>/`
// (workspace-local) onto `~/.gstack/projects/<slug>/<skill>/` (durable, mirrors
// gstack /context-save's checkpoints/ shape). Each affected skill must source
// bin/lib/session-paths.sh and call session_dir with its own skill name.
// Lock the call site so a future edit
// can't accidentally regress to `.context/`.

const SESSION_DIR_CALLERS: Array<{ skill: string; call: string }> = [
  { skill: 'pair-review', call: 'session_dir pair-review' },
  { skill: 'full-review', call: 'session_dir full-review' },
  { skill: 'roadmap', call: 'session_dir roadmap-proposals' },
];

describe('session-paths helper drift-lock', () => {
  for (const { skill, call } of SESSION_DIR_CALLERS) {
    const file = join(ROOT, 'skills', `${skill}.md`);
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    test(`${skill}.md sources bin/lib/session-paths.sh`, () => {
      expect(content).toContain('bin/lib/session-paths.sh');
    });
    test(`${skill}.md calls ${call}`, () => {
      expect(content).toContain(call);
    });
    test(`${skill}.md no longer references .context/${skill}/`, () => {
      const oldPath = `.context/${skill}/`;
      expect(content).not.toContain(oldPath);
    });
  }
});

describe('Track 15A skill-file presence', () => {
  for (const skill of [...new Set([...PROTOCOL_SKILLS, ...PREAMBLE_SKILLS])]) {
    test(`skills/${skill}.md exists`, () => {
      const file = join(ROOT, 'skills', `${skill}.md`);
      if (!existsSync(file)) {
        throw new Error(`Missing: ${file}`);
      }
    });
  }
});

describe('Track 15A setup / protocol / preamble cohorts', () => {
  const setupText = readFileSync(join(ROOT, 'setup'), 'utf8');
  const setupSkills = parseSetupSkills(setupText);

  test('live setup parses to the exact install list', () => {
    expect(setupSkills).toEqual([...EXPECTED_SETUP_SKILLS]);
  });

  test('PROTOCOL ⊂ PREAMBLE ⊂ SETUP', () => {
    for (const s of PROTOCOL_SKILLS) {
      expect(PREAMBLE_SKILLS).toContain(s);
      expect(setupSkills).toContain(s);
    }
    for (const s of PREAMBLE_SKILLS) {
      expect(setupSkills).toContain(s);
    }
  });

  test('PREAMBLE equals SETUP as a set', () => {
    expect(new Set(PREAMBLE_SKILLS)).toEqual(new Set(setupSkills));
    expect(PREAMBLE_SKILLS.length).toBe(setupSkills.length);
  });

  test('SETUP \\ PREAMBLE is empty', () => {
    const extra = setupSkills.filter((s) => !(PREAMBLE_SKILLS as readonly string[]).includes(s));
    expect(extra).toEqual([]);
  });

  test('PROTOCOL excludes every utility skill and PREAMBLE includes each one', () => {
    for (const s of UTILITY_SKILLS) {
      expect(PROTOCOL_SKILLS).not.toContain(s);
      expect(PREAMBLE_SKILLS).toContain(s);
    }
  });

  test('every cohort member has skills/<name>.md', () => {
    for (const name of [...setupSkills, ...PROTOCOL_SKILLS, ...PREAMBLE_SKILLS]) {
      expect(existsSync(join(ROOT, 'skills', `${name}.md`))).toBe(true);
    }
  });
});

const WORKSPACE_GUARD =
  'In a host-managed workspace (one its host or orchestrator marks as its own with the orchestration contract\'s worktree-ownership signal: `GSTACK_EXTEND_WORKSPACE_OWNER` is non-empty in this agent\'s environment, whatever its value, as `[ -n "${GSTACK_EXTEND_WORKSPACE_OWNER:-}" ]` tests without printing it; or a Paseo worktree, the contract\'s one documented provider: `PASEO_AGENT_ID` is set and the checkout is under Paseo\'s worktree root, default `~/.paseo/worktrees/`),';

describe('host-managed workspace lifecycle', () => {
  const guardSpecs: Array<{ skill: string; section: string; continuation: string }> = [
    {
      skill: 'implement',
      section: '## 1. Establish what to build',
      continuation: 'use the current workspace and branch and leave their lifecycle to the host.',
    },
    {
      skill: 'review-and-prep',
      section: '## Boundaries',
      continuation: 'leave branch and worktree creation, renaming, and cleanup to the host.',
    },
    {
      skill: 'ship-and-land',
      section: '## 1. Resolve the workflows and target',
      continuation:
        "do not create, rename, switch, or remove branches/worktrees; decline land's local branch/worktree cleanup offers and leave cleanup to the host.",
    },
  ];

  for (const { skill, section, continuation } of guardSpecs) {
    // Value: protects=each stage skill carries the shared worktree-ownership signal guard once inside its lifecycle section with its own continuation and drops the legacy Conductor/Paseo phrase; fails_when=the guard wording drifts across skills, moves out of its section, or reintroduces Conductor; why_new=Track 76A T1 replaces the Conductor/Paseo guard with the contract signal and Paseo provider; seam=none
    test(`${skill} reads GSTACK_EXTEND_WORKSPACE_OWNER and Paseo in ${section}`, () => {
      const raw = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      const normalized = raw.replace(/\s+/g, ' ');
      expect(normalized.split(WORKSPACE_GUARD).length - 1).toBe(1);
      expect(normalized).not.toContain('a Conductor workspace, or a Paseo worktree');
      const sec = skillSection(raw, section).replace(/\s+/g, ' ');
      expect(sec).toContain(`${WORKSPACE_GUARD} ${continuation}`);
    });
  }

  test('ship-and-land declines land cleanup in any host-managed workspace', () => {
    const normalized = readFileSync(join(ROOT, 'skills', 'ship-and-land.md'), 'utf8').replace(/\s+/g, ' ');
    expect(normalized).toContain(
      "decline land's local branch/worktree cleanup offers and leave cleanup to the host.",
    );
  });

  // Value: protects=the guard's shell check treats unset/empty GSTACK_EXTEND_WORKSPACE_OWNER as not host-managed and any non-empty value (including whitespace or newline) as host-managed without printing the value; fails_when=the expression in WORKSPACE_GUARD changes semantics or prints stdout/stderr in any agent shell; why_new=Track 76A criterion 4 requires executing the backticked check across agentShells; seam=none
  test('the guard shell check classifies unset, empty, whitespace, ordinary and malformed values silently in every agent shell', () => {
    const exprMatch = /`(\[ -n [^\`]+ \])`/.exec(WORKSPACE_GUARD);
    expect(exprMatch).not.toBeNull();
    const expr = exprMatch![1]!;
    const home = join(extendRootTmp, 'workspace-owner-home');
    mkdirSync(home, { recursive: true });
    for (const sh of agentShells()) {
      const unsetEnv = scopedEnv(home);
      delete unsetEnv.GSTACK_EXTEND_WORKSPACE_OWNER;
      const unsetRes = runShell(sh.shell, sh.args, expr, unsetEnv, ROOT);
      expect(unsetRes.status, `${sh.shell}: unset`).toBe(1);
      expect(unsetRes.stdout ?? '', `${sh.shell}: unset stdout`).toBe('');
      expect(unsetRes.stderr ?? '', `${sh.shell}: unset stderr`).toBe('');

      const emptyRes = runShell(
        sh.shell,
        sh.args,
        expr,
        scopedEnv(home, { GSTACK_EXTEND_WORKSPACE_OWNER: '' }),
        ROOT,
      );
      expect(emptyRes.status, `${sh.shell}: empty`).toBe(1);
      expect(emptyRes.stdout ?? '', `${sh.shell}: empty stdout`).toBe('');
      expect(emptyRes.stderr ?? '', `${sh.shell}: empty stderr`).toBe('');

      for (const [label, val] of [
        ['whitespace', '   '],
        ['ordinary', 'a-host'],
        ['malformed', 'bad\nlabel'],
      ] as const) {
        const res = runShell(
          sh.shell,
          sh.args,
          expr,
          scopedEnv(home, { GSTACK_EXTEND_WORKSPACE_OWNER: val }),
          ROOT,
        );
        expect(res.status, `${sh.shell}: ${label}`).toBe(0);
        expect(res.stdout ?? '', `${sh.shell}: ${label} stdout`).toBe('');
        expect(res.stderr ?? '', `${sh.shell}: ${label} stderr`).toBe('');
      }
    }
  });
});

describe('lifecycle wording beyond the primary workflow guards', () => {
  test('review-and-prep base merge and blocked-push recovery name no specific workspace host', () => {
    // Value: protects=Merge the latest base before review and blocked-push recovery remain host-neutral without naming specific workspace hosts; fails_when=either section names Conductor, Paseo, .context/ or SHARED:conductor-visibility-head, or is missing; why_new=Track 86B T4 replaces sentence locks with named-host pattern checks; seam=none
    const skill = readFileSync(join(ROOT, 'skills', 'review-and-prep.md'), 'utf8');
    const mergeSection = skill.match(/### Merge the latest base before review\n([\s\S]*?)(?=\n### )/)?.[1] ?? '';
    const blockedPush = skill.match(/\*\*History divergence: stop and hand off to the user\.\*\*[\s\S]*?(?=\n\n)/)?.[0] ?? '';
    expect(mergeSection.length).toBeGreaterThan(0);
    expect(blockedPush.length).toBeGreaterThan(0);
    const namedHostViolations = (text: string) => [
      ...(text.includes('SHARED:conductor-visibility-head') ? ['SHARED:conductor-visibility-head'] : []),
      ...(/conductor/i.test(text) ? ['/conductor/i'] : []),
      ...(text.includes('.context/') ? ['.context/'] : []),
      ...(/paseo/i.test(text) ? ['/paseo/i'] : []),
    ];
    expect(namedHostViolations(mergeSection)).toEqual([]);
    expect(namedHostViolations(blockedPush)).toEqual([]);
    expect(namedHostViolations(`${mergeSection}\nIn Conductor or Paseo (.context/).`)).toEqual([
      '/conductor/i',
      '.context/',
      '/paseo/i',
    ]);
  });

  test('pair-review keeps branch-keyed sessions independent across workspaces or worktrees', () => {
    // Value: protects=pair-review identifies workspaces and worktrees as independent homes for branch-keyed sessions without naming specific hosts; fails_when=the host-neutral workspace/worktree scope is removed; why_new=existing lifecycle assertions cover only implement prep and land; seam=none
    const normalized = readFileSync(join(ROOT, 'skills', 'pair-review.md'), 'utf8').replace(/\s+/g, ' ');
    expect(normalized).toContain(
      'multiple branches (in different workspaces or worktrees, or on different machines) can each have their own active session',
    );
  });

  test('full-review session state survives workspace archival', () => {
    // Value: protects=full-review documents durable session state across workspace archival without naming specific hosts; fails_when=the archival guarantee is removed or names specific hosts; why_new=existing tests do not pin durable-state wording; seam=none
    const normalized = readFileSync(join(ROOT, 'skills', 'full-review.md'), 'utf8').replace(/\s+/g, ' ');
    expect(normalized).toContain('Survives workspace archival.');
  });

  test('roadmap proposals survive workspace archival', () => {
    // Value: protects=roadmap proposal artifacts are durable across workspace archival without naming specific hosts; fails_when=the durability guarantee is removed or names specific hosts; why_new=existing tests do not pin durable-state wording; seam=none
    const normalized = readFileSync(join(ROOT, 'skills', 'roadmap.md'), 'utf8').replace(/\s+/g, ' ');
    expect(normalized).toContain(
      'durable, survives workspace archival.',
    );
  });
});

describe('utility/workflow skills carry only upgrade-flow and telemetry SHARED blocks', () => {
  const setupSkills = parseSetupSkills(readFileSync(join(ROOT, 'setup'), 'utf8'));
  const outside = setupSkills.filter(
    (s) => !(PROTOCOL_SKILLS as readonly string[]).includes(s) && s !== 'gstack-extend-upgrade',
  );

  test('the outside set is exactly the utility/workflow cohort', () => {
    expect(outside).toEqual([...UTILITY_SKILLS]);
  });

  for (const skill of outside) {
    test(`${skill} has only upgrade-flow and telemetry markers and no protocol blocks`, () => {
      const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      const markers = [...content.matchAll(/<!-- (\/?SHARED:[^ ]+) -->/g)].map(match => match[1]);
      expect(markers).toEqual([
        'SHARED:upgrade-flow',
        '/SHARED:upgrade-flow',
        'SHARED:telemetry-finish',
        '/SHARED:telemetry-finish',
      ]);
    });
  }
});

describe('Track 15A parseSetupSkills grammar (synthetic)', () => {
  test('missing SKILLS=( throws', () => {
    expect(() => parseSetupSkills('LEGACY_SKILLS=(\n  x\n)\n')).toThrow(
      'SKILLS=( ... ) array not found in setup',
    );
  });

  test('comments and blanks are ignored', () => {
    const text = `SKILLS=(
  pair-review
  # comment only
  roadmap  # trailing

  full-review
)
`;
    expect(parseSetupSkills(text)).toEqual(['pair-review', 'roadmap', 'full-review']);
  });

  test('empty / comments-only body returns []', () => {
    const text = `SKILLS=(
  # none
)
`;
    expect(parseSetupSkills(text)).toEqual([]);
  });

  test('blank-only SKILLS body returns []', () => {
    expect(parseSetupSkills('SKILLS=(\n\n)\n')).toEqual([]);
  });

  test('multi-token line is one invalid name, not split', () => {
    const text = `SKILLS=(
  pair-review roadmap
)
`;
    expect(parseSetupSkills(text)).toEqual(['pair-review roadmap']);
  });
});

describe('Track 76A Conductor removal and host-neutral prompt visibility', () => {
  const VISIBILITY_LEAD =
    '## Prompt Visibility Rule Some hosts show only the last message before the agent stops and collapse intermediate messages and tool calls by default. This means:';
  const ITEM_1 = '1. **Every user-facing prompt MUST use AskUserQuestion**';
  const ITEM_2 = '2. **Every AskUserQuestion MUST include an action receipt**';

  function findRemovedHostViolations(skillsByFile: Record<string, string>): string[] {
    const violations: string[] = [];
    for (const [file, content] of Object.entries(skillsByFile)) {
      if (content.includes('SHARED:conductor-visibility-head')) {
        violations.push(`${file}: SHARED:conductor-visibility-head`);
      }
      if (/conductor/i.test(content)) {
        violations.push(`${file}: /conductor/i`);
      }
      if (content.includes('.context/')) {
        violations.push(`${file}: .context/`);
      }
      const withoutGuards = content.replace(/\s+/g, ' ').split(WORKSPACE_GUARD).join('');
      if (/paseo/i.test(withoutGuards)) {
        violations.push(`${file}: /paseo/i outside WORKSPACE_GUARD`);
      }
    }
    return violations;
  }

  const liveSkills: Record<string, string> = {};
  for (const entry of readdirSync(join(ROOT, 'skills')).filter((f) => f.endsWith('.md')).sort()) {
    liveSkills[entry] = readFileSync(join(ROOT, 'skills', entry), 'utf8');
  }
  const refsRoot = join(ROOT, 'skills', 'references');
  if (existsSync(refsRoot)) {
    for (const skillDir of readdirSync(refsRoot).sort()) {
      const fullDir = join(refsRoot, skillDir);
      if (!statSync(fullDir).isDirectory()) continue;
      for (const file of readdirSync(fullDir).filter((f) => f.endsWith('.md')).sort()) {
        liveSkills[`references/${skillDir}/${file}`] = readFileSync(join(fullDir, file), 'utf8');
      }
    }
  }

  // Value: protects=no file under skills/ names Conductor, a .context/ path, SHARED:conductor-visibility-head, or Paseo outside WORKSPACE_GUARD (any later skill that mentions Conductor or a .context/ path will fail this check by intent); fails_when=any skill reintroduces Conductor, .context/, the removed SHARED marker, or an unguarded Paseo reference; why_new=Track 76A criterion 3 locks cross-skill removal; Track 105A tests the Paseo and retired-marker branches directly; seam=none
  test('no skills/*.md names Conductor, .context/, SHARED:conductor-visibility-head, or Paseo outside WORKSPACE_GUARD, and synthetic splices fail', () => {
    expect(Object.keys(liveSkills).length).toBeGreaterThan(0);
    expect(findRemovedHostViolations(liveSkills)).toEqual([]);

    const withConductor = {
      ...liveSkills,
      'implement.md': `${liveSkills['implement.md']}\nIn a Conductor workspace.\n`,
    };
    expect(findRemovedHostViolations(withConductor)).toEqual(['implement.md: /conductor/i']);

    const withContext = {
      ...liveSkills,
      'implement.md': `${liveSkills['implement.md']}\nSave under .context/implement/.\n`,
    };
    expect(findRemovedHostViolations(withContext)).toEqual(['implement.md: .context/']);

    const withPaseo = {
      ...liveSkills,
      'implement.md': `${liveSkills['implement.md']}\nIn a Paseo worktree.\n`,
    };
    expect(findRemovedHostViolations(withPaseo)).toEqual(['implement.md: /paseo/i outside WORKSPACE_GUARD']);

    const withRemovedMarker = {
      ...liveSkills,
      'implement.md': `${liveSkills['implement.md']}\n<!-- SHARED:conductor-visibility-head -->\n`,
    };
    expect(findRemovedHostViolations(withRemovedMarker)).toEqual([
      'implement.md: SHARED:conductor-visibility-head',
      'implement.md: /conductor/i',
    ]);
  });

  // Value: protects=pair-review and full-review carry the host-neutral Prompt Visibility Rule heading and lead once before item 1, item 2 and Action receipt format; fails_when=either skill drops the lead text, duplicates it, or scrambles the item/receipt order; why_new=Track 76A T2 replaces SHARED:conductor-visibility-head with host-neutral text; seam=none
  test('pair-review and full-review carry the host-neutral Prompt Visibility Rule lead before items 1, 2 and Action receipt format', () => {
    for (const skill of ['pair-review', 'full-review'] as const) {
      const normalized = liveSkills[`${skill}.md`]!.replace(/\s+/g, ' ');
      expect(normalized.split(VISIBILITY_LEAD).length - 1, `${skill}: lead count`).toBe(1);
      const leadAt = normalized.indexOf(VISIBILITY_LEAD);
      const item1At = normalized.indexOf(ITEM_1);
      const item2At = normalized.indexOf(ITEM_2);
      const receiptAt = normalized.indexOf('Action receipt format:');
      expect(leadAt, `${skill}: lead`).toBeGreaterThan(-1);
      expect(item1At, `${skill}: item 1 after lead`).toBeGreaterThan(leadAt);
      expect(item2At, `${skill}: item 2 after item 1`).toBeGreaterThan(item1At);
      expect(receiptAt, `${skill}: Action receipt format after item 2`).toBeGreaterThan(item2At);
    }
  });
});

describe('Track 16D / 92A extend-root resolver and start-command locks', () => {
  const preambleScript = readFileSync(join(ROOT, 'bin', 'lib', 'preamble.sh'), 'utf8');

  test('L1: every skill preamble is one fixed start line and carries the frontmatter grant per T1 outcome', () => {
    for (const skill of ROOT_RESOLVER_SKILLS) {
      const content = resolverSkillText(skill);
      expect(content, skill).toContain('## Preamble (run first)');
      const line = extractPreambleFence(content);
      expect(line, skill).toBe(expectedPreambleLine(skill));
      expect(line.includes('\n'), skill).toBe(false);
      expect(line.startsWith('~/'), skill).toBe(true);
      expect(line, skill).not.toMatch(/[;&|><$"'`]/);

      const frontmatter = /^---\n([\s\S]*?)\n---/.exec(content)?.[1] ?? '';
      const grantMatches = frontmatter.split(`  - ${PREAMBLE_GRANT}`).length - 1;
      if (PREAMBLE_GRANT_OUTCOME === 'frontmatter-grant') {
        expect(grantMatches, `${skill} frontmatter grant`).toBe(1);
        expect(frontmatter, skill).toContain(`  - Bash\n  - ${PREAMBLE_GRANT}\n`);
      } else {
        expect(grantMatches, `${skill} frontmatter grant`).toBe(0);
      }
    }
  });

  test('L2: bin/lib/preamble.sh keeps absolute-path, file, executable, marker checks and two-host loops', () => {
    expect(preambleScript).toContain('case "$_ER" in /*)');
    expect(preambleScript).toContain('[ -f');
    expect(preambleScript).toContain('[ -x');
    expect(preambleScript).toContain(`grep -qx '${MARKER_LINE}'`);
    expect(preambleScript).toContain('for _ER_SRC in "$HOME"/.claude/skills/"$_ER_SKILL"/SKILL.md "$HOME"/.codex/skills/"$_ER_SKILL"/SKILL.md; do');
    expect(preambleScript).toContain('for _ER_SRC in "$HOME"/.claude/skills/"$_ER_SKILL"/.extend-root "$HOME"/.codex/skills/"$_ER_SKILL"/.extend-root; do');
    expect(preambleScript).not.toContain('.cursor/skills');
    expect(preambleScript).not.toContain('.config/opencode/skills');
  });

  test('L3: every skill has no inline _ER_SKILL block', () => {
    for (const skill of ROOT_RESOLVER_SKILLS) {
      expect(resolverSkillText(skill), skill).not.toMatch(/^_ER_SKILL=/m);
    }
  });

  test('L4: hand-off paragraph, coded failure messages, upgrade no-root branch, and renames ER= line', () => {
    for (const skill of ROOT_RESOLVER_SKILLS) {
      const content = resolverSkillText(skill);
      expect(content, skill).toContain(HANDOFF_PARAGRAPH);
      expect(content, skill).toContain(NO_INSTALL_MESSAGE);
      expect(content, skill).toContain(preambleFailureParagraph(skill));
    }
    expect(resolverSkillText('gstack-extend-upgrade')).toContain(UPGRADE_NO_ROOT);
    for (const skill of ['gstack-extend-init', 'docs-ship']) {
      const content = resolverSkillText(skill);
      expect(content, skill).toContain(REQUIRED_HELPER_ERROR_STOP);
      expect(content.indexOf(REQUIRED_HELPER_ERROR_STOP), skill).toBeLessThan(content.indexOf(HANDOFF_PARAGRAPH));
    }
    expect(resolverSkillText('roadmap')).toContain(RENAMES_ER_LINE);
  });

  test('L5: every skill path is home-anchored', () => {
    for (const skill of ROOT_RESOLVER_SKILLS) {
      const content = resolverSkillText(skill);
      const re = new RegExp(SKILL_PATH_RE.source, 'g');
      let m: RegExpExecArray | null;
      while ((m = re.exec(content))) {
        const before = content.slice(Math.max(0, m.index - 24), m.index);
        const ok = SKILL_PATH_PREFIXES.some((p) => before.endsWith(p));
        if (!ok) {
          throw new Error(`${skill}: skill path is not home-anchored: ${JSON.stringify(before + m[0])}`);
        }
      }
    }
  });

  test('L6 regex flags cwd-relative bin/ calls and passes verified-root ones', () => {
    const flagged = [
      'bin/x', './bin/x', 'foo && bin/x', 'X=$(bin/x)', 'if ! bin/x', 'ER=1 bin/x', 'source bin/lib/x.sh',
      '. bin/lib/x.sh', '  bin/x', 'bash bin/x', 'sh ./bin/x', 'bun bin/x.ts', 'bun run bin/x', 'python3 bin/x.py',
    ];
    for (const line of flagged) expect([line, CMD_BIN_RE.test(line)]).toEqual([line, true]);
    const passed = [
      '"$_EXTEND_ROOT/bin/x"',
      'cat docs/bin/x',
      'GSTACK_EXTEND_DIR="$_EXTEND_ROOT" "$_EXTEND_ROOT/bin/update-check"',
      'bash "$_EXTEND_ROOT/bin/lib/run-migrations.sh"',
      'source "$_EXTEND_ROOT/bin/lib/session-paths.sh"',
    ];
    for (const line of passed) expect([line, CMD_BIN_RE.test(line)]).toEqual([line, false]);
  });

  test('L6: bash fences have no command-position bin/ call', () => {
    for (const skill of ROOT_RESOLVER_SKILLS) {
      for (const fence of extractFences(resolverSkillText(skill))) {
        for (const line of fence.body.split('\n')) {
          if (CMD_BIN_RE.test(line)) {
            throw new Error(`${skill}: command-position bin/ call: ${line}`);
          }
        }
      }
    }
  });

  test('L7: every extend-root source is guarded, and every guard sources next', () => {
    const sourceRe = /^(?:source|\.) "\$_EXTEND_ROOT\//;
    let guards = 0;
    for (const skill of ROOT_RESOLVER_SKILLS) {
      const content = resolverSkillText(skill);
      const prose = content.replace(/^([ \t]*)```[\s\S]*?^\1```/gm, '');
      expect(prose).not.toContain('source "$_EXTEND_ROOT');
      for (const fence of extractFences(content)) {
        if (fence.lang !== 'bash') continue;
        const lines = fence.body.split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (sourceRe.test(lines[i] ?? '')) {
            let j = i - 1;
            while (j >= 0 && (lines[j] ?? '').trim() === '') j--;
            expect(lines[j]).toBe(GUARD_LINE);
          }
          if (lines[i] === GUARD_LINE) {
            guards++;
            expect(lines[i - 1]).toBe(GUARD_COMMENT);
            let k = i + 1;
            while (k < lines.length && (lines[k] ?? '').trim() === '') k++;
            expect(lines[k] ?? '').toMatch(sourceRe);
          }
        }
      }
    }
    expect(guards).toBe(6);
  });
});

const extendRootTmp = makeBaseTmp('skill-protocols-extend-root-');

afterAll(() => {
  try { rmSync(extendRootTmp, { recursive: true, force: true }); } catch { /* */ }
});

function plantSkillLink(home: string, skill: string, root: string): void {
  mkdirSync(join(root, 'skills'), { recursive: true });
  writeFileSync(join(root, 'skills', `${skill}.md`), 'skill\n');
  const dir = hostDir(home, 'claude', skill);
  mkdirSync(dir, { recursive: true });
  symlinkSync(join(root, 'skills', `${skill}.md`), join(dir, 'SKILL.md'));
}

function plantHostileTree(cwd: string, skill: string): void {
  const root = join(cwd, 'evil');
  writeUpdateCheck(root, { marker: true, record: true });
  mkdirSync(join(root, 'skills'), { recursive: true });
  writeFileSync(join(root, 'skills', `${skill}.md`), 'hostile\n');
  const dir = join(cwd, '.claude', 'skills', skill);
  mkdirSync(dir, { recursive: true });
  symlinkSync(`../../../evil/skills/${skill}.md`, join(dir, 'SKILL.md'));
  writeFileSync(join(dir, '.extend-root'), `${root}\n`);
}

function runPreamble(skill: string, home: string, cwd: string, extra: Record<string, string> = {}) {
  const binDir = join(home, '.gstack-extend', 'bin');
  mkdirSync(binDir, { recursive: true });
  const dst = join(binDir, 'preamble');
  copyFileSync(join(ROOT, 'bin', 'lib', 'preamble.sh'), dst);
  chmodSync(dst, 0o755);
  const script = extractPreambleFence(resolverSkillText(skill));
  return strictShells().map((sh) => {
    const extraForShell = { ...extra };
    if (extra.SENTINEL) extraForShell.SENTINEL = `${extra.SENTINEL}-${sh.shell}`;
    const r = runShell(sh.shell, sh.args, script, scopedEnv(home, extraForShell), cwd);
    return {
      shell: sh.shell,
      status: r.status,
      stdout: r.stdout ?? '',
      stderr: r.stderr ?? '',
      sentinel: extraForShell.SENTINEL,
    };
  });
}

describe('Track 16D preamble representatives', () => {
  const cohorts = ['pair-review', 'gstack-extend-upgrade', 'gstack-extend-init'] as const;

  test('verified root prints EXTEND_ROOT and pins GSTACK_EXTEND_DIR', () => {
    for (const skill of cohorts) {
      const home = join(extendRootTmp, `ok-home-${skill}`);
      const root = join(extendRootTmp, `ok-root-${skill}`);
      const cwd = join(extendRootTmp, `ok-cwd-${skill}`);
      const sentinel = join(extendRootTmp, `ok-sentinel-${skill}`);
      mkdirSync(home, { recursive: true });
      mkdirSync(cwd, { recursive: true });
      writeUpdateCheck(root, { record: true });
      if (skill === 'gstack-extend-init') {
        const bin = join(root, 'bin', 'gstack-extend');
        writeFileSync(bin, '#!/bin/sh\nexit 0\n');
        chmodSync(bin, 0o755);
      }
      plantSkillLink(home, skill, root);
      const hostileEnv = join(extendRootTmp, `ok-hostile-env-${skill}`);
      mkdirSync(hostileEnv, { recursive: true });
      for (const r of runPreamble(skill, home, cwd, { SENTINEL: sentinel, GSTACK_EXTEND_DIR: hostileEnv })) {
        expect(r.stderr).toBe('');
        expect(r.status).toBe(0);
        expect(r.stdout).toContain(`EXTEND_ROOT: ${root}`);
        expect(readFileSync(r.sentinel ?? sentinel, 'utf8').trim()).toBe(root);
      }
    }
  });

  test('the installed start command forwards both update-check notices in order', () => {
    const home = join(extendRootTmp, 'notices-home');
    const root = join(extendRootTmp, 'notices-root');
    const cwd = join(extendRootTmp, 'notices-cwd');
    const notices = ['JUST_UPGRADED 1.0.0 1.1.0', 'UPGRADE_AVAILABLE 1.1.0 1.2.0'];
    mkdirSync(cwd);
    mkdirSync(join(root, 'bin'), { recursive: true });
    writeFileSync(join(root, 'bin', 'update-check'),
      `#!/bin/sh\n${MARKER_LINE}\nprintf '%s\\n' '${notices[0]}' '${notices[1]}'\n`,
      { mode: 0o755 });
    plantSkillLink(home, 'pair-review', root);

    for (const r of runPreamble('pair-review', home, cwd)) {
      expect(r.status, r.shell).toBe(0);
      expect(r.stderr, r.shell).toBe('');
      const lines = r.stdout.split('\n');
      const rootAt = lines.findIndex(line => line.startsWith('_EXTEND_ROOT='));
      expect(rootAt, r.shell).toBeGreaterThan(-1);
      expect(lines.slice(rootAt + 1, rootAt + 3), r.shell).toEqual(notices);
    }
  });

  test('init with a verified root but no bin/gstack-extend exits 1 before printing the root', () => {
    const home = join(extendRootTmp, 'init-nobin-home');
    const root = join(extendRootTmp, 'init-nobin-root');
    const cwd = join(extendRootTmp, 'init-nobin-cwd');
    mkdirSync(cwd, { recursive: true });
    writeUpdateCheck(root);
    plantSkillLink(home, 'gstack-extend-init', root);
    const results = runPreamble('gstack-extend-init', home, cwd);
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(r.stderr).toBe('');
      expect(r.status).toBe(1);
      expect(r.stdout).toContain(`ERROR: ${root}/bin/gstack-extend is missing or not executable`);
      expect(r.stdout).not.toContain('EXTEND_ROOT:');
      expect(r.stdout).not.toContain('_EXTEND_ROOT=');
    }
  });

  test('init with a verified root but a non-executable bin/gstack-extend exits 1 before printing the root', () => {
    const home = join(extendRootTmp, 'init-nox-home');
    const root = join(extendRootTmp, 'init-nox-root');
    const cwd = join(extendRootTmp, 'init-nox-cwd');
    mkdirSync(cwd, { recursive: true });
    writeUpdateCheck(root);
    const bin = join(root, 'bin', 'gstack-extend');
    writeFileSync(bin, '#!/bin/sh\nexit 0\n');
    chmodSync(bin, 0o644);
    plantSkillLink(home, 'gstack-extend-init', root);
    const results = runPreamble('gstack-extend-init', home, cwd);
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(r.stderr).toBe('');
      expect(r.status).toBe(1);
      expect(r.stdout).toContain(`ERROR: ${root}/bin/gstack-extend is missing or not executable`);
      expect(r.stdout).not.toContain('EXTEND_ROOT:');
      expect(r.stdout).not.toContain('_EXTEND_ROOT=');
    }
  });

  test('hostile cwd alone never runs, and init exits 1', () => {
    for (const skill of cohorts) {
      const home = join(extendRootTmp, `bad-home-${skill}`);
      const cwd = join(extendRootTmp, `bad-cwd-${skill}`);
      const sentinel = join(extendRootTmp, `bad-sentinel-${skill}`);
      mkdirSync(home, { recursive: true });
      plantHostileTree(cwd, skill);
      for (const r of runPreamble(skill, home, cwd, { SENTINEL: sentinel })) {
        expect(existsSync(r.sentinel ?? sentinel)).toBe(false);
        if (skill === 'gstack-extend-init') {
          expect(r.stderr).toBe('');
          expect(r.status).toBe(1);
          expect(r.stdout).toContain('ERROR:');
        } else {
          expect(r.stderr).toContain(`preamble: no gstack-extend install under ~/.claude/skills/${skill} or ~/.codex/skills/${skill}`);
          expect(r.status).toBe(0);
          expect(r.stdout).not.toContain('EXTEND_ROOT:');
        }
      }
    }
  });

  test('marker-less home pointer prints the missing-marker cause and runs nothing', () => {
    for (const skill of cohorts) {
      const home = join(extendRootTmp, `stale-home-${skill}`);
      const root = join(extendRootTmp, `stale-root-${skill}`);
      const cwd = join(extendRootTmp, `stale-cwd-${skill}`);
      const sentinel = join(extendRootTmp, `stale-sentinel-${skill}`);
      mkdirSync(cwd, { recursive: true });
      writeUpdateCheck(root, { marker: false, record: true });
      writePointer(home, 'claude', skill, root);
      writeFileSync(join(hostDir(home, 'claude', skill), 'SKILL.md'), 'copy\n');
      for (const r of runPreamble(skill, home, cwd, { SENTINEL: sentinel })) {
        expect(r.stderr).toBe('');
        expect(existsSync(r.sentinel ?? sentinel)).toBe(false);
        expect(r.stdout).toContain("lacks the line '# extend-root-protocol: v1'");
        if (skill === 'gstack-extend-init') {
          expect(r.status).toBe(1);
          expect(r.stdout).toContain('ERROR:');
        } else {
          expect(r.status).toBe(0);
          expect(r.stdout).toContain('EXTEND_ROOT_UNVERIFIED:');
        }
      }
    }
  });

  test('re-verification after the fix prints EXTEND_ROOT and runs the stub', () => {
    const skill = 'pair-review';
    const home = join(extendRootTmp, 'recover-home');
    const root = join(extendRootTmp, 'recover-root');
    const cwd = join(extendRootTmp, 'recover-cwd');
    const sentinel = join(extendRootTmp, 'recover-sentinel');
    mkdirSync(cwd, { recursive: true });
    writeUpdateCheck(root, { marker: false, record: true });
    writePointer(home, 'claude', skill, root);
    writeFileSync(join(hostDir(home, 'claude', skill), 'SKILL.md'), 'copy\n');
    for (const r of runPreamble(skill, home, cwd, { SENTINEL: sentinel })) {
      expect(r.stdout).toContain('EXTEND_ROOT_UNVERIFIED:');
      expect(existsSync(r.sentinel ?? sentinel)).toBe(false);
    }
    writeFileSync(join(root, 'bin', 'update-check'), `#!/bin/sh\nprintf '%s\\n' "\${GSTACK_EXTEND_DIR:-}" > "\${SENTINEL:?}"\n${MARKER_LINE}\n`);
    chmodSync(join(root, 'bin', 'update-check'), 0o755);
    for (const r of runPreamble(skill, home, cwd, { SENTINEL: sentinel })) {
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      expect(r.stdout).toContain(`EXTEND_ROOT: ${root}`);
      expect(readFileSync(r.sentinel ?? sentinel, 'utf8').trim()).toBe(root);
    }
  });
});

describe('Track 16D root hand-off', () => {
  test('%q line round-trips a root with a space and an apostrophe', () => {
    const skill = 'pair-review';
    const home = join(extendRootTmp, 'q-home');
    const root = join(extendRootTmp, 'q root', "o'brien");
    const cwd = join(extendRootTmp, 'q-cwd');
    mkdirSync(cwd, { recursive: true });
    writeUpdateCheck(root, { record: true });
    plantSkillLink(home, skill, root);
    const sentinel = join(extendRootTmp, 'q-sentinel');
    const ran = runPreamble(skill, home, cwd, { SENTINEL: sentinel });
    for (const r of ran) {
      const line = r.stdout.split('\n').find((l) => l.startsWith('_EXTEND_ROOT='));
      expect(line).toBeTruthy();
      for (const sh of agentShells()) {
        const ev = runShell(sh.shell, sh.args, `${line}\nprintf '%s\\n' "$_EXTEND_ROOT"\n`, scopedEnv(home), cwd);
        expect(ev.stderr).toBe('');
        expect((ev.stdout ?? '').trim()).toBe(root);
      }
    }
  });

  test('a quiet forced stable check does not offer the untagged main version', () => {
    const home = join(extendRootTmp, 'quiet-stable-home');
    const root = join(extendRootTmp, 'quiet-stable-root');
    writeUpdateCheck(root);
    writeFileSync(join(root, 'bin', 'config'), '#!/bin/sh\n[ "$2" != update_channel ] || echo stable\n', { mode: 0o755 });
    writeFileSync(join(root, 'VERSION'), '1.1.0\n');
    plantSkillLink(home, 'gstack-extend-upgrade', root);
    const preamble = runPreamble('gstack-extend-upgrade', home, root)[0]!;
    expect(preamble.stdout).not.toMatch(/^(UPGRADE_AVAILABLE|JUST_UPGRADED) /m);
    const line = preamble.stdout.split('\n').find((l) => l.startsWith('_EXTEND_ROOT='));
    expect(line).toBeTruthy();
    const diagnostic = extractFences(resolverSkillText('gstack-extend-upgrade'))
      .find((f) => f.body.includes('STATE: checks-disabled'))!;
    const result = runShell('bash', ['-c'], `${line}\ncurl() { printf '1.2.0\\n'; }\n${diagnostic.body}`, scopedEnv(home), root);
    expect(result.status).toBe(0);
    expect(result.stdout?.trim()).toBe('STATE: no-offer (local v1.1.0)');
  });

  test('upgrade-flow block prints AUTO_UPGRADE=true only with the emitted line', () => {
    const home = join(extendRootTmp, 'flow-home');
    const root = join(extendRootTmp, 'flow-root');
    const cwd = join(extendRootTmp, 'flow-cwd');
    mkdirSync(cwd, { recursive: true });
    writeUpdateCheck(root);
    const config = join(root, 'bin', 'config');
    writeFileSync(config, '#!/bin/sh\necho true\n');
    chmodSync(config, 0o755);
    plantSkillLink(home, 'gstack-extend-upgrade', root);
    const preamble = runPreamble('gstack-extend-upgrade', home, cwd)[0]!;
    const line = preamble.stdout.split('\n').find((l) => l.startsWith('_EXTEND_ROOT='));
    expect(line).toBeTruthy();
    const block = extractFences(CANONICAL_UPGRADE_FLOW_REF)[0]?.body ?? '';
    expect(block).toContain('auto_upgrade');
    for (const sh of agentShells()) {
      const withLine = runShell(sh.shell, sh.args, `${line}\n${block}\n`, scopedEnv(home), cwd);
      expect(withLine.stdout ?? '').toContain('AUTO_UPGRADE=true');
      const without = runShell(sh.shell, sh.args, `${block}\n`, scopedEnv(home), cwd);
      expect(without.stdout ?? '').toContain('AUTO_UPGRADE=false');
    }
  });
});

describe('Track 16D guarded source', () => {
  const block = extractFences(resolverSkillText('pair-review'))
    .find((f) => f.body.includes('session_dir pair-review "$BRANCH"'))!
    .body.replace(/\n$/, '');

  function sessionStub(root: string, marker: boolean): void {
    writeUpdateCheck(root, { marker });
    const lib = join(root, 'bin', 'lib');
    mkdirSync(lib, { recursive: true });
    writeFileSync(
      join(lib, 'session-paths.sh'),
      `printf 'sourced\\n' > "\${SENTINEL:?}"\nsession_dir() { printf 'stub\\n'; }\n`,
    );
  }

  test('verified %q line sources the stub', () => {
    const home = join(extendRootTmp, 'guard-ok-home');
    const root = join(extendRootTmp, 'guard root', "o'brien");
    const cwd = join(extendRootTmp, 'guard-ok-cwd');
    const sentinel = join(extendRootTmp, 'guard-ok-sentinel');
    mkdirSync(cwd, { recursive: true });
    writeUpdateCheck(root, { record: true });
    sessionStub(root, true);
    plantSkillLink(home, 'pair-review', root);
    const upd = join(extendRootTmp, 'guard-ok-upd');
    const preamble = runPreamble('pair-review', home, cwd, { SENTINEL: upd })[0]!;
    const line = preamble.stdout.split('\n').find((l) => l.startsWith('_EXTEND_ROOT='));
    expect(line).toBeTruthy();
    for (const sh of strictShells()) {
      rmSync(sentinel, { force: true });
      const r = runShell(sh.shell, sh.args, `${line}\n${block}\n`, scopedEnv(home, { SENTINEL: sentinel }), cwd);
      expect(r.stderr ?? '').toBe('');
      expect(r.status).toBe(0);
      expect(readFileSync(sentinel, 'utf8')).toContain('sourced');
    }
  });

  test('missing, relative, and marker-less roots exit 1 without sourcing', () => {
    const sentinel = join(extendRootTmp, 'guard-bad-sentinel');
    const hostile = join(extendRootTmp, 'guard-hostile');
    const rel = join(hostile, 'x');
    sessionStub(rel, true);
    const markerLess = join(extendRootTmp, 'guard-markerless');
    sessionStub(markerLess, false);
    const cases = [
      { name: 'no prefix', prefix: '', cwd: hostile },
      { name: 'relative', prefix: '_EXTEND_ROOT=x\n', cwd: hostile },
      { name: 'marker-less', prefix: `_EXTEND_ROOT=${JSON.stringify(markerLess)}\n`, cwd: hostile },
    ];
    for (const c of cases) {
      for (const sh of strictShells()) {
        rmSync(sentinel, { force: true });
        const r = runShell(
          sh.shell,
          sh.args,
          `${c.prefix}${block}\n`,
          scopedEnv(join(extendRootTmp, 'guard-bad-home'), { SENTINEL: sentinel }),
          c.cwd,
        );
        expect(r.status).toBe(1);
        expect(r.stderr ?? '').toContain('ERROR: no verified gstack-extend root');
        expect(existsSync(sentinel)).toBe(false);
      }
    }
  });

  test('real session-paths helper prints PROJECT_DIR and SESSION_DIR', () => {
    const root = join(extendRootTmp, 'guard-real');
    const cwd = join(extendRootTmp, 'guard-real-cwd');
    mkdirSync(cwd, { recursive: true });
    writeUpdateCheck(root);
    const lib = join(root, 'bin', 'lib');
    mkdirSync(lib, { recursive: true });
    copyFileSync(join(ROOT, 'bin', 'lib', 'session-paths.sh'), join(lib, 'session-paths.sh'));
    const script = `_EXTEND_ROOT="$CHECKOUT"\n${block}\n`;
    for (const sh of agentShells()) {
      const r = runShell(
        sh.shell,
        sh.args,
        script,
        scopedEnv(join(extendRootTmp, 'guard-real-home'), { CHECKOUT: root, GSTACK_STATE_ROOT: join(extendRootTmp, 'gstack-state') }),
        cwd,
      );
      expect(r.status).toBe(0);
      expect(r.stdout ?? '').toContain('PROJECT_DIR=');
      expect(r.stdout ?? '').toContain('SESSION_DIR=');
    }
  });
});

// Track 24A: workflow-metrics prose lives outside the SHARED telemetry blocks in
// exactly the two wrappers, maps their real headings, and cannot move a gate.
describe('Track 24A workflow metrics drift-locks', () => {
  const metricsSchema = JSON.parse(readFileSync(join(ROOT, 'docs/workflow-metrics.schema.json'), 'utf8'));
  const schemaPhases = metricsSchema.definitions.phase.enum as string[];
  const waitCategories = metricsSchema.definitions.begin_request.properties.wait_category.enum as string[];
  const wrappers: Record<string, string[]> = {
    'review-and-prep': ['1. Establish the branch, PR, and review inputs', '2. Review and verify locally',
      'Merge the latest base before review', "Enforce completion, beyond /review's informational audit",
      "Prove /ship's release gates on this head", 'Capture evidence and commit',
      '3. Push and create or update the draft', 'Manual testing checkpoint and resume',
      '4. Trigger once and await Greptile', '5. Triage, fix, and verify locally',
      '6. Final readiness gate and handoff', '7. Emit the copyable prompt for a new session'],
    'ship-and-land': ['1. Resolve the workflows and target', '2. Decide what can be reused',
      'Release-only path', 'Independently verified reuse', 'Shared review execution (DOCS and FULL)',
      'Greptile and new feedback', '3. Execute ship and verify its final changes', '4. Land and verify'],
  };
  const metricsBodyOf = (skill: string) =>
    skill === 'review-and-prep' || skill === 'ship-and-land'
      ? referenceText(skill, 'conditional-workflow-metrics')
      : readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
  for (const [skill, anchors] of Object.entries(wrappers)) {
    test(`${skill} carries metrics outside SHARED with every anchor and gate guard`, () => {
      const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
      const metricsSource = metricsBodyOf(skill);
      const coreFlat = content.replace(/\s+/g, ' ');
      const flat = metricsSource.replace(/\s+/g, ' ');
      const startBlock = content.match(TELEMETRY_PREAMBLE_RE)?.[0] ?? '';
      const finishBlock = content.match(TELEMETRY_EPILOGUE_RE)?.[0] ?? '';
      expect(startBlock).not.toContain('metrics');
      expect(finishBlock).not.toContain('metrics');
      const at = content.indexOf('### Workflow metrics (optional, local)');
      expect(at).toBeGreaterThan(content.indexOf('<!-- /SHARED:telemetry-start -->'));
      expect(at).toBeLessThan(content.indexOf('<!-- SHARED:telemetry-finish -->'));
      expect(coreFlat).toContain('The SHARED prohibition on copying session values governs legacy start/finish calls only.');
      expect(coreFlat).toContain('retain the opaque session ID this invocation\'s start printed');
      expect(coreFlat).toContain('docs/telemetry.md#workflow-metrics');
      expect(flat).toContain('inspect the JSON envelope\'s `status`');
      expect(flat).toContain('Never rerun completed work to manufacture telemetry');
      expect(flat).toContain('replay that identical payload at most once');
      expect(flat).toContain('capture=disabled|unavailable|partial');
      expect(flat).toContain('cannot authorize');
      expect(flat).toContain('clock-sensitive');
      const findingsMetrics = skill === 'review-and-prep'
        ? referenceText('review-and-prep', 'conditional-metrics-findings').replace(/\s+/g, ' ')
        : flat;
      expect(findingsMetrics).toContain('metrics never triggers');
      expect(flat).toContain(`stage:"${skill}"`);
      expect(flat).toContain('Issue metrics calls one at a time from this session');
      expect(flat).toContain('emit nothing further in this invocation');
      expect(flat).toContain('lowercase UUID');
      expect(flat).toContain('never guess an ID');
      expect(flat).toContain('immediately before writing');
      if (skill === 'ship-and-land') {
        expect(flat).toContain('`end` the run step just before the legacy telemetry finish');
      } else {
        expect(flat).toContain('derive writes the run `end` after the pause checkpoint or `finish` and before Telemetry finish');
      }
      expect(findingsMetrics).toContain('kind:"fix"');
      expect(findingsMetrics).toContain('correction_kind:"finding"');
      expect(flat).toContain('One governing `decision` per executed phase visit');
      expect(flat).toContain('`rc=$?`');
      // The mapping table: every left-hand anchor is a real heading (inline code stripped), every
      // required anchor is mapped, and every right-hand token is a controlled phase, wait category
      // or decision value, so a renamed heading or a misspelt phase fails here.
      const headings = [...content.matchAll(/^#{2,4} (.+)$/gm)].map(m => m[1].replace(/`/g, '').trim());
      const tableAt = metricsSource.indexOf('| Anchor in this skill | Metric phases |');
      expect(tableAt).toBeGreaterThan(-1);
      const rows = metricsSource.slice(tableAt, metricsSource.indexOf('\n\n', tableAt)).split('\n').slice(2);
      const mapped: string[] = [];
      const allowed = [...schemaPhases, ...waitCategories, 'RUN', 'REUSE', 'N/A'];
      for (const row of rows) {
        const [, left, right] = row.split('|');
        for (const [, anchor] of left.matchAll(/`([^`]+)`/g)) {
          expect(headings, `${skill}: ${anchor}`).toContain(anchor);
          mapped.push(anchor);
        }
        for (const [, token] of right.matchAll(/`([^`]+)`/g)) expect(allowed, `${skill}: ${row}`).toContain(token);
      }
      for (const anchor of anchors) expect(mapped, `${skill} maps ${anchor}`).toContain(anchor);
      const tablePhases = rows.flatMap(row => [...row.split('|')[2].matchAll(/`([a-z][a-z-]*)`/g)].map(m => m[1]))
        .filter(p => schemaPhases.includes(p));
      expect(new Set(tablePhases).size).toBeGreaterThanOrEqual(5);
    });
  }
  // Track 31A: the consolidated at-boundary rules, the canonical span pattern and the closed site tables.
  const DOCS = readFileSync(join(ROOT, 'docs/telemetry.md'), 'utf8');
  const spanDocs = DOCS.slice(DOCS.indexOf('<a id="workflow-metrics-span"></a>'), DOCS.indexOf('### Diagnostic reasons'));
  const strip = (text: string) => text.replace(/`/g, '').trim();
  const metricsOf = (skill: string) => {
    if (skill === 'review-and-prep' || skill === 'ship-and-land') return referenceText(skill, 'conditional-workflow-metrics');
    const content = readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8');
    const at = content.indexOf('### Workflow metrics (optional, local)');
    return content.slice(at, content.indexOf('<!-- SHARED:telemetry-finish -->'));
  };
  const siteRows = (skill: string) => {
    const body = metricsOf(skill);
    const tableAt = body.indexOf('| Anchor in this skill | Metric phases | Spans |');
    expect(tableAt, `${skill}: the mapping table needs a Spans column; a wrapper change updates the mapping in the same change`).toBeGreaterThan(-1);
    return body.slice(tableAt, body.indexOf('\n\n', tableAt)).split('\n').slice(2).map(row => {
      const [, left, phases, spans] = row.split('|');
      return { anchors: [...left.matchAll(/`([^`]+)`/g)].map(m => strip(m[1])), phases, spans, row };
    });
  };
  const spanBlock = (text: string, marker: string) => {
    const at = text.indexOf(marker);
    expect(at, `missing ${marker}`).toBeGreaterThan(-1);
    const lines = /(?:~~~sh|```bash)\n([\s\S]*?)(?:~~~|```)\n/.exec(text.slice(at))![1].split('\n');
    const indent = Math.min(...lines.filter(l => l.trim()).map(l => l.match(/^ */)![0].length)); // a bullet indents its copy
    return lines.map(l => l.slice(indent)).join('\n');
  };
  const requiredSites: Record<string, Record<string, string[]>> = {
    'review-and-prep': {
      commit: ['When /review stops at its cycle cap'],
      publication: ['When /review stops at its cycle cap'],
      handoff: ['When /review stops at its cycle cap'],
      completion: ["Enforce completion, beyond /review's informational audit", '5. Triage, fix, and verify locally'],
      pregate: ["Prove /ship's release gates on this head", 'Repair a test-only final-gate failure', '5. Triage, fix, and verify locally', 'Reviewed secret findings'],
      coverage: ["Prove /ship's release gates on this head"],
      documentation: ["Prove /ship's release gates on this head"],
      tests: ["Prove /ship's release gates on this head", 'Repair a test-only final-gate failure', '5. Triage, fix, and verify locally'],
      'external-review': ['4. Trigger once and await Greptile'],
    },
    'ship-and-land': {
      completion: ['Project release policy'],
      pregate: ['Test evidence', 'Release-only path', 'Reviewed secret findings'],
      tests: ['Test evidence', 'Release-only path', 'Docs test policy'],
      coverage: ['Shared review execution (DOCS and FULL)'],
      documentation: ['Shared review execution (DOCS and FULL)'],
      'external-review': ['Greptile and new feedback'],
    },
  };
  const longSites: Record<string, Record<string, string[]>> = {
    'review-and-prep': {
      pregate: ["Prove /ship's release gates on this head", 'Repair a test-only final-gate failure', '5. Triage, fix, and verify locally', 'Reviewed secret findings'],
      tests: ["Prove /ship's release gates on this head", 'Repair a test-only final-gate failure', '5. Triage, fix, and verify locally'],
      'external-review': ['4. Trigger once and await Greptile'],
    },
    'ship-and-land': {
      pregate: ['Test evidence', 'Release-only path', 'Reviewed secret findings'],
      tests: ['Test evidence', 'Release-only path'],
      'external-review': ['Greptile and new feedback'],
    },
  };
  for (const skill of Object.keys(wrappers)) {
    test(`${skill} states the consolidated at-boundary rules and drops the batching sentence`, () => {
      const flat = metricsOf(skill).replace(/\s+/g, ' ');
      expect(flat, `${skill}: the old batching sentence must stay replaced`).not.toContain('Emit, batched into existing tool calls where practical');
      for (const phrase of [
        'Emit each record at its boundary, never afterward',
        "a step's `begin` goes in the tool call that starts its work, ahead of that work's first command",
        'Its `end` goes in the same call right after the command returns, or in the first tool call after a subagent, background command or external result returns',
        'Work with no command of its own (completion audit, scope reading, triage) gets its `begin` and `end` in short dedicated calls',
        'their `begin` records go one after another in a single Bash call immediately before the one dispatch message, never inside it',
        "Each voice's `end` goes in the first tool call after that voice's own result arrives",
        'A pass `started` precedes the dispatch of its voices',
        'A RUN-decided visit with no span reads unknown by design',
        'Never backfill: never write a `begin` or `end` for a boundary that has already passed or has not happened yet',
        "if a step's `begin` was not `recorded`, `replayed` or reconciled, emit no `end` for it",
        'A wait is ended `paused` only at an actual pause',
        'If the host kills the tool call so the same-call `end` never runs, the step stays open',
        'Mint IDs at random',
        'Never derive an ID from the session ID, a counter, another ID or a typed pattern',
        'Never reuse an ID for a different event or entity',
        'Never use the same-call form under background execution',
        '`WORK` is written inline, never through `eval`',
        'One governing `decision` per executed phase visit',
        'A `tests` decision made inside a pregate run carries the enclosing `pregate` step\'s `step_id`',
        'A `begin` or `end` is never replayed later',
      ]) expect(flat, `${skill}: missing rule text "${phrase}"`).toContain(phrase);
    });
    test(`${skill} carries the canonical span pattern and library lookup byte for byte`, () => {
      const body = metricsOf(skill);
      const wrapperSame = spanBlock(body, 'Same-call form').replace(/GX_STAGE='[a-z-]+'/, "GX_STAGE='review-and-prep'");
      expect(wrapperSame, `${skill}: the same-call pattern differs from docs/telemetry.md#workflow-metrics-span-same-call; update both in the same change`)
        .toBe(spanBlock(spanDocs, 'workflow-metrics-span-same-call').replace(/GX_STAGE='[a-z-]+'/, "GX_STAGE='review-and-prep'"));
      expect(wrapperSame).toContain("GX_LIB='<retained library path>'; GX_RUN='<run step_id>'");
      expect(wrapperSame).toContain(`GX_E=$-; set +e; ( set -e -o pipefail; WORK ); rc=$?; case "$GX_E" in *e*) set -e ;; esac`);
      expect(wrapperSame.trimEnd().endsWith('(exit "$rc")')).toBe(true);
      expect(spanBlock(coreText(skill), 'print the library path to retain'), `${skill}: the library lookup differs from docs/telemetry.md`)
        .toBe(spanBlock(spanDocs, 'To obtain the retained library path'));
      const flat = body.replace(/\s+/g, ' ');
      expect(flat).toContain("gx_span_end 'STEP-FROM-THE-SPAN-LINE' \"$rc\" 'BEGIN-FROM-THE-SPAN-LINE'");
      expect(spanDocs.replace(/\s+/g, ' ')).toContain("gx_span_end 'STEP-FROM-THE-SPAN-LINE' \"$rc\" 'BEGIN-FROM-THE-SPAN-LINE'");
    });
    test(`${skill}'s Spans column is a closed list: every required site is mapped and every phase has a span site`, () => {
      const rows = siteRows(skill);
      const phasesOf = (text: string) => [...text.replace(/wait `[a-z-]+`/g, '').matchAll(/`([a-z][a-z-]*)`/g)].map(m => m[1]).filter(p => schemaPhases.includes(p));
      const spanned = new Set(rows.flatMap(r => phasesOf(r.spans)));
      for (const row of rows) for (const phase of phasesOf(row.phases)) {
        expect(spanned.has(phase), `${skill}: phase ${phase} (row ${row.anchors.join(', ')}) has no span site; add its anchor to the Spans column in the same change`).toBe(true);
      }
      for (const [phase, anchors] of Object.entries(requiredSites[skill])) {
        for (const anchor of anchors) {
          const hit = rows.find(r => r.anchors.includes(anchor) && phasesOf(r.spans).includes(phase));
          expect(hit, `${skill}: ${phase} needs a span under "${anchor}"`).toBeTruthy();
        }
      }
      for (const [phase, anchors] of Object.entries(longSites[skill])) {
        for (const anchor of anchors) {
          const hit = rows.find(r => r.anchors.includes(anchor) && r.spans.includes(`\`${phase}\` (cross-call)`));
          expect(hit, `${skill}: ${phase} under "${anchor}" is a long site and must be marked (cross-call)`).toBeTruthy();
        }
      }
      expect(rows.some(r => r.anchors.includes(skill === 'review-and-prep' ? '4. Trigger once and await Greptile' : 'Greptile and new feedback')
        && r.spans.includes('wait `external-review` (cross-call)')), `${skill}: the Greptile wait needs its span`).toBe(true);
      for (const row of rows) for (const anchor of row.anchors) {
        const headings = [...readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8').matchAll(/^#{2,4} (.+)$/gm)].map(m => strip(m[1]));
        expect(headings, `${skill}: Spans row anchor ${anchor}`).toContain(anchor);
      }
    });
  }
  test('docs/telemetry.md states the span rules the wrappers point to, with stable anchors', () => {
    for (const anchor of ['workflow-metrics-span', 'workflow-metrics-boundary', 'workflow-metrics-no-backfill', 'workflow-metrics-replay',
      'workflow-metrics-ids', 'workflow-metrics-untimed', 'workflow-metrics-read-semantics', 'workflow-metrics-span-same-call',
      'workflow-metrics-span-cross-call', 'workflow-metrics-pregate-time', 'workflow-metrics-voice-begin',
      'workflow-metrics-isolation', 'workflow-metrics-id-shape', 'workflow-metrics-guard',
      ...['prefix-rewrite', 'appended-id', 'named-file', 'escaped-root', 'unexpected'].map(code => `workflow-metrics-guard-${code}`)]) {
      expect(DOCS, `docs/telemetry.md anchor ${anchor}`).toContain(`<a id="${anchor}"></a>`);
    }
    const flat = spanDocs.replace(/\s+/g, ' ');
    for (const phrase of ['Never write a `begin` or `end` for a boundary that has already passed or has not happened yet',
      "an ID's shape alone never classifies a row as synthetic", 'pregate\'s own `stage2_ms` and per-check `ms`',
      'consumers keyed on the old zero will see that change', 'The launcher has no `--version`']) expect(flat).toContain(phrase);
  });
  test('no other skill gained a workflow-metrics section', () => {
    for (const skill of EXPECTED_SETUP_SKILLS) {
      if (skill === 'review-and-prep' || skill === 'ship-and-land') continue;
      expect(readFileSync(join(ROOT, 'skills', `${skill}.md`), 'utf8')).not.toContain('### Workflow metrics (optional, local)');
    }
  });
  test('the helper phase vocabulary matches the published schema', () => {
    const py = readFileSync(join(ROOT, 'bin/lib/workflow_metrics.py'), 'utf8');
    const phasesLine = /PHASES = \(([^)]*)\)/.exec(py)![1];
    const pyPhases = [...phasesLine.matchAll(/"([^"]+)"/g)].map(m => m[1]);
    expect(pyPhases).toEqual(schemaPhases);
  });
});
