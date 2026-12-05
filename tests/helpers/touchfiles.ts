/**
 * touchfiles.ts — diff-based test selection.
 *
 * Hybrid model: a static TS import graph for `tests/*.test.ts` →
 * `src/**`/`scripts/**` edges, plus a small manual map for non-TS deps
 * (shell binaries, fixture trees, skill files, the `setup` script).
 *
 * The wrapper at `scripts/select-tests.ts` consumes this module:
 *
 *   1. Detect base branch (TOUCHFILES_BASE > origin/main > origin/master > main > master).
 *   2. `git diff base...HEAD --name-status` → changed files (renames keep both sides).
 *      TOUCHFILES_INCLUDE_UNCOMMITTED=1 adds staged, unstaged and untracked paths.
 *   3. computeTestSelection() returns {selected, skipped, reason, hits}.
 *   4. Wrapper spawns `bun test ${selected}` and propagates exit + signals.
 *
 * Four safety fallbacks force run-all:
 *   1. empty diff in the active mode               → reason: 'empty-diff'
 *   2. base branch missing                          → wrapper-side
 *   3. any changed file matches GLOBAL_TOUCHFILES   → reason: 'global: ...'
 *   4. non-empty diff but zero tests selected       → reason: 'no-match-fallback'
 *
 * One narrowing: a `package.json` change that touches only its `version`
 * field (packageJsonChange() === 'version-only') is not global; it selects
 * the tests that declare `package.json`, like any other manual dependency.
 * Every other `package.json` change still runs everything.
 *
 * EVALS_ALL=1 env bypasses selection entirely (also wrapper-side).
 *
 * Selection wrongness manifests as a green run that should have been red.
 * Three invariants in `tests/touchfiles.test.ts` defend against silent drift:
 *   - every glob in MANUAL_TOUCHFILES + GLOBAL_TOUCHFILES matches ≥1 file
 *   - every test reachable via import graph or manual map (or by changing
 *     the test file itself, which we treat as trivially reachable)
 *   - every MANUAL_TOUCHFILES key resolves to an existing test file path
 */

import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const REPO_ROOT_DEFAULT = resolve(import.meta.dir, '..', '..');

// ─── Glob matching ──────────────────────────────────────────────────────

/**
 * Match a POSIX-style file path against a glob pattern.
 *
 *   `*`  matches any sequence within a single segment (no `/`).
 *   `**` matches any number of segments (including zero).
 *
 * No brace expansion, no character classes. Patterns are anchored on both
 * ends. The implementation rewrites globs into a regex; ordering of the
 * substitutions matters (`**` first, then `*`).
 */
export function matchGlob(file: string, pattern: string): boolean {
  const regexStr = pattern
    .replace(/\./g, '\\.')
    .replace(/\*\*/g, '{{GLOBSTAR}}')
    .replace(/\*/g, '[^/]*')
    .replace(/\{\{GLOBSTAR\}\}/g, '.*');
  return new RegExp(`^${regexStr}$`, 's').test(file);
}

// ─── Touchfile maps ─────────────────────────────────────────────────────

/**
 * `skills/<name>.md`. The map spells skill paths through this helper because
 * pregate reads quoted repo paths in test-tree sources as dependencies: a
 * literal here would make every importer of this module (telemetry-contract,
 * touchfiles) a consumer of each skill the map names.
 */
function skill(name: string): string {
  return `skills/${name}.md`;
}

function skillRefs(name: string): string {
  return `skills/references/${name}/**`;
}

/**
 * Manual non-TS dependencies — keyed by test path (relative to repo root).
 *
 * Only entries that the static import-graph cannot capture belong here:
 *   - shell binaries the test invokes (`bin/roadmap-audit`, `bin/update-*`)
 *   - fixture trees the test reads at runtime (`tests/roadmap-audit/**`)
 *   - markdown the test loads (`skills/*.md`, `setup`)
 *   - directory-walk lints with no static imports
 *     (audit-locale-safety, audit-no-stray-shellouts walk `src/audit/**`)
 *
 * The TS import graph already covers everything `import`-able. Keep this
 * list small — every entry is hand-maintained drift surface.
 *
 * `.gstack/pregate.json` `dependencies` is this map inverted (pregateDependencies();
 * regenerate with `bun scripts/sync-pregate-deps.ts`), so pregate's lane
 * selection and `bun run test` read the same edges.
 */
