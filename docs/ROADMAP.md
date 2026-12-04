# Roadmap

Organized by lifecycle state: **In Progress**, **Current Plan**, **Future** and
**Shipped**. A Track is one PR/session. Each Track's `_blocked-by:` line is its
only launch order: a Track may start once every Track it names has landed. The
packer groups Tracks with disjoint file footprints into display batches; a
Group's `_Depends on:` line is display output and adds no wait. Explicit
`_blocked-by:` edges carry both technical prerequisites and the owner's priority
order, and each card's **Scheduling:** line says which is which. Every Current
Plan card carries an **Outcome:**, a **Problem:** line outside code fences, and
numbered **Acceptance:** criteria.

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

**Order.** The 2026-12-04 regeneration (after PR #366, `84e6cc9`, `v0.147.0`)
ran on the developer's decision (verbatim, 2026-12-04: "Full review would come
first, go ahead. I'll review results in the am and then we can do the roadmap
regen"), following PR #366's triaged `/full-review` intake (developer,
2026-12-04: "Your recs are fine"). The developer's standing priority rules
(verbatim) continue to govern ordering: "Anything purely for 1.0 spec reqs and
no other benefit should be last." and "I said the tracks that are purely
qualification for 1.0 are last. If I have to test something for a track that
otherwise does something useful, that's OK." About the qualification Tracks the
developer added (verbatim): "110a - 110c are super onerous on me, they require
tons of work on my part. And they aren't that important, that's why they're
last." Under those rules:
- **In Progress** is empty (no declared active pins; Track 116B was already
  recorded in `v0.142.1`, and this regeneration records Tracks 117A in
  `v0.142.2`, 116C in `v0.142.3`, 116D in `v0.143.0`, and the five shipped
  Group 118 mirror-mode splits 118A-1a through 118A-1f in `v0.144.0`–`v0.147.0`
  as canonical shipped Tracks 118A–118E).
