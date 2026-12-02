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

**Order.** The 2026-12-02 regeneration (after PR #356, `7920e7d`, `v0.142.1`)
ran on the developer's word (verbatim, 2026-12-01/02: "go"), relayed by an
external orchestrator's manager. The developer's standing priority rules
(verbatim) continue to govern ordering: "Anything purely for 1.0 spec reqs and
no other benefit should be last." and "I said the tracks that are purely
qualification for 1.0 are last. If I have to test something for a track that
otherwise does something useful, that's OK." About the qualification Tracks the
developer added (verbatim): "110a - 110c are super onerous on me, they require
tons of work on my part. And they aren't that important, that's why they're
last." Under those rules:
- **In Progress** is empty (no declared active pins; Track 114B shipped in
  `v0.141.0`, Track 115A in `v0.141.1`, Track 116A in `v0.142.0` and Track 116B
  in `v0.142.1`).
- **Groups 117–120** hold the four remaining plan-backend Tracks requested by an
  external orchestrator (consumer request E6), placed ahead of the 1.0
  qualification Groups on the developer's word (verbatim, 2026-12-01: "4 after
  group 114 is fine", and 2026-12-01/02: "go"). They are later work beyond the
  1.0 target (SPEC names no plan backend), not a 1.0 gate, and run one after
  another: the scrubbed external consumer roadmap fixture moved out of Track
  115A on the developer's "Own roadmap now" (117A, waiting on the external
  requester to deliver the fixture), mirror mode (118A), GitHub-canonical mode
  and intake (119A) and two-way migration (120A).
- **Groups 121 and 122** keep the four purely-1.0-qualification Tracks last.
  Their waits on every efficiency, defect-repair and plan-backend Track (now
  shipped through 116B, plus remaining 117A–120A) are explicit priority-ordering
  edges written on their own cards (no shared files). Because those edges put
  the qualification Tracks after the plan-backend Tracks, the plan-backend work
  delays 1.0 qualification in practice; dropping the remaining plan-backend
  edges from 121A–121C is the developer's call and would let qualification run
  beside them. 121A, 121B and 121C then run in parallel; 122A follows 121C,
  whose real runs it measures.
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

**Labels.** The 2026-12-02 regeneration records four shipped Tracks — 114B
(`wi-f7c57e`, PR #353 `90ca9dc` `v0.141.0`), 115A (`wi-3316d3`, PR #354
`5ff1eb1` `v0.141.1`), 116A (`wi-c91ee1`, PR #355 `079cab7` `v0.142.0`, capped
release) and 116B (`wi-b99797`, PR #356 `7920e7d` `v0.142.1`, capped release;
carded directly on the developer's "116B - yes" without a prior ROADMAP.md
entry) — retiring Groups 114, 115 and 116 by tombstone. No active pins are
declared (`## In Progress` is empty). New Track 117A (`wi-1fb285`, scrubbed
external consumer roadmap fixture moved out of Track 115A on "Own roadmap now")
takes Group 117 ahead of mirror mode, and idle Current Plan labels recycle in
packer order: 117A → 118A (`wi-dfc9dc`), 118A → 119A (`wi-5d4338`),
119A → 120A (`wi-0dbe76`), 120A → 121A (`wi-4732d3`), 120B → 121B (`wi-8b4a30`),
120C → 121C (`wi-9d6cf2`) and 121A → 122A (`wi-b1f0bd`), with work-item IDs
unchanged.
Shipped numbers through 116 are reserved by tombstones; 64 was never a roadmap
Group.

Target: [SPEC](SPEC.md) O1–O6, 1.0.0 as the owner's own real use by hand and
through an orchestrator; audience ceiling potentially-public. No workspace host
or orchestrator is required; support claims name only exercised combinations.
Implementation, installed/operator evidence and owner acceptance remain
distinct. No new spend or unattended merge is authorized.


## In Progress

_(none)_

## Current Plan

_tombstone: 17, 19, 20, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 47, 48, 49, 50, 51, 52, 57, 58, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 100, 101, 102, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116_

### Group 117: Plan backend 1b — scrubbed external consumer roadmap fixture

_Depends on: none_

**This group delivers:** A scrubbed external consumer roadmap fixture and its golden outputs locked under `tests/fixtures/plan-backend-golden/`, completing the external-fixture half of requester condition 2 before the first GitHub write path lands (Track 117A; waits on the external requester to deliver the scrubbed roadmap).