export const MANUAL_TOUCHFILES: Record<string, string[]> = {
  'tests/claude-md-rules.test.ts': ['.gstack/pregate.json', 'CLAUDE.md'],
  'tests/bun-prereq.test.ts': [
    'bin/lib/bun-prereq.sh',
    'bin/roadmap-audit',
    'bin/roadmap-id',
    'bin/todo-file',
    'bin/roadmap-pack',
    'bin/roadmap-touches',
    'bin/roadmap-renumber',
    'bin/outside-review',
    'bin/secret-dispositions',
    'bin/pregate-deps',
    'bin/full-review-state-machines',
    'bin/review-delegate',
    'bin/layout-scaffold',
    'bin/docs-ship',
    'bin/upstream-check',
    'bin/merge-gate',
    'bin/review-state',
    'bin/roadmap-gh',
    'bin/**', 'src/**', // The floor-agreement test scans for new launchers and declarations.
    'setup',
    'bin/gstack-extend',
    'scripts/init-templates/**',
    'README.md',
    'docs/installation.md',
    'CLAUDE.md',
    'package.json',
  ],
  'tests/secret-dispositions.test.ts': ['bin/secret-dispositions', 'bin/lib/bun-prereq.sh', 'src/secret-dispositions/**', 'src/pregate-deps/graph.ts', '.gstack/secret-dispositions.json', skill('review-and-prep'), skill('ship-and-land'), 'docs/secret-dispositions.md'],
  'tests/outside-review.test.ts': ['bin/outside-review', 'bin/lib/bun-prereq.sh', skill('review-and-prep'), skillRefs('review-and-prep'), 'docs/outside-review.md', 'docs/telemetry.md'],
  'tests/review-state.test.ts': [
    'bin/review-state', 'bin/lib/bun-prereq.sh', 'bin/gstack-extend-telemetry',
    'bin/lib/telemetry.py', 'bin/lib/workflow_metrics.py',
    'docs/designs/review-run-state.md', 'docs/review-run-state-calls.md', 'docs/workflow-handoffs.md',
  ],
  // The runner reads the skill's delegate anchor paragraph at run time and its docs example is validated.
  'tests/review-delegate.test.ts': [
    'bin/review-delegate', 'bin/lib/bun-prereq.sh',
    skill('review-and-prep'),
    'docs/delegated-review.md',
    'docs/acceptance/attacker-parts.md',
    'docs/acceptance/delegate-tools-mode.md',
  ],
  // The checker's completeness scan reads every skill and src file, and its
  // docs lock reads both docs; a launcher or src change reruns the suite.
  'tests/upstream-check.test.ts': ['bin/upstream-check', 'bin/lib/bun-prereq.sh', 'skills/**', 'src/**', 'docs/upstream-check.md', 'docs/outside-review.md'],
  'tests/layout-scaffold.test.ts': [
    'bin/layout-scaffold', 'bin/lib/bun-prereq.sh', 'src/layout-scaffold/**',
    'bin/roadmap-audit', 'bin/roadmap-pack', 'bin/roadmap-touches', 'bin/roadmap-renumber',
  ],
  'tests/pregate-deps.test.ts': [
    'bin/pregate-deps', 'bin/lib/bun-prereq.sh', 'src/pregate-deps/**', 'tests/fixtures/pregate-deps/**', 'docs/pregate-deps.md',
  ],
  'tests/full-review-state-machines.test.ts': [
    'bin/full-review-state-machines',
    'bin/lib/bun-prereq.sh',
    'src/full-review/**',
    'tests/fixtures/full-review-state-machines/**',
    skill('full-review'),
    'docs/source-tag-contract.md',
  ],
  // The release and manifest checks: what a release commit (VERSION, the
  // CHANGELOG entry and package.json's version field) can break on its own.
  // Only this suite and the two telemetry suites declare VERSION. The others
  // that read it (layout-scaffold, merge-gate, setup-hosts,
  // workflow-metrics) echo it back. Track 28A's full four-part control and
  // three-part candidate probe (2026-10-23–24) introduced no format failures;
  // the candidate passed all 76 suites. Control harness corrections and normal
  // skips are recorded in docs/acceptance/release-compatibility.md. Repeat the
  // probe before changing the format again. Only package.json's version can
  // change without selecting every test, so only suites reading it declare it.
  // CLAUDE.md holds the exact release-format marker the ordering guards read;
  // tags and remote refs, their other inputs, cannot select this suite.
  'tests/release-manifest.test.ts': [
    'VERSION', 'CHANGELOG.md', 'package.json', 'scripts/extract-changelog-section.sh', '.github/workflows/auto-tag.yml', 'CLAUDE.md',
  ],
  'tests/docs-ship.test.ts': [
    'bin/docs-ship', 'bin/lib/bun-prereq.sh', skill('docs-ship'), 'docs/docs-ship.md', skill('roadmap'), skill('project-spec'),
  ],
  'tests/merge-gate.test.ts': ['bin/merge-gate', 'bin/lib/bun-prereq.sh', 'src/merge-gate/**', 'docs/merge-gate.md'],
  'tests/quota.test.ts': [
    'bin/gstack-extend', 'bin/lib/bun-prereq.sh', 'bin/lib/quota-cli.py', 'bin/lib/quota/**',
    'bin/lib/telemetry*.py', 'tests/quota_cases.py', 'tests/fixtures/quota/**',
    'docs/quota-ledger.md',
    'scripts/scrub-quota-fixture.ts',
  ],
  'tests/audit-snapshots.test.ts': [
    'bin/lib/bun-prereq.sh',
    'bin/roadmap-audit',
    'bin/roadmap-pack',
    'bin/roadmap-touches',
    'bin/roadmap-renumber',
    'src/audit/**',
    'tests/roadmap-audit/**',
  ],
  'tests/plan-backend-golden.test.ts': [
    'bin/lib/bun-prereq.sh',
    'bin/roadmap-audit',
    'bin/roadmap-id',
    'bin/roadmap-pack',
    'src/audit/**',
    'tests/fixtures/plan-backend-golden/**',
  ],
  'tests/roadmap-gh.test.ts': [
    'bin/roadmap-gh',
    'bin/lib/bun-prereq.sh',
    'src/roadmap-gh/**',
    'tests/fixtures/roadmap-gh/**',
    'docs/plan-backends.md',
    'docs/compatibility.md',
  ],
  'tests/renumber-cli.test.ts': [
    'bin/roadmap-renumber',
  ],
  'tests/roadmap-id.test.ts': [
    'bin/roadmap-id',
    'bin/roadmap-audit',
    'bin/lib/bun-prereq.sh',
  ],
  'tests/todo-file.test.ts': [
    'bin/todo-file',
    'bin/roadmap-audit',
    'bin/lib/bun-prereq.sh',
    'docs/source-tag-contract.md',
  ],
  'tests/audit-cli-contract.test.ts': [
    'bin/lib/bun-prereq.sh',
    'bin/roadmap-audit',
    'bin/roadmap-id',
    'src/audit/**',
  ],
  'tests/audit-invariants.test.ts': [
    'tests/roadmap-audit/**',
  ],
  'tests/audit-locale-safety.test.ts': [
    'src/audit/**',
  ],
  'tests/audit-no-stray-shellouts.test.ts': [
    'src/audit/**',
  ],
  'tests/source-tag.test.ts': [
    'tests/fixtures/source-tag-hash-corpus.json',
    'bin/roadmap-route',
    'bin/lib/source-tag.sh',
  ],
  'tests/lib-pack.test.ts': [
    'tests/fixtures/collision-vectors.json',
    'docs/collision-contract.md',
  ],
  // The cross-skill protocol rules read every skill and setup's install list.
  'tests/skill-protocols.test.ts': [
    'skills/**',
    'setup',
    // The telemetry drift lock also compares docs/telemetry.md's copied blocks to the canonical text.
    'docs/telemetry.md',
    // Track 24A drift-locks compare wrapper phases to the helper + schema vocabulary.
    'bin/lib/workflow_metrics.py',
    'docs/workflow-metrics.schema.json',
    // The Track 16D guard test sources the real session-paths helper.
    'bin/lib/session-paths.sh',
    // Track 49A: the blocks call this resolver, and the lock reads the lookup ladder it holds.
    'bin/lib/telemetry-call.sh',
    // Track 92A: the start command holds the extend-root resolver and telemetry start.
    'bin/lib/preamble.sh',
    'bin/config',
    'bin/update-check',
    'bin/lib/semver.sh',
  ],
  'tests/preamble.test.ts': [
    'bin/lib/preamble.sh',
  ],
  'tests/skill-references.test.ts': [
    'skills/**',
    'tests/**',
    'setup',
    'bin/lib/bun-prereq.sh',
    'bin/lib/preamble.sh',
    'bin/lib/install-safety.sh',
    'bin/lib/telemetry-call.sh',
    'scripts/skill-references.ts',
    'docs/**',
  ],
  // One suite per skill. Each lists every skill file it reads, and
  // tests/touchfiles.test.ts checks the list against the skill paths the suite
  // names, so a skill change selects exactly the suites that read it.
  'tests/skill-protocols-full-review.test.ts': [skill('full-review'), 'bin/lib/session-paths.sh'],
  'tests/skill-protocols-implement.test.ts': [skill('implement')],
  'tests/skill-protocols-pair-review.test.ts': [skill('pair-review'), skillRefs('pair-review'), 'bin/lib/session-paths.sh'],
  // Reads the docs and setup list that document the skill.
  'tests/skill-protocols-plan-track.test.ts': [
    skill('plan-track'),
    'setup',
    'README.md',
    'CLAUDE.md',
    'docs/installation.md',
    'docs/workflow-handoffs.md',
    'docs/designs/workflow-efficiency-program.md',
  ],
  'tests/skill-protocols-project-spec.test.ts': [
    skill('project-spec'),
    // The composition locks check that these consumers keep the spec's clauses.
    skill('roadmap'), skillRefs('roadmap'), skill('implement'), skill('review-and-prep'), skill('ship-and-land'),
    'scripts/init-templates/PROGRESS.md.tmpl',
  ],
  'tests/skill-protocols-review-and-prep.test.ts': [
    'bin/review-state',
    skill('review-and-prep'),
    skillRefs('review-and-prep'),
    // Producer-side locks for the ship-and-land handoff read the consumer too.
    skill('ship-and-land'),
    skillRefs('ship-and-land'),
    'docs/telemetry.md',
    'docs/review-run-state-calls.md',
    // The Resume/D14 lock reads the design doc (tests/skill-protocols-review-and-prep.test.ts:4444).
    'docs/designs/review-run-state.md',
    // The head-policy exception lock compares CLAUDE.md's Testing paragraph with the lane-map gate.
    'CLAUDE.md',
  ],
  // The routing test runs bin/roadmap-route, which sources source-tag.sh.
  'tests/skill-protocols-roadmap.test.ts': [
    skill('roadmap'),
    skillRefs('roadmap'),
    'bin/roadmap-route',
    'bin/lib/source-tag.sh',
    'docs/source-tag-contract.md',
    'tests/roadmap-audit/packing-track-edges/**',
  ],
  'tests/ship-and-land-helpers.test.ts': ['bin/trailer-check', 'bin/deploy-config'],
  'tests/skill-protocols-ship-and-land.test.ts': [
    'bin/trailer-check',
    'bin/deploy-config',
    skill('ship-and-land'),
    skillRefs('ship-and-land'),
    skill('review-and-prep'),
    'docs/telemetry.md',
    'docs/workflow-handoffs.md',
    'tests/fixtures/handoffs/d-release-only-handback.txt',
  ],
  'tests/audit-compliance.test.ts': [
    'skills/**',
    'setup',
    'docs/source-tag-contract.md',
  ],
  'tests/handoff-contract.test.ts': [
    'docs/workflow-handoffs.md',
    'docs/orchestration-contract.md',
    skill('implement'),
    skill('review-and-prep'),
    skillRefs('review-and-prep'),
    skill('pair-review'),
    skill('ship-and-land'),
    // The stage line: these producers print it too, and docs-ship uses its own result line.
    skill('plan-track'),
    skill('full-review'),
    skill('roadmap'),
    skill('project-spec'),
    skill('docs-ship'),
    'README.md',
    'docs/acceptance/external-gate.md',
    'docs/acceptance/review-fix-policy.md',
    'tests/fixtures/handoffs/**',
  ],
  'tests/update.test.ts': [
    'bin/update-check',
    'bin/update-run',
    'bin/config',
    'bin/lib/update-channel.sh',
    'bin/lib/run-migrations.sh',
    'bin/lib/semver.sh',
    'migrations/**',
    skill('gstack-extend-upgrade'),
    skillRefs('gstack-extend-upgrade'),
    // Track 23C R6 checks the frozen preamble text in these skills.
    skill('roadmap'),
    skill('pair-review'),
    skill('full-review'),
    'setup',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    // Track 92A: update-run fixtures and resolver probes run the start command.
    'bin/lib/preamble.sh',
    'bin/roadmap-audit',
    'bin/roadmap-pack',
    'src/audit/**',
    'package.json',
    'bun.lock',
    // Track 28A locks the rollback block's update-check pause.
    'docs/installation.md',
  ],
  // Track 12A — gstack-extend init <project>. The bin sources the registry
  // helper, reads templates from scripts/init-templates/, and shells out to
  // bin/roadmap-audit during the post-render gate.
  'tests/init-bin.test.ts': [
    'bin/gstack-extend',
    'bin/lib/projects-registry.sh',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/preamble.sh',
    'bin/roadmap-audit',
    'bin/roadmap-id',
    'src/audit/**',
    'scripts/init-templates/**',
  ],
  'tests/init-registry.test.ts': [
    'bin/lib/projects-registry.sh',
  ],
  'tests/init-templates.test.ts': [
    'bin/gstack-extend',
    'bin/lib/projects-registry.sh',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/preamble.sh',
    'bin/roadmap-audit',
    'bin/roadmap-id',
    'src/audit/**',
    'scripts/init-templates/**',
  ],
  'tests/init-distribution.test.ts': [
    'bin/gstack-extend',
    'bin/lib/projects-registry.sh',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/preamble.sh',
    'bin/roadmap-audit',
    'src/audit/**',
    'scripts/init-templates/**',
  ],
  // The installer suite copies skill fixtures and opaque inputs, not skill content: the real-skill rules it used to
  // carry now run in tests/skill-content.test.ts, so a skill edit does not select this suite.
  'tests/setup-hosts.test.ts': [
    'setup',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    // Track 49A: setup copies this helper to the fixed path the blocks call.
    'bin/lib/telemetry-call.sh',
    // Track 92A: setup copies the start command before publishing skills.
    'bin/lib/preamble.sh',
    // Track 23C: the checker reads setup's snapshot, and the recovery
    // examples in the installation guide run as tests.
    'bin/update-check',
    'bin/config',
    'bin/lib/semver.sh',
    'docs/installation.md',
  ],
  'tests/lib-install-safety.test.ts': ['bin/lib/install-safety.sh'],
  'tests/setup-init-wire.test.ts': [
    'setup',
    'bin/gstack-extend',
    'bin/lib/projects-registry.sh',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/preamble.sh',
    'bin/roadmap-audit',
    'bin/roadmap-pack',
    'bin/roadmap-touches',
    'src/audit/**',
    'package.json',
    'bun.lock',
    'scripts/init-templates/**',
  ],
  // Track 13A — telemetry wrapper + per-skill emit blocks. The unit/integration
  // tests spawn bin/gstack-extend-telemetry through a shell. telemetry.test.ts also
  // executes the canonical blocks of skills/full-review.md and the setup-generated host
  // copies of it, so it registers that one skill and setup. It does not register
  // skills/**: the rules that run every skill's own blocks live in
  // tests/skill-content.test.ts, and skill-protocols registers skills/** above for the
  // canonical-block drift assertions. The one exception is that a full-review edit still
  // runs this suite, because that file is the canonical block source. The wide entries
  // below over-select on purpose: a missed dependency is worse than an extra run.
  // Both telemetry suites validate rows against the published schema and assert the row's producer_version, which
  // the writer reads from VERSION: a release-only diff still runs them.
  'tests/telemetry.test.ts': [
    'bin/config',
    'bin/lib/quota/__init__.py',
    'bin/lib/quota/common.py',
    'bin/lib/quota/usage.py',
    'bin/gstack-extend-telemetry',
    'bin/gstack-extend',
    // bin/gstack-extend sources these at startup; the round-trip test runs its doctor subcommand.
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/projects-registry.sh',
    'bin/lib/telemetry*.py',
    'bin/lib/workflow_metrics.py',
    'bin/review-state',
    'src/review-state/**',
    // Track 49A: the blocks call the helper `setup` installs; the suite copies it into each fixture home.
    'bin/lib/telemetry-call.sh',
    // Track 92A: executeSkillBlock('start') invokes the installed start command with --resume.
    'bin/lib/preamble.sh',
    'docs/stage-runs.schema.json',
    'setup',
    skill('full-review'),
    'VERSION',
  ],
  // The real-skill content rules moved out of the installer and telemetry suites (Track 52A): a skill edit selects this
  // suite with the per-skill and shared-rule suites. No VERSION: none of its rules reads it, and declaring it would add
  // this suite to release selections. The inputs below are what its setup runs, block executions and doctor call read.
  'tests/skill-content.test.ts': [
    'skills/**',
    'setup',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/telemetry-call.sh',
    'bin/lib/preamble.sh',
    'bin/gstack-extend',
    'bin/gstack-extend-telemetry',
    'bin/config',
    'bin/lib/projects-registry.sh',
    'bin/lib/telemetry*.py',
    'bin/lib/quota/common.py',
  ],
  'tests/telemetry-contract.test.ts': [
    'bin/gstack-extend-telemetry',
    'bin/gstack-extend',
    'bin/lib/telemetry*.py',
    'bin/lib/workflow_metrics.py',
    // Track 31A: the span pattern test sources the library next to a stand-in launcher.
    'bin/lib/workflow-span.sh',
    'docs/workflow-metrics.schema.json',
    // The v1 quota-reader fixture runs `gstack-extend quota runs`.
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/projects-registry.sh',
    'bin/lib/quota-cli.py',
    'bin/lib/quota/**',
    'tests/fixtures/quota/**',
    'docs/stage-runs.schema.json',
    'docs/telemetry.md',
    'docs/acceptance/hand-use-telemetry.md',
    'setup',
    'VERSION',
  ],
  'tests/telemetry-doctor.test.ts': [
    'bin/gstack-extend',
    'bin/gstack-extend-telemetry',
    'bin/lib/install-safety.sh',
    'bin/lib/bun-prereq.sh',
    'bin/lib/projects-registry.sh',
    'bin/lib/telemetry-call.sh',
    'bin/lib/telemetry*.py',
    'setup',
    'skills/**',
  ],
  // Track 24A — workflow metrics: the suite spawns the real launcher through
  // fixtures, validates the published schema, and reads the wrapper/docs contract.
  'tests/workflow-metrics.test.ts': [
    'bin/gstack-extend-telemetry',
    'bin/lib/telemetry.py',
    'bin/lib/telemetry_usage.py',
    'bin/lib/workflow_metrics.py',
    'bin/lib/quota/__init__.py',
    'bin/lib/quota/common.py',
    'bin/lib/quota/usage.py',
    'bin/review-state',
    'bin/lib/bun-prereq.sh',
    'src/review-state/**',
    'tests/fixtures/run-usage/**',
    'docs/workflow-metrics.schema.json',
    'docs/telemetry.md',
    'docs/compatibility.md',
    skill('review-and-prep'),
    skillRefs('review-and-prep'),
    skill('ship-and-land'),
  ],
  // The selection suite checks the pregate copy of this map and each split
  // protocol suite's declared skill reads against its source.
  'tests/touchfiles.test.ts': ['.gstack/pregate.json', 'tests/skill-protocols*.test.ts', 'docs/acceptance/skill-test-selection.md'],
  // Runs the one-command full-run script against a stub bun and reads CLAUDE.md's Testing line that names it.
  'tests/full-suite-script.test.ts': ['scripts/full-suite.sh', 'CLAUDE.md'],
  // Live ROADMAP + shipped archive are loaded at runtime (not imported).
  'tests/parsers-phases.test.ts': [
    'docs/ROADMAP.md',
    'docs/roadmap-shipped.md',
  ],
  'tests/parsers-roadmap.test.ts': [
    'docs/ROADMAP.md',
    'docs/roadmap-shipped.md',
  ],
};

