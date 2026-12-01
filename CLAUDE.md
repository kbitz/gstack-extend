# gstack-extend

Extension skills for gstack.

<!-- docs-ship:not-docs=docs/docs-ship.md -->

## Versioning

Release format: MAJOR.MINOR.PATCH (three-part; no suffixes).

This applies to gstack-extend's own VERSION from the first release cut from a
base containing this policy. This policy change itself ships under its base's
four-part policy. Keep legacy tags and records intact; consumer projects keep
their own schemes and init defaults. Source: `VERSION`. Release history:
`CHANGELOG.md`; acceptance: `docs/PROGRESS.md`; policy: `docs/SPEC.md`.

The first three-part release is a **0.x MINOR**, whatever the change type. Its
notes disclose the format switch, padded equality (`0.47.0 == 0.47.0.0`), unchanged
consumer schemes, and migration/recovery guidance linked to
`docs/installation.md#version-numbers`. Track 28A, which added this policy, is not that release.
The release owner confirms the SPEC policy amendment directly during shipping
before this policy counts for subsequent releases.

Cutover procedure (release stage only; choose X.Y.Z above every fetched tag):

```sh
git fetch --tags origin
git tag --merged HEAD --sort=-v:refname
# Inspect all tags too: an unmerged padded-equal tag is also a collision.
git tag --list
# Choose the next unused 0.x MINOR as X.Y.Z; replace the example before running.
RELEASE_VERSION=X.Y.Z
printf '%s\n' "$RELEASE_VERSION" > VERSION
bun -e 'const p = await Bun.file("package.json").json(); p.version = process.argv[1]; await Bun.write("package.json", JSON.stringify(p, null, 2) + "\n");' "$RELEASE_VERSION"
# Prepend ## [X.Y.Z] - YYYY-MM-DD to CHANGELOG.md with disclosure and migration notes.
EVALS_ALL=1 bun run test
# Run /ship: classify must return ALREADY_BUMPED; keep currentVersion.
# After authorized merge and auto-tag completion:
gh release view "v$RELEASE_VERSION"
# If auto-tag fell back to generated notes, fix CHANGELOG.md, then:
# gh release edit "v$RELEASE_VERSION" --notes-file <corrected-notes-file>
```

The release-manifest suite, run by `/ship-and-land` and `/docs-ship`, is the only
release ordering gate; auto-tag validates syntax only. It compares release tags
with padded numeric equality, rejects any local padded-equal tag unless it is
exactly `v<VERSION>` merged into HEAD, and requires a changed VERSION to exceed
the base VERSION and `origin/main`'s VERSION (merge `origin/main` first when
behind). It keeps four parts while the merge base lacks this marker, forbids
returning to four parts after a three-part top tag, and makes the first
three-part release the next 0.x MINOR above every fetched tag, with PATCH 0; a
fetched tag outside 0.x fails it until you delete the stray local tag. Against a
four-part base VERSION it reports incomplete tags (only pre-four-part tags
fetched) and stray three-part tags. Its policy base is
`git merge-base HEAD refs/remotes/origin/main` (`refs/remotes/origin/master`
fallback), never a same-named tag or branch, local main or `TOUCHFILES_BASE`;
fetch full history and tags if it reports missing inputs. The marker must stay in
a regular CLAUDE.md file: a symlinked CLAUDE.md (for example to AGENTS.md) fails
the gate until the suite changes. To amend the marker, change it here and the
suite's `FORMAT_MARKER` together; any base line starting `Release format:` keeps
three parts required. Plain `/ship` runs its tests before writing the version, so
after a `/ship` release commit run `TOUCHFILES_BASE=<pre-bump head> bun run test`
before pushing.

Upstream gstack `1.91.185.0` was qualified for `classify` (ALREADY_BUMPED across
cutover; FRESH on a three-part base) and `gstack-next-version` (micro, patch,
minor retain three parts). Repeat that isolated probe when installed gstack
changes; see `docs/acceptance/release-compatibility.md`. No version is reserved.