##### Track 117A: Add the scrubbed external consumer roadmap fixture to the files-mode golden suite
_1 task . ~100 LOC incl. fixtures . low risk_
_id: wi-1fb285_
**Outcome:** Once the external requester delivers a scrubbed copy of a real external consumer's roadmap, its `bin/roadmap-pack`, `bin/roadmap-audit` and `bin/roadmap-id migrate --dry-run` stdout bytes are locked in `tests/plan-backend-golden.test.ts` beside `repo-snapshot`, so mirror mode and every later plan-backend Track prove files mode unchanged on a real external consumer plan as well as this repository's own snapshot.
**Supports:** Later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate (SPEC names no plan backend); protects O2 planning contracts (O2.2) and fulfills the external-fixture half of consumer request E6 condition 2 moved out of Track 115A on the developer's word ("Own roadmap now") and carded ahead of mirror mode on the developer's word (verbatim, 2026-12-01/02: "go").
**Done when:** (1) The external requester supplies the real consumer roadmap and only a scrubbed copy (no names, logins, email addresses, hostnames, home paths, store or item IDs, token prefixes or personal tooling names) enters the work tree under a generic fixture directory (`tests/fixtures/plan-backend-golden/consumer-snapshot/`, with `files/` and checked-in `pack.expected.txt`, `audit.expected.txt` and `id-migrate.expected.txt` seeded via `UPDATE_SNAPSHOTS=1`). (2) `tests/plan-backend-golden.test.ts` discovers and asserts the new fixture alongside `repo-snapshot` with raw-byte comparison and `findPersonalIdentifiers` plus manual review of names and project-specific prose, keeping all Track 115A/116B tests green. (3) No product code changes, and `tests/helpers/touchfiles.ts` and `.gstack/pregate.json` already select `tests/plan-backend-golden.test.ts` for `tests/fixtures/plan-backend-golden/**`.
_touches: tests/fixtures/plan-backend-golden/consumer-snapshot/ (new), tests/plan-backend-golden.test.ts_
_blocked-by: wi-3316d3, wi-b99797_
**Scheduling:** Developer-requested later work (consumer request E6), not a 1.0 gate. External-input gate ahead of mirror mode (Track 118A, `wi-dfc9dc`): **waits on the external requester to deliver the scrubbed roadmap** — do not synthesize a fake external roadmap or start implementation before the requester delivers it. Both technical prerequisites have shipped: Track 115A (`wi-3316d3`, PR #354, `v0.141.1`, golden harness) and Track 116B (`wi-b99797`, PR #356, `v0.142.1`, hardened identifier guard and raw-byte capture). One-task card per Track 101B. Directory name `consumer-snapshot/` is a generic placeholder and the plan's choice (must stay generic kebab-case per `tests/plan-backend-golden.test.ts`).
_Source: developer scope amendment on Track 115A ("Own roadmap now", touchpoint `2c1a3d7f`; PR #354 body: "The separate external-consumer fixture remains a prerequisite for Track 117A") and developer decision (verbatim, 2026-12-01/02: "go", to the question "Run a roadmap regeneration now (record PR) to record Tracks 115A-116B, place 116B and the scrubbed-fixture prerequisite, and file 116B's 12 minor findings?")._
_read-first: tests/plan-backend-golden.test.ts, tests/fixtures/plan-backend-golden/repo-snapshot/, CLAUDE.md (Consumer independence, Testing)_
- **Scrubbed external consumer fixture and goldens** -- Add the requester-supplied scrubbed external roadmap under `tests/fixtures/plan-backend-golden/consumer-snapshot/`, seed its three byte-for-byte golden outputs with `UPDATE_SNAPSHOTS=1`, assert its presence alongside `repo-snapshot` in `tests/plan-backend-golden.test.ts`, and verify scrubbing manually and via the identifier guard. _~100 lines plus fixtures._ (M)

### Group 118: Plan backend 3 — mirror mode

_Depends on: Group 117_

**This group delivers:** Mirror mode: the plan stays canonical in files while `/roadmap` publishes it to GitHub Issues and a Project through an idempotent, resumable, freshness-gated apply after the user approves the shown diff, with all GitHub-mode instructions in a reference loaded only in that mode (Track 118A; staged release 2 of 3).

##### Track 118A: Mirror a files plan to GitHub Issues and a Project through an idempotent, freshness-gated apply
_2 tasks . ~400 LOC incl. tests . high risk_
_id: wi-dfc9dc_
**Outcome:** A project that sets `mirror` keeps its plan canonical in files while `/roadmap` publishes it to GitHub Issues and one Project per repository once the user approves the shown diff; the apply is idempotent and resumable (a retry never duplicates an issue) and aborts entirely if anything on GitHub moved since the pull.
**Supports:** Later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate; consumer request E6 stage 2 (mirror), requester conditions 1–4 and 6. Developer decision (verbatim, 2026-12-01): "4 after group 114 is fine".
**Done when:** (1) `bin/roadmap-gh apply` writes only the approved minimal diff through batched `gh api graphql` calls, marks each issue with its hidden `wi-<hex>` marker so a retry finds the issue instead of creating another, resumes after an interruption, aborts the whole apply when its freshness gate finds any change since the pull, and writes nothing without the explicit approval the skill obtains. (2) `skills/roadmap.md` gains one branch that, only for a non-`files` backend, loads new `skills/references/roadmap/mode-github.md` (digest-checked through the preamble) holding every GitHub-mode instruction; the files-mode prompt is unchanged apart from that branch and Track 115A's and Track 117A's golden tests still pass. (3) Tests cover idempotent retry, resume, the freshness abort, a refused or failed write leaving a recoverable state, and the branch's load rule (`tests/skill-protocols-roadmap.test.ts`, `tests/skill-references.test.ts`); skill budgets and reference digests stay valid. (4) `docs/plan-backends.md` and `docs/skill-references.md` document mirror mode, `docs/compatibility.md` marks it New/Beta, and nothing names a personal identifier.
_touches: src/roadmap-gh/, tests/roadmap-gh.test.ts, tests/fixtures/roadmap-gh/, skills/roadmap.md, skills/references/roadmap/mode-github.md (new), tests/skill-protocols-roadmap.test.ts, tests/skill-references.test.ts, docs/plan-backends.md, docs/skill-references.md, docs/compatibility.md_
_blocked-by: wi-c91ee1, wi-b99797, wi-1fb285_
**Scheduling:** Developer-requested later work, not a 1.0 gate. The first GitHub write path (an outward action under the user's own credentials), so it is a **trust-boundary Track planned at novel tier**. Prerequisites: Track 116A (`wi-c91ee1`, PR #355, `v0.142.0`, shipped; same-code edge on `src/roadmap-gh/`, its tests, fixtures and docs), Track 116B (`wi-b99797`, PR #356, `v0.142.1`, shipped; read-path hardening on `src/roadmap-gh/`) and Track 117A (`wi-1fb285`, scrubbed external consumer roadmap fixture moved out of Track 115A on "Own roadmap now"). Kept whole above about 300 lines because the write path and the skill branch that gates it on approval cannot ship apart (an apply with no approving caller, or a branch with nothing to call). Size caps (session weight 6) keep Future recorded test gaps (`wi-b6ea38`, `wi-899c8b`, `wi-146d4f`, and the existing `skills/roadmap.md` / `tests/skill-protocols-roadmap.test.ts` / `tests/skill-references.test.ts` gaps) out of this card; planning should also review the open `src/roadmap-gh/` Future items from Track 116A/116B (`wi-54cf8c`, `wi-6f25ea`, `wi-f26870`, `wi-cc1779`, `wi-b3ce0d`) before enabling GitHub mutations. Labelled 117A before the 2026-12-02 regeneration.
_Source: consumer request E6 (store message `48d7e066`, 2026-11-30); the requester's conditions 3 and 4; carded on the developer's word (verbatim, 2026-12-01): "4 after group 114 is fine"; prerequisites updated on the developer's word (verbatim, 2026-12-01/02): "go"._
_read-first: skills/roadmap.md (Deferred work, GitHub backlog filing), skills/references/roadmap/conditional-deferred-migration.md, docs/skill-references.md, docs/plan-backends.md_
- **Idempotent, resumable, freshness-gated apply** -- Implement `apply` with batched GraphQL writes, hidden markers, resume and the whole-apply freshness abort in `src/roadmap-gh/`, with recorded-response tests. _~280 lines incl. tests._ (L)
- **Skill branch and mode-only reference** -- Add the single non-`files` branch to `skills/roadmap.md` and the digest-checked `mode-github.md` reference with mirror-mode steps (pull, run `/roadmap` on the staging files, show the diff, apply on approval), protocol and reference tests, and docs. _~120 lines incl. tests._ (M)

### Group 119: Plan backend 4 — GitHub-canonical mode and intake

_Depends on: Group 118_

**This group delivers:** GitHub-canonical mode, where the plan lives in GitHub and `/roadmap` runs unchanged on staging files rebuilt from each pull, with intake records filed as issues by source and recorded test gaps rolled up per module (Track 119A; staged release 3 of 3 begins).

##### Track 119A: Keep a project's plan canonical in GitHub and route intake to issues
_2 tasks . ~380 LOC incl. tests . high risk_
_id: wi-5d4338_
**Outcome:** A project that sets `github` keeps its plan canonical in GitHub: `/roadmap` pulls it into staging files, runs pack, audit, ID and renumber on them unchanged, and applies the approved diff back; intake items become issues by source (manual and encountered-failure items, approved `/full-review` clusters, pair-review and investigate items), and recorded review test gaps become a few per-module roll-up issues.
**Supports:** Later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate; consumer request E6 stage 3 (github), requester conditions 1–4 and 6. Developer decision (verbatim, 2026-12-01): "4 after group 114 is fine".
**Done when:** (1) In `github` mode the GitHub state is the canonical plan: staging files are rebuilt from a pull on each run, plan membership is the sync's ID map and trusted-login authorship, and Track 118A's apply writes the approved diff behind the freshness gate. (2) In `github` mode, `/roadmap`'s drain files each intake record as an issue by its source (a per-module roll-up for `test-gaps=record` items) and removes the local record only after the filing reads back; a failed filing stays local. All of it is described only in `mode-github.md`. (3) Tests cover membership filtering (an untrusted author, an unmapped issue), staging rebuilds, intake routing and roll-up, and failed-filing retention; Track 115A's and Track 117A's golden tests are unchanged and skill budgets and reference digests stay valid. (4) `docs/plan-backends.md` documents GitHub-canonical mode, `docs/compatibility.md` marks it New/Beta, and nothing names a personal identifier.
_touches: src/roadmap-gh/, tests/roadmap-gh.test.ts, tests/fixtures/roadmap-gh/, skills/roadmap.md, skills/references/roadmap/mode-github.md, tests/skill-protocols-roadmap.test.ts, docs/plan-backends.md, docs/compatibility.md_
_blocked-by: wi-dfc9dc_
**Scheduling:** Developer-requested later work, not a 1.0 gate. GitHub write path (issue filing and plan writes), so **planned at novel tier**. Prerequisite and same-code edge on Track 118A (`wi-dfc9dc`; `src/roadmap-gh/`, `mode-github.md` and its tests). `skills/roadmap.md` changes only for the reference's `--expect` digest. Two tasks kept together under Track 101B's 0-to-1 exception: GitHub-canonical mode's first version and its intake path share the membership and apply rules. Track 120A completes the github release with both migration directions. Labelled 118A before the 2026-12-02 regeneration.
_Source: consumer request E6 (store message `48d7e066`, 2026-11-30), including its intake-by-source rule; carded on the developer's word (verbatim, 2026-12-01): "4 after group 114 is fine"._
_read-first: docs/source-tag-contract.md, src/audit/lib/intake-files.ts, skills/references/roadmap/mode-github.md, docs/plan-backends.md_
- **GitHub-canonical plan** -- Rebuild staging from each pull, enforce membership, and apply approved diffs back in `src/roadmap-gh/`, with the mode steps in `mode-github.md` and tests. _~240 lines incl. tests._ (L)
- **Intake as issues** -- File intake records as issues by source with per-module test-gap roll-ups, deleting a local record only after read-back, with tests. _~140 lines incl. tests._ (M)

### Group 120: Plan backend 5 — two-way migration with a round-trip gate

_Depends on: Group 119_

**This group delivers:** Mechanical migration between files and GitHub in both directions, each with a dry run, flipping the backend setting only when a round trip reproduces the plan exactly (Track 120A; completes staged release 3 of 3).

##### Track 120A: Migrate a plan between files and GitHub in both directions behind a round-trip equality gate
_3 tasks . ~360 LOC incl. tests . high risk_
_id: wi-0dbe76_
**Outcome:** A project can move its plan from files to GitHub (backfill, round-trip check, then flip the setting) or from GitHub back to files (pull, round-trip check, then flip, optionally closing or archiving the issues), each with a dry run, and neither direction flips unless the round trip reproduces the plan exactly.
**Supports:** Later work beyond [SPEC](SPEC.md)'s 1.0 target, not a 1.0 gate; consumer request E6 requester condition 5 (both migration directions with the round-trip gate), with conditions 1–4 and 6. Developer decision (verbatim, 2026-12-01): "4 after group 114 is fine".
**Done when:** (1) A round-trip gate compares the plan through files → GitHub → files and GitHub → files → GitHub and refuses the flip on any difference, printing it. (2) `files -> github` backfills through Track 118A's apply, runs the gate, then flips the setting; `github -> files` pulls, writes the files plan, runs the gate, then flips, closing or archiving issues only after the flip and only when asked; each direction has a dry run that writes nothing locally or on GitHub. (3) Tests cover both directions, a failing gate leaving the setting and both copies unchanged, interruption and retry, and the dry runs, including a round trip of Track 117A's (`wi-1fb285`) scrubbed external consumer roadmap; Track 115A's and Track 117A's golden tests are unchanged. (4) `docs/plan-backends.md` documents both migrations and recovery, `mode-github.md` carries the skill steps, `docs/compatibility.md` marks migration New/Beta, and nothing names a personal identifier.
_touches: src/roadmap-gh/, tests/roadmap-gh.test.ts, tests/fixtures/roadmap-gh/, skills/roadmap.md, skills/references/roadmap/mode-github.md, tests/skill-protocols-roadmap.test.ts, docs/plan-backends.md, docs/compatibility.md_
_blocked-by: wi-5d4338_
**Scheduling:** Developer-requested later work, not a 1.0 gate. GitHub write path (backfill, issue closing or archiving), so **planned at novel tier**. Prerequisite and same-code edge on Track 119A (`wi-5d4338`; a migration flips into GitHub-canonical mode, and both edit `src/roadmap-gh/` and `mode-github.md`). Three tasks kept together under the same-files exception: both directions share the round-trip gate, fixtures and reference text, and splitting them would force strictly sequential PRs on the same files. Labelled 119A before the 2026-12-02 regeneration.
_Source: consumer request E6 (store message `48d7e066`, 2026-11-30), the requester's condition 5; carded on the developer's word (verbatim, 2026-12-01): "4 after group 114 is fine"._
_read-first: docs/plan-backends.md, skills/references/roadmap/mode-github.md, tests/plan-backend-golden.test.ts_
- **Round-trip gate and dry runs** -- Compare plans across both round trips, refuse a flip on any difference, and add the dry-run mode. _~120 lines incl. tests._ (M)
- **files -> github** -- Backfill through the apply path, gate, then flip the setting, with tests. _~120 lines incl. tests._ (M)
- **github -> files** -- Pull, write the files plan, gate, flip, then optionally close or archive issues, with tests. _~120 lines incl. tests._ (M)

### Group 121: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification

_Depends on: Group 117, Group 118, Group 119, Group 120_

**This group delivers:** Purely 1.0 SPEC acceptance evidence, run in parallel after every efficiency, defect-repair and plan-backend Track lands: closure of the open U1–U3 install/upgrade qualification gaps on the shipped upstream-aligned upgrade flow with pinned-reference recovery (121A), the remaining real review records and non-Claude by-hand run-mode readbacks (121B), and real by-hand and orchestrated workflow evidence on the holds-first matrix, including the four rows the Track 93A spot check missed (121C).

##### Track 121A: Qualify install, upgrade and recovery on the owner's machines
_2 tasks . ~100 LOC . medium risk_
_id: wi-4732d3_
**Outcome:** The owner can install, onboard, upgrade and recover a working skill set on a fresh machine from the published instructions, with end-to-end evidence of loaded skill identity and a real legacy four-part upgrade through the default remote.
**Supports:** [SPEC](SPEC.md) O1 (all three criteria) and O5.2; the preserved published three-part upgrade obligation from Track 28A planning (2026-10-23), whose trigger was met by `v0.48.0`.
**Done when:** `docs/acceptance/install-upgrade.md` closes the three open checks left after PR #303 (`5da0ec8`) and PR #321 (`273dd1a`): (1) **U1** — authenticated onboarding and loaded skill identity verified on the exercised Claude Code and Codex profiles after install/upgrade; (2) **U2** — a real legacy four-part install (`v0.47.0.0`) upgraded through the default remote (`https://github.com/kbitz/gstack-extend.git`) following the Task 2 owner runbook, plus released-updater stable-channel qualification, with offered and installed commit/tag identity, v2/v4 reader compatibility, working recovery and unchanged user state (or an explicit recorded owner waiver); and (3) **U3** — disposition of open defects 7 (same-version `JUST_UPGRADED`) and 9 (duplicate `~/.local/bin` tip) and owner confirmation before O1 counts in `docs/PROGRESS.md`.
_touches: docs/acceptance/install-upgrade.md_
_blocked-by: Track 70A, Track 28A, wi-b9f147, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e, wi-3316d3, wi-c91ee1, wi-b99797, wi-1fb285, wi-dfc9dc, wi-5d4338, wi-0dbe76_
**Status (2026-12-02):** Not done; gaps U1–U3 and released-updater qualification stay open. Track 105A shipped the upstream-aligned upgrade flow (PR #324, `a950216`, `v0.127.0`), and its PR body routes live host qualification of that flow here, naming this Track by its former label 106A. PR #303 (`5da0ec8`, merged 2026-11-23, docs-only, no release) created `docs/acceptance/install-upgrade.md` covering isolated scratch-HOME fresh install and onboarding (`v0.111.0`, `54fd6df`), the live `v0.112.2` (`39c2b0c`, PR #300) Bun prerequisite re-check, one-release upgrade preservation (`v0.110.1` → `v0.111.0`), per-file recovery and rollback/resume; PR #321 (`273dd1a`, `v0.124.0`, Track 102B) added a candidate-driven stable-channel upgrade check against the public remote while keeping released-updater qualification and U1–U3 open. On the developer's "SHIP WITH GAPS OPEN" decision (PR #303, touchpoint `1777c7d5`, bound to `51813798`), U1, U2 (Task 2 published legacy upgrade — open failure) and U3 (owner confirmation of O1) were deferred as PR #303 readiness gates and remain open acceptance obligations here.
**Scheduling:** Placed in the final qualification wave (Group 121) under the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last."; "I said the tracks that are purely qualification for 1.0 are last. If I have to test something for a track that otherwise does something useful, that's OK."): this Track changes no code or workflow efficiency and exists solely for SPEC O1/O5.2 acceptance evidence. Its technical edges on Track 70A (`v0.72.0`), Track 28A (`v0.47.0.0`), Track 102B (`wi-b9f147`, `v0.124.0`) and Track 105A (`wi-2633cf`, `v0.127.0`) are satisfied, and its edge on Track 113C (`wi-97fa0d`, part 1 shipped in `v0.139.1`: digest-pinned reference recovery from Git history) is satisfied, and O1 qualification exercises that upgrade behaviour; the versioned-install half of 113C is in Future (`wi-7c814b`) and does not gate this Track; its edges on shipped Tracks through 116B (all satisfied, including 114B, 115A, 116A and 116B) and the four remaining plan-backend Tracks 117A–120A (`wi-1fb285`, `wi-dfc9dc`, `wi-5d4338`, `wi-0dbe76`; developer, 2026-12-01: "4 after group 114 is fine", 2026-12-01/02: "go") are priority-ordering edges only (no shared files) keeping purely-1.0 qualification after all efficiency, defect-repair and plan-backend Tracks. Kept whole as a 2-task owner-acceptance documentation card under Track 101B's same-files exception (both tasks update `docs/acceptance/install-upgrade.md` during one owner install/upgrade qualification session). Candidate or `file://`-remote proof does not satisfy U2. Kept separate from 121B and 121C because their acceptance files are disjoint, so all three run in parallel. Labelled 120A before the 2026-12-02 regeneration, 115A before the 2026-12-01 regeneration, 113A before the 2026-11-29 regeneration (110A before the 2026-11-29 promotion regeneration).
_read-first: docs/acceptance/install-upgrade.md, docs/installation.md, docs/acceptance/release-compatibility.md_
- **Close U1 authenticated onboarding and loaded-skill identity** -- Run a first skill invocation in authenticated Claude Code and Codex sessions after install/upgrade and record loaded revision parity and any open gaps. _~35 lines._ (S)
- **Close U2 published legacy four-part upgrade and U3 owner confirmation** -- Run the Task 2 owner runbook in `docs/acceptance/install-upgrade.md` against the default remote (or record an explicit owner waiver), disposition open defects 7 and 9, and capture owner O1 confirmation for PROGRESS. _~65 lines._ (M)


##### Track 121B: Record the owner's remaining real review runs and by-hand run-mode readbacks
_3 tasks . ~120 LOC . low risk_
_id: wi-8b4a30_
**Outcome:** The owner can see from dated records that a by-hand review with no caller lines still runs as before, that the attacker parts run with per-part models when an orchestrator delegates them, that tools-mode delegation works on an installed release, and that a stage run by hand in Codex, Muse, Grok Build or Antigravity reads back with the run mode the shared rule promises.
**Supports:** [SPEC](SPEC.md) O6 and P1, O6.1, O3.3 (the by-hand driver's evidence) and O4.4. The remainder of the earlier Track 80D (PR #256, `v0.94.2`), which left attacker-parts PM1 and PM2 and tools-mode PM1 pending; the open acceptance of Track 72B (PR #221) and the post-release PM1 of the owner-approved tools-mode plan (PR #229); and the post-merge by-hand readbacks left pending by Track 90B (PR #283; Cursor discharged on 2026-11-21), Track 94J (PR #305, `v0.115.0`, qualifying Grok Build as `user-directed`/`terminal-session`) and Track 95B (PR #308, `v0.116.0`, qualifying Antigravity as `user-directed`/`terminal-session`).
**Done when:** (1) `docs/acceptance/attacker-parts.md` records PM1 (one real by-hand `/review-and-prep` with no `Review policy:` or `Review delegates:` line, read back as unchanged, with its invocation and receipt retained) and PM2 (one orchestrated run with `delegate=adversarial,red-team` mapping the two parts to different providers or models, with its `Delegated part:` lines, v3 attempts, `found_by` labels and any fallbacks), each with date, revision, host and harness versions and PR. (2) `docs/acceptance/delegate-tools-mode.md` records its PM1 installed paired run and names the exact reviewed content its earlier dry-run evidence covers. (3) Each pending non-Claude row in `docs/acceptance/hand-use-telemetry.md`'s "Pending post-merge by-hand readbacks" (Codex, Muse, Grok Build — updated from its pre-94J `harness-unqualified` expectation to `user-directed`/`terminal-session` per Track 94J — plus Antigravity per Track 95B; the Cursor row stays discharged with "Cursor support dropped 2026-11-21") is run by hand and read back through `gstack-extend-telemetry report --by-host` and the ledger's `agent`, `run_mode` and `run_mode_source`, or stays pending with the reason. (4) A failed, unavailable or wrongly read-back run stays recorded as open, never as passed, and a wrong read-back is filed as a defect.
_touches: docs/acceptance/attacker-parts.md, docs/acceptance/delegate-tools-mode.md, docs/acceptance/hand-use-telemetry.md_
_blocked-by: Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e, wi-3316d3, wi-c91ee1, wi-b99797, wi-1fb285, wi-dfc9dc, wi-5d4338, wi-0dbe76_
**Scheduling:** Placed in the final qualification wave (Group 121) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely to close SPEC O6.1/O3.3/O4.4 acceptance records. Its edges on shipped Tracks through 116B (all satisfied, including 114B, 115A, 116A and 116B) and the four remaining plan-backend Tracks 117A–120A (`wi-1fb285`, `wi-dfc9dc`, `wi-5d4338`, `wi-0dbe76`; developer, 2026-12-01: "4 after group 114 is fine", 2026-12-01/02: "go") are priority-ordering edges only (no shared files), and 109B (shipped) also keeps this Track's real `/review-and-prep` runs in recorded run state; its technical edges on Track 94J (`v0.115.0`, PR #305) and Track 95B (`v0.116.0`, PR #308, item `d574f7e2`) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B (purely documentation evidence records, not changes to existing code paths). It gates no other Track. PM2 already has partial observations (PRs #250 and #253 and a consumer repository's review) and waits only on harness CLI version provenance, which the run's operator can record from the harness at run time; tools-mode PM1 waits on the orchestrator's paired tools-mode run, requested on 2026-11-15. By-hand runs recorded here can also supply rows harvested by Track 121C (`wi-9d6cf2`), and keeping 121B separate from 121A and 121C lets all three disjoint acceptance Tracks run in parallel. Labelled 120B before the 2026-12-02 regeneration, 115B before the 2026-12-01 regeneration, 113B before the 2026-11-29 regeneration (110B before the 2026-11-29 promotion regeneration).
_Source: PR #256's receipt (2026-11-15: "attacker PM1/PM2 and paired tools-mode qualification remain pending"); `docs/acceptance/attacker-parts.md` and `docs/acceptance/delegate-tools-mode.md` (PM rows pending); PR #283's receipt ("post-merge hand-run readbacks PM1–PM4 in Codex, Muse, Grok and Cursor") and `docs/acceptance/hand-use-telemetry.md` (pending Codex, Muse and Grok rows; Cursor discharged 2026-11-21); PR #305's receipt ("Live by-hand readbacks are tracked in Track 94E"); and Track 95B (PR #308, item `d574f7e2`)._
_read-first: docs/delegated-review.md, docs/acceptance/hand-use-telemetry.md, docs/telemetry.md_
- **Attacker parts PM1 and PM2** -- Run and read back one by-hand review with no caller lines, and finish PM2's harness version provenance. _~50 lines._ (S)
- **Tools-mode PM1 and provenance** -- Record the installed paired run and name the content the dry-run record covers. _~40 lines._ (S)
- **By-hand run-mode readbacks** -- Run one stage by hand in each installed non-Claude harness (Codex, Muse, Grok Build, Antigravity) as its row describes and record the readback or the reason it stays pending. _~30 lines._ (S)


##### Track 121C: Qualify the workflow with two real drivers
_3 tasks . ~270 LOC . medium risk_
_id: wi-9d6cf2_
**Outcome:** The owner can carry real work through every stage both by hand and through a real external orchestrator, and the evidence shows what the documented contract actually supports.
**Supports:** [SPEC](SPEC.md) O3.3 and O4.5 (reshaped from the Paseo host Track by the owner, 2026-11-07: "72c ok").
**Done when:** A dated record names host, harness and versions for real runs by both drivers (the owner by hand, and one real external orchestrator), each run read back in telemetry with the correct run mode, covering, between them, a complete plan-to-authorized-release workflow, interrupted resume, manual-testing pause/resume, `/full-review` finish/restart, an explicit negative hold, an external-consumer handoff consumed from artifacts, a cross-session handoff and stale/partial/held handoffs; it counts operator interventions and keeps pending approvals or failures as holds; it includes the installed `/docs-ship` acceptance below; the matrix rows close the four gaps the Track 93A spot check missed (`WD-07` and `WD-08` strip trust markers from unattested prompts too; `DS-05` proves that no merge command ran; `WD-03` records a stage-run row for an interrupted first segment; `DS-08` reads back `model_source` beside `model`); no unexercised combination is claimed.
_touches: docs/acceptance/workflow-drivers.md_
_blocked-by: Track 70A, Track 72C, Track 71E, Track 74A, Track 76A, Track 75A, Track 26A, Track 23I, Track 23A, Track 26B, Track 65A, Track 66A, Track 66B, Track 72A, Track 79A, Track 80B, Track 87A, Track 89A, Track 90A, Track 91A, Track 90B, Track 91B, Track 92A, Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e, wi-3316d3, wi-c91ee1, wi-b99797, wi-1fb285, wi-dfc9dc, wi-5d4338, wi-0dbe76_
**Status (2026-12-02):** Not done; holds stay open (unchanged since PR #291, `bbcdd0a`). PR #291 (`bbcdd0a`, merged 2026-11-22, documentation only, no release) added `docs/acceptance/workflow-drivers.md` as a holds-first matrix of 23 rows (14 `WD-*` and 9 `DS-*`; 0 pass, 23 hold at `8077fa2`), the runbooks for both drivers and seven post-92A telemetry observations. Criteria 1–2 still need the owner's real by-hand runs and one real external orchestrator's runs, each read back in telemetry; no row passes without its own live evidence on `producer_version >= 0.109.0`, and pending approvals or failures stay holds.
**Scheduling:** Placed in the final qualification wave (Group 121) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely for SPEC O3.3/O4.5 acceptance evidence. Its edges on shipped Tracks through 116B (all satisfied, including 114B, 115A, 116A and 116B) and the four remaining plan-backend Tracks 117A–120A (`wi-1fb285`, `wi-dfc9dc`, `wi-5d4338`, `wi-0dbe76`; developer, 2026-12-01: "4 after group 114 is fine", 2026-12-01/02: "go") are priority-ordering edges only (no shared files), and 109B (shipped) also keeps this Track's real `/review-and-prep` runs in recorded run state; all technical blockers through Track 95B (`v0.116.0`, PR #308) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B's same-files exception (all three tasks fill the same `docs/acceptance/workflow-drivers.md` matrix). **Report-only harvest available:** once installed, this Track's by-hand rows can be harvested from the developer's real by-hand runs across Claude, Codex, Muse, Grok Build and Antigravity as a report-only readback step, alongside orchestrated runs. The other developer-run record Tracks (121A, 121B) do not gate this one and run in parallel in Group 121; a run here can supply their rows, and this Track's real runs feed Track 122A (`wi-b1f0bd`). The external orchestrator may stop at a ready PR; a separate authorized run by hand proves landing. No consumer-repo edits, new spend, unattended release or acceptance-by-idle-status. The independently followed onboarding attempt moved to the public-release stage (Future). Labelled 120C before the 2026-12-02 regeneration, 115C before the 2026-12-01 regeneration, 113C before the 2026-11-29 regeneration (110C before the 2026-11-29 promotion regeneration).
_Source: PR #291's holds-first matrix (`bbcdd0a`); the Track 93A spot check's four `docs/acceptance/workflow-drivers.md` gaps (WD-07/WD-08 high, DS-05 high, WD-03 medium, DS-08 medium), relayed by an external orchestrator's manager on 2026-11-28 and folded into this card on the developer's run request._
- **Exercise both drivers** -- Run or harvest the matrix's rows (the record exists; this task fills it). Use real host-managed workspaces and approved accounts with the harnesses the owner uses for each stage; retain the bound PR and workspace, test stale/partial/held handoffs, confirm next-stage consumption from artifacts across sessions, include the host-attribution check deferred from Track 26A, and count operator interventions. _~200 documentation lines._ (L)
- **Include installed `/docs-ship` acceptance** -- Run a real docs-only PR through classification, a no-write classification hand-back, selected tests once, same-tree test-record reuse, final receipt hash, policy bump and `docs-ship/v1` without merging, and its interactive merge question; include one Sonnet-class run and one `/roadmap` handoff, and compare work/wait wall time with a recent docs PR shipped through the ordinary path. _~40 lines._ (S)
- **Close the Track 93A spot-check gaps in the matrix** -- Amend rows `WD-07` and `WD-08` (high: strip trust markers from unattested prompts as well as attested ones), `DS-05` (high: prove that no merge command ran, not only that the PR is unmerged), `WD-03` (medium: require the stage-run row an interrupted first segment writes) and `DS-08` (medium: read back `model_source` beside `model`) in `docs/acceptance/workflow-drivers.md`, and capture that evidence in the runs. _~30 lines._ (S)


### Group 122: 1.0 qualification — measured stage cost and optimization decisions

_Depends on: Group 121_

**This group delivers:** Expected cost per stage with an adopt, reject or insufficient-evidence decision for every candidate optimization and the opted-in policy records' after fields filled, completing the final 1.0 SPEC O6 acceptance evidence.

##### Track 122A: Measure each stage's cost and decide each optimization
_4 tasks . ~500 LOC incl. tests . medium risk_
_id: wi-b1f0bd_
**Outcome:** The owner can reproduce an offline report of each stage's measured cost (model work, tool/CI/human waits, reuse and rework), read a documented expected cost per stage, and see an adopt, reject or insufficient-evidence decision for every candidate optimization.
**Supports:** [SPEC](SPEC.md) O6.1–O6.3 (owner, 2026-11-07: P1 joins the 1.0 outcomes with this finish line, and this Track gains the expected stage cost).
**Done when:** A reproducible offline report from sanitized projections separates DOCS/FULL/release-only paths, diff/task size, repo/host, run mode, skill version, waits and fresh versus resumed runs, and reports sample size and missingness; fixtures cover each split. A documented expected cost per stage (wall time and model usage, with sample size and unknowns) is published. Each efficiency-program candidate, including first-cycle overlap (69A), fold, delegation, the docs-only selection and the review run-state redesign (E15, whose adopt decision is Track 86A's record and whose post-default `insufficient-evidence` remeasurement and bounded next measurement are Track 94F's record in `docs/acceptance/review-run-state.md` §5), has measured evidence or a named evidence gap and an adopt, reject or insufficient-evidence decision with its follow-up mapped to existing Future items. The after fields that opted-in review-policy records still hold as unknown are filled from real opted-in runs where they exist, or named as evidence gaps: `docs/acceptance/review-fix-policy.md` for Tracks 33A, 51A and 75A (including whether an installed agent judged 75A's shown evidence and post-audit change classes as the skill asks) and the three after wall times in `docs/acceptance/external-gate.md`. No review gate, model choice or default changes through the study itself.
_touches: scripts/workflow-efficiency-report.py (new), tests/workflow-efficiency-report.test.ts (new), tests/fixtures/workflow-efficiency/ (new), tests/helpers/touchfiles.ts, docs/acceptance/workflow-efficiency.md (new), docs/acceptance/review-fix-policy.md, docs/acceptance/external-gate.md_
_blocked-by: Track 67A, Track 52A, Track 77A, Track 75A, Track 75B, Track 86A, Track 94F, wi-9d6cf2_
**Scheduling:** Placed last (Group 122) under both the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last.") and its technical prerequisite on Track 121C (`wi-9d6cf2`): by design, this study changes no review gate, model choice or default itself — it delivers the SPEC O6.1–O6.3 offline cost report and formal adopt/reject/insufficient-evidence decisions from real runs supplied by Track 121C (and reads Tracks 86A and 94F instead of repeating them). Kept whole as one 4-task card under Track 101B's 0-to-1 and same-files exceptions (and the 2026-10-26 card-size rule): it stands up a greenfield offline report script, test and fixture set and reads the report the baseline builds. Its edge on Track 94F is satisfied (PR #299, `f6b4267`, docs-only: verdict `insufficient-evidence` with a bounded next measurement). Session weight 6. Tracks 108C, 114A, 115A (`wi-3316d3`) and 116A (`wi-c91ee1`), which also touched `tests/helpers/touchfiles.ts`, have shipped (in `v0.133.0`, `v0.140.0`, `v0.141.1` and `v0.142.0`). Labelled 121A before the 2026-12-02 regeneration, 116A before the 2026-12-01 regeneration, 114A before the 2026-11-29 regeneration (111A before the 2026-11-29 promotion regeneration).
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

Group display adjacency (from the packer's DEPENDS output, bins 1–6 named Groups 117–122 — display only, not a launch gate):
```
- Group 117 ← {}
- Group 118 ← {117}
- Group 119 ← {118}
- Group 120 ← {119}
- Group 121 ← {117, 118, 119, 120}
- Group 122 ← {121}
```

Track detail per group:
```
Group 117: Plan backend 1b — scrubbed external consumer roadmap fixture
  +-- Track 117A .......... ~M . 1 task    (waits on external requester; gates 118A)

Group 118: Plan backend 3 — mirror mode
  +-- Track 118A .......... ~L . 2 tasks   (waits on 117A; GitHub writes, novel tier; release 2 of 3)

Group 119: Plan backend 4 — GitHub-canonical mode and intake
  +-- Track 119A .......... ~L . 2 tasks   (same-code edge on 118A; novel tier)

Group 120: Plan backend 5 — two-way migration with a round-trip gate
  +-- Track 120A .......... ~L . 3 tasks   (same-code edge on 119A; novel tier; completes release 3 of 3)

Group 121: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification
  +-- Track 121A .......... ~M . 2 tasks   (1.0-only; U1–U3 open; waits on 117A–120A)
  +-- Track 121B .......... ~S . 3 tasks   (1.0-only; remaining review runs + by-hand readbacks)
  +-- Track 121C .......... ~L . 3 tasks   (1.0-only; two-driver matrix + Track 93A spot-check gaps)

Group 122: 1.0 qualification — measured stage cost and optimization decisions
  +-- Track 122A .......... ~L . 4 tasks   (1.0-only; offline O6 cost study, follows 121C)
```

**6 Groups / 8 Tracks remaining**, 0 declared in progress.

Only owner-confirmed acceptance in PROGRESS can satisfy a stage/checkpoint.

## Future

Deferred: docs/roadmap-future.md (307 items)

## Shipped

History: docs/roadmap-shipped.md