/**
 * GLOBAL_TOUCHFILES — when any of these match a changed file, run the
 * entire suite. Reserve for things every test indirectly depends on.
 *
 * Self-reference (`touchfiles.ts`) is intentional: misclassifying changes
 * to the selection logic as "narrow" is the failure mode that defeats the
 * whole feature.
 */
export const GLOBAL_TOUCHFILES: string[] = [
  'tests/helpers/touchfiles.ts',
  'tests/helpers/fixture-repo.ts',
  'tests/helpers/run-bin.ts',
  // Dependencies, scripts and engines reach every test. A version-only change
  // does not: see packageJsonChange().
  'package.json',
  // A lockfile-only change can move a transitive validator dependency under every test that loads it.
  'bun.lock',
  'tsconfig.json',
];

/** The global input a version-only change narrows. */
export const PACKAGE_JSON = 'package.json';

export type DiffMode = 'committed' | 'committed+uncommitted';

export function resolveDiffMode(env: NodeJS.ProcessEnv = process.env): DiffMode {
  return env.TOUCHFILES_INCLUDE_UNCOMMITTED === '1' ? 'committed+uncommitted' : 'committed';
}

/**
 * A manifest is version-only when it matches the merge-base document after
 * removing the version field. Opt-in mode checks HEAD, index and working tree.
 * An added, deleted, unreadable or invalid manifest stays global. In opt-in
 * mode a working-tree manifest must also be a regular file.
 */
