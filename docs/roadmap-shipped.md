# Shipped

## Shipped

### Phase 1: Bun Test Migration ✓ Shipped (v0.18.3 → v0.18.11.0)

**End-state:** `bun test` is the sole test entry point, all `scripts/test-*.sh` retired, `bin/roadmap-audit` is a 7-line POSIX-sh shim invoking `src/audit/cli.ts`, and the leverage patterns (touchfiles, audit-compliance) are adopted. Skill prose corpus + in-session judging shipped in Track 4C but was later removed in Track 7A as calibration theater (parent gstack project has no equivalent; the fixture genre didn't match real skill source-prose edits). Eval persistence was deferred to Future and remains deferred.

**Groups:** 1, 2, 3, 4 (sequential).

Suite 113s → 32s; audit snapshots 124s → 7.3s.

#### Group 1: Bun Test Toolchain ✓ Shipped (v0.18.3)
- Track 1A — **ID:** wi-691348 — _shipped (v0.18.3): bootstrap bun + port source-tag lib + tests_

#### Group 2: TypeScript Port of `bin/roadmap-audit` ✓ Shipped (v0.18.11.0)
- Track 2A — **ID:** wi-c5b514 — _shipped (v0.18.6.0): port `bin/roadmap-audit` to TypeScript_
- Track 2B — **ID:** wi-b1779b — _shipped (v0.18.11.0): cut `bin/roadmap-audit` over to TS implementation_

#### Group 3: Test Runner Migration + Invariants ✓ Shipped (v0.18.7.0)
- Track 3A — **ID:** wi-828c4e — _shipped (v0.18.7.0): migrate test runners + invariants test_

#### Group 4: Test Leverage Patterns ✓ Shipped (v0.18.11.0)
- Track 4A — **ID:** wi-a31074 — _shipped (v0.18.9.0): touchfiles diff selection_
- Track 4C — **ID:** wi-4afcc4 — _shipped (v0.18.11.0); removed in Track 7A: skill prose corpus + in-session judging routing rule_
- Track 4D — **ID:** wi-25ea93 — _shipped (v0.18.10.0): audit-compliance test for gstack-extend invariants_

#### Group 5: Install Pipeline ✓ Shipped (v0.18.14.0)
- Track 5A — **ID:** wi-29c6d6 — _shipped (v0.18.14.0): install pipeline polish — 3 of 5 originally-planned tasks landed (preamble probe pattern, doc-type detection heuristic, setup symlink hardening); 2 deferred tasks (layout scaffolding, update-run dir propagation) routed to Project Bootstrapping (now Group 10 in Shipped, Group 12 in Current Plan)._

#### Group 6: Audit Polish + Track 5A Test Follow-ups + /roadmap v2 Cutover ✓ Shipped (v0.18.16.0 → v0.19.0.0)
- Track 6A — **ID:** wi-44bb9b — _shipped (v0.18.19.0): STALENESS → VERSION_TAG_STALENESS rename + STATUS warn fix_
- Track 6B — **ID:** wi-0c896e — _shipped (v0.18.18.0): Track 5A test follow-ups_
- Track 6C — **ID:** wi-f8bee5 — _shipped (v0.18.16.0–v0.18.17.0): /roadmap-new refactor + ID-renames helper + ROADMAP v2 migration_
- Track 6D — **ID:** wi-92a2fa — _shipped (v0.19.0.0): /roadmap-new → /roadmap cutover, drop v1 grammar_

#### Group 7: Hotfix: `/pair-review` Cross-Branch Resume ✓ Shipped (v0.19.0.1)
- Track 7A — **ID:** wi-c75a20 — _shipped (v0.19.0.1): /pair-review never offers to resume cross-branch sessions (#76)_

#### Group 8: `/pair-review` Concurrent Sessions Across Branches ✓ Shipped (v0.19.1.0)
- Track 8A — **ID:** wi-96da25 — _shipped (v0.19.1.0): /pair-review supports concurrent sessions across branches (#77)_

#### Group 9: Tighten `git commit` Failure Handling ✓ Shipped (v0.19.2.0)
- Track 9A — **ID:** wi-3c1154 — _shipped (v0.19.2.0): surface git commit failure output + drop skill-prose-corpus (#78)_

#### Group 10: Project Bootstrapping — Layout Scaffolding ✓ Shipped (v0.19.3.0)
- Track 10A — **ID:** wi-b8c919 — _shipped (v0.19.3.0): Layout Scaffolding skill section + audit gap fixes (#79)_

#### Group 11: New Skill `/gstack-extend-upgrade` ✓ Shipped (v0.20.0.0)
- Track 11A — **ID:** wi-0c7b65 — _shipped (v0.20.0.0): /gstack-extend-upgrade skill + consolidate upgrade flow (#80)_

#### Group 12: `gstack-extend init <project>` Scaffold ✓ Shipped (v0.21.0.0)
- Track 12A — **ID:** wi-545c3e — _shipped (v0.21.0.0): gstack-extend init <project> + skill — full bootstrap (starter ROADMAP/CLAUDE/CHANGELOG/TODOS/PROGRESS/VERSION, docs/ layout, project registry, post-render audit gate), setup CLI symlink + self-registration (#83)_

#### Group 13: Telemetry Parity with Gstack ✓ Shipped (v0.22.0.0)
- Track 13A — **ID:** wi-6a5a34 — _shipped (v0.22.0.0): bin/gstack-extend-telemetry wrapper + canonical preamble/epilogue blocks in 5 skill files. Every extend skill activation now writes start + end lines to ~/.gstack/analytics/skill-usage.jsonl with extend:<skill> name and source:gstack-extend field; cross-machine retro tooling and /retro pick up extend activity with zero downstream changes. Wrapper falls back silently when gstack isn't installed. Drift-lock test extracts canonical blocks from skills/full-review.md and asserts each other skill embeds the templated variant. Opportunistic contract test catches future gstack flag renames._

#### Group 14: Fix `parsers-roadmap` Group 6 Completeness Failure ✓ Shipped (v0.22.0.2)
- Track 14A — **ID:** wi-905b02 — _shipped (v0.22.0.2): dropped volatile live-ROADMAP assertions; added a synthetic state-section enclosure fixture. Parser untouched._

#### Group 15: Canonical Locks ∥ Migrations ✓ Shipped (v0.24.3.0 → v0.24.6.0)
- Track 15A — **ID:** wi-062c8e — _shipped (v0.24.3.0): SHARED:conductor-visibility-head lock in four skills, exact-set advisory/fail section-list drift test, shared `parseSetupSkills` helper with explicit SETUP/PROTOCOL/PREAMBLE/CONDUCTOR cohorts (#94)_
- Track 15B — **ID:** wi-5eae33 — _shipped (v0.24.5.0 → v0.24.6.0): `bin/lib/run-migrations.sh` version-windowed runner + applied/failed ledger + MIGRATION_WARN in /gstack-extend-upgrade (#96); hop-from persistence and non-semver failed-ledger retry (#98)_
- _Tracks 15C, 15D, 15E never shipped under this number; re-packed 2026-09-24 as 16F, 18A, 16E. The same regen moved earlier Current Plan IDs: 16A→17C (trim pair-review), 16B→17D (trim full-review), 16C→17E (trim review-apparatus), 16D→17F (trim test-plan), 16E→19A (layout-scaffold extract), 17A→19B (skill template)._

#### Group 16: Contract Revalidation ∥ Review Independence ∥ Merge Gate ∥ Preamble Hardening ∥ Init Polish ✓ Shipped (v0.29.2.0 → v0.32.1.0)
- Track 16A — **ID:** wi-22bc48 — _shipped (v0.32.1.0): telemetry and execution-provenance contracts revalidated against emitted rows; join contract and observed-coverage record in `docs/telemetry.md`, locked by `tests/telemetry-contract.test.ts` (#116)_
- Track 16B — **ID:** wi-e6ac51 — _shipped at limited scope (v0.29.3.0): `docs/designs/review-independence.md` defines the independence rule, static voice map, reference evaluator and corrected metadata reconstruction. The measured composition was not established; the empirical study is deferred in `docs/roadmap-future.md` (#111)_
- Track 16C — **ID:** wi-c86758 — _shipped (v0.30.0.0): shadow-only `bin/merge-gate` with a complexity budget, versioned verdicts and preserved decision-time evidence (#112)_
- Track 16D — **ID:** wi-fb871d — _shipped (v0.29.4.0): upgrade and init preambles resolve only an absolute, verified extend root; test cleanup moved to `afterAll`; the native Cursor host landed in the same PR (#113)_
- Track 16E — **ID:** wi-163abd — _shipped (v0.29.2.0): init test coverage, shared `mkScope` helper, template selection from the canonical file list, fail-soft setup self-registration (#110)_
- _The 2026-09-26 re-pack (#115) relabeled these 16D→16A, 16E→17A, 16C→17B and 16A→17C, three of them after they had shipped. No PR shipped under the new labels; the Track 16D test names, the PROGRESS rows and the TODOS tags use the IDs above. Older test comments from #94 (2026-08-15) use an earlier numbering in which 16A–16D were skill-file trims and 17A was the skill template. No Group 17 shipped._

#### Group 18: Review-and-Prep Hardening ∥ Telemetry Follow-ups ∥ Skill-File Trims ∥ Layout Preflight ∥ Description Cap ✓ Shipped (v0.32.1.1 → v0.33.0.0)
- Track 18A — **ID:** wi-8c6759 — _shipped (v0.32.4.0): `/review-and-prep` asks when a Greptile run fails, never appears, stalls, or reviewed a commit no longer on the branch; each Greptile-once and pause/resume gap it took from the PR #102 adversarial pass ends in a user decision, with drift-locks (#120)_
- Track 18B — **ID:** wi-d4d9d4 — _shipped (v0.32.5.0): telemetry finds gstack's helpers on Codex, OpenCode and Cursor; a start-less finish no longer adopts another session's handoff; a cross-root finish writes nothing; uninstall removes both shared links (#118)_
- Track 18C — **ID:** wi-70a5b2 — _shipped (v0.32.3.0): `/full-review` trimmed to current severity names and one closing question (#121)_
- Track 18D — **ID:** wi-d31b80 — _shipped (v0.32.1.1): duplicated `/pair-review` prose trimmed; behavior and protected blocks unchanged (#117)_
- Track 18E — **ID:** wi-ae8849 — _shipped (v0.32.2.0): realpath containment preflight in the Layout Scaffolding skill prose (#119)_
- Track 18F — **ID:** wi-9bda84 — _shipped (v0.33.0.0): compliance and setup tests share a bounded frontmatter reader and enforce the repository's normalized 1024 UTF-16-code-unit description cap, with parsing and boundary fixtures (#122)_
- _Planned on 2026-09-24 as 17A, 17B, 17D, 17C and 18A; the 2026-09-26 re-pack gave 18A–18E these IDs before any shipped, and carried 18F over from the retired 17F's description-cap task._

#### Group 21: Audit Gate ✓ Shipped (v0.29.1.0)
- Track 21A — **ID:** wi-ce751e — _shipped (v0.29.1.0): DOC_LOCATION's `docs/`-absent finding fires only on a repo-local `bin/roadmap-audit` file; MIGRATION_NEEDED names the archived spec (#109). Planned as 16F._
- _Groups 19 and 20 never shipped under those numbers; re-packed 2026-09-30 as 22C + 25A (layout-scaffold helper, then its callers), 26B (skill template), 26A (capability table) and 22B (roadmap closure)._

## Individual Track history

### Track 22A: Version stage-runs rows and publish their schema ✓ Shipped (v0.33.4.0)
_id: wi-152f0d_
- 2026-10-02: merged [PR #127](https://github.com/kbitz/gstack-extend/pull/127) (commit `eb3bd7c`); verified land-time Track 22A, original Group 22. Introduced under this ID on 2026-09-30 in `756e566`; no later relabel before landing.
- 39/39 approved requirements verified; schema, writer, validator and selected-upstream compatibility delivered. Native onboarding time remains unmeasured, with no manual gate in the approved scope.

## Individual Track history

### Track 22B: Reconcile shipped-Track closure with PACKING ✓ Shipped (v0.33.5.0)
_id: wi-a77704_
- 2026-10-02: merged [PR #126](https://github.com/kbitz/gstack-extend/pull/126) (commit `7af457b`); verified land-time Track 22B, original Group 22. Introduced under this ID on 2026-09-30 in `756e566`; no later relabel before landing.
- 38 verified and 18 attended-acceptance obligations explicitly deferred by the user. Policy and parser evidence are complete; the installed-skill acceptance cases are scheduled as Current Plan Track 25B and are not claimed as passed.

## Individual Track history

### Track 22C: Layout Scaffolding executable helper ✓ Shipped (v0.34.0.0)
_id: wi-109882_
- 2026-10-02: merged [PR #128](https://github.com/kbitz/gstack-extend/pull/128) (commit `217d630`); verified land-time Track 22C, original Group 22. Introduced under this ID on 2026-09-30 in `756e566`; no later relabel before landing.
- 126 verified requirements and three explicit deferrals: caller integration remains Future ("Route Layout Scaffolding and init through the helper"); archive routing (X10) and relative-link warnings (X11) remain Future. Native owned CLI fixtures support helper acceptance.

## Individual Track history

### Track 22D: `/full-review` run-state and template fixes ✓ Shipped (v0.33.2.0)
_id: wi-db2fb2_
- 2026-10-02: merged [PR #125](https://github.com/kbitz/gstack-extend/pull/125) (commit `930d3d0`); verified land-time Track 22D, original Group 22. Introduced under this ID on 2026-09-30 in `756e566`; no later relabel before landing.
- All 22 approved ENG items completed, including release text. Shell block execution and structural locks support this prose contract; end-to-end agent resume/concurrency is deferred to the session helper.

## Individual Track history

### Track 22E: Greptile lifecycle decision core with scenario tests ✓ Shipped (v0.34.5.0)
_id: wi-faec2e_
- 2026-10-06: merged [PR #130](https://github.com/kbitz/gstack-extend/pull/130) (commit `ddb63cb`); verified land-time Track 22E, original Group 22. Introduced under this ID on 2026-09-30 in `756e566`; no later relabel before landing.
- 44 verified and 31 user-deferred matrix rows under the approved core-only scope. Adoption and retained findings remain active prerequisites; the dropped human first-use check has no timing claim. Core policy is still pre-0.34.4.0 until the deferred repair (Future, "Bring the Greptile core up to the current approved policy").

## Individual Track history

### Track 22F: Setup host-safety follow-ups ✓ Shipped (v0.34.2.0)
_id: wi-c0b528_
- 2026-10-06: merged [PR #129](https://github.com/kbitz/gstack-extend/pull/129) (commit `a289753`); verified land-time Track 22F, original Group 22. Introduced under this ID on 2026-09-30 in `756e566`; no later relabel before landing.
- 15/15 approved items verified. The user accepted the named final documentation-audit freshness limitation; three retained preserved-copy/reporting follow-ups remain active work. No claim that shared copies auto-heal.

## Individual Track history
_tombstone: 22_

- 2026-10-08: all six original Group 22 Tracks independently recorded above; no active pin declared. Prefix 22 is retired.

## Individual Track history

### Track 23A: Repair quota fixture paths for Paseo worktrees ✓ Shipped (v0.36.1.0)
_id: wi-f41fbf_
- 2026-10-08: merged [PR #135](https://github.com/kbitz/gstack-extend/pull/135) (commit `a25f8f1`); verified land-time Track 23A, original Group 23. Introduced under this ID on 2026-10-08 in `5b6e516`; no later relabel before landing. The ID had earlier labeled the unrelated `/pair-review` resume Track (2026-09-30, `756e566`), which remains unshipped.
- Plan completion passed: 25 items done and 1 user-approved change (a `docs/TODOS.md` backlog note beyond the `tests/quota_cases.py` fence). Independent literal path profiles cover ordinary and dot-directory checkouts; production slug normalization is unchanged. Native host and provider acceptance stay with their SPEC/PROGRESS owners.

## Individual Track history

### Track 23B: Read the Conductor store shape in `cursor_turns()` ✓ Shipped (v0.36.2.0)
_id: wi-f7f66c_
- 2026-10-09: merged [PR #136](https://github.com/kbitz/gstack-extend/pull/136) (commit `faa17ac`); verified land-time Track 23B, original Group 23. Introduced under this ID on 2026-10-08 in `5b6e516`; no later relabel before landing.
- 56/56 approved plan items verified (T01–T42, R01–R14). Fixtures cover epoch-millisecond times and list-valued params in the NDJSON store shape. T42's in-PR obligation (handoff and procedure) was met; its native receipt was a separate post-install gate. Receipt 1 (2026-10-09) was negative: current Conductor builds write SQLite shards this reader does not read. The follow-up is the SQLite store-reader Track (Track 23G as of 2026-10-09). O4 is not awarded.

## Individual Track history

### Track 23C: Make preserved skill copies visible to older upgrade sessions ✓ Shipped (v0.36.4.0)
_id: wi-752c2f_
- 2026-10-09: merged [PR #138](https://github.com/kbitz/gstack-extend/pull/138) (commit `d5dbf98`); verified land-time Track 23C, original Group 23. Introduced under this ID on 2026-10-08 in `5b6e516`; no later relabel before landing.
- Plan completion: 56 of 57 approved items done at review; the remaining partial item closed in `5d130df`. Tests cover an upgrade followed by an older preamble, and retired copies. Real-host upgrade and recovery acceptance stays with the host qualification Tracks (28A and 28B as of 2026-10-16).

## Individual Track history

### Track 23D: `/pair-review` resume routing, safe archive and tag values ✓ Shipped (v0.36.6.0)
_id: wi-e864ed_
- 2026-10-11: merged [PR #141](https://github.com/kbitz/gstack-extend/pull/141) (commit `7773b3f`); verified land-time Track 23D, original Group 23. Labeled Track 23A on 2026-09-30 (`756e566`) and relabeled 23D on 2026-10-08 (`5b6e516`).
- 58 of 58 approved items verified, none deferred. On 2026-10-09 the user approved one reworded task: pair-review tags carry no `files=` key, instead of joining safe paths with pipes. Installed-agent acceptance stays with the host qualification Tracks.

## Individual Track history

### Track 23G: Read the SQLite Conductor store shape in `cursor_turns()` ✓ Shipped (v0.36.7.0)
_id: wi-136301_
- 2026-10-12: merged [PR #140](https://github.com/kbitz/gstack-extend/pull/140) (commit `07412e5`); verified land-time Track 23G, original Group 23. Introduced under this ID on 2026-10-09 in `1c75186`; no later relabel before landing.
- 68 of 68 approved items verified, none deferred; the 0.36.7.0 CHANGELOG names both supported layouts (NDJSON and SQLite `index.db`). `active_run_id` is not used as a tiebreaker (plan decision D6). Coverage was 77% against an 80% target, a risk the user accepted. The owner-side gate that was never part of Done when stays open: T42 native receipt 2 and the row-interpretation check, now carried by the Conductor qualification Track (28A as of 2026-10-16). O4 is not awarded.

## Individual Track history

### Track 23F: Allow the first roadmap audit in an untagged project ✓ Shipped (v0.36.9.0)
_id: wi-c27a24_
- 2026-10-16: merged [PR #144](https://github.com/kbitz/gstack-extend/pull/144) (commit `73188a4`); verified land-time Track 23F, original Group 23. Introduced under this ID on 2026-10-08 in `5b6e516`; no later relabel before landing.
- 25 of 25 in-scope items verified, including a fresh-init audit assertion; invalid versions and mismatched existing tags still fail. User-approved edits to `skills/roadmap.md` and `tests/skill-protocols.test.ts` fell outside the declared footprint. The installed `/roadmap` check stays with the planning qualification Track (25B).

## Individual Track history

### Track 23E: Keep task sizing and deferred revisit triggers visible ✓ Shipped (v0.36.10.0)
_id: wi-fe1c78_
- 2026-10-16: merged [PR #145](https://github.com/kbitz/gstack-extend/pull/145) (commit `7a887ef`); land-time Track 23E, original Group 23. Introduced under this ID on 2026-10-08 in `5b6e516`; no later relabel before landing.
- The approved-scope completion matrix reports 44/44 requirements verified. Merged code covers whole-marker task sizing and missing-trigger indexing; the skill includes the context-preserving migration. Installed-agent behavior is not claimed from fixtures: the existing planning qualification Track retains its 18 attended cases and now includes the trigger-migration inbox scenarios.

## Individual Track history

### Track 23H: Collision-safe and idempotent telemetry run identity ✓ Shipped (v0.36.11.0)
_id: wi-77ef8c_
- 2026-10-17: merged [PR #146](https://github.com/kbitz/gstack-extend/pull/146) (commit `8f79dd2`); land-time Track 23H, original Group 23. Introduced as Track 24A on 2026-10-08 in `5b6e516`, relabeled 23H by the 2026-10-16 regeneration included in the merged change.
- The approved revision-1 completion matrix reports 55/55 requirements verified, including persistent launch work-item identity and explicit retry behavior. The approved limits for indistinguishable implicit finishes and uncertain delivery remain limits, not exact-attribution claims. Doctor and abandoned-handoff retention remain deferred; host identity, pause/resume and installed host acceptance remain Current Plan work.

## Individual Track history

### Track 23I: Publish and enforce the external stage-handoff contract ✓ Shipped (v0.36.13.0)
_id: wi-0461e7_
- 2026-10-19: merged [PR #148](https://github.com/kbitz/gstack-extend/pull/148) (commit `1f828ef`); land-time Track 23I, original Group 23. Introduced as Track 24B on 2026-10-08 in `5b6e516`, relabeled 23I by the 2026-10-16 regeneration in `8f79dd2`.
- The approved completion matrix reports 47/47 requirements verified with no in-scope deferrals. The versioned document, four producer references, compatibility anchors and fixture classifier are delivered. This was the owner-approved documentation/fixture scope; it does not establish live external-consumer or host acceptance, which remains with the two host qualification Tracks. Residual parser and pause-detector follow-ups remain in TODOS.

## Individual Track history
_tombstone: 23_

- 2026-10-19: all nine original Group 23 Tracks have individual landed receipts; no active pin is declared. Prefix 23 is retired. Existing owner acceptance obligations remain with their named qualification work.

## Individual Track history

### Track 24A: Measure review and release phases without changing their gates ✓ Shipped (v0.36.16.0)
_id: wi-25ddbe_
- 2026-10-20: merged [PR #151](https://github.com/kbitz/gstack-extend/pull/151) (commit `edc5df5`); verified land-time Track 24A, original Group 24. Introduced under this ID on 2026-10-20 by the regeneration squashed into the same commit; no later relabel before landing. The ID had earlier labeled the host-provenance Track (2026-10-17 to 2026-10-19), which landed separately as 26A.
- The approved plan's completion matrix reports 66 VERIFIED and 0 deferred. The installed two-wrapper smoke, Linux paths and the five-minute first-user target were recorded as evidence limits, not requirements. Reader-cardinality follow-ups went to TODOS under the owner's stop rule; the helper-slimming advisories went there because the owner kept the new module unchanged before first use.

## Individual Track history

### Track 25A: Keep acceptance records separate from release-history appends ✓ Shipped (v0.36.17.0)
_id: wi-0886fc_
- 2026-10-20: merged [PR #152](https://github.com/kbitz/gstack-extend/pull/152) (commit `45a60d1`); verified land-time Track 25A, original Group 25. Introduced as Track 24C on 2026-10-08 in `5b6e516`, relabeled 24B on 2026-10-17 (`8f79dd2`) and 25A on 2026-10-20 (`edc5df5`).
- HOLD SCOPE approved plan plus in-session decisions D1–D7: `/roadmap` Step 4 names the release-history destination, preserves every `## Acceptance` byte in either table ordering, stops on a missing or ambiguous destination and checks the delegated append against a baseline; a protocol lock pins the rules. `tests/helpers/touchfiles.ts` was an intentional fourth file. The user deferred an executable Acceptance-byte guard, heading convergence and listed edge cases (D01, D02, D5/D6, D07). Installed-agent proof was carried by Track 26B.

## Individual Track history

### Track 26A: Version provenance for both hosts and stable releases ✓ Shipped (v0.37.0.0)
_id: wi-519803_
- 2026-10-21: merged [PR #155](https://github.com/kbitz/gstack-extend/pull/155) (commit `cffe446`); verified land-time Track 26A, original Group 26. Introduced as Track 25A on 2026-10-08 in `5b6e516`, relabeled 24A on 2026-10-17 (`8f79dd2`) and 26A on 2026-10-20 (`edc5df5`).
- 29 VERIFIED (28 approved plan items plus approved runner exception R1): stage-runs schema v2 with `workspace_host` and `host_agent_id` from explicit Paseo/Conductor markers (default and custom roots in fixtures), a three- or four-part `producer_version`, saved-row retry and reserved `blocked`/`requested` vocabulary. The user explicitly deferred three items: installed Paseo/Conductor host acceptance (DFR1, retained in Tracks 30B and 30C), the full updater, tagging and three-part transition (DFR2, retained in Tracks 28A and 30C) and the release owner's reader-compatibility check and schema publication (DFR3, scheduled in Track 28A by the 2026-10-23 regeneration). No acceptance checkpoint is awarded.

## Individual Track history

### Track 26B: Qualify installed planning and adoption behavior ✓ Shipped (v0.40.0.1)
_id: wi-940d58_
- 2026-10-22: merged [PR #159](https://github.com/kbitz/gstack-extend/pull/159) (commit `e1b9605`); verified land-time Track 26B, original Group 26. Introduced as Track 25B on 2026-10-08 in `5b6e516`, relabeled 26B on 2026-10-20 (`edc5df5`).
- `docs/acceptance/planning.md` records 27 operator-executed rows (the 18 recovered PR #126 roadmap cases, TM1–TM7 and PS1–PS2), all passed with no blocking hold. On 2026-10-22 the owner replaced the human comprehension, effort and timing checkpoints with an independent adversarial technical review (DX8, DX9, E5, TM7, PS1 and PS2 deferred by the user); those human measurements stay unmeasured. PR #159 awarded no O2 acceptance; the owner accepted O2 separately on 2026-10-23 (PROGRESS `## Acceptance`).

## Individual Track history
_tombstone: 24, 25, 26_

- 2026-10-23: every original Group 24 (24A), Group 25 (25A) and Group 26 (26A, 26B) Track has an individual landed receipt; no active pin is declared. Prefixes 24, 25 and 26 are retired. Owner acceptance obligations stay with their named qualification work.

## Individual Track history
_tombstone: 28_

### Track 28A: Verify the three-part release and upgrade transition ✓ Shipped (v0.47.0.0)
_id: wi-207958_
- 2026-10-24: merged PR #168, commit `36546193f1957bd4c58e563ad09f607b3b154e35`; verified land-time Track 28A, Group 28. Introduced as the release-compatibility Track in the 2026-10-08 spec adoption (`5b6e516`), relabeled 28A in the 2026-10-23 regeneration (`f02bc51`).
- Approved candidate-only scope: legacy upgrade/migration/rollback, version and tag controls, stable-surface v2 reader check and policy instructions. The prepared receipt covers T1–T8, AC1–AC3 and U1/U2 (13 VERIFIED), corroborated by merged code and `docs/acceptance/release-compatibility.md`. The source record distinguishes isolated candidate/fixture proof from live publication and host acceptance.
- The owner confirmed the policy during shipping. The final full-suite run timed out under load and the owner directed the merge, as the merge commit records; this receipt does not relabel that run as passed. The published three-part upgrade, full O5.1 catalog and O1/O3/O4 host acceptance remain scheduled. O5 is not awarded. Historical version/tag records stay intact.

## Individual Track history
_tombstone: 29_

### Track 29A: Check installed upstream contracts at launch ✓ Shipped (v0.49.0)
_id: wi-3eb2cc_
- 2026-10-25: merged [PR #171](https://github.com/kbitz/gstack-extend/pull/171) (commit `02ecf9d`); verified land-time Track 29A, Group 29. Introduced under this ID in the 2026-10-25 efficiency-program regeneration (`3cd166c`) and unchanged through `18abba7`; declared In Progress by the owner on 2026-10-25.
- The preparation receipt reconciled 58 rows of the approved plan with no deferred scope: 56 VERIFIED and 2 PARTIAL, both waiting only on the head-policy pregate run, which the ship record shows ran (`--policy-from head`, `gstack-pregate verify` ok). `bin/upstream-check` reports OK/DRIFT for wrapper anchors, helper exports, classifier goldens and lean criteria with a documented exit table, a measured startup profile and the 120-minute lease limit (`docs/upstream-check.md`). Final full suite on the release head: 4220 passed, 0 failed. The check is advisory and caller-run; no skill invokes it yet.

## Individual Track history
_tombstone: 30_

### Track 30A: Repair a test-only final-gate failure without capping the review ✓ Shipped (v0.50.0)
_id: wi-d3e800_
- 2026-10-26: merged [PR #172](https://github.com/kbitz/gstack-extend/pull/172) (commit `669ce6b`); verified land-time Track 30A, Group 30. Introduced under this ID on 2026-10-25 (`18abba7`); no later relabel before landing.
- The preparation receipt's completion matrix reports 39/39 VERIFIED, 0 deferred by the user. The repair ships behind `final-gate-repair=tests-docs` on the `Review policy:` line (the light default does not enable it), with the older-producer fallback documented; cycle 1 records the full-review baseline the repair-only continuation guard reads, and `/ship-and-land` still refuses a stopped draft. Final full suite: 4252 passed, 0 failed. Installed-agent behavior and public-default evidence were excluded from scope and are not claimed.

## Individual Track history
_tombstone: 31, 32_

### Track 31A: Record truthful timing and isolate synthetic metrics ✓ Shipped (v0.51.0)
_id: wi-26c9da_
- 2026-10-26: merged [PR #174](https://github.com/kbitz/gstack-extend/pull/174) (commit `9d0c8dc`); verified land-time Track 31A, Group 31. Introduced under this ID and title in the 2026-10-25 efficiency-program regeneration (`3cd166c`); declared In Progress by the owner on 2026-10-26 with no relabel before landing.
- The preparation receipt's completion matrix reports 59 rows: 54 VERIFIED and 5 DEFERRED BY USER (owner, 2026-10-26). Wrapper span helpers, truthful read projection (untimed work reads as unknown, never a false zero), isolated examples and the real-store test guard shipped. The deferred rows are installed-wrapper span timing (AC1), the remaining host check (C10), live timestamp extraction (D9) and voice-dispatch timing (E11), all revisited on the first real wrapper runs after the release, plus AC4: the fixture-shaped writer was traced to production wrappers with no synthetic writer, and the ID-shape path is mitigated by a drift-locked rule that the same post-release check validates; the card's unresolved-writer clause is therefore not open. They remain in Future ("Track 31A installed-wrapper follow-up"). Final full suite: 4301 passed, 8 skipped, 0 failed; no CI ran on the head. The final outside voice stayed uncredited and the documentation audit stayed partial under the owner's recorded exception, so no installed-host or 1.0 acceptance is claimed.

### Track 32A: Record a usable full-review baseline when cycle 1 reproduced defects ✓ Shipped (v0.51.1)
_id: wi-34e24b_
- 2026-10-26: merged [PR #176](https://github.com/kbitz/gstack-extend/pull/176) (commit `2280a01`); verified land-time Track 32A, Group 32. Introduced under this title in the 2026-10-26 regeneration (`69d5ca5`); no relabel before landing.
- The completion matrix reports every row VERIFIED (AC1–AC5, D01–D25 and V01, no deferred scope): a full cycle 1 whose reviewers all completed and whose probes ran to a result keeps a usable baseline once a later in-cap delta reviews the fixes, a genuinely incomplete cycle 1 still holds repair-only, and the author, tree, count and anchor guards are unchanged. Final full suite on the release head: 4306 passed, 8 skipped, 0 failed. The ten follow-ups the approved plan left out of scope are in Future ("Reproduced-defect baseline follow-ups"). Static locks do not prove an installed agent executing the protocol; no such claim is made.

### Track 32B: Keep /implement on targeted checks inside its turn, with explicit handoff counts ✓ Shipped (v0.52.0)
_id: wi-bcfa98_
- 2026-10-27T03:12Z (released as 0.52.0, dated 2026-10-26): merged [PR #177](https://github.com/kbitz/gstack-extend/pull/177) (commit `b448e2e`); verified land-time Track 32B, Group 32. Introduced as the `/implement` Track in the 2026-10-25 scheduling (`18abba7`) and retitled with the owner-approved `/implement` edits in the 2026-10-26 regeneration (`69d5ca5`); same label throughout.
- All seven Track 32B items and AC1–AC5 are VERIFIED in the preparation matrix; 0 deferred, 0 blocked. `/implement` waits for its own targeted check inside the turn and treats the plan's verify command as a selection, and every successful handoff prints `DEFERRED BY USER <n>` and `BLOCKED <n>`, zeros included. The release also graduated `/autoplan-lean`, `/docs-ship` and `/gstack-extend-init` from beta (owner decision, 2026-10-26), which supersedes the Future item that waited on a first measured `/autoplan-lean` run. Final full suite: 4367 passed, 8 skipped, 0 failed. Live Claude and Codex adoption is post-release observation under the accepted d38 decision; no installed-host acceptance is claimed.

## Individual Track history
_tombstone: 47_

### Track 47A: Let /docs-ship merge on the user's explicit word ✓ Shipped (v0.53.0)
_id: wi-197536_
- 2026-10-30: merged [PR #180](https://github.com/kbitz/gstack-extend/pull/180) (commit `769d306`, 23:59Z); verified land-time Track 47A, Group 47. Introduced under this ID and title in the 2026-10-30 efficiency-review order (`7064724`), the PR's reviewed base. An unrelated earlier card held the label 47A in the 2026-10-26 regeneration (`69d5ca5`) and was relabeled before `7064724`; this receipt is not about it.
- The preparation receipt's completion matrix reports 14/14 VERIFIED and 0 deferred: the twelve plan rows plus two owner amendments (a merged outcome requires the observed PR head to equal the approved head; only an unconditional answer for the stated PR, head and method counts). At `PASS` the skill asks once and runs the pinned `gh pr merge … --match-head-commit` only on that answer; with no way to ask it stops with the merge command as before, and the `docs-ship/v1` line keeps its bytes with the outcome on a separate line. `EVALS_ALL=1 bun run test` passed once on the release head. No live merge was attempted in review and no installed-host acceptance is claimed.

## Individual Track history
_tombstone: 48_

### Track 48A: Add the external full-suite gate and lean parent reads to the review policy ✓ Shipped (v0.54.0)
_id: wi-c15cd1_
- 2026-10-31: merged [PR #181](https://github.com/kbitz/gstack-extend/pull/181) (commit `0a3a562`, 04:53Z); verified land-time Track 48A, Group 48. Introduced under this ID and title in the 2026-10-30 efficiency-review order (`7064724`); an unrelated earlier card held the label 48A before that regeneration.
- The preparation receipt's completion matrix reports 17/17 VERIFIED and 0 deferred (ten criteria, seven tasks). `Review policy:` gains `full-suite=external` (an `External gate: external-gate/v1` pause line and an `External gate result:` resume line, accepted only from the invocation prompt, with head and tree compared to the live checkout) and `parent-io=lean`; a pass is recorded as caller-attested, not observed, and `/ship-and-land` is unchanged. The review used its one owner-authorized repair-only continuation; the owner accepted the final outside challenge's parse failure for readiness (the record stays uncredited and `unverified`) and three advisory findings stayed as known issues. The costs of the pause and the colder resume are recorded as unknown in `docs/acceptance/external-gate.md`, and no saving is claimed. `EVALS_ALL=1 bun run test` passed once on the release head.

## Individual Track history

- 2026-10-31: not a Track. [PR #182](https://github.com/kbitz/gstack-extend/pull/182) (commit `778a265`, 11:50Z), released as v0.54.1: a complete outside-review response that labels a finding with a qualified severity such as `[P3, advisory]` is read at that severity instead of failing the severity parser and blocking with `GATE: MISSING COVERAGE`. A label that could name two severities (`[P1, P2]`, a qualifier holding a standalone severity word) and quoted forms stay unread. The preparation receipt reports 9/9 items VERIFIED; `EVALS_ALL=1 bun run test` passed once on the release head. It carried no Track ID and consumed no number.

## Individual Track history
_tombstone: 33_

### Track 33A: Reopen review only for behavior-changing repairs ✓ Shipped (v0.55.0)
_id: wi-ff6b51_
- 2026-10-31: merged [PR #183](https://github.com/kbitz/gstack-extend/pull/183) (commit `a74abf4`, 16:09Z); verified land-time Track 33A, Group 33. Introduced under this ID and title in the 2026-10-26 regeneration (`69d5ca5`); the label had held a different card (now the paused and resumed telemetry Track) before that, and the classify-severity-once task joined on 2026-10-30 (`7064724`).
- The preparation receipt's completion matrix reports 17 rows: 15 VERIFIED and 2 DEFERRED BY USER (owner), 0 missing, partial or unverifiable. Two opt-in `Review policy:` values shipped: `repair-review=behavior-changing` (a repair that changes no behavior opens no further review cycle, an unclassifiable repair counts as behavior-changing, each batch is classified once with upstream's severity labels unchanged, and the value is inactive unless the installed `/review` Fix-First text matches byte for byte) and `repair-cycles=light`, which the approved plan added as a second, independent value (a delta repair cycle makes no outside call and skips the Red Team); the card text did not name it. The upstream drift inventory gained the Fix-First anchors, and `docs/acceptance/review-fix-policy.md` records the "before" sample. The review reached its three-cycle cap and used its one owner-authorized repair-only continuation.
- The two deferred rows: the "after" cycle-count and wall-time measurement, deferred by the owner to the first opted-in run after the release installs (`docs/acceptance/review-fix-policy.md` carries those fields as unknown and says how to fill them), and copying the release notes' exact value words and `grep -F` checks at ship, which the 0.55.0 changelog entry now carries. Static, fixture and installed-anchor checks do not show installed-agent behavior, and no saving is claimed. `EVALS_ALL=1 bun run test` passed once on the release head.

## Individual Track history
_tombstone: 49_

### Track 49A: Follow the state root, shrink the telemetry blocks and add one stage-handoff line ✓ Shipped (v0.56.0)
_id: wi-c70d2d_
- 2026-10-31: merged [PR #184](https://github.com/kbitz/gstack-extend/pull/184) (commit `8771bf6`, 23:06Z); verified land-time Track 49A, Group 49. Introduced under this ID and title in the 2026-10-30 efficiency-review order (`7064724`); an unrelated earlier card held the label 49A before that regeneration.
- The preparation receipt's completion matrix reports 24/24 VERIFIED and 0 deferred. The five stage skills, `/full-review`, `/pair-review`, `/roadmap` and `bin/lib/session-paths.sh` resolve state paths with `${GSTACK_STATE_ROOT:-${GSTACK_HOME:-$HOME/.gstack}}`; the start and finish telemetry blocks in the eleven skills then installed became one call to the `telemetry-call` helper that `setup` installs (1,612 bytes saved per skill, `/plan-card` made twelve in v0.57.0); and `/autoplan-lean`, `/implement` and `/review-and-prep` end with a `stage-handoff/v1` line after their handoff, additive to the existing grammars. `EVALS_ALL=1 bun run test` passed once on the release head.
- Precedent for the single final line: `docs-ship/v1`, named in `docs/docs-ship.md` and `skills/docs-ship.md`, and `review-and-prep/v1`, in `docs/workflow-handoffs.md`. The card's source line cited `docs/workflow-handoffs.md` for both; `docs-ship/v1` is not defined there, and the owner accepted the correction.

## Individual Track history
_tombstone: 50_

### Track 50A: Add the /plan-card skill beside /autoplan-lean ✓ Shipped (v0.57.0)
_id: wi-832c6c_
- 2026-10-31 (merged 2026-11-01T01:32Z, released as v0.57.0 dated 2026-10-31): merged [PR #185](https://github.com/kbitz/gstack-extend/pull/185) (commit `55b48df`); verified land-time Track 50A, Group 50. Introduced under this ID in the 2026-10-30 efficiency-review order (`7064724`) as "Add a plan-prompt skill beside /autoplan-lean"; the name was settled at planning as `/plan-card`.
- The preparation receipt's completion matrix reports 15/15 VERIFIED and 0 deferred. `/plan-card` turns one approved card into a plan for `/implement` in a single session that works alone (no subagents, outside voices or other model CLI), takes `CARD_FILE`, `PLAN_FILE`, `VERIFY_COMMAND`, `FORK_LIST` and `NOTES` from the invocation prompt, reuses `/autoplan-lean`'s `Verify command:` label and ends with the `stage-handoff/v1` line. `/autoplan-lean` is unchanged and stays the default. It is registered in `setup`, the expected-skills list, the protocol and compliance suites, the README and the routing, and `docs/installation.md` says how to link it into a host `setup` does not manage. The release suite was an external full-suite run attested by the caller (78 files, 4,577 pass, 18 skip, 0 fail) plus an observed pregate selection, and `EVALS_ALL=1 bun run test` passed once on the release head. Its tests check the skill's text only; no installed agent has run it, so plan quality is unproven until first use.

## Individual Track history

- 2026-11-01: not a Track. [PR #187](https://github.com/kbitz/gstack-extend/pull/187) (commit `f3ed03a`, 05:39Z), released as v0.58.0: the skill `/plan-card` became `/plan-track`, the roadmap's word for one PR of work. A skill name is a stable surface, so the CHANGELOG marks the change incompatible: a caller that launches `/plan-card` by name must change. The skill's behavior is unchanged, and so are its inputs (`CARD_FILE` included), its `Verify command:` label and its `stage: plan` line; the fallback plan directory is now `~/scratch/gstack-plan-track/` and its telemetry rows use `extend:plan-track`. `setup` installs `plan-track` and removes a `plan-card` install this checkout owns. It carried no Track ID and consumed no number. The receipt for Track 50A above is frozen and keeps the original name.

## Individual Track history
_tombstone: 51_

### Track 51A: Record unproven test gaps for the next Track that touches them ✓ Shipped (v0.59.0)
_id: wi-837461_
- 2026-11-01: merged [PR #188](https://github.com/kbitz/gstack-extend/pull/188) (commit `9df3833`, 18:41Z); verified land-time Track 51A, Group 51. Introduced as a task of the review-fix policy card in `282a612`, split out as its own Track 34A in `69d5ca5` (2026-10-26) under the card-size rule, and relabelled 51A in `3ca8859` (2026-10-31).
- The preparation receipt's completion matrix reports 28 rows: 27 VERIFIED and 1 DEFERRED BY USER (owner), 0 partial, missing or unverifiable. The deferred row is the criterion-7 "after" count, the cycle counts of a real opted-in run, which the owner deferred to the first opted-in run after the release; `docs/acceptance/review-fix-policy.md` carries the before sample and the after fields as unknown, and no caller sets the value yet. `Review policy:` gains `test-gaps=record`: a test-gap finding with no demonstrated defect keeps its upstream severity and is recorded in TODOS as `[review:files=…]` for the next Track that touches those files instead of getting a test written, a reproduced defect still gets its regression test, and the coverage audit follows the same rule. `/roadmap` places a recorded gap as one small task on the first Track whose `_touches:` cover its files, or defers it to Future with a trigger. Seventeen new checks join `bin/upstream-check` (45 in all), and the value is inactive, with `test-gaps: inactive` in the receipt, whenever the installed text drifts.
- Files beyond its `_touches:`: `docs/source-tag-contract.md`, `docs/upstream-check.md`, `skills/roadmap.md`, `tests/audit-compliance.test.ts` and `tests/skill-protocols-roadmap.test.ts`, the five the owner accepted at review for this regeneration to record, plus `tests/docs-ship.test.ts`, changed by a test-only final-gate repair that separated 26 independent docs-ship fixtures (the review had not listed it).
- Kept as a separate card from Track 33A on purpose despite the shared files and serial order (owner direction, 2026-10-26): it adds a second review behavior, test-gap routing, that is activated and measured separately on the grammar 33A defined. Static, fixture and installed-anchor checks do not show installed-agent behavior, and no saving is claimed.

## Individual Track history

- 2026-11-01: not a Track. [PR #189](https://github.com/kbitz/gstack-extend/pull/189) (commit `18266f8`, 21:48Z), released as v0.60.0: under `full-suite=external`, after an accepted pass for the final head and tree, `/review-and-prep` runs the pregate's six preflight checks alone (ledger label `pregate-preflight`) when the attested command covers every test the diff selects and its log shows tests ran. Anything less runs the pregate as before and the receipt says why (partial or unknown coverage, an unmapped file, a remote obligation, head policy, a pending final-gate repair, or changed upstream text); narrowing is all-or-nothing because the installed pregate has no per-lane run. There is no new policy key or value. The receipt adds `pregate-narrowing:` and one `Pregate lane not run:` line per lane, `bin/upstream-check` tracks nine more anchors (55 checks), and an attested pass still never becomes a `tests` ledger record, so `/ship-and-land`'s test gate is unchanged and a narrowed head takes its `FULL` path. The preparation receipt's scope matrix covered every item of its approved plan with no scope decision left open. It was never a roadmap card, so there is no `_touches:` to compare; its files include `docs/acceptance/external-gate.md`, `docs/secret-dispositions.md` and `README.md` besides the skill, the upstream-check code, the handoff contract and their tests. The "after" wall times in `docs/acceptance/external-gate.md` stay unknown until a real opted-in run, and no saving is claimed. It carried no Track ID and consumed no number; this regeneration (2026-11-01) is where the roadmap first records it and corrects the 35B and E3 wording it contradicted.

## Individual Track history
_tombstone: 52_

### Track 52A: Narrow the remaining broad skill-test readers ✓ Shipped (v0.60.1)
_id: wi-2534f5_
- 2026-11-02 (merged 11:37Z, released as v0.60.1 dated 2026-11-01): merged [PR #191](https://github.com/kbitz/gstack-extend/pull/191) (commit `e0781e1`); verified land-time Track 52A, Group 52. Introduced 2026-10-25 as Track 30A (`3cd166c`), relabelled 32A (`282a612`), 35A (`69d5ca5`, 2026-10-26) and 52A (`3ca8859`, 2026-10-31).
- The preparation receipt's completion matrix reports 20/20 VERIFIED (criteria C1–C9, tasks T1–T8 and the owner-approved base-policy amendment A1–A3) and 0 deferred. The rules in `tests/setup-hosts.test.ts` and `tests/telemetry.test.ts` that read real skill text moved, with their assertions unchanged, to the new `tests/skill-content.test.ts` (19 tests), which every skill edit selects. `tests/setup-hosts.test.ts` no longer runs for a skill edit, and `tests/telemetry.test.ts` runs only for `skills/full-review.md`, the canonical source of the telemetry blocks. `docs/acceptance/skill-test-selection.md` records one sample per cell on a shared machine: an edit to `skills/roadmap.md` went from 583.6 s to 143.7 s under `bun run test` and from 601.9 s to 156.1 s under the pregate, and an edit to `skills/review-and-prep.md` from 561.8 s to 126.1 s and from 547.4 s to 119.0 s. The review's external full-suite run, a narrowed pregate's preflight-only run and the release's single `EVALS_ALL=1 bun run test` are unchanged, so no pipeline saving is claimed. The amendment states the `--policy-from head` exception: a PR that removes or renames a pregate lane, or drops a test edge from one, runs on the base policy and records the reason, the lane-gap probe and `gstack-pregate validate`, which fulfils the Future entry that asked for it.
- Files beyond its `_touches:`: `skills/review-and-prep.md` and `tests/skill-protocols-review-and-prep.test.ts`, for the owner-approved exception, and `README.md`, for a link.
- Correction to the card: its Scheduling line said selection also shortens `/docs-ship`'s selected tests. It does not. `/docs-ship` selects tests by their text naming a changed path (`src/docs-ship/pinning.ts`, header comment) and stops on `skills/` by default (`src/docs-ship/classify.ts`, header comment), and `/implement` writes its own targeted command. The owner agreed (2026-11-03).

## Individual Track history
_tombstone: 64_

### Track 64A: Accept upstream's whole-file secret finding locations ✓ Shipped (v0.60.2)
_id: wi-3d1204_
- 2026-11-02: merged [PR #192](https://github.com/kbitz/gstack-extend/pull/192) (commit `018b526`, 15:33Z); verified land-time Track 64A. It was never on the roadmap; its number was assigned when it was launched. It was released by hand because its card's `_release:` line lacked the SPEC mapping.
- The preparation receipt's completion matrix reports 15/15 VERIFIED (AC1–AC9 and the plan's tasks) and 0 deferred. `bin/secret-dispositions` accepts the `line N` location that installed gstack's secrets check writes for a Python or Dart file it reads whole, only when N is one of the file's added lines and the source line matches exactly; `added line N` keeps its meaning for every other file, HIGH findings stay unapprovable and the disposition format is unchanged. `upstream-check` gains two advisory anchors on the rendered location grammar (`secret-dispositions.location.1` and `.2`, qualified at 1.92.55.0). The receipt recorded the separate `criteria.dx.native` drift as unrelated and left it in place; it is now a Future entry.
- Files beyond its card: `tests/skill-protocols-implement.test.ts`, an owner-approved test cleanup that restores the completion receipt a fixture deletes, so a full run under load no longer fails in cleanup.

### Track 64B: Ask outside reviewers for the no-findings line the validator accepts ✓ Shipped (v0.60.3)
_id: wi-9565b3_
- 2026-11-02: merged [PR #193](https://github.com/kbitz/gstack-extend/pull/193) (commit `2221f8b`, 19:28Z); verified land-time Track 64B. Numbered at launch like 64A; it fulfils the Future entry "Align the outside-review prompt's no-findings wording with the validator's" (filed 2026-10-30, `7064724`).
- The preparation receipt's matrix reports 10/10 VERIFIED (criteria C1–C7 and the owner-approved amendment R1–R3) and 0 deferred. `src/outside-review/prompt.ts` now asks a reviewer with no findings to write `NO_FINDINGS: none` immediately before the `Recommendation:` line, with its reason in the because-clause; the recovery, classifier and skill gate rules are unchanged, and `docs/outside-review.md` states the line. Tests cover both review gates, the installed classifier and the reply shape that was rejected before.
- Files beyond its card: `tests/telemetry.test.ts`, two owner-approved test time budgets (120 s for a cleanup and 30 s for one named fallback case) with every assertion kept. Reviewers can still omit the line; that is a Future entry.

## Individual Track history
_tombstone: 57_

### Track 57A: Attribute every logged review finding to the part that found it ✓ Shipped (v0.61.0)
_id: wi-325207_
- 2026-11-03 (merged 00:36Z, released as v0.61.0 dated 2026-11-02): merged [PR #194](https://github.com/kbitz/gstack-extend/pull/194) (commit `d2be65f`); verified land-time Track 57A, Group 57. Introduced 2026-10-25 as Track 37A (`18abba7`), relabelled 38A (`282a612`), 41A (`69d5ca5`, 2026-10-26), 40A (`fd2e241`) and 57A (`3ca8859`, 2026-10-31). It ran ahead of the bounded-audit Track under the owner's 2026-11-02 order.
- The preparation receipt's completion matrix reports 18/18 VERIFIED and 0 deferred. Workflow metrics gain v2 `pass` findings that keep every review part that reported each finding, merged findings included, with explicit reasons when a source is missing, and the read reports per-part and unattributed totals. The owner's amendment added the `core`, `qa` and `greptile` labels; the proposed cap of 16 distinct parts became 24 to leave headroom, and above 24 `by_part` reads null with reason `too-many-parts`. Other operations and earlier rows stay v1 and readable. The labels are agent-written and grammar-checked; no installed-agent behavior is claimed. All six files are on its `_touches:`.

## Individual Track history

### Track 64C: Let a caller delegate review parts to configured commands ✓ Shipped (v0.62.0)
_id: wi-1f6af8_
- 2026-11-03: merged [PR #195](https://github.com/kbitz/gstack-extend/pull/195) (commit `f7f13e7`, 05:29Z); verified land-time Track 64C. Numbered at launch like 64A, as one of the two measured arms of the owner's 2026-11-02 order; the owner approved its plan, a criterion 3 amendment and five forks.
- The preparation receipt's completion matrix reports 19/19 VERIFIED (criteria C1–C11, tasks T1–T8) and 0 deferred. A `Review policy:` value, `delegate=`, sends the testing, maintainability, performance and simplification review parts to commands named in a caller's configuration file through the new `bin/review-delegate`; it delegates nothing by default. A failed or uncredited call falls back to the host, a reply counts only when it matches the complete reply contract, and workflow metrics record delegated reviews with their token reporting. The value is active only while 16 `upstream-check` anchors match, and it works on both installed layouts, the nested and the sibling. `docs/delegated-review.md` documents it. Tests use fixtures and fake installs; no live delegate compliance and no saving is claimed, and the measured run stays outside the Track.

## Individual Track history
_tombstone: 58_

### Track 58A: Offer an opt-in first review cycle that folds specialist checklists into the main pass ✓ Shipped (v0.63.0)
_id: wi-5bef97_
- 2026-11-03: merged [PR #196](https://github.com/kbitz/gstack-extend/pull/196) (commit `cac8b93`, 21:07Z); verified land-time Track 58A, Group 58. Introduced 2026-10-25 as Track 38A (`18abba7`), relabelled 39A (`282a612`), 42A (`69d5ca5`, 2026-10-26), 41A (`fd2e241`) and 58A (`3ca8859`, 2026-10-31). It ran ahead of the bounded-audit Track under the owner's 2026-11-02 order, as the second measured arm.
- The preparation receipt's completion matrix reports 31/31 VERIFIED, and 35/35 with the repair rows, and 0 deferred. `specialists=fold` runs the original full-scope cycle 1 with the specialist checklists applied in the main pass instead of dispatched; Red Team (on the size arm or a CRITICAL finding), the native adversarial pass and the outside voices are unchanged, and later cycles and continuations run as before. It refuses to combine with `delegate=`, the receipt names the arm, the checklists read and their hashes, and `upstream-check` gains thirteen anchored checks plus an inventory check on both installed layouts. `docs/acceptance/review-fold.md` defines the caller-owned matched-head comparison; no spend, saving, quality or default change is claimed.
- Files beyond its `_touches:`, all named by its approved plan: `docs/delegated-review.md`, `docs/upstream-check.md`, `docs/designs/workflow-efficiency-program.md` (a factual correction to item E12), `tests/handoff-contract.test.ts` and `tests/fixtures/handoffs/cases.json`. The owner approved a 30 s cleanup timeout in `tests/upstream-check.test.ts`, replacing an earlier 10 s approval. One outside repair-review reply concluded with no findings but omitted the tagged line, and the owner accepted it by exception; the gap is a Future entry.

## Individual Track history
_tombstone: 65_

### Track 65C: Requalify the upstream anchors against installed gstack 1.94.39.0 ✓ Shipped (v0.63.1)
_id: wi-ac0eae_
- 2026-11-03: merged [PR #198](https://github.com/kbitz/gstack-extend/pull/198) (commit `3b3cf73`, 23:50Z); verified land-time Track 65C. It was never on the roadmap: it was added inside Group 65 when it was launched.
- The preparation receipt's completion matrix reports 14/14 VERIFIED (criteria C1–C8, tasks T1–T6) and no user deferrals. The pregate-narrowing anchors in `skills/review-and-prep.md` and the dx criteria copy in `src/autoplan-lean/criteria.ts` were requalified against installed gstack 1.94.39.0, with positive and negative cases for every changed anchor; both installed layouts then reported only the two documented drifts (`RESULT drift checks=88 drift=2`). On the owner's word ("1"), the `delegate=` and `specialists=fold` anchors (`review-and-prep.delegate.review.1` and `.fold.review.1`) were left unqualified, because upstream `/review`'s "Done means" contract requires one Agent dispatch per selected specialist, which delegation replaces and the fold removes; both values stay off on that install. `docs/upstream-check.md` ("Anchors left unqualified") records why, and the Future entry this Track narrowed is replaced in this regeneration (2026-11-04) by "Reconcile `delegate=` and `specialists=fold` with upstream /review's specialist-dispatch contract".
- Its files: `docs/roadmap-future.md`, `docs/upstream-check.md`, `skills/review-and-prep.md`, `src/autoplan-lean/criteria.ts`, `src/upstream-check/cli.ts`, `tests/skill-protocols-review-and-prep.test.ts` and `tests/upstream-check.test.ts`, plus the release files.

### Track 65A: Record paused, blocked and resumed runs ✓ Shipped (v0.63.2)
_id: wi-658234_
- 2026-11-04: merged [PR #199](https://github.com/kbitz/gstack-extend/pull/199) (commit `5088666`, 11:58Z); verified land-time Track 65A (its plan heading still read 53A). Introduced 2026-10-17 as Track 25A (`8f79dd2`), relabelled 27A (`edc5df5`, 2026-10-20), 31A (`3cd166c`, 2026-10-25), 33A (`18abba7`, 2026-10-25), 36A (`69d5ca5`, 2026-10-26, where the update check split off as its own card under the card-size rule), 53A (`3ca8859`, 2026-10-31) and 65A (`be8f724`, 2026-11-03).
- The preparation receipt's completion matrix reports 18/18 VERIFIED (C1–C9, T1–T7, TC and the owner's scope decision D1) and 0 deferred. A deliberate pause in `/review-and-prep`, `/pair-review` or `/full-review` now finishes its telemetry segment `blocked`, and each resume, in whichever checkout it runs, starts and finishes its own segment, so a resume in another worktree records its completion; resumable start-less finishes pair newest first. All twelve skill copies and `docs/telemetry.md` carry the new start/finish wording, the join contract gains "Paused and resumed segments", `/pair-review` and `/full-review` gain a PAUSE route, their status checks finish `unknown`, and legacy, v1 and v2 rows stay readable. `docs/telemetry.md` records how the two Future cards relate: segments cover the resumable cross-checkout case, "Recover a telemetry finish run from a different repository root" keeps only a start-less finish whose own start ran in another root, and "In-flight marker and crash detection for extend telemetry" stays deferred.
- Release level: shipped as a patch although the SPEC release policy makes this a minor, because the item was re-created from its plan without a `_release:` line; the owner accepted v0.63.2 ("1").
- Review: the first invocation stopped at the three-cycle cap, and the owner approved one full continuation (`continuation=full`, 1 of 1), which completed and converged. The owner also approved an out-of-plan schema-vocabulary assertion change in `tests/telemetry-contract.test.ts`.
- Files beyond its `_touches:`: `tests/skill-protocols-full-review.test.ts`, `tests/skill-protocols-pair-review.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`, the per-skill drift-lock suites for the three resumable skills.

### Track 65D: Record gstack-extend's own working rules ✓ Shipped (v0.63.3)
_id: wi-c567db_
- 2026-11-04: merged [PR #200](https://github.com/kbitz/gstack-extend/pull/200) (commit `fafde12`, 14:26Z); verified land-time Track 65D. It was never on the roadmap: it was added inside Group 65 when it was launched.
- The preparation receipt's completion matrix reports 12/12 VERIFIED (AC1–AC7, T1–T5) and 0 deferred. `CLAUDE.md` gains a Design section (skill prose owns judgment, helpers do mechanics only; every workspace-host rule names both supported hosts), the `/roadmap` reporting rule (each inbox item's filed priority and placement in the proposal Summary and final report, plus a scoped README accuracy check with its own commit and `/docs-ship` handoff), and the load and pregate timeout rules. Its files are `CLAUDE.md` and the shared `docs/TODOS.md`, plus the release files.

### Track 65B: Generate and check pregate dependency maps for Python source-root layouts ✓ Shipped (v0.64.0)
_id: wi-a6cc72_
- 2026-11-04: merged [PR #201](https://github.com/kbitz/gstack-extend/pull/201) (commit `cf85d31`, 18:08Z); verified land-time Track 65B. Introduced 2026-10-26 as Track 36B (`69d5ca5`), relabelled 53B (`3ca8859`, 2026-10-31) and 65B (`be8f724`, 2026-11-03). Started on the owner's "Yes go" (2026-11-04).
- The preparation receipt's completion matrix reports 18/18 VERIFIED (AC1–AC10, T1–T8) and 0 deferred, including the owner's `--prune` amendment: the helper refuses every removal of an existing entry unless `--prune` is given. `bin/pregate-deps` (`src/pregate-deps/`, documented in `docs/pregate-deps.md`) scans a repository's Python imports and writes or checks `.gstack/pregate.json` `dependencies` entries for modules under `src/` or repeatable `--root` directories, keeping hand-written entries and every other key; check mode changes nothing and exits nonzero on stale or missing entries. An independent probe against the installed upstream pregate confirmed the generated declarations select the same tests as a root-layout import graph, on a synthetic fixture only. Nothing runs automatically and upstream pregate is neither forked nor wrapped.
- Files beyond its `_touches:`: `README.md` and `docs/installation.md`, which its documentation audit updated for discoverability. Its review recorded ten test gaps under `test-gaps=record`; this regeneration routes them to Future.

## Individual Track history
_tombstone: 66_

### Track 66A: Check for gstack-extend updates in every skill, never upgrading from a spawned session ✓ Shipped (v0.65.0)
_id: wi-3dc8d3_
- 2026-11-04: merged [PR #202](https://github.com/kbitz/gstack-extend/pull/202) (commit `9e441fe`, 22:41Z); verified land-time Track 66A. Introduced 2026-10-26 as Track 37A (`69d5ca5`), split from the paused/resumed card under the card-size rule, relabelled 54A (`3ca8859`, 2026-10-31) and 66A (`be8f724`, 2026-11-03). Approved under the owner's "Merge when ready and keep going" (2026-11-04).
- The preparation receipt's completion matrix reports 15/15 VERIFIED (AC1–AC7, T1–T7 and the allowed test changes, amended by the owner) and 0 deferred. All twelve installed skills run `bin/update-check` at start with the shared upgrade flow byte for byte; the flow's spawned branch, chosen when `GSTACK_SESSION_KIND` is `spawned` or `unattended`, asks nothing, never runs `bin/update-run` (even under `auto_upgrade=true`), writes no snooze or config state and names the available version in the final message. Interactive behavior is unchanged, `docs/installation.md` gains "Update checks", and `PREAMBLE_SKILLS` covers all twelve skills with spawned, unattended and interactive cases.
- Release notes: corrected after merge by docs [PR #203](https://github.com/kbitz/gstack-extend/pull/203) (commit `a2a0605`, 23:12Z; `CHANGELOG.md` only, no version bump, on the owner's decision) to disclose that a caller launching stages without a person and without `GSTACK_SESSION_KIND` now meets the interactive branch in eight more stages; the GitHub release text was updated to match. PR #203 carried no Track ID and consumed no number.
- Files beyond its card: `CLAUDE.md`, the owner-approved cohort sentence (criterion AC7 of its plan), and `tests/docs-ship.test.ts`, whose 260-line cap now counts `/docs-ship`'s own text without the byte-locked shared block (owner-directed during review; the owner kept it). `tests/helpers/extend-root.ts`, `tests/skill-protocols-plan-track.test.ts` and `tests/update.test.ts` were named in its plan's allowed test changes.

### Track 66B: Record a caller-requested model where detection finds none ✓ Shipped (v0.66.0)
_id: wi-e4829f_
- 2026-11-05 (merged 01:53Z, released as v0.66.0 dated 2026-11-04): merged [PR #204](https://github.com/kbitz/gstack-extend/pull/204) (commit `d8d8848`); verified land-time Track 66B. Introduced 2026-10-17 as Track 27A (`8f79dd2`), relabelled 29A (`edc5df5`, 2026-10-20), 32A (`3cd166c`, 2026-10-25), 34A (`18abba7`, 2026-10-25), 37B (`69d5ca5`, 2026-10-26), 54B (`3ca8859`, 2026-10-31) and 66B (`be8f724`, 2026-11-03). Started on the owner's "Yes and then start 66b" (2026-11-04).
- The preparation receipt's completion matrix reports 12/12 VERIFIED (AC1–AC7, T1–T5) and 0 deferred. `GSTACK_EXTEND_MODEL` and `GSTACK_EXTEND_EFFORT` fill only a null detected value and carry the `requested` source label, never `detected`; detection and finish flags still win, a `cursor-agent` fixture covers the CLI route, invalid values stay null, and `docs/telemetry.md` and `docs/stage-runs.schema.json` document both variables. All files are on its `_touches:`. A documented side effect, `quota runs` filling a missing model from the stage-runs row without its label, is a Future entry.
- Correction to the card: its Supports line said every local `cursor-agent` row ("29 ship-and-land rows, releases 0.34.2.0 to 0.36.8.0") had model null. The local ledger held 116 `cursor-agent` rows on 2026-11-04; the owner agreed to the correction.

## Individual Track history
_tombstone: 67_

### Track 67A: Record each run's token usage, parent and child, from the harness's own logs ✓ Shipped (v0.67.0)
_id: wi-d2ed2f_
- 2026-11-05: merged [PR #206](https://github.com/kbitz/gstack-extend/pull/206) (commit `51ecfdb`, 22:19Z); verified land-time Track 67A. Introduced 2026-10-26 as Track 38A (`fd2e241`), the merged card for run usage and child and outside-reviewer attribution under the card-size rule's same-files exception, relabelled 55A (`3ca8859`, 2026-10-31) and 67A (`be8f724`, 2026-11-03). The owner started it during the Linux-move window: "let's just keep going, it's going to take all day for […] to finish, so just start on the next thing" (2026-11-05).
- The preparation receipt's completion matrix reports 19/19 VERIFIED (AC1–AC12, T1–T7) and 0 deferred. A finish-time capture reads the run's token usage from the harness's own session logs, reusing the quota parser's record handling, and writes a v2 step-ledger usage record; `metrics read --usage` projects it by workflow, step, pass and model. Usage is graded `direct` (the parent and explicitly linked children), `correlated` (a unique candidate inside a unique outside-call interval, or a checkout with no foreign session) or `unknown` (ambiguous), the three grades are never summed into one exact figure, and incomplete discovery suppresses correlation while keeping observed usage. Unknown values stay null with reasons, legacy, v1 and v2 rows stay readable, and capture makes no credential or network calls. The card's requested-telemetry test gap (66B) is covered. `docs/telemetry.md` and `docs/workflow-metrics.schema.json` document the record. Fixtures only; no installed-agent or live privacy claim.
- Implementation: the implementing session hit a harness "stream idle timeout" after a finished reply and was recovered by an owner-approved cancel and retry on the same model (per the launching brief; not in the PR record).
- Review: the first invocation stopped at the three-cycle cap with its cycle 1 full-review record missing (`Full-review evidence unavailable: record-missing`), so a repair-only continuation could not advance. The owner approved one full continuation, with a prospective cycle 1 record, and after its third repair cycle one extra delta pass, which completed clean. The pregate's secrets lane flagged local `key = (...)` tuples as false positives; an owner-approved rename of those private variables, with identical normalized syntax trees, cleared it.
- Files beyond its `_touches:`: `bin/lib/telemetry_usage.py` (new, the capture), `tests/fixtures/run-usage/` (new, eight synthetic session logs) and `.gstack/pregate.json` (the regenerated dependency copy). Its card listed `bin/lib/quota/usage.py`, `docs/stage-runs.schema.json`, `tests/quota.test.ts` and `tests/fixtures/quota/`, which it did not change. Its review recorded four test gaps under `test-gaps=record`; this regeneration routes them to Future.

## Individual Track history
_tombstone: 68_

### Track 68A: Bound documentation audits by changed contracts ✓ Shipped (v0.68.0)
_id: wi-13162b_
- 2026-11-06 (merged 04:43Z, released as v0.68.0 dated 2026-11-05): merged [PR #207](https://github.com/kbitz/gstack-extend/pull/207) (commit `8c514a9`); verified land-time Track 68A. Introduced 2026-10-25 as Track 34A (`3cd166c`), relabelled 36A (`18abba7`, 2026-10-25), 40A (`69d5ca5`, 2026-10-26), 39A (`fd2e241`, 2026-10-26), 56A (`3ca8859`, 2026-10-31) and 68A (`be8f724`, 2026-11-03). It came from item E4 of the [efficiency program](designs/workflow-efficiency-program.md).
- The preparation receipt's completion matrix reports 15 VERIFIED and 1 DEFERRED BY USER of 16 rows (AC1–AC8, AC1-h, T1–T7). A `Review policy:` value, `documentation-scope=contracts`, bounds the documentation audit's read list by changed paths, contract terms and linked authorities, with a broad fallback whenever relevance is uncertain, and its one re-audit follows only the fix delta; the attempt bound is unchanged, a bounded `current` covers only the docs it read, and the light review default never sets the value. `/ship-and-land` takes it only from its own invocation. `docs/acceptance/documentation-audit-efficiency.md` records a self-graded static backtest over 7 merged PRs (all 6 known drift files retained, read volume mixed, time and tokens unknown), so the value stays opt-in and today's audit stays the default; no checkpoint or saving is claimed.
- Deferred by the owner ("A"): eight opt-in hardening items (AC1-h) went to one backlog entry that bars enabling `documentation-scope=contracts` until they are fixed; this regeneration moves it to Future as "Harden the bounded documentation audit before enabling it".
- Review: the first invocation stopped at the three-cycle cap. Its cycle 1 record read `pending-fix-review` because a required probe still checked a helper name the section no longer used, so a repair-only continuation could not advance; the owner approved one full continuation ("1"). That continuation's cycle 1 record read `completed=false (reviewer-incomplete)`, because the structured outside voice answered "no actionable defects" on every attempt without the marker its validator requires (`untagged_review`), recorded as missing coverage. The continuation converged.
- Files beyond its `_touches:`: `docs/workflow-handoffs.md`, `src/upstream-check/cli.ts` and `tests/handoff-contract.test.ts`, the key list, rollout paragraph, reference parser and capability-check exemption its criterion AC8 requires to agree.

## Individual Track history
_tombstone: 69_

### Track 69A: Overlap independent first-cycle review work ✓ Shipped (v0.69.0)
_id: wi-e872b7_
- 2026-11-06: merged [PR #210](https://github.com/kbitz/gstack-extend/pull/210) (commit `8eab87f`, 20:48Z); verified land-time Track 69A. Introduced 2026-10-25 as Track 35A (`3cd166c`), relabelled 39A, 40A, 43A, 42A and 59A, and 69A (`be8f724`, 2026-11-03). Declared in flight to the 2026-11-06 regeneration.
- The preparation receipt's completion matrix reports 19 VERIFIED and 0 partial, missing, unverifiable or deferred by user, covering all 10 acceptance criteria and 9 tasks. A `Review policy:` value, `first-cycle=overlap`, lets independent first-cycle reviewers share one frozen snapshot while the outside review pair stays sequential; the default stays sequential, and capacity, dependency or policy conflicts fall back to today's order. `docs/acceptance/review-concurrency.md` defines the paired-run comparison. The owner accepted (2026-11-06) reading the card's activation criteria as post-merge evidence: installed-agent runs are zero and pending, no speed or quality improvement is claimed, and the value stays opt-in until that record supports a default. The O6 evaluation (Track 76A) carries it as a candidate.
- Files beyond its `_touches:`, within its approved nine-file footprint: `docs/upstream-check.md`, `docs/workflow-handoffs.md`, `src/upstream-check/cli.ts`, `tests/handoff-contract.test.ts` and `tests/upstream-check.test.ts`.

### Track 69B: Reconcile `delegate=` and `specialists=fold` with upstream /review's specialist-dispatch contract ✓ Shipped (v0.69.1)
_id: wi-59a48c_
- 2026-11-07 (merged 00:34Z, released as v0.69.1 dated 2026-11-06): merged [PR #211](https://github.com/kbitz/gstack-extend/pull/211) (commit `a3ad477`); verified as the Track the owner promoted from the Future entry of the same title on 2026-11-06. It was never on the roadmap and carried no Track ID; this regeneration numbers it.
- The preparation receipt's completion matrix reports 55/55 VERIFIED (tasks T1–T6 and nine acceptance criteria) and 0 deferred. Delegation and the fold now meet or waive upstream `/review`'s `specialists-dispatched` item and say which in the receipt, the item is anchored so a further upstream change turns both options off, and `docs/upstream-check.md`, `docs/delegated-review.md` and `docs/acceptance/review-fold.md` record the requalified anchors. Its review filed one Future entry (exact item identity) and one recorded test gap (installed-agent waiver runs); this regeneration kills the first under the manifestation gate and routes the second to Future.

### Track 69C: Make the packer's collision judgment precise ✓ Shipped (v0.70.0)
_id: wi-6d0786_
- 2026-11-07 (merged 03:57Z, released as v0.70.0 dated 2026-11-06): merged [PR #212](https://github.com/kbitz/gstack-extend/pull/212) (commit `149e565`). It was never on the roadmap and carried no Track ID; the owner authorized its plan on 2026-11-06, and this regeneration numbers it.
- The preparation receipt's completion matrix reports 18/18 VERIFIED (nine acceptance criteria, tasks T1–T9) and 0 deferred. A path marked `(new)` collides only with the same path or a folder entry itself marked `(new)`; an opt-in `roadmap:shared_docs=` marker in `CLAUDE.md` removes listed docs from scheduling collisions; `bin/roadmap-pack` lists folder-only collisions under `FOLDER_ONLY`; the rule is published as `collision-contract/v1` in `docs/collision-contract.md` with conformance vectors. It also fixed the layout-scaffold flake caused by a transient `/tmp/.git` by rooting that suite under the per-user runtime directory, which the Codex sandbox Track (71E) revisits. Its review filed four backlog items and two recorded test gaps; this regeneration kills the four items under the manifestation gate, places one gap on Track 74B and defers the other.

### Track 69D: Record run modes and per-host usability telemetry ✓ Shipped (v0.71.0)
_id: wi-ad87d6_
- 2026-11-07: merged [PR #213](https://github.com/kbitz/gstack-extend/pull/213) (commit `7640a38`, 12:55Z). It was never on the roadmap and carried no Track ID; this regeneration numbers it.
- The preparation receipt's completion matrix covers tasks T1–T8 (41 sub-obligations) and criteria AC1–AC11, all VERIFIED, with an approved consumer-neutral run-mode amendment and zero user deferrals. Stage-runs schema v3 records `run_mode` and its source, question, wait and resume aggregates and a local-only blocked reason; new rows go to per-host ledgers while readers keep legacy files; consumer-neutral orchestration signals (`GSTACK_SESSION_KIND`, `GSTACK_EXTEND_WORK_ITEM`, `GSTACK_EXTEND_RUN_MODE`) take precedence over interactive entrypoints; `gstack-extend-telemetry report` groups skills by run mode. Fixtures only; no real-host acceptance is claimed. It supplies O6.1's run-mode measurement. Its review recorded four test gaps, which this regeneration places on Track 72A.

## Individual Track history
_tombstone: 70_

### Track 70A: Retire /autoplan-lean ✓ Shipped (v0.72.0)
_id: wi-a24ad3_
- 2026-11-07: merged [PR #215](https://github.com/kbitz/gstack-extend/pull/215) (commit `1fec2d5`, 16:14Z); verified land-time Track 70A. The owner decided it on 2026-11-07 ("yes, kill autoplan-lean"); it was launched before this regeneration numbered it and was declared in flight to it.
- The preparation receipt's completion matrix reports all 9 acceptance criteria and 26 task and repair obligations VERIFIED, with no deferrals. `/autoplan-lean`, `bin/autoplan-lean` and `src/autoplan-lean/` are removed; `setup` lists `autoplan-lean` among its retired skills, so an upgrade removes the copies it installed on each host and keeps and reports a user-owned or regular file; `/plan-track`, `/implement`, the init template, README, CLAUDE.md and the handoff, telemetry, outside-review and upstream-check docs no longer offer it; `bin/upstream-check` drops its skip-list and criteria checks (107 to 98 checks, other checks, order, exit codes and line grammar kept); shared outside-review, upstream-check, secret-dispositions and telemetry code stays. The release shipped as a 0.x MINOR because a skill name is a stable surface. Its generated CHANGELOG entry understated the breaking change; the owner-approved correction is in the docs PR that records this receipt.
- Files beyond its `_touches:`: `bin/lib/telemetry.py` (the known-skill list), `docs/designs/workflow-efficiency-program.md`, `tests/fixtures/autoplan-lean/` (deleted with the suite), `tests/init-templates.test.ts`, `tests/setup-hosts.test.ts` and `tests/skill-content.test.ts`.

## Individual Track history
_tombstone: 71_

### Track 71E: Make the suite pass inside Codex's workspace-write sandbox ✓ Shipped (v0.72.2)
_id: wi-e603e1_
- 2026-11-07: merged [PR #216](https://github.com/kbitz/gstack-extend/pull/216) (commit `09302e3`, 19:24Z); verified land-time Track 71E, introduced in the 2026-11-07 regeneration (`13c6053`, PR #214).
- The preparation receipt's completion matrix reports 14 of 14 VERIFIED (criteria AC1–AC7, tasks T1–T6 and one approved plan amendment) with no deferrals. `tests/layout-scaffold.test.ts` passes on the host and inside `codex sandbox -c sandbox_mode=workspace-write` with `TMPDIR` unset, with a private `TMPDIR`, and with a private `TMPDIR` and `/tmp` excluded (185 pass, 0 fail each); with `/tmp` excluded and `TMPDIR` unset it fails at load with the planned `TMPDIR` message, never a skip. The suite picks its temp parent from the first location where `mkdtemp` succeeds and gives child processes file-backed stdio (the approved amendment, test-only). `src/layout-scaffold/root.ts` `bindRoot` now treats an empty ancestor `.git` directory as plain, as Git does, and still refuses every other `.git` entry; the plan named why, as the card allowed, and the release notes disclose it. The sweep found 9 other suites failing in the sandbox; the owner-approved follow-up is Track 72D.
- Files beyond its `_touches:`: `src/layout-scaffold/root.ts` (allowed by its Done-when). `tests/helpers/fixture-repo.ts` was declared and not edited.

### Track 71C: Publish the orchestration contract ✓ Shipped
_id: wi-102675_
- 2026-11-07: merged [PR #217](https://github.com/kbitz/gstack-extend/pull/217) (commit `1c17678`, 21:31Z); verified land-time Track 71C, introduced in the 2026-11-07 regeneration (`13c6053`, PR #214). Documentation only, with no version bump; it is first released in v0.73.0.
- The preparation receipt's completion matrix reports 11 of 11 VERIFIED with no deferrals. `docs/orchestration-contract.md` (contract version 1) states what a host or orchestrator provides (worktree-ownership signal, host attribution, state root, run-mode signal, resume and approval semantics, optional caller inputs) and what each stage promises, traces each requirement to its current provider or marks it not yet honored, and links the handoff grammar instead of copying it; existing `Run /review-and-prep` and `review-and-prep/v1` consumers stay valid, and no orchestrator is named as required. Its approved plan let stage-exit gaps read "no Track scheduled"; this regeneration schedules them as Track 72A and updates those rows.

### Track 71D: Verify agent-checkable items before human testing ✓ Shipped (v0.73.0)
_id: wi-d9736d_
- 2026-11-08: merged [PR #218](https://github.com/kbitz/gstack-extend/pull/218) (commit `5649b6d`, 02:20Z); verified land-time Track 71D, introduced in the 2026-11-07 regeneration (`13c6053`, PR #214).
- The preparation receipt's completion matrix reports 14 of 14 VERIFIED (plan criteria 1–11 and tasks T1–T3) with no deferrals. `/review-and-prep` counts as required user testing only checks that need the user's judgment or access, runs agent-checkable items report-only through a fitting installed upstream QA skill before any manual-testing pause, records each result on its matrix row, falls back to the user only with a recorded reason, keeps destructive actions against shared environments with the user and never re-marks a failed check passed; the H-C hold is unchanged. Protocol tests lock each rule; installed-agent execution of the new section is not claimed. The plan's release line read `_release: minor — <paragraph>`, which the caller's scripted release refused as `level_invalid`, so the release was cut by hand as a 0.x MINOR (caller's account; the PR records only the plan's `_release: minor`). Track 73B now documents the exact line.
- Review backlog B1–B5 and the stale H-C pause example, recorded in the preparation receipt, are triaged in this regeneration: B1 deferred to Future, B2–B5 killed under the manifestation gate, and the example placed on Track 72A.

## Individual Track history
_tombstone: 72, 73, 74_

### Track 72A: Give the remaining stages a fixed exit line under the contract ✓ Shipped (v0.74.0)
_id: wi-c57f09_
- 2026-11-08: merged [PR #220](https://github.com/kbitz/gstack-extend/pull/220) (commit `2d1b3e4`, 10:01Z); verified land-time Track 72A, introduced in the 2026-11-07 regeneration (`f3a35fa`, PR #219).
- The preparation receipt's completion matrix reports 18 of 18 VERIFIED (criteria AC1–AC9 and tasks T1–T9) with no deferrals. `/pair-review`, `/ship-and-land`, `/full-review`, `/roadmap` and `/project-spec` end their final message with a `Stage handoff: stage-handoff/v1` line on every exit; `docs/workflow-handoffs.md` documents each producer with fixtures, the existing handoff prompts are unchanged, the contract's rows name what each stage honors, and the H-C pause example lists only judgment or access checks. Its review recorded one test gap (the pair-review stage-line value bindings), which this regeneration places on Track 76A.
- Files beyond its `_touches:`: `.gstack/pregate.json`, `tests/helpers/touchfiles.ts` and `docs/TODOS.md`.

### Track 72C: Use pregate to select docs-only tests and explain long runs ✓ Shipped (v0.76.0)
_id: wi-b90820_
- 2026-11-08: merged [PR #222](https://github.com/kbitz/gstack-extend/pull/222) (commit `bb6ccba`, 19:39Z); verified land-time Track 72C, introduced in the 2026-11-07 regeneration (`f3a35fa`, PR #219).
- The preparation receipt's completion matrix reports 59 of 61 rows VERIFIED and 2 DEFERRED BY USER (AC4 and task T5's explanation, both the reported 211-minute outlier; owner, 2026-11-08: "Defer it."), which the card allowed. `/docs-ship` selects its doc-pinning tests from the base branch's pregate policy (`gstack-pregate --stage tests --explain`) and reports the selection source, keeps the text scan where there is no base policy or installed pregate, and keeps same-tree evidence reuse; `docs/acceptance/docs-ship-timing.md` records a six-row local baseline and the deferred outlier, now a Future entry. Attaching an installed `/docs-ship` run to the two-driver qualification stays with that Track (now 77B), whose card already requires it. Its review recorded nine test gaps, deferred to Future by this regeneration.
- Files beyond its `_touches:`: `src/docs-ship/pregate.ts` (new), `docs/acceptance/docs-ship-timing.md`, `docs/designs/workflow-efficiency-program.md` and `docs/TODOS.md`.

### Track 72D: Make the subprocess-driven suites pass inside Codex's sandbox ✓ Shipped (v0.76.1)
_id: wi-c5e637_
- 2026-11-08: merged [PR #225](https://github.com/kbitz/gstack-extend/pull/225) (commit `3e988e0`, 23:58Z); verified land-time Track 72D, introduced in the 2026-11-07 regeneration (`f3a35fa`, PR #219).
- The preparation receipt's completion matrix reports 15 of 15 VERIFIED with no deferrals, under owner revisions that kept the review-delegate and merge-gate product code untouched (test-only adaptations). Child processes get file-backed stdio from the shared `tests/helpers/child-stdio.ts`; the tests that run `./setup` pass `TMPDIR`; `setup` writes its self-registration log under `${TMPDIR:-/tmp}`; and `upstream-check`'s probe writes its output in chunks through `fs.writeSync` with a brief `EAGAIN` retry (product changes the card allowed where the plan showed the failure). The sandbox evidence is a per-suite table (81 rows) from sharded per-file runs, not one fresh whole-command sandbox run, and the final host full suite was attested by the caller. Its CHANGELOG entry said the probe's result was "on disk" and omitted the setup change; the docs PR that records this receipt corrects it. Its review recorded three test gaps, deferred to Future.
- Files beyond its `_touches:`: `setup`, `src/upstream-check/probe.ts`, `docs/upstream-check.md`, `tests/child-stdio.test.ts`, `tests/helpers/quota-env.ts` and several other suites the sweep reached (merge-gate, review-delegate, setup-hosts, docs-ship, project-spec, telemetry-contract, touchfiles), plus `docs/TODOS.md`. `tests/audit-cli-contract.test.ts` was declared and not edited.

### Track 74A: Keep /pair-review to human-judgment items ✓ Shipped (v0.78.0)
_id: wi-3f85fa_
- 2026-11-09: merged [PR #227](https://github.com/kbitz/gstack-extend/pull/227) (commit `0667987`, 15:58Z); verified land-time Track 74A, introduced in the 2026-11-07 regeneration (`f3a35fa`, PR #219).
- The preparation receipt's completion matrix reports 56 of 56 VERIFIED with no deferrals, after one owner-authorized repair-only continuation ("74a - continuation"). `/pair-review` lists only checks that need the user's judgment or access, prepares each and attaches the agent's evidence, verifies a fix itself before asking for a retest and keeps a failed result on record; the coverage-bundle, coverage-graph and coverage-editing machinery is removed (the skill went from 1,899 to 1,774 lines), and the H-C `Results:` line stays readable. Its review recorded eight installed-agent test gaps (G1–G8), deferred to Future with its eval scenarios pointed at the two-driver qualification.
- Files beyond its `_touches:`: `docs/TODOS.md` only.

### Track 73B: Carry release-note disclosures from the plan through the review handoff ✓ Shipped (v0.82.0)
_id: wi-1a772b_
- 2026-11-10: merged [PR #231](https://github.com/kbitz/gstack-extend/pull/231) (commit `437a9e6`, 03:31Z); verified land-time Track 73B (the full receipt's scope reads "Track73B plus confidence-scale addition"), introduced in the 2026-11-07 regeneration (`f3a35fa`, PR #219).
- The preparation receipt's completion matrix reports 13 of 13 VERIFIED (AC1–AC7, T1–T5 and S1, the owner's addition "2 switch to 0-100, keep it simple!") with no deferrals. `/plan-track` can write `Release note:` and `Upgrade risk:` lines only when a change needs a disclosure and documents the exact `_release:` line; `/review-and-prep` prints `User-facing change:` lines beside, never inside, its handoff lines; `docs/workflow-handoffs.md` documents the grammar with fixtures; delegated reviews ask for 0–100 confidence. Live model adherence is unproven. Its review recorded three test gaps: one placed on Track 75A, two deferred to Future.
- Files beyond its `_touches:`: `docs/delegated-review.md`, `src/review-delegate/delegate.ts` and `tests/review-delegate.test.ts` (the S1 addition), `tests/fixtures/handoffs/release-disclosures-*.txt` and `docs/TODOS.md`.

### Track 74B: Add a one-command full-suite run for fresh checkouts ✓ Shipped (v0.75.1)
_id: wi-919c00_
- 2026-11-08: merged [PR #223](https://github.com/kbitz/gstack-extend/pull/223) (commit `fb04192`, 17:02Z). It was never on the roadmap and carried no Track ID; its plan cites the owner's decision of 2026-11-08 ("B", a repository script over a transport setting, confirmed "yes"). This regeneration numbers it.
- The preparation receipt's completion matrix reports 12 of 12 VERIFIED. `scripts/full-suite.sh` changes to the repository root (also with `CDPATH` exported), runs `bun install --frozen-lockfile`, then `EVALS_ALL=1 bun run test`, and exits with the suite's status; it has its own test and a `CLAUDE.md` Testing paragraph. A receipt-only note that five other scripts share the `CDPATH` pattern was not filed to the inbox.

### Track 74C: Preserve full-review records and bound PR body size ✓ Shipped (v0.79.0)
_id: wi-5e89ce_
- 2026-11-09: merged [PR #228](https://github.com/kbitz/gstack-extend/pull/228) (commit `5b54ffe`, 19:55Z). It was never on the roadmap and carried no Track ID; it ran from a caller's approved private plan. This regeneration numbers it.
- The preparation receipt's completion matrix reports 47 VERIFIED. `/review-and-prep` writes the full-review baseline record once, checks for a missed write at the next cycle's start and recovers it late, and kept every PR body it writes at or under 45,000 characters (a budget Track 74D replaced in v0.80.0). Its review recorded ten test gaps, deferred to Future. Track 75B's evidence mapping depends on its record.

### Track 74D: Keep workflow PR bodies and receipt comments compact ✓ Shipped (v0.80.0)
_id: wi-6c0ef6_
- 2026-11-09: merged [PR #230](https://github.com/kbitz/gstack-extend/pull/230) (commit `423cba3`, 23:47Z). It was never on the roadmap and carried no Track ID; it ran from a caller's approved implementation handoff. This regeneration numbers it.
- The preparation receipt's completion matrix reports 14 of 14 VERIFIED (AC1–AC9, T1–T5). `/review-and-prep` writes a short PR body and one compact receipt comment and keeps the full receipt in a local hash-bound file; `/ship-and-land`'s section becomes a short summary linking its own full receipt; the 45,000-character budget and its evidence comment are retired, and an older receipt comment without a `Full receipt:` line is read as a legacy full receipt. Its review recorded two test gaps, placed on Track 75A.

### Track 74E: Give delegated review parts read-only repository access and tools ✓ Shipped (v0.81.0)
_id: wi-f16236_
- 2026-11-10: merged [PR #229](https://github.com/kbitz/gstack-extend/pull/229) (commit `03eb9fa`, 01:12Z). It was never on the roadmap and carried no Track ID; it implemented the owner-approved card of this title from the project manager's card files, and the owner approved its plan and later exceptions ("Approve both", "Approve this named exception and continue", "Approve this risk and later base merges under those conditions"). This regeneration numbers it.
- The local full receipt's completion matrix reports 52 VERIFIED and 17 DEFERRED BY USER, including AC7, the post-release real run (PM1 in `docs/acceptance/delegate-tools-mode.md`), which this regeneration places on Track 75D. `bin/review-delegate` accepts an opt-in tools-mode provider (`"access": "tools"`, `"cli": "claude-code"`, `"commands"`) that runs Claude Code with its normal HOME and sign-in in a disposable copy at the reviewed head, limited by Claude Code's permission flags; diff-only providers and runs without a `Review delegates:` line are unchanged. The review stopped at its cycle cap and then ran an owner-authorized full continuation. Its review filed twenty inbox items (DT01–DT20): this regeneration places one on Track 75D, kills nine and defers ten to Future.

## Individual Track history
_tombstone: 75_

### Track 75A: Review stop rules: block on shown findings, re-audit post-audit changes, document capped-review recovery ✓ Shipped (v0.83.0)
_id: wi-ddd762_
- 2026-11-10: merged [PR #234](https://github.com/kbitz/gstack-extend/pull/234) (commit `7891822`, 15:00Z); verified land-time Track 75A, introduced in the 2026-11-10 regeneration (`bcf1f80`, PR #232) from the 2026-11-07 review-evidence card and the two 2026-11-08 fold-in cards.
- The local full receipt's completion matrix reports 66 of 66 rows VERIFIED with no deferrals or blocked scope. `/review-and-prep` accepts two opt-in `review-and-prep-policy/v1` values, each with an installed-support check: `blocking=shown` (a finding outside the safety classes blocks readiness only when shown at the reviewed head) and `post-audit=classify` (a change after the documentation audit's last attempt stops for the owner only when it touches documented behavior, and the receipt names each change and why); the defaults are unchanged. `docs/workflow-handoffs.md` documents capped-review recovery while `/ship-and-land` still refuses a stopped draft; protocol and handoff tests lock the rules and the two recorded receipt and disclosure test gaps; `docs/acceptance/review-fix-policy.md` records an unpaired before sample, with "after" unknown and no installed-agent run. Its review recorded one test gap (neighboring review-policy bullet slices), which this regeneration places on Track 78A; the open "after" measurement and installed-agent check go to Track 81A.
- Files beyond its `_touches:`: `docs/acceptance/review-fix-policy.md`, `src/upstream-check/cli.ts` (two exemptions for the new capability checks) and `docs/TODOS.md`.

### Track 75B: Map review facts to a portable evidence reference ✓ Shipped
_id: wi-7a07e1_
- 2026-11-10: merged [PR #233](https://github.com/kbitz/gstack-extend/pull/233) (commit `f38423d`, 13:06Z); verified land-time Track 75B, introduced in the 2026-11-10 regeneration (`bcf1f80`, PR #232). A documentation-only change, shipped without a version bump, so it has no release version.
- The local full receipt's completion matrix reports 15 of 15 VERIFIED with no deferrals. `docs/designs/review-evidence-envelope.md` (new) maps the review facts (commit and tree, scope, completed, converged and cycles, the review binding, verified and imported lanes, and the write-once baseline record) to the existing portable evidence bundle, checks the full-scope, completion, convergence and binding predicates independently, and specifies missing, stale and unavailable cases without treating a nonconverged full scope as a completed baseline; no runtime was added. Its receipt's optional documentation debt (no incoming link to the design) is placed on Track 76B.
- Files beyond its `_touches:`: none.

## Individual Track history
_tombstone: 76, 77, 78, 79_

### Track 76A: Honor the contract's workspace signal in the skills ✓ Shipped (v0.84.0)
_id: wi-7eaadd_
- 2026-11-10: merged [PR #236](https://github.com/kbitz/gstack-extend/pull/236) (commit `01fa0fb`, 20:51Z); verified land-time Track 76A, introduced in the 2026-11-07 regeneration (`13c6053`, PR #214) as 74B and relabelled 75B (`f3a35fa`, PR #219) and 76A (`bcf1f80`, PR #232). It started ahead of the Group order with the owner's approval ("yes re 76a", 2026-11-10).
- The local full receipt's completion matrix reports 13 of 13 VERIFIED with no deferrals. The guards in `/implement`, `/review-and-prep` and `/ship-and-land` honor a non-empty `GSTACK_EXTEND_WORKSPACE_OWNER`, with Paseo documented as one provider; the Conductor visibility block, its cohort and the `.context/` fallbacks are gone from `/full-review`, `/pair-review` and `/roadmap`; protocol tests lock the guards, the removal, the `CLAUDE.md` never-shared sentence and the pause head binding; the release notes disclose the incompatible change as a 0.x MINOR. Its review recorded three test gaps: this regeneration places one on Track 86A and defers two to Future.

### Track 77A: Retire the last Conductor route and publish the stable compatibility and recovery catalog ✓ Shipped (v0.85.0)
_id: wi-8c545b_
- 2026-11-11: merged [PR #237](https://github.com/kbitz/gstack-extend/pull/237) (commit `14972a8`, 01:52Z); verified land-time Track 77A, introduced in the 2026-11-07 regeneration (`13c6053`, PR #214) as 75A and relabelled 76A (`f3a35fa`, PR #219) and 77A (`bcf1f80`, PR #232); the 2026-11-10 regeneration (`83a5021`, PR #235) merged the Conductor quota route into it.
- The local full receipt's completion matrix reports all 54 rows VERIFIED. `docs/compatibility.md` (new) catalogs the stable interfaces, experimental exclusions, version rules and recovery links; the quota ledger's `--conductor-store` input and `--route conductor` are removed while stored historical runs keep their attribution; the release notes disclose the removal. O5 acceptance stays an owner gate. Its review recorded two test gaps, deferred to Future by this regeneration.

### Track 76B: Design the review run state and ship its recording helper ✓ Shipped (v0.86.0)
_id: wi-1a5adb_
- 2026-11-11: merged [PR #238](https://github.com/kbitz/gstack-extend/pull/238) (commit `a56318f`, 02:48Z); verified land-time Track 76B, introduced in the 2026-11-10 regeneration (`83a5021`, PR #235).
- The final full receipt's completion matrix reports 47 VERIFIED and none partial, missing or deferred, for "Track 76B in full with owner scope cut" (the owner approved the convergence, "Approved", and the size, "To review is fine"); design D14's adoption and hardening items stayed outside it by design. `docs/designs/review-run-state.md` specifies the state schema, the start, record, checkpoint and finish contracts and the derivation map; `bin/review-state` records one validated, replayable, atomically written state per run. Its reviews filed six test gaps and twenty non-blocking follow-ups, each dispositioned by this regeneration.

### Track 77B: Record the review run state in /review-and-prep and derive its telemetry and finding attribution ✓ Shipped (v0.89.0)
_id: wi-2e500c_
- 2026-11-11: merged [PR #242](https://github.com/kbitz/gstack-extend/pull/242) (commit `35d0956`, 20:16Z), released as v0.87.0, the first of three PRs under the owner's split ("77b split is fine"): `telemetry-call start` reports unavailable state or handoff storage, the helper gains checkout version identity, compatible v1 defaults, newer-schema refusal and per-record segments, and the four run-usage test gaps have tests (25 matrix items VERIFIED).
- 2026-11-12: merged [PR #243](https://github.com/kbitz/gstack-extend/pull/243) (commit `bc33386`, 04:13Z), released as v0.88.0: read-only `review-state export` and opt-in `gstack-extend-telemetry derive` rebuild metrics, finding attribution and stage rows from the state, including a segment that could not write telemetry (34 of 34 VERIFIED).
- 2026-11-12: merged [PR #244](https://github.com/kbitz/gstack-extend/pull/244) (commit `9c0d297`, 20:27Z), released as v0.89.0: the opt-in `run-state=record` value with its capability check and the on-demand calls procedure (`docs/review-run-state-calls.md`), with the plan's `## Post-merge` row for reverting the orchestrator's temporary sandbox grant; every completion-matrix row VERIFIED. Verified land-time Track 77B across the three PRs, introduced in the 2026-11-10 regeneration (`83a5021`, PR #235). This record does not show whether the caller reverted the grant. Three of the first five opted-in reviews lost their state because the caller passed delegated part names the helper refuses; Track 80A repairs that.

### Track 78A: Render the review receipt, PR text and handoff lines from the run state ✓ Shipped (v0.92.0)
_id: wi-1adb92_
- 2026-11-13: merged [PR #247](https://github.com/kbitz/gstack-extend/pull/247) (commit `51b278b`, 05:02Z), released as v0.90.0, the first PR under the owner's split ("Split", 2026-11-12): the dormant `review-state render` command and `ready` checkpoint, byte-compatibility fixtures for the kept lines and the owning-bullet tests for neighboring review-policy slices, with no caller wiring (AC1–AC10 VERIFIED).
- 2026-11-13: merged [PR #249](https://github.com/kbitz/gstack-extend/pull/249) (commit `d051274`, 18:12Z), released as v0.92.0: the opted-in caller renders receipts, PR text and handoff lines from the state with a per-output inline fallback (21 of 21 VERIFIED). Verified land-time Track 78A across both PRs, introduced in the 2026-11-10 regeneration (`83a5021`, PR #235). Installed-agent journey acceptance stays with the measurement Track (now 81B). The first PR's review recorded nine test gaps, placed on Tracks 81A and 83A.

### Track 79A: Resume from the run state ✓ Shipped (v0.93.0)
_id: wi-a02cf9_
- 2026-11-13: merged [PR #250](https://github.com/kbitz/gstack-extend/pull/250) (commit `31f59ad`, 21:31Z); verified land-time Track 79A, part 1, introduced in the 2026-11-10 regeneration (`83a5021`, PR #235). The owner split the Track on 2026-11-13 ("1 - approved", "2 - sounds good"): this part carries Done-when (1); Done-when (2) and (3), slimming the skill and the inherited D14 items form part 2, which this regeneration places as Tracks 81A, 81B, 82A and 83A.
- The final full receipt's completion matrix reports 58 rows: 56 VERIFIED and 2 out of scope (owner-assigned to part 2), none deferred, partial or missing. An interrupted open run resumes into a new segment, the old segment closing with `end: "interrupted"` at its last helper stamp; export and derive report an unknown outcome without a false run end; read-only `review-state show` reports freshness against `--base` and `--wtree`. Older helpers report `newer-schema` for a state holding an interrupted segment. Its review recorded seven test gaps, placed on Tracks 80A and 81A.

### Track 77C: Ask the merge question in an interactive /docs-ship run ✓ Shipped (v0.86.1)
_id: wi-e0c42c_
- 2026-11-11: merged [PR #239](https://github.com/kbitz/gstack-extend/pull/239) (commit `b4d8dbe`, 04:42Z). It was never on the roadmap and carried no Track ID; it implemented the owner-approved card of this title from the project manager's card files (owner, 2026-11-11: "it should be a similar experience" to `/ship-and-land`). This regeneration numbers it.
- Its receipt verifies all seven scope items: an interactive `/docs-ship` presents its result as an intermediate step and continues to the existing merge question in the same invocation; the no-question output and explicit approval for the verified head are unchanged.

### Track 77D: Accept punctuation after "because" in a delegate's Recommendation line ✓ Shipped (v0.86.2)
_id: wi-900a07_
- 2026-11-11: merged [PR #240](https://github.com/kbitz/gstack-extend/pull/240) (commit `275f408`, 04:55Z). It was never on the roadmap and carried no Track ID; it implemented the owner-approved card of this title ("yes", 2026-11-11). This regeneration numbers it.
- Delegated reviews that close with a `because,` recommendation keep their valid findings instead of falling back; the parser accepts the approved word-boundary grammar and keeps strict finding validation, with regression cases for nine findings, recovery, rejected inputs and the installed classifier.

### Track 77E: List the compact receipt markers and the delegate receipt grammar as stable ✓ Shipped
_id: wi-b679e6_
- 2026-11-11: merged [PR #241](https://github.com/kbitz/gstack-extend/pull/241) (commit `e43fe7e`, 12:40Z). It was never on the roadmap and carried no Track ID; it implemented the owner-approved card of this title ("yes", 2026-11-11, to the orchestrator's manager's request). Documentation only, with no version bump, so it has no release version; it is first released in v0.87.0. This regeneration numbers it.
- `docs/compatibility.md` and `docs/delegated-review.md` list the compact receipt's kept markers and the delegated-review receipt grammar as stable surfaces, with exact formats, placement, version rules and the private runner boundary.

### Track 77F: Put review verdict lines after the recommendation ✓ Shipped (v0.89.1)
_id: wi-042622_
- 2026-11-12: merged [PR #245](https://github.com/kbitz/gstack-extend/pull/245) (commit `2fa3818`, 21:45Z). It was never on the roadmap and carried no Track ID; it implemented the owner-approved card "Put the outside voice's VERDICT line last so upstream's classifier credits it" (owner, 2026-11-12: "do we need to fix anything to prevent in future?"). This regeneration numbers it.
- The outside-review and delegate prompts ask for the recommendation before a final verdict line, and the delegate parser accepts one exact trailing verdict while keeping every finding and rejecting misplaced, duplicate or trailing content. The owner accepted both saved outside voices as a formatting-only coverage exception ("Yes to all"). It filed five observations and two live-compliance checks, killed by this regeneration.

### Track 77G: Make the docs-ship SHA claim test deterministic ✓ Shipped (v0.89.2)
_id: wi-ac02e8_
- 2026-11-12: merged [PR #246](https://github.com/kbitz/gstack-extend/pull/246) (commit `d9c322e`, 22:58Z). It was never on the roadmap and carried no Track ID; it implemented the owner-approved card of this title ("Yes to all", 2026-11-12). This regeneration numbers it and discharges the Future entry "Fix the docs-ship SHA test that fails when the commit prefix is all digits".
- The test cites a deterministic real Git commit instead of a random one, and a direct case pins the checker's intentional digit-only exclusion; checker behavior is unchanged.

### Track 77H: Stop the review's secret scan from flagging its own evidence paths and PR comment links ✓ Shipped (v0.91.0)
_id: wi-017182_
- 2026-11-13: merged [PR #248](https://github.com/kbitz/gstack-extend/pull/248) (commit `c1a2326`, 13:15Z). It was never on the roadmap and carried no Track ID; it implemented the owner-approved card of this title ("Yes to all", 2026-11-12). This regeneration numbers it.
- `bin/secret-dispositions scan-text` clears exact run-bound evidence paths and current-PR comment values while keeping every other scanner finding, fails closed on invalid input, and `/review-and-prep` routes its PR-text scans through it. The owner chose a full continuation ("2 yes"): demonstrated blockers fixed, the rest filed. Of its seventeen filed items this regeneration places six on Track 80B, defers one and kills ten.

## Individual Track history
_tombstone: 80, 81_

### Track 80B: Requalify secret dispositions on the installed upstream and retire the consumer-named draft ✓ Shipped (v0.93.1)
_id: wi-caba82_
- 2026-11-14: merged [PR #252](https://github.com/kbitz/gstack-extend/pull/252) (commit `36a66ad`, 05:20Z); verified land-time Track 80B (its approved plan is titled with the card), original Group 80.
- Its receipt reconciles all 32 plan rows as verified, with no deferral: `bin/secret-dispositions` reads both upstream added-line shapes, keeps fail-closed matching and refuses a binary finding by name; the five recorded test gaps have tests; the draft upstream issue and its pointer are deleted and the fixture no longer names the consumer project. The opt-in installed-scanner fixture uses the card's recorded-version alternative: one assertion still fails on the installed scanner, a limitation stated in `docs/secret-dispositions.md`.

### Track 80A: Let opted-in reviews with delegated parts record their run state ✓ Shipped (v0.93.2)
_id: wi-289dff_
- 2026-11-14: merged [PR #253](https://github.com/kbitz/gstack-extend/pull/253) (commit `50c641f`, 14:13Z); verified land-time Track 80A (its approved plan is titled with the card), original Group 80.
- Its receipt verifies 61 completion rows with none partial or deferred: `start` accepts the `delegate=` part names and stores the helper's part labels with the stored format unchanged, refuses an unknown part, gives `continuation` refusals a specific message, and the release notes disclose the fix.

### Track 81A: Harden the review-state helper and show an example in each command's help ✓ Shipped (v0.94.0)
_id: wi-819cbb_
- 2026-11-14: merged [PR #254](https://github.com/kbitz/gstack-extend/pull/254) (commit `6df3b69`, 22:09Z); verified land-time Track 81A (its receipt binds the plan to Track 81A's outcomes), original Group 81.
- Its receipt verifies all 16 plan rows and one approved repair: the temporary-file sweep, the directory sync after rename, the evidence recheck under the lock (refusing `evidence-changed`), an `Example:` line for every request and render shape and for `show` and `export --help`, the D14 items marked done and D9's locators corrected; the owner approved reserving the helper's temporary names ("Yes", 2026-11-14).

### Track 80E: Make orchestrated run-state recording succeed reliably ✓ Shipped (v0.94.1)
_id: wi-7f8295_
- 2026-11-15: merged [PR #255](https://github.com/kbitz/gstack-extend/pull/255) (commit `0c1c33f`, 02:33Z). It was never on the roadmap and carried no Track ID; it implemented the orchestrator's owner-approved item of this title. This regeneration numbers it.
- Its receipt verifies the plan: D15 classifies six observed refusal causes, `record pass` stamps an omitted start or completion time, upstream `CRITICAL` and `INFORMATIONAL` labels are accepted on input, and a refused record's `Run state:` line names the bounded, escaped violation. Its three-consecutive-recordings success target is measured after release; Track 82A restates it.

### Track 80F: Recognize standalone Grok session markers ✓ Shipped (v0.94.3)
_id: wi-e21dcf_
- 2026-11-15: merged [PR #257](https://github.com/kbitz/gstack-extend/pull/257) (commit `957ea05`, 16:28Z). It was never on the roadmap and carried no Track ID; it implemented the orchestrator's owner-approved item "Harness detection and by-hand classification at parity across providers". This regeneration numbers it.
- Its receipt verifies 28 completion rows: a valid standalone `GROK_SESSION_ID` now detects Grok for harness detection and start/finish pairing; Codex, Cursor and Grok each have a documented qualification status in the hand-use record; no non-Claude by-hand run is newly classified `user-directed`; terminals that carry neither Grok marker (Paseo's ACP terminals) stay undetected, with a drafted upstream request.

## Individual Track history
_tombstone: 82, 83, 84_

### Track 82A: Caller output reliability: run-state payloads and the implement coverage line ✓ Shipped (v0.94.4)
_id: wi-fcfa8d_
- 2026-11-15: merged [PR #259](https://github.com/kbitz/gstack-extend/pull/259) (commit `b82e0f2`, 22:22Z); verified land-time Track 82A (its approved plan, the orchestrator's item fa720a73, names the Track), original Group 82.
- Its receipt verifies all 16 completion rows with no user deferral: `candidate.tree` is accepted when it equals the commit's tree and refused otherwise, the delegate runner's `parts[]` entry is accepted as `delegate` with a `PART_KEYS` lock, D15 classifies both causes and restates the three-consecutive-recordings success target, and every `/implement` handoff carries numeric deferred and blocked counts. Measuring that target is the measurement Track's work (86A in the 2026-11-16 regeneration). Its review recorded three test gaps, deferred by that regeneration.

### Track 83A: Make the documented run-state calls and evidence paths match the helper ✓ Shipped (v0.94.5)
_id: wi-f6826d_
- 2026-11-16: merged [PR #260](https://github.com/kbitz/gstack-extend/pull/260) (commit `9d0c192`, 02:20Z); verified land-time Track 83A (its approved plan is titled with the card), original Group 83.
- Its receipt verifies all 65 completion rows: a delegated part's unreported wall time and token counts are stored as `null` and rendered `unknown`, the documented call shapes and every example pass the validator, the evidence directory is defined once and created before review, delegate call claims live in one branch-scoped directory, and the pregate record and documentation section stay inside the invocation's evidence directory. Its review recorded one test gap, deferred by the 2026-11-16 regeneration.

### Track 84A: Let a capped review continue after a full second cycle, and settle test-tooling repairs under classify ✓ Shipped (v0.95.0)
_id: wi-680c95_
- 2026-11-16: merged [PR #261](https://github.com/kbitz/gstack-extend/pull/261) (commit `99d0c54`, 13:09Z); verified land-time Track 84A (its approved plan is titled with the card), original Group 84.
- Its receipt verifies all 42 completion rows: a completed full-scope cycle 2 that reruns each reproduced probe writes `cycle-1-fix-review` with scope `full`, activation warns when `in-cap=full` is paired with `continuation=repair-only`, and `post-audit=classify` gains the closed `test-tooling` class, with package manifests, CI workflows and install entry points kept as broad fallback. Its plan also carries items (1) and (2) of the Future entry "Reproduced-defect baseline follow-ups" (the full-scope fix review and the `rowFor` extension); that entry's other items stay deferred. Its review recorded four test gaps: the 2026-11-16 regeneration placed one on Track 85D and deferred three.

### Track 84C: Build run-state requests in the helper instead of by hand ✓ Shipped (v0.96.0)
_id: wi-ee86b5_
- 2026-11-16: merged [PR #262](https://github.com/kbitz/gstack-extend/pull/262) (commit `6b6f0bb`, 15:56Z). It was never on the roadmap and carried no Track ID; it implemented the orchestrator's owner-approved item of this title (item 42e20194). This regeneration numbers it.
- Its receipt verifies all 14 completion rows: `bin/review-state build` turns fact flags and evidence files into canonical requests for all seven state-writing commands, and `run-state=record` sends every record through it. Its first real use (PR #263's review) still fell back on a rejected correction's resolution, which Track 85A (the orchestrator's item 507f6f8e) repairs. Its review recorded seven test gaps: this regeneration placed one on Track 85D, folded one into Track 86A's measurement and deferred five.

### Track 84D: Measure what blocking=shown drops, and give review parts the plan's settled decisions ✓ Shipped (v0.97.0)
_id: wi-b52cfc_
- 2026-11-16: merged [PR #263](https://github.com/kbitz/gstack-extend/pull/263) (commit `8816a39`, 20:09Z). It was never on the roadmap and carried no Track ID; it implemented the orchestrator's owner-approved item of this title (item 7d09b5f8). This regeneration numbers it.
- Its receipt verifies all 53 completion rows: review parts receive the approved plan's accepted decisions and an optional `.gstack/review-rules.md` read from the base branch, a finding that only contests one is recorded on its own `Finding settled:` line while safety claims are never settled, `bin/review-delegate run` accepts `--settled FILE`, and `docs/acceptance/review-unshown-findings.md` records the measurement (386 unshown findings across 50 PRs; 9 of 100 unshown `CRITICAL` findings later confirmed) and a **change** decision, which this regeneration places as Track 85D. Its review recorded five test gaps, deferred by this regeneration.

## Individual Track history
_tombstone: 85_

### Track 85A: Make review-state build derive cross-field values the validator ties together ✓ Shipped (v0.97.1)
_id: wi-7b652c_
- 2026-11-17: merged [PR #265](https://github.com/kbitz/gstack-extend/pull/265) (commit `2cb1d74`, 05:46Z); verified land-time Track 85A (the orchestrator's item 507f6f8e, declared active by the 2026-11-16 regeneration), original Group 85.
- Its receipt and HEAD carry the card: `build record correction` writes resolution `unknown` for a rejected correction (PR #263's request replays as C16 in `tests/review-state.test.ts`); the design's "Builder coverage of cross-field rules" table is checked against `applyCommand` by a test; without `run-state=record` review output is unchanged; the release commit alone carried VERSION and CHANGELOG. The card asked that a flag contradicting a determined value be refused; the implementation replaces it with the determined value and reports the override (stderr `WARNING BUILD_OVERRIDE:`, `detail.overrides`, `build-overrides.jsonl`), as the design's 2026-11-16 history entry records, and the manager, relaying the owner's regeneration request, recorded it shipped on 2026-11-17 as "builder overrides determined values". Its review recorded six test gaps, deferred by the 2026-11-17 regeneration.

### Track 85D: Probe a concrete CRITICAL attacker or outside finding before leaving it unshown ✓ Shipped (v0.97.2)
_id: wi-3779c9_
- 2026-11-17: merged [PR #266](https://github.com/kbitz/gstack-extend/pull/266) (commit `e34ef38`, 13:09Z); verified land-time Track 85D (the orchestrator's item dbf0d231), original Group 85.
- Its receipt and HEAD carry the card: `skills/review-and-prep.md`'s **Probe before not-shown** paragraph runs one bounded reproduction probe (up to 300 seconds) before a qualifying `CRITICAL` adversarial, red-team or outside finding is recorded `reason=not-shown`, a reproduced failure blocks readiness, and the probe's evidence file is named in `evidence=`; `docs/workflow-handoffs.md`'s `blocking=shown` description states the probe; contract-token tests and both recorded test gaps (the `--greptile-value` Resume assertion and owning-bullet anchors) are in `tests/skill-protocols-review-and-prep.test.ts`; the 0.97.2 notes disclose the changed opt-in value. Its receipt notes that static tests do not establish installed-agent compliance.

### Track 85E: Make review-state build fill in a correction's supersedes reference ✓ Shipped (v0.97.3)
_id: wi-384c1b_
- 2026-11-17: merged [PR #267](https://github.com/kbitz/gstack-extend/pull/267) (commit `8660b9a`, 17:05Z). It was never on the roadmap and carried no Track ID; it was carded on the owner's word outside the roadmap (the orchestrator's item 60e9bd97). This regeneration numbers it.
- Its receipt: `build record correction` derives `supersedes` from validated run state, keeps first-correction omission and existing-ID replay bytes, and replaces a contradicting `--supersedes` with an override warning; PR #265's second correction replays as C17. Its review recorded three test gaps, deferred by this regeneration.

### Track 85F: Put delegated-part instructions before the diff, and report cumulative delegate counts ✓ Shipped (v0.98.0)
_id: wi-446210_
- 2026-11-17: merged [PR #268](https://github.com/kbitz/gstack-extend/pull/268) (commit `7a1b62d`, 17:18Z). It was never on the roadmap and carried no Track ID; it was carded on the owner's word outside the roadmap (the orchestrator's item ea20cbc2). This regeneration numbers it.
- Its receipt: delegated parts receive their checklist and context before the diff, with a closing marker that identifies truncated material; diff mode attaches complete changed non-test source files within a 180 KiB prompt cap; receipts keep one `Delegated part:` line per part for each review cycle. Its review recorded the changed-source collector's untested branches as one test-gap item, deferred by this regeneration.

### Track 85G: Fix PR #256's acceptance evidence ✓ Shipped
_id: wi-2c2f78_
- 2026-11-17: merged [PR #269](https://github.com/kbitz/gstack-extend/pull/269) (commit `90adc05`, 18:37Z). It was never on the roadmap and carried no Track ID; it was carded on the owner's word outside the roadmap after a post-merge spot check of PR #256. Documentation change with no version bump of its own; first contained in the v0.98.1 release. This regeneration numbers it.
- It corrected PR #250's merge commit and the 0.78.0 CLI row's revision, replaced private consumer repositories and machine hostnames in the attacker-parts and hand-use telemetry records with generic labels, and extended the attacker-parts record test to reject owner repository paths. Its session filed the remaining personal-tooling path in `docs/acceptance/review-concurrency.md`, placed by this regeneration as Track 86E.

### Track 85H: Make review-state build produce valid coverage-audit details ✓ Shipped (v0.98.1)
_id: wi-7cff23_
- 2026-11-17: merged [PR #270](https://github.com/kbitz/gstack-extend/pull/270) (commit `23f0bfc`, 19:40Z). It was never on the roadmap and carried no Track ID; it was carded on the owner's word outside the roadmap (the orchestrator's item 31f92466). This regeneration numbers it.
- Its receipt: a skipped or not-applicable coverage audit records with its reason in the result and threshold `n/a` when no percentage is given, an over-long threshold explanation moves into the result with an override warning instead of being refused (PRs #266's and #267's audits replay as C18), and `build record` accepts `--dir DIR` between `record` and its subtype. Its review was the first of D15's three consecutive recorded reviews. It recorded three test gaps, deferred by this regeneration.

## Individual Track history
_tombstone: 86, 87, 88_

### Track 86E: Replace the personal-tooling path in the review-concurrency acceptance record ✓ Shipped
_id: wi-92d79e_
- 2026-11-18: merged [PR #273](https://github.com/kbitz/gstack-extend/pull/273) (commit `dbe7c13`, 00:05Z); verified land-time Track 86E (its PR title and brief name the card), original Group 86. Documentation change with no version bump of its own; first contained in the v0.98.2 release.
- The `#202` and `#207` rows' Host / harness cells in `docs/acceptance/review-concurrency.md` describe the state root as a private state root, keeping every other fact; its `/docs-ship` receipt found the change in scope with no departure from the brief.

### Track 86B: Loosen /review-and-prep's wording locks and state each rule once ✓ Shipped (v0.98.2)
_id: wi-4a62b9_
- 2026-11-18: merged [PR #272](https://github.com/kbitz/gstack-extend/pull/272) (commit `a9b8d5a`, 01:10Z); verified land-time Track 86B (the orchestrator's item a4488ab9, declared active by the 2026-11-17 regeneration; its approved plan is titled with the card), original Group 86.
- Its receipt and HEAD carry the card: duplicate and sentence locks give way to contract guards and mutations, the skill states shared rules once with one conditional-line table for final, paused and stopped receipts, and the `Base issue:` form lives in `docs/source-tag-contract.md`; the PR states the counts (the review suite 4,852 → 2,726 lines and 255 → 111 tests; the skill 5,150 → 5,009 lines and 344,271 → 334,023 bytes). The developer accepted one documentation-freshness exception, and the review recorded one optional test gap (unavailable-template uniqueness), placed by this regeneration on Track 90A.

### Track 88B: Keep local evidence paths out of public PR bodies ✓ Shipped (v0.99.0)
_id: wi-60da91_
- 2026-11-18: merged [PR #274](https://github.com/kbitz/gstack-extend/pull/274) (commit `dd10953`, 04:32Z). It was never on the roadmap and carried no Track ID; it implemented the card of this title, carded outside the roadmap on the developer's word (2026-11-17, "2 - yes"; the orchestrator's item 15515f11). This regeneration numbers it.
- Its receipt: published receipts from `/review-and-prep` and `/ship-and-land` use locators relative to the producing skill's evidence root, private receipts keep usable local paths, legacy receipt paths stay readable, and the 0.x MINOR release notes disclose the change for tools that opened those paths. Its review recorded one test gap (a prepared handoff through a directory alias), deferred by this regeneration.

### Track 87A: Move the full-review record fence into a helper and decide the telemetry copy ✓ Shipped (v0.100.0)
_id: wi-58b3ed_
- 2026-11-18: merged [PR #275](https://github.com/kbitz/gstack-extend/pull/275) (commit `ba552af`, 09:47Z); verified land-time Track 87A (its approved plan is titled with the card), original Group 87.
- Its receipt and HEAD carry the card: `bin/review-state full-review-record` writes and checks the cycle-1 records with its own `--help`, the skill calls it in one line, and direct CLI and protocol tests replace the markdown-extraction tests; the skill went from 5,009 to 4,881 lines. The developer chose to keep the Workflow metrics copy. Its review recorded four test gaps: two are already on Track 89A's fence test-gap task, and two are deferred by this regeneration.

### Track 86A: Measure the recorded run-state path on real runs and decide its default ✓ Shipped
_id: wi-e0d069_
- 2026-11-18: merged [PR #276](https://github.com/kbitz/gstack-extend/pull/276) (commit `20994ab`, 13:43Z); verified land-time Track 86A (its PR title and approved plan name the card), original Group 86. Documentation change with no version bump of its own; first contained in the v0.101.0 release.
- `docs/acceptance/review-run-state.md` records E15's before and after figures and the developer's decision ("2 b") to adopt the recorded path on reliability grounds, which superseded the card's sample bound and 50% target: three consecutive orchestrated reviews kept complete records in every segment, and mean bookkeeping and resume output fell 27.3%. Per-record `seq` and `input_sha256` are dropped with the reason. The record commits a remeasurement after Track 89A ships, placed by this regeneration as Track 90C.

### Track 88A: Finish the review-state helper's default-promotion items ✓ Shipped (v0.101.0)
_id: wi-a11c58_
- 2026-11-18: merged [PR #277](https://github.com/kbitz/gstack-extend/pull/277) (commit `cdad935`, 17:33Z); verified land-time Track 88A (its approved plan is titled with the card), original Group 88.
- Its receipt and HEAD carry the card on Track 86A's adopt decision: stale locks are reclaimed, state bound to another host is refused, a corrupt state is moved aside to a named backup when a run starts, and Git execution failures and unexpected errors return `internal-error` with exit 5 and a trace; `seq` and `input_sha256` stay dropped as 86A decided; the recorded version-ordering and store test gaps have tests, and the release notes disclose that older helpers read the new state as a newer schema. Its review recorded six test gaps, deferred by this regeneration.

### Track 88C: Make review-state build handle an absent selected attempt ✓ Shipped (v0.101.1)
_id: wi-59c5d8_
- 2026-11-18: merged [PR #278](https://github.com/kbitz/gstack-extend/pull/278) (commit `d8b7576`, 20:14Z). It was never on the roadmap and carried no Track ID; it implemented a fix carded outside the roadmap after Track 88A's review (the orchestrator's item 3de2c8d5). This regeneration numbers it.
- Its receipt: `bin/review-state build` treats a literal `null` on eligible flags as an omitted flag, and a `voice-complete` call that names neither an attempt nor a `--not-applicable` reason fills in the voice's only completed attempt and reports the derivation; PR #277's request replays as a regression case.

## Individual Track history
_tombstone: 89, 90_

### Track 89B: Detect Muse sessions in telemetry, like the other harnesses ✓ Shipped (v0.102.0)
_id: wi-ac10f2_
- 2026-11-19: merged [PR #280](https://github.com/kbitz/gstack-extend/pull/280) (commit `cb46830`, 00:41Z); verified land-time Track 89B (the orchestrator's item 91804689, declared active by the 2026-11-18 regeneration), original Group 89.
- Its receipt and HEAD carry the card: telemetry recognizes Muse sessions, records `agent: "muse"` and reads the named session log for model and effort, the per-harness table has a Muse row, and Muse's run mode stays `unknown` where Muse exposed no launch evidence, as the card allowed; the release notes disclose the new agent value for pinned schema copies. Its review recorded five Muse log test gaps, deferred by this regeneration.

### Track 90D: Record a finding that several review voices report ✓ Shipped (v0.102.1)
_id: wi-912677_
- 2026-11-19: merged [PR #282](https://github.com/kbitz/gstack-extend/pull/282) (commit `ef2f5e1`, 13:40Z). It was never on the roadmap and carried no Track ID; it implemented a fix carded outside the roadmap (the orchestrator's item 405a9a98). This regeneration numbers it.
- Its receipt: review state keeps each report of a finding ID that several attempts or passes report, receipts list the finding once in `Unresolved:`, and corrections apply from the latest pass that reported it, so recorded reviews no longer drop to the inline path. Its review recorded test gaps on the render fold and correction order, deferred by this regeneration.

### Track 89A: Make the recorded path the default and slim /review-and-prep ✓ Shipped (v0.103.0)
_id: wi-01202c_
- 2026-11-19: merged [PR #281](https://github.com/kbitz/gstack-extend/pull/281) (commit `1782cb0`, 15:40Z); verified land-time Track 89A (the orchestrator's item 47c5f95a, declared active by the 2026-11-18 regeneration; its PR summary names the Track), original Group 89.
- Its receipt and HEAD carry the card: `/review-and-prep` records run state by default and renders receipts, PR text and handoffs from it while every published line keeps its bytes, metrics writes and receipt assembly moved to the helpers, the skill states the recovery for refusals with no ID and the fallback when the helper or calls document is missing under version skew, `tests/review-state.test.ts` gained the fence and render test-gap cases, and the 0.x MINOR release notes disclose the default change. Its review recorded five test gaps, deferred by this regeneration.

### Track 90B: Classify by-hand runs the same way for every provider ✓ Shipped (v0.104.0)
_id: wi-2e3b62_
- 2026-11-20: merged [PR #283](https://github.com/kbitz/gstack-extend/pull/283) (commit `b48054a`, 00:41Z); verified land-time Track 90B (the orchestrator's item 971292ca; its PR title is the card's outcome), original Group 90.
- Its receipt and HEAD carry the card: one by-hand rule classifies every harness, Codex and Muse record `user-directed` from their own named session logs, v4 `run_mode_source` gains `terminal-session` and `host-app-session`, Claude's results are unchanged, Grok and Cursor are documented as unqualified with the reason, the Grok session-marker test gaps have tests, and no upstream request was filed. The developer kept Codex qualified with its resume limitation documented (2026-11-19). The four post-merge by-hand readbacks it added to `docs/acceptance/hand-use-telemetry.md` are pending and move to Track 91D. Its review recorded four launch-reader test gaps, deferred, and one base issue, killed as unobserved, by this regeneration.

### Track 90A: Keep cycle 1's baseline when only the outside voice is unverified (baseline half) ✓ Shipped (v0.105.0)
_id: wi-4d759b_
- 2026-11-20: merged [PR #284](https://github.com/kbitz/gstack-extend/pull/284) (commit `c602252`, 23:57Z); verified land-time Track 90A (its PR brief names the Track and its baseline half), original Group 90.
- Shipped with its baseline half only. On the developer's decision of 2026-11-20 ("1"), at the PR's fourth cycle-cap stop, the credit half (the card's criterion 1, the credit side of criterion 4, and the plan's added criteria 5 and 7) was reverted at `63854bb` and descoped; it is not delivered, `src/` and `bin/` equal the previous main, and it is re-carded as Track 91B. Delivered (the plan's criteria 2, 3, 4's readiness side, 6, 8 and 9): a first full-review cycle whose only incomplete reviewer is an outside voice whose completed reply stayed `unverified` writes a usable baseline that records the voice as missing coverage, cycle 2's fix-review record follows the same rule, a `repair-only` continuation reruns that voice at full scope, `docs/workflow-handoffs.md` and the evidence map state what `completed=true` covers, and the unavailable-template uniqueness test gap has its test. The 0.x MINOR release notes disclose the `completed=true` change and that a stop this release wrote should be continued with this release or a later one. Its review's filings were drained by this regeneration; the handoff contract's section-version question stays with the developer.

## Individual Track history
_tombstone: 91_

### Track 91A: Let a caller accept a documentation-audit gap when nothing documented changed ✓ Shipped (v0.106.0)
_id: wi-d8925a_
- 2026-11-21: merged [PR #286](https://github.com/kbitz/gstack-extend/pull/286) (commit `f210840`, 04:51Z); verified land-time Track 91A (the orchestrator's item 63521387, declared active by the 2026-11-20 regeneration; its approved plan is titled with the card), original Group 91.
- Its receipt and HEAD carry the card: the opt-in `doc-audit-gap=auto` value on the `review-and-prep-policy/v1` line reuses the last documentation audit only when the later changes are undocumented internals or qualifying base merges, authorizes one bounded extra audit attempt, and leaves every other case asking; the handoff contract documents the value, its compatibility check and receipt fields, and `tests/handoff-contract.test.ts` carries the parser cases and the producer-to-consumer eligibility test gap. The plan's post-merge step, sending the orchestrator consumer the exact key and its requirements, is the consumer's transport side, not a Track obligation.

### Track 91B: Credit complete outside and delegated replies only through an exact token from the producer ✓ Shipped (v0.107.0)
_id: wi-353f5a_
- 2026-11-21: merged [PR #287](https://github.com/kbitz/gstack-extend/pull/287) (commit `5e7bae3`, 14:54Z); verified land-time Track 91B (the orchestrator's item defd2a37; its approved plan is titled with the card), original Group 91.
- Its receipt and HEAD carry the card: the outside-review and delegated-part prompts ask for exact closing forms (`NEEDS_CONTEXT: none` and numbered `MET` lines), one shared predicate credits only those forms behind the final-verdict boundary while every other reply still fails closed, the advisory golden cases and installed-only fixtures carry installed gstack's closing `VERDICT:` line, both review docs state the forms, the plan records the developer's answer to the open question (a token counts only in the reply's closing block), and the release notes disclose the prompt change and its call-ID effect. Its review recorded three test gaps, deferred by this regeneration. The plan's post-merge reading of the first real run's saved replies stays with the developer; it is not a Track obligation.

## Individual Track history
_tombstone: 92, 93_

### Track 92A: Start every skill with one fixed preamble command and drop the Cursor and OpenCode install hosts ✓ Shipped (v0.109.0)
_id: wi-d1a7ec_
- 2026-11-22: merged [PR #289](https://github.com/kbitz/gstack-extend/pull/289) (commit `413842a`, 03:18Z; released as v0.108.0, the start command) and [PR #290](https://github.com/kbitz/gstack-extend/pull/290) (commit `8077fa2`, 06:19Z; released as v0.109.0, the host retirement); verified land-time Track 92A (the orchestrator's items 87935ba6 and 038ed607; the developer approved the split at its own boundary, "splitting 92a is fine"), original Group 92.
- Its receipt and HEAD carry the card: every one of the eleven skills starts with the one `~/.gstack-extend/bin/preamble <skill>` line, which `setup` installs beside `telemetry-call` and which prints the root, update-check and telemetry lines the inline block printed, with a clear failure naming the fix when the command is missing; `setup`, the preamble resolver and the telemetry pointer discovery serve only Claude Code and Codex; `setup --host cursor` and `--host opencode` refuse with an unsupported message and `--uninstall` removes owned and orphaned copies; `bin/update-check` emits a bounded `INSTALL_WARN reason=retired_host cause=host_dropped` for leftover copies; the README, the installation guide's Retired install hosts section and the compatibility catalog's Installation ownership row and retired-surface entry say so; and both releases' notes disclose the incompatible changes and their recovery.
- Two items are not Track obligations at closure. The developer deferred the same-run Claude auto-mode observation of the rule, the later helper and telemetry finish in one run (touchpoint `3d40f42e`, recorded on PR #289 under "Checks not run"). The approved plan's follow-up 92E, naming the released version in the catalog's retired-surface entry at the next regeneration, is carried by the stable-channel Track because that entry lives in `docs/compatibility.md`, outside this skill's write set. Test gaps recorded by both PRs went to Future.

### Track 93B: Remove the Cursor quota reader and Cursor and OpenCode telemetry classification ✓ Shipped (v0.110.0)
_id: wi-f88bb3_
- 2026-11-22: merged [PR #294](https://github.com/kbitz/gstack-extend/pull/294) (commit `f8fbf9e`, 21:41Z); verified land-time Track 93B (the orchestrator's item 6601f3d8), original Group 93. A first attempt, [PR #292](https://github.com/kbitz/gstack-extend/pull/292), was closed unmerged after it grew by live-reconciling stored Cursor charges.
- Its receipt and HEAD carry the card: the Cursor quota reader and cost modules and their wiring are gone, stored Cursor records still load and unfiltered `quota runs` can show them, telemetry no longer classifies new runs as Cursor or OpenCode or looks for the gstack helper under either host's former skills directory, historical rows stay valid under both schemas, `docs/quota-ledger.md` and `docs/telemetry.md` say so, and the release notes disclose the change. The live reconciliation of stored Cursor charges was dropped on the developer's word ("b", then "1", 2026-11-22), so the shipped version deletes it; this narrows no Done-when criterion. Its nine recorded test gaps went to Future.

### Track 93C: Accept Codex review dispatch anchors for gstack 1.102.2.0 ✓ Shipped (v0.109.1)
_id: wi-4cef2b_
- 2026-11-22: merged [PR #293](https://github.com/kbitz/gstack-extend/pull/293) (commit `14e0444`, 18:37Z). It was never on the roadmap; the developer placed it on 2026-11-22 ("1 yes") as an encountered bug outside the roadmap and the manager chose the ID 93C (the orchestrator's item 98384431).
- Its receipt: `/review-and-prep` and `bin/upstream-check` accept either the Claude or the Codex wording of the adversarial dispatch anchor in gstack 1.102.2.0 while keeping the all-or-none dispatch rule, stable check IDs and the anchor-changed fallback; both supported layouts match all 56 target anchors. The approved pregate-narrowing drift (`review-and-prep.pregate-narrowing.index.1`, from `policyFloorCheck` in upstream's `CHECKS` list) was deferred from its plan and is carded again; its seven recorded test gaps are placed on that card.

## Individual Track history
_tombstone: 94_

### Track 94A: Decide documentation-audit reuse before spending an attempt, and never ask the developer when nothing documented changed ✓ Shipped (v0.112.0)
_id: wi-990b15_
- 2026-11-23: merged [PR #297](https://github.com/kbitz/gstack-extend/pull/297) (commit `83e48f7`, 12:00Z; released as v0.112.0); verified land-time Track 94A (the orchestrator's item `e7bfb391`), original Group 94.
- Its receipt and HEAD carry the card: under `doc-audit-gap=auto` with `full-suite=external` and `post-audit=classify`, `/review-and-prep` classifies the delta since an accepted documentation audit before spending a re-audit attempt with one shared rule, reuses the audit without asking when no audited document and no user-visible text changed, records the reuse reason and documentation REUSE decision, falls back to that classification on a blocked or failed re-audit unless an earlier re-audit in the run recorded an open or confirmed discrepancy, keeps published receipt/policy/handoff formats compatible, keeps the behavior behind `doc-audit-gap=auto` pending installed-agent observation before default promotion, and locks the 6-row classification table in `docs/workflow-handoffs.md`, `tests/handoff-contract.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`.

### Track 94B: Keep /roadmap's scratch files out of fixed /tmp paths ✓ Shipped (v0.110.1)
_id: wi-a7d81b_
- 2026-11-23: merged [PR #296](https://github.com/kbitz/gstack-extend/pull/296) (commit `abe6979`, 02:01Z; released as v0.110.1); verified land-time Track 94B (the orchestrator's item `a74aae3d`), original Group 94.
- Its receipt and HEAD carry the card: `skills/roadmap.md` prints its first audit to stdout and places draft-track and rename-map scratch files under an isolated per-run scratch subdirectory in `<PROPOSAL_DIR>` or `~/scratch/` with no host-private directory and no fixed `/tmp/` redirect, keeping all audit, packer and renumber arguments intact, locked in `tests/skill-protocols-roadmap.test.ts`. Its two recorded test gaps went to Future.

### Track 94C: Let /plan-track take a Track selector in interactive sessions and name each plan for its Track ✓ Shipped (v0.111.0)
_id: wi-9fb92f_
- 2026-11-23: merged [PR #298](https://github.com/kbitz/gstack-extend/pull/298) (commit `54fd6df`, 04:07Z; released as v0.111.0); verified land-time Track 94C (the orchestrator's item `e63e648e`), original Group 94.
- Its receipt and HEAD carry the card: interactive `/plan-track` resolves an unambiguous `Track <ID>` selector from active roadmap sections under Auto-decisions and stops with `needs-context` on absent, unknown or ambiguous IDs; spawned and unattended sessions (`GSTACK_SESSION_KIND`) retain strict `NAME: value` inputs and reject selectors; default plan names from multi-card files include the Track ID and title slug while single-card files keep `<card-stem>` and existing differing targets are never overwritten; `tests/skill-protocols-plan-track.test.ts` locks the rules and handoff lines stay compatible. Its six recorded test gaps went to Future.

### Track 94F: Remeasure the recorded review path's cost on the shipped default ✓ Shipped
_id: wi-c3dcd2_
- 2026-11-23: merged [PR #299](https://github.com/kbitz/gstack-extend/pull/299) (commit `f6b4267`, 13:50Z; documentation only, no release); verified land-time Track 94F (the orchestrator's item `76c109e6`), original Group 94.
- Its receipt and HEAD (`docs/acceptance/review-run-state.md` §5) carry the card: after the developer lifted the hold on 2026-11-23 for offline read-only remeasurement of seven `v0.109.0`–`v0.111.0` Codex parent rollouts (primary code-PR cohort `n = 5`: PRs `#293`, `#294`, `#296`, `#297`, `#298`, plus docs-only PR `#291` and closed PR `#292`), all four caller-owned scripts ran unchanged (SHA-256 verified), reporting mean `9 + 10` output of `54,492` tokens (`-29.7%` vs. `77,560`) and `33.2%` mean per-run share (`-25.4%` relative vs. `44.5%`), full sample bounds and missingness (`n = 0` local by-hand rollouts; explicit `run-state=record` on all seven), all three reliability guardrails (`14/22` segments in all three stores; reconciled findings where captured; unverified paired inline outcomes), an `insufficient-evidence` verdict naming the missing data and a bounded four-run next measurement for the O6 evaluation Track, and no default change.

### Track 94G: Compose Greptile receipt wording from status ✓ Shipped (v0.112.1)
_id: wi-ca5237_
- 2026-11-23: merged [PR #301](https://github.com/kbitz/gstack-extend/pull/301) (commit `6293d8c`, 16:29Z; released as v0.112.1). Placed outside the roadmap as provisional Track `94G` (the orchestrator's item `5a3072ea`) and assigned canonical shipped ID `94G` at this regeneration.
- Its receipt and HEAD carry the change: `src/review-state/render.ts` and `/review-and-prep` compose each `Greptile:` receipt and handoff line from fixed wording keyed on status (`findings dispositioned in the receipt, so triage only newer feedback`; unverified no-response keeps the recorded decision reference plus `that request used the PR's one run`), paused runs with an unrecognized Greptile value resume, record a corrected gate and checkpoint the pause again before rendering, and `docs/designs/review-run-state.md`, `docs/review-run-state-calls.md`, `docs/workflow-handoffs.md` and the renderer/contract/protocol suites cover the contract. Its three recorded test gaps went to Future.

### Track 94H: Make Bun prerequisite failures actionable ✓ Shipped (v0.112.2)
_id: wi-66d469_
- 2026-11-23: merged [PR #300](https://github.com/kbitz/gstack-extend/pull/300) (commit `39c2b0c`, 19:48Z; released as v0.112.2). Placed outside the roadmap as provisional Track `94H` (the orchestrator's item `8fe25940`, surfaced by Track 94D's `v0.111.0` scratch run) and assigned canonical shipped ID `94H` at this regeneration.
- Its receipt and HEAD carry the change: `setup`, `gstack-extend init` and all 13 Bun-backed `bin/` launchers enforce Bun `>= 1.3.3` through `bin/lib/bun-prereq.sh` before writing or executing and print one actionable refusal naming the token, found version/path, fix and `docs/installation.md#requirements` (`init --dry-run` warns without refusing); `bin/roadmap-audit`, `bin/roadmap-pack` and `bin/outside-review` accept `--help`/`-h`; self-registration records `version_scheme: "3-digit"` for gstack-extend while keeping `"4-digit"` for consumers; `docs/installation.md` and `CLAUDE.md` list all 13 launchers (discharging that sub-item on former Track 96C); and rollback docs name `v0.47.0.0`. Its update-retry test gap was placed on Track 97B, its other test gaps and three manifested/developer-deferred base issues went to Future, and eight unobserved reversible/inconsequential follow-ups were killed by the manifestation gate.

### Track 94I: Slim large skills with digest-bound reference reads ✓ Shipped (v0.114.0)
_id: wi-37f82c_
- 2026-11-24: merged [PR #302](https://github.com/kbitz/gstack-extend/pull/302) (commit `ce16f48`, 00:25Z; released as v0.113.0, `/review-and-prep` — 29 references, 366,223 → 168,484 source bytes) and [PR #304](https://github.com/kbitz/gstack-extend/pull/304) (commit `0f989fc`, 04:44Z; released as v0.114.0, `/roadmap`, `/ship-and-land` and `/pair-review` — 19 references). Placed outside the roadmap as provisional Track `94I` (the orchestrator's items `c69c8c30` and `f0a413c8`) and assigned canonical shipped ID `94I` at this regeneration.
- Its receipts, `docs/acceptance/skill-references.md` and HEAD carry the change: `~/.gstack-extend/bin/preamble` adds `--ref` / `--expect` for digest-verified, numbered checkout reference reads; `scripts/skill-references.ts` and `tests/skill-references.test.ts` enforce conservation (`dropped=0`), per-reference byte/line/output caps and core budgets across all 11 skills; scratch load checks and base-versus-candidate behavior probes passed across Claude Code, Codex, Muse Code and Grok; optional metrics reference failure degrades cleanly to partial capture while missing/stale required references stop with holds intact. Installed-copy load checks and first live by-hand runs are scheduled as post-merge verification in `docs/acceptance/skill-references.md` (not closure blockers); PR #302's regression moving `delegate=<part>`'s part-list clause out of core `skills/review-and-prep.md` was fixed in Track 95A (PR #307, v0.115.1); its recorded test gaps and follow-ups went to Future.

### Track 94J: Qualify Grok Build interactive telemetry ✓ Shipped (v0.115.0)
_id: wi-a3f299_
- 2026-11-24: merged [PR #305](https://github.com/kbitz/gstack-extend/pull/305) (commit `5128dce`, 05:04Z; released as v0.115.0). Placed outside the roadmap as the by-hand run-mode Track (the orchestrator's item `a4f956d6`) and assigned canonical shipped ID `94J` at this regeneration.
- Its receipt and HEAD carry the change: `bin/lib/telemetry.py` classifies qualified Grok Build interactive terminal and host-app sessions as `user-directed` (`terminal-session`) from bounded `prompt_context.json` and `summary.json` metadata while rejecting malformed evidence and preserving orchestration-signal precedence; `docs/telemetry.md` documents the Grok Build launch-surface reader and documents Antigravity (`agy`) and non-orchestrated `review-state derive` projections as `unknown` (`no-harness`) without rewriting existing rows; and `tests/telemetry.test.ts` and `tests/telemetry-contract.test.ts` lock the behavior. Live Grok Build by-hand readbacks stay tracked in Track 96B (former 94E), Antigravity support shipped in Track 95B (PR #308, v0.116.0), and PR #305's eight recorded test gaps went to Future.

### Track 95A: Restore review-and-prep's delegate part-list clause to the core skill ✓ Shipped (v0.115.1)
_id: wi-65fc6e_
- 2026-11-24: merged [PR #307](https://github.com/kbitz/gstack-extend/pull/307) (commit `a4e3da7`, 12:46Z; released as v0.115.1); verified land-time Track 95A (the orchestrator's item `93449c95`), original Group 95.
- Its receipt and HEAD carry the card: `skills/review-and-prep.md` again carries the byte-identical `delegate=<part>[,<part>...]` part-list clause (`testing`, `maintainability`, `performance`, `simplification`, `adversarial` and `red-team`, comma-separated, each at most once) from before `ce16f48` so callers reading only the loaded skill file discover `adversarial` and `red-team` delegation again; `skills/references/review-and-prep/conditional-policy-values.md` keeps a core pointer with no duplicated rule text and its refreshed digest; `scripts/skill-references.ts` adds `keepMachineReadClauses` with conservation (`dropped=0`) and budget checks green (17 bytes of default-read headroom); `tests/skill-references.test.ts` and `tests/skill-protocols-review-and-prep.test.ts` pin the clause in core and in the generated Claude and Codex copies. Its three recorded test gaps stay in `docs/TODOS.md` as the inbox for the next regeneration.

### Track 95B: Detect Antigravity and read its by-hand runs back as user-directed ✓ Shipped (v0.116.0)
_id: wi-948495_
- 2026-11-24: merged [PR #308](https://github.com/kbitz/gstack-extend/pull/308) (commit `55eb2ae`, 13:02Z; released as v0.116.0); verified land-time Track 95B (the orchestrator's item `d574f7e2`), original Group 95.
- Its receipt and HEAD carry the card: `bin/lib/telemetry.py` detects Antigravity sessions, reads available model provenance, classifies by-hand Antigravity runs as `user-directed` (`terminal-session`) from the conversation transcript's opening line while failing closed to `entrypoint-unavailable` on malformed openings, and preserves orchestration-signal precedence; `docs/stage-runs.schema.json` adds `antigravity` as a compatible addition to the version 4 `agent` enum without rewriting existing rows and `docs/telemetry.md` documents the harness, launch-surface reader and upgrade notes (pinned schema copies and explicit orchestration signals for print-mode launches); and `tests/telemetry.test.ts`, `tests/telemetry-contract.test.ts` and `tests/helpers/telemetry-env.ts` cover orchestrated and by-hand paths. Live Antigravity by-hand readbacks stay tracked in Track 96B (former 94E) and Track 96C (former 95A), and PR #308's four recorded test gaps stay in `docs/TODOS.md` as the inbox for the next regeneration.

## Individual Track history
_tombstone: 95, 96_

### Track 96A: Re-anchor pregate narrowing and secret-dispositions location to installed gstack 1.103.0.0 and cover the recorded test gaps ✓ Shipped (v0.116.2)
_id: wi-27630b_
- 2026-11-24: merged across [PR #309](https://github.com/kbitz/gstack-extend/pull/309) (commit `638e2b5`, 16:06Z; released as v0.116.1; the orchestrator's item `d864dae0`) and [PR #310](https://github.com/kbitz/gstack-extend/pull/310) (commit `beb8956`, 20:26Z; released as v0.116.2; the orchestrator's item `38f94232`); verified land-time Track 96A, original Group 96.
- Both PRs and HEAD satisfy all four Done-when criteria: PR #309 re-anchored `review-and-prep.pregate-narrowing.index.1` for `policyFloorCheck` (`0d6cc1be56136706854e40dccf417e008e5c69ab` / `1.103.0.0`) in `skills/review-and-prep.md`, `src/upstream-check/cli.ts`, `docs/upstream-check.md` and tests, and added all seven Track 93C parser and CLI coverage tests in `tests/upstream-check.test.ts`; PR #310 re-anchored `secret-dispositions.location.1` and added `secret-dispositions.display-path.1` (`f7402213a04d720eed5c50557c0ba528a69af4bd` / `1.103.1.0`), updated `src/secret-dispositions/evaluate.ts` to resolve upstream-quoted paths and refuse ambiguous matches, updated `docs/secret-dispositions.md` and `docs/upstream-check.md`, and covered the promoted Future added-line part type-guard test gap in `tests/secret-dispositions.test.ts`. Live `bin/upstream-check --gstack-root` on both installed hosts (`1.103.3.0`) exits `0` (`RESULT ok checks=109 drift=0`), and missing-anchor fallbacks remain unchanged. Their three recorded test gaps (two from PR #309 and one from PR #310) went to Future.

### Track 96D: Give every TODOS entry and roadmap card a short ID that is never reused ✓ Shipped (v0.117.0)
_id: wi-914dff_
- 2026-11-25: merged [PR #311](https://github.com/kbitz/gstack-extend/pull/311) (commit `d71d363`, 17:09Z; released as v0.117.0). Placed outside the roadmap as the orchestrator's item `6c091012` (on the developer's word, 2026-11-24) and assigned canonical shipped ID `96D` at this regeneration.
- Its receipt and HEAD carry criteria 1, 2, 3 and 5 of the card, while criterion 4 (one-time bulk migration of existing ~290 records) and Git-history ID retirement were explicitly split out by the developer's SPLIT decision (`1f5f60a3-9712-4b45-9d8b-0912e761fe7f`, 2026-11-25, at `058a6cf`) and queued as Track 99A (`wi-553a78`): `bin/roadmap-id mint` mints unique `wi-<hex>` IDs reserving current planning files; planning skills (`skills/roadmap.md`, `skills/review-and-prep.md`, `skills/full-review.md`, `skills/pair-review.md`, `bin/gstack-extend` init) assign IDs on creation; `bin/roadmap-audit` adds `## WORK_ITEM_IDS` (missing IDs advisory until migration, malformed/duplicate IDs fail); `_blocked-by:` accepts `wi-` IDs alongside legacy labels and survives `bin/roadmap-renumber`; and `docs/source-tag-contract.md` plus `docs/compatibility.md` publish `work-item-id/v1` with release-note disclosure. PR #311's review follow-ups and recorded test gaps were triaged at this regeneration.

## Individual Track history
_tombstone: 97, 98, 100_

### Track 97A: Read planning files' block structure with a real Markdown lexer, as upstream gstack does ✓ Shipped (v0.118.0)
_id: wi-2cf4fb_
- 2026-11-25: merged [PR #313](https://github.com/kbitz/gstack-extend/pull/313) (commit `11327a0`, 20:59Z; released as v0.118.0); verified land-time Track 97A (the orchestrator's item `8b742bc1`, declared in flight by the 2026-11-25 regeneration), original Group 97.
- Its receipt and HEAD satisfy all five Done-when criteria: `src/audit/lib/markdown.ts` lexes planning Markdown with pinned `marked@18.1.3` and yields top-level lines with original line numbers; all six block-structure readers (`src/audit/lib/state.ts`, `src/audit/parsers/roadmap.ts`, `src/audit/parsers/todos.ts`, `src/audit/checks/mode.ts`, `src/audit/checks/state-sections.ts`, `src/audit/checks/structure.ts`) use it with hand-written fence scanning removed; regression fixtures cover HTML-comment fences, list-nested fences, indented and tilde fences, and non-ASCII space closers while keeping `tests/roadmap-audit/*/expected.txt` snapshots unchanged; `setup`, `gstack-extend init`, `bin/update-run`, `bin/lib/bun-prereq.sh` and the `--no-install` Bun launchers install and verify `marked` offline on Bun `>= 1.3.3` (`docs/installation.md` updated); and the v0.118.0 CHANGELOG discloses the new runtime dependency. No inbox follow-ups were filed.

### Track 100A: Teach /full-review to find implicit state machines and say whether each needs making explicit or only a plain check ✓ Shipped (v0.119.0)
_id: wi-84aea9_
- 2026-11-26: merged [PR #314](https://github.com/kbitz/gstack-extend/pull/314) (commit `465e989`, 01:03Z; released as v0.119.0); verified land-time Track 100A (the orchestrator's item `42dede8a`; landed ahead of Tracks 98A and 99A), original Group 100.
- Its receipt and HEAD satisfy all five Done-when criteria: `/full-review` adds an implicit-state-machine review lens backed by the read-only `bin/full-review-state-machines` pre-scanner (`src/full-review/state-machines.ts`, `src/full-review/state-machines-cli.ts`) for Python and TypeScript/JavaScript (cleanly skipping other languages) with mechanical limits only; `skills/full-review.md` keeps the agent-side rubric qualitative (no numeric triggers, concrete reachable impossible-state bar) and maps `[make explicit now]`, `[make explicit later]` and `[plain check]` onto existing severities while keeping `tests/audit-compliance.test.ts` group D green and updating `docs/source-tag-contract.md`; consumer-independent seeded fixtures in `tests/full-review-state-machines.test.ts` cover both explicit-state-machine and plain-check cases. Its four review follow-ups in `docs/TODOS.md` (`wi-9189cc`, `wi-87b9cc`, `wi-2deb42`, `wi-ca018a`) went to Future.

### Track 98A: Write machine-generated intake as one file per record so concurrent PRs stop conflicting ✓ Shipped (v0.120.0)
_id: wi-4149dd_
- 2026-11-26: merged [PR #315](https://github.com/kbitz/gstack-extend/pull/315) (commit `3f8c1e3`, 05:25Z; released as v0.120.0); verified land-time Track 98A (the orchestrator's item `d2eb8431`), original Group 98.
- Its receipt and HEAD satisfy all six Done-when criteria: `/review-and-prep` writes machine-generated intake records to one Markdown file per record under `docs/todos/<wi-id>.md` while hand-written `docs/TODOS.md` entries keep working; `/roadmap` reads, reports priority and landing for, validates via overlay and drains both `docs/TODOS.md` and `docs/todos/`; `bin/roadmap-audit` validates intake files (shape, ID and cross-source uniqueness) while passing when `docs/todos/` is absent and `bin/roadmap-id mint` reserves IDs across intake filenames and bodies; a two-branch git merge fixture proves concurrent intake additions merge without conflict; `docs/source-tag-contract.md` and `docs/compatibility.md` publish `intake-files/v1` with v0.120.0 release-note disclosure; and the two placed recorded test gaps (`wi-9b214e` in `tests/roadmap-id.test.ts` and Track 94B's scratch-path locks in `tests/skill-protocols-roadmap.test.ts`) are covered. Its seven `test-gaps=record` items in `docs/TODOS.md` (`wi-ce12a2`, `wi-432e29`, `wi-9cd11b`, `wi-9f61f8`, `wi-292ec8`, `wi-5ce124`, `wi-1dc34a`) went to Future.

## Individual Track history
_tombstone: 101, 102, 104_

### Track 101B: Have /roadmap split cards that change existing code paths into one-task Tracks ✓ Shipped (v0.121.0)
_id: wi-5dc2f5_
- 2026-11-26: merged [PR #317](https://github.com/kbitz/gstack-extend/pull/317) (commit `6cd4603`, 22:17Z; released as v0.121.0); verified land-time Track 101B (the orchestrator's item `929de338`), original Group 101.
- Its receipt and HEAD satisfy all three Done-when criteria: `skills/roadmap.md` adds the qualitative **One-task Tracks for existing code paths** rule with the 0-to-1 exception and the retained same-files exception (no numeric trigger), requires the proposal `## Summary` to name every card split into one-task Tracks and every multi-task card kept whole with its reason, and `tests/skill-protocols-roadmap.test.ts` locks both while keeping skill budgets and reference digests valid. Of its eight `test-gaps=record` intake files in `docs/todos/`, three static unit-test gaps (`wi-3490bd`, `wi-d9974c`, `wi-efe191`) were placed onto Track 106B (`wi-cf1ea6`) and five sampled-agent evaluation gaps (`wi-1345f6`, `wi-4dad41`, `wi-a3b8b5`, `wi-c1ba69`, `wi-d26e7f`) went to Future.

### Track 101C: Migrate existing planning records to work-item IDs and retire IDs across Git history ✓ Shipped (v0.122.0)
_id: wi-553a78_
- 2026-11-27: merged [PR #319](https://github.com/kbitz/gstack-extend/pull/319) (commit `b561d76`, 13:09Z; released as v0.122.0); verified land-time Track 101C (former Track 99A before the 2026-11-26 regeneration; the orchestrator's item `bf0129b1`), original Group 101.
- Its receipt and HEAD satisfy all four Done-when criteria: `bin/roadmap-id migrate` (`src/audit/lib/work-item-migrate.ts`, `src/audit/id-cli.ts`) migrated 272 planning records across `docs/TODOS.md`, `docs/roadmap-future.md`, `docs/ROADMAP.md` and `docs/roadmap-shipped.md` idempotently without changing other text; `bin/roadmap-id mint` (`src/audit/lib/git.ts`) retires IDs found in local Git history and refuses shallow or unreadable history; fixtures cover legacy Group 1–21 bullets, `## Completed` headings, inline code spans, descriptive Future headings and alternate checkout spellings/pathspecs; and `WORK_ITEM_IDS` now fails on missing IDs (`src/audit/checks/work-item-ids.ts`, snapshots, `docs/source-tag-contract.md`, `docs/compatibility.md` and v0.122.0 release notes). Its two `test-gaps=record` intake files (`wi-50de37`, `wi-5ca8fe`) went to Future.

### Track 101A: Refresh a reviewed PR after a base move without a new review ✓ Shipped (v0.123.0)
_id: wi-9cfa44_
- 2026-11-27: merged [PR #318](https://github.com/kbitz/gstack-extend/pull/318) (commit `ac3c4ae`, 13:23Z; released as v0.123.0); verified land-time Track 101A (the orchestrator's item `53915c14`), original Group 101.
- Its receipt and HEAD satisfy all six Done-when criteria: `/review-and-prep refresh` with `Cause: base_moved` verifies prior prepared/ready receipts and candidate ancestry, merges the base, classifies the merge delta, takes the docs-only fast path without running new review cycles, delegated parts, coverage/documentation audits or Greptile, and escalates reviewed-code changes back to full review (`skills/review-and-prep.md`, `skills/references/review-and-prep/conditional-base-move-refresh.md`, `conditional-base-move-refresh-completion.md`, `src/review-state/state.ts`, `src/review-state/render.ts`); `docs/workflow-handoffs.md` publishes Grammar H-G with fixture-tested examples (`g-invocation.txt`, `g-refreshed.txt`, `g-escalated.txt`, `g-refused.txt`) alongside `README.md`, `docs/compatibility.md`, `docs/orchestration-contract.md` and `docs/review-run-state-calls.md`; and criterion 6's defensive-context paragraph stands near the start of `skills/review-and-prep.md` and is locked by `tests/skill-protocols-review-and-prep.test.ts`. Of its fifteen intake files in `docs/todos/`, `wi-d637ac` was placed onto Track 107A (`wi-09020e`), and fourteen (`wi-5587fa` base issue plus thirteen `test-gaps=record` items) went to Future.

### Track 102B: Follow a stable release channel and let a bootstrap turn on auto-upgrade ✓ Shipped (v0.124.0)
_id: wi-b9f147_
- 2026-11-27: merged [PR #321](https://github.com/kbitz/gstack-extend/pull/321) (commit `273dd1a`, 18:57Z; released as v0.124.0); verified land-time Track 102B (former Track 100B before the 2026-11-26 regeneration; the orchestrator's item `5dc1771b`), original Group 102.
- Its receipt and HEAD satisfy all five tasks: `update_channel` defaults to `stable` (release tags) with `main` opt-in and rollback documented in `docs/installation.md`, `bin/lib/update-channel.sh`, `bin/update-check`, `bin/update-run` and `bin/config` bind offered-to-installed release identity and support non-interactive bootstrap enable, `setup` warns actionably when upstream `gstack` is absent, `tests/update.test.ts` covers retrying an update after a Bun refusal (Track 94H's recorded test gap), `docs/compatibility.md` lists `update_channel` and names release `0.109.0` in its Cursor and OpenCode retired-surface entry (Track 92A follow-up 92E), and `docs/acceptance/install-upgrade.md` records the candidate-driven stable-channel upgrade against the public remote (released-updater qualification remains in Track 110A, former 106A). Its ten `test-gaps=record` intake files (`wi-2667c0`, `wi-2f3d63`, `wi-4802ec`, `wi-611891`, `wi-6554d3`, `wi-794ebc`, `wi-93950d`, `wi-b8e4f4`, `wi-fbc0fe`, `wi-fd3990`) went to Future because Track 105A is pinned in flight with unchanged card text.

### Track 102A: Give review findings a stable identity across cycles so a review can tell new defects from carried ones ✓ Shipped (v0.125.0)
_id: wi-c6b6bd_
- 2026-11-27: merged [PR #320](https://github.com/kbitz/gstack-extend/pull/320) (commit `7f37ed8`, 21:02Z; released as v0.125.0); verified land-time Track 102A (the orchestrator's item `aa5cff6a`), original Group 102.
- Its receipt and HEAD satisfy criteria 1, 2, 4 and the producer half of criterion 3, while the consumer/workflow-metrics half of criterion 3 (clearing `cross_cycle_identity: no_cross_cycle_key`) was explicitly split off on the developer's word (2026-11-27, "approve per your rec", touchpoint `b1db1a82`, plan D17 / A8) and placed as Track 105B (`wi-3f28d1`): `src/review-state/finding-identity.ts`, `finding-cycles.ts` and the rest of `src/review-state/` derive stable `fk1:` finding keys, attach closed-set `finding_class` tags, compute per-cycle new/carried/repeated-premise/unkeyed counts, carry verified prior finding history into continuations and keep legacy keyless states readable; `skills/review-and-prep.md`, `skills/references/review-and-prep/conditional-finding-identity.md` and `docs/workflow-handoffs.md` publish the surface with fixture tests (`e-finding-cycle-observations.txt`, `e-stopped-receipt.txt`). Of its ten `test-gaps=record` intake files in `docs/todos/`, three (`wi-452bd5`, `wi-7f98bd`, `wi-f81004`) were placed onto Track 106A (`wi-0f466e`) and seven went to Future.

### Track 104A: Add a Verification block to /implement's handoff so review starts from what could not be verified ✓ Shipped (v0.126.0)
_id: wi-6743bd_
- 2026-11-28: merged [PR #322](https://github.com/kbitz/gstack-extend/pull/322) (commit `8367bcd`, 02:44Z; released as v0.126.0); verified land-time Track 104A (the orchestrator's item `6d6dc150`), original Group 104.
- Its receipt and HEAD satisfy all three Done-when criteria: `skills/implement.md` requires the fixed `Verification:` block (`Ran:` and `Could not verify:` sub-lists, `none` when empty) on every H-A handoff; `skills/review-and-prep.md` prioritizes valid `Could not verify:` entries in cycle 1 while keeping older absent-block handoffs compatible; and `docs/workflow-handoffs.md` publishes the additive H-A v1 compatibility surface with fixture handoffs (`a-verification-filled.txt`, `a-verification-none.txt`, `a-verification-absent.txt`, `a-success.txt`, `cases.json`) checked by `tests/handoff-contract.test.ts`, `tests/skill-protocols-implement.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`. Of its nine `test-gaps=record` intake files in `docs/todos/`, six unit/fixture gaps (`wi-164c0b`, `wi-2cf373`, `wi-6a4355` on Track 107A; `wi-d363bd`, `wi-697149`, `wi-e3e13e` on Track 108A) were placed and three (`wi-19c2f9`, `wi-5962e1`, `wi-6ce699`) went to Future.

## Individual Track history
_tombstone: 105, 106, 107_

### Track 105A: Align install and upgrade with upstream gstack ✓ Shipped (v0.127.0)
_id: wi-2633cf_
- 2026-11-28: merged [PR #324](https://github.com/kbitz/gstack-extend/pull/324) (commit `a950216`, 05:33Z; released as v0.127.0); verified land-time Track 105A (the orchestrator's item `a52fc49e`), original Group 105. Introduced 2026-11-07 as an owner-approved card (`f3a35fa`, PR #219), labelled 101A (`586dbaa`, PR #312) and 105A (`771f880`, PR #316). It merged shortly before PR #323, which still declared it in flight, so the 2026-11-29 regeneration records it.
- Its receipt and HEAD satisfy every Done-when obligation: the shared upgrade flow in all eleven core skills and `/gstack-extend-upgrade` follows upstream `/gstack-upgrade`'s step order and wording, including snooze, auto-upgrade, just-upgraded and spawned-session handling; after an upgrade the user sees a What's-new summary from `CHANGELOG.md` (or the commit log through `WHATS_NEW_RANGE` on a main-tracking install, preserved across setup retries) and one row per host from `setup --summary`; `docs/installation.md` gains a "Compared with upstream gstack" table recording three onboarding gaps (`wi-ef7087`, `wi-a4f47f`, `wi-f6afdf`); result tokens and `bin/update-check` output stay compatible; and the recorded update-check, trigger-line and spawned-notice gaps plus the removed-host detector's Paseo and retired-marker branches have tests in `tests/skill-protocols.test.ts`, `tests/update.test.ts` and `tests/setup-hosts.test.ts`. Live host qualification of the new flow stays with Track 110A (named by its former label 106A in the PR). Of its thirteen intake files, the three onboarding gaps stay in the inbox because `docs/installation.md` links them, the base issue `wi-b3f04c` was killed under the manifestation gate, and nine `test-gaps=record` items went to Future.

### Track 105C: Add a canonical TODO filer with provenance and accept provenance lines in roadmap-audit ✓ Shipped (v0.128.0)
_id: wi-19e153_
- 2026-11-28: merged [PR #325](https://github.com/kbitz/gstack-extend/pull/325) (commit `f6001aa`, 14:31Z; released as v0.128.0); verified land-time Track 105C (the orchestrator's item `17662936`), introduced in the 2026-11-28 regeneration (`f5f04ef`, PR #323), original Group 105.
- Its receipt and HEAD satisfy both Done-when criteria: `bin/todo-file` (`src/audit/todo-file-cli.ts`, Bun >= 1.3.3 through `bin/lib/bun-prereq.sh`) mints the ID and writes an `intake-files/v1` record under `docs/todos/`, refusing a record without Why, Description or Symptom and Evidence and recording `Deferred by: developer, <UTC date>: "<words>"` or `Filed by: worker`; `src/audit/checks/todo-format.ts` and `docs/source-tag-contract.md` accept both provenance lines, with fixtures in `tests/todo-file.test.ts`, `tests/audit-cli-contract.test.ts` and `tests/roadmap-audit/intake-files-provenance/`. Files beyond its `_touches:`: `CLAUDE.md`, `README.md`, `docs/compatibility.md`, `docs/installation.md`, `src/audit/id-cli.ts` and `tests/bun-prereq.test.ts`. Its five `test-gaps=record` intake files went to Future.

### Track 105B: Carry finding identities in the workflow-metrics record so orchestrators can clear no_cross_cycle_key ✓ Shipped (v0.129.0)
_id: wi-3f28d1_
- 2026-11-28: merged [PR #326](https://github.com/kbitz/gstack-extend/pull/326) (commit `52e0068`, 15:47Z; released as v0.129.0); verified land-time Track 105B (the orchestrator's item `478a561d`), introduced in the 2026-11-28 regeneration (`f5f04ef`, PR #323), original Group 105.
- Its receipt and HEAD satisfy all three Done-when criteria: review-state exports write `pass` `v:4` records with nullable, path-free `finding_key` and `finding_class` and `v:3` `finding-cycles` snapshots (new, carried, repeated-premise and unkeyed counts) to the workflow-metrics ledger, while `gstack-extend-telemetry metrics read` exposes `data.finding_cycles` and older ledgers stay readable (`src/review-state/export.ts`, `bin/lib/workflow_metrics.py`); `docs/telemetry.md`, `docs/workflow-metrics.schema.json` and `docs/workflow-handoffs.md` document the surface with fixture tests; and the PR body's "Orchestrator compatibility" section tells the orchestrator's manager the versions and fields. Files beyond its `_touches:`: `.gstack/pregate.json`, `docs/delegated-review.md` and `tests/helpers/touchfiles.ts`. Its five `test-gaps=record` intake files went to Future.

### Track 106B: Spare developer-deferred entries in /roadmap's manifestation gate and list killed entries in PR bodies ✓ Shipped (v0.129.1)
_id: wi-cf1ea6_
- 2026-11-28: merged [PR #327](https://github.com/kbitz/gstack-extend/pull/327) (commit `4201ec2`, 17:04Z; released as v0.129.1); verified land-time Track 106B (the orchestrator's item `c2910dd1`), introduced in the 2026-11-28 regeneration (`f5f04ef`, PR #323), original Group 106.
- Its receipt and HEAD satisfy all three Done-when criteria: `skills/roadmap.md` exempts `Deferred by: developer` entries from the manifestation kill (fold, place, defer or discharge; a kill needs the developer's word naming the entry) while unmarked and `Filed by: worker` entries stay under the gate, and requires the proposal Summary, apply summary, commit body and docs-ship handoff to list every killed entry by ID and source; `tests/skill-protocols-roadmap.test.ts` covers both and the three placed PR #317 static gaps (`wi-3490bd`, `wi-d9974c`, `wi-efe191`). Files beyond its `_touches:`: `docs/source-tag-contract.md`. Its eight `test-gaps=record` intake files went to Future.

### Track 106A: Harden bin/review-state against the three observed inline-fallback refusals ✓ Shipped (v0.129.2)
_id: wi-0f466e_
- 2026-11-28: merged [PR #328](https://github.com/kbitz/gstack-extend/pull/328) (commit `640117f`, 18:08Z; released as v0.129.2); verified land-time Track 106A (the orchestrator's item `99b8654b`), introduced in the 2026-11-28 regeneration (`f5f04ef`, PR #323), original Group 106.
- Its receipt and HEAD satisfy all three Done-when criteria: `src/review-state/state.ts` and `src/review-state/build.ts` accept severity labels in any letter case, map probe outcome words in `build` and record a narrowed pregate with passing verdicts and skipped lanes, and a refused prepared finish names each open pass with a content-preserving close-and-retry path documented in `docs/review-run-state-calls.md`; replay fixtures C22–C25 in `tests/review-state.test.ts` cover the PR #317, #318 and #322 refusal classes; and the three placed PR #320 gaps (`wi-452bd5`, `wi-f81004`, `wi-7f98bd`) have tests. Files beyond its `_touches:`: `docs/designs/review-run-state.md`. Of its three `test-gaps=record` intake files, `wi-c9f52e` was placed onto Track 109B (`wi-66cede`) and two went to Future.

### Track 107B: Make Track-level dependencies the ordering truth in /roadmap ✓ Shipped (v0.130.0)
_id: wi-244b07_
- 2026-11-28: merged [PR #330](https://github.com/kbitz/gstack-extend/pull/330) (commit `3c6fe80`, 20:34Z; released as v0.130.0). It was never on the roadmap and carried no Track ID; it ran from a developer-approved card and the orchestrator's approved plan (item `b1e651c0`). This regeneration numbers it 107B (a label never used before) in Group 107, where it landed between Tracks 106A and 107A.
- Its receipt reports `prepared` with both review cycles at full scope and no unresolved items, and its HEAD satisfies all six plan criteria: `/roadmap` writes each Track's ordering as `_blocked-by:` edges and treats them as the only launch order, with Group `_Depends on:` as display output; `bin/roadmap-pack` and `bin/roadmap-audit` print `TRACK_EDGES` labelled `prerequisite` or `same-code` and `SAME_CODE_TO_WRITE`, and PACKING fails a same-code ordering the cards omit or a Track dependency cycle (`src/audit/lib/pack.ts`, `src/audit/pack-cli.ts`, `src/audit/checks/packing.ts`, `src/audit/checks/style-lint.ts`); bins, layers and `collision-contract/v1` outcomes are unchanged, with the new `tests/roadmap-audit/packing-track-edges/` fixture; `docs/source-tag-contract.md`, `docs/compatibility.md` and `docs/designs/roadmap-v3-packing.md` document the readiness contract; and `skills/roadmap.md` stays within its byte budget. Its two `test-gaps=record` intake files went to Future.

### Track 107A: Accept a bound external full-suite pass for the pregate full-suite sentinel under full-suite=external ✓ Shipped (v0.131.0)
_id: wi-09020e_
- 2026-11-28: merged [PR #331](https://github.com/kbitz/gstack-extend/pull/331) (commit `ea94f63`, 23:57Z; released as v0.131.0); verified land-time Track 107A (the orchestrator's item `88629d58`), introduced in the 2026-11-28 regeneration (`f5f04ef`, PR #323), original Group 107.
- Its receipt and HEAD satisfy all three Done-when criteria: under `full-suite=external`, when a PR's head lane map changes the pregate selection, an attested full-suite pass on the same head and tree that covers every selected and added test (including sentinel-expanded tests) lets `/review-and-prep` run pregate preflight alone, and anything less runs the ordinary pregate with a fixed bracketed cause in the receipt (`skills/references/review-and-prep/conditional-pregate-narrowing.md`, split out of `conditional-pregate-and-final-repair.md`, and `skills/review-and-prep.md`); `docs/workflow-handoffs.md` documents the rule with the `b-narrowed-pregate-lane-map.txt` fixture; and the four placed gaps (`wi-d637ac`, `wi-164c0b`, `wi-2cf373`, `wi-6a4355`) have tests in `tests/handoff-contract.test.ts`. `src/review-state/render.ts` was declared and not edited; files beyond its `_touches:` are `docs/acceptance/skill-references.md` and `scripts/skill-references.ts`. Its two `test-gaps=record` intake files went to Future. In its review, `bin/review-state` refused a narrowed pregate whose preflight passed with only a hostname advisory; that defect is intake `wi-66cede`, placed as Track 109B.

## Individual Track history
_tombstone: 108, 109_

### Track 108A: Reuse an accepted documentation audit across a mechanical late base merge under doc-audit-gap=auto ✓ Shipped (v0.132.0)
_id: wi-0e205d_
- 2026-11-29: merged [PR #334](https://github.com/kbitz/gstack-extend/pull/334) (commit `437e955`, 04:11Z; released as v0.132.0); verified land-time Track 108A (the orchestrator's item `b3215d02`), split 2 of 2 from the external-gate/doc-audit reuse card under Track 101B, original Group 108.
- Its receipt and HEAD satisfy all three Done-when criteria: under `doc-audit-gap=auto`, a late base merge recorded as mechanical with an unchanged PR delta and no SPEC paths carries the accepted documentation audit and records the named risk (`Doc-audit named risk:`, with the owner's veto) instead of escalating, while any other base change keeps the guard (`skills/review-and-prep.md`, `skills/references/review-and-prep/conditional-post-audit-reuse.md`, `conditional-post-audit-reaudit.md`, `conditional-post-audit-classification.md`); `docs/workflow-handoffs.md` documents the rule and its receipt with fixture tests in `tests/handoff-contract.test.ts`, `tests/review-state.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`; and the three placed PR #322 gaps (`wi-d363bd`, `wi-697149`, `wi-e3e13e`) have tests in `tests/handoff-contract.test.ts` and `tests/fixtures/handoffs/cases.json`. `src/review-state/render.ts` was declared and not edited; files beyond its `_touches:` are `conditional-post-audit-classification.md` and `conditional-receipt-policy-rows.md`. Its PR names the first installed-consumer run as a post-merge follow-up. Of its five `test-gaps=record` intake files, three (`wi-0be3be`, `wi-63bfe8`, `wi-b83fc4`) were placed onto Track 110D (`wi-814d4b`) and two (`wi-67d80c`, `wi-ef5a17`) went to Future.

### Track 108B: Run the skill clean-up pilot on /ship-and-land ✓ Shipped
_id: wi-76928e_
- 2026-11-29: merged [PR #335](https://github.com/kbitz/gstack-extend/pull/335) (commit `f560024`, 04:11Z; documentation only, no release); verified land-time Track 108B (the orchestrator's pilot branch), introduced in the 2026-11-29 promotion regeneration (`ac29eb2`, PR #333), original Group 108.
- Its PR body and HEAD satisfy all three Done-when criteria: one scoped `/full-review` of `skills/ship-and-land.md`, its eight references, the documents it cites and its drift-lock tests ran with the pilot's reviewer, hygiene and consistency-auditor briefs plus a run-evidence agent, and every kept conclusion was checked against run records on disk; findings were filtered by concrete cost under SPEC O6, the developer triaged seven clusters through the manager's relay (touchpoints `8bb46aec` and `2cdf9edf`), and the five approved clusters are filed through `bin/todo-file` as `docs/todos/` intake records with source and target impact (`wi-2fd9e8`, `wi-04e0a6`, `wi-2a1014`, `wi-d52f93`, `wi-75111f`), with clusters 4 and 6 deferred in the session record only; and the PR body states the `/review-and-prep` pilot's measured result (Tracks 83A–88A, Track 86A's and 94F's records). No skill file changed. The card named `docs/TODOS.md`; the records went to per-record intake files instead, the form `bin/todo-file` writes. It corrected its own card's premise: the `/review-and-prep` suite reads `/ship-and-land` in only 2 tests. The 2026-11-29 shipped-work regeneration placed the five records as Tracks 110E, 112B, 113B and 114A.

### Track 108C: Select tests from uncommitted changes ✓ Shipped (v0.133.0)
_id: wi-d30894_
- 2026-11-29: merged [PR #336](https://github.com/kbitz/gstack-extend/pull/336) (commit `21c9896`, 12:11Z; released as v0.133.0); verified land-time Track 108C (the orchestrator's item `f3819acc`), introduced in the 2026-11-29 promotion regeneration (`ac29eb2`, PR #333), original Group 108.
- Its receipt and HEAD satisfy all four Done-when criteria: `TOUCHFILES_INCLUDE_UNCOMMITTED=1` makes `bun run test` select from staged, unstaged and untracked paths as well as `base...HEAD`, with the committed-diff default unchanged (`tests/helpers/touchfiles.ts`, `scripts/select-tests.ts`); every safety fallback still forces a full run in the new mode and the report names the mode (`diffMode`); `tests/touchfiles.test.ts` covers the mode and its fallbacks and `CLAUDE.md`'s Testing section documents it; and the placed recorded test gap `wi-0551d6` is dispositioned in the PR body's six working-rule entries, with observable checks in `tests/claude-md-rules.test.ts`. Files beyond its `_touches:`: `.gstack/pregate.json` and `docs/compatibility.md`. Of its five intake files, four `test-gaps=record` items went to Future and the base issue `wi-7d6a27` was killed under the manifestation gate.

### Track 109B: Record a narrowed pregate whose preflight passed with only advisory findings ✓ Shipped (v0.133.1)
_id: wi-66cede_
- 2026-11-29: merged [PR #338](https://github.com/kbitz/gstack-extend/pull/338) (commit `b915417`, 13:35Z; released as v0.133.1); verified land-time Track 109B (the orchestrator's item `71eb8a3e`), original Group 109.
- Its receipt and HEAD satisfy all three Done-when criteria: `src/review-state/build.ts` credits a narrowed pregate whose raw `warn` verdict comes from a producer record holding only recognized secrets or timing advisory check/code pairs, alongside a passing wrapper verdict and a skipped lane, preserving both verdicts and the caller's reason, while any non-advisory warning, failing wrapper or missing skipped lane still refuses; `docs/review-run-state-calls.md` documents the accepted combinations and refusal recovery; and `tests/review-state.test.ts` replays PR #331's advisory-only combination and the still-refused cases and covers the placed gap `wi-c9f52e` (raw `PASSED`, wrapper `PASS`). Its five `test-gaps=record` intake files went to Future.

### Track 109C: Let /docs-ship merge through a caller-supplied merge command ✓ Shipped (v0.134.0)
_id: wi-c5d384_
- 2026-11-29: merged [PR #339](https://github.com/kbitz/gstack-extend/pull/339) (commit `bc333f2`, 14:39Z; released as v0.134.0). It was never on the roadmap and carried no Track ID; it ran from a developer-approved card from an external orchestrator's manager (store message `b5b8c7da`, request 1; the developer, verbatim: "3 accept all") and the orchestrator's item `b387e88a`. The 2026-11-29 shipped-work regeneration numbers it 109C (a label never used before) in Group 109, where it landed between Tracks 109B and 109A.
- Its receipt reports `prepared`, and its HEAD satisfies all three card criteria: after the developer's live approval, `skills/docs-ship.md` runs the executable named by `GSTACK_EXTEND_MERGE_COMMAND` with the PR number, frozen head, merge method and a file holding the developer's words, and keeps `gh pr merge <n> --<method> --match-head-commit <head>` when the variable is unset or empty; a refusal or unusable value ends the attempt with no fallback to `gh pr merge`, and the frozen-head and never-`--admin`/`--auto` rules hold on both routes; `tests/docs-ship.test.ts` and `tests/handoff-contract.test.ts` lock both routes and the no-fallback rule, and `docs/orchestration-contract.md`, `docs/docs-ship.md` and `docs/compatibility.md` publish the optional signal without naming an orchestrator. The card named `docs/workflow-handoffs.md` and `tests/skill-protocols-docs-ship.test.ts`; the contract lives in `docs/orchestration-contract.md` and the locks in `tests/docs-ship.test.ts`. Its PR records live caller execution as unverified. Its eight `test-gaps=record` intake files went to Future.

### Track 109A: Route /review-and-prep, /pair-review and /full-review intake filing through bin/todo-file ✓ Shipped (v0.134.1)
_id: wi-3a82ed_
- 2026-11-29: merged [PR #337](https://github.com/kbitz/gstack-extend/pull/337) (commit `c4ca5cf`, 15:05Z; released as v0.134.1); verified land-time Track 109A (the orchestrator's item `dbaf7389`), split 3 of 3 from the TODO-filer provenance card under Track 101B, original Group 109.
- Its receipt and HEAD satisfy all three Done-when criteria: `/review-and-prep`, `/pair-review` and `/full-review` and their intake-writing references (`conditional-repair-and-gaps.md`, `conditional-triage-and-queue.md`) file each entry through `bin/todo-file` into `docs/todos/`, passing the developer's words for an explicit deferral and recording `Filed by: worker` otherwise, with `test-gaps=record` still working and interrupted intake commits recoverable; its plan explicitly declined the optional `/file-todo` skill (criterion 2), so `setup` and `tests/helpers/expected-setup-skills.ts` are unchanged; and the protocol suites stay green with skill budgets and reference digests valid. Files beyond its `_touches:`: `docs/source-tag-contract.md` and `tests/audit-compliance.test.ts`. Its release notes tell consumers to read `docs/todos/` for new entries. Its four `test-gaps=record` intake files went to Future.

## Individual Track history
_tombstone: 110, 111, 112_

### Track 110A: Cover the two recorded finding-cycle test gaps on the open-finding scope card ✓ Shipped (v0.134.2)
_id: wi-50bc07_
- 2026-11-29: merged [PR #341](https://github.com/kbitz/gstack-extend/pull/341) (commit `a3b5e40`, 18:17Z; released as v0.134.2); verified land-time Track 110A (narrowed to Part A on the developer's word, 2026-11-29: "1 part a only"; Part B deferred to Future as `wi-4ac376`), original Group 110. Merged five minutes before PR #340 (`0870c30`, 18:22Z), which was prepared on `c4ca5cf` and kept 110A pinned in `## In Progress`, so this regeneration records its receipt.
- Its receipt and HEAD satisfy all three Done-when criteria: `tests/review-state.test.ts` imports a verified stop holding both a keyed finding and an incomplete cycle and asserts the known key still counts as carried (`wi-26212c`), builds closed passes with a missing required selection and a recorded not-applicable voice and asserts `partial` and `complete` observation statuses (`wi-5baf74`), and changes no skill text, reference, helper code or documentation. No intake files were added.

### Track 110E: Replace /ship-and-land's wording locks with contract guards and state each rule once ✓ Shipped (v0.134.3)
_id: wi-75111f_
- 2026-11-29: merged [PR #342](https://github.com/kbitz/gstack-extend/pull/342) (commit `5b272a8`, 21:56Z; released as v0.134.3); verified land-time Track 110E, original Group 110.
- Its receipt and HEAD satisfy all three Done-when criteria: `tests/skill-protocols-ship-and-land.test.ts` replaces wording locks with contract guards, a mutation table, heading-resolution checks and exit-table parity, with cross-skill wording locks dropped or converted in `tests/skill-protocols-project-spec.test.ts` and `tests/secret-dispositions.test.ts`; `skills/ship-and-land.md` and its references state each repeated rule once, define `<state-root>` from the State root rule before first use, and read the gstack-extend root from the preamble's verified line; and PR #342 records the default by-hand path bytes before (112,029) and after (107,447, against the 114,688-byte budget). Files beyond its `_touches:`: `tests/helpers/touchfiles.ts` and `.gstack/pregate.json`. Its 13 `test-gaps=record` intake files went to Future.

### Track 110D: Accept a caller-verified clean base merge on the external-gate resume ✓ Shipped (v0.135.0)
_id: wi-814d4b_
- 2026-11-30: merged [PR #343](https://github.com/kbitz/gstack-extend/pull/343) (commit `f436d60`, 00:46Z; released as v0.135.0); verified land-time Track 110D, original Group 110.
- Its receipt and HEAD satisfy all four Done-when criteria: `docs/workflow-handoffs.md` Grammar H-F gains the verified base-merge resume variant and `skills/references/review-and-prep/conditional-external-resume.md` accepts it only after re-checking parents, base tip and patch-id (refusing with fixed cause tokens otherwise); `skills/review-and-prep.md` readiness treats the named base tip as the reviewed base and shares the clean two-parent check; fixtures in `tests/handoff-contract.test.ts`, `tests/fixtures/handoffs/f-resume-base-merge.txt` and `tests/skill-protocols-review-and-prep.test.ts` cover accepted and refused cases; and all three placed recorded test gaps (`wi-0be3be`, `wi-63bfe8`, `wi-b83fc4`) have passing tests. Files beyond its `_touches:`: `docs/compatibility.md`, `docs/orchestration-contract.md`, `docs/review-run-state-calls.md` and `src/upstream-check/cli.ts`. Its 6 `test-gaps=record` intake files went to Future.

### Track 111A: Skip the upgrade-flow prose a spawned worker never uses ✓ Shipped (v0.136.0)
_id: wi-a3bf7d_
- 2026-11-30: merged [PR #344](https://github.com/kbitz/gstack-extend/pull/344) (commit `543cfbc`, 03:57Z; released as v0.136.0); verified land-time Track 111A, original Group 111.
- Its receipt and HEAD satisfy all five Done-when criteria: all 11 skills move the interactive upgrade-flow steps into the shared digest-checked reference `skills/references/gstack-extend-upgrade/by-hand-upgrade-flow.md` (4,641 bytes), skipped when `GSTACK_SESSION_KIND` is `spawned` or `unattended` (`bin/lib/preamble.sh` emits `UPGRADE_SESSION=spawned`), while interactive sessions keep today's update check and prompts and inline failure text, extend-root resolution and telemetry stay intact; PR #344 records spawned core bytes before (645,452) and after (612,804, -2,968 B per skill, -32,648 B total); `tests/preamble.test.ts`, `tests/skill-protocols.test.ts`, `tests/skill-references.test.ts` and the per-skill suites lock both paths and all three placed recorded test gaps (`wi-7c24a3`, `wi-d74e05`, `wi-f9b0bc`). Files beyond its `_touches:`: `skills/references/gstack-extend-upgrade/by-hand-upgrade-flow.md`, `scripts/skill-references.ts`, `docs/compatibility.md`, `docs/installation.md`, `docs/skill-references.md`, `tests/helpers/touchfiles.ts` and `.gstack/pregate.json`. Of its 6 `test-gaps=record` intake files, `wi-36fe4b` was placed onto Track 113C (`wi-97fa0d`) and 5 went to Future.

### Track 112A: Move the pregate lane-map comparison into a tested review-state helper ✓ Shipped (v0.137.0)
_id: wi-eef9cf_
- 2026-11-30: merged [PR #345](https://github.com/kbitz/gstack-extend/pull/345) (commit `e187557`, 14:31Z; released as v0.137.0); verified land-time Track 112A (labelled 111A before 2026-11-29), original Group 112.
- Its receipt and HEAD satisfy criteria 1–3 and placed gap `wi-47dd61`: stateless `bin/review-state lane-map` (`src/review-state/lane-map.ts`, `src/review-state/cli.ts`) implements the comparison with 400 seeded parity comparisons and matrix coverage of manual and non-testing platform jobs (`wi-47dd61`); `skills/references/review-and-prep/conditional-pregate-narrowing.md` calls the helper (shrinking from 14,889 to 11,891 bytes); and `docs/review-run-state-calls.md` documents the command with valid skill budgets and reference digests. Placed gap `wi-9d133f` (synthetic frozen candidate sentinel-resume case) was explicitly cut from 112A by the developer (verbatim, 2026-11-30: "112a 3 cut, 4 proceed") and returned to Future with revisit trigger "an agent-execution harness for /review-and-prep resumes exists". Its 6 `test-gaps=record` intake files went to Future.

### Track 112B: Bring /ship-and-land's release-only path in step with installed ship and the full-suite policies ✓ Shipped (v0.137.1)
_id: wi-2fd9e8_
- 2026-11-30: merged [PR #346](https://github.com/kbitz/gstack-extend/pull/346) (commit `aca3c2b`, 15:15Z; released as v0.137.1); verified land-time Track 112B, original Group 112.
- Its receipt and HEAD satisfy all five Done-when criteria: `skills/references/ship-and-land/conditional-release-only.md`, `skills/references/ship-and-land/conditional-test-evidence.md` and `skills/ship-and-land.md` align release-only verification with installed ship (omitting `gstack-ship-release finish` on release-only, verifying exact lane commands, age-only reruns and pre-push preflight), align `full-suite=final` and `full-suite=external` lane preconditions, select `FULL` after a base move or when required Plan/untested-scope/queue gates apply, name project release-history records (such as `docs/PROGRESS.md`) as release bookkeeping while keeping `## Acceptance` in the version decision, point at the 24-hour test age and `--allow-repo-commands`, and lock the rules with contract and mutation tests in `tests/skill-protocols-ship-and-land.test.ts`. Files beyond its `_touches:`: `README.md`. Its 9 `test-gaps=record` intake files went to Future.

## Individual Track history
_tombstone: 113_

### Track 113B: Give /ship-and-land rules for the outcomes real runs hit and stop two re-asks ✓ Shipped (v0.138.0)
_id: wi-04e0a6_
- 2026-11-30: merged [PR #348](https://github.com/kbitz/gstack-extend/pull/348) (commit `4c90c94`, 18:29Z; released as v0.138.0); verified land-time Track 113B (the orchestrator's item `601630f0`), original Group 113.
- Its receipt and HEAD satisfy all three Done-when criteria: `skills/ship-and-land.md` and `docs/telemetry.md` state the record-and-continue rule for an over-limit protected receipt, keep native receipt validation on reuse paths, have `FULL` runs produce their own documentation audit snapshot (the reuse decision is no), and agree on one stopped-exit telemetry outcome (stops record success, blocked exits record an error); `skills/references/ship-and-land/conditional-land-adapters.md` reads `## Deploy Configuration` from the active host's instruction file (`CLAUDE.md` or `AGENTS.md`), and a declined `TODOS.md` creation is saved for the project where the next invocation reads it, including before a PR exists; `tests/skill-protocols-ship-and-land.test.ts` covers each rule with valid skill budgets and reference digests. Files beyond its `_touches:`: `skills/references/ship-and-land/conditional-release-only.md`, `tests/helpers/touchfiles.ts` and `.gstack/pregate.json`. Of its 8 intake files, the base issue `wi-1a18e0` was killed under the manifestation gate and 7 `test-gaps=record` files went to Future.

### Track 113A: Move the mechanical-merge named-risk check into a tested review-state helper ✓ Shipped (v0.139.0)
_id: wi-95c2e5_
- 2026-11-30: merged [PR #349](https://github.com/kbitz/gstack-extend/pull/349) (commit `5b3da0e`, 20:40Z; released as v0.139.0); verified land-time Track 113A (the orchestrator's item `6d9ed1cc`; labelled 112A before the 2026-11-29 regeneration), original Group 113.
- Its receipt and HEAD satisfy all three Done-when criteria: `bin/review-state merge-check` (`src/review-state/merge-check.ts` behind `src/review-state/cli.ts`) computes the mechanical-merge named-risk inputs from pinned Git deltas (merge-base count, before and after diffs, patch IDs, merge-local paths, failed guard legs) and captures its evidence, declining reuse as `command-failed` on any missing or unreadable input; fixture tests in `tests/review-state.test.ts`, `tests/handoff-contract.test.ts` and `tests/skill-protocols-review-and-prep.test.ts` cover qualifying and refused merges; and `conditional-post-audit-reuse.md` and `conditional-post-audit-classification.md` call the helper, with `docs/workflow-handoffs.md` naming it and skill budgets and reference digests valid. It stayed within its `_touches:`. Its PR names the first installed named-risk run as a post-release check. Its 7 `test-gaps=record` intake files went to Future.

### Track 113C: Install gstack-extend versions side by side so an upgrade never stops a running stage ✓ Shipped (v0.139.1)
_id: wi-97fa0d_
- 2026-11-30: merged [PR #350](https://github.com/kbitz/gstack-extend/pull/350) (commit `34d1bda`, 21:55Z; released as v0.139.1); verified land-time Track 113C part 1 (the orchestrator's item `6836b9c3`), original Group 113. Approved scope amendment: the developer split the Track at planning (verbatim, 2026-11-30: "1 - split is fine"), keeping plan steps 1–3 (digest-pinned reference recovery from the checkout's local Git history, with no install-path change) in this Track and carding steps 4–5 (versioned install directories, atomic current pointer, root pinning, launch records and pruning: the original criterion 1 and the snapshot, switching and install-safety halves of criterion 3) as Future entry `wi-7c814b`.
- Its receipt and HEAD satisfy the amended scope: `bin/lib/preamble.sh` serves a running stage's digest-pinned `--ref` bytes from local Git history (up to 200 commits, local objects only) when an upgrade changes or removes the live copy, keeping matching live bytes first and the same numbered output and trailer; `tests/preamble.test.ts` proves old and new stages each read their own digest across a simulated in-place upgrade, plus rollback, merge, deleted-reference and stale-bytes cases; `docs/installation.md` and `docs/skill-references.md` document the recovery; and the placed recorded test gaps `wi-36fe4b` and `wi-90dc4c` have passing tests in `tests/preamble.test.ts`. It stayed within its `_touches:`; `setup`, `bin/update-run`, `bin/lib/install-safety.sh`, `bin/update-check` and `docs/compatibility.md` belong to the deferred half. Its PR leaves a live upgrade check to the owner after release. Its 5 `test-gaps=record` intake files went to Future.

### Track 114A: Move /ship-and-land's trailer-rewrite script and NO_DEPLOY classifier into tested helpers ✓ Shipped (v0.140.0)
_id: wi-d52f93_
- 2026-12-01: merged [PR #351](https://github.com/kbitz/gstack-extend/pull/351) (commit `c4d2a3f`, 01:25Z; released as v0.140.0); verified land-time Track 114A (the orchestrator's item `6aeae277`), original Group 114.
- Its receipt and HEAD satisfy all three Done-when criteria: POSIX helpers `bin/trailer-check` (trailer rewrite bound to the named checkout, refusing abbreviated object IDs and stopping before any branch update when a Git read fails) and `bin/deploy-config` (`## Deploy Configuration` / `NO_DEPLOY` classification with Track 113B's instruction-file rule) replace the script and awk program in `conditional-trailer-check.md` and `conditional-land-adapters.md`, and `skills/ship-and-land.md` no longer re-describes the trailer rewrite or names Cursor; each helper has a `--help` contract and tests in `tests/ship-and-land-helpers.test.ts`, registered in `MANUAL_TOUCHFILES` with `.gstack/pregate.json` resynced (neither helper execs Bun, so the launcher rules do not apply); and PR #351 records 3,813 bytes freed on the default by-hand path (112,256 to 108,443). Files beyond its `_touches:`: `docs/compatibility.md` and `tests/skill-protocols-ship-and-land.test.ts`. Of its 6 intake files, the base issues `wi-961655` and `wi-e29555` were killed under the manifestation gate and 4 `test-gaps=record` files went to Future.

## Individual Track history
_tombstone: 114, 115, 116_

### Track 114B: Move the documentation-audit merge guard's literal Forward and Reverse path search into a tested review-state helper ✓ Shipped (v0.141.0)
_id: wi-f7c57e_
- 2026-12-01: merged [PR #353](https://github.com/kbitz/gstack-extend/pull/353) (commit `90ca9dc`, 04:53Z; released as v0.141.0); verified land-time Track 114B (the orchestrator's item `d779a330`), original Group 114.
- Its prepared receipt and HEAD satisfy all three Done-when criteria (26/26 plan-matrix requirements verified, 80% coverage, documentation audit current, external full suite 6,174 passed): stateless `bin/review-state doc-guard` (`src/review-state/doc-guard.ts` behind `src/review-state/cli.ts`, failing closed outside D1's degraded path) computes protected-path 1(a) filtering, Overlap, Forward and Reverse literal searches with history-file and `CHANGELOG.md`/`VERSION` exclusions, deterministic ordering and `[unsafe path]` display; `tests/review-state.test.ts` covers passing merges, all three failing legs, protected roots/snapshots, exclusions, unsafe path characters and fail-closed refusals; and `skills/references/review-and-prep/conditional-post-audit-reaudit.md`, `conditional-post-audit-reuse.md` and `conditional-post-audit-classification.md` call the helper, documented in `docs/review-run-state-calls.md` and `docs/workflow-handoffs.md`, with locks in `tests/skill-protocols-review-and-prep.test.ts` and valid skill budgets and reference digests. Files beyond its `_touches:`: `skills/references/review-and-prep/conditional-post-audit-classification.md`, `src/review-state/merge-check.ts`, `tests/helpers/touchfiles.ts` and `.gstack/pregate.json`. Its 4 `test-gaps=record` intake files (`wi-572e74`, `wi-5cb332`, `wi-ce75c5`, `wi-eeeebb`) went to Future.

### Track 115A: Lock files-mode pack, audit and ID output with golden fixtures, including a scrubbed real consumer roadmap ✓ Shipped (v0.141.1)
_id: wi-3316d3_
- 2026-12-01: merged [PR #354](https://github.com/kbitz/gstack-extend/pull/354) (commit `5ff1eb1`, 14:54Z; released as v0.141.1); verified land-time Track 115A (the orchestrator's item `2263f356`), original Group 115. Approved scope amendment: the developer moved the scrubbed external consumer roadmap fixture out of Track 115A (verbatim: "Own roadmap now", touchpoint `2c1a3d7f`), shipping this repository's own scrubbed roadmap snapshot in 115A and making the external fixture a separate prerequisite Track 117A (`wi-1fb285`) ahead of mirror mode (`wi-dfc9dc`).
- Its prepared receipt and HEAD satisfy all amended Done-when criteria (8/8 completion-matrix requirements verified, external full suite 6,216 passed, documentation audit current): `tests/plan-backend-golden.test.ts` runs `bin/roadmap-pack`, `bin/roadmap-audit` and `bin/roadmap-id migrate --dry-run` on `tests/fixtures/plan-backend-golden/repo-snapshot/` with byte-for-byte comparison, an `UPDATE_SNAPSHOTS=1` accept path and personal-identifier scrubbing checks, registered in `MANUAL_TOUCHFILES` with `.gstack/pregate.json` resynced; no product code changed. It stayed within its `_touches:`. No intake files were added.

### Track 116A: Add the plan-backend library and a read-only bin/roadmap-gh (pull, plan, doctor) with no skill change ✓ Shipped (v0.142.0)
_id: wi-c91ee1_
- 2026-12-01: merged [PR #355](https://github.com/kbitz/gstack-extend/pull/355) (commit `079cab7`, 20:27Z; released as v0.142.0, capped release); verified land-time Track 116A (the orchestrator's item `f49d78f7`), original Group 116. Released on the capped-release rule after Continuation 2 reached its review cycle cap at `309289e` (J1–J4 fixes unreviewed; developer chose capped release: "A", with `env scripts/full-suite.sh` passing on `4de9b45f2123`), followed immediately by developer-requested hardening Track 116B (`wi-b99797`, PR #356, v0.142.1).
- Its HEAD satisfies all four Done-when criteria: the per-project `roadmap:plan_backend` setting defaults to `files` with Track 115A's golden tests passing unchanged; new `bin/roadmap-gh` (with `--help`) and `src/roadmap-gh/` implement read-only `pull`, `plan` and `doctor` through `gh` without opening token files or editing any skill; recorded, scrubbed offline fixtures in `tests/fixtures/roadmap-gh/` and `tests/roadmap-gh.test.ts` run with no network, and launcher registration joins `CLAUDE.md`, `README.md`, `tests/bun-prereq.test.ts`, `MANUAL_TOUCHFILES` and `.gstack/pregate.json`; and `docs/plan-backends.md` and `docs/compatibility.md` (New/Beta) document the setting and CLI with no personal identifiers or specific consumer named. It stayed within its `_touches:`. Open findings and 8 coverage-audit test gaps from PR #355's stopped receipts not covered by Track 116B were folded into the 2026-12-02 regeneration (`wi-146d4f`, `wi-54cf8c`, `wi-6f25ea`, `wi-f26870`, `wi-cc1779` deferred to Future; six unobserved reversible/inconsequential findings killed under the manifestation gate).

### Track 116B: Harden roadmap-gh's input parsing and close the golden harness's two spot-check gaps before any GitHub write ✓ Shipped (v0.142.1)
_id: wi-b99797_
- 2026-12-02: merged [PR #356](https://github.com/kbitz/gstack-extend/pull/356) (commit `7920e7d`, 03:21Z; released as v0.142.1, capped release); verified land-time Track 116B (the orchestrator's item `3a45e673`), never placed on ROADMAP.md before shipping — carded directly on the developer's word (verbatim, 2026-12-01: "116B - yes", ask `5eb7afba`), Group 116. Released on the capped-release rule after Continuation 1 Cycle 3 on `12c1688` completed all seven review voices (`core`, `qa`, `maintainability`, `outside:challenge`, `outside:structured` reported 0 blocking findings and 5/5 criteria MET; `red-team` and `adversarial` surfaced 5 blocking findings fixed in `3a4a849`, 275/275 targeted tests passing) and reached its cycle cap leaving 12 non-blocking P3/informational findings (`F-4, F-6, F-11, F-12, F-13, F-17–F-23`), with `env scripts/full-suite.sh` passing on `1f3f8bdc1ed3`.
- Its HEAD satisfies all four card acceptance criteria: `src/roadmap-gh/{config,gh,model}.ts` hardens remote-URL redaction, HTML comment and Markdown code masking via the shared Markdown lexer (`src/audit/lib/markdown.ts`), Track heading duplicate detection via shared `parseRoadmap` (`src/audit/parsers/roadmap.ts`) and symlink-safe staging path canonicalization, each with failing-first tests on v0.142.0; `tests/plan-backend-golden.test.ts` flags bare hostnames without a trailing period and owner-only `https://github.com/<login>` URLs and keeps raw CLI output bytes without U+FFFD replacement (`tests/helpers/run-bin.ts` `runBinRaw`); `bin/roadmap-gh`'s `--help`, subcommands, exit codes and JSON schemas are unchanged, `src/roadmap-gh/*.ts` shrank on net (`4,416` lines at `079cab7` to `4,391` lines at `7920e7d`, `-25` lines), Track 115A's golden tests pass byte for byte, and no personal identifier or specific consumer is named. Files beyond its card's `_touches:`: `src/audit/lib/markdown.ts`, `src/audit/parsers/roadmap.ts`, `tests/lib-markdown.test.ts`, `tests/parsers-roadmap.test.ts`, `docs/todos/wi-b3ce0d.md`, `docs/todos/wi-d415b9.md` and `docs/todos/wi-da6964.md` (`docs/plan-backends.md` and `tests/fixtures/roadmap-gh/` were declared and not edited). Its 12 open P3/informational findings were triaged in the 2026-12-02 regeneration: `F-6` (`wi-b3ce0d`), `F-12` (`wi-b6ea38`), `F-13` (`wi-899c8b`) and `F-20`/`F-22` (`wi-d415b9`) went to Future; `F-4` (`wi-da6964`), `F-11`, `F-17`, `F-18`, `F-19`, `F-21` and `F-23` were killed under the manifestation gate.

## Individual Track history
_tombstone: 117, 118_

### Track 117A: Add the scrubbed external consumer roadmap fixture to the files-mode golden suite ✓ Shipped (v0.142.2)
_id: wi-1fb285_
- 2026-12-02: merged [PR #358](https://github.com/kbitz/gstack-extend/pull/358) (commit `417f19a`, 12:42Z; released as v0.142.2); verified land-time Track 117A, original Group 117.
- Its prepared receipt and HEAD satisfy all three Done-when criteria (external full suite 6,302 passed, 57 skipped; pregate preflight passed): added 188 scrubbed inputs from a real external consumer roadmap under `tests/fixtures/plan-backend-golden/consumer-snapshot/` and locked `pack`, `audit` and `id-migrate` byte-for-byte golden outputs (recording the existing migrate refusal on stderr with exit 1 and zero file writes) in `tests/plan-backend-golden.test.ts` alongside `repo-snapshot`, with no product code changes and no personal identifiers. No intake files were added.

### Track 116C: Fix roadmap-gh's four open read-path defects before mirror mode writes to GitHub ✓ Shipped (v0.142.3)
_id: wi-35b047_
- 2026-12-02: merged [PR #359](https://github.com/kbitz/gstack-extend/pull/359) (commit `bec1537`, 16:55Z; released as v0.142.3); verified land-time Track 116C, carded directly on the developer's word (verbatim, 2026-12-02: "116c first") without a prior `ROADMAP.md` entry, Group 116.
- Its prepared receipt and HEAD satisfy all five Acceptance criteria (external full suite passed, 95% coverage, narrowed pregate preflight passed 7/7, documentation audit current): fixed all four Track 116A read-path defects (`wi-54cf8c`, `wi-6f25ea`, `wi-f26870`, `wi-cc1779`, each verified fixed at `bec1537` and discharged from `docs/roadmap-future.md` in the 2026-12-04 regeneration) by projecting only authoritative `ROADMAP.md` Future bullets in `projectFilesPlan`, resolving the enclosing trusted Git worktree root once in `parseCliArgs`, refusing ambiguous recycled Track labels in `_blocked-by:` (`ambiguous_blocker`), and refusing replaceable staging ancestors and unsafe/symlink staging targets (`unsafe_staging_dir`), with refusal codes documented in `docs/plan-backends.md` and Tracks 115A/116B/117A golden tests unchanged. Foreign-owner uid branch verified by code inspection only (non-root tests cannot `chown`). No intake files were added.

### Track 116D: Have /implement prove a defect fix's regression test fails on the base and report it in the handoff ✓ Shipped (v0.143.0)
_id: wi-ec0d0c_
- 2026-12-02: merged [PR #360](https://github.com/kbitz/gstack-extend/pull/360) (commit `8d6cd31`, 21:03Z; released as v0.143.0); verified land-time Track 116D, carded directly on the developer's word (verbatim, 2026-12-02: "B", "after 116c") without a prior `ROADMAP.md` entry, Group 116.
- Its prepared receipt and HEAD satisfy all four Acceptance criteria (external full suite 6,313 passed, 57 skipped; pregate preflight passed 7/7; documentation audit current): `skills/implement.md` adds the Step 3 `Regression base check` running qualifying defect regression tests against `git merge-base` in a private `git archive` export outside the work tree (classifying import/collection/setup failures as `could not run`) and adds the `Regression base check:` line to H-A handoffs (setting `done-with-concerns` on `did not reproduce`), `docs/workflow-handoffs.md` documents the Grammar H-A row, and `tests/skill-protocols-implement.test.ts` and `tests/handoff-contract.test.ts` lock the format and rules with no other skill or helper changed. Its 1 recorded test gap (`wi-afb022`) went to Future.

### Track 118A: Mirror-mode planner and read side for bin/roadmap-gh (land-time Track 118A-1a) ✓ Shipped (v0.144.0)
_id: wi-dfc9dc_
- 2026-12-03: merged [PR #361](https://github.com/kbitz/gstack-extend/pull/361) (commit `b59e47d`, 03:02Z; released as v0.144.0); verified land-time Track 118A-1a, split out of Group 118's Track 118A (`wi-dfc9dc`) on the developer's words (verbatim, 2026-12-02: "1 split 2 yes 3 yes 4accept" and "split again is fine"), retaining `wi-dfc9dc` for the read-only planner while moving the apply executor to Track 118A-1b (`wi-c389fe`) and the `/roadmap` mirror branch to Track 118A-2 (`wi-988ba3`).
- Its prepared receipt and HEAD satisfy all four split Acceptance criteria (external full suite 6,333 passed, 57 skipped; documentation audit current): `bin/roadmap-gh plan` computes the approval-bound `PLAN_ID`, execution-operation identities, trusted-issue adoption discovery, `--discovery-pages`, `localOnly` exclusions, verified filed pointers, `MANUAL` Group option handling, actionable blockers and redacted diagnostics; `bin/roadmap-gh backend` prints the configured backend locally without calling `gh`; `docs/plan-backends.md` and `docs/compatibility.md` document `roadmap-gh-backend/v1` and mirror-mode `plan` output; and `apply` and `migrate` remain refused as `unsupported_subcommand` with zero GitHub mutations or worktree writes. Of its 3 intake files, 2 recorded test gaps (`wi-42645b`, `wi-6db890`) went to Future and 1 worker polish note (`wi-56f112`) was killed under the manifestation gate.

### Track 118B: Extract the roadmap-gh plan pipeline into its own module (land-time Track 118A-1c) ✓ Shipped (v0.145.0)
_id: wi-a6ec0f_
- 2026-12-03: merged [PR #362](https://github.com/kbitz/gstack-extend/pull/362) (commit `2018b37`, 15:31Z; released as v0.145.0); verified land-time Track 118A-1c, split out of Track 118A-1b (`wi-c389fe`) on the developer's words (verbatim, 2026-12-03: "1 - all three / 2 YES / 3 accept"), Group 118.
- Its prepared receipt and HEAD satisfy both split Acceptance criteria (external full suite 6,338 passed, 57 skipped across 94 files; same-tree pregate preflight passed): extracted `fetchLiveSnapshot()` and `buildPlanDiff()` out of `src/roadmap-gh/cli.ts` into `src/roadmap-gh/plan-pipeline.ts` returning original ID-map bytes and re-read adopted issues for future apply reuse, with golden and pinned `PLAN_ID` digest tests in `tests/roadmap-gh.test.ts` proving byte-identical CLI output, exit codes and `gh` call sequences and zero existing assertion changes. Its 2 recorded test gaps (`wi-6ac201`, `wi-96bbea`) went to Future.

### Track 118C: Add the roadmap-gh map writer, trust pinning and lock path (land-time Track 118A-1e) ✓ Shipped (v0.145.1)
_id: wi-8b034a_
- 2026-12-03: merged [PR #363](https://github.com/kbitz/gstack-extend/pull/363) (commit `d233a09`, 19:26Z; released as v0.145.1); verified land-time Track 118A-1e, split out of Track 118A-1b (`wi-c389fe`) on the developer's words (verbatim, 2026-12-03: "1 - all three / 2 YES / 3 accept"), Group 118.
- Its prepared receipt and HEAD satisfy all three Acceptance criteria (external full suite 6,367 passed, 57 skipped; pregate preflight passed): `src/roadmap-gh/config.ts` exports the sync ID-map writer (exclusive first create, compare-before-rename, canonical bytes, unknown-key refusal, trusted-login pinning) and physical lock-path resolver keyed by repository node ID (enforcing worktree exclusion and state-root precedence), tested in `tests/roadmap-gh.test.ts`, while `pull`, `plan`, `doctor` and `backend` remain unchanged and read-only. Of its 10 intake files, 4 recorded test gaps (`wi-027937`, `wi-2f603d`, `wi-b063fe`, `wi-fe6ff5`) went to Future and 6 worker-filed non-test-gap notes (`wi-20855c`, `wi-2e5c75`, `wi-54219a`, `wi-81cdee`, `wi-ba9e0b`, `wi-f66950`) were killed under the manifestation gate.

### Track 118D: Add write readiness to roadmap-gh mirror mode (land-time Track 118A-1d) ✓ Shipped (v0.146.0)
_id: wi-01f7c1_
- 2026-12-03: merged [PR #364](https://github.com/kbitz/gstack-extend/pull/364) (commit `cc9db75`, 21:25Z; released as v0.146.0); verified land-time Track 118A-1d, split out of Track 118A-1b (`wi-c389fe`) on the developer's words (verbatim, 2026-12-03: "1 - all three / 2 YES / 3 accept"), Group 118.
- Its prepared receipt and HEAD satisfy all four Acceptance criteria (external full suite 6,389 passed, 57 skipped across 94 files; documentation audit current): in mirror mode `plan` reports `missing_write_scope` as a `BLOCKER` when listed scopes lack `project` and prints `VISIBILITY`, `SOURCE` and `PACING` lines (with JSON `source` and `pacing` outside `PLAN_ID`, keeping 118A-1a pinned digests unchanged); `doctor` adds `write-scope`, `trusted-viewer` and `map-tracking` checks; every scope recovery FIX is person-run with `-h github.com` or names the token variable while read-path lines stay mode-neutral; and `docs/plan-backends.md` documents the checks, anchor and lines. Of its 10 intake files, 6 recorded test gaps (`wi-23f06b`, `wi-2f790e`, `wi-b08402`, `wi-cb75c9`, `wi-d80e57`, `wi-ddd298`) went to Future and 4 worker-filed non-test-gap notes (`wi-0ef964`, `wi-0fe5fc`, `wi-59524f`, `wi-9d661e`) were killed under the manifestation gate.

### Track 118E: Add the roadmap-gh mutation runner and its fake-GitHub write harness (land-time Track 118A-1f) ✓ Shipped (v0.147.0)
_id: wi-9c51a8_
- 2026-12-04: merged [PR #365](https://github.com/kbitz/gstack-extend/pull/365) (commit `1d0e088`, 05:05Z; released as v0.147.0); verified land-time Track 118A-1f, split out of Track 118A-1b (`wi-c389fe`) on the developer's words (verbatim, 2026-12-03/04: "Your recs are fine", "Procees"), Group 118.
- Its prepared receipt and HEAD satisfy all three Acceptance criteria (external full suite 6,414 passed, 57 skipped; pregate preflight satisfied): added internal `src/roadmap-gh/mutate.ts` (allowlisted batched GraphQL mutation builder/sender with variable-only stdin transport, `done`/`failed`/`uncertain`/`not_sent` classification requiring local proof for `not_sent`, failing closed on incomplete HTTP framing and preserving terminal status and primary/secondary cooldown evidence) and the stateful offline write harness (`tests/fixtures/roadmap-gh/fake-github.ts`, `fake-gh/`, `mutation-input-schema.json` and error/rate-limit fixtures), while no module under `src/` imports `mutate.ts` yet and `apply` remains refused as `unsupported_subcommand`. Its 11 recorded test gaps (`wi-2c03bc`, `wi-4b9bde`, `wi-8e544d`, `wi-96e803`, `wi-97f82d`, `wi-a2264f`, `wi-a299dc`, `wi-a322f3`, `wi-c3e0e1`, `wi-ee90de`, `wi-f67933`) went to Future.

## Individual Track history
_tombstone: 119, 120_

### Track 119A: Harden roadmap-gh contracts, auth-env threading and state-root resolution ahead of apply ✓ Shipped (v0.147.1)
_id: wi-b79cf8_
- 2026-12-04: merged [PR #368](https://github.com/kbitz/gstack-extend/pull/368) (commit `a747f8c`, 17:23Z; released as v0.147.1); verified land-time Track 119A, original Group 119.
- Its prepared receipt and HEAD satisfy all four Acceptance criteria (external full suite 6,444 passed, 57 skipped; pregate preflight passed): unified state-root (`resolveApplyStateRoot`), trusted-login (`resolveTrustedLogins`), repo-slug (`resolveRepoTarget`) and injected `env` threading across `src/roadmap-gh/{config,doctor,gh,plan-pipeline}.ts`; hardened `writeIdMap` to reject mismatched `repo`/`projectNumber` on existing maps (discharging Future `wi-b063fe`), removed duplicate parse/stat work in `prepareIdMapWrite`, shared one strict GraphQL lexer across `gh.ts` and `mutate.ts`, and fixed mutation diagnostic alias formatting; collapsed duplicate `cli.ts` catch/int32 code, removed `toInputPath` in favor of `repoRelativePath` and consolidated staging checks in `model.ts`; and covered every contract in `tests/roadmap-gh.test.ts` while keeping Track 115A/117A goldens green. No intake files were added.

### Track 119C: Strip inherited GIT_* env vars in telemetry.py and workflow_metrics.py ✓ Shipped (v0.147.2)
_id: wi-5b02a6_
- 2026-12-04: merged [PR #369](https://github.com/kbitz/gstack-extend/pull/369) (commit `7a30704`, 18:07Z; released as v0.147.2); verified land-time Track 119C, original Group 119.
- Its prepared receipt and HEAD satisfy both Acceptance criteria (external full suite 6,450 passed, 57 skipped; pregate preflight passed): `bin/lib/telemetry.py` and `bin/lib/workflow_metrics.py` strip inherited `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` and `GIT_COMMON_DIR` so `start`, `finish`, `metrics begin` and `derive` resolve the active checkout cleanly, verified by decoy-repository tests in `tests/telemetry.test.ts` and `tests/workflow-metrics.test.ts`. Of its 4 intake files, 3 recorded test gaps (`wi-0aac92`, `wi-3c37c2`, `wi-bc5391`) went to Future and 1 worker-filed base issue (`wi-1c9977`) was killed under the manifestation gate.

### Track 119F: Fix broken ExpectedSetupSkill type import in tests/helpers/skill-budgets.ts ✓ Shipped (v0.147.3)
_id: wi-bfec56_
- 2026-12-04: merged [PR #370](https://github.com/kbitz/gstack-extend/pull/370) (commit `f644557`, 19:05Z; released as v0.147.3); verified land-time Track 119F, original Group 119.
- Its prepared receipt and HEAD satisfy both Acceptance criteria (external full suite 6,450 passed, 57 skipped; scoped type check and 411 targeted tests passed; pregate preflight passed): `tests/helpers/expected-setup-skills.ts` exports `type ExpectedSetupSkill = (typeof EXPECTED_SETUP_SKILLS)[number]`, resolving the `TS2305` import in `tests/helpers/skill-budgets.ts` with installer behavior unchanged. No intake files were added.

### Track 119D: Replace ad-hoc inActive scanner in roadmap-audit --scan-state with state.ts ✓ Shipped (v0.147.4)
_id: wi-4d60d8_
- 2026-12-04: merged [PR #373](https://github.com/kbitz/gstack-extend/pull/373) (commit `1f99db8`, 20:25Z; released as v0.147.4); verified land-time Track 119D, original Group 119.
- Its prepared receipt and HEAD satisfy both Acceptance criteria (external full suite 6,456 passed, 57 skipped; pregate preflight passed): `computeGitInferredFreshness` in `src/audit/cli.ts` replaces its ad-hoc `inActive` toggle with `detectStateRegions`, `stateAtLine` and `planningLines` (with `src/audit/lib/markdown.ts` excluding multiline link-reference continuations), tested in `tests/audit-cli-contract.test.ts` for inline `## Shipped` groups, fences and reference titles. Its 1 recorded test gap (`wi-ad6556`) went to Future.

### Track 119E: Repair three broken drained-intake links in docs/installation.md ✓ Shipped
_id: wi-f06fde_
- 2026-12-04: merged [PR #371](https://github.com/kbitz/gstack-extend/pull/371) (commit `67a8a77`, 22:06Z; documentation only, no release); verified land-time Track 119E, original Group 119.
- Its prepared receipt and HEAD satisfy both Acceptance criteria (external full suite 6,456 passed, 57 skipped; pregate preflight passed): repointed the three dead `todos/wi-ef7087.md`, `todos/wi-a4f47f.md` and `todos/wi-f6afdf.md` links in `docs/installation.md` to `roadmap-future.md` while keeping their work-item IDs visible. No intake files were added.

### Track 119B: Close review-state lifecycle validation, commit-binding and filesystem-safety gaps ✓ Shipped (v0.147.5)
_id: wi-019a61_
- 2026-12-04: merged [PR #372](https://github.com/kbitz/gstack-extend/pull/372) (commit `38838d3`, 22:58Z; released as v0.147.5); verified land-time Track 119B, original Group 119.
- Its prepared receipt and HEAD satisfy all three Acceptance criteria (external full suite 6,468 passed, 57 skipped across 94 files; narrowed pregate preflight passed 7/7): `validateStoredState` in `src/review-state/state.ts` rejects the seven impossible cross-field lifecycle states as `corrupt`; `full-review-record` in `src/review-state/fence.ts` and `cli.ts` enforces `pass.candidate.commit === r.b` with `cleanGitEnv` + `GIT_NO_REPLACE_OBJECTS=1` and structured exit-3 `ERROR`/`FIX` I/O refusals; `src/review-state/merge-check.ts` shares `doc-guard.ts` `O_NONBLOCK` reading and symlink/NUL `--evidence` preflight; and `tests/review-state.test.ts` covers all three repairs alongside docs updates in `docs/designs/review-run-state.md` and `docs/review-run-state-calls.md`. Group 119 is complete. No intake files were added.

## Individual Track history

- 2026-12-04: not a Track. [PR #374](https://github.com/kbitz/gstack-extend/pull/374) (commit `1d1addd`, 23:43Z), released as v0.148.0: allows `specialists=fold` to run alongside `delegate=red-team` in `/review-and-prep` while listing other requested delegate parts under `Delegate parts dropped:`, with protocol, reference, handoff and upstream-check tests (external full suite 6,470 passed, 57 skipped across 94 files; pregate preflight passed). It carried no Track ID and consumed no number. Its 3 recorded test gaps (`wi-1856d1`, `wi-3a25a8`, `wi-c43fac`) went to Future.

## Individual Track history

### Track 120B: Strip inherited GIT_* env vars across six remaining TypeScript Git helpers ✓ Shipped (v0.148.1)
_id: wi-5c4fbb_
- 2026-12-05: merged [PR #375](https://github.com/kbitz/gstack-extend/pull/375) (commit `bac3a08`, 04:50Z; released as v0.148.1); verified land-time Track 120B, original Group 120.
- Its prepared receipt and HEAD satisfy both Acceptance criteria (external full suite 6,479 passed, 58 skipped; narrowed pregate preflight passed 7/7; coverage 80%/80%): isolated `src/audit/cli.ts` (`isolateEnv: true`), `src/review-state/doc-guard.ts`, `src/review-state/merge-check.ts`, `src/outside-review/prompt.ts`, `src/docs-ship/git.ts` and `src/secret-dispositions/cli.ts` — plus `src/pregate-deps/graph.ts` and `src/review-delegate/cli.ts` — from inherited `GIT_DIR`/`GIT_WORK_TREE`/`GIT_INDEX_FILE`/`GIT_COMMON_DIR` overrides and `git replace` objects while preserving caller transport controls, with decoy-repository tests and updated touchfiles/`.gstack/pregate.json`. Its 5 worker-filed base-only follow-ups (`wi-47934d`, `wi-5fcf87`, `wi-753d1e`, `wi-845afd`, `wi-caa4f4`) were killed under the manifestation gate.

## Individual Track history
_tombstone: 121_

### Track 121A: Update docs/compatibility.md workflow-metrics row to include stored v:3 and pass v:4 ✓ Shipped (v0.148.2)
_id: wi-122b29_
- 2026-12-05: merged [PR #377](https://github.com/kbitz/gstack-extend/pull/377) (commit `dd8838f`, 14:38Z; released as v0.148.2); verified land-time Track 121A, original Group 121 (labelled 121B before the 2026-12-05 PR #376 regeneration).
- Its prepared receipt and HEAD satisfy both Acceptance criteria (475 targeted tests passed; external full suite 6,482 passed, 58 skipped, 0 failed; head-policy preflight passed; documentation audit current): `docs/compatibility.md` updates the workflow-metrics Stable surfaces row to stored records `v: 1`, `v: 2` (`usage`) and `v: 3` (`finding-cycles`) and `pass` requests `v: 1`–`v: 4`, and `tests/workflow-metrics.test.ts` pins the catalog row against `docs/workflow-metrics.schema.json` and `bin/lib/workflow_metrics.py`, with `docs/compatibility.md` added to `tests/helpers/touchfiles.ts` and `.gstack/pregate.json`. No intake files were added.

### Track 121B: Unify drifted findPersonalIdentifiers scrubber across roadmap-gh and plan-backend-golden tests ✓ Shipped (v0.148.3)
_id: wi-bebaca_
- 2026-12-05: merged [PR #378](https://github.com/kbitz/gstack-extend/pull/378) (commit `73bd5d6`, 15:16Z; released as v0.148.3); verified land-time Track 121B, original Group 121 (labelled 121C before the 2026-12-05 PR #376 regeneration).
- Its prepared receipt and HEAD satisfy all three Acceptance criteria (573 focused tests passed; external full suite 6,494 passed, 58 skipped, 0 failed across 94 files; narrowed preflight wrapper passed; documentation audit carried across base merge): extracted `findPersonalIdentifiers` and `assertScrubbed` into `tests/helpers/personal-identifiers.ts` (checking `github.com/orgs/<owner>`, `.home.arpa`/`.ts.net`, and non-example hostnames while preserving exact public GitHub docs/CLI hosts), deleted the drifted inline copies from `tests/plan-backend-golden.test.ts` and `tests/roadmap-gh.test.ts`, configured `maintenance.auto=false` and `gc.auto=0` in `tests/helpers/fixture-repo.ts` (`setupRepo` and `makeEmptyRepo`) with a regression test preventing `.git/objects/maintenance.lock` flakes, and destructured `dev`/`ino` in `src/roadmap-gh/config.ts`. Group 121 is complete. No intake files were added.

## Individual Track history

- 2026-12-05: not a Track. [PR #379](https://github.com/kbitz/gstack-extend/pull/379) (commit `ee8ade8`, 19:57Z), released as v0.148.4 (unplaced shipped card `wi-c3a0c0`, "Close the personal-identifier scrubber bypasses found by Track 121B's spot check"): hardens `tests/helpers/personal-identifiers.ts` to check normalized URL and forge references, whole bare hostnames, private addresses, and escaped home paths, and extends `tests/plan-backend-golden.test.ts` and `tests/roadmap-gh.test.ts` (also scanning repository-relative filenames), with 330 targeted tests passing, external full suite 6,550 passed and 58 skipped, pregate preflight passing, and documentation audit current. It carried no Track ID and consumed no number. No intake files were added.