## Product scope and releases

Read docs/SPEC.md before roadmap, autoplan/planning, implementation, review or
release decisions. Its selected target, intended users, audience ceiling,
accepted limitations and release policy govern this project. Do not infer future
scale from backlog entries. Review findings need concrete impact on that target;
preserve approved scope unless the user explicitly changes it. Put unrelated
improvements in the backlog with a revisit trigger. A priority label alone is
not a launch gate. For version decisions, use the spec's policy and checkpoint
acceptance evidence instead of generic line-count, feature-size or Group-closure
heuristics. This project policy overrides those defaults in /ship; keep its
other release gates. A change that edits SPEC's release policy or adds
acceptance entries uses the base branch's policy, and its new entries count
only after the user confirms them directly. PROGRESS.md `## Acceptance` owns achieved stage and
evidence; SPEC owns definitions and target. Open a current supporting document
only when its listed role bears on the decision. Superseded plans/specs are
historical only: exclude them from routine discovery and backlog extraction.
Consult a named archive only for a specific unresolved historical question;
never use it to reintroduce scope or override the current spec.

When `/roadmap` runs on this repository, two extra rules apply. First, the
proposal `Summary` and the final report show each inbox item's filed priority
and where it landed (a Track ID, `Future`, or killed/discharged), so P0
placement is visible at a glance. Second, the run includes a scoped
README accuracy check comparing `README.md` against `setup`'s `SKILLS=( … )`,
the skill frontmatter, `bin/` command `--help` output, and the `CHANGELOG.md`
entries added since README's last commit (`git log -1 -- README.md`). Any
`README.md` fixes are a repo-local extension of `/roadmap`'s documentation
write set. They go in their own commit on the roadmap branch, never in
`/roadmap`'s Step 6 commit (whose staging list excludes `README.md`), and
`README.md` is added to the `/docs-ship` handoff's `Allowed files` (an unlisted
file is a scope finding). A README-only commit also triggers that handoff,
even when Step 6 has nothing to commit.

## Design