export function packageJsonChange(baseRef: string, cwd: string, options: { mode?: DiffMode } = {}): 'version-only' | 'other' {
  const git = (args: string[]) => spawnSync('git', ['-C', cwd, ...args], { stdio: 'pipe', timeout: 5000, encoding: 'utf8' });
  const mergeBase = git(['merge-base', baseRef, 'HEAD']);
  if (mergeBase.status !== 0) return 'other';
  const withoutVersion = (contents: string): Record<string, unknown> | null => {
    const parsed: unknown = JSON.parse(contents);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const { version: _version, ...rest } = parsed as Record<string, unknown>;
    return rest;
  };
  const read = (rev: string) => {
    const r = git(['show', `${rev}:${PACKAGE_JSON}`]);
    return r.status === 0 ? withoutVersion(r.stdout) : null;
  };
  try {
    const before = read(mergeBase.stdout.trim());
    const after = read('HEAD');
    if (!before || !after || !Bun.deepEquals(before, after, true)) return 'other';
    if (options.mode === 'committed+uncommitted') {
      const staged = read('');
      if (!staged || !Bun.deepEquals(before, staged, true)) return 'other';
      const manifest = join(cwd, PACKAGE_JSON);
      if (!lstatSync(manifest).isFile()) return 'other';
      const working = withoutVersion(readFileSync(manifest, 'utf8'));
      if (!working || !Bun.deepEquals(before, working, true)) return 'other';
    }
    return 'version-only';
  } catch {
    return 'other';
  }
}

