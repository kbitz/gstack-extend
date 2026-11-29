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

**Order.** The 2026-11-29 shipped-work regeneration (after PR #337, `c4ca5cf`)
ran on the developer's word, relayed by an external orchestrator's manager
(verbatim): "3 yes". The developer's standing priority rules (verbatim) continue
to govern ordering: "Anything purely for 1.0 spec reqs and no other benefit
should be last." and "I said the tracks that are purely qualification for 1.0
are last. If I have to test something for a track that otherwise does something
useful, that's OK." About the qualification Tracks the developer added
(verbatim): "110a - 110c are super onerous on me, they require tons of work on
my part. And they aren't that important, that's why they're last." Under those
rules:
- **Group 110** (in progress) holds pinned Track 110A (`wi-50bc07`), narrowed by
  the developer (verbatim, 2026-11-29: "1 part a only") to its two recorded test
  gaps, and two ready Tracks that share no file with it: 110D (`wi-814d4b`, a
  caller-verified base merge on the external-gate resume) and 110E
  (`wi-75111f`, the first `/ship-and-land` diet Track: contract guards and rules
  stated once).
- **Group 111** runs Track 111A (`wi-a3bf7d`, spawned workers skip the
  upgrade-flow prose) after 110D and 110E, with same-code edges on both: it
  touches all 11 skills.
- **Groups 112–114** then run two lanes: the review-gate helpers, 112A
  (`wi-eef9cf`, lane-map comparison) then 113A (`wi-95c2e5`, mechanical-merge
  check); and the rest of the `/ship-and-land` diet, 112B (`wi-2fd9e8`,
  release-only path), 113B (`wi-04e0a6`, improvised outcomes and re-asks) and
  114A (`wi-d52f93`, two scripts into helpers). Each lane is a chain of
  same-code edges written on its cards.
- **Groups 115 and 116** keep the four purely-1.0-qualification Tracks last.
  Their waits on every efficiency and defect-repair Track are explicit priority
  edges written on their own cards (no shared files). 115A, 115B and 115C then
  run in parallel; 116A follows 115C, whose real runs it measures.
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

**Labels.** The 2026-11-29 shipped-work regeneration records six shipped Tracks
— 108A (`wi-0e205d`, PR #334 `437e955` `v0.132.0`), 108B (`wi-76928e`, PR #335
`f560024`, no release), 108C (`wi-d30894`, PR #336 `21c9896` `v0.133.0`), 109B
(`wi-66cede`, PR #338 `b915417` `v0.133.1`), 109C (`wi-c5d384`, PR #339
`bc333f2` `v0.134.0`; the `/docs-ship` merge-command card, which ran outside the
roadmap on the developer's word and is numbered here) and 109A (`wi-3a82ed`, PR
#337 `c4ca5cf` `v0.134.1`) — retiring Groups 108 and 109 by tombstones. Track
110A (`wi-50bc07`) stays declared pinned in `## In Progress` with its narrowed
card. The two ready Tracks in its bin backfill Group 110's unused letters 110D
(`wi-814d4b`) and 110E (`wi-75111f`), skipping 110B and 110C, which named
qualification Tracks in earlier numberings (Future triggers that name "Track
110C" mean the two-driver workflow qualification, now 115C). Idle Tracks
recycled their labels, keeping their work-item IDs: 111A → 112A (`wi-eef9cf`),
112A → 113A (`wi-95c2e5`), 113A → 115A (`wi-4732d3`), 113B → 115B
(`wi-8b4a30`), 113C → 115C (`wi-9d6cf2`) and 114A → 116A (`wi-b1f0bd`). New
Tracks: 111A (`wi-a3bf7d`), 112B (`wi-2fd9e8`), 113B (`wi-04e0a6`) and 114A
(`wi-d52f93`). Shipped numbers through 109 are reserved by tombstones; 64 was
never a roadmap Group.

Target: [SPEC](SPEC.md) O1–O6, 1.0.0 as the owner's own real use by hand and
through an orchestrator; audience ceiling potentially-public. No workspace host
or orchestrator is required; support claims name only exercised combinations.
Implementation, installed/operator evidence and owner acceptance remain
distinct. No new spend or unattended merge is authorized.


## In Progress

### Group 110: Cover the two finding-cycle test gaps ∥ accept a caller-verified base merge on the external-gate resume ∥ /ship-and-land lock diet and one-statement pass

_Depends on: none_

**This group delivers:** Tests pinning the finding-cycle helper's carried-key import and observation status (Track 110A, in flight, narrowed); a paused external-gate review that resumes on a caller-verified clean base merge instead of spending a re-freeze turn (Track 110D); and a `/ship-and-land` drift-lock suite that checks contracts instead of wording, with each skill rule stated once and its two drifted copies fixed (Track 110E).

##### Track 110A: Cover the two recorded finding-cycle test gaps on the open-finding scope card
_2 tasks . ~40 LOC incl. tests . low risk_
_id: wi-50bc07_
**Outcome:** The finding-cycle helper's handling of a known key after an incompletely observed stop, and its partial or complete observation status for a missing or not-applicable required voice, are pinned by tests, so the cycle counts later review-scope work would read are proven.
**Supports:** [SPEC](SPEC.md) O6.1 (workflow metrics) and O3 review contracts. Narrowed on the developer's word (verbatim, 2026-11-29): "1 part a only".
**Done when:** (1) `tests/review-state.test.ts` imports a verified stop holding both a keyed finding and an incomplete cycle and asserts the known key still counts as carried (`wi-26212c`). (2) It builds a closed pass with a missing required selection and one with a recorded not-applicable result and asserts their partial and complete observation statuses (`wi-5baf74`). (3) No skill text, reference, helper code or documentation changes; the card's former criteria 1–3 (the opt-in open-finding review scope and key-based suppression) are in Future as `wi-4ac376`.
_touches: tests/review-state.test.ts_
_blocked-by: wi-0e205d, wi-66cede, wi-3a82ed_
**Scheduling:** In flight (declared by the external orchestrator's manager, 2026-11-29). The developer's decision (verbatim, 2026-11-29): "1 part a only" narrows it to its plan's Part A, the two recorded test gaps, and returns Part B (card criteria 1–3) to Future with an insufficient-evidence decision (`wi-4ac376`). Its three prerequisites have shipped: Tracks 108A (`wi-0e205d`, `v0.132.0`), 109B (`wi-66cede`, `v0.133.1`) and 109A (`wi-3a82ed`, `v0.134.1`). Efficiency evidence, not 1.0-only. It now changes no skill text or helper code, so its only shared file with later work is `tests/review-state.test.ts`, which Track 112A (`wi-eef9cf`) still shares and keeps as a same-code edge; Track 113A reaches it through 112A.
_Source: Future entry `wi-50bc07` (owner-approved card, 2026-11-07, "sure"), promoted 2026-11-29 ("Let's add all 4 of them and run regen now"), then narrowed by the developer's decision above, which accepts its plan's outcome-map row "Part A only; Part B returns to Future with an insufficient-evidence decision". Carries recorded test gaps `wi-26212c` and `wi-5baf74` `[review:files=src/review-state/finding-cycles.ts]` (PR #320, Track 102A)._
_read-first: src/review-state/finding-cycles.ts, src/review-state/state.ts_
- **Cover import of an incompletely observed stop (`wi-26212c`)** -- Import a verified stop holding both a keyed finding and an incomplete cycle and assert the known key still counts as carried, in `tests/review-state.test.ts` (`[review:files=src/review-state/finding-cycles.ts]`, PR #320). _~20 lines._ (S)
- **Cover missing and inapplicable required voices (`wi-5baf74`)** -- Build a closed pass with a missing required selection and one with a recorded not-applicable result and assert their partial and complete observation statuses, in `tests/review-state.test.ts` (`[review:files=src/review-state/finding-cycles.ts]`, PR #320). _~20 lines._ (S)

##### Track 110D: Accept a caller-verified clean base merge on the external-gate resume
_5 tasks . ~210 LOC incl. tests . medium risk_
_id: wi-814d4b_
**Outcome:** When the caller refreshes a review paused at its external full-suite gate by merging the fetched base into the paused head, and verifies the merge is a clean two-parent merge with an unchanged product patch-id, `/review-and-prep` resumes without spending a re-freeze turn; any other moved head, dirty checkout or base merge keeps today's refusal.
**Supports:** [SPEC](SPEC.md) O3 (review contracts) and O4 (orchestration contract). A developer-approved request from an external orchestrator (2026-11-29).
**Done when:** (1) `docs/workflow-handoffs.md` Grammar H-F gains a resume variant in which the caller names the merge commit, the base tip and the unchanged product patch-id; `/review-and-prep` accepts it only when it re-checks those three facts itself (two parents, first parent the paused head, second parent the named base tip, patch-id equal), and refuses with a fixed cause token otherwise. (2) On an accepted variant, readiness treats the named base tip as the reviewed base, the earlier full-suite attestation carries only as the H-F rule states, and the documentation-audit reuse rule's clean two-parent base merge is the same check; every other H-F outcome is unchanged. (3) Fixtures in `tests/handoff-contract.test.ts` cover the accepted variant and each refusal (wrong parent, extra parent, patch-id changed, dirty tree, base tip mismatch); protocol tests lock the readiness change; skill budgets and reference digests stay valid. (4) The three placed recorded test gaps `wi-0be3be`, `wi-63bfe8` and `wi-b83fc4` have passing tests.
_touches: docs/workflow-handoffs.md, skills/review-and-prep.md, skills/references/review-and-prep/conditional-external-resume.md, skills/references/review-and-prep/conditional-post-audit-reuse.md, tests/handoff-contract.test.ts, tests/fixtures/handoffs/, tests/skill-protocols-review-and-prep.test.ts_
**Scheduling:** Efficiency (a re-freeze turn after every transport refresh of a paused external-gate review), not 1.0-only. Changing what a resume accepts is a review gate's credit decision, so it is planned at novel tier under the 2026-11-20 review-gate credit rule. Ready now: it shares no file with Tracks 110A or 110E. Tracks 111A (`wi-a3bf7d`) and 112A (`wi-eef9cf`) carry same-code edges on it (`skills/review-and-prep.md`, `tests/skill-protocols-review-and-prep.test.ts`, and for 112A `tests/handoff-contract.test.ts`). Narrowed from the card's folder entry `skills/references/review-and-prep/` to the H-F resume reference and the reuse reference whose `a base merge` row criterion 2 makes the same check. Carries three recorded test gaps on `conditional-post-audit-reuse.md` within `max_tasks_per_track=5` and `max_session_weight=6` (session weight 6); their siblings `wi-67d80c` and `wi-ef5a17` went to Future because they would break those caps. Track 113A later replaces the named-risk prose these gaps lock with a helper and may port the locks to its fixtures. The orchestrator's own consumer work waits for this release. Verified at `c4ca5cf`: Grammar H-F says a head that moved since the pause, "a dirty checkout or a base merge makes the line unusable".
_Source: developer-approved card (`track-hf-verified-base-merge.md`) from an external orchestrator's manager, store message `b5b8c7da` (2026-11-29), request 2; the developer (verbatim): "2 a". Also carries Track 108A's recorded test gaps `wi-0be3be`, `wi-63bfe8` and `wi-b83fc4` `[review:files=skills/references/review-and-prep/conditional-post-audit-reuse.md|tests/skill-protocols-review-and-prep.test.ts]` (coverage audit at `5ea3585`, 2026-11-28)._
_read-first: docs/workflow-handoffs.md (Grammar H-F), skills/review-and-prep.md (readiness), skills/references/review-and-prep/conditional-external-resume.md, skills/references/review-and-prep/conditional-post-audit-reuse.md_
- **H-F verified base-merge resume variant** -- Document the variant in `docs/workflow-handoffs.md` and accept it in `conditional-external-resume.md` only after re-checking the merge's parents, base tip and patch-id, with fixed refusal tokens and fixtures in `tests/handoff-contract.test.ts` and `tests/fixtures/handoffs/`. _~110 lines incl. tests._ (M)
- **Readiness accepts the named base tip** -- Update readiness in `skills/review-and-prep.md` so an accepted variant's base tip counts as the reviewed base, share the clean two-parent check with the reuse rule, and lock it in `tests/skill-protocols-review-and-prep.test.ts`. _~40 lines._ (S)
- **Lock whole-line and path equality in the named-risk instructions (`wi-0be3be`)** -- Strip each owning instruction independently with fresh digests and require the protocol check to fail for both the complete patch-id line and the raw NUL path-list comparison (`[review:files=skills/references/review-and-prep/conditional-post-audit-reuse.md|tests/skill-protocols-review-and-prep.test.ts]`, Track 108A). _~20 lines._ (S)
- **Exercise both empty named-risk deltas (`wi-63bfe8`)** -- Construct qualifying merge shapes with an empty before delta and an empty result delta and check the empty-delta and pr-delta-changed outcomes separately (same tag, Track 108A). _~20 lines._ (S)
- **Lock all three SPEC path sources for named-risk reuse (`wi-b83fc4`)** -- Omit one SPEC list at a time and require a protocol failure, keeping the late merge fixture where only the local PR delta reveals the SPEC change (same tag, Track 108A). _~20 lines._ (S)

##### Track 110E: Replace /ship-and-land's wording locks with contract guards and state each rule once
_4 tasks . ~190 authored LOC incl. tests, plus deletions . medium risk_
_id: wi-75111f_
**Outcome:** `/ship-and-land`'s drift-lock suite checks the contracts readers parse instead of freezing prose, and the skill states each rule once with its two drifted copies fixed, so later `/ship-and-land` fixes cost no sentence-for-sentence test edits and the skill every code PR runs gets byte headroom back.
**Supports:** [SPEC](SPEC.md) O6 (bounded, measured stage effort) and O3. Approved finding sets 7 and 5 of the Track 108B clean-up pilot (2026-11-29).
**Done when:** (1) `tests/skill-protocols-ship-and-land.test.ts` keeps the contract tokens with their readers and replaces sentence arrays with contract guards and a mutation table, as Track 86B did for the `/review-and-prep` suite; it adds heading-resolution checks for the `/review-and-prep` sections `/ship-and-land` loads by name and compares the exit-mapping bullets with the documented exit table; assertions other suites own and the cross-skill wording locks in `tests/skill-protocols-project-spec.test.ts` and `tests/secret-dispositions.test.ts` are dropped or converted, keeping any intentional secret-findings copy. (2) `skills/ship-and-land.md` and its references state each repeated rule once (the core owns gates; references cite it), `<state-root>` follows the State root rule and is defined before its first use so full receipts and `voices.jsonl` go under the same root, and the gstack-extend root comes from the preamble's verified root line instead of the raw `.extend-root` pointer. (3) The PR records the default by-hand path's bytes before and after against `tests/helpers/skill-budgets.ts`; skill budgets and reference digests stay valid.
_touches: tests/skill-protocols-ship-and-land.test.ts, tests/skill-protocols-project-spec.test.ts, tests/secret-dispositions.test.ts, skills/ship-and-land.md, skills/references/ship-and-land/conditional-land-adapters.md, skills/references/ship-and-land/conditional-release-only.md, skills/references/ship-and-land/conditional-greptile-feedback.md, skills/references/ship-and-land/conditional-workflow-metrics.md, skills/references/ship-and-land/conditional-test-evidence.md, skills/references/ship-and-land/conditional-shared-review.md_
**Scheduling:** Efficiency, not 1.0-only; the first of four `/ship-and-land` diet Tracks the Track 108B pilot was run for. Ready now: it shares no file with Tracks 110A or 110D. Track 111A (`wi-a3bf7d`, `skills/ship-and-land.md`) and Track 112B (`wi-2fd9e8`, `skills/ship-and-land.md` and the suite) carry same-code edges on it. Kept as one Track under Track 101B's same-files exception, following Track 86B's precedent (finding sets 5 and 7 together): stating rules once edits the same sentences the wording locks pin, so doing the loosening and the subtraction in separate PRs would pay the lock edits twice. Finding set 5's mechanics half (moving two scripts into helpers) is a separate concern and is Track 114A. The pilot corrected the earlier card's premise: the `/review-and-prep` suite reads `/ship-and-land` only in 2 tests (about 8 contract matchers), so no lock work is coordinated with that suite. Deletions count as weight S; session weight 5.
_Source: intake `wi-75111f` `[full-review:necessary,files=tests/skill-protocols-ship-and-land.test.ts]` (Filed by: worker; finding set 7, 22 findings) and the prose half of intake `wi-d52f93` `[full-review:necessary,files=skills/ship-and-land.md]` (Filed by: worker; finding set 5, 23 findings), both from Track 108B's scoped `/full-review` of `/ship-and-land` at `ac29eb2` (2026-11-29), approved by the developer through the manager's relay (touchpoints `2cdf9edf` and `8bb46aec`); the per-section loosen list is the session record's finding set 7 in the state-root project directory's `full-review/`. Verified at `c4ca5cf`: the suite has 45 tests in 909 lines._
_read-first: tests/skill-protocols-ship-and-land.test.ts, tests/skill-protocols-review-and-prep.test.ts (Track 86B's contract guards), docs/workflow-handoffs.md (State root), docs/skill-references.md_
- **Contract guards and a mutation table for the ship suite** -- Replace sentence arrays in `tests/skill-protocols-ship-and-land.test.ts` with contract guards and a mutation table, add the cross-skill heading-resolution and exit-table checks, and fix the duplicate describe name and stale Value comments (`wi-75111f`). _~150 lines incl. tests._ (M)
- **Drop locks other suites own** -- Remove the ship suite's copies of contracts other suites assert and convert the cross-skill wording locks in `tests/skill-protocols-project-spec.test.ts` and `tests/secret-dispositions.test.ts` (`wi-75111f`). _~150 lines (del)._ (S)
- **State each `/ship-and-land` rule once** -- Delete repeated rules (the auto-merge readback, first-run mode, NO_DEPLOY, the release-only and land-adapter copies of core gates and the other repeats the record lists) so the core owns each gate and references cite it (`wi-d52f93`, prose half). _~200 lines (del)._ (S)
- **Fix the two drifted copies** -- Define `<state-root>` from the State root rule before its first use and read the gstack-extend root from the preamble's verified line in `skills/ship-and-land.md` (`wi-d52f93`). _~40 lines._ (S)


## Current Plan

_tombstone: 17, 19, 20, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 47, 48, 49, 50, 51, 52, 57, 58, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 100, 101, 102, 104, 105, 106, 107, 108, 109_

### Group 111: Skip the upgrade-flow prose spawned workers never use

_Depends on: Group 110_

**This group delivers:** Every gstack-extend skill run by a spawned or unattended worker skips the interactive upgrade-flow prose, while an interactive run keeps today's update check and prompts (Track 111A).

##### Track 111A: Skip the upgrade-flow prose a spawned worker never uses
_5 tasks . ~260 LOC incl. tests . medium risk_
_id: wi-a3bf7d_
**Outcome:** A spawned or unattended worker (`GSTACK_SESSION_KIND=spawned|unattended`) running any gstack-extend skill no longer reads the repeated upgrade-flow prose it never acts on, so every orchestrated stage (`/plan-track`, `/implement`, `/review-and-prep`, `/ship-and-land` and the rest) loads less text, while an interactive run keeps today's upgrade check and prompts unchanged.
**Supports:** [SPEC](SPEC.md) O6 (bounded, measured stage effort). A developer-approved request from an external orchestrator (2026-11-29).
**Done when:** (1) In all 11 skills, the `SHARED:upgrade-flow` prose (and any other preamble text that only matters for an interactive upgrade) is skipped or moved behind a gated reference when the session kind is `spawned` or `unattended`, and an interactive session still runs today's update check, offer and failure text. (2) The failure text a spawned worker must still act on (a refused or broken install) stays inline, and no telemetry, extend-root resolution or session-kind detection a spawned run relies on is removed. (3) `tests/preamble.test.ts`, `tests/skill-protocols.test.ts` and the per-skill suites lock both paths (spawned skips, interactive unchanged), and the bytes a spawned worker reads per skill are recorded in the PR body against today's figure. (4) Skill budgets and reference digests stay valid; the SHARED block cohorts stay byte-identical across the skills that carry them. (5) The three placed recorded test gaps `wi-7c24a3`, `wi-d74e05` and `wi-f9b0bc` on the interactive upgrade route have passing tests.
_touches: skills/docs-ship.md, skills/full-review.md, skills/gstack-extend-init.md, skills/gstack-extend-upgrade.md, skills/implement.md, skills/pair-review.md, skills/plan-track.md, skills/project-spec.md, skills/review-and-prep.md, skills/roadmap.md, skills/ship-and-land.md, bin/lib/preamble.sh, tests/preamble.test.ts, tests/skill-protocols.test.ts, tests/skill-content.test.ts, tests/skill-references.test.ts, tests/skill-protocols-plan-track.test.ts, tests/skill-protocols-review-and-prep.test.ts, tests/docs-ship.test.ts, tests/update.test.ts, tests/helpers/skill-budgets.ts_
_blocked-by: wi-814d4b, wi-75111f_
**Scheduling:** Efficiency, not 1.0-only. Touches every skill file and the suites that lock the upgrade-flow block (verified at `c4ca5cf`: all 11 skills carry `SHARED:upgrade-flow`, and `tests/skill-content.test.ts`, `tests/skill-protocols-plan-track.test.ts`, `tests/docs-ship.test.ts`, `tests/skill-references.test.ts`, `tests/skill-protocols-review-and-prep.test.ts` and `tests/update.test.ts` name it), so it runs alone in its Group. Same-code edges on Track 110D (`wi-814d4b`; `skills/review-and-prep.md`, `tests/skill-protocols-review-and-prep.test.ts`) and Track 110E (`wi-75111f`; `skills/ship-and-land.md`); its prerequisite on Track 109A (`wi-3a82ed`, the in-flight skill edit the card waited for) shipped in `v0.134.1`. Placed after the two ready Tracks so three lanes run first, then ahead of the remaining review-gate and `/ship-and-land` work because it saves text on every orchestrated stage. Narrowed from the card's globs to the skill files and suites that carry the block; a new gated reference file, if the plan chooses one, widens `_touches:` before implementation. Carries three recorded test gaps on the interactive upgrade route it must keep unchanged (session weight 6). It supersedes Track 108B's deferred finding set 6 question on the shared upgrade-flow block.
_Source: developer-approved card (`track-spawned-preamble-skip.md`) from an external orchestrator's manager, store message `953a7c3f` (2026-11-29), from its report-only strategic review (about 16.8% of the 11 skills' text, 107.8 KB, is repeated preamble and upgrade-flow prose); the developer (verbatim, 2026-11-29): "All 5 are fine", answering a list whose item 3 was "Stop every gstack-extend stage reading its upgrade boilerplate". Also carries Future recorded test gaps `wi-7c24a3`, `wi-d74e05` and `wi-f9b0bc` `[review:files=skills/gstack-extend-upgrade.md|tests/skill-protocols.test.ts]` (Track 105A coverage audit)._
_read-first: bin/lib/preamble.sh, skills/implement.md (Preamble), tests/preamble.test.ts, tests/skill-protocols.test.ts_
- **Gate the upgrade-flow prose on session kind across the 11 skills** -- Skip or move behind a gated reference the interactive-only preamble text when `GSTACK_SESSION_KIND` is `spawned` or `unattended`, keeping the inline failure text, with locks for both paths. _~150 lines incl. tests._ (M)
- **Measure and record the bytes a spawned worker reads per skill** -- Record before and after figures in the PR body so orchestrators can read the stage token change. _~50 lines._ (S)
- **Exercise disabling and re-enabling update checks (`wi-7c24a3`)** -- Check with a fixture config that the disable route sets checks off and never attempts an upgrade, then verify the recovery command re-enables checks (`[review:files=skills/gstack-extend-upgrade.md|tests/skill-protocols.test.ts]`, Track 105A). _~20 lines._ (S)
- **Exercise failed and legacy result guidance (`wi-d74e05`)** -- Check that failed rows and an updater retry are relayed, and absent output on an older success is omitted (same tag, Track 105A). _~20 lines._ (S)
- **Exercise the installed What's New sources (`wi-f9b0bc`)** -- Use tagged and main fixtures with distinct text and assert the selected version window, upgrade notes and host rows (same tag, Track 105A). _~20 lines._ (S)

### Group 112: Move the pregate lane-map comparison into a tested helper ∥ bring /ship-and-land's release-only path in step

_Depends on: Group 110, Group 111_

**This group delivers:** Head-policy pregate narrowing that gets its lane-map comparison from a tested `bin/review-state` subcommand instead of a copied script (Track 112A); and a `/ship-and-land` release-only path that matches installed ship and the full-suite policies, so a head preparation already proved is not rerun through the FULL path (Track 112B).

##### Track 112A: Move the pregate lane-map comparison into a tested review-state helper
_3 tasks . ~240 LOC incl. tests . high risk_
_id: wi-eef9cf_
**Outcome:** `/review-and-prep`'s head-policy pregate narrowing gets its lane-map comparison (head, merge-base and tip copies plus the lane listing) from a tested `bin/review-state` subcommand instead of a Bun script the agent copies verbatim out of a reference file, so the credit decision runs code the suite covers.
**Supports:** [SPEC](SPEC.md) O3 review contracts and O6. A recorded follow-up of Track 107A (PR #331, `v0.131.0`), whose plan declined a `bin/review-state` subcommand as outside its `_touches:`; carded on the developer's word (2026-11-29). Labelled 111A before this regeneration.
**Done when:** (1) A `bin/review-state` subcommand takes `--head`, `--merge-base`, `--tip` and `--lanes` files and returns the same JSON, including every `cause`, the fenced script in `skills/references/review-and-prep/conditional-pregate-narrowing.md` returns today, with fixture parity tests over each decline cause and an absent or invalid copy. (2) The reference calls the subcommand instead of carrying the script, and the receipt and evidence it saves are unchanged except for the script copy. (3) The call is documented in `docs/review-run-state-calls.md`, and skill budgets and reference digests stay valid. (4) The two placed recorded test gaps `wi-47dd61` and `wi-9d133f` have passing tests.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-pregate-narrowing.md, src/review-state/cli.ts, src/review-state/lane-map.ts (new), docs/review-run-state-calls.md, tests/review-state.test.ts, tests/handoff-contract.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-09020e, wi-0e205d, wi-50bc07, wi-814d4b, wi-a3bf7d_
**Scheduling:** Efficiency and gate hardening, not 1.0-only. Same-code edges on Track 110A (`wi-50bc07`; shared file `tests/review-state.test.ts`, the only file the narrowed 110A still changes), Track 110D (`wi-814d4b`; `skills/review-and-prep.md`, `tests/handoff-contract.test.ts`, `tests/skill-protocols-review-and-prep.test.ts`) and Track 111A (`wi-a3bf7d`; `skills/review-and-prep.md`, `tests/skill-protocols-review-and-prep.test.ts`). A review gate's credit decision is a trust boundary, so each helper is its own PR at novel tier (project practice, 2026-11-20); this card and Track 113A are the two concerns. Its edges on Track 107A (`wi-09020e`, `v0.131.0`) and Track 108A (`wi-0e205d`, `v0.132.0`) are satisfied. Verified at `c4ca5cf`: `skills/references/review-and-prep/conditional-pregate-narrowing.md` still has the agent save "the script below copied verbatim", and `src/review-state/cli.ts` has no lane-map subcommand. Carries two recorded test gaps on the same reference and suite (`wi-47dd61`, `wi-9d133f`) within `max_tasks_per_track=5` and `max_session_weight=6` (session weight 6).
_Source: Track 107A's plan follow-up (PR #331: the lane-map comparison shipped as a fenced Bun script; its plan declined a `bin/review-state` subcommand as outside `_touches:`), relayed by an external orchestrator's manager and carded on the developer's word (verbatim, relayed by an external orchestrator's manager, 2026-11-29): "Let's add all 4 of them and run regen now". Also carries Future recorded test gaps `wi-47dd61` and `wi-9d133f` `[review:files=skills/references/review-and-prep/conditional-pregate-narrowing.md|tests/skill-protocols-review-and-prep.test.ts]` (Track 107A coverage audit, 2026-11-28)._
_read-first: skills/references/review-and-prep/conditional-pregate-narrowing.md, src/review-state/cli.ts, docs/review-run-state-calls.md_
- **Lane-map comparison subcommand** -- Port the fenced script from `conditional-pregate-narrowing.md` into `src/review-state/lane-map.ts` behind `src/review-state/cli.ts`, replace the script in the reference with the call, document it, and add parity fixtures. _~200 lines incl. tests._ (L)
- **Cover ignored platform jobs in the head-policy comparison (`wi-47dd61`)** -- Add matrix cases where an added test matches a manual or a non-testing platform job and the comparison accepts the addition, in `tests/skill-protocols-review-and-prep.test.ts` (`[review:files=skills/references/review-and-prep/conditional-pregate-narrowing.md|tests/skill-protocols-review-and-prep.test.ts]`, Track 107A). _~20 lines._ (S)
- **Cover a filtered external pass that omits sentinel-expanded tests (`wi-9d133f`)** -- Resume a synthetic frozen candidate with a passing attestation for only its sentinel and assert the ordinary pregate runs and the receipt has no skipped-lane rows, in `tests/skill-protocols-review-and-prep.test.ts` (same tag, Track 107A). _~20 lines._ (S)


##### Track 112B: Bring /ship-and-land's release-only path in step with installed ship and the full-suite policies
_2 tasks . ~200 LOC incl. tests . medium risk_
_id: wi-2fd9e8_
**Outcome:** A `/ship-and-land` run whose head preparation already proved takes the release-only path whenever its evidence qualifies under the project's full-suite policy, and its verification rules match what installed ship's release finish actually takes, so workers stop declining release-only or handling the same row two ways and rerunning the full suite.
**Supports:** [SPEC](SPEC.md) O6 (bounded stage effort) and O3. Approved finding set 1 of the Track 108B clean-up pilot (2026-11-29).
**Done when:** (1) The release-only test and verification rules in `skills/references/ship-and-land/conditional-release-only.md` and `skills/ship-and-land.md` are rewritten against installed `gstack-ship-release finish` (its inputs, and what happens when its verify fallback would rerun lanes), re-checked against the installed gstack at plan time. (2) The skill states how `full-suite=final` and `full-suite=external` satisfy the lane precondition, so the core and `conditional-test-evidence.md` agree. (3) The plan decides whether a mechanical base move with an unchanged PR delta keeps release-only (as Track 108A does for the documentation audit), and the skill states the decision. (4) Release metadata names project release records (such as a `docs/PROGRESS.md` row), the test-evidence age points at the 24-hour test age, and preflight is spelled with `--allow-repo-commands`. (5) Contract tests in `tests/skill-protocols-ship-and-land.test.ts` cover the changed rules; skill budgets and reference digests stay valid.
_touches: skills/ship-and-land.md, skills/references/ship-and-land/conditional-release-only.md, skills/references/ship-and-land/conditional-test-evidence.md, tests/skill-protocols-ship-and-land.test.ts_
_blocked-by: wi-75111f, wi-a3bf7d_
**Scheduling:** Efficiency, not 1.0-only; the second `/ship-and-land` diet Track and the one with the largest measured cost (12 of 22 real runs since 2026-11-01 declined release-only, 8 over the form of the test evidence). Same-code edges on Track 110E (`wi-75111f`; `skills/ship-and-land.md`, the suite and the release-only and test-evidence references, landing the contract guards first so this Track pays no wording-lock edits) and Track 111A (`wi-a3bf7d`; `skills/ship-and-land.md`). Runs in parallel with Track 112A (disjoint files). Track 113B (`wi-04e0a6`) follows on `skills/ship-and-land.md`. One concern, kept whole as 2 tasks under Track 101B's same-files exception (both edit the same core and references). Verified at `c4ca5cf`: `conditional-release-only.md`'s Verification Gate (16) row says "In stage 4, pass `--allow-paths`", and `full-suite=external` appears nowhere in the skill or its references.
_Source: intake `wi-2fd9e8` `[full-review:necessary,files=skills/ship-and-land.md|skills/references/ship-and-land/conditional-release-only.md|skills/references/ship-and-land/conditional-test-evidence.md]` (Filed by: worker; finding set 1, 7 findings) from Track 108B's scoped `/full-review` of `/ship-and-land` at `ac29eb2` (2026-11-29), approved by the developer through the manager's relay (touchpoint `8bb46aec`). Evidence: real runs in six consumer repositories (labelled A–F in the record); its hypothesis is untested and is re-investigated before implementing._
_read-first: skills/references/ship-and-land/conditional-release-only.md, skills/references/ship-and-land/conditional-test-evidence.md, skills/ship-and-land.md (release-only precondition)_
- **Release-only rules against installed finish and the full-suite policies** -- Rewrite the release-only verification and test rules against installed `gstack-ship-release finish` and state how `full-suite=final` and `full-suite=external` satisfy the lane precondition, with contract tests. _~120 lines incl. tests._ (M)
- **Base moves, release records and two pointers** -- Decide and state whether a mechanical base move with an unchanged PR delta keeps release-only, name project release records in release metadata, fix the test-evidence age pointer and the preflight spelling. _~80 lines incl. tests._ (M)

### Group 113: Move the mechanical-merge named-risk check into a tested helper ∥ /ship-and-land outcomes and re-asks

_Depends on: Group 112_

**This group delivers:** A tested helper that decides whether a late base merge is mechanical for `doc-audit-gap=auto` reuse, failing closed, instead of agent-executed prose (Track 113A); and `/ship-and-land` rules for the outcomes real runs hit, with two developer re-asks removed (Track 113B).

##### Track 113A: Move the mechanical-merge named-risk check into a tested review-state helper
_1 task . ~220 LOC incl. tests . high risk_
_id: wi-95c2e5_
**Outcome:** Under `doc-audit-gap=auto`, whether a late base merge counts as mechanical (merge-base counting, the pinned before and after diffs, patch-id comparison and path ordering) is decided by a tested helper comparing normalized diffs instead of agent-executed prose, closing the fail-open gap Track 108A's plan names.
**Supports:** [SPEC](SPEC.md) O3 review contracts and O6. A recorded follow-up of Track 108A (`wi-0e205d`, `v0.132.0`); carded on the developer's word (2026-11-29). Labelled 112A before this regeneration.
**Done when:** (1) A `bin/review-state` subcommand computes the **Mechanical merge named risk** inputs that `skills/references/review-and-prep/conditional-post-audit-reuse.md` checks and `conditional-post-audit-classification.md` records as prose (merge-base, `before.diff`, `after.diff`, `patch-id-before`, `patch-id-after`, `merge-local-paths`, failed guard legs in overlap, forward, reverse order) and returns the `Doc-audit named risk:` fields, failing closed on any missing or unreadable input. (2) Fixture tests cover a qualifying mechanical merge, an unequal patch ID, a SPEC path and each failed leg. (3) The references call the helper, the receipt line is unchanged, `docs/workflow-handoffs.md` names the helper, and skill budgets and reference digests stay valid.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-post-audit-classification.md, skills/references/review-and-prep/conditional-post-audit-reuse.md, src/review-state/cli.ts, src/review-state/merge-check.ts (new), docs/workflow-handoffs.md, tests/review-state.test.ts, tests/handoff-contract.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-0e205d, wi-eef9cf_
**Scheduling:** Efficiency and gate hardening, not 1.0-only. Same-code edge on Track 112A (`wi-eef9cf`; shared files `skills/review-and-prep.md`, `src/review-state/cli.ts`, `tests/handoff-contract.test.ts`, `tests/review-state.test.ts`, `tests/skill-protocols-review-and-prep.test.ts`), which orders it after Tracks 110A, 110D and 111A too. One PR per concern at novel tier (project practice, 2026-11-20). Its edge on Track 108A (`wi-0e205d`) is satisfied. `_touches:` re-checked against 108A's merged text at `c4ca5cf`, as the card asked: the check itself is `conditional-post-audit-reuse.md`'s **Mechanical merge named risk** (the pinned `git diff` options, `git patch-id --verbatim` and the NUL path lists), and `conditional-post-audit-classification.md` carries the **Mechanical merge named risk receipt** walk, so `conditional-post-audit-reuse.md` was added. Track 110D's clean two-parent base-merge check sits in the same reference; the plan decides whether the helper covers it too. The two Track 108A recorded test gaps left in Future (`wi-67d80c`, `wi-ef5a17`) name fixture cases this helper can cover.
_Source: Track 108A's plan Risks section (a helper comparing normalized diffs would close a fail-open gap), relayed by an external orchestrator's manager and carded on the developer's word (verbatim, relayed by an external orchestrator's manager, 2026-11-29): "Let's add all 4 of them and run regen now"._
_read-first: skills/references/review-and-prep/conditional-post-audit-reuse.md, skills/references/review-and-prep/conditional-post-audit-classification.md, docs/workflow-handoffs.md_
- **Mechanical-merge check subcommand** -- Implement the check in `src/review-state/merge-check.ts` behind `src/review-state/cli.ts`, replace the prose in the two references with the call, and add fixtures. _~220 lines incl. tests._ (L)

##### Track 113B: Give /ship-and-land rules for the outcomes real runs hit and stop two re-asks
_2 tasks . ~170 LOC incl. tests . medium risk_
_id: wi-04e0a6_
**Outcome:** `/ship-and-land` has a rule for each outcome real runs hit and workers improvised (an over-limit receipt, the native receipt on reuse paths, a FULL-path run whose preparation audit still matches, a merge-gate stop's telemetry outcome), and stops re-asking two decisions a project already recorded (its deploy configuration in an `AGENTS.md`-only project and a declined `TODOS.md` creation).
**Supports:** [SPEC](SPEC.md) O6 (fewer developer interruptions, bounded stage effort) and O3. Approved finding sets 2 and 3 of the Track 108B clean-up pilot (2026-11-29).
**Done when:** (1) The skill states the producer's record-and-continue rule for a receipt over 1,500 characters whose protected fields alone exceed it; the native-receipt outcome on reuse paths, checked against installed `gstack-ship-receipt` at plan time; whether the FULL path may reuse preparation's accepted documentation audit when its inputs are unchanged; and one stopped-exit telemetry outcome that `skills/ship-and-land.md` and `docs/telemetry.md` agree on. (2) The no-deploy adapter reads `## Deploy Configuration` from the project instruction file the host uses (`CLAUDE.md` or `AGENTS.md`), and a declined `TODOS.md` creation is recorded where the next invocation reads it. (3) Contract tests in `tests/skill-protocols-ship-and-land.test.ts` cover each rule; skill budgets and reference digests stay valid.
_touches: skills/ship-and-land.md, skills/references/ship-and-land/conditional-land-adapters.md, docs/telemetry.md, tests/skill-protocols-ship-and-land.test.ts_
_blocked-by: wi-2fd9e8_
**Scheduling:** Efficiency, not 1.0-only; the third `/ship-and-land` diet Track. Same-code edge on Track 112B (`wi-2fd9e8`; `skills/ship-and-land.md`, the suite), which orders it after Tracks 110E and 111A too. Runs in parallel with Track 113A (disjoint files). Track 114A (`wi-d52f93`) follows on `skills/ship-and-land.md` and `conditional-land-adapters.md`, and moves the classifier this Track fixes into a helper. Finding sets 2 and 3 are kept together as one Track because both are rules for situations real runs hit with no instruction and both edit the same core and suite (Track 101B's same-files exception; separate PRs would run strictly one after another on the same files). Verified at `c4ca5cf`: the merge-gate stop runs telemetry finish with `--outcome success`, and the classifier in `conditional-land-adapters.md` reads `## Deploy Configuration`.
_Source: intake `wi-04e0a6` `[full-review:necessary,files=skills/ship-and-land.md|docs/telemetry.md]` (Filed by: worker; finding set 2, 4 findings) and intake `wi-2a1014` `[full-review:necessary,files=skills/ship-and-land.md|skills/references/ship-and-land/conditional-land-adapters.md]` (Filed by: worker; finding set 3, 2 findings), both from Track 108B's scoped `/full-review` of `/ship-and-land` at `ac29eb2` (2026-11-29), approved by the developer through the manager's relay (touchpoint `8bb46aec`). Hypotheses are untested and re-investigated before implementing._
_read-first: skills/ship-and-land.md (compact receipt, merge gate, no-deploy adapter), skills/references/ship-and-land/conditional-land-adapters.md, docs/telemetry.md (stage-handoff status mapping)_
- **Rules for four improvised outcomes** -- Add the over-limit receipt rule, the native-receipt outcome on reuse paths, the FULL-path audit reuse decision and the agreed stopped-exit outcome to `skills/ship-and-land.md` and `docs/telemetry.md`, with contract tests (`wi-04e0a6`). _~100 lines incl. tests._ (M)
- **Stop two re-asks** -- Read the deploy configuration from `CLAUDE.md` or `AGENTS.md` in `conditional-land-adapters.md` and carry a declined `TODOS.md` creation to the next invocation, with contract tests (`wi-2a1014`). _~70 lines incl. tests._ (M)

### Group 114: Move /ship-and-land's two scripts into tested helpers

_Depends on: Group 113_

**This group delivers:** `/ship-and-land`'s trailer-rewrite script and no-deploy classifier run as tested `bin/` helpers instead of prose the agent copies, freeing more byte budget on the skill every code PR runs (Track 114A).

##### Track 114A: Move /ship-and-land's trailer-rewrite script and NO_DEPLOY classifier into tested helpers
_2 tasks . ~260 LOC incl. tests . medium risk_
_id: wi-d52f93_
**Outcome:** The commit-trailer rewrite and the `NO_DEPLOY` classification `/ship-and-land` runs come from `bin/` helpers with `--help` contracts and their own tests instead of a script and an awk program the agent copies out of reference files, so those mechanics are tested code and the references shrink.
**Supports:** [SPEC](SPEC.md) O6 and the project's Design rule (helpers do mechanics). The mechanics half of approved finding set 5 of the Track 108B clean-up pilot (2026-11-29).
**Done when:** (1) A helper performs the trailer rewrite that `skills/references/ship-and-land/conditional-trailer-check.md` carries as a script, and the trailer prose in `skills/ship-and-land.md` stops re-describing it and drops the Cursor mention (support dropped 2026-11-21). (2) A helper performs the `## Deploy Configuration` / `NO_DEPLOY` classification that `conditional-land-adapters.md` carries as an awk program, including the instruction-file rule Track 113B sets. (3) Each helper has a `--help` contract and tests, new tests are registered in `MANUAL_TOUCHFILES` with `.gstack/pregate.json` resynced, a helper that execs Bun follows the launcher rules in `CLAUDE.md`'s Testing section (widening `_touches:` before implementation if it does), the references call the helpers, and the PR records the bytes freed; skill budgets and reference digests stay valid.
_touches: skills/ship-and-land.md, skills/references/ship-and-land/conditional-trailer-check.md, skills/references/ship-and-land/conditional-land-adapters.md, bin/trailer-check (new), bin/deploy-config (new), tests/ship-and-land-helpers.test.ts (new), tests/helpers/touchfiles.ts, .gstack/pregate.json_
_blocked-by: wi-04e0a6_
**Scheduling:** Efficiency, not 1.0-only; the last `/ship-and-land` diet Track. Same-code edge on Track 113B (`wi-04e0a6`; `skills/ship-and-land.md`, `conditional-land-adapters.md`, whose classifier 113B fixes before this Track moves it). Split from finding set 5's prose half (Track 110E) as a separate concern: new helpers and tests rather than subtraction. Two tasks kept together because both move reference mechanics into helpers on the same reference set and the same new test file (same-files exception). Helper names are the plan's choice; the `(new)` paths are placeholders. `tests/helpers/touchfiles.ts` is a global touchfile, so this Track's PR runs the full suite; it shares that file with Track 116A, which follows through the qualification Tracks' priority edges. Verified at `c4ca5cf`: `skills/ship-and-land.md` still names Cursor in its trailer prose.
_Source: intake `wi-d52f93` `[full-review:necessary,files=skills/ship-and-land.md]` (Filed by: worker; finding set 5, 23 findings; its prose half is Track 110E) from Track 108B's scoped `/full-review` of `/ship-and-land` at `ac29eb2` (2026-11-29), approved by the developer through the manager's relay (touchpoint `8bb46aec`); the record estimates the two scripts at about 3.35 KB. Its hypothesis is untested and is re-investigated before implementing._
_read-first: skills/references/ship-and-land/conditional-trailer-check.md, skills/references/ship-and-land/conditional-land-adapters.md, CLAUDE.md (Design, Testing)_
- **Trailer-rewrite helper** -- Move the trailer-rewrite script into a `bin/` helper with a `--help` contract and tests, and replace the script and the re-description in the reference and core. _~130 lines incl. tests._ (M)
- **No-deploy classifier helper** -- Move the `## Deploy Configuration` / `NO_DEPLOY` awk classifier into a `bin/` helper with a `--help` contract and tests, and call it from `conditional-land-adapters.md`. _~130 lines incl. tests._ (M)

### Group 115: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification

_Depends on: Group 110, Group 111, Group 112, Group 113, Group 114_

**This group delivers:** Purely 1.0 SPEC acceptance evidence, run in parallel after every efficiency and defect-repair Track lands: closure of the open U1–U3 install/upgrade qualification gaps on the shipped upstream-aligned upgrade flow (115A), the remaining real review records and non-Claude by-hand run-mode readbacks (115B), and real by-hand and orchestrated workflow evidence on the holds-first matrix, including the four rows the Track 93A spot check missed (115C).

##### Track 115A: Qualify install, upgrade and recovery on the owner's machines
_2 tasks . ~100 LOC . medium risk_
_id: wi-4732d3_
**Outcome:** The owner can install, onboard, upgrade and recover a working skill set on a fresh machine from the published instructions, with end-to-end evidence of loaded skill identity and a real legacy four-part upgrade through the default remote.
**Supports:** [SPEC](SPEC.md) O1 (all three criteria) and O5.2; the preserved published three-part upgrade obligation from Track 28A planning (2026-10-23), whose trigger was met by `v0.48.0`.
**Done when:** `docs/acceptance/install-upgrade.md` closes the three open checks left after PR #303 (`5da0ec8`) and PR #321 (`273dd1a`): (1) **U1** — authenticated onboarding and loaded skill identity verified on the exercised Claude Code and Codex profiles after install/upgrade; (2) **U2** — a real legacy four-part install (`v0.47.0.0`) upgraded through the default remote (`https://github.com/kbitz/gstack-extend.git`) following the Task 2 owner runbook, plus released-updater stable-channel qualification, with offered and installed commit/tag identity, v2/v4 reader compatibility, working recovery and unchanged user state (or an explicit recorded owner waiver); and (3) **U3** — disposition of open defects 7 (same-version `JUST_UPGRADED`) and 9 (duplicate `~/.local/bin` tip) and owner confirmation before O1 counts in `docs/PROGRESS.md`.
_touches: docs/acceptance/install-upgrade.md_
_blocked-by: Track 70A, Track 28A, wi-b9f147, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-d52f93_
**Status (2026-11-29):** Not done; gaps U1–U3 and released-updater qualification stay open. Track 105A shipped the upstream-aligned upgrade flow (PR #324, `a950216`, `v0.127.0`), and its PR body routes live host qualification of that flow here, naming this Track by its former label 106A. PR #303 (`5da0ec8`, merged 2026-11-23, docs-only, no release) created `docs/acceptance/install-upgrade.md` covering isolated scratch-HOME fresh install and onboarding (`v0.111.0`, `54fd6df`), the live `v0.112.2` (`39c2b0c`, PR #300) Bun prerequisite re-check, one-release upgrade preservation (`v0.110.1` → `v0.111.0`), per-file recovery and rollback/resume; PR #321 (`273dd1a`, `v0.124.0`, Track 102B) added a candidate-driven stable-channel upgrade check against the public remote while keeping released-updater qualification and U1–U3 open. On the developer's "SHIP WITH GAPS OPEN" decision (PR #303, touchpoint `1777c7d5`, bound to `51813798`), U1, U2 (Task 2 published legacy upgrade — open failure) and U3 (owner confirmation of O1) were deferred as PR #303 readiness gates and remain open acceptance obligations here.
**Scheduling:** Placed in the final qualification wave (Group 115) under the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last."; "I said the tracks that are purely qualification for 1.0 are last. If I have to test something for a track that otherwise does something useful, that's OK."): this Track changes no code or workflow efficiency and exists solely for SPEC O1/O5.2 acceptance evidence. Its technical edges on Track 70A (`v0.72.0`), Track 28A (`v0.47.0.0`) and Track 102B (`wi-b9f147`, `v0.124.0`) are satisfied; its edge on Track 105A (`wi-2633cf`, `v0.127.0`) is satisfied, so this qualification exercises the final upstream-aligned, stable-channel install/upgrade UX once; its edges on Track 106B (`wi-cf1ea6`, satisfied), Tracks 108B, 108C, 109A and 109B (`wi-76928e`, `wi-d30894`, `wi-3a82ed`, `wi-66cede`, all shipped) and Tracks 110A, 110D, 110E, 111A, 112A, 112B, 113A, 113B and 114A (`wi-50bc07`, `wi-814d4b`, `wi-75111f`, `wi-a3bf7d`, `wi-eef9cf`, `wi-2fd9e8`, `wi-95c2e5`, `wi-04e0a6`, `wi-d52f93`) are priority-ordering edges only (no shared files) keeping purely-1.0 qualification after all efficiency and defect-repair Tracks. Kept whole as a 2-task owner-acceptance documentation card under Track 101B's same-files exception (both tasks update `docs/acceptance/install-upgrade.md` during one owner install/upgrade qualification session). Candidate or `file://`-remote proof does not satisfy U2. Kept separate from 115B and 115C because their acceptance files are disjoint, so all three run in parallel. Labelled 113A before this regeneration (110A before the 2026-11-29 promotion regeneration).
_read-first: docs/acceptance/install-upgrade.md, docs/installation.md, docs/acceptance/release-compatibility.md_
- **Close U1 authenticated onboarding and loaded-skill identity** -- Run a first skill invocation in authenticated Claude Code and Codex sessions after install/upgrade and record loaded revision parity and any open gaps. _~35 lines._ (S)
- **Close U2 published legacy four-part upgrade and U3 owner confirmation** -- Run the Task 2 owner runbook in `docs/acceptance/install-upgrade.md` against the default remote (or record an explicit owner waiver), disposition open defects 7 and 9, and capture owner O1 confirmation for PROGRESS. _~65 lines._ (M)


##### Track 115B: Record the owner's remaining real review runs and by-hand run-mode readbacks
_3 tasks . ~120 LOC . low risk_
_id: wi-8b4a30_
**Outcome:** The owner can see from dated records that a by-hand review with no caller lines still runs as before, that the attacker parts run with per-part models when an orchestrator delegates them, that tools-mode delegation works on an installed release, and that a stage run by hand in Codex, Muse, Grok Build or Antigravity reads back with the run mode the shared rule promises.
**Supports:** [SPEC](SPEC.md) O6 and P1, O6.1, O3.3 (the by-hand driver's evidence) and O4.4. The remainder of the earlier Track 80D (PR #256, `v0.94.2`), which left attacker-parts PM1 and PM2 and tools-mode PM1 pending; the open acceptance of Track 72B (PR #221) and the post-release PM1 of the owner-approved tools-mode plan (PR #229); and the post-merge by-hand readbacks left pending by Track 90B (PR #283; Cursor discharged on 2026-11-21), Track 94J (PR #305, `v0.115.0`, qualifying Grok Build as `user-directed`/`terminal-session`) and Track 95B (PR #308, `v0.116.0`, qualifying Antigravity as `user-directed`/`terminal-session`).
**Done when:** (1) `docs/acceptance/attacker-parts.md` records PM1 (one real by-hand `/review-and-prep` with no `Review policy:` or `Review delegates:` line, read back as unchanged, with its invocation and receipt retained) and PM2 (one orchestrated run with `delegate=adversarial,red-team` mapping the two parts to different providers or models, with its `Delegated part:` lines, v3 attempts, `found_by` labels and any fallbacks), each with date, revision, host and harness versions and PR. (2) `docs/acceptance/delegate-tools-mode.md` records its PM1 installed paired run and names the exact reviewed content its earlier dry-run evidence covers. (3) Each pending non-Claude row in `docs/acceptance/hand-use-telemetry.md`'s "Pending post-merge by-hand readbacks" (Codex, Muse, Grok Build — updated from its pre-94J `harness-unqualified` expectation to `user-directed`/`terminal-session` per Track 94J — plus Antigravity per Track 95B; the Cursor row stays discharged with "Cursor support dropped 2026-11-21") is run by hand and read back through `gstack-extend-telemetry report --by-host` and the ledger's `agent`, `run_mode` and `run_mode_source`, or stays pending with the reason. (4) A failed, unavailable or wrongly read-back run stays recorded as open, never as passed, and a wrong read-back is filed as a defect.
_touches: docs/acceptance/attacker-parts.md, docs/acceptance/delegate-tools-mode.md, docs/acceptance/hand-use-telemetry.md_
_blocked-by: Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-d52f93_
**Scheduling:** Placed in the final qualification wave (Group 115) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely to close SPEC O6.1/O3.3/O4.4 acceptance records. Its edges on Track 105A (`wi-2633cf`) and Track 106B (`wi-cf1ea6`) are satisfied; its edges on Tracks 108B, 108C, 109A and 109B (`wi-76928e`, `wi-d30894`, `wi-3a82ed`, `wi-66cede`, all shipped) and Tracks 110A, 110D, 110E, 111A, 112A, 112B, 113A, 113B and 114A (`wi-50bc07`, `wi-814d4b`, `wi-75111f`, `wi-a3bf7d`, `wi-eef9cf`, `wi-2fd9e8`, `wi-95c2e5`, `wi-04e0a6`, `wi-d52f93`) are priority-ordering edges only (no shared files), and 109B (shipped) also keeps this Track's real `/review-and-prep` runs in recorded run state; its technical edges on Track 94J (`v0.115.0`, PR #305) and Track 95B (`v0.116.0`, PR #308, item `d574f7e2`) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B (purely documentation evidence records, not changes to existing code paths). It gates no other Track. PM2 already has partial observations (PRs #250 and #253 and a consumer repository's review) and waits only on harness CLI version provenance, which the run's operator can record from the harness at run time; tools-mode PM1 waits on the orchestrator's paired tools-mode run, requested on 2026-11-15. By-hand runs recorded here can also supply rows harvested by Track 115C (`wi-9d6cf2`), and keeping 115B separate from 115A and 115C lets all three disjoint acceptance Tracks run in parallel. Labelled 113B before this regeneration (110B before the 2026-11-29 promotion regeneration).
_Source: PR #256's receipt (2026-11-15: "attacker PM1/PM2 and paired tools-mode qualification remain pending"); `docs/acceptance/attacker-parts.md` and `docs/acceptance/delegate-tools-mode.md` (PM rows pending); PR #283's receipt ("post-merge hand-run readbacks PM1–PM4 in Codex, Muse, Grok and Cursor") and `docs/acceptance/hand-use-telemetry.md` (pending Codex, Muse and Grok rows; Cursor discharged 2026-11-21); PR #305's receipt ("Live by-hand readbacks are tracked in Track 94E"); and Track 95B (PR #308, item `d574f7e2`)._
_read-first: docs/delegated-review.md, docs/acceptance/hand-use-telemetry.md, docs/telemetry.md_
- **Attacker parts PM1 and PM2** -- Run and read back one by-hand review with no caller lines, and finish PM2's harness version provenance. _~50 lines._ (S)
- **Tools-mode PM1 and provenance** -- Record the installed paired run and name the content the dry-run record covers. _~40 lines._ (S)
- **By-hand run-mode readbacks** -- Run one stage by hand in each installed non-Claude harness (Codex, Muse, Grok Build, Antigravity) as its row describes and record the readback or the reason it stays pending. _~30 lines._ (S)


##### Track 115C: Qualify the workflow with two real drivers
_3 tasks . ~270 LOC . medium risk_
_id: wi-9d6cf2_
**Outcome:** The owner can carry real work through every stage both by hand and through a real external orchestrator, and the evidence shows what the documented contract actually supports.
**Supports:** [SPEC](SPEC.md) O3.3 and O4.5 (reshaped from the Paseo host Track by the owner, 2026-11-07: "72c ok").
**Done when:** A dated record names host, harness and versions for real runs by both drivers (the owner by hand, and one real external orchestrator), each run read back in telemetry with the correct run mode, covering, between them, a complete plan-to-authorized-release workflow, interrupted resume, manual-testing pause/resume, `/full-review` finish/restart, an explicit negative hold, an external-consumer handoff consumed from artifacts, a cross-session handoff and stale/partial/held handoffs; it counts operator interventions and keeps pending approvals or failures as holds; it includes the installed `/docs-ship` acceptance below; the matrix rows close the four gaps the Track 93A spot check missed (`WD-07` and `WD-08` strip trust markers from unattested prompts too; `DS-05` proves that no merge command ran; `WD-03` records a stage-run row for an interrupted first segment; `DS-08` reads back `model_source` beside `model`); no unexercised combination is claimed.
_touches: docs/acceptance/workflow-drivers.md_
_blocked-by: Track 70A, Track 72C, Track 71E, Track 74A, Track 76A, Track 75A, Track 26A, Track 23I, Track 23A, Track 26B, Track 65A, Track 66A, Track 66B, Track 72A, Track 79A, Track 80B, Track 87A, Track 89A, Track 90A, Track 91A, Track 90B, Track 91B, Track 92A, Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-d52f93_
**Status (2026-11-29):** Not done; holds stay open (unchanged since PR #291, `bbcdd0a`). PR #291 (`bbcdd0a`, merged 2026-11-22, documentation only, no release) added `docs/acceptance/workflow-drivers.md` as a holds-first matrix of 23 rows (14 `WD-*` and 9 `DS-*`; 0 pass, 23 hold at `8077fa2`), the runbooks for both drivers and seven post-92A telemetry observations. Criteria 1–2 still need the owner's real by-hand runs and one real external orchestrator's runs, each read back in telemetry; no row passes without its own live evidence on `producer_version >= 0.109.0`, and pending approvals or failures stay holds.
**Scheduling:** Placed in the final qualification wave (Group 115) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely for SPEC O3.3/O4.5 acceptance evidence. Its edges on Track 105A (`wi-2633cf`) and Track 106B (`wi-cf1ea6`) are satisfied; its edges on Tracks 108B, 108C, 109A and 109B (`wi-76928e`, `wi-d30894`, `wi-3a82ed`, `wi-66cede`, all shipped) and Tracks 110A, 110D, 110E, 111A, 112A, 112B, 113A, 113B and 114A (`wi-50bc07`, `wi-814d4b`, `wi-75111f`, `wi-a3bf7d`, `wi-eef9cf`, `wi-2fd9e8`, `wi-95c2e5`, `wi-04e0a6`, `wi-d52f93`) are priority-ordering edges only (no shared files), and 109B (shipped) also keeps this Track's real `/review-and-prep` runs in recorded run state; all technical blockers through Track 95B (`v0.116.0`, PR #308) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B's same-files exception (all three tasks fill the same `docs/acceptance/workflow-drivers.md` matrix). **Report-only harvest available:** once installed, this Track's by-hand rows can be harvested from the developer's real by-hand runs across Claude, Codex, Muse, Grok Build and Antigravity as a report-only readback step, alongside orchestrated runs. The other developer-run record Tracks (115A, 115B) do not gate this one and run in parallel in Group 115; a run here can supply their rows, and this Track's real runs feed Track 116A (`wi-b1f0bd`). The external orchestrator may stop at a ready PR; a separate authorized run by hand proves landing. No consumer-repo edits, new spend, unattended release or acceptance-by-idle-status. The independently followed onboarding attempt moved to the public-release stage (Future). Labelled 113C before this regeneration (110C before the 2026-11-29 promotion regeneration).
_Source: PR #291's holds-first matrix (`bbcdd0a`); the Track 93A spot check's four `docs/acceptance/workflow-drivers.md` gaps (WD-07/WD-08 high, DS-05 high, WD-03 medium, DS-08 medium), relayed by an external orchestrator's manager on 2026-11-28 and folded into this card on the developer's run request._
- **Exercise both drivers** -- Run or harvest the matrix's rows (the record exists; this task fills it). Use real host-managed workspaces and approved accounts with the harnesses the owner uses for each stage; retain the bound PR and workspace, test stale/partial/held handoffs, confirm next-stage consumption from artifacts across sessions, include the host-attribution check deferred from Track 26A, and count operator interventions. _~200 documentation lines._ (L)
- **Include installed `/docs-ship` acceptance** -- Run a real docs-only PR through classification, a no-write classification hand-back, selected tests once, same-tree test-record reuse, final receipt hash, policy bump and `docs-ship/v1` without merging, and its interactive merge question; include one Sonnet-class run and one `/roadmap` handoff, and compare work/wait wall time with a recent docs PR shipped through the ordinary path. _~40 lines._ (S)
- **Close the Track 93A spot-check gaps in the matrix** -- Amend rows `WD-07` and `WD-08` (high: strip trust markers from unattested prompts as well as attested ones), `DS-05` (high: prove that no merge command ran, not only that the PR is unmerged), `WD-03` (medium: require the stage-run row an interrupted first segment writes) and `DS-08` (medium: read back `model_source` beside `model`) in `docs/acceptance/workflow-drivers.md`, and capture that evidence in the runs. _~30 lines._ (S)


### Group 116: 1.0 qualification — measured stage cost and optimization decisions

_Depends on: Group 115_

**This group delivers:** Expected cost per stage with an adopt, reject or insufficient-evidence decision for every candidate optimization and the opted-in policy records' after fields filled, completing the final 1.0 SPEC O6 acceptance evidence.

##### Track 116A: Measure each stage's cost and decide each optimization
_4 tasks . ~500 LOC incl. tests . medium risk_
_id: wi-b1f0bd_
**Outcome:** The owner can reproduce an offline report of each stage's measured cost (model work, tool/CI/human waits, reuse and rework), read a documented expected cost per stage, and see an adopt, reject or insufficient-evidence decision for every candidate optimization.
**Supports:** [SPEC](SPEC.md) O6.1–O6.3 (owner, 2026-11-07: P1 joins the 1.0 outcomes with this finish line, and this Track gains the expected stage cost).
**Done when:** A reproducible offline report from sanitized projections separates DOCS/FULL/release-only paths, diff/task size, repo/host, run mode, skill version, waits and fresh versus resumed runs, and reports sample size and missingness; fixtures cover each split. A documented expected cost per stage (wall time and model usage, with sample size and unknowns) is published. Each efficiency-program candidate, including first-cycle overlap (69A), fold, delegation, the docs-only selection and the review run-state redesign (E15, whose adopt decision is Track 86A's record and whose post-default `insufficient-evidence` remeasurement and bounded next measurement are Track 94F's record in `docs/acceptance/review-run-state.md` §5), has measured evidence or a named evidence gap and an adopt, reject or insufficient-evidence decision with its follow-up mapped to existing Future items. The after fields that opted-in review-policy records still hold as unknown are filled from real opted-in runs where they exist, or named as evidence gaps: `docs/acceptance/review-fix-policy.md` for Tracks 33A, 51A and 75A (including whether an installed agent judged 75A's shown evidence and post-audit change classes as the skill asks) and the three after wall times in `docs/acceptance/external-gate.md`. No review gate, model choice or default changes through the study itself.
_touches: scripts/workflow-efficiency-report.py (new), tests/workflow-efficiency-report.test.ts (new), tests/fixtures/workflow-efficiency/ (new), tests/helpers/touchfiles.ts, docs/acceptance/workflow-efficiency.md (new), docs/acceptance/review-fix-policy.md, docs/acceptance/external-gate.md_
_blocked-by: Track 67A, Track 52A, Track 77A, Track 75A, Track 75B, Track 86A, Track 94F, wi-9d6cf2_
**Scheduling:** Placed last (Group 116) under both the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last.") and its technical prerequisite on Track 115C (`wi-9d6cf2`): by design, this study changes no review gate, model choice or default itself — it delivers the SPEC O6.1–O6.3 offline cost report and formal adopt/reject/insufficient-evidence decisions from real runs supplied by Track 115C (and reads Tracks 86A and 94F instead of repeating them). Kept whole as one 4-task card under Track 101B's 0-to-1 and same-files exceptions (and the 2026-10-26 card-size rule): it stands up a greenfield offline report script, test and fixture set and reads the report the baseline builds. Its edge on Track 94F is satisfied (PR #299, `f6b4267`, docs-only: verdict `insufficient-evidence` with a bounded next measurement). Session weight 6. It shares `tests/helpers/touchfiles.ts` with Track 114A (`wi-d52f93`), which lands first through Track 115C's priority edges; Track 108C, which also shared it, shipped in `v0.133.0`. Labelled 114A before this regeneration (111A before the 2026-11-29 promotion regeneration).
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

Group display adjacency (from the packer's DEPENDS output, bins 1–7 named Groups 110–116 — display only, not a launch gate):
```
- Group 110 ← {}
- Group 111 ← {110}
- Group 112 ← {110, 111}
- Group 113 ← {112}
- Group 114 ← {113}
- Group 115 ← {110, 111, 112, 113, 114}
- Group 116 ← {115}
```

Track detail per group:
```
Group 110: Finding-cycle test gaps ∥ verified base-merge resume ∥ /ship-and-land lock diet (in progress)
  +-- Track 110A .......... ~S . 2 tasks   (in flight; narrowed to 2 recorded test gaps)
  +-- Track 110D .......... ~M . 5 tasks   (ready; H-F verified base-merge resume, novel tier; + 3 gaps)
  +-- Track 110E .......... ~M . 4 tasks   (ready; ship suite contract guards + rules stated once)

Group 111: Skip the upgrade-flow prose spawned workers never use
  +-- Track 111A .......... ~M . 5 tasks   (same-code edges on 110D, 110E; all 11 skills; + 3 gaps)

Group 112: Lane-map helper ∥ /ship-and-land release-only path
  +-- Track 112A .......... ~L . 3 tasks   (same-code edges on 110A, 110D, 111A; novel tier; + 2 gaps)
  +-- Track 112B .......... ~M . 2 tasks   (same-code edges on 110E, 111A)

Group 113: Mechanical-merge helper ∥ /ship-and-land outcomes and re-asks
  +-- Track 113A .......... ~L . 1 task    (same-code edge on 112A; novel tier)
  +-- Track 113B .......... ~M . 2 tasks   (same-code edge on 112B)

Group 114: /ship-and-land scripts into tested helpers
  +-- Track 114A .......... ~M . 2 tasks   (same-code edge on 113B)

Group 115: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification
  +-- Track 115A .......... ~M . 2 tasks   (1.0-only; U1–U3 open; priority edges on 110A–114A)
  +-- Track 115B .......... ~S . 3 tasks   (1.0-only; remaining review runs + by-hand readbacks)
  +-- Track 115C .......... ~L . 3 tasks   (1.0-only; two-driver matrix + Track 93A spot-check gaps)

Group 116: 1.0 qualification — measured stage cost and optimization decisions
  +-- Track 116A .......... ~L . 4 tasks   (1.0-only; offline O6 cost study, follows 115C)
```

**7 Groups / 15 Tracks remaining**, 1 declared in progress (Track 110A).

Only owner-confirmed acceptance in PROGRESS can satisfy a stage/checkpoint.

## Future

Deferred: docs/roadmap-future.md (228 items)

## Shipped

History: docs/roadmap-shipped.md
