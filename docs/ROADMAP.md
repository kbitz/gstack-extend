# Roadmap

Organized by lifecycle state: **In Progress**, **Current Plan**, **Future** and
**Shipped**. A Track is one PR/session. Each Track's `_blocked-by:` line is its
only launch order: a Track may start once every Track it names has landed. The
packer groups Tracks with disjoint file footprints into display batches; a
Group's `_Depends on:` line is display output and adds no wait. Explicit
`_blocked-by:` edges carry both technical prerequisites and the owner's priority
order, and each card's **Scheduling:** line says which is which.

**Spec revision, 2026-11-07.** The owner revised [SPEC](SPEC.md): 1.0.0 is the
owner's own real use, by hand and through an orchestrator, and the public
release (the owner's "2.0") is the next stage; no single workspace host is
required, because a published orchestration contract (O4) says what a host or
orchestrator must provide, and O3 is evidenced by two real drivers; bounded,
measured stage effort is outcome O6. The owner's answers that shaped this plan
(2026-11-07): "1 - a", "2 yes", "3 yes", "70b yes future", "71a yes kill",
"70a ok", "72c ok", "72a confirm" and "72d confirmed as well", using that day's
labels. The pair-review redesign ("pair-review design: yes"), the Codex sandbox
fix ("let's do everything under our control though to resolve this") and the
retirement of `/autoplan-lean` ("yes, kill autoplan-lean") were approved the
same day, as were capturing the owner's hand use in telemetry ("we need to make
sure telemetry captures my use by hand") and labelled release-note disclosures
in plans and review handoffs ("sure if necessary").

**Order.** The 2026-11-29 promotion regeneration (no Track shipped since PR
#332, `862f95a`) placed four efficiency items on the developer's word, relayed
by an external orchestrator's manager (verbatim): "Let's add all 4 of them and
run regen now". The developer's standing priority rules (verbatim) continue to
govern ordering: "Anything purely for 1.0 spec reqs and no other benefit should
be last." and "I said the tracks that are purely qualification for 1.0 are last.
If I have to test something for a track that otherwise does something useful,
that's OK." About the qualification Tracks the developer added (verbatim): "110a
- 110c are super onerous on me, they require tons of work on my part. And they
aren't that important, that's why they're last." Under those rules:
- **Group 108** (in progress) holds pinned Track 108A (`wi-0e205d`, in review on
  its working branch, card text kept unchanged) and two ready Tracks that share
  no file with it: 108B (`wi-76928e`, the skill clean-up pilot on
  `/ship-and-land`) and 108C (`wi-d30894`, test selection from uncommitted
  changes).
- **Group 109** runs Tracks 109A (`wi-3a82ed`) and 109B (`wi-66cede`) in
  parallel once 108A lands, each with a same-code edge on it.
- **Groups 110–112** chain three review-gate Tracks on `skills/review-and-prep.md`
  and the review suites, each with same-code edges written on its card: 110A
  (`wi-50bc07`, later cycles scoped to the open findings) after 108A, 109A and
  109B; then the two helpers that replace agent-executed gate prose, one PR per
  concern at novel tier, 111A (`wi-eef9cf`, lane-map comparison) and 112A
  (`wi-95c2e5`, mechanical-merge named-risk check).
- **Groups 113 and 114** keep the four purely-1.0-qualification Tracks last
  (formerly 110A–111A). Their waits on every efficiency and defect-repair Track
  are explicit priority edges written on their own cards (no shared files).
  113A, 113B and 113C then run in parallel; 114A follows 113C, whose real runs
  it measures.
Owner, 2026-11-08: "A but keep 72c and 78a for 1.0", approving a proposal that
moved the review-finding records to Future and kept docs-only test selection
(since shipped) and the gstack alignment (shipped as Track 105A) as 1.0 work.

**Cursor and OpenCode dropped.** Developer decision (2026-11-21): "we don't
support cursor anymore? we should have dropped it a long time ago", and "yes,
drop opencode" in answer to whether OpenCode goes in the same change.
[SPEC](SPEC.md) names Claude Code and Codex as the supported install hosts.
Track 92A removed the two hosts' setup and resolver code paths, as Track 76A did
for Conductor, gave an existing install on either host a clear unsupported
message, and, on the developer's word (2026-11-21, "fold it in"), replaced each
skill's inline preamble with one fixed command a single permission rule can
allow. Track 93B removed their quota and telemetry code; the first attempt
(PR #292, closed unmerged) grew by live-reconciling stored Cursor charges, and
the shipped version (PR #294, v0.110.0, developer: "b", then "1") deletes that
reconciliation. Track 92A's plan follow-up 92E (name its release `0.109.0` in
the compatibility catalog's retired-surface entry) shipped in Track 102B
(`v0.124.0`, PR #321). The Cursor by-hand readback was discharged with the
reason "Cursor support dropped 2026-11-21".

**Review-gate credit (developer-approved practices, 2026-11-20).** A review
gate's credit decision is a trust boundary, so work that changes it is planned
at novel tier. A gate never credits free-form model prose: prefer an exact token
or schema from the producer over interpreting wording variants, and do not
prescribe a Markdown parser as the fix.

**Keep moving; park only what we should not do.** Owner rule (2026-11-05): "we
never want to 'park' something -- we always want to find a way to keep moving
forward". A stalled or blocked Track is unblocked, split or rerouted, not set
aside. "parking is an option when it turns out we shouldn't even do a track,
because it's counter to our objectives, then it would make sense to park and
re-evaluate".

**Dropped: Track 35B and Track 103A.**
- Track 35B (`full-suite=before-audit`) was dropped rather than renumbered
  (2026-10-31): under `full-suite=final` and `full-suite=external` the full
  suite already runs once on the final content, after the documentation audit
  (`skills/review-and-prep.md`, Review policy section and the external gate's
  slot), so that value has no second full suite to avoid, and no caller has
  asked for it. Under `full-suite=external` the pregate's selected test lanes
  ran a second time after the caller's accepted full-suite pass (corrected
  2026-11-01); the v0.60.0 pregate narrowing skips that repeat when the
  attested command covers every selected test. That is a different repetition
  from the one 35B targeted, so 35B stays dropped and its design item E3 stays
  marked dropped in the [efficiency program](designs/workflow-efficiency-program.md);
  reinstating it is the owner's decision.
- Track 103A (`wi-a257f8`, blocking-only fix cycles for delegated passes and
  Greptile) was killed on 2026-11-27 on the developer's word ("Retire is fine"):
  its plan's user challenge showed `blocking=shown` already covers most of it.

**Card size.** A Track estimated above about 300 authored lines, counting its
tests, is split into separate Tracks unless splitting would leave a Track that
cannot ship alone. Byte-copied shared blocks and generated text do not count
toward that threshold. Do not split when the resulting Tracks would edit the
same files and must run one after another anyway, because each Track costs a
full pipeline run. A card kept above the threshold says why on its
**Scheduling:** line, and a card with copied or generated lines states them
separately from authored ones (owner rule, 2026-10-26). Track 101B
(`v0.121.0`, PR #317) adds the qualitative default to split cards changing
existing code paths into one-task Tracks unless the 0-to-1 or same-files
exception applies (and separate concerns or trust boundaries still split).

**Labels.** The 2026-11-29 regeneration (PR #332) recorded seven shipped Tracks
— 105A (`wi-2633cf`, PR #324 `a950216` `v0.127.0`, item `a52fc49e`), 105C
(`wi-19e153`, PR #325 `f6001aa` `v0.128.0`), 105B (`wi-3f28d1`, PR #326
`52e0068` `v0.129.0`), 106B (`wi-cf1ea6`, PR #327 `4201ec2` `v0.129.1`), 106A
(`wi-0f466e`, PR #328 `640117f` `v0.129.2`), 107B (`wi-244b07`, PR #330
`3c6fe80` `v0.130.0`) and 107A (`wi-09020e`, PR #331 `ea94f63` `v0.131.0`) —
retiring Groups 105, 106 and 107 by tombstones. The 2026-11-29 promotion
regeneration recorded none. Track 108A (`wi-0e205d`) stays declared pinned in
`## In Progress` with its card text unchanged, and the two new ready Tracks in
its bin backfill Group 108's unused letters (108B `wi-76928e`, 108C
`wi-d30894`). Tracks 109A (`wi-3a82ed`) and 109B (`wi-66cede`) keep their
labels. The new review-gate Tracks take the next free Groups (110A `wi-50bc07`,
111A `wi-eef9cf`, 112A `wi-95c2e5`), and the qualification Tracks were
relabeled, keeping their work-item IDs: 110A → 113A (`wi-4732d3`), 110B → 113B
(`wi-8b4a30`), 110C → 113C (`wi-9d6cf2`) and 111A → 114A (`wi-b1f0bd`). Future
triggers that name "Track 110C" mean installed-agent workflow qualification, now
113C. Shipped numbers through 107 are reserved by tombstones; 64 was never a
roadmap Group.

Target: [SPEC](SPEC.md) O1–O6, 1.0.0 as the owner's own real use by hand and
through an orchestrator; audience ceiling potentially-public. No workspace host
or orchestrator is required; support claims name only exercised combinations.
Implementation, installed/operator evidence and owner acceptance remain
distinct. No new spend or unattended merge is authorized.


## In Progress

### Group 108: Reuse accepted documentation audit across a mechanical late base merge ∥ /ship-and-land clean-up pilot ∥ uncommitted-change test selection

_Depends on: none_

**This group delivers:** Reusing an accepted documentation audit under `doc-audit-gap=auto` across a mechanical late base merge with an unchanged PR delta and no SPEC paths, recording the named risk instead of escalating to the developer, plus the remaining three PR #322 `tests/handoff-contract.test.ts` recorded test gaps (Track 108A, in review); an owner-triaged clean-up finding list for `/ship-and-land` (Track 108B); and a fast test selection over uncommitted edits (Track 108C).

##### Track 108A: Reuse an accepted documentation audit across a mechanical late base merge under doc-audit-gap=auto
_4 tasks . ~160 LOC incl. tests . medium risk_
_id: wi-0e205d_
**Outcome:** Under `doc-audit-gap=auto`, a mechanical late base merge with an unchanged PR delta and no SPEC paths reuses the accepted documentation audit and records the named risk in the receipt instead of escalating to the developer, eliminating repetitive developer re-asks while keeping today's guard for every other base change.
**Supports:** [SPEC](SPEC.md) review contracts and the orchestration contract. Fixes an encountered defect (split 2 of 2 from the external-gate/doc-audit reuse card under Track 101B).
**Done when:** (1) Under `doc-audit-gap=auto`, a late base merge recorded as mechanical with an unchanged PR delta and no SPEC paths reuses the accepted documentation audit and records the named risk in the receipt instead of escalating to the developer; any other base change keeps today's guard. (2) The rule and its receipt example are documented in `docs/workflow-handoffs.md` with fixture tests, every other gate is unchanged, and skill budgets and reference digests stay valid. (3) The three placed PR #322 `tests/handoff-contract.test.ts` / `tests/fixtures/handoffs/cases.json` recorded test gaps (`wi-d363bd`, `wi-697149`, `wi-e3e13e`) have passing tests.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-post-audit-reuse.md, skills/references/review-and-prep/conditional-post-audit-reaudit.md, src/review-state/render.ts, docs/workflow-handoffs.md, tests/handoff-contract.test.ts, tests/fixtures/handoffs/, tests/review-state.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-09020e_
**Scheduling:** Efficiency (developer re-asks), not 1.0-only. Split 2 of 2 from `track-review-external-gate-reuse.md` under Track 101B and the 2026-11-20 review-gate credit rule: sequenced directly after Track 107A (`wi-09020e`, sharing `skills/review-and-prep.md`, `src/review-state/render.ts`, `docs/workflow-handoffs.md` and the handoff/review-state/protocol suites) so each novel-tier review-gate trust boundary ships in its own small, auditable PR. Carries the remaining three PR #322 `tests/handoff-contract.test.ts` / `cases.json` recorded test gaps (`wi-d363bd`, `wi-697149`, `wi-e3e13e`) within `max_tasks_per_track=5` and `max_session_weight=6` (session weight 5). Narrowed from the card's folder globs to concrete files.
_Source: developer-approved card (`track-review-external-gate-reuse.md`), from an external orchestrator's manager, store message `bc16e685` (2026-11-27). Encountered case: on a consumer repository's PR, a mechanical late base merge (`pr_delta_equal: true`, no SPEC paths) recorded `reuse: merge-guard-failed` and blocked for a fresh audit; the developer (verbatim): "accept - this is not something I need to confirm everytime, it happens a lot". Also carries PR #322 `wi-d363bd`, `wi-697149` and `wi-e3e13e` `test-gaps=record` inbox files._
_read-first: skills/review-and-prep.md (late-base doc guard), skills/references/review-and-prep/conditional-post-audit-reuse.md, skills/references/review-and-prep/conditional-post-audit-reaudit.md, docs/workflow-handoffs.md_
- **Reuse accepted doc audit across a mechanical late base merge under `doc-audit-gap=auto`** -- Update `skills/review-and-prep.md`, `skills/references/review-and-prep/conditional-post-audit-reuse.md`, `conditional-post-audit-reaudit.md`, `src/review-state/render.ts` and `docs/workflow-handoffs.md` so a mechanical late base merge with unchanged PR delta and no SPEC paths reuses the accepted documentation audit and records the named risk in the receipt while preserving today's guard for every other base change, with fixture tests in `tests/handoff-contract.test.ts`, `tests/review-state.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`. _~100 lines incl. tests._ (M)
- **Cover H-A duplicate verification headers (`wi-d363bd`)** -- Add duplicate top-level and repeated indented Verification-heading fixtures in `tests/handoff-contract.test.ts` asserting malformed with null targets (`[review:files=tests/handoff-contract.test.ts]`, PR #322). _~20 lines._ (S)
- **Cover H-A targets with no targeted checks run (`wi-697149`)** -- Add a fixture case in `tests/fixtures/handoffs/cases.json` and `tests/handoff-contract.test.ts` with `Ran: none` alongside populated `Could not verify:` entries (`[review:files=tests/handoff-contract.test.ts|tests/fixtures/handoffs/cases.json]`, PR #322). _~20 lines._ (S)
- **Cover H-A pending checks beside populated verification (`wi-e3e13e`)** -- Assert in `tests/handoff-contract.test.ts` and `tests/fixtures/handoffs/cases.json` that the filled fixture's pending item stays independent of verification entries (`[review:files=tests/handoff-contract.test.ts|tests/fixtures/handoffs/cases.json]`, PR #322). _~20 lines._ (S)

##### Track 108B: Run the skill clean-up pilot on /ship-and-land
_1 task . ~60 LOC . low risk_
_id: wi-76928e_
**Outcome:** The owner gets a triaged list of `/ship-and-land` contradictions, misleading instructions, duplicated or drifted rules and wording locks, checked against run evidence on disk, so the diet Tracks that follow free byte budget on the skill every code PR runs.
**Supports:** [SPEC](SPEC.md) O6 (bounded, measured stage effort) and O3. The first repeat of the `/review-and-prep` pilot (2026-11-15) the Future entry ordered, promoted on the developer's word (2026-11-29).
**Done when:** (1) One scoped `/full-review` of `skills/ship-and-land.md`, the documents it cites and its drift-lock tests ran with the reviewer, hygiene and consistency-auditor agents briefed as in the pilot (contradictions and instructions that misled workers; duplicated or drifted rules and size; contract locks versus wording locks), and every conclusion was checked against run evidence on disk. (2) Findings were filtered by concrete cost under SPEC, the owner triaged the clusters, and the approved clusters are filed as intake records for the next regeneration with their source and target impact. (3) The PR body states the `/review-and-prep` pilot's measured result (Tracks 83A–88A, Track 86A's and 94F's records in `docs/acceptance/review-run-state.md`) that this repeat relies on; no skill file changes in this Track.
_touches: docs/TODOS.md_
**Scheduling:** Efficiency, not 1.0-only. Ready now: it reads `skills/ship-and-land.md` and its suites and writes only intake, so it shares no file with another Track. Context relayed by an external orchestrator's manager (2026-11-29): Tracks 107A and 108A both hit skill byte budgets this week, which forced each plan to widen its `_touches:`. `/ship-and-land` goes first as the Future entry ordered (it runs on every code PR, and about 80 of its sentences are locked from the `/review-and-prep` suite, so the two diets share lock work). The pilot's revisit trigger (Tracks 83A–86A merged and measured) is met: all of Tracks 83A–88A have shipped and Track 86A recorded its decision. Never run two pilots at once. The remaining order (`/implement`, then `/roadmap`; `/pair-review` and `/full-review` last or only on failures) stays in Future as `wi-dd7a61`.
_Source: Future entry `wi-76928e` (the owner, 2026-11-15), promoted on the developer's word (verbatim, relayed by an external orchestrator's manager, 2026-11-29): "Let's add all 4 of them and run regen now". The `/review-and-prep` pilot's report is the state-root project directory's `full-review/` session record (2026-11-15)._
_read-first: skills/ship-and-land.md, tests/skill-protocols-ship-and-land.test.ts, docs/acceptance/review-run-state.md_
- **Scoped `/full-review` of `/ship-and-land` with owner triage** -- Run the pilot's method on `skills/ship-and-land.md` (about 780k tokens), with the shared lock work against `tests/skill-protocols-review-and-prep.test.ts` in scope, and file the approved clusters. _~60 lines._ (L)

##### Track 108C: Select tests from uncommitted changes
_2 tasks . ~150 LOC incl. tests . medium risk_
_id: wi-d30894_
**Outcome:** An implementer can run a fast diff-selected test check on uncommitted edits before review, instead of `bun run test` ignoring the edits or falling back to the full suite.
**Supports:** [SPEC](SPEC.md) O6 (bounded stage effort). Promoted from Future on the developer's word (2026-11-29).
**Done when:** (1) A caller can ask `bun run test` to select from staged, unstaged and untracked paths as well as `base...HEAD`; with no request, today's committed-diff default is unchanged. (2) Every safety fallback (empty diff, missing base, global touchfile hit, non-empty diff selecting zero tests) still forces a full run under the new mode, and the selection report names the mode. (3) `tests/touchfiles.test.ts` covers the mode and its fallbacks, and `CLAUDE.md`'s Testing section documents it. (4) The placed recorded test gap `wi-0551d6` is checked: each of the six `CLAUDE.md` working-rule scenarios is re-verified and exercised against an observable outcome where one exists, or recorded in the PR as having none.
_touches: tests/helpers/touchfiles.ts, scripts/select-tests.ts, tests/touchfiles.test.ts, CLAUDE.md, tests/claude-md-rules.test.ts (new)_
**Scheduling:** Efficiency, not 1.0-only. Ready now; it shares `tests/helpers/touchfiles.ts` only with Track 114A, which already follows it through its prerequisite chain. `tests/helpers/touchfiles.ts` is a global touchfile, so this Track's own PR runs the full suite. A fast selection lets an implement-stage check run before review, where today this project records no fast check. Verified at `862f95a`: `tests/helpers/touchfiles.ts` lists changed paths with `git diff --name-status <base>...HEAD`, so uncommitted edits are invisible to selection and an empty committed diff forces a full run. Carries recorded test gap `wi-0551d6` on `CLAUDE.md` (session weight 3, which fits the size cap its trigger requires); its test file name is the plan's choice, `tests/claude-md-rules.test.ts` being the proposal.
_Source: Future entry `wi-d30894` (maintainer observation, 2026-10-26; Effort S, P3), promoted on the developer's word (verbatim, relayed by an external orchestrator's manager, 2026-11-29): "Let's add all 4 of them and run regen now". Also carries Future recorded test gap `wi-0551d6` `[review:files=CLAUDE.md]` (Track 65D review)._
_read-first: tests/helpers/touchfiles.ts, scripts/select-tests.ts, tests/touchfiles.test.ts_
- **Uncommitted-change selection mode** -- Add the opt-in mode to `tests/helpers/touchfiles.ts` and `scripts/select-tests.ts`, keep every fallback, report the mode, and document it in `CLAUDE.md`. _~120 lines incl. tests._ (M)
- **Check the recorded CLAUDE.md working-rule scenarios (`wi-0551d6`)** -- Re-verify the six rules Track 65D added (priority reporting, the README-only handoff, the judgment/mechanics boundary, the storage rule, timeout diagnosis and near-full pregate selection) and exercise each against an observable outcome where one exists, since string-presence tests would only mirror the prose (`[review:files=CLAUDE.md]`). _~30 lines._ (S)



## Current Plan

_tombstone: 17, 19, 20, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 47, 48, 49, 50, 51, 52, 57, 58, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 100, 101, 102, 104, 105, 106, 107_

### Group 109: Route review skills' intake filing through bin/todo-file ∥ record advisory-only narrowed pregates

_Depends on: Group 108_

**This group delivers:** Single-owner intake filing across `/review-and-prep`, `/pair-review` and `/full-review` through `bin/todo-file`, so those skills drop their duplicated inline entry templates (Track 109A); and recorded run state for a narrowed pregate whose preflight passed with only advisory findings, instead of an inline receipt fallback (Track 109B).

##### Track 109A: Route /review-and-prep, /pair-review and /full-review intake filing through bin/todo-file
_1 task . ~100 LOC incl. tests . medium risk_
_id: wi-3a82ed_
**Outcome:** `/review-and-prep`, `/pair-review` and `/full-review` file every TODO or intake entry through `bin/todo-file` with explicit provenance instead of carrying their own inline template copies (with an optional planner's call for a thin user-invocable `/file-todo` skill over the helper).
**Supports:** [SPEC](SPEC.md) O2/O3 planning and review contracts. Fixes an encountered defect (split 3 of 3 from the TODO-filer provenance card under Track 101B).
**Done when:** (1) `/review-and-prep`, `/pair-review` and `/full-review` (and their intake-writing references) file entries through `bin/todo-file` instead of inline template copies, passing the developer's words when the developer explicitly deferred the item and recording `Filed by: worker` otherwise, while keeping `test-gaps=record` working as today. (2) Optional, planner's call: add a thin user-invocable `/file-todo` skill over the helper (registered in `setup` and `tests/helpers/expected-setup-skills.ts`) for managers and hand runs, or explicitly decline it in the plan. (3) Protocol tests across the updated skills stay green and skill budgets and reference digests stay valid.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-repair-and-gaps.md, skills/pair-review.md, skills/references/pair-review/conditional-triage-and-queue.md, skills/full-review.md, setup, tests/helpers/expected-setup-skills.ts, tests/skill-protocols-review-and-prep.test.ts, tests/skill-protocols-pair-review.test.ts, tests/skill-protocols-full-review.test.ts, tests/skill-protocols.test.ts_
_blocked-by: wi-19e153, wi-2633cf, wi-0e205d_
**Scheduling:** Operational defect fix, not 1.0-only qualification. Split 3 of 3 from `track-todo-filer-provenance.md` under Track 101B (existing code paths split). Its prerequisites Track 105C (`wi-19e153`, the `bin/todo-file` helper, `v0.128.0`) and Track 105A (`wi-2633cf`, which shared the three skill files and `setup`, `v0.127.0`) have shipped. Its one open edge is a same-code edge on in-flight Track 108A (`wi-0e205d`, shared files `skills/review-and-prep.md` and `tests/skill-protocols-review-and-prep.test.ts`), which also honors the card's scheduling note to rank after the review-efficiency chain. Disjoint from Track 109B (`wi-66cede`), so both run in parallel once 108A lands. Kept as one mechanical caller-adoption task across the three skills rather than splitting per skill because it is a uniform template-to-helper swap (~100 LOC total). Rechecked 2026-11-29 at `ea94f63`: no skill or skill reference calls `bin/todo-file` yet.
_Source: developer-approved card (`track-todo-filer-provenance.md`), criteria 2 and optional criterion 6, from an external orchestrator's manager, store messages `bd38bdb1`, `6caf1123` and `276b3ed4` (2026-11-26). The developer (verbatim), 2026-11-26: "roadmap should only do that for “auto-filed” todos, eg if I explicitly say we want to do it, it shouldn’t be killed by mechanical rules. But if it’s generated in a review step by a worker, than the mechanical rules apply." Carded on the developer's word, 2026-11-26 ("Latter then former")._
_read-first: bin/todo-file, docs/source-tag-contract.md (CLI bin/todo-file), skills/review-and-prep.md, skills/references/review-and-prep/conditional-repair-and-gaps.md, skills/pair-review.md, skills/references/pair-review/conditional-triage-and-queue.md, skills/full-review.md_
- **Wire `/review-and-prep`, `/pair-review` and `/full-review` to file entries through `bin/todo-file`** -- Replace inline intake-entry templates in `skills/review-and-prep.md`, `skills/references/review-and-prep/conditional-repair-and-gaps.md`, `skills/pair-review.md`, `skills/references/pair-review/conditional-triage-and-queue.md` and `skills/full-review.md` with `bin/todo-file` calls passing provenance (plus the optional planner's call for `/file-todo` in `setup` and `tests/helpers/expected-setup-skills.ts`), and update the skill-protocol tests while keeping skill budgets and reference digests valid. _~100 lines incl. tests._ (M)

##### Track 109B: Record a narrowed pregate whose preflight passed with only advisory findings
_2 tasks . ~110 LOC incl. tests . medium risk_
_id: wi-66cede_
**Outcome:** When the pregate preflight's raw verdict is `warn` only because of advisory findings (such as the hostname advisory in PR #331's review) and its wrapper verdict passes, `bin/review-state` records the narrowed pregate gate instead of refusing it. `/review-and-prep` then keeps its recorded run state and workflow metrics, and the reviewer no longer writes both verdicts into the receipt by hand.
**Supports:** [SPEC](SPEC.md) O3 (default recorded review workflow) and O6.1 (workflow metrics). Fixes a manifested defect observed in PR #331's review (2026-11-28).
**Done when:** (1) `src/review-state/build.ts` records `record gate --name pregate --result narrowed` when the raw verdict is `warn` and the producer's own record shows only advisory findings, credited from an exact producer token or schema and never from free-form prose, while a `warn` carrying any non-advisory finding, a failing wrapper verdict or a missing skipped lane still refuses as today. (2) `docs/review-run-state-calls.md` documents the accepted verdict combinations and the refusal. (3) Regression fixtures in `tests/review-state.test.ts` replay PR #331's `warn`/`pass` combination and the still-refused cases, and the placed recorded test gap `wi-c9f52e` has a passing test.
_touches: src/review-state/build.ts, docs/review-run-state-calls.md, tests/review-state.test.ts_
_blocked-by: wi-0e205d_
**Scheduling:** Manifested operational defect, not 1.0-only qualification. Same-code edge on in-flight Track 108A (`wi-0e205d`, shared file `tests/review-state.test.ts`), so it launches when 108A lands; disjoint from Track 109A (`wi-3a82ed`), so both run in parallel. Crediting a `warn` verdict changes a review gate's credit decision, so it is planned at novel tier under the 2026-11-20 review-gate credit rule. One fix task plus one placed recorded test gap (session weight 3), kept separate from Track 106A's shipped hardening because it is a newly observed refusal class. The qualification Tracks' priority edges on this Track also let their real reviews run on the fixed helper.
_Source: intake `wi-66cede` `[review:severity=necessary,files=src/review-state/build.ts|tests/review-state.test.ts]` (Filed by: worker, 2026-11-28, from the PR #331 reviewer's observation relayed by an external orchestrator's manager; PR #331's receipt records `pregate: warn; wrapper: pass; policy: base`). Verified at `ea94f63`: `src/review-state/build.ts` `record gate` accepts only raw and wrapper verdicts `pass` or `passed` for `--result narrowed` and otherwise fails `narrowed-requires-pass-verdicts-and-skipped-lane`. Also carries recorded test gap `wi-c9f52e` `[review:files=src/review-state/build.ts|tests/review-state.test.ts]` (PR #328, Track 106A)._
_read-first: src/review-state/build.ts, src/review-state/state.ts, docs/review-run-state-calls.md, skills/references/review-and-prep/conditional-pregate-narrowing.md_
- **Record an advisory-only `warn` preflight as a narrowed pregate** -- Accept a raw `warn` verdict whose producer record shows only advisory findings, alongside a passing wrapper verdict and at least one skipped lane, in `src/review-state/build.ts`; keep every other combination refused; document the combinations in `docs/review-run-state-calls.md`; add replay fixtures in `tests/review-state.test.ts`. _~90 lines incl. tests._ (M)
- **Cover alternate passing spellings (`wi-c9f52e`)** -- Extend C24 in `tests/review-state.test.ts` with raw `PASSED` and wrapper `PASS` and confirm the gate records and preserves the supplied evidence text (`[review:files=src/review-state/build.ts|tests/review-state.test.ts]`, PR #328). _~20 lines._ (S)

### Group 110: Scope later review cycles to the open findings

_Depends on: Group 108, Group 109_

**This group delivers:** An opt-in review policy under which later cycles and continuations review only the repair delta and the findings still open by stable key, with suppression that never hides a changed defect (Track 113A).

##### Track 110A: Scope later review cycles to the open findings and the repair delta
_4 tasks . ~280 LOC incl. tests . high risk_
_id: wi-50bc07_
**Outcome:** A caller who opts in can have `/review-and-prep`'s later review cycles and continuations review only the repair delta plus the findings still open by their stable `fk1:` key, so repeated whole-branch sweeps stop re-reviewing settled code, while a changed defect is still raised again.
**Supports:** [SPEC](SPEC.md) O6 and the optimization evidence rules (P1) and O4.4. The unshipped behavior half of the owner-approved card (2026-11-07, "sure"), promoted on the developer's word (2026-11-29, "Let's add all 4 of them and run regen now").
**Done when:** (1) An opt-in `review-and-prep-policy/v1` value scopes a later cycle or continuation to the repair delta plus the open findings by `fk1:` key, with its interaction with the cycle cap, `continuation=repair-only` and `in-cap=delta` documented in `docs/workflow-handoffs.md`; the default, every gate and the stop conditions stay unchanged, and the delta-default decision stays with its Future entry. (2) A finding the review rejected stays suppressed only while its key and the cited code are unchanged; a key the helper could not compute (`unkeyed`, null `finding_key`) never suppresses, and a regression test proves a changed defect at a moved or edited anchor is raised again. (3) If suppression needs a dismissal setter (model or owner) the records lack, it is added as a readable new record version, documented in `docs/workflow-metrics.schema.json` and `docs/telemetry.md`, or the plan records why the existing `adjudication` field suffices. (4) The two placed recorded test gaps `wi-26212c` and `wi-5baf74` have passing tests. (5) Skill budgets and reference digests stay valid.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-finding-identity.md, skills/references/review-and-prep/conditional-cycle-cap.md, src/review-state/finding-cycles.ts, docs/workflow-handoffs.md, tests/handoff-contract.test.ts, tests/fixtures/handoffs/cases.json, tests/review-state.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-0e205d, wi-66cede, wi-3a82ed_
**Scheduling:** Efficiency (review time), not 1.0-only. Same-code edges on in-flight Track 108A (`wi-0e205d`; shared files `skills/review-and-prep.md`, `docs/workflow-handoffs.md`, `tests/handoff-contract.test.ts`, `tests/fixtures/handoffs/cases.json`, `tests/review-state.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`), Track 109A (`wi-3a82ed`; `skills/review-and-prep.md`, `tests/skill-protocols-review-and-prep.test.ts`) and Track 109B (`wi-66cede`; `tests/review-state.test.ts`). Changing which findings a later cycle reviews or suppresses changes a review gate's credit decision, so it is planned at novel tier under the 2026-11-20 review-gate credit rule, and the card's rule holds: suppression keyed on an unstable identity must not hide regressions. Kept whole as a 2-task card under Track 101B's same-files exception: both tasks edit the same skill, references and suites, and one PR keeps the scoping and its regression guard together. Verified at `862f95a`: `src/review-state/finding-identity.ts` computes anchor-based `fk1:` keys, continuations carry them (`v0.125.0`), workflow metrics export `finding_key` (`v0.129.0`, Track 105B), and findings already carry `adjudication` (`accepted`, `rejected`, `deferred`, `duplicate`, `unclassified`) and `resolution` (`open`, `fixed`, `unknown`); no policy value scopes a later cycle to the open findings and nothing suppresses by key. The shipped records half is not re-carded. Carries two recorded test gaps on `src/review-state/finding-cycles.ts` (`wi-26212c`, `wi-5baf74`) within `max_tasks_per_track=5` and `max_session_weight=6` (session weight 6); the carried-key import gap bears directly on reading open keys after a continuation.
_Source: Future entry `wi-50bc07` (owner-approved card, 2026-11-07, "sure"; moved to Future 2026-11-08, "A but keep 72c and 78a for 1.0"), promoted on the developer's word (verbatim, relayed by an external orchestrator's manager, 2026-11-29): "Let's add all 4 of them and run regen now". Also carries Future recorded test gaps `wi-26212c` and `wi-5baf74` `[review:files=src/review-state/finding-cycles.ts]` (PR #320, Track 102A)._
_read-first: src/review-state/finding-identity.ts, src/review-state/finding-cycles.ts, skills/references/review-and-prep/conditional-finding-identity.md, skills/references/review-and-prep/conditional-cycle-cap.md, docs/workflow-handoffs.md_
- **Opt-in open-finding scope for later cycles** -- Add the policy value and its scoping rule to `skills/review-and-prep.md` and its finding-identity and cycle-cap references, reading open keys from `src/review-state/finding-cycles.ts`, with handoff fixtures in `tests/handoff-contract.test.ts` and `tests/fixtures/handoffs/cases.json`. _~130 lines incl. tests._ (M)
- **Suppression only on an unchanged key and cited code** -- Suppress a rejected finding only while its `fk1:` key and cited code are unchanged, never on an unkeyed finding, with regression tests in `tests/review-state.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`. _~110 lines incl. tests._ (M)
- **Cover import of an incompletely observed stop (`wi-26212c`)** -- Import a verified stop holding both a keyed finding and an incomplete cycle and assert the known key still counts as carried, in `tests/review-state.test.ts` (`[review:files=src/review-state/finding-cycles.ts]`, PR #320). _~20 lines._ (S)
- **Cover missing and inapplicable required voices (`wi-5baf74`)** -- Build a closed pass with a missing required selection and one with a recorded not-applicable result and assert their partial and complete observation statuses, in `tests/review-state.test.ts` (`[review:files=src/review-state/finding-cycles.ts]`, PR #320). _~20 lines._ (S)

### Group 111: Move the pregate lane-map comparison into a tested helper

_Depends on: Group 108, Group 109, Group 110_

**This group delivers:** Head-policy pregate narrowing that gets its lane-map comparison from a tested `bin/review-state` subcommand instead of a copied script (Track 114A).

##### Track 111A: Move the pregate lane-map comparison into a tested review-state helper
_3 tasks . ~240 LOC incl. tests . high risk_
_id: wi-eef9cf_
**Outcome:** `/review-and-prep`'s head-policy pregate narrowing gets its lane-map comparison (head, merge-base and tip copies plus the lane listing) from a tested `bin/review-state` subcommand instead of a Bun script the agent copies verbatim out of a reference file, so the credit decision runs code the suite covers.
**Supports:** [SPEC](SPEC.md) O3 review contracts and O6. A recorded follow-up of Track 107A (PR #331, `v0.131.0`), whose plan declined a `bin/review-state` subcommand as outside its `_touches:`; carded on the developer's word (2026-11-29).
**Done when:** (1) A `bin/review-state` subcommand takes `--head`, `--merge-base`, `--tip` and `--lanes` files and returns the same JSON, including every `cause`, the fenced script in `skills/references/review-and-prep/conditional-pregate-narrowing.md` returns today, with fixture parity tests over each decline cause and an absent or invalid copy. (2) The reference calls the subcommand instead of carrying the script, and the receipt and evidence it saves are unchanged except for the script copy. (3) The call is documented in `docs/review-run-state-calls.md`, and skill budgets and reference digests stay valid. (4) The two placed recorded test gaps `wi-47dd61` and `wi-9d133f` have passing tests.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-pregate-narrowing.md, src/review-state/cli.ts, src/review-state/lane-map.ts (new), docs/review-run-state-calls.md, tests/review-state.test.ts, tests/handoff-contract.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-09020e, wi-0e205d, wi-50bc07_
**Scheduling:** Efficiency and gate hardening, not 1.0-only. Planned after Track 108A merges, per the developer's request; same-code edge on Track 110A (`wi-50bc07`; shared files `skills/review-and-prep.md`, `tests/handoff-contract.test.ts`, `tests/review-state.test.ts`, `tests/skill-protocols-review-and-prep.test.ts`). A review gate's credit decision is a trust boundary, so each helper is its own PR at novel tier (project practice, 2026-11-20); this card and Track 112A are the two concerns. Its edge on Track 107A (`wi-09020e`, `v0.131.0`) is satisfied. Verified at `862f95a`: `skills/references/review-and-prep/conditional-pregate-narrowing.md` has the agent save "the script below copied verbatim" and run it with `bun --no-env-file --no-install --config=/dev/null`, and `src/review-state/cli.ts` has no lane-map subcommand. Carries two recorded test gaps on the same reference and suite (`wi-47dd61`, `wi-9d133f`) within `max_tasks_per_track=5` and `max_session_weight=6` (session weight 6).
_Source: Track 107A's plan follow-up (PR #331: the lane-map comparison shipped as a fenced Bun script; its plan declined a `bin/review-state` subcommand as outside `_touches:`), relayed by an external orchestrator's manager and carded on the developer's word (verbatim, relayed by an external orchestrator's manager, 2026-11-29): "Let's add all 4 of them and run regen now". Also carries Future recorded test gaps `wi-47dd61` and `wi-9d133f` `[review:files=skills/references/review-and-prep/conditional-pregate-narrowing.md|tests/skill-protocols-review-and-prep.test.ts]` (Track 107A coverage audit, 2026-11-28)._
_read-first: skills/references/review-and-prep/conditional-pregate-narrowing.md, src/review-state/cli.ts, docs/review-run-state-calls.md_
- **Lane-map comparison subcommand** -- Port the fenced script from `conditional-pregate-narrowing.md` into `src/review-state/lane-map.ts` behind `src/review-state/cli.ts`, replace the script in the reference with the call, document it, and add parity fixtures. _~200 lines incl. tests._ (L)
- **Cover ignored platform jobs in the head-policy comparison (`wi-47dd61`)** -- Add matrix cases where an added test matches a manual or a non-testing platform job and the comparison accepts the addition, in `tests/skill-protocols-review-and-prep.test.ts` (`[review:files=skills/references/review-and-prep/conditional-pregate-narrowing.md|tests/skill-protocols-review-and-prep.test.ts]`, Track 107A). _~20 lines._ (S)
- **Cover a filtered external pass that omits sentinel-expanded tests (`wi-9d133f`)** -- Resume a synthetic frozen candidate with a passing attestation for only its sentinel and assert the ordinary pregate runs and the receipt has no skipped-lane rows, in `tests/skill-protocols-review-and-prep.test.ts` (same tag, Track 107A). _~20 lines._ (S)

### Group 112: Move the mechanical-merge named-risk check into a tested helper

_Depends on: Group 108, Group 109, Group 110, Group 111_

**This group delivers:** A tested helper that decides whether a late base merge is mechanical for `doc-audit-gap=auto` reuse, failing closed, instead of agent-executed prose (Track 112A).

##### Track 112A: Move the mechanical-merge named-risk check into a tested review-state helper
_1 task . ~220 LOC incl. tests . high risk_
_id: wi-95c2e5_
**Outcome:** Under `doc-audit-gap=auto`, whether a late base merge counts as mechanical (merge-base counting, the pinned before and after diffs, patch-id comparison and path ordering) is decided by a tested helper comparing normalized diffs instead of agent-executed prose, closing the fail-open gap Track 108A's plan names.
**Supports:** [SPEC](SPEC.md) O3 review contracts and O6. A recorded follow-up of Track 108A (`wi-0e205d`); carded on the developer's word (2026-11-29).
**Done when:** (1) A `bin/review-state` subcommand computes the **Mechanical merge named risk** inputs that Track 108A's `skills/references/review-and-prep/conditional-post-audit-classification.md` writes as prose (merge-base, `before.diff`, `after.diff`, `patch-id-before`, `patch-id-after`, `merge-local-paths`, failed guard legs in overlap, forward, reverse order) and returns the `Doc-audit named risk:` fields, failing closed on any missing or unreadable input. (2) Fixture tests cover a qualifying mechanical merge, an unequal patch ID, a SPEC path and each failed leg. (3) The reference calls the helper, the receipt line is unchanged, `docs/workflow-handoffs.md` names the helper, and skill budgets and reference digests stay valid.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-post-audit-classification.md, src/review-state/cli.ts, src/review-state/merge-check.ts (new), docs/workflow-handoffs.md, tests/review-state.test.ts, tests/handoff-contract.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-0e205d, wi-eef9cf_
**Scheduling:** Efficiency and gate hardening, not 1.0-only. Planned after Track 108A merges (the prose it replaces arrives with 108A); same-code edge on Track 111A (`wi-eef9cf`; shared files `skills/review-and-prep.md`, `src/review-state/cli.ts`, `tests/handoff-contract.test.ts`, `tests/review-state.test.ts`, `tests/skill-protocols-review-and-prep.test.ts`). One PR per concern at novel tier (project practice, 2026-11-20). Verified on Track 108A's in-review branch: `conditional-post-audit-classification.md` gains a **Mechanical merge named risk receipt** walk naming `merge-base`, `before.diff`, `after.diff`, `patch-id-before`, `patch-id-after` and `merge-local-paths` and the overlap, forward, reverse leg order as agent-executed prose. Re-check `_touches:` against 108A's merged text before planning.
_Source: Track 108A's plan Risks section (a helper comparing normalized diffs would close a fail-open gap), relayed by an external orchestrator's manager and carded on the developer's word (verbatim, relayed by an external orchestrator's manager, 2026-11-29): "Let's add all 4 of them and run regen now"; the Risks text itself was not available in this workspace._
_read-first: skills/references/review-and-prep/conditional-post-audit-classification.md, skills/references/review-and-prep/conditional-post-audit-reuse.md, docs/workflow-handoffs.md_
- **Mechanical-merge check subcommand** -- Implement the check in `src/review-state/merge-check.ts` behind `src/review-state/cli.ts`, replace the prose walk in the reference with the call, and add fixtures. _~220 lines incl. tests._ (L)

### Group 113: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification

_Depends on: Group 108, Group 109, Group 110, Group 111, Group 112_

**This group delivers:** Purely 1.0 SPEC acceptance evidence, run in parallel after every efficiency and defect-repair Track lands: closure of the open U1–U3 install/upgrade qualification gaps on the shipped upstream-aligned upgrade flow (113A), the remaining real review records and non-Claude by-hand run-mode readbacks (113B), and real by-hand and orchestrated workflow evidence on the holds-first matrix, including the four rows the Track 93A spot check missed (113C).

##### Track 113A: Qualify install, upgrade and recovery on the owner's machines
_2 tasks . ~100 LOC . medium risk_
_id: wi-4732d3_
**Outcome:** The owner can install, onboard, upgrade and recover a working skill set on a fresh machine from the published instructions, with end-to-end evidence of loaded skill identity and a real legacy four-part upgrade through the default remote.
**Supports:** [SPEC](SPEC.md) O1 (all three criteria) and O5.2; the preserved published three-part upgrade obligation from Track 28A planning (2026-10-23), whose trigger was met by `v0.48.0`.
**Done when:** `docs/acceptance/install-upgrade.md` closes the three open checks left after PR #303 (`5da0ec8`) and PR #321 (`273dd1a`): (1) **U1** — authenticated onboarding and loaded skill identity verified on the exercised Claude Code and Codex profiles after install/upgrade; (2) **U2** — a real legacy four-part install (`v0.47.0.0`) upgraded through the default remote (`https://github.com/kbitz/gstack-extend.git`) following the Task 2 owner runbook, plus released-updater stable-channel qualification, with offered and installed commit/tag identity, v2/v4 reader compatibility, working recovery and unchanged user state (or an explicit recorded owner waiver); and (3) **U3** — disposition of open defects 7 (same-version `JUST_UPGRADED`) and 9 (duplicate `~/.local/bin` tip) and owner confirmation before O1 counts in `docs/PROGRESS.md`.
_touches: docs/acceptance/install-upgrade.md_
_blocked-by: Track 70A, Track 28A, wi-b9f147, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894_
**Status (2026-11-29):** Not done; gaps U1–U3 and released-updater qualification stay open. Track 105A shipped the upstream-aligned upgrade flow (PR #324, `a950216`, `v0.127.0`), and its PR body routes live host qualification of that flow here, naming this Track by its former label 106A. PR #303 (`5da0ec8`, merged 2026-11-23, docs-only, no release) created `docs/acceptance/install-upgrade.md` covering isolated scratch-HOME fresh install and onboarding (`v0.111.0`, `54fd6df`), the live `v0.112.2` (`39c2b0c`, PR #300) Bun prerequisite re-check, one-release upgrade preservation (`v0.110.1` → `v0.111.0`), per-file recovery and rollback/resume; PR #321 (`273dd1a`, `v0.124.0`, Track 102B) added a candidate-driven stable-channel upgrade check against the public remote while keeping released-updater qualification and U1–U3 open. On the developer's "SHIP WITH GAPS OPEN" decision (PR #303, touchpoint `1777c7d5`, bound to `51813798`), U1, U2 (Task 2 published legacy upgrade — open failure) and U3 (owner confirmation of O1) were deferred as PR #303 readiness gates and remain open acceptance obligations here.
**Scheduling:** Placed in the final qualification wave (Group 113) under the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last."; "I said the tracks that are purely qualification for 1.0 are last. If I have to test something for a track that otherwise does something useful, that's OK."): this Track changes no code or workflow efficiency and exists solely for SPEC O1/O5.2 acceptance evidence. Its technical edges on Track 70A (`v0.72.0`), Track 28A (`v0.47.0.0`) and Track 102B (`wi-b9f147`, `v0.124.0`) are satisfied; its edge on Track 105A (`wi-2633cf`, `v0.127.0`) is satisfied, so this qualification exercises the final upstream-aligned, stable-channel install/upgrade UX once; its edges on Track 106B (`wi-cf1ea6`, satisfied), Tracks 108B, 108C, 109A, 109B, 110A, 111A and 112A (`wi-76928e`, `wi-d30894`, `wi-3a82ed`, `wi-66cede`, `wi-50bc07`, `wi-eef9cf`, `wi-95c2e5`) are priority-ordering edges only (no shared files) keeping purely-1.0 qualification after all efficiency and defect-repair Tracks. Kept whole as a 2-task owner-acceptance documentation card under Track 101B's same-files exception (both tasks update `docs/acceptance/install-upgrade.md` during one owner install/upgrade qualification session). Candidate or `file://`-remote proof does not satisfy U2. Kept separate from 113B and 113C because their acceptance files are disjoint, so all three run in parallel.
_read-first: docs/acceptance/install-upgrade.md, docs/installation.md, docs/acceptance/release-compatibility.md_
- **Close U1 authenticated onboarding and loaded-skill identity** -- Run a first skill invocation in authenticated Claude Code and Codex sessions after install/upgrade and record loaded revision parity and any open gaps. _~35 lines._ (S)
- **Close U2 published legacy four-part upgrade and U3 owner confirmation** -- Run the Task 2 owner runbook in `docs/acceptance/install-upgrade.md` against the default remote (or record an explicit owner waiver), disposition open defects 7 and 9, and capture owner O1 confirmation for PROGRESS. _~65 lines._ (M)

##### Track 113B: Record the owner's remaining real review runs and by-hand run-mode readbacks
_3 tasks . ~120 LOC . low risk_
_id: wi-8b4a30_
**Outcome:** The owner can see from dated records that a by-hand review with no caller lines still runs as before, that the attacker parts run with per-part models when an orchestrator delegates them, that tools-mode delegation works on an installed release, and that a stage run by hand in Codex, Muse, Grok Build or Antigravity reads back with the run mode the shared rule promises.
**Supports:** [SPEC](SPEC.md) O6 and P1, O6.1, O3.3 (the by-hand driver's evidence) and O4.4. The remainder of the earlier Track 80D (PR #256, `v0.94.2`), which left attacker-parts PM1 and PM2 and tools-mode PM1 pending; the open acceptance of Track 72B (PR #221) and the post-release PM1 of the owner-approved tools-mode plan (PR #229); and the post-merge by-hand readbacks left pending by Track 90B (PR #283; Cursor discharged on 2026-11-21), Track 94J (PR #305, `v0.115.0`, qualifying Grok Build as `user-directed`/`terminal-session`) and Track 95B (PR #308, `v0.116.0`, qualifying Antigravity as `user-directed`/`terminal-session`).
**Done when:** (1) `docs/acceptance/attacker-parts.md` records PM1 (one real by-hand `/review-and-prep` with no `Review policy:` or `Review delegates:` line, read back as unchanged, with its invocation and receipt retained) and PM2 (one orchestrated run with `delegate=adversarial,red-team` mapping the two parts to different providers or models, with its `Delegated part:` lines, v3 attempts, `found_by` labels and any fallbacks), each with date, revision, host and harness versions and PR. (2) `docs/acceptance/delegate-tools-mode.md` records its PM1 installed paired run and names the exact reviewed content its earlier dry-run evidence covers. (3) Each pending non-Claude row in `docs/acceptance/hand-use-telemetry.md`'s "Pending post-merge by-hand readbacks" (Codex, Muse, Grok Build — updated from its pre-94J `harness-unqualified` expectation to `user-directed`/`terminal-session` per Track 94J — plus Antigravity per Track 95B; the Cursor row stays discharged with "Cursor support dropped 2026-11-21") is run by hand and read back through `gstack-extend-telemetry report --by-host` and the ledger's `agent`, `run_mode` and `run_mode_source`, or stays pending with the reason. (4) A failed, unavailable or wrongly read-back run stays recorded as open, never as passed, and a wrong read-back is filed as a defect.
_touches: docs/acceptance/attacker-parts.md, docs/acceptance/delegate-tools-mode.md, docs/acceptance/hand-use-telemetry.md_
_blocked-by: Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894_
**Scheduling:** Placed in the final qualification wave (Group 113) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely to close SPEC O6.1/O3.3/O4.4 acceptance records. Its edges on Track 105A (`wi-2633cf`) and Track 106B (`wi-cf1ea6`) are satisfied; its edges on Tracks 108B, 108C, 109A, 109B, 110A, 111A and 112A (`wi-76928e`, `wi-d30894`, `wi-3a82ed`, `wi-66cede`, `wi-50bc07`, `wi-eef9cf`, `wi-95c2e5`) are priority-ordering edges only (no shared files), and 109B also keeps this Track's real `/review-and-prep` runs in recorded run state; its technical edges on Track 94J (`v0.115.0`, PR #305) and Track 95B (`v0.116.0`, PR #308, item `d574f7e2`) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B (purely documentation evidence records, not changes to existing code paths). It gates no other Track. PM2 already has partial observations (PRs #250 and #253 and a consumer repository's review) and waits only on harness CLI version provenance, which the run's operator can record from the harness at run time; tools-mode PM1 waits on the orchestrator's paired tools-mode run, requested on 2026-11-15. By-hand runs recorded here can also supply rows harvested by Track 113C (`wi-9d6cf2`), and keeping 113B separate from 113A and 113C lets all three disjoint acceptance Tracks run in parallel.
_Source: PR #256's receipt (2026-11-15: "attacker PM1/PM2 and paired tools-mode qualification remain pending"); `docs/acceptance/attacker-parts.md` and `docs/acceptance/delegate-tools-mode.md` (PM rows pending); PR #283's receipt ("post-merge hand-run readbacks PM1–PM4 in Codex, Muse, Grok and Cursor") and `docs/acceptance/hand-use-telemetry.md` (pending Codex, Muse and Grok rows; Cursor discharged 2026-11-21); PR #305's receipt ("Live by-hand readbacks are tracked in Track 94E"); and Track 95B (PR #308, item `d574f7e2`)._
_read-first: docs/delegated-review.md, docs/acceptance/hand-use-telemetry.md, docs/telemetry.md_
- **Attacker parts PM1 and PM2** -- Run and read back one by-hand review with no caller lines, and finish PM2's harness version provenance. _~50 lines._ (S)
- **Tools-mode PM1 and provenance** -- Record the installed paired run and name the content the dry-run record covers. _~40 lines._ (S)
- **By-hand run-mode readbacks** -- Run one stage by hand in each installed non-Claude harness (Codex, Muse, Grok Build, Antigravity) as its row describes and record the readback or the reason it stays pending. _~30 lines._ (S)

##### Track 113C: Qualify the workflow with two real drivers
_3 tasks . ~270 LOC . medium risk_
_id: wi-9d6cf2_
**Outcome:** The owner can carry real work through every stage both by hand and through a real external orchestrator, and the evidence shows what the documented contract actually supports.
**Supports:** [SPEC](SPEC.md) O3.3 and O4.5 (reshaped from the Paseo host Track by the owner, 2026-11-07: "72c ok").
**Done when:** A dated record names host, harness and versions for real runs by both drivers (the owner by hand, and one real external orchestrator), each run read back in telemetry with the correct run mode, covering, between them, a complete plan-to-authorized-release workflow, interrupted resume, manual-testing pause/resume, `/full-review` finish/restart, an explicit negative hold, an external-consumer handoff consumed from artifacts, a cross-session handoff and stale/partial/held handoffs; it counts operator interventions and keeps pending approvals or failures as holds; it includes the installed `/docs-ship` acceptance below; the matrix rows close the four gaps the Track 93A spot check missed (`WD-07` and `WD-08` strip trust markers from unattested prompts too; `DS-05` proves that no merge command ran; `WD-03` records a stage-run row for an interrupted first segment; `DS-08` reads back `model_source` beside `model`); no unexercised combination is claimed.
_touches: docs/acceptance/workflow-drivers.md_
_blocked-by: Track 70A, Track 72C, Track 71E, Track 74A, Track 76A, Track 75A, Track 26A, Track 23I, Track 23A, Track 26B, Track 65A, Track 66A, Track 66B, Track 72A, Track 79A, Track 80B, Track 87A, Track 89A, Track 90A, Track 91A, Track 90B, Track 91B, Track 92A, Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894_
**Status (2026-11-29):** Not done; holds stay open (unchanged since PR #291, `bbcdd0a`). PR #291 (`bbcdd0a`, merged 2026-11-22, documentation only, no release) added `docs/acceptance/workflow-drivers.md` as a holds-first matrix of 23 rows (14 `WD-*` and 9 `DS-*`; 0 pass, 23 hold at `8077fa2`), the runbooks for both drivers and seven post-92A telemetry observations. Criteria 1–2 still need the owner's real by-hand runs and one real external orchestrator's runs, each read back in telemetry; no row passes without its own live evidence on `producer_version >= 0.109.0`, and pending approvals or failures stay holds.
**Scheduling:** Placed in the final qualification wave (Group 113) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely for SPEC O3.3/O4.5 acceptance evidence. Its edges on Track 105A (`wi-2633cf`) and Track 106B (`wi-cf1ea6`) are satisfied; its edges on Tracks 108B, 108C, 109A, 109B, 110A, 111A and 112A (`wi-76928e`, `wi-d30894`, `wi-3a82ed`, `wi-66cede`, `wi-50bc07`, `wi-eef9cf`, `wi-95c2e5`) are priority-ordering edges only (no shared files), and 109B also keeps this Track's real `/review-and-prep` runs in recorded run state; all technical blockers through Track 95B (`v0.116.0`, PR #308) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B's same-files exception (all three tasks fill the same `docs/acceptance/workflow-drivers.md` matrix). **Report-only harvest available:** once installed, this Track's by-hand rows can be harvested from the developer's real by-hand runs across Claude, Codex, Muse, Grok Build and Antigravity as a report-only readback step, alongside orchestrated runs. The other developer-run record Tracks (113A, 113B) do not gate this one and run in parallel in Group 113; a run here can supply their rows, and this Track's real runs feed Track 114A (`wi-b1f0bd`). The external orchestrator may stop at a ready PR; a separate authorized run by hand proves landing. No consumer-repo edits, new spend, unattended release or acceptance-by-idle-status. The independently followed onboarding attempt moved to the public-release stage (Future).
_Source: PR #291's holds-first matrix (`bbcdd0a`); the Track 93A spot check's four `docs/acceptance/workflow-drivers.md` gaps (WD-07/WD-08 high, DS-05 high, WD-03 medium, DS-08 medium), relayed by an external orchestrator's manager on 2026-11-28 and folded into this card on the developer's run request._
- **Exercise both drivers** -- Run or harvest the matrix's rows (the record exists; this task fills it). Use real host-managed workspaces and approved accounts with the harnesses the owner uses for each stage; retain the bound PR and workspace, test stale/partial/held handoffs, confirm next-stage consumption from artifacts across sessions, include the host-attribution check deferred from Track 26A, and count operator interventions. _~200 documentation lines._ (L)
- **Include installed `/docs-ship` acceptance** -- Run a real docs-only PR through classification, a no-write classification hand-back, selected tests once, same-tree test-record reuse, final receipt hash, policy bump and `docs-ship/v1` without merging, and its interactive merge question; include one Sonnet-class run and one `/roadmap` handoff, and compare work/wait wall time with a recent docs PR shipped through the ordinary path. _~40 lines._ (S)
- **Close the Track 93A spot-check gaps in the matrix** -- Amend rows `WD-07` and `WD-08` (high: strip trust markers from unattested prompts as well as attested ones), `DS-05` (high: prove that no merge command ran, not only that the PR is unmerged), `WD-03` (medium: require the stage-run row an interrupted first segment writes) and `DS-08` (medium: read back `model_source` beside `model`) in `docs/acceptance/workflow-drivers.md`, and capture that evidence in the runs. _~30 lines._ (S)

### Group 114: 1.0 qualification — measured stage cost and optimization decisions

_Depends on: Group 113_

**This group delivers:** Expected cost per stage with an adopt, reject or insufficient-evidence decision for every candidate optimization and the opted-in policy records' after fields filled, completing the final 1.0 SPEC O6 acceptance evidence.

##### Track 114A: Measure each stage's cost and decide each optimization
_4 tasks . ~500 LOC incl. tests . medium risk_
_id: wi-b1f0bd_
**Outcome:** The owner can reproduce an offline report of each stage's measured cost (model work, tool/CI/human waits, reuse and rework), read a documented expected cost per stage, and see an adopt, reject or insufficient-evidence decision for every candidate optimization.
**Supports:** [SPEC](SPEC.md) O6.1–O6.3 (owner, 2026-11-07: P1 joins the 1.0 outcomes with this finish line, and this Track gains the expected stage cost).
**Done when:** A reproducible offline report from sanitized projections separates DOCS/FULL/release-only paths, diff/task size, repo/host, run mode, skill version, waits and fresh versus resumed runs, and reports sample size and missingness; fixtures cover each split. A documented expected cost per stage (wall time and model usage, with sample size and unknowns) is published. Each efficiency-program candidate, including first-cycle overlap (69A), fold, delegation, the docs-only selection and the review run-state redesign (E15, whose adopt decision is Track 86A's record and whose post-default `insufficient-evidence` remeasurement and bounded next measurement are Track 94F's record in `docs/acceptance/review-run-state.md` §5), has measured evidence or a named evidence gap and an adopt, reject or insufficient-evidence decision with its follow-up mapped to existing Future items. The after fields that opted-in review-policy records still hold as unknown are filled from real opted-in runs where they exist, or named as evidence gaps: `docs/acceptance/review-fix-policy.md` for Tracks 33A, 51A and 75A (including whether an installed agent judged 75A's shown evidence and post-audit change classes as the skill asks) and the three after wall times in `docs/acceptance/external-gate.md`. No review gate, model choice or default changes through the study itself.
_touches: scripts/workflow-efficiency-report.py (new), tests/workflow-efficiency-report.test.ts (new), tests/fixtures/workflow-efficiency/ (new), tests/helpers/touchfiles.ts, docs/acceptance/workflow-efficiency.md (new), docs/acceptance/review-fix-policy.md, docs/acceptance/external-gate.md_
_blocked-by: Track 67A, Track 52A, Track 77A, Track 75A, Track 75B, Track 86A, Track 94F, wi-9d6cf2_
**Scheduling:** Placed last (Group 114) under both the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last.") and its technical prerequisite on Track 113C (`wi-9d6cf2`): by design, this study changes no review gate, model choice or default itself — it delivers the SPEC O6.1–O6.3 offline cost report and formal adopt/reject/insufficient-evidence decisions from real runs supplied by Track 113C (and reads Tracks 86A and 94F instead of repeating them). Kept whole as one 4-task card under Track 101B's 0-to-1 and same-files exceptions (and the 2026-10-26 card-size rule): it stands up a greenfield offline report script, test and fixture set and reads the report the baseline builds. Its edge on Track 94F is satisfied (PR #299, `f6b4267`, docs-only: verdict `insufficient-evidence` with a bounded next measurement). Session weight 6. It shares `tests/helpers/touchfiles.ts` with Track 108C, which lands first through Track 113C's priority edges.
_Source: the Future entries "Fill the external-gate record's three "after" wall times from a real opted-in run", "Fill Track 51A's criterion-7 "after" count at the first opted-in run after a release" and "Fill Track 33A's "after" measurement and pair it with a run without the values"; PR #234's receipt (Track 75A: installed-agent judgment unmeasured, "after" unknown), 2026-11-10._
_read-first: docs/telemetry.md, docs/quota-ledger.md, docs/designs/review-independence.md, docs/acceptance/review-run-state.md_
- **Build a comparable baseline and expected stage costs** -- Produce the offline report and the per-stage expected cost from it; reuse eligible release-only receipts and preserve the first-installed-no-CI timing obligation and 15-minute target; report time to push and merge gate separately from human approval. Observational differences are not causal model comparisons. _~200 lines._ (M)
- **Assess the uncertain efficiency choices** -- Compare smaller models and lower effort for bounded drafting/extraction versus the main runner, including launch/context-transfer and parent-correction costs; investigate repeated plan extraction, evidence reads, long-suite reruns, section loading, parallel scheduling and each reviewer voice's unique accepted findings. Define corpus, quality bars, fixed budgets and stop rules before any model trial; offline analysis only, and any paid trial needs a separately approved pilot and spend bound. _~180 lines._ (M)
- **Publish decisions and follow-up ownership** -- Adopt/reject/insufficient-evidence per candidate with expected benefit, observed limitations and the smallest follow-up, mapped to existing Future items; an insufficient-evidence result names missing data and a bounded next measurement and never silently removes a review or acceptance gate. _~80 lines._ (S)
- **Fill the opted-in policy records' after fields** -- From the receipts and ledger records of real opted-in runs (PRs #233 and #234 already carry `test-gaps=record`; record which values each run carried), fill or name as gaps the after fields of the 33A, 51A and 75A sections and the external-gate record, pairing with runs without the values where the records ask. _~40 lines._ (S)


### Execution Map

A Track may start once every Track its `_blocked-by:` names has landed,
whatever its Group or document order; a Group's ← set is display and adds
no wait, and document order is priority, not a gate.

Group display adjacency (from the packer's DEPENDS output, bins 1–7 named Groups 108–114 — display only, not a launch gate):
```
- Group 108 ← {}
- Group 109 ← {108}
- Group 110 ← {108, 109}
- Group 111 ← {108, 109, 110}
- Group 112 ← {108, 109, 110, 111}
- Group 113 ← {108, 109, 110, 111, 112}
- Group 114 ← {113}
```

Track detail per group:
```
Group 108: Reuse accepted documentation audit ∥ /ship-and-land clean-up pilot ∥ uncommitted-change test selection (in progress)
  +-- Track 108A .......... ~M . 4 tasks   (in review; doc-audit-gap=auto reuse + 3 PR #322 gaps)
  +-- Track 108B .......... ~L . 1 task    (ready; scoped /full-review pilot on /ship-and-land, owner triage)
  +-- Track 108C .......... ~M . 2 tasks   (ready; opt-in uncommitted-change test selection + 1 gap)

Group 109: Route review skills' intake filing through bin/todo-file ∥ record advisory-only narrowed pregates
  +-- Track 109A .......... ~M . 1 task    (same-code edge on 108A; wire 3 skills + optional /file-todo)
  +-- Track 109B .......... ~M . 2 tasks   (same-code edge on 108A; advisory-only warn preflight + 1 gap)

Group 110: Scope later review cycles to the open findings
  +-- Track 110A .......... ~L . 4 tasks   (same-code edges on 108A, 109A, 109B; novel tier; + 2 gaps)

Group 111: Move the pregate lane-map comparison into a tested helper
  +-- Track 111A .......... ~L . 3 tasks   (same-code edge on 110A; after 108A; novel tier; + 2 gaps)

Group 112: Move the mechanical-merge named-risk check into a tested helper
  +-- Track 112A .......... ~L . 1 task    (same-code edge on 111A; after 108A; novel tier)

Group 113: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification
  +-- Track 113A .......... ~M . 2 tasks   (1.0-only; U1–U3 open; priority edges on 108B–112A)
  +-- Track 113B .......... ~S . 3 tasks   (1.0-only; remaining review runs + by-hand readbacks)
  +-- Track 113C .......... ~L . 3 tasks   (1.0-only; two-driver matrix + Track 93A spot-check gaps)

Group 114: 1.0 qualification — measured stage cost and optimization decisions
  +-- Track 114A .......... ~L . 4 tasks   (1.0-only; offline O6 cost study, follows 113C)
```

**7 Groups / 12 Tracks remaining**, 1 declared in progress (Track 108A).

Only owner-confirmed acceptance in PROGRESS can satisfy a stage/checkpoint.

## Future

Deferred: docs/roadmap-future.md (207 items)

## Shipped

History: docs/roadmap-shipped.md