Skill prose owns judgment: classifying ambiguous input, placement, priority and
done-ness. Helpers (`bin/`, `src/`) do mechanics only: file edits, parsing and
pure lookups on structured input. A helper whose arguments make the skill
pre-classify ambiguous input before the call has the boundary in the wrong
place; move that judgment back into prose. Judgment criteria in prose stay
qualitative: a numeric trigger such as "three or more items make a new Track"
is the same mistake. Two cases count as mechanics: a lookup on a structured
value (`bin/roadmap-route`'s default for a source tag) and a configured limit a
tool enforces (the packer's `parallelism_cap`).

`docs/SPEC.md` requires no particular workspace host or orchestrator: one that
provides the orchestration contract's signals (SPEC O4) is supported through
that contract, and support claims name only the combinations actually
exercised. A rule about workspace lifecycle or storage (branches, worktrees,
archival, temporary files) is written against the contract, as in "in a
host-managed workspace (one the host or orchestrator marks as its own)", never
against a named host. Durable or temporary storage uses the state-root project
directory, then `~/scratch/`; no host-private directory is assumed. Existing
skill and helper text that names Paseo or Conductor, or Conductor's
`.context/`, is legacy until the ROADMAP Tracks that replace host-specific
branches with the generic contract land; add no new host-specific branch.

## Testing

Skill bodies (including frontmatter) must not use `$<digit>`, `$ARGUMENTS` or `${CLAUDE_*}` because hosts substitute them; use named shell variables and awk `$(0)`/`$(1)`/`$(2)` field expressions instead.

Run `bun install --frozen-lockfile` once per checkout before any test command. Both runtime and development need Bun 1.3.3+ (`package.json` `engines.bun`). The text `bun.lock` format alone needs Bun 1.2+. `marked` is pinned for runtime and Ajv 8 is pinned for development. Every `bin/` launcher that execs Bun (`roadmap-audit`, `roadmap-id`, `roadmap-pack`, `roadmap-touches`, `roadmap-renumber`, `roadmap-gh`, `todo-file`, `layout-scaffold`, `merge-gate`, `outside-review`, `secret-dispositions`, `docs-ship`, `pregate-deps`, `review-delegate`, `review-state`, `upstream-check`, `full-review-state-machines`) passes `--no-env-file --no-install --config=/dev/null`. `--no-install` landed in 0.3.0, `--config` in 1.0.0, and `--no-env-file` in 1.3.3 (earlier builds such as 1.2.0 and 1.3.2 silently ignore `--no-env-file` and still load `.env`). `setup`, `gstack-extend init`, and all 17 launchers enforce Bun >= 1.3.3 through `bin/lib/bun-prereq.sh` before writing or executing.

Setup and upgrade tests install packages in temporary checkouts using an isolated cache seeded from the development checkout. If Bun reports a missing `ajv` or `marked` package in the development checkout, rerun `bun install --frozen-lockfile` there.

For a fresh checkout, `scripts/full-suite.sh` is the one-command full run: it changes to the repository root, runs `bun install --frozen-lockfile`, then runs `EVALS_ALL=1 bun run test`, and exits with the suite's status; an install failure exits nonzero before any test runs. Execute `scripts/full-suite.sh` directly — it needs no shell wrapper, so a caller that runs commands without a shell can invoke it as a binary. Extra arguments are forwarded to `bun run test` unchanged, which enters the user-supplied-argv path below (`bun test` with those arguments instead of every test), so only the bare command is the full run.

`bun run test` runs `scripts/select-tests.ts`, which narrows by `git diff` against the detected base branch (`origin/main` → `origin/master` → `main` → `master`, override with `TOUCHFILES_BASE=<ref>`). Selection defaults to committed changes in `base...HEAD`. Set `TOUCHFILES_INCLUDE_UNCOMMITTED=1` to also include staged, unstaged, and untracked paths. Every `tests/*.test.ts` declares its dependencies via the static TS import graph plus a small manual map in `tests/helpers/touchfiles.ts` for non-TS deps (shell binaries, fixture trees, skill files, the `setup` script). Four safety fallbacks force a full run in either mode: empty diff, missing base, any global touchfile hit (`package.json`, `bun.lock`, `tsconfig.json`, `tests/helpers/{touchfiles,fixture-repo,run-bin}.ts`), and any non-empty diff that selects zero tests. A `package.json` change to its `version` field alone is not global: it selects the tests that declare `package.json`; a dependency, script or any other field change still runs everything. In opt-in mode the selector checks committed, staged, and working-tree versions of the manifest against the merge base before narrowing. User-supplied argv (`bun test --watch foo`) runs those arguments instead of the diff selection, and `EVALS_ALL=1` runs every test. To skip the wrapper unconditionally: `bun run test:full`. `/ship` invokes `bun run test`.

A diff selection prints `[select-tests]` lines naming each test file that ran and each one skipped, with the reason. Diff-evaluated runs, including fallbacks, name the active mode (`committed` or `committed+uncommitted`) in stderr and in the JSON report's `diffMode` field. A run of every file prints one line with that shared reason; `TEST_SELECTION_OUT=<file>` writes the report as JSON (`schema: select-tests/v1`), and that JSON lists each file. Arguments that are not only test file paths are not listed file by file. A run given only test file paths (pregate's `bun run test -- {files}`) is reported against the diff selection, naming any file the diff selects that the caller left out. A skipped file did not run: record it as skipped with its reason, never as passed, and never count a selected run as a full-suite run. Under `full-suite=final`, the one full run is `/ship-and-land`'s final pre-merge run on the final head: `EVALS_ALL=1 bun run test`. Preparation's main-suite run may stay a selection.

`bun run test` passes `--timeout 30000` (milliseconds per test) unless the caller sets `--timeout`, while a direct `bun test` and `bun run test:full` keep bun's 5 s per-test default and test helpers also have fixed spawn deadlines (for example `tests/helpers/run-bin.ts` and `tests/helpers/quota-env.ts`). When other sessions load the machine, any of these deadlines can fail a healthy test: check `uptime` first, rerun only the failing files once load drops or, for a bun per-test timeout, with `--timeout 30000`, and record both runs. A helper deadline may surface as a null-exit assertion failure; rerun it at low load, since bun's timeout does not extend it. Only an assertion failure unrelated to a timeout, or a failure that repeats at low load, establishes a test failure. A targeted rerun does not replace a required passing full-suite run.

A change to the `version` field alone in `package.json` selects `tests/bun-prereq.test.ts`, `tests/release-manifest.test.ts`, `tests/setup-init-wire.test.ts`, and `tests/update.test.ts`. A release-only diff that also changes `VERSION` and `CHANGELOG.md` selects `tests/telemetry-contract.test.ts` and `tests/telemetry.test.ts` as well. To select tests from a release-metadata delta on top of an already tested head, use `TOUCHFILES_BASE=<tested head> bun run test`.

`tests/skill-protocols.test.ts` holds the cross-skill protocol rules (shared blocks, cohorts, the extend-root resolver); each skill's own drift-locks live in `tests/skill-protocols-<skill>.test.ts`. `tests/skill-content.test.ts` holds the rules that read the real skill sources (no hardcoded `~/.claude/skills/` path, the generated host copies, the description limit, each skill's own telemetry blocks, the documented resume commands). Each split suite's manual entry lists every skill file it reads, and a suite that needs another skill names it with a literal path; `tests/touchfiles.test.ts` checks each list against the paths the suite names. A change to one skill file therefore selects that skill's suites, `tests/skill-content.test.ts` and the shared-rule suites (those declaring `skills/**`). `tests/setup-hosts.test.ts` no longer runs on skill edits; `tests/telemetry.test.ts` remains selected by `skills/full-review.md`, the canonical block source. Neither names another repo skill path, because pregate reads a quoted path or a `join()` of skill segments as a dependency. Both still run on `setup`, their declared `bin/` inputs and full runs; the manual map and import graph retain their other dependencies. A mechanics test that uses a real skill as input is therefore no longer guaranteed to run for that skill edit.