/**
 * `.gstack/pregate.json` `dependencies`: MANUAL_TOUCHFILES inverted to
 * glob → test files, keys and lists sorted. Pregate adds these edges to its
 * own import graph, so it selects at least what the manual map selects.
 */
export function pregateDependencies(manual: Record<string, string[]> = MANUAL_TOUCHFILES): Record<string, string[]> {
  const byGlob = new Map<string, Set<string>>();
  for (const [testFile, globs] of Object.entries(manual)) {
    for (const glob of globs) {
      const tests = byGlob.get(glob) ?? new Set<string>();
      tests.add(testFile);
      byGlob.set(glob, tests);
    }
  }
  const out: Record<string, string[]> = {};
  for (const glob of [...byGlob.keys()].sort()) out[glob] = [...byGlob.get(glob)!].sort();
  return out;
}

// ─── Static TS import graph ─────────────────────────────────────────────

/**
 * Match `import type` lines that Bun.Transpiler.scanImports erases (because
 * they vanish at runtime). We still want to count them as deps — a test
 * that consumes a type from `src/foo.ts` should re-run when the type
 * shape changes.
 *
 * Patterns covered (from `tsc` grammar):
 *   import type X from '...'
 *   import type { X, Y } from '...'
 *   import type * as X from '...'
 *
 * Mixed forms (`import { x, type Y } from '...'`) are picked up by
 * scanImports — only fully type-only lines need this regex.
 */