- **Groups 119–123** hold the remaining plan-backend chain requested by an
  external orchestrator (consumer request E6; later work beyond SPEC's 1.0
  target, not a 1.0 gate) alongside parallel defect/contract repairs from PR
  #366's `/full-review` intake that add zero serial wait ahead of mirror-mode
  apply:
  - **Group 119** starts the `roadmap-gh` contract, auth-env and state-root
    hardening Track (`119A`, `wi-b79cf8`, approved "as a small Track ahead of
    Track 118A-1b") in parallel with five disjoint repairs from PR #366
    (`119B` `review-state` boundary hardening, `119C` Python telemetry/metrics
    `GIT_*` isolation, `119D` `roadmap-audit --scan-state` parser fix, `119E`
    broken `docs/installation.md` links, and `119F` `skill-budgets.ts` type
    import).
  - **Group 120** runs the `roadmap-gh` apply executor (`120A`, `wi-c389fe`,
    Track 118A-1b, waiting only on `119A` and shipped `118E`/118A-1f, followed
    post-merge by the `LIVE1` live smoke test) in parallel with TypeScript
    `GIT_*` env isolation across six remaining helpers (`120B`, `wi-5c4fbb`).
  - **Group 121** runs the `/roadmap` mirror-mode branch (`121A`, `wi-988ba3`,
    Track 118A-2, starting after `120A` and `LIVE1`) in parallel with
    `docs/compatibility.md` workflow-metrics updates (`121B`, `wi-122b29`) and
    `findPersonalIdentifiers` scrubber unification (`121C`, `wi-bebaca`).
  - **Group 122** (`122A`, `wi-5d4338`, formerly Track 119A) delivers
    GitHub-canonical mode and intake, and **Group 123** (`123A`, `wi-0dbe76`,
    formerly Track 120A) delivers two-way migration with the round-trip gate.
- **Groups 124 and 125** keep the four purely-1.0-qualification Tracks last.
  Their waits on every efficiency, defect-repair and plan-backend Track (now
  shipped through `v0.147.0`, plus remaining Groups 119–123) are explicit
  priority-ordering edges written on their own cards (no shared files). Because
  those edges put the qualification Tracks after the plan-backend Tracks, the
  plan-backend work delays 1.0 qualification in practice; dropping the
  remaining plan-backend edges from 124A–124C is the developer's call and would
  let qualification run beside them. 124A, 124B and 124C then run in parallel;
  125A follows 124C, whose real runs it measures.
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

**Labels.** The 2026-12-04 regeneration verifies Track 116B (`wi-b99797`, PR
#356 `7920e7d` `v0.142.1`) as an already-recorded inactive no-op (recorded with
its 12 minor findings triaged in PR #357) and records eight newly shipped
Tracks in `docs/roadmap-shipped.md` — 117A (`wi-1fb285`, PR #358 `417f19a`
`v0.142.2`), 116C (`wi-35b047`, PR #359 `bec1537` `v0.142.3`), 116D
(`wi-ec0d0c`, PR #360 `8d6cd31` `v0.143.0`), 118A (`wi-dfc9dc`, land-time
118A-1a, PR #361 `b59e47d` `v0.144.0`), 118B (`wi-a6ec0f`, land-time 118A-1c,
PR #362 `2018b37` `v0.145.0`), 118C (`wi-8b034a`, land-time 118A-1e, PR #363
`d233a09` `v0.145.1`), 118D (`wi-01f7c1`, land-time 118A-1d, PR #364 `cc9db75`
`v0.146.0`) and 118E (`wi-9c51a8`, land-time 118A-1f, PR #365 `1d0e088`
`v0.147.0`) — retiring Groups 117 and 118 by tombstone. No active pins are
declared (`## In Progress` is empty). Idle Current Plan labels recycle from
Group 119 with work-item IDs unchanged: Track 118A-1b → 120A (`wi-c389fe`),
Track 118A-2 → 121A (`wi-988ba3`), 119A → 122A (`wi-5d4338`), 120A → 123A
(`wi-0dbe76`), 121A → 124A (`wi-4732d3`), 121B → 124B (`wi-8b4a30`), 121C →
124C (`wi-9d6cf2`) and 122A → 125A (`wi-b1f0bd`).
Shipped numbers through 118 are reserved by tombstones; 64 was never a roadmap
Group.

Target: [SPEC](SPEC.md) O1–O6, 1.0.0 as the owner's own real use by hand and
through an orchestrator; audience ceiling potentially-public. No workspace host
or orchestrator is required; support claims name only exercised combinations.
Implementation, installed/operator evidence and owner acceptance remain
distinct. No new spend or unattended merge is authorized.


## In Progress

_(none)_

## Current Plan

_tombstone: 17, 19, 20, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 47, 48, 49, 50, 51, 52, 57, 58, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 100, 101, 102, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118_

### Group 119: Pre-apply `roadmap-gh` hardening ∥ `review-state` safety ∥ `GIT_*` telemetry isolation ∥ audit `--scan-state` ∥ docs & type-check repairs

_Depends on: none_

**This group delivers:** Pre-apply `roadmap-gh` contract, auth-env and state-root hardening ahead of Track 118A-1b (`119A`) in parallel with five disjoint `/full-review` repairs: `review-state` lifecycle/commit-binding/filesystem-safety hardening (`119B`), Python telemetry/metrics `GIT_*` env isolation (`119C`), `roadmap-audit --scan-state` state-region parsing (`119D`), broken `docs/installation.md` links (`119E`) and the broken `ExpectedSetupSkill` type import (`119F`).

##### Track 119A: Harden roadmap-gh contracts, auth-env threading and state-root resolution ahead of apply
_3 tasks . ~280 LOC incl. tests . medium risk_
_id: wi-b79cf8_
**Outcome:** `bin/roadmap-gh`'s state-root resolution, trusted-login normalization, repository-slug resolution, injected `env` threading, GraphQL lexing and error formatting, ID-map write validation and staging checks follow one consistent contract with no duplicated drift ahead of mirror-mode apply.
**Problem:** The 2026-12-04 `/full-review` identified 12 contract, auth-env, state-root, GraphQL-lexer and validation-duplication defects in `src/roadmap-gh/` that would carry into the apply executor if left unfixed before GitHub write enablement.
**Supports:** Later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate; consumer request E6 stage 2 (mirror). Approved by the developer (verbatim, 2026-12-04: "Your recs are fine", with PR #366's scheduling note: "Should land as a small Track ahead of Track 118A-1b (the apply executor), not folded into it").
**Acceptance:**
1. State-root, trusted-login, repo-slug and injected-env handling are unified: `computeDefaultStagingRawPath` reuses `resolveApplyStateRoot(env)` so a relative `GSTACK_STATE_ROOT` does not skip `GSTACK_HOME` (`wi-0cd5c1`); `doctor.ts` and `plan-pipeline.ts` reuse `resolveTrustedLogins()` (`wi-82256d`) and one shared repo-slug resolver (`wi-658bba`); and `env` threads uniformly through `gh.ts` read helpers (`checkGhVersion`, `detectRepoFromGit`, `runGraphQLRead` FIX hints) and every `plan-pipeline.ts` and `doctor.ts` call site (`wi-2163fe`).
2. ID-map writes and GraphQL lexing/errors are hardened: `writeIdMap` rejects mismatched `update.repo` or `update.projectNumber` when an existing map sets them while preserving omitted legacy fields (`wi-5f2d2b`); `prepareIdMapWrite` eliminates duplicate JSON parse, validation and `lstatSync` work by reusing `readIdMapForUse()` metadata (`wi-f40af0`); `gh.ts` and `mutate.ts` share one strict GraphQL lexer (`wi-a1a8b6`); and `formatRedactedGraphQLError` stops mislabeling nested mutation error path fields as aliases (`wi-575c2c`).
3. Remaining `src/roadmap-gh/` duplication is resolved: `cli.ts` collapses the duplicate `UnsafeStagingDirError` catch block and positive-int32 flag parsing (`wi-525478`); `model.ts` deletes duplicate `toInputPath` in favor of `repoRelativePath` (`wi-47cf95`), consolidates the five repeated staging stat/ownership/mode blocks into one local helper (`wi-be0609`), and verifies whether `canonicalJson`/`sha256Hex` should reuse `src/merge-gate/canon.ts` without breaking touchfile isolation (`wi-ab9537`).
4. Unit tests in `tests/roadmap-gh.test.ts` cover every repaired contract, existing read-only `bin/roadmap-gh` CLI output/exit codes stay intact, and Track 115A/117A golden tests remain green.
_touches: src/roadmap-gh/cli.ts, src/roadmap-gh/config.ts, src/roadmap-gh/doctor.ts, src/roadmap-gh/gh.ts, src/roadmap-gh/model.ts, src/roadmap-gh/mutate.ts, src/roadmap-gh/plan-pipeline.ts, tests/roadmap-gh.test.ts_
_blocked-by: wi-9c51a8_
_out: 119B, 119C, 119D, 119E, 119F_
**Scheduling:** Placed immediately ahead of Track 120A (Track 118A-1b, `wi-c389fe`) on the developer's word (verbatim, 2026-12-04: "Your recs are fine"; PR #366 scheduling note: "Should land as a small Track ahead of Track 118A-1b (the apply executor), not folded into it"). Technical prerequisite `wi-9c51a8` (Track 118E / land-time 118A-1f, `v0.147.0`) is satisfied. Kept whole as one 3-task Track (session weight 6) under Track 101B's same-files exception (all 12 records edit `src/roadmap-gh/*.ts` and `tests/roadmap-gh.test.ts`, so splitting would pay sequential full pipeline runs on the same files before 118A-1b). Read-only cleanup; no GitHub writes enabled here.
_Source: PR #366 `/full-review` intake group 1 (`wi-0cd5c1`, `wi-82256d`, `wi-2163fe`, `wi-575c2c`, `wi-a1a8b6`, `wi-f40af0`, `wi-5f2d2b`, `wi-658bba`, `wi-525478`, `wi-47cf95`, `wi-be0609`, `wi-ab9537`; each `Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: src/roadmap-gh/config.ts, src/roadmap-gh/gh.ts, src/roadmap-gh/mutate.ts, src/roadmap-gh/plan-pipeline.ts, src/roadmap-gh/doctor.ts, src/roadmap-gh/model.ts, src/roadmap-gh/cli.ts, docs/plan-backends.md_
_release: patch (SPEC Release policy, During 0.x: fixes and internal hardening use PATCH after cutover)_
- **Unify state-root, trusted-login, repo-slug and env threading** -- Reuse `resolveApplyStateRoot`, `resolveTrustedLogins`, shared repo-slug resolution and uniform injected `env` across `config.ts`, `doctor.ts`, `plan-pipeline.ts` and `gh.ts`, with tests. _~100 lines incl. tests._ (M)
- **Harden ID-map writes and GraphQL lexer/error paths** -- Reject mismatched `update.repo`/`projectNumber` on existing maps, drop duplicate parse/stat in `prepareIdMapWrite`, share one GraphQL lexer across `gh.ts` and `mutate.ts` and fix mutation error alias formatting, with tests. _~100 lines incl. tests._ (M)
- **Deduplicate CLI error/int32 parsing, staging checks and model helpers** -- Collapse duplicate `cli.ts` catch/int32 code, consolidate repeated staging stat checks, reuse `repoRelativePath` and check `src/merge-gate/canon.ts` reuse, with tests. _~80 lines incl. tests._ (M)

##### Track 119B: Close review-state lifecycle validation, commit-binding and filesystem-safety gaps
_3 tasks . ~220 LOC incl. tests . medium risk_
_id: wi-019a61_
**Outcome:** `bin/review-state` fails closed with `corrupt` on impossible persisted lifecycle states, verifies `pass.candidate.commit === r.b` with isolated Git env and structured exit-3 I/O refusals in `full-review-record`, and applies `doc-guard`'s symlink, NUL-byte and `O_NONBLOCK` file-safety rules to `merge-check`.
**Problem:** `validateStoredState`, `full-review-record` and `merge-check` leave persisted-state validation, commit-binding (`docs/review-run-state-calls.md`) and symlink/FIFO filesystem-safety gaps in the live default review-state recorder.
**Supports:** [SPEC](SPEC.md) O3.2 and O4.3 (never invent completion or trust corrupt/misbound review state); developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. `validateStoredState` in `src/review-state/state.ts` rejects impossible cross-field lifecycle states (`finish === null` with `segments[last].end === "finished"`, `finish !== null` with `segments[last].end !== "finished"`, non-final open segments or mismatched `end`/`ended_at`, voices having both `selected_attempt_id` and `not_applicable`, `pass.state === "completed"` with null `completed_recorded_at`, and `finish.outcome === "stopped"` with null `delta_base` or `stop_count`), failing closed with `corrupt` (`wi-9b4fcb`).
2. `full-review-record` in `src/review-state/fence.ts` and `src/review-state/cli.ts` verifies `pass.candidate.commit === r.b` per `docs/review-run-state-calls.md`, uses `cleanGitEnv(env)` in `gitTree`, and catches filesystem I/O failures to return structured exit-3 `FULL_REVIEW_RECORD:` refusals (`wi-94f08b`).
3. `src/review-state/merge-check.ts` shares `doc-guard.ts`'s `O_NONBLOCK` regular-file reader and `--evidence` symlink/NUL-byte preflight check (`wi-d0fe4c`), with unit tests in `tests/review-state.test.ts` covering all three fixes and no regression in existing review-state schemas or outputs.
_touches: src/review-state/state.ts, src/review-state/fence.ts, src/review-state/merge-check.ts, src/review-state/doc-guard.ts, src/review-state/cli.ts, tests/review-state.test.ts_
_out: 119A, 119C, 119D, 119E, 119F_
**Scheduling:** Runs in parallel with `119A` (disjoint files; zero delay on `120A`). Review-gate trust-boundary code, so **planned at novel tier** per the 2026-11-20 review-gate credit rule. Kept whole as a 3-task Track under Track 101B's same-files exception (all three repairs edit `tests/review-state.test.ts` and tightly coupled `src/review-state/` validation helpers, so splitting would force three sequential PRs for no parallelism). Precedes `120B` (`wi-5c4fbb`, same-code edge on `doc-guard.ts`, `merge-check.ts` and `tests/review-state.test.ts`).
_Source: PR #366 `/full-review` intake (`wi-9b4fcb`, `wi-94f08b`, `wi-d0fe4c`; each `Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: src/review-state/state.ts, src/review-state/fence.ts, src/review-state/merge-check.ts, src/review-state/doc-guard.ts, src/review-state/cli.ts, docs/review-run-state-calls.md_
_release: patch (SPEC Release policy, During 0.x: fixes use PATCH after cutover)_
- **Enforce cross-field persisted lifecycle invariants** -- Add cross-field assertions to `validateStoredState` in `src/review-state/state.ts` with unit tests for each impossible combination. _~80 lines incl. tests._ (S)
- **Close full-review-record commit-binding, cleanGitEnv and I/O gaps** -- Verify `pass.candidate.commit === r.b`, use `cleanGitEnv` in `gitTree`, and return structured exit-3 refusals on late-evidence I/O failures in `fence.ts` and `cli.ts`, with tests. _~70 lines incl. tests._ (S)
- **Align merge-check with doc-guard file and evidence-dir safety** -- Share `doc-guard.ts` `readInput` (`O_NONBLOCK`) and `--evidence` symlink/NUL preflight in `merge-check.ts` and delete the duplicate TOCTOU reader, with tests. _~70 lines incl. tests._ (S)

##### Track 119C: Strip inherited GIT_* env vars in telemetry.py and workflow_metrics.py
_1 task . ~100 LOC incl. tests . low risk_
_id: wi-5b02a6_
**Outcome:** `gstack-extend-telemetry derive`, `start` and `finish` always resolve the intended repository root cleanly even when invoked inside a Git hook or outer worktree wrapper that sets `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` or `GIT_COMMON_DIR`.
**Problem:** `_git_root()` in `bin/lib/workflow_metrics.py` and `capture()` in `bin/lib/telemetry.py` do not strip inherited `GIT_*` repo overrides, contradicting `_clean_git_capture` and risking `ambiguous-binding` or misattributed repository hashes.
**Supports:** [SPEC](SPEC.md) O4.4 and O6.1 (accurate per-repo telemetry and provenance under orchestrated worktrees); developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. `bin/lib/telemetry.py:capture()` (for Git invocations) and `bin/lib/workflow_metrics.py:_git_root()` strip inherited `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` and `GIT_COMMON_DIR` via the shared clean-Git env helper (`_clean_git_capture` / clean env).
2. Tests in `tests/telemetry.test.ts` and `tests/workflow-metrics.test.ts` verify `start`, `finish` and `derive` resolve the target checkout cleanly when an inherited `GIT_DIR` points at a different repository.
_touches: bin/lib/telemetry.py, bin/lib/workflow_metrics.py, tests/telemetry.test.ts, tests/workflow-metrics.test.ts_
_out: 119A, 119B, 119D, 119E, 119F_
**Scheduling:** Runs in parallel in Group 119 (disjoint files; zero delay on `120A`). One-task Track per Track 101B. Precedes `121B` (`wi-122b29`, same-code edge on `tests/workflow-metrics.test.ts`).
_Source: PR #366 `/full-review` intake `wi-5b02a6` (`Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: bin/lib/telemetry.py, bin/lib/workflow_metrics.py, tests/workflow-metrics.test.ts_
_release: patch (SPEC Release policy, During 0.x: fixes use PATCH after cutover)_
- **Strip inherited GIT_* env vars in telemetry and workflow metrics** -- Reuse `_clean_git_capture` / shared clean-Git env in `telemetry.py:capture()` and `workflow_metrics.py:_git_root()`, with regression tests under inherited `GIT_DIR`. _~100 lines incl. tests._ (M)

##### Track 119D: Replace ad-hoc inActive scanner in roadmap-audit --scan-state with state.ts
_1 task . ~90 LOC incl. tests . low risk_
_id: wi-4d60d8_
**Outcome:** `bin/roadmap-audit --scan-state` scans only active (`In Progress` and `Current Plan`) planning lines outside Markdown code fences, eliminating false-positive `git_inferred_freshness > 0` hits on inline `## Shipped` groups or fenced examples.
**Problem:** `computeGitInferredFreshness` in `src/audit/cli.ts` uses an ad-hoc `inActive` flag that never stops on `## Shipped`, flips active on any `Group` heading inside shipped or future sections, and ignores Markdown code fences.
**Supports:** [SPEC](SPEC.md) O2.2 (accurate roadmap audit state detection); developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. `computeGitInferredFreshness` in `src/audit/cli.ts` deletes its ad-hoc `inActive` toggle and reuses `detectStateRegions`, `stateAtLine` and `planningLines` from `src/audit/lib/state.ts` (and `src/audit/lib/markdown.ts`) so only `in-progress` and `current-plan` lines outside code fences are scanned.
2. Tests in `tests/audit-cli-contract.test.ts` confirm inline `## Shipped` groups and fenced examples do not trigger false-positive `git_inferred_freshness`, while real active lines still do.
_touches: src/audit/cli.ts, tests/audit-cli-contract.test.ts_
_out: 119A, 119B, 119C, 119E, 119F_
**Scheduling:** Runs in parallel in Group 119 (disjoint files; zero delay on `120A`). One-task Track per Track 101B. Precedes `120B` (`wi-5c4fbb`, same-code edge on `src/audit/cli.ts` and `tests/audit-cli-contract.test.ts`).
_Source: PR #366 `/full-review` intake `wi-4d60d8` (`Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: src/audit/cli.ts, src/audit/lib/state.ts, src/audit/lib/markdown.ts, tests/audit-cli-contract.test.ts_
_release: patch (SPEC Release policy, During 0.x: fixes use PATCH after cutover)_
- **Use state.ts in computeGitInferredFreshness** -- Replace the hand-rolled `inActive` scanner with `detectStateRegions`, `stateAtLine` and `planningLines`, with regression tests for inline shipped groups and code fences. _~90 lines incl. tests._ (M)

##### Track 119E: Repair three broken drained-intake links in docs/installation.md
_1 task . ~20 LOC . low risk_
_id: wi-f06fde_
**Outcome:** Every relative link in `docs/installation.md`'s "Compared with upstream gstack" table resolves to a live repository target with no dead links to drained `docs/todos/` files.
**Problem:** Three relative links (`todos/wi-ef7087.md`, `todos/wi-a4f47f.md`, `todos/wi-f6afdf.md`) in `docs/installation.md` point to deleted intake files that were already drained into `docs/roadmap-future.md`.
**Supports:** [SPEC](SPEC.md) O1.1 and O5.1 (accurate published installation guide); developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. The three dead links in `docs/installation.md` (`todos/wi-ef7087.md`, `todos/wi-a4f47f.md`, `todos/wi-f6afdf.md`) are repointed to `roadmap-future.md` (keeping the work-item IDs visible).
2. `bin/docs-ship check` reports zero broken links on `docs/installation.md`, and `tests/update.test.ts` stays green.
_touches: docs/installation.md_
_out: 119A, 119B, 119C, 119D, 119F_
**Scheduling:** Runs in parallel in Group 119 (docs-only; disjoint files; zero delay on `120A`; ships via `/docs-ship`). One-task Track per Track 101B.
_Source: PR #366 `/full-review` intake `wi-f06fde` (`Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: docs/installation.md, docs/roadmap-future.md_
_release: patch (SPEC Release policy, During 0.x: released documentation fixes use PATCH after cutover)_
- **Repair three broken drained-intake links** -- Repoint the three dead `todos/wi-*.md` links in `docs/installation.md` to `roadmap-future.md` and verify link checks pass. _~20 lines._ (S)

##### Track 119F: Fix broken ExpectedSetupSkill type import in tests/helpers/skill-budgets.ts
_1 task . ~20 LOC . low risk_
_id: wi-bfec56_
**Outcome:** `tests/helpers/skill-budgets.ts` imports a real exported `ExpectedSetupSkill` union type from `tests/helpers/expected-setup-skills.ts`, restoring static type verification over `SKILL_BUDGETS` and `BudgetRaiseEntry.skill`.
**Problem:** `tests/helpers/skill-budgets.ts` imports `ExpectedSetupSkill` from `./expected-setup-skills.ts` where that type is not exported (`TS2305`), masked at runtime by Bun's type erasure.
**Supports:** [SPEC](SPEC.md) O5.1 (verified skill list and budget guards); developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. `tests/helpers/expected-setup-skills.ts` exports `type ExpectedSetupSkill = (typeof EXPECTED_SETUP_SKILLS)[number]` (or `tests/helpers/skill-budgets.ts` imports the exported union without TS2305).
2. TypeScript checking on `tests/helpers/skill-budgets.ts` reports no missing-export error and skill-budget/protocol tests pass.
_touches: tests/helpers/expected-setup-skills.ts, tests/helpers/skill-budgets.ts_
_out: 119A, 119B, 119C, 119D, 119E_
**Scheduling:** Runs in parallel in Group 119 (disjoint files; zero delay on `120A`). One-task Track per Track 101B.
_Source: PR #366 `/full-review` intake `wi-bfec56` (`Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: tests/helpers/expected-setup-skills.ts, tests/helpers/skill-budgets.ts_
_release: patch (SPEC Release policy, During 0.x: test-helper fix uses PATCH after cutover)_
- **Export ExpectedSetupSkill type** -- Export `ExpectedSetupSkill` from `tests/helpers/expected-setup-skills.ts` and verify `tests/helpers/skill-budgets.ts` type-checks cleanly. _~20 lines._ (S)

### Group 120: Plan backend 3a — `roadmap-gh` apply executor ∥ TypeScript `GIT_*` env isolation

_Depends on: Group 119_

**This group delivers:** The approval-bound `bin/roadmap-gh apply` executor for mirror mode (`120A`, Track 118A-1b, followed post-merge by `LIVE1`) in parallel with inherited `GIT_*` env isolation across the six remaining TypeScript Git helpers (`120B`).

##### Track 120A: Add the roadmap-gh apply executor that writes an approved plan to GitHub (Track 118A-1b)
_2 tasks . ~2,900–4,800 LOC raw incl. tests . high risk_
_id: wi-c389fe_
**Outcome:** A project in `mirror` mode can run `bin/roadmap-gh apply --plan-id <approved id>` to write the approved minimal diff to GitHub Issues and its Project idempotently and resumably, aborting the whole apply if anything moved since the pull.
**Problem:** Track 118A-1a computes and shows a mirror plan but nothing can apply it, so a mirror-mode project cannot publish its plan to GitHub.
**Supports:** consumer request E6 stage 2 (mirror); later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate. Re-scoped twice on the developer's words, relayed by an external orchestrator's manager: "1 - all three / 2 YES / 3 accept" (2026-12-03; Tasks 1, 2 and 5 of the first 118A-1b plan became Tracks 118A-1c `wi-a6ec0f`, 118A-1d `wi-01f7c1` and 118A-1e `wi-8b034a`, all merged as canonical shipped Tracks 118B–118D), then "Your recs are fine" and "Procees" (2026-12-03/04; the mutation runner and its fake-GitHub write harness became Track 118A-1f `wi-9c51a8`, merged as canonical shipped Track 118E). Trust-boundary Track (first GitHub write), novel tier.
**Source of the reviewed requirements:** the `/autoplan` (CEO HOLD SCOPE, DX, Eng) plan for Track 118A-1b (text before `## Review record`, SHA-256 `4cf761b211cdff1e1daccd436aff346ef6cbf86d92fb2ba8f6ec7f2636f90947`), minus what moved to Track 118A-1f. The exact remainder (tasks, requirements whole and in part, clarifications, files, test map, risks and size) is the `## Moved to Track 118A-1b` section of the Track 118A-1f plan (SHA-256 `33510694ff246b8253b6cc7b72ec28f4cf49cee291cabbe53dffcce11a96b27a`). The executor sends batches through Track 118A-1f's **Runner contract for the executor**.
**Developer decisions carried in:** "2 YES": `bin/roadmap-gh` line-2 comment no longer says read-only. "3 accept": apply allowed on non-PRIVATE repositories with the `VISIBILITY` line and the interim `localOnly` docs note. "Your recs are fine": small plan-side split declined (the `NOT_FOUND` `MANUAL` line, clarification 7, and the Project setup FIX commands, clarification 6, stay here); cuts kept not applied (GitHub state as journal, journals under the state root without `--staging-dir`, one `state_corrupt` code); forks accepted as written (clarification 6; DX clarifications 17, 27, 34, 36; Eng clarification 45). Earlier accepted decisions stand: journal-based resume, timed two-miss re-send with sender check, `apply-state.ts`, one test file.
**Acceptance:**
1. Card AC1: `bin/roadmap-gh apply` writes only the approved minimal diff through batched `gh api graphql` calls, marks each created issue with its hidden `wi-<hex>` marker, resumes after an interruption, aborts the whole apply when its freshness gate finds any change since the pull, and writes nothing without the explicit approval.
2. Card AC3: tests cover idempotent retry through apply, resume, the freshness abort, and a refused or failed write leaving a recoverable state.
3. Card AC4: `docs/plan-backends.md` documents mirror writes through `apply`, and `docs/compatibility.md` marks `apply` (mirror writes) New/Beta with live qualification pending.
4. UC2: `CLAUDE.md` and `README.md` no longer describe `bin/roadmap-gh` as read-only or as never mutating GitHub or the work tree; they name `apply` (approval-bound GitHub writes in mirror mode; the sync ID map is the only repository file it changes) and `backend`.
Criteria note: Track 118E (land-time 118A-1f, `wi-9c51a8`) delivers the mutation runner and write harness behind criteria 1 and 2; this Track's tests prove them through `apply`.
**Post-merge:** LIVE1, the live smoke test of `roadmap-gh apply` on a throwaway repository under the developer's account (approved "2 yes", 2026-12-02), steps 1–7 verbatim from the source plan.
_touches: src/roadmap-gh/, tests/roadmap-gh.test.ts, tests/fixtures/roadmap-gh/, docs/plan-backends.md, docs/compatibility.md, CLAUDE.md, README.md, bin/roadmap-gh_
_blocked-by: wi-9c51a8, wi-b79cf8_
_out: 120B_
**Scheduling:** Developer-requested later work (consumer request E6), not a 1.0 gate. Trust-boundary Track (first GitHub write), **planned at novel tier**. Waits only on shipped Track 118E (land-time 118A-1f, `wi-9c51a8`, `v0.147.0`, satisfied) and Track 119A (`wi-b79cf8`, pre-apply `roadmap-gh` hardening; same-code edge on `src/roadmap-gh/` and `tests/roadmap-gh.test.ts`). Size: ~2,900–4,800 lines raw, ~4,700–10,100 calibrated (1.6–2.1x) [estimated]; kept whole above ~300 lines after twice splitting out 118A-1c/1d/1e/1f because the remaining apply executor, journal/lock/resume state and CLI/docs cannot ship separately (same-files and 0-to-1 exceptions; session weight 6, so recorded `roadmap-gh` test gaps stay in Future). Post-merge `LIVE1` completes before Track 121A (Track 118A-2, `wi-988ba3`) starts. Known as Track 118A-1b before the 2026-12-04 regeneration (split out of Track 118A `wi-dfc9dc`).
_Source: Track 118A-1b executor card (`wi-c389fe`, split out of Track 118A `wi-dfc9dc` on the developer's words "1 split 2 yes 3 yes 4accept", "split again is fine", "1 - all three / 2 YES / 3 accept", "Your recs are fine" and "Procees")._
_read-first: src/roadmap-gh/mutate.ts, src/roadmap-gh/plan-pipeline.ts, src/roadmap-gh/config.ts, src/roadmap-gh/cli.ts, docs/plan-backends.md, docs/compatibility.md_
_release: minor (SPEC Release policy, During 0.x: compatible additions use MINOR; new `bin/roadmap-gh apply` subcommand)_
Release note: carry the source plan's disclosure lines and release-note source unchanged.
- **Apply executor, journal/lock/resume and freshness abort** -- Implement `src/roadmap-gh/apply-state.ts`, `src/roadmap-gh/apply.ts` and `cli.ts` `apply` wiring on top of the mutation runner and plan pipeline, with freshness abort, timed two-miss re-send and journal-based resume. _~2,400 lines raw._ (L)
- **Apply offline tests and documentation updates** -- Prove idempotent retry, resume, freshness abort and recoverable write failure through `apply` on the fake-GitHub harness; update `docs/plan-backends.md`, `docs/compatibility.md`, `CLAUDE.md`, `README.md` and `bin/roadmap-gh`'s line-2 comment. _~1,400 lines raw._ (M)

##### Track 120B: Strip inherited GIT_* env vars across six remaining TypeScript Git helpers
_1 task . ~120 LOC incl. tests . low risk_
_id: wi-5c4fbb_
**Outcome:** All remaining TypeScript Git helpers strip inherited `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` and `GIT_COMMON_DIR` consistently with sibling helpers so outer hooks or worktree wrappers cannot silently redirect repository checks.
**Problem:** Six TypeScript Git helpers (`src/review-state/doc-guard.ts`, `src/review-state/merge-check.ts`, `src/outside-review/prompt.ts`, `src/docs-ship/git.ts`, `src/secret-dispositions/cli.ts`, and `src/audit/cli.ts` omitting `isolateEnv: true`) pass inherited `GIT_*` overrides to `git`, diverging from seven sibling helpers.
**Supports:** [SPEC](SPEC.md) O3.2 and O4.2 (safe host-neutral repository checks under hooks and worktree wrappers); developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. `src/audit/cli.ts` passes `isolateEnv: true`, and `src/review-state/doc-guard.ts`, `src/review-state/merge-check.ts`, `src/outside-review/prompt.ts`, `src/docs-ship/git.ts` and `src/secret-dispositions/cli.ts` strip inherited `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` and `GIT_COMMON_DIR` via the existing clean-Git env helpers.
2. Targeted unit tests verify each helper ignores an inherited `GIT_DIR` pointing at another repository.
_touches: src/review-state/doc-guard.ts, src/review-state/merge-check.ts, src/outside-review/prompt.ts, src/docs-ship/git.ts, src/secret-dispositions/cli.ts, src/audit/cli.ts, tests/review-state.test.ts, tests/outside-review.test.ts, tests/docs-ship.test.ts, tests/secret-dispositions.test.ts, tests/audit-cli-contract.test.ts_
_blocked-by: wi-019a61, wi-4d60d8_
_out: 120A_
**Scheduling:** Runs in parallel with `120A` (disjoint files; zero delay on `120A` or `121A`). Same-code edges on `119B` (`wi-019a61`: `src/review-state/doc-guard.ts`, `src/review-state/merge-check.ts`, `tests/review-state.test.ts`) and `119D` (`wi-4d60d8`: `src/audit/cli.ts`, `tests/audit-cli-contract.test.ts`). One-task Track per Track 101B.
_Source: PR #366 `/full-review` intake `wi-5c4fbb` (`Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: src/review-state/store.ts, src/audit/lib/git.ts, src/docs-ship/git.ts, src/outside-review/prompt.ts, src/secret-dispositions/cli.ts_
_release: patch (SPEC Release policy, During 0.x: fixes use PATCH after cutover)_
- **Strip inherited GIT_* env vars in six TypeScript helpers** -- Pass `isolateEnv: true` in `src/audit/cli.ts` and reuse `cleanGitEnv` across `doc-guard.ts`, `merge-check.ts`, `outside-review/prompt.ts`, `docs-ship/git.ts` and `secret-dispositions/cli.ts`, with regression tests. _~120 lines incl. tests._ (M)

### Group 121: Plan backend 3b — `/roadmap` mirror-mode branch ∥ compatibility catalog & personal-identifier scrubber

_Depends on: Group 119, Group 120_

**This group delivers:** `/roadmap`'s mode-only mirror branch (`121A`, Track 118A-2, starting after Track 118A-1b and `LIVE1`, completing staged release 2 of 3) in parallel with updating `docs/compatibility.md`'s workflow-metrics row (`121B`) and unifying the drifted `findPersonalIdentifiers` scrubber across tests (`121C`).

##### Track 121A: Add the /roadmap mirror-mode branch and its mode-only reference (Track 118A-2)
_1 task . ~180 LOC incl. tests . high risk_
_id: wi-988ba3_
**Outcome:** In a project whose plan backend is `mirror`, `/roadmap` runs the mirror steps (pull, regenerate on staging files, show the diff, apply on approval) from a mode-only reference, while files-mode prompts stay unchanged.
**Problem:** After Track 118A-1b, `apply` exists but nothing in `/roadmap` calls it or obtains the approval it needs.
**Supports:** consumer request E6 stage 2 (mirror); later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate. The second half of Track 118A (`wi-dfc9dc`), split on the developer's words (verbatim, 2026-12-02): "1 split". Runs after Track 120A (Track 118A-1b, `wi-c389fe`) and its `LIVE1` live smoke test ("2 yes").
**Acceptance:**
1. `skills/roadmap.md` gains one branch that, only for a non-`files` backend, loads `skills/references/roadmap/conditional-mode-github.md` (digest-checked through the preamble) holding every GitHub-mode instruction; the files-mode prompt is unchanged apart from that branch, and Tracks 115A and 117A golden tests still pass.
2. The mode reference carries the mirror-mode steps (pull, run `/roadmap` on the staging files, show the diff, apply on approval with the plan ID) and the sensitivity rule for non-private repositories that replaces the interim docs note.
3. Tests cover the branch load rule (`tests/skill-protocols-roadmap.test.ts`, `tests/skill-references.test.ts`); skill budgets and reference digests stay valid.
4. `docs/skill-references.md` documents the mode reference, `docs/plan-backends.md` documents mirror mode through `/roadmap`, and nothing names a personal identifier.
_touches: skills/roadmap.md, skills/references/roadmap/conditional-mode-github.md (new), tests/skill-protocols-roadmap.test.ts, tests/skill-references.test.ts, docs/skill-references.md, docs/plan-backends.md_
_blocked-by: wi-c389fe_
_out: 121B, 121C_
**Scheduling:** Starts only after Track 120A (Track 118A-1b, `wi-c389fe`) merges and `LIVE1` (the live smoke test of `apply` on a throwaway repository under the developer's account) is done; same-code edge on `docs/plan-backends.md`. Full requirement text: the reviewed Track 118A plan, task 2 (SHA-256 `9e24b4f1`…). One-task Track per Track 101B. Known as Track 118A-2 before the 2026-12-04 regeneration (split out of Track 118A `wi-dfc9dc`).
_Source: Track 118A-2 card (`wi-988ba3`, split out of Track 118A `wi-dfc9dc` on the developer's words "1 split" and "2 yes", 2026-12-02)._
_read-first: skills/roadmap.md, skills/references/roadmap/conditional-deferred-migration.md, docs/skill-references.md, docs/plan-backends.md_
_release: minor (SPEC Release policy, During 0.x: compatible additions use MINOR; `/roadmap` mirror-mode branch and digest-checked reference)_
- **Skill branch and mode-only reference** -- Add the single non-`files` branch to `skills/roadmap.md` and the digest-checked `skills/references/roadmap/conditional-mode-github.md` reference with mirror-mode steps, sensitivity rules, protocol/reference tests and docs. _~180 lines incl. tests._ (M)

##### Track 121B: Update docs/compatibility.md workflow-metrics row to include stored v:3 and pass v:4
_1 task . ~40 LOC incl. tests . low risk_
_id: wi-122b29_
**Outcome:** `docs/compatibility.md` accurately lists stored workflow-metrics record `v: 3` (`finding-cycles`) and `pass` requests `v: 1`–`v: 4`, with a test preventing future schema-version drift.
**Problem:** The Stable surfaces row for workflow metrics in `docs/compatibility.md` still lists only stored `v: 1`–`v: 2` and `pass` `v: 1`–`v: 3`, omitting `v: 3` (`finding-cycles`) and `pass` `v: 4` shipped in `docs/workflow-metrics.schema.json` and `bin/lib/workflow_metrics.py`.
**Supports:** [SPEC](SPEC.md) O5.1 (accurate published compatibility catalog); developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. `docs/compatibility.md` updates the workflow-metrics Stable surfaces row to include stored record `v: 3` (`finding-cycles`) and `pass` requests `v: 1`–`v: 4`.
2. `tests/workflow-metrics.test.ts` asserts that `docs/compatibility.md`'s workflow-metrics row matches the versions in `docs/workflow-metrics.schema.json` so future bumps cannot drift silently.
_touches: docs/compatibility.md, tests/workflow-metrics.test.ts_
_blocked-by: wi-c389fe, wi-5b02a6_
_out: 121A, 121C_
**Scheduling:** Runs in parallel with `121A` (disjoint files; placed after `120A` so `docs/compatibility.md` never delays Track 118A-1b). Same-code edges on `120A` (`wi-c389fe`: `docs/compatibility.md`) and `119C` (`wi-5b02a6`: `tests/workflow-metrics.test.ts`). One-task Track per Track 101B.
_Source: PR #366 `/full-review` intake `wi-122b29` (`Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: docs/compatibility.md, docs/workflow-metrics.schema.json, bin/lib/workflow_metrics.py, tests/workflow-metrics.test.ts_
_release: patch (SPEC Release policy, During 0.x: documentation and test fix uses PATCH after cutover)_
- **Update compatibility table and pin schema versions** -- Update `docs/compatibility.md`'s workflow-metrics row to `v: 3` / `pass` `v: 4` and add a schema-version assertion in `tests/workflow-metrics.test.ts`. _~40 lines incl. tests._ (S)

##### Track 121C: Unify drifted findPersonalIdentifiers scrubber across roadmap-gh and plan-backend-golden tests
_1 task . ~90 LOC incl. tests . low risk_
_id: wi-bebaca_
**Outcome:** Both `tests/plan-backend-golden.test.ts` and `tests/roadmap-gh.test.ts` enforce one shared personal-identifier scrubber that catches private hostnames (`.home.arpa`, `.ts.net`, multi-label), bare/URL non-example hosts and `github.com/orgs/<owner>` segments.
**Problem:** `findPersonalIdentifiers` in `tests/roadmap-gh.test.ts` is a drifted copy of `tests/plan-backend-golden.test.ts` that misses private/non-example hostnames and allowlists `orgs` so `github.com/orgs/<real-org>/projects/1` bypasses the scrubber.
**Supports:** [SPEC](SPEC.md) Constraints ("Never publish credentials or raw private transcripts") and `CLAUDE.md` Consumer independence; developer-approved PR #366 `/full-review` intake (verbatim, 2026-12-04: "Your recs are fine").
**Acceptance:**
1. The stricter `findPersonalIdentifiers` helper is extracted into `tests/helpers/personal-identifiers.ts` (handling `github.com/orgs/<owner>` by checking the org segment) and both inline copies in `tests/plan-backend-golden.test.ts` and `tests/roadmap-gh.test.ts` are deleted.
2. Tests verify `github.com/orgs/<non-example-org>/projects/1`, `.home.arpa`/`.ts.net` and non-example bare/URL hostnames are flagged, while all existing scrubbed fixtures pass.
_touches: tests/helpers/personal-identifiers.ts (new), tests/plan-backend-golden.test.ts, tests/roadmap-gh.test.ts_
_blocked-by: wi-c389fe_
_out: 121A, 121B_
**Scheduling:** Runs in parallel with `121A` (disjoint files; placed after `120A` so `tests/roadmap-gh.test.ts` never delays Track 118A-1b, and before `122A` adds GitHub-canonical fixtures). Same-code edge on `120A` (`wi-c389fe`: `tests/roadmap-gh.test.ts`). One-task Track per Track 101B.
_Source: PR #366 `/full-review` intake `wi-bebaca` (`Deferred by: developer, 2026-12-04: "Your recs are fine"`)._
_read-first: tests/plan-backend-golden.test.ts, tests/roadmap-gh.test.ts, CLAUDE.md (Consumer independence)_
_release: patch (SPEC Release policy, During 0.x: test-helper fix uses PATCH after cutover)_
- **Extract shared personal-identifier scrubber** -- Move `plan-backend-golden.test.ts`'s stricter `findPersonalIdentifiers` into `tests/helpers/personal-identifiers.ts` with `orgs/<owner>` checks, wire both suites to it and add regression cases. _~90 lines incl. tests._ (S)

### Group 122: Plan backend 4 — GitHub-canonical mode and intake

_Depends on: Group 121_

**This group delivers:** GitHub-canonical mode, where the plan lives in GitHub and `/roadmap` runs unchanged on staging files rebuilt from each pull, with intake records filed as issues by source and recorded test gaps rolled up per module (Track 122A; staged release 3 of 3 begins).

##### Track 122A: Keep a project's plan canonical in GitHub and route intake to issues
_2 tasks . ~380 LOC incl. tests . high risk_
_id: wi-5d4338_
**Outcome:** A project that sets `github` keeps its plan canonical in GitHub: `/roadmap` pulls it into staging files, runs pack, audit, ID and renumber on them unchanged, and applies the approved diff back; intake items become issues by source (manual and encountered-failure items, approved `/full-review` sets, pair-review and investigate items), and recorded review test gaps become a few per-module roll-up issues.
**Problem:** Mirror mode keeps files canonical in the repository, so a project that wants GitHub Issues and its Project to be the canonical plan (with intake routed directly to issues) has no `github` backend implementation or intake-to-issue routing.
**Supports:** Later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate; consumer request E6 stage 3 (github), requester conditions 1–4 and 6. Developer decision (verbatim, 2026-12-01): "4 after group 114 is fine".
**Acceptance:**
1. In `github` mode the GitHub state is the canonical plan: staging files are rebuilt from a pull on each run, plan membership is the sync's ID map and trusted-login authorship, and Track 120A's (`wi-c389fe`) apply writes the approved diff behind the freshness gate.
2. In `github` mode, `/roadmap`'s drain files each intake record as an issue by its source (a per-module roll-up for `test-gaps=record` items) and removes the local record only after the filing reads back; a failed filing stays local. All of it is described only in `skills/references/roadmap/conditional-mode-github.md`.
3. Tests cover membership filtering (an untrusted author, an unmapped issue), staging rebuilds, intake routing and roll-up, and failed-filing retention; Track 115A's and Track 117A's golden tests are unchanged and skill budgets and reference digests stay valid.
4. `docs/plan-backends.md` documents GitHub-canonical mode, `docs/compatibility.md` marks it New/Beta, and nothing names a personal identifier.
_touches: src/roadmap-gh/, tests/roadmap-gh.test.ts, tests/fixtures/roadmap-gh/, skills/roadmap.md, skills/references/roadmap/conditional-mode-github.md, tests/skill-protocols-roadmap.test.ts, docs/plan-backends.md, docs/compatibility.md_
_blocked-by: wi-988ba3, wi-122b29, wi-bebaca_
**Scheduling:** Developer-requested later work, not a 1.0 gate. GitHub write path (issue filing and plan writes), so **planned at novel tier**. Prerequisite and same-code edge on Track 121A (Track 118A-2, `wi-988ba3`: `skills/roadmap.md`, `skills/references/roadmap/conditional-mode-github.md`, `tests/skill-protocols-roadmap.test.ts`, `docs/plan-backends.md`), plus same-code edges on Track 121B (`wi-122b29`: `docs/compatibility.md`) and Track 121C (`wi-bebaca`: `tests/roadmap-gh.test.ts`). `skills/roadmap.md` changes only for the reference's `--expect` digest. Two tasks kept together under Track 101B's 0-to-1 exception: GitHub-canonical mode's first version and its intake path share the membership and apply rules (session weight 6). Track 123A completes the github release with both migration directions. Labelled 119A before the 2026-12-04 regeneration (118A before the 2026-12-02 regeneration).
_Source: consumer request E6 (store message `48d7e066`, 2026-11-30), including its intake-by-source rule; carded on the developer's word (verbatim, 2026-12-01): "4 after group 114 is fine"._
_read-first: docs/source-tag-contract.md, src/audit/lib/intake-files.ts, skills/references/roadmap/conditional-mode-github.md, docs/plan-backends.md_
- **GitHub-canonical plan** -- Rebuild staging from each pull, enforce membership, and apply approved diffs back in `src/roadmap-gh/`, with the mode steps in `conditional-mode-github.md` and tests. _~240 lines incl. tests._ (L)
- **Intake as issues** -- File intake records as issues by source with per-module test-gap roll-ups, deleting a local record only after read-back, with tests. _~140 lines incl. tests._ (M)

### Group 123: Plan backend 5 — two-way migration with a round-trip gate

_Depends on: Group 122_

**This group delivers:** Mechanical migration between files and GitHub in both directions, each with a dry run, flipping the backend setting only when a round trip reproduces the plan exactly (Track 123A; completes staged release 3 of 3).

##### Track 123A: Migrate a plan between files and GitHub in both directions behind a round-trip equality gate
_3 tasks . ~360 LOC incl. tests . high risk_
_id: wi-0dbe76_
**Outcome:** A project can move its plan from files to GitHub (backfill, round-trip check, then flip the setting) or from GitHub back to files (pull, round-trip check, then flip, optionally closing or archiving the issues), each with a dry run, and neither direction flips unless the round trip reproduces the plan exactly.
**Problem:** Even once `github` mode exists, a project cannot safely adopt it or return to `files` mode without a mechanical two-way migration that proves zero plan loss via round-trip equality before flipping `roadmap:plan_backend`.
**Supports:** Later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate; consumer request E6 requester condition 5 (both migration directions with the round-trip gate), with conditions 1–4 and 6. Developer decision (verbatim, 2026-12-01): "4 after group 114 is fine".
**Acceptance:**
1. A round-trip gate compares the plan through files → GitHub → files and GitHub → files → GitHub and refuses the flip on any difference, printing it.
2. `files -> github` backfills through Track 120A's (`wi-c389fe`) apply, runs the gate, then flips the setting; `github -> files` pulls, writes the files plan, runs the gate, then flips, closing or archiving issues only after the flip and only when asked; each direction has a dry run that writes nothing locally or on GitHub.
3. Tests cover both directions, a failing gate leaving the setting and both copies unchanged, interruption and retry, and the dry runs, including a round trip of Track 117A's (`wi-1fb285`, shipped in `v0.142.2`) scrubbed external consumer roadmap; Track 115A's and Track 117A's golden tests are unchanged.
4. `docs/plan-backends.md` documents both migrations and recovery, `skills/references/roadmap/conditional-mode-github.md` carries the skill steps, `docs/compatibility.md` marks migration New/Beta, and nothing names a personal identifier.
_touches: src/roadmap-gh/, tests/roadmap-gh.test.ts, tests/fixtures/roadmap-gh/, skills/roadmap.md, skills/references/roadmap/conditional-mode-github.md, tests/skill-protocols-roadmap.test.ts, docs/plan-backends.md, docs/compatibility.md_
_blocked-by: wi-5d4338_
**Scheduling:** Developer-requested later work, not a 1.0 gate. GitHub write path (backfill, issue closing or archiving), so **planned at novel tier**. Prerequisite and same-code edge on Track 122A (`wi-5d4338`; a migration flips into GitHub-canonical mode, and both edit `src/roadmap-gh/` and `conditional-mode-github.md`). Three tasks kept together under the same-files exception: both directions share the round-trip gate, fixtures and reference text, and splitting them would force strictly sequential PRs on the same files (session weight 6). Labelled 120A before the 2026-12-04 regeneration (119A before the 2026-12-02 regeneration).
_Source: consumer request E6 (store message `48d7e066`, 2026-11-30), the requester's condition 5; carded on the developer's word (verbatim, 2026-12-01): "4 after group 114 is fine"._
_read-first: docs/plan-backends.md, skills/references/roadmap/conditional-mode-github.md, tests/plan-backend-golden.test.ts_
- **Round-trip gate and dry runs** -- Compare plans across both round trips, refuse a flip on any difference, and add the dry-run mode. _~120 lines incl. tests._ (M)
- **files -> github** -- Backfill through the apply path, gate, then flip the setting, with tests. _~120 lines incl. tests._ (M)
- **github -> files** -- Pull, write the files plan, gate, flip, then optionally close or archive issues, with tests. _~120 lines incl. tests._ (M)

### Group 124: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification

_Depends on: Group 119, Group 120, Group 121, Group 122, Group 123_

**This group delivers:** Purely 1.0 SPEC acceptance evidence, run in parallel after every efficiency, defect-repair and plan-backend Track lands: closure of the open U1–U3 install/upgrade qualification gaps on the shipped upstream-aligned upgrade flow with pinned-reference recovery (124A), the remaining real review records and non-Claude by-hand run-mode readbacks (124B), and real by-hand and orchestrated workflow evidence on the holds-first matrix, including the four rows the Track 93A spot check missed (124C).

##### Track 124A: Qualify install, upgrade and recovery on the owner's machines
_2 tasks . ~100 LOC . medium risk_
_id: wi-4732d3_
**Outcome:** The owner can install, onboard, upgrade and recover a working skill set on a fresh machine from the published instructions, with end-to-end evidence of loaded skill identity and a real legacy four-part upgrade through the default remote.
**Problem:** [SPEC](SPEC.md) O1 and O5.2 acceptance cannot be confirmed for 1.0.0 while gaps U1 (authenticated onboarding and loaded-skill parity), U2 (published legacy four-part upgrade through the default remote plus released-updater qualification) and U3 (open defects 7 and 9 and owner O1 confirmation) remain open in `docs/acceptance/install-upgrade.md`.
**Supports:** [SPEC](SPEC.md) O1 (all three criteria) and O5.2; the preserved published three-part upgrade obligation from Track 28A planning (2026-10-23), whose trigger was met by `v0.48.0`.
**Acceptance:**
1. **U1** — `docs/acceptance/install-upgrade.md` records authenticated onboarding and loaded skill identity verified on the exercised Claude Code and Codex profiles after install/upgrade.
2. **U2** — `docs/acceptance/install-upgrade.md` records a real legacy four-part install (`v0.47.0.0`) upgraded through the default remote (`https://github.com/kbitz/gstack-extend.git`) following the Task 2 owner runbook, plus released-updater stable-channel qualification, with offered and installed commit/tag identity, v2/v4 reader compatibility, working recovery and unchanged user state (or an explicit recorded owner waiver).
3. **U3** — open defects 7 (same-version `JUST_UPGRADED`) and 9 (duplicate `~/.local/bin` tip) are dispositioned and owner confirmation is captured before O1 counts in `docs/PROGRESS.md`.
_touches: docs/acceptance/install-upgrade.md_
_blocked-by: Track 70A, Track 28A, wi-b9f147, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e, wi-3316d3, wi-c91ee1, wi-b99797, wi-1fb285, wi-35b047, wi-ec0d0c, wi-dfc9dc, wi-a6ec0f, wi-8b034a, wi-01f7c1, wi-9c51a8, wi-b79cf8, wi-019a61, wi-5b02a6, wi-4d60d8, wi-f06fde, wi-bfec56, wi-c389fe, wi-5c4fbb, wi-988ba3, wi-122b29, wi-bebaca, wi-5d4338, wi-0dbe76_
_out: 124B, 124C_
**Status (2026-12-04):** Not done; gaps U1–U3 and released-updater qualification stay open. Track 105A shipped the upstream-aligned upgrade flow (PR #324, `a950216`, `v0.127.0`), and its PR body routes live host qualification of that flow here, naming this Track by its former label 106A. PR #303 (`5da0ec8`, merged 2026-11-23, docs-only, no release) created `docs/acceptance/install-upgrade.md` covering isolated scratch-HOME fresh install and onboarding (`v0.111.0`, `54fd6df`), the live `v0.112.2` (`39c2b0c`, PR #300) Bun prerequisite re-check, one-release upgrade preservation (`v0.110.1` → `v0.111.0`), per-file recovery and rollback/resume; PR #321 (`273dd1a`, `v0.124.0`, Track 102B) added a candidate-driven stable-channel upgrade check against the public remote while keeping released-updater qualification and U1–U3 open. On the developer's "SHIP WITH GAPS OPEN" decision (PR #303, touchpoint `1777c7d5`, bound to `51813798`), U1, U2 (Task 2 published legacy upgrade — open failure) and U3 (owner confirmation of O1) were deferred as PR #303 readiness gates and remain open acceptance obligations here.
**Scheduling:** Placed in the final qualification wave (Group 124) under the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last."; "I said the tracks that are purely qualification for 1.0 are last. If I have to test something for a track that otherwise does something useful, that's OK."): this Track changes no code or workflow efficiency and exists solely for SPEC O1/O5.2 acceptance evidence. Its technical edges on Track 70A (`v0.72.0`), Track 28A (`v0.47.0.0`), Track 102B (`wi-b9f147`, `v0.124.0`), Track 105A (`wi-2633cf`, `v0.127.0`) and Track 113C (`wi-97fa0d`, part 1 shipped in `v0.139.1`) are satisfied (the versioned-install half of 113C is in Future `wi-7c814b` and does not gate this Track). Its edges on shipped Tracks through `v0.147.0` (`wi-9c51a8`) and remaining Groups 119–123 (`wi-b79cf8` through `wi-0dbe76`) are priority-ordering edges only (no shared files) keeping purely-1.0 qualification after all defect-repair and plan-backend Tracks. Kept whole as a 2-task owner-acceptance documentation card under Track 101B's same-files exception (both tasks update `docs/acceptance/install-upgrade.md` during one owner install/upgrade qualification session). Candidate or `file://`-remote proof does not satisfy U2. Kept separate from 124B and 124C because their acceptance files are disjoint, so all three run in parallel. Labelled 121A before the 2026-12-04 regeneration (120A before 2026-12-02, 115A before 2026-12-01, 113A/110A before 2026-11-29).
_read-first: docs/acceptance/install-upgrade.md, docs/installation.md, docs/acceptance/release-compatibility.md_
- **Close U1 authenticated onboarding and loaded-skill identity** -- Run a first skill invocation in authenticated Claude Code and Codex sessions after install/upgrade and record loaded revision parity and any open gaps. _~35 lines._ (S)
- **Close U2 published legacy four-part upgrade and U3 owner confirmation** -- Run the Task 2 owner runbook in `docs/acceptance/install-upgrade.md` against the default remote (or record an explicit owner waiver), disposition open defects 7 and 9, and capture owner O1 confirmation for PROGRESS. _~65 lines._ (M)

##### Track 124B: Record the owner's remaining real review runs and by-hand run-mode readbacks
_3 tasks . ~120 LOC . low risk_
_id: wi-8b4a30_
**Outcome:** The owner can see from dated records that a by-hand review with no caller lines still runs as before, that the attacker parts run with per-part models when an orchestrator delegates them, that tools-mode delegation works on an installed release, and that a stage run by hand in Codex, Muse, Grok Build or Antigravity reads back with the run mode the shared rule promises.
**Problem:** Post-merge acceptance records for attacker-parts PM1/PM2, tools-mode delegation PM1 and non-Claude by-hand telemetry readbacks (Codex, Muse, Grok Build, Antigravity) remain pending in `docs/acceptance/`, leaving SPEC O6.1, O3.3 and O4.4 evidence incomplete.
**Supports:** [SPEC](SPEC.md) O6 and P1, O6.1, O3.3 (the by-hand driver's evidence) and O4.4. The remainder of the earlier Track 80D (PR #256, `v0.94.2`), which left attacker-parts PM1 and PM2 and tools-mode PM1 pending; the open acceptance of Track 72B (PR #221) and the post-release PM1 of the owner-approved tools-mode plan (PR #229); and the post-merge by-hand readbacks left pending by Track 90B (PR #283; Cursor discharged on 2026-11-21), Track 94J (PR #305, `v0.115.0`, qualifying Grok Build as `user-directed`/`terminal-session`) and Track 95B (PR #308, `v0.116.0`, qualifying Antigravity as `user-directed`/`terminal-session`).
**Acceptance:**
1. `docs/acceptance/attacker-parts.md` records PM1 (one real by-hand `/review-and-prep` with no `Review policy:` or `Review delegates:` line, read back as unchanged, with its invocation and receipt retained) and PM2 (one orchestrated run with `delegate=adversarial,red-team` mapping the two parts to different providers or models, with its `Delegated part:` lines, v3 attempts, `found_by` labels and any fallbacks), each with date, revision, host and harness versions and PR.
2. `docs/acceptance/delegate-tools-mode.md` records its PM1 installed paired run and names the exact reviewed content its earlier dry-run evidence covers.
3. Each pending non-Claude row in `docs/acceptance/hand-use-telemetry.md`'s "Pending post-merge by-hand readbacks" (Codex, Muse, Grok Build — updated from its pre-94J `harness-unqualified` expectation to `user-directed`/`terminal-session` per Track 94J — plus Antigravity per Track 95B; the Cursor row stays discharged with "Cursor support dropped 2026-11-21") is run by hand and read back through `gstack-extend-telemetry report --by-host` and the ledger's `agent`, `run_mode` and `run_mode_source`, or stays pending with the reason.
4. A failed, unavailable or wrongly read-back run stays recorded as open, never as passed, and a wrong read-back is filed as a defect.
_touches: docs/acceptance/attacker-parts.md, docs/acceptance/delegate-tools-mode.md, docs/acceptance/hand-use-telemetry.md_
_blocked-by: Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e, wi-3316d3, wi-c91ee1, wi-b99797, wi-1fb285, wi-35b047, wi-ec0d0c, wi-dfc9dc, wi-a6ec0f, wi-8b034a, wi-01f7c1, wi-9c51a8, wi-b79cf8, wi-019a61, wi-5b02a6, wi-4d60d8, wi-f06fde, wi-bfec56, wi-c389fe, wi-5c4fbb, wi-988ba3, wi-122b29, wi-bebaca, wi-5d4338, wi-0dbe76_
_out: 124A, 124C_
**Scheduling:** Placed in the final qualification wave (Group 124) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely to close SPEC O6.1/O3.3/O4.4 acceptance records. Its edges on shipped Tracks through `v0.147.0` (`wi-9c51a8`) and remaining Groups 119–123 (`wi-b79cf8` through `wi-0dbe76`) are priority-ordering edges only (no shared files); its technical edges on Track 94J (`v0.115.0`, PR #305) and Track 95B (`v0.116.0`, PR #308) are satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B (purely documentation evidence records, not changes to existing code paths). It gates no other Track. PM2 already has partial observations (PRs #250 and #253 and a consumer repository's review) and waits only on harness CLI version provenance; tools-mode PM1 waits on the orchestrator's paired tools-mode run, requested on 2026-11-15. By-hand runs recorded here can also supply rows harvested by Track 124C (`wi-9d6cf2`), and keeping 124B separate from 124A and 124C lets all three disjoint acceptance Tracks run in parallel. Labelled 121B before the 2026-12-04 regeneration (120B before 2026-12-02, 115B before 2026-12-01, 113B/110B before 2026-11-29).
_Source: PR #256's receipt (2026-11-15: "attacker PM1/PM2 and paired tools-mode qualification remain pending"); `docs/acceptance/attacker-parts.md` and `docs/acceptance/delegate-tools-mode.md` (PM rows pending); PR #283's receipt ("post-merge hand-run readbacks PM1–PM4 in Codex, Muse, Grok and Cursor") and `docs/acceptance/hand-use-telemetry.md` (pending Codex, Muse and Grok rows; Cursor discharged 2026-11-21); PR #305's receipt ("Live by-hand readbacks are tracked in Track 94E"); and Track 95B (PR #308, item `d574f7e2`)._
_read-first: docs/delegated-review.md, docs/acceptance/hand-use-telemetry.md, docs/telemetry.md_
- **Attacker parts PM1 and PM2** -- Run and read back one by-hand review with no caller lines, and finish PM2's harness version provenance. _~50 lines._ (S)
- **Tools-mode PM1 and provenance** -- Record the installed paired run and name the content the dry-run record covers. _~40 lines._ (S)
- **By-hand run-mode readbacks** -- Run one stage by hand in each installed non-Claude harness (Codex, Muse, Grok Build, Antigravity) as its row describes and record the readback or the reason it stays pending. _~30 lines._ (S)

##### Track 124C: Qualify the workflow with two real drivers
_3 tasks . ~270 LOC . medium risk_
_id: wi-9d6cf2_
**Outcome:** The owner can carry real work through every stage both by hand and through a real external orchestrator, and the evidence shows what the documented contract actually supports.
**Problem:** `docs/acceptance/workflow-drivers.md` remains a holds-first matrix of 23 open holds (0 pass) with four matrix-definition gaps from the Track 93A spot check, leaving SPEC O3.3 and O4.5 two-driver workflow acceptance unproved.
**Supports:** [SPEC](SPEC.md) O3.3 and O4.5 (reshaped from the Paseo host Track by the owner, 2026-11-07: "72c ok").
**Acceptance:**
1. `docs/acceptance/workflow-drivers.md` records dated evidence naming host, harness and versions for real runs by both drivers (the owner by hand, and one real external orchestrator), each run read back in telemetry with the correct run mode, covering between them a complete plan-to-authorized-release workflow, interrupted resume, manual-testing pause/resume, `/full-review` finish/restart, an explicit negative hold, an external-consumer handoff consumed from artifacts, a cross-session handoff and stale/partial/held handoffs, counting operator interventions and keeping pending approvals or failures as holds.
2. Installed `/docs-ship` acceptance is included (classification, no-write hand-back, selected tests once, same-tree test-record reuse, final receipt hash, policy bump and `docs-ship/v1` without merging, interactive merge question, one Sonnet-class run and one `/roadmap` handoff, plus work/wait wall-time comparison).
3. The four Track 93A spot-check gaps are closed in the matrix and captured in the runs (`WD-07` and `WD-08` strip trust markers from unattested prompts too; `DS-05` proves no merge command ran; `WD-03` records a stage-run row for an interrupted first segment; `DS-08` reads back `model_source` beside `model`), and no unexercised combination is claimed.
_touches: docs/acceptance/workflow-drivers.md_
_blocked-by: Track 70A, Track 72C, Track 71E, Track 74A, Track 76A, Track 75A, Track 26A, Track 23I, Track 23A, Track 26B, Track 65A, Track 66A, Track 66B, Track 72A, Track 79A, Track 80B, Track 87A, Track 89A, Track 90A, Track 91A, Track 90B, Track 91B, Track 92A, Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e, wi-3316d3, wi-c91ee1, wi-b99797, wi-1fb285, wi-35b047, wi-ec0d0c, wi-dfc9dc, wi-a6ec0f, wi-8b034a, wi-01f7c1, wi-9c51a8, wi-b79cf8, wi-019a61, wi-5b02a6, wi-4d60d8, wi-f06fde, wi-bfec56, wi-c389fe, wi-5c4fbb, wi-988ba3, wi-122b29, wi-bebaca, wi-5d4338, wi-0dbe76_
_out: 124A, 124B_
**Status (2026-12-04):** Not done; holds stay open (unchanged since PR #291, `bbcdd0a`). PR #291 (`bbcdd0a`, merged 2026-11-22, documentation only, no release) added `docs/acceptance/workflow-drivers.md` as a holds-first matrix of 23 rows (14 `WD-*` and 9 `DS-*`; 0 pass, 23 hold at `8077fa2`), the runbooks for both drivers and seven post-92A telemetry observations. Criteria 1–2 still need the owner's real by-hand runs and one real external orchestrator's runs, each read back in telemetry; no row passes without its own live evidence on `producer_version >= 0.109.0`, and pending approvals or failures stay holds.
**Scheduling:** Placed in the final qualification wave (Group 124) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely for SPEC O3.3/O4.5 acceptance evidence. Its edges on shipped Tracks through `v0.147.0` (`wi-9c51a8`) and remaining Groups 119–123 (`wi-b79cf8` through `wi-0dbe76`) are priority-ordering edges only (no shared files); all technical blockers through Track 95B (`v0.116.0`, PR #308) are satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B's same-files exception (all three tasks fill the same `docs/acceptance/workflow-drivers.md` matrix). **Report-only harvest available:** once installed, this Track's by-hand rows can be harvested from the developer's real by-hand runs across Claude, Codex, Muse, Grok Build and Antigravity as a report-only readback step, alongside orchestrated runs. The other developer-run record Tracks (124A, 124B) do not gate this one and run in parallel in Group 124; a run here can supply their rows, and this Track's real runs feed Track 125A (`wi-b1f0bd`). The external orchestrator may stop at a ready PR; a separate authorized run by hand proves landing. No consumer-repo edits, new spend, unattended release or acceptance-by-idle-status. The independently followed onboarding attempt moved to the public-release stage (Future). Labelled 121C before the 2026-12-04 regeneration (120C before 2026-12-02, 115C before 2026-12-01, 113C/110C before 2026-11-29).
_Source: PR #291's holds-first matrix (`bbcdd0a`); the Track 93A spot check's four `docs/acceptance/workflow-drivers.md` gaps (WD-07/WD-08 high, DS-05 high, WD-03 medium, DS-08 medium), relayed by an external orchestrator's manager on 2026-11-28 and folded into this card on the developer's run request._
- **Exercise both drivers** -- Run or harvest the matrix's rows (the record exists; this task fills it). Use real host-managed workspaces and approved accounts with the harnesses the owner uses for each stage; retain the bound PR and workspace, test stale/partial/held handoffs, confirm next-stage consumption from artifacts across sessions, include the host-attribution check deferred from Track 26A, and count operator interventions. _~200 documentation lines._ (L)
- **Include installed `/docs-ship` acceptance** -- Run a real docs-only PR through classification, a no-write classification hand-back, selected tests once, same-tree test-record reuse, final receipt hash, policy bump and `docs-ship/v1` without merging, and its interactive merge question; include one Sonnet-class run and one `/roadmap` handoff, and compare work/wait wall time with a recent docs PR shipped through the ordinary path. _~40 lines._ (S)
- **Close the Track 93A spot-check gaps in the matrix** -- Amend rows `WD-07` and `WD-08` (high: strip trust markers from unattested prompts as well as attested ones), `DS-05` (high: prove that no merge command ran, not only that the PR is unmerged), `WD-03` (medium: require the stage-run row an interrupted first segment writes) and `DS-08` (medium: read back `model_source` beside `model`) in `docs/acceptance/workflow-drivers.md`, and capture that evidence in the runs. _~30 lines._ (S)

### Group 125: 1.0 qualification — measured stage cost and optimization decisions

_Depends on: Group 124_

**This group delivers:** Expected cost per stage with an adopt, reject or insufficient-evidence decision for every candidate optimization and the opted-in policy records' after fields filled, completing the final 1.0 SPEC O6 acceptance evidence.

##### Track 125A: Measure each stage's cost and decide each optimization
_4 tasks . ~500 LOC incl. tests . medium risk_
_id: wi-b1f0bd_
**Outcome:** The owner can reproduce an offline report of each stage's measured cost (model work, tool/CI/human waits, reuse and rework), read a documented expected cost per stage, and see an adopt, reject or insufficient-evidence decision for every candidate optimization.
**Problem:** [SPEC](SPEC.md) O6.1–O6.3 cannot be accepted for 1.0.0 without a reproducible offline stage-cost report, published per-stage expected costs, formal adopt/reject/insufficient-evidence decisions for every efficiency-program candidate, and filled after fields in the opted-in policy acceptance records.
**Supports:** [SPEC](SPEC.md) O6.1–O6.3 (owner, 2026-11-07: P1 joins the 1.0 outcomes with this finish line, and this Track gains the expected stage cost).
**Acceptance:**
1. A reproducible offline report (`scripts/workflow-efficiency-report.py`) from sanitized projections separates DOCS/FULL/release-only paths, diff/task size, repo/host, run mode, skill version, waits and fresh versus resumed runs, reports sample size and missingness, and is covered by fixtures and `tests/workflow-efficiency-report.test.ts`.
2. A documented expected cost per stage (wall time and model usage, with sample size and unknowns) is published in `docs/acceptance/workflow-efficiency.md`.
3. Each efficiency-program candidate — including first-cycle overlap (69A), fold, delegation, the docs-only selection and the review run-state redesign (E15, whose adopt decision is Track 86A's record and whose post-default `insufficient-evidence` remeasurement and bounded next measurement are Track 94F's record in `docs/acceptance/review-run-state.md` §5) — receives measured evidence or a named evidence gap and an adopt, reject or insufficient-evidence decision with its follow-up mapped to existing Future items.
4. The unknown after fields in `docs/acceptance/review-fix-policy.md` (Tracks 33A, 51A and 75A, including installed-agent judgment of 75A's shown evidence and post-audit change classes) and `docs/acceptance/external-gate.md` (three after wall times) are filled from real opted-in runs or named as evidence gaps, with no review gate, model choice or default changed by the study itself.
_touches: scripts/workflow-efficiency-report.py (new), tests/workflow-efficiency-report.test.ts (new), tests/fixtures/workflow-efficiency/ (new), tests/helpers/touchfiles.ts, docs/acceptance/workflow-efficiency.md (new), docs/acceptance/review-fix-policy.md, docs/acceptance/external-gate.md_
_blocked-by: Track 67A, Track 52A, Track 77A, Track 75A, Track 75B, Track 86A, Track 94F, wi-9d6cf2_
**Scheduling:** Placed last (Group 125) under both the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last.") and its technical prerequisite on Track 124C (`wi-9d6cf2`): by design, this study changes no review gate, model choice or default itself — it delivers the SPEC O6.1–O6.3 offline cost report and formal adopt/reject/insufficient-evidence decisions from real runs supplied by Track 124C (and reads Tracks 86A and 94F instead of repeating them). Kept whole as one 4-task card under Track 101B's 0-to-1 and same-files exceptions (and the 2026-10-26 card-size rule): it stands up a greenfield offline report script, test and fixture set and reads the report the baseline builds. Its edge on Track 94F is satisfied (PR #299, `f6b4267`, docs-only: verdict `insufficient-evidence` with a bounded next measurement). Session weight 6. Labelled 122A before the 2026-12-04 regeneration (121A before 2026-12-02, 116A before 2026-12-01, 114A/111A before 2026-11-29).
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

Group display adjacency (from the packer's DEPENDS output, bins 1–7 named Groups 119–125 — display only, not a launch gate):
```
- Group 119 ← {}
- Group 120 ← {119}
- Group 121 ← {119, 120}
- Group 122 ← {121}
- Group 123 ← {122}
- Group 124 ← {119, 120, 121, 122, 123}
- Group 125 ← {124}
```

Track detail per group:
```
Group 119: Pre-apply roadmap-gh hardening ∥ review-state safety ∥ GIT_* telemetry isolation ∥ audit --scan-state ∥ docs & type-check repairs
  +-- Track 119A .......... ~M . 3 tasks   (roadmap-gh contract/auth-env/state-root hardening ahead of Track 118A-1b)
  +-- Track 119B .......... ~S . 3 tasks   (review-state validation, commit-binding & file safety; novel tier)
  +-- Track 119C .......... ~M . 1 task    (Python telemetry & workflow-metrics GIT_* env isolation)
  +-- Track 119D .......... ~M . 1 task    (roadmap-audit --scan-state state.ts parser fix)
  +-- Track 119E .......... ~S . 1 task    (docs/installation.md broken drained-intake links; docs-only)
  +-- Track 119F .......... ~S . 1 task    (tests/helpers/skill-budgets.ts ExpectedSetupSkill export)

Group 120: Plan backend 3a — roadmap-gh apply executor ∥ TypeScript GIT_* env isolation
  +-- Track 120A .......... ~L . 2 tasks   (Track 118A-1b apply executor; waits only on 119A; novel tier; post-merge LIVE1)
  +-- Track 120B .......... ~M . 1 task    (six remaining TS Git helpers GIT_* env isolation; waits on 119B, 119D)

Group 121: Plan backend 3b — /roadmap mirror-mode branch ∥ compatibility catalog & personal-identifier scrubber
  +-- Track 121A .......... ~M . 1 task    (Track 118A-2 /roadmap mirror-mode branch; waits on 120A + LIVE1; release 2 of 3)
  +-- Track 121B .......... ~S . 1 task    (docs/compatibility.md workflow-metrics v:3/v:4 row; waits on 120A, 119C)
  +-- Track 121C .......... ~S . 1 task    (unify findPersonalIdentifiers scrubber; waits on 120A)

Group 122: Plan backend 4 — GitHub-canonical mode and intake
  +-- Track 122A .......... ~L . 2 tasks   (formerly 119A; novel tier; waits on 121A, 121B, 121C)

Group 123: Plan backend 5 — two-way migration with a round-trip gate
  +-- Track 123A .......... ~L . 3 tasks   (formerly 120A; novel tier; waits on 122A; completes release 3 of 3)

Group 124: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification
  +-- Track 124A .......... ~M . 2 tasks   (1.0-only; formerly 121A; U1–U3 open; waits on Groups 119–123)
  +-- Track 124B .......... ~S . 3 tasks   (1.0-only; formerly 121B; remaining review runs + by-hand readbacks)
  +-- Track 124C .......... ~L . 3 tasks   (1.0-only; formerly 121C; two-driver matrix + Track 93A spot-check gaps)

Group 125: 1.0 qualification — measured stage cost and optimization decisions
  +-- Track 125A .......... ~L . 4 tasks   (1.0-only; formerly 122A; offline O6 cost study, follows 124C)
```

**7 Groups / 17 Tracks remaining**, 0 declared in progress.

Only owner-confirmed acceptance in PROGRESS can satisfy a stage/checkpoint.

## Future

Deferred: docs/roadmap-future.md (343 items)

## Shipped

History: docs/roadmap-shipped.md