`.gstack/pregate.json` `dependencies` is the manual map inverted, so pregate's lane selection reads the same non-import edges. The map includes declared consumers of `package.json` and `bun.lock`. A lockfile change selects the setup and upgrade suites through this map. `bun run test` treats `bun.lock` and `tsconfig.json` as global inputs and runs the full suite. After editing `MANUAL_TOUCHFILES`, run `bun scripts/sync-pregate-deps.ts`; `tests/touchfiles.test.ts` fails while the copy is stale. Repair a pregate `PREGATE_NO_LANE` finding in `MANUAL_TOUCHFILES`, not in the JSON; a `glob: []` (no lane needed) entry is the exception, belongs in `.gstack/pregate.json`, and the sync keeps it. Pregate reads the base branch's copy, so a change takes effect there after it merges, and a PR that edits it needs `--policy-from head`, with one exception. The installed pregate lets a head policy only add test lanes and refuses a removed or renamed lane with `PREGATE_HEAD_POLICY_LOOSENS`, so a PR that renames or removes a pregate lane runs on the base policy, and its receipt records that reason, the lane-gap probe and `gstack-pregate validate`.

A pregate selection close to the whole suite can stay silent longer than pregate's 300 s default stall timeout (this repo's `.gstack/pregate.json` sets no `stall_timeout_s` or `timeout_s`), causing pregate to kill a healthy run as `PREGATE_STALLED`. Run a near-full-suite pregate selection with `--stall-timeout 0 --timeout 5400` (`0` disables the stall check, and `5400` seconds bounds each runner process instead of the 600 s default); these are this repository's values for the `--timeout <ample>` and `--stall-timeout` that `/review-and-prep` and `/ship-and-land` ask for, while `bun run test` remains the main test command.