const TYPE_IMPORT_RE = /^[ \t]*import[ \t]+type[ \t]+(?:\{[^}]*\}|\*[ \t]+as[ \t]+\w+|\w+)[ \t]+from[ \t]+['"]([^'"]+)['"]/gm;

function scanTypeOnlyImports(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(TYPE_IMPORT_RE)) {
    if (m[1]) out.push(m[1]);
  }
  return out;
}

/**
 * Walk the static TypeScript import graph from `testFile` and return every
 * reachable file (relative to `repoRoot`, excluding the test file itself).
 *
 * Uses Bun.Transpiler.scanImports for value + dynamic imports, plus a
 * regex supplement for type-only imports (which Bun erases). Specifiers
 * that don't start with `.` (node:, bun:, npm packages) are ignored.
 * Extensionless specifiers fall back to probing `.ts` then `/index.ts`;
 * this codebase always uses explicit `.ts` so the fallback is mostly
 * defensive.
 */
const REPO_ROOT_IMPORT_CACHE = new Map<string, string[]>();

export function analyzeTestImports(
  testFile: string,
  repoRoot: string = REPO_ROOT_DEFAULT,
  removedPaths?: ReadonlySet<string>,
): string[] {
  const visited = new Set<string>();
  const out = new Set<string>();
  const root = resolve(testFile)
    .startsWith(resolve(repoRoot))
    ? resolve(testFile)
    : resolve(repoRoot, testFile);
  const useCache = removedPaths === undefined && resolve(repoRoot) === REPO_ROOT_DEFAULT;
  if (useCache) {
    const cached = REPO_ROOT_IMPORT_CACHE.get(root);
    if (cached) return [...cached];
  }
  const queue: string[] = [root];
  const transpiler = new Bun.Transpiler({ loader: 'ts' });

  while (queue.length > 0) {
    const file = queue.shift()!;
    if (visited.has(file)) continue;
    visited.add(file);

    let src: string;
    try {
      src = readFileSync(file, 'utf8');
    } catch {
      continue;
    }

    const rel = relative(repoRoot, file);
    if (file !== root) out.add(rel);

    const specs: string[] = [];
    try {
      for (const imp of transpiler.scanImports(src)) specs.push(imp.path);
    } catch {
      // Transpiler can throw on malformed syntax — fall through to the regex
      // supplement, which is more permissive.
    }
    for (const s of scanTypeOnlyImports(src)) specs.push(s);

    for (const spec of specs) {
      if (!spec.startsWith('.')) continue;
      const candidate = resolve(dirname(file), spec);
      const tsAlt = candidate.endsWith('.ts') ? null : `${candidate}.ts`;
      const indexAlt = join(candidate, 'index.ts');
      // In opt-in mode, a removed module can still be named by a surviving importer.
      if (removedPaths?.size) {
        for (const path of [candidate, tsAlt, indexAlt]) {
          if (!path) continue;
          const rel = relative(repoRoot, path);
          if (removedPaths.has(rel)) out.add(rel);
        }
      }
      if (existsSync(candidate) && statSync(candidate).isFile()) {
        queue.push(candidate);
        continue;
      }
      // Defensive fallback for extensionless or directory-style imports.
      if (tsAlt && existsSync(tsAlt)) {
        queue.push(tsAlt);
        continue;
      }
      if (existsSync(indexAlt)) {
        queue.push(indexAlt);
      }
    }
  }

  const sorted = [...out].sort();
  if (useCache) REPO_ROOT_IMPORT_CACHE.set(root, sorted);
  return [...sorted];
}