`tests/touchfiles.test.ts` locks the selection contract — units, three structural invariants (every glob matches ≥1 file; every test reachable via import graph or manual map; every manual key resolves), a check that a `bin/lib/install-safety.sh` change selects `tests/lib-install-safety.test.ts` and `tests/update.test.ts`, a check that a `CLAUDE.md` change selects `tests/release-manifest.test.ts` (it reads the release-format marker) and a `docs/installation.md` change selects `tests/update.test.ts` (it locks the rollback steps), the per-skill, release and pregate-copy checks above, the skill-only checks (a skill edit selects the content, protocol and compliance suites and not the mechanics suites; pregate's literal scan finds no repo skill path in them; the full-suite fallbacks hold on the live map; the acceptance record keeps its statement), the selection report, and wrapper E2E scenarios covering the committed-diff default and the opt-in uncommitted mode, including all four fallbacks. When adding a test that consumes a non-TS file (shell bin, fixture tree, markdown), add an entry to `MANUAL_TOUCHFILES`. The I2 invariant catches the omission only for a test with no TypeScript imports; a test that imports any helper stays reachable without the entry, so diff selection can skip it when that file changes.

All tests live in `tests/*.test.ts` using `bun:test`.

The Markdown lexer shared by the ROADMAP and TODOS readers skips fenced and
indented code and HTML blocks, and preserves original source line numbers.

`tests/audit-snapshots.test.ts` is snapshot-based: each fixture under `tests/roadmap-audit/<name>/files/` is run through `bin/roadmap-audit`, and stdout is diffed against `expected.txt` (path-normalized, trailing-newline normalized). Stderr is asserted empty. To accept intentional behavior changes:

```sh
UPDATE_SNAPSHOTS=1 bun test tests/audit-snapshots.test.ts
git diff tests/roadmap-audit/   # review what audit behavior changed
```

`tests/audit-invariants.test.ts` is a structural-invariants safety net (NEW Track 3A). It walks every `expected.txt` and asserts every section has a `STATUS:` line, status values are in `CANONICAL_STATUSES`, MODE is last, and section order matches `CANONICAL_SECTIONS` (exported from `src/audit/sections.ts`). It trips on rubber-stamp `UPDATE_SNAPSHOTS=1` runs that scramble or drop sections.

`tests/audit-compliance.test.ts` is a structural-invariants safety net for gstack-extend itself (Track 4D). Five check groups: (A) frontmatter sanity for every `skills/*.md` (`---` fence, `name:` matches filename, non-empty `description:` of at most 1024 UTF-16 code units, `allowed-tools:` present); (B) `setup` ↔ `skills/*.md` symmetric (every name in `SKILLS=( … )` has a file, every file is in the array); (C) source-tag registry consistency — `REGISTERED_SOURCES` exported from `src/audit/lib/source-tag.ts` is the single source of truth, and `docs/source-tag-contract.md`'s grammar list must match it exactly; (D) `skills/full-review.md`'s severity names and definitions, finding fields, byte-identical agent-prompt heads and tails, and `files=` tag-value rule must match `docs/source-tag-contract.md` and `validateTagExpression`, and the contract's `defer=true` routing rows must match `routeSourceTag`; (E) skill argument substitution safety rejects reserved host placeholders anywhere in `skills/*.md`, including frontmatter. When adding a source tag, update both sides; when adding a skill, register it in `setup`'s `SKILLS=( … )` array.

When changing the installed skill list, update the independently hardcoded `tests/helpers/expected-setup-skills.ts` list too. The setup, update, and skill-protocol suites share it; `tests/skill-protocols.test.ts` compares it exactly against `setup`. Keep protocol cohorts explicit. The selector follows these TypeScript imports without manual touchfile entries.

Telemetry, SHARED protocol, and upgrade-preamble memberships are independent.
`TELEMETRY_SKILLS` and `PREAMBLE_SKILLS` cover all eleven setup skills; the SHARED
protocol cohort stays narrow. The seven utility/workflow skills may carry only the
upgrade-flow and telemetry SHARED markers.
Telemetry tests execute canonical skill blocks in independent processes, isolate
HOME and all state overrides, and test generated host copies without PATH wiring.
For telemetry changes run the telemetry, telemetry-contract, telemetry-doctor,
skill-protocols (every `tests/skill-protocols*.test.ts`), audit-compliance, setup-hosts, skill-content, setup-init-wire, touchfiles, quota,
and workflow-metrics suites explicitly. Diff selection defaults to committed
`base...HEAD`. The `TOUCHFILES_INCLUDE_UNCOMMITTED=1` opt-in also includes
staged, unstaged, and untracked paths.
See [docs/telemetry.md](docs/telemetry.md) for the local sink, doctor report, and
its separation from transcript-derived skill counts produced by other tools. `duration_s` is
session wall-clock, not model/token spend; skill-usage values above 86400 seconds
become null. Finish also appends a local-only provenance row (agent, model, effort
read from the harness's own session log; documented schema for external consumers) to
`~/.gstack-extend/analytics/stage-runs/<host>.jsonl` (historical rows in `stage-runs.jsonl`), gated by the `provenance` config key,
not gstack's tier.

Add a fixture by creating a new directory with a `files/` subtree (and optional one-line `args` file), then run `UPDATE_SNAPSHOTS=1` to seed `expected.txt`. New `PACKING` fixtures are top-level `tests/roadmap-audit/packing-*/` directories, such as `packing-ok/`.

`bin/roadmap-id`, `bin/roadmap-pack`, `bin/roadmap-touches`, and `bin/roadmap-renumber` are the work-item ID minting, packing, `_touches:` drift, and ID-rewrite CLIs (`src/audit/id-cli.ts`, `src/audit/pack-cli.ts`, `src/audit/touches-cli.ts`, `src/audit/renumber-cli.ts`). `bin/todo-file` (`src/audit/todo-file-cli.ts`) files one per-record intake entry with filer provenance; `todo-file --help` is the contract and `tests/todo-file.test.ts` locks it. `bin/roadmap-route` prints the KEEP / KILL / PROMPT default for one source tag (`bin/lib/source-tag.sh`). `pack --from <path>` / `--stdin` pack a draft; `BINS: EMPTY` means no unshipped Tracks and `BINS: CYCLE` is a `_blocked-by` loop. Group `_Depends on:` is output, not packer input. `pack --materialize` prints old implicit previous-Group edges. Packer tie-breaks by packIdent (scheduling touches + normalized title), never ID or live document order — rename and regroup must not change partitions. `_tombstone: N, M` reserves numbers; STRUCTURE fails an unshipped Group that reuses one. `touches drift --track <id>` unions merge-base..HEAD with the working tree. `touches report-cross-group` prints soft overlaps. `renumber --map old=new,…` rewrites Current Plan IDs in one atomic pass (lookarounds, not `\b`); dated-historical mentions stay put.

`bin/layout-scaffold` (`src/layout-scaffold/`) plans and applies the documentation-layout moves behind the audit's `DOC_LOCATION` and `DOC_TYPE_MISMATCH` suggestions: `plan` prints the directories to create, the moves and a plan ID, and `apply --plan-id <ID>` recomputes the plan and answers `STATUS: stale` if it changed. `layout-scaffold --help` is the contract; `tests/layout-scaffold.test.ts` locks it.

`bin/pregate-deps` (`src/pregate-deps/`, documented in [docs/pregate-deps.md](docs/pregate-deps.md)) scans a consumer repository's Python imports and writes or checks `.gstack/pregate.json` `dependencies` entries for modules under declared source roots (`src/` by default, or repeatable `--root DIR`). `pregate-deps --help` is the contract and `tests/pregate-deps.test.ts` locks it. This repository's own `.gstack/pregate.json` stays generated by `scripts/sync-pregate-deps.ts`, and fixture files under `tests/fixtures/pregate-deps/` keep the `.txt` suffix so this repository's pregate never selects a fixture `test_*.py`.

`bin/roadmap-gh` (`src/roadmap-gh/`, documented in [docs/plan-backends.md](docs/plan-backends.md)) reads the opt-in per-project `<!-- roadmap:plan_backend=files|mirror|github -->` marker (defaulting to `files`) and provides read-only `pull`, `plan`, and `doctor` inspection over GitHub Issues and Project v2 via `gh` without mutating GitHub or the repository work tree. `roadmap-gh --help` is the contract, and `tests/roadmap-gh.test.ts` runs offline against scrubbed fixtures under `tests/fixtures/roadmap-gh/`.

To regenerate the source-tag hash corpus (needed when bash `compute_dedup_hash` semantics change):

```sh
./scripts/regen-source-tag-corpus.sh
git diff tests/fixtures/source-tag-hash-corpus.json   # review hash drift
```

## Skill routing

When the user's request matches an available skill, ALWAYS invoke it using the Skill
tool as your FIRST action. Do NOT answer directly, do NOT use other tools first.
The skill has specialized workflows that produce better results than ad-hoc answers.

Key routing rules:
- Product ideas, "is this worth building", brainstorming → invoke office-hours
- Bugs, errors, "why is this broken", 500 errors → invoke investigate
- Ship, deploy, push, create PR → invoke ship
- QA, test the site, find bugs → invoke qa
- Code review, check my diff → invoke review
- Plan one small well-specified card in one session without the review pipeline, plan-track → invoke plan-track (works alone; upstream /autoplan runs the full review pipeline)
- Implement the plan, build this plan → invoke implement (targeted checks, then a fresh-session review-and-prep handoff)
- Review and prep, prepare a draft PR, get Greptile review before shipping → invoke review-and-prep (versioning stays with ship)
- Ship and land, finish a prepared PR → invoke ship-and-land (reuse verified evidence; run missing/stale stages, then land)
- Docs-only PR, ship docs, a /roadmap or /project-spec handoff → invoke docs-ship (narrow checks, receipt, any policy bump; at the merge gate, merges only on the user's word)
- Resume review and prep after manual testing, continue the paused draft PR → invoke review-and-prep with args "resume"
- Update docs after shipping → invoke document-release
- Weekly retro → invoke retro
- Design system, brand → invoke design-consultation
- Visual audit, design polish → invoke design-review
- Architecture review → invoke plan-eng-review
- Save progress, checkpoint, resume → invoke checkpoint
- Code quality, health check → invoke health
- Manual testing, "give me a test list", pair test → invoke pair-review
- Establish project outcomes, organize an existing project around its MVP, write a project spec → invoke project-spec
- Restructure TODOs, clean up roadmap, reorganize backlog, tidy docs → invoke roadmap
- Update roadmap, refresh roadmap, roadmap out of date → invoke roadmap with args "update"
- Full codebase review, "review everything", weekly review, what needs cleaning up → invoke full-review
- Upgrade gstack-extend, update gstack-extend, check for gstack-extend updates → invoke gstack-extend-upgrade
- Bootstrap a new project, scaffold project docs, onboard a project with gstack-extend → invoke gstack-extend-init

## Consumer independence

Describe consumers generically. No shipped code, docs, fixtures or release text names or requires personal tooling.

Quota fixtures: pipe `gstack-extend quota probe KIND --raw` directly into
`bun scripts/scrub-quota-fixture.ts` and save only the scrubber output. Never
paste a raw response into an agent session. Wrap scrubbed endpoint bodies in
`{status, delay_ms, error, body}` and run `bun test tests/quota.test.ts`.