// ─── Selection ──────────────────────────────────────────────────────────

/**
 * Enumerate `tests/*.test.ts` (top-level only — nested helpers don't run
 * as tests). Returns paths relative to `repoRoot`, sorted lexicographically.
 */
export function listTestFiles(repoRoot: string = REPO_ROOT_DEFAULT): string[] {
  const dir = join(repoRoot, 'tests');
  return readdirSync(dir)
    .filter(n => n.endsWith('.test.ts'))
    .map(n => `tests/${n}`)
    .sort();
}

/** Why one selected test runs: the changed file and the edge that reaches it. */
export type SelectionHit = {
  file: string;
  via: 'self' | 'import' | 'declared';
  /** The MANUAL_TOUCHFILES glob, for `declared`. */
  glob?: string;
};

export type Selection = {
  selected: string[];
  skipped: string[];
  reason: string;
  /** Diff selections only: every hit that selected each test, in changed-file order. */
  hits?: Record<string, SelectionHit[]>;
};

export type SelectionOptions = {
  repoRoot?: string;
  diffMode?: DiffMode;
  manual?: Record<string, string[]>;
  globals?: string[];
  /**
   * The `package.json` change touches only its version field (packageJsonChange()).
   * It then selects the tests that declare `package.json` instead of the suite.
   */
  packageJsonVersionOnly?: boolean;
};

/**
 * Compute which tests to run given a list of changed files.
 *
 * Order of fallbacks matches the contract documented at the top of this
 * file. Selection is conservative: anything ambiguous → run.
 */
export function computeTestSelection(
  changedFiles: string[],
  testFiles: string[],
  options: SelectionOptions = {},
): Selection {
  const repoRoot = options.repoRoot ?? REPO_ROOT_DEFAULT;
  const manual = options.manual ?? MANUAL_TOUCHFILES;
  const globals = (options.globals ?? GLOBAL_TOUCHFILES)
    .filter(g => !(options.packageJsonVersionOnly && g === PACKAGE_JSON));

  if (changedFiles.length === 0) {
    return { selected: [...testFiles], skipped: [], reason: 'empty-diff' };
  }

  for (const f of changedFiles) {
    const hit = globals.find(g => matchGlob(f, g));
    if (hit) {
      return { selected: [...testFiles], skipped: [], reason: `global: ${f} matches ${hit}` };
    }
  }

  const selected: string[] = [];
  const skipped: string[] = [];
  const hits: Record<string, SelectionHit[]> = {};
  const removedPaths = options.diffMode === 'committed+uncommitted'
    ? new Set(changedFiles.filter(file => !existsSync(join(repoRoot, file))))
    : undefined;
  for (const t of testFiles) {
    const tsDeps = analyzeTestImports(t, repoRoot, removedPaths);
    const manualDeps = manual[t] ?? [];
    const found: SelectionHit[] = [];
    for (const f of changedFiles) {
      if (f === t) found.push({ file: f, via: 'self' });
      else if (tsDeps.includes(f)) found.push({ file: f, via: 'import' });
      else {
        const glob = manualDeps.find(g => matchGlob(f, g));
        if (glob) found.push({ file: f, via: 'declared', glob });
      }
    }
    if (found.length > 0) {
      selected.push(t);
      hits[t] = found;
    } else {
      skipped.push(t);
    }
  }

  if (selected.length === 0) {
    return { selected: [...testFiles], skipped: [], reason: 'no-match-fallback' };
  }

  return { selected, skipped, reason: 'diff', hits };
}

// ─── Base branch + diff ─────────────────────────────────────────────────

/**
 * Detect the base branch the current HEAD diverged from.
 *
 * Precedence: TOUCHFILES_BASE env (any ref, including stacked-branch
 * names) → origin/main → origin/master → main → master. Returns null
 * when none of those refs resolve — wrapper interprets as fallback 2
 * (run-all + log).
 */
export function detectBaseBranch(
  cwd: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const override = env.TOUCHFILES_BASE;
  if (override && override.trim() !== '') {
    const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--verify', override], {
      stdio: 'pipe',
      timeout: 3000,
    });
    if (r.status === 0) return override;
    return null;
  }
  for (const ref of ['origin/main', 'origin/master', 'main', 'master']) {
    const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--verify', ref], {
      stdio: 'pipe',
      timeout: 3000,
    });
    if (r.status === 0) return ref;
  }
  return null;
}

/**
 * `git diff base...HEAD --name-status` → list of changed paths. For
 * renames (R<percent>) and copies (C<percent>), BOTH the old and new path
 * are returned so a refactored file matches touchfile globs on either
 * side. Returns [] on git failure.
 */
export function getChangedFiles(baseBranch: string, cwd: string, options: { mode?: DiffMode } = {}): string[] {
  if (options.mode === 'committed+uncommitted') {
    const git = (args: string[]) => spawnSync('git', ['-C', cwd, ...args], {
      stdio: 'pipe', timeout: 5000, encoding: 'utf8',
    });
    // One status read sees staged, unstaged and untracked paths together even
    // when an edit moves to the index. NUL terminators preserve literal paths.
    const status = git(['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--untracked-files=all']);
    if (status.status !== 0) return [];
    const diff = git(['diff', '--name-status', '-z', `${baseBranch}...HEAD`, '--']);
    if (diff.status !== 0) return [];

    const paths = new Set(parseDiffNameStatus(diff.stdout, 'nul'));
    const fields = status.stdout.split('\0');
    for (let i = 0; i < fields.length - 1; i++) {
      const entry = fields[i];
      paths.add(entry.slice(3));
      if (/[RC]/.test(entry.slice(0, 2))) paths.add(fields[++i]);
    }
    return [...paths].sort();
  }
  const r = spawnSync(
    'git',
    ['-C', cwd, 'diff', '--name-status', `${baseBranch}...HEAD`],
    { stdio: 'pipe', timeout: 5000, encoding: 'utf8' },
  );
  if (r.status !== 0) return [];
  return parseDiffNameStatus(r.stdout);
}

/**
 * Parse `git diff --name-status` output. Tab-separated lines:
 *   M\tpath              — modify
 *   A\tpath              — add
 *   D\tpath              — delete
 *   T\tpath              — type change
 *   R<percent>\told\tnew — rename (returns BOTH paths)
 *   C<percent>\told\tnew — copy   (returns BOTH paths)
 */
export function parseDiffNameStatus(stdout: string, format: 'lines' | 'nul' = 'lines'): string[] {
  const out: string[] = [];
  if (format === 'nul') {
    const fields = stdout.split('\0');
    for (let i = 0; i < fields.length - 1;) {
      const status = fields[i++];
      out.push(fields[i++]);
      if (status.startsWith('R') || status.startsWith('C')) out.push(fields[i++]);
    }
    return out;
  }
  for (const raw of stdout.split('\n')) {
    if (!raw) continue;
    const parts = raw.split('\t');
    const status = parts[0] ?? '';
    if ((status.startsWith('R') || status.startsWith('C')) && parts.length >= 3) {
      const oldPath = parts[1];
      const newPath = parts[2];
      if (oldPath) out.push(oldPath);
      if (newPath) out.push(newPath);
    } else if (parts.length >= 2 && parts[1]) {
      out.push(parts[1]);
    }
  }
  return out;
}
