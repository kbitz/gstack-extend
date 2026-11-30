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

**Order.** The 2026-11-30 shipped-work regeneration (after PR #346, `aca3c2b`,
`v0.137.1`) ran on the developer's word, relayed by an external orchestrator's
manager (verbatim): "regen now is fine". The developer's standing priority rules
(verbatim) continue to govern ordering: "Anything purely for 1.0 spec reqs and
no other benefit should be last." and "I said the tracks that are purely
qualification for 1.0 are last. If I have to test something for a track that
otherwise does something useful, that's OK." About the qualification Tracks the
developer added (verbatim): "110a - 110c are super onerous on me, they require
tons of work on my part. And they aren't that important, that's why they're
last." Under those rules:
- **Group 113** (in progress) holds declared in-flight Tracks 113A (`wi-95c2e5`,
  planning, mechanical-merge check helper) and 113B (`wi-04e0a6`, review,
  `/ship-and-land` outcomes and re-asks), whose prerequisites have all shipped,
  and new ready Track 113C (`wi-97fa0d`, side-by-side versioned installs so an
  upgrade never stops a running stage at `SKILL_REFERENCE_STALE`). 113C shares
  no files with 113A or 113B, so the packer places it in Group 113's bin without
  an artificial wait on 113A or 113B; it is the next unstarted Track immediately
  after in-flight 113A and 113B, ahead of Group 114 and Groups 115–116.
- **Group 114** runs Track 114A (`wi-d52f93`, moving `/ship-and-land`'s
  trailer-rewrite script and `NO_DEPLOY` classifier into tested helpers) after
  Track 113B (`wi-04e0a6`, same-code edge) and new Track 114B (`wi-f7c57e`,
  moving the documentation-audit merge guard's literal Forward and Reverse path
  search into a tested `bin/review-state` helper) after Track 113A
  (`wi-95c2e5`, same-code edge) and Track 113C (`wi-97fa0d`, priority-ordering
  edge), in parallel (disjoint files).
- **Groups 115 and 116** keep the four purely-1.0-qualification Tracks last.
  Their waits on every efficiency and defect-repair Track (now including 113C,
  which is also a technical prerequisite for 115A's O1 install/upgrade
  qualification, and 114B) are explicit edges written on their own cards (no
  shared files). 115A, 115B and 115C then run in parallel; 116A follows 115C,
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

**Labels.** The 2026-11-30 shipped-work regeneration records six shipped Tracks
— 110A (`wi-50bc07`, PR #341 `a3b5e40` `v0.134.2`; merged five minutes before
PR #340 landed), 110E (`wi-75111f`, PR #342 `5b272a8` `v0.134.3`), 110D
(`wi-814d4b`, PR #343 `f436d60` `v0.135.0`), 111A (`wi-a3bf7d`, PR #344
`543cfbc` `v0.136.0`), 112A (`wi-eef9cf`, PR #345 `e187557` `v0.137.0`; gap
`wi-9d133f` cut by the developer and returned to Future) and 112B (`wi-2fd9e8`,
PR #346 `aca3c2b` `v0.137.1`) — retiring Groups 110, 111 and 112 by tombstones.
Tracks 113A (`wi-95c2e5`) and 113B (`wi-04e0a6`) stay declared pinned in
`## In Progress` Group 113 without renumbering; the new ready Track 113C
(`wi-97fa0d`, side-by-side versioned installs) backfills Group 113's unused
letter 113C (disjoint files, no unshipped blockers), and new Track 114B
(`wi-f7c57e`, documentation-audit merge guard path search helper) joins Group
114 beside Track 114A (disjoint files, blocked by 113A and 113C). Existing
unshipped Tracks 114A (`wi-d52f93`), 115A (`wi-4732d3`), 115B (`wi-8b4a30`),
115C (`wi-9d6cf2`) and 116A (`wi-b1f0bd`) keep their labels and work-item IDs
(zero renames).
Shipped numbers through 112 are reserved by tombstones; 64 was never a roadmap
Group.

Target: [SPEC](SPEC.md) O1–O6, 1.0.0 as the owner's own real use by hand and
through an orchestrator; audience ceiling potentially-public. No workspace host
or orchestrator is required; support claims name only exercised combinations.
Implementation, installed/operator evidence and owner acceptance remain
distinct. No new spend or unattended merge is authorized.


## In Progress

### Group 113: Move the mechanical-merge named-risk check into a tested helper ∥ /ship-and-land outcomes and re-asks ∥ side-by-side versioned installs

_Depends on: none_

**This group delivers:** A tested helper that decides whether a late base merge is mechanical for `doc-audit-gap=auto` reuse, failing closed, instead of agent-executed prose (Track 113A, in flight); `/ship-and-land` rules for the outcomes real runs hit, with two developer re-asks removed (Track 113B, in flight); and side-by-side versioned installs with an atomic current pointer so upgrading gstack-extend never stops a running stage at `SKILL_REFERENCE_STALE` (Track 113C, ready now).

##### Track 113A: Move the mechanical-merge named-risk check into a tested review-state helper
_1 task . ~220 LOC incl. tests . high risk_
_id: wi-95c2e5_
**Outcome:** Under `doc-audit-gap=auto`, whether a late base merge counts as mechanical (merge-base counting, the pinned before and after diffs, patch-id comparison and path ordering) is decided by a tested helper comparing normalized diffs instead of agent-executed prose, closing the fail-open gap Track 108A's plan names.
**Supports:** [SPEC](SPEC.md) O3 review contracts and O6. A recorded follow-up of Track 108A (`wi-0e205d`, `v0.132.0`); carded on the developer's word (2026-11-29). Labelled 112A before the 2026-11-29 regeneration.
**Done when:** (1) A `bin/review-state` subcommand computes the **Mechanical merge named risk** inputs that `skills/references/review-and-prep/conditional-post-audit-reuse.md` checks and `conditional-post-audit-classification.md` records as prose (merge-base, `before.diff`, `after.diff`, `patch-id-before`, `patch-id-after`, `merge-local-paths`, failed guard legs in overlap, forward, reverse order) and returns the `Doc-audit named risk:` fields, failing closed on any missing or unreadable input. (2) Fixture tests cover a qualifying mechanical merge, an unequal patch ID, a SPEC path and each failed leg. (3) The references call the helper, the receipt line is unchanged, `docs/workflow-handoffs.md` names the helper, and skill budgets and reference digests stay valid.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-post-audit-classification.md, skills/references/review-and-prep/conditional-post-audit-reuse.md, src/review-state/cli.ts, src/review-state/merge-check.ts (new), docs/workflow-handoffs.md, tests/review-state.test.ts, tests/handoff-contract.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-0e205d, wi-eef9cf_
**Scheduling:** In flight (planning; declared active 2026-11-30, pinned without renumbering). Efficiency and gate hardening, not 1.0-only. Both prerequisites have shipped: Track 108A (`wi-0e205d`, `v0.132.0`) and Track 112A (`wi-eef9cf`, `v0.137.0`). One PR per concern at novel tier (project practice, 2026-11-20). Track 110D's clean two-parent base-merge check sits in the same reference; the plan decides whether the helper covers it too. The two Track 108A recorded test gaps left in Future (`wi-67d80c`, `wi-ef5a17`) name fixture cases this helper can cover.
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
**Scheduling:** In flight (review; declared active 2026-11-30, pinned without renumbering). Efficiency, not 1.0-only; the third `/ship-and-land` diet Track. Its prerequisite Track 112B (`wi-2fd9e8`, `v0.137.1`) has shipped. Runs in parallel with Track 113A and Track 113C (disjoint files). Track 114A (`wi-d52f93`) follows on `skills/ship-and-land.md` and `conditional-land-adapters.md`, and moves the classifier this Track fixes into a helper. Finding sets 2 and 3 are kept together as one Track because both are rules for situations real runs hit with no instruction and both edit the same core and suite (Track 101B's same-files exception; separate PRs would run strictly one after another on the same files).
_Source: intake `wi-04e0a6` `[full-review:necessary,files=skills/ship-and-land.md|docs/telemetry.md]` (Filed by: worker; finding set 2, 4 findings) and intake `wi-2a1014` `[full-review:necessary,files=skills/ship-and-land.md|skills/references/ship-and-land/conditional-land-adapters.md]` (Filed by: worker; finding set 3, 2 findings), both from Track 108B's scoped `/full-review` of `/ship-and-land` at `ac29eb2` (2026-11-29), approved by the developer through the manager's relay (touchpoint `8bb46aec`). Hypotheses are untested and re-investigated before implementing._
_read-first: skills/ship-and-land.md (compact receipt, merge gate, no-deploy adapter), skills/references/ship-and-land/conditional-land-adapters.md, docs/telemetry.md (stage-handoff status mapping)_
- **Rules for four improvised outcomes** -- Add the over-limit receipt rule, the native-receipt outcome on reuse paths, the FULL-path audit reuse decision and the agreed stopped-exit outcome to `skills/ship-and-land.md` and `docs/telemetry.md`, with contract tests (`wi-04e0a6`). _~100 lines incl. tests._ (M)
- **Stop two re-asks** -- Read the deploy configuration from `CLAUDE.md` or `AGENTS.md` in `conditional-land-adapters.md` and carry a declined `TODOS.md` creation to the next invocation, with contract tests (`wi-2a1014`). _~70 lines incl. tests._ (M)

##### Track 113C: Install gstack-extend versions side by side so an upgrade never stops a running stage
_4 tasks . ~300 LOC incl. tests . high risk_
_id: wi-97fa0d_
**Outcome:** An upgrade installs the new gstack-extend version beside the old one and moves the current pointer atomically; a stage that launched on a version keeps reading that version's skill references (and checkout-backed helpers/docs resolved through `_EXTEND_ROOT`) until it ends, so an upgrade never stops a running stage at `SKILL_REFERENCE_STALE`, and old versions are pruned once nothing references them.
**Supports:** [SPEC](SPEC.md) O1 (install, update and recover without breaking running workflows) and O3/O4 (concurrent by-hand and orchestrated stages). Requested by the developer (verbatim, 2026-11-30 about 17:05Z): "why is upgrading the skill so problematic? can't it just keep running on the old one, and new version only applies to new workers?" and "the problem is we are always building stuff, so there is never a good time to upgrade".
**Done when:** (1) `setup` and `bin/update-run` publish versioned install snapshots beside earlier versions and move the current pointer atomically under `bin/lib/install-safety.sh` path safety checks, keeping user-owned files, uninstall, rollback and `bin/update-check` install-status intact and pruning old snapshots once nothing references them. (2) `~/.gstack-extend/bin/preamble` (`bin/lib/preamble.sh`) resolves `--ref` (and checkout-backed live reads such as `_EXTEND_ROOT`) against the version a running stage launched with (or by pinned version/digest) while newly launched stages resolve the atomic current pointer, so upgrading mid-run no longer fails a running stage with `SKILL_REFERENCE_STALE`. (3) Isolated fixtures in `tests/preamble.test.ts`, `tests/update.test.ts`, `tests/setup-hosts.test.ts` and `tests/lib-install-safety.test.ts` prove a running stage keeps reading its launched version's references across a simulated upgrade while a new stage sees the upgraded version, plus atomic switching, install-safety refusals and safe pruning; `docs/installation.md`, `docs/skill-references.md` and `docs/compatibility.md` document the layout and recovery without naming any personal tooling. (4) Placed recorded test gaps `wi-36fe4b` and `wi-90dc4c` have passing tests in `tests/preamble.test.ts`.
_touches: setup, bin/update-run, bin/lib/install-safety.sh, bin/lib/preamble.sh, bin/update-check, docs/installation.md, docs/skill-references.md, docs/compatibility.md, tests/preamble.test.ts, tests/update.test.ts, tests/setup-hosts.test.ts, tests/lib-install-safety.test.ts_
**Scheduling:** Operational blocker and efficiency fix, not 1.0-only; placed first after in-flight Tracks 113A and 113B, ahead of Group 114 (`114A` `/ship-and-land` script helpers and `114B` documentation-audit merge guard helper) and Groups 115–116 (1.0 qualification), on the developer's word (verbatim, 2026-11-30: "regen now is fine"). Ready now with no shared files with 113A or 113B, so the packer places it in Group 113's bin (backfilling 113C under the pin rule) rather than adding an artificial wait on 113A or 113B. Touches protected install paths (`setup`, `bin/update-run`, `bin/lib/install-safety.sh`), so it is a **trust-boundary Track planned at novel tier** (with a fork-list item for the developer at planning). Kept whole as 2 core tasks under Track 101B's same-files exception (versioned snapshot publication and version-pinned preamble resolution share the same install contract, tests and docs and neither delivers mid-run upgrade safety alone), plus 2 placed `tests/preamble.test.ts` recorded test gaps (`wi-36fe4b` from inbox, `wi-90dc4c` from Future; session weight 6, 4 tasks). Other matching Future recorded test gaps on `setup`/`bin/update-run`/`bin/update-check` stay in Future under the size caps. **Verified cause at `aca3c2b`:** `bin/lib/preamble.sh` resolves `_EXTEND_ROOT` from `~/.claude/skills/<skill>/SKILL.md` or `~/.codex/skills/<skill>/.extend-root` to the single git checkout and checks `_REF_PATH="$_EXTEND_ROOT/skills/references/$_ER_SKILL/$_REF_FILE.md"` against `--expect <digest>`, exiting 1 with `SKILL_REFERENCE_STALE` on mismatch; `bin/update-run` fast-forwards `$INSTALL_DIR` in place (`git merge --ff-only` / `git pull --ff-only`) and runs `setup`, overwriting references, helpers and host copies underneath any running stage whose skill core was already loaded or frozen at launch. Verified reference digests for `conditional-pregate-narrowing.md`: `v0.136.0` = `fcd5e19d31bd5074`, `v0.137.1` = `87bd74b157d5abab`. Consumer-side work (recording each item's launched version and dropping any external upgrade hold) belongs outside this repository.
_Source: developer decision relayed by an external orchestrator's manager (store message `184b9553`, 2026-11-30), evidenced by the 0.136.0 → 0.137.1 upgrade stopping two external-orchestrator reviews (items `2aeb7250`, `32e259f5`) at `SKILL_REFERENCE_STALE` on `conditional-pregate-narrowing` (expected digest `fcd5e19d31bd5074`, actual `87bd74b157d5abab`) after each passed its external full suite, and the 0.131.0 → 0.132.0 upgrade stopping item `f3819acc` twice (store `d8ad6145`, 2026-11-29). Also carries inbox recorded test gap `wi-36fe4b` (Track 111A, PR #344) and promoted Future recorded test gap `wi-90dc4c` (Track 94I, PR #302), both `[review:files=bin/lib/preamble.sh|tests/preamble.test.ts]`._
_read-first: setup, bin/update-run, bin/lib/install-safety.sh, bin/lib/preamble.sh, bin/update-check, docs/installation.md, docs/skill-references.md_
- **Versioned install snapshots, atomic current pointer and pruning** -- Publish versioned install directories beside earlier versions in `setup` and `bin/update-run` with an atomic current pointer, `bin/lib/install-safety.sh` path checks, `bin/update-check` parity, uninstall handling and pruning once nothing references an old version, with tests in `tests/update.test.ts`, `tests/setup-hosts.test.ts` and `tests/lib-install-safety.test.ts`. _~130 lines incl. tests._ (M)
- **Pin running-stage reference and root resolution in preamble and docs** -- Update `bin/lib/preamble.sh` so a running stage resolves `--ref` and checkout-backed live reads against its launched version while new workers follow the atomic current pointer, add upgrade-while-running fixtures in `tests/preamble.test.ts`, and update `docs/installation.md`, `docs/skill-references.md` and `docs/compatibility.md`. _~120 lines incl. tests._ (M)
- **Cover spawned marker with quiet, failed or unresolved preambles (`wi-36fe4b`)** -- Combine `spawned` and `unattended` session kinds with quiet or failed update checks and default no-root starts in `tests/preamble.test.ts` (`[review:files=bin/lib/preamble.sh|tests/preamble.test.ts]`, Track 111A). _~20 lines._ (S)
- **Cover preamble digest provider fallbacks and snapshot I/O failures (`wi-90dc4c`)** -- Expose `sha256sum`, `shasum` and `openssl` individually (and none) plus injected temporary snapshot allocation/copy failures in `tests/preamble.test.ts` (`[review:files=bin/lib/preamble.sh|tests/preamble.test.ts]`, Track 94I). _~30 lines._ (S)


## Current Plan

_tombstone: 17, 19, 20, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 47, 48, 49, 50, 51, 52, 57, 58, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 100, 101, 102, 104, 105, 106, 107, 108, 109, 110, 111, 112_

### Group 114: Move /ship-and-land's two scripts into tested helpers ∥ documentation-audit merge guard path search helper

_Depends on: Group 113_

**This group delivers:** `/ship-and-land`'s trailer-rewrite script and no-deploy classifier run as tested `bin/` helpers instead of prose the agent copies, freeing more byte budget on the skill every code PR runs (Track 114A); and the documentation-audit merge guard's literal Forward and Reverse path search runs as a tested `bin/review-state` helper instead of agent-executed prose (Track 114B).

##### Track 114A: Move /ship-and-land's trailer-rewrite script and NO_DEPLOY classifier into tested helpers
_2 tasks . ~260 LOC incl. tests . medium risk_
_id: wi-d52f93_
**Outcome:** The commit-trailer rewrite and the `NO_DEPLOY` classification `/ship-and-land` runs come from `bin/` helpers with `--help` contracts and their own tests instead of a script and an awk program the agent copies out of reference files, so those mechanics are tested code and the references shrink.
**Supports:** [SPEC](SPEC.md) O6 and the project's Design rule (helpers do mechanics). The mechanics half of approved finding set 5 of the Track 108B clean-up pilot (2026-11-29).
**Done when:** (1) A helper performs the trailer rewrite that `skills/references/ship-and-land/conditional-trailer-check.md` carries as a script, and the trailer prose in `skills/ship-and-land.md` stops re-describing it and drops the Cursor mention (support dropped 2026-11-21). (2) A helper performs the `## Deploy Configuration` / `NO_DEPLOY` classification that `conditional-land-adapters.md` carries as an awk program, including the instruction-file rule Track 113B sets. (3) Each helper has a `--help` contract and tests, new tests are registered in `MANUAL_TOUCHFILES` with `.gstack/pregate.json` resynced, a helper that execs Bun follows the launcher rules in `CLAUDE.md`'s Testing section (widening `_touches:` before implementation if it does), the references call the helpers, and the PR records the bytes freed; skill budgets and reference digests stay valid.
_touches: skills/ship-and-land.md, skills/references/ship-and-land/conditional-trailer-check.md, skills/references/ship-and-land/conditional-land-adapters.md, bin/trailer-check (new), bin/deploy-config (new), tests/ship-and-land-helpers.test.ts (new), tests/helpers/touchfiles.ts, .gstack/pregate.json_
_blocked-by: wi-04e0a6_
**Scheduling:** Efficiency, not 1.0-only; the last `/ship-and-land` diet Track. Same-code edge on Track 113B (`wi-04e0a6`; `skills/ship-and-land.md`, `conditional-land-adapters.md`, whose classifier 113B fixes before this Track moves it). Split from finding set 5's prose half (Track 110E, shipped in `v0.134.3`) as a separate concern: new helpers and tests rather than subtraction. Two tasks kept together because both move reference mechanics into helpers on the same reference set and the same new test file (same-files exception). Helper names are the plan's choice; the `(new)` paths are placeholders. `tests/helpers/touchfiles.ts` is a global touchfile, so this Track's PR runs the full suite; it shares that file with Track 116A, which follows through the qualification Tracks' priority edges. Verified at `aca3c2b`: `skills/ship-and-land.md` still names Cursor in its trailer prose.
_Source: intake `wi-d52f93` `[full-review:necessary,files=skills/ship-and-land.md]` (Filed by: worker; finding set 5, 23 findings; its prose half shipped in Track 110E, `v0.134.3`) from Track 108B's scoped `/full-review` of `/ship-and-land` at `ac29eb2` (2026-11-29), approved by the developer through the manager's relay (touchpoint `8bb46aec`); the record estimates the two scripts at about 3.35 KB. Its hypothesis is untested and is re-investigated before implementing._
_read-first: skills/references/ship-and-land/conditional-trailer-check.md, skills/references/ship-and-land/conditional-land-adapters.md, CLAUDE.md (Design, Testing)_
- **Trailer-rewrite helper** -- Move the trailer-rewrite script into a `bin/` helper with a `--help` contract and tests, and replace the script and the re-description in the reference and core. _~130 lines incl. tests._ (M)
- **No-deploy classifier helper** -- Move the `## Deploy Configuration` / `NO_DEPLOY` awk classifier into a `bin/` helper with a `--help` contract and tests, and call it from `conditional-land-adapters.md`. _~130 lines incl. tests._ (M)

##### Track 114B: Move the documentation-audit merge guard's literal Forward and Reverse path search into a tested review-state helper
_1 task . ~240 LOC incl. tests . high risk_
_id: wi-f7c57e_
**Outcome:** Under `doc-audit-gap=auto`, the two-way merge guard that decides whether an earlier documentation audit carries across a base merge runs its Overlap, Forward and Reverse literal path searches in a tested `bin/review-state` helper instead of agent-executed prose, failing closed on missing or unreadable inputs.
**Supports:** [SPEC](SPEC.md) O3 review contracts and O6 (reliability of review-gate credit decisions). Follow-up from Track 113A's plan review (user challenge UC1; both review voices placed the larger trust gap in this guard), carded on the developer's word (verbatim, 2026-11-30): "1 - card follow-up".
**Done when:** (1) A stateless `bin/review-state` subcommand (`src/review-state/doc-guard.ts` behind `src/review-state/cli.ts`, failing closed and outside D1's degraded path like `lane-map`) computes the two-way merge guard defined in `skills/references/review-and-prep/conditional-post-audit-reaudit.md` item 2: protected-path 1(a) filtering (including `doc-roots-<audit_id>.txt` and the audit snapshot `docs` list), **Overlap**, **Forward** literal search across PR documentation files for base-side changed paths, and **Reverse** literal search across base-side documentation files for PR changed paths and any parent-named contract terms, enforcing the history-file exclusions (changelogs, roadmaps, backlogs, archived plans), the `CHANGELOG.md`/`VERSION` non-term exclusions, deterministic `overlap,forward,reverse` leg and path ordering/deduplication, and `[unsafe path]` display rules. (2) Fixture tests in `tests/review-state.test.ts` cover passing merges, Overlap/Forward/Reverse failures (including parent-named contract terms), 1(a) protected paths and doc roots, history-file and `CHANGELOG.md`/`VERSION` exclusions, unsafe path characters and fail-closed refusals on missing/unreadable inputs or Git command failures. (3) `skills/references/review-and-prep/conditional-post-audit-reaudit.md` (and `conditional-post-audit-reuse.md` for guard evidence/failure capture) call the helper, `docs/review-run-state-calls.md` (and `docs/workflow-handoffs.md` if guard tokens or notes update) document the subcommand, `tests/skill-protocols-review-and-prep.test.ts` locks the helper call and refusal handling, and skill budgets and reference digests in `skills/review-and-prep.md` stay valid.
_touches: skills/review-and-prep.md, skills/references/review-and-prep/conditional-post-audit-reaudit.md, skills/references/review-and-prep/conditional-post-audit-reuse.md, src/review-state/cli.ts, src/review-state/doc-guard.ts (new), docs/review-run-state-calls.md, docs/workflow-handoffs.md, tests/review-state.test.ts, tests/skill-protocols-review-and-prep.test.ts_
_blocked-by: wi-95c2e5, wi-97fa0d_
**Scheduling:** Review-gate credit decision hardening, not 1.0-only; **planned at novel tier** as its own Track (one PR per concern). Same-code edge on Track 113A (`wi-95c2e5`; shares `src/review-state/cli.ts`, `skills/review-and-prep.md`, `skills/references/review-and-prep/conditional-post-audit-reuse.md`, `docs/workflow-handoffs.md`, `tests/review-state.test.ts` and `tests/skill-protocols-review-and-prep.test.ts`), and priority-ordering edge on Track 113C (`wi-97fa0d`, side-by-side versioned installs) per the developer's ordering decision. Shares no files with Track 114A (`wi-d52f93`), so the packer places both in Group 114 in parallel once their Group 113 blockers land. Helper subcommand and module filename (`src/review-state/doc-guard.ts (new)`) are placeholders and the plan's choice. **Verified at `aca3c2b`:** `skills/references/review-and-prep/conditional-post-audit-reaudit.md` item 2 (lines 60–78) states the two-way merge guard's Overlap, Forward and Reverse literal searches as agent-executed prose referencing **Bound the documentation audit** item 3's `git grep` rule, and `skills/references/review-and-prep/conditional-post-audit-reuse.md` lines 137–138 and 178–181 specify guard evaluation before named-risk and NUL-split evidence capture.
_Source: Track 113A's plan review (user challenge UC1; both review voices placed the larger trust gap in the documentation-audit merge guard's Forward and Reverse literal path search in `conditional-post-audit-reaudit.md`), which 113A declined to widen into; carded as a follow-up Track on the developer's word (verbatim, 2026-11-30, relayed by an external orchestrator's manager): "1 - card follow-up"._
_read-first: skills/references/review-and-prep/conditional-post-audit-reaudit.md, skills/references/review-and-prep/conditional-post-audit-reuse.md, skills/references/review-and-prep/conditional-doc-audit-and-gates.md, src/review-state/cli.ts, src/review-state/lane-map.ts, docs/review-run-state-calls.md_
- **Documentation-audit merge guard subcommand** -- Implement the stateless guard helper in `src/review-state/doc-guard.ts` behind `src/review-state/cli.ts`, replace the guard prose in `conditional-post-audit-reaudit.md` (and evidence note in `conditional-post-audit-reuse.md`) with the call, update `docs/review-run-state-calls.md` and `docs/workflow-handoffs.md`, and add unit, CLI and protocol tests. _~240 lines incl. tests._ (L)

### Group 115: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification

_Depends on: Group 113, Group 114_

**This group delivers:** Purely 1.0 SPEC acceptance evidence, run in parallel after every efficiency and defect-repair Track lands: closure of the open U1–U3 install/upgrade qualification gaps on the shipped upstream-aligned, side-by-side upgrade flow (115A), the remaining real review records and non-Claude by-hand run-mode readbacks (115B), and real by-hand and orchestrated workflow evidence on the holds-first matrix, including the four rows the Track 93A spot check missed (115C).

##### Track 115A: Qualify install, upgrade and recovery on the owner's machines
_2 tasks . ~100 LOC . medium risk_
_id: wi-4732d3_
**Outcome:** The owner can install, onboard, upgrade and recover a working skill set on a fresh machine from the published instructions, with end-to-end evidence of loaded skill identity and a real legacy four-part upgrade through the default remote.
**Supports:** [SPEC](SPEC.md) O1 (all three criteria) and O5.2; the preserved published three-part upgrade obligation from Track 28A planning (2026-10-23), whose trigger was met by `v0.48.0`.
**Done when:** `docs/acceptance/install-upgrade.md` closes the three open checks left after PR #303 (`5da0ec8`) and PR #321 (`273dd1a`): (1) **U1** — authenticated onboarding and loaded skill identity verified on the exercised Claude Code and Codex profiles after install/upgrade; (2) **U2** — a real legacy four-part install (`v0.47.0.0`) upgraded through the default remote (`https://github.com/kbitz/gstack-extend.git`) following the Task 2 owner runbook, plus released-updater stable-channel qualification, with offered and installed commit/tag identity, v2/v4 reader compatibility, working recovery and unchanged user state (or an explicit recorded owner waiver); and (3) **U3** — disposition of open defects 7 (same-version `JUST_UPGRADED`) and 9 (duplicate `~/.local/bin` tip) and owner confirmation before O1 counts in `docs/PROGRESS.md`.
_touches: docs/acceptance/install-upgrade.md_
_blocked-by: Track 70A, Track 28A, wi-b9f147, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e_
**Status (2026-11-30):** Not done; gaps U1–U3 and released-updater qualification stay open. Track 105A shipped the upstream-aligned upgrade flow (PR #324, `a950216`, `v0.127.0`), and its PR body routes live host qualification of that flow here, naming this Track by its former label 106A. PR #303 (`5da0ec8`, merged 2026-11-23, docs-only, no release) created `docs/acceptance/install-upgrade.md` covering isolated scratch-HOME fresh install and onboarding (`v0.111.0`, `54fd6df`), the live `v0.112.2` (`39c2b0c`, PR #300) Bun prerequisite re-check, one-release upgrade preservation (`v0.110.1` → `v0.111.0`), per-file recovery and rollback/resume; PR #321 (`273dd1a`, `v0.124.0`, Track 102B) added a candidate-driven stable-channel upgrade check against the public remote while keeping released-updater qualification and U1–U3 open. On the developer's "SHIP WITH GAPS OPEN" decision (PR #303, touchpoint `1777c7d5`, bound to `51813798`), U1, U2 (Task 2 published legacy upgrade — open failure) and U3 (owner confirmation of O1) were deferred as PR #303 readiness gates and remain open acceptance obligations here.
**Scheduling:** Placed in the final qualification wave (Group 115) under the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last."; "I said the tracks that are purely qualification for 1.0 are last. If I have to test something for a track that otherwise does something useful, that's OK."): this Track changes no code or workflow efficiency and exists solely for SPEC O1/O5.2 acceptance evidence. Its technical edges on Track 70A (`v0.72.0`), Track 28A (`v0.47.0.0`), Track 102B (`wi-b9f147`, `v0.124.0`) and Track 105A (`wi-2633cf`, `v0.127.0`) are satisfied, and its new edge on Track 113C (`wi-97fa0d`) is both priority-ordering and technical so O1 qualification exercises the final side-by-side install/upgrade UX once; its edges on shipped Tracks 106B, 108B, 108C, 109A, 109B, 110A, 110D, 110E, 111A, 112A and 112B (all satisfied) and unfinished Tracks 113A, 113B, 114A and 114B (`wi-95c2e5`, `wi-04e0a6`, `wi-d52f93`, `wi-f7c57e`) are priority-ordering edges only (no shared files) keeping purely-1.0 qualification after all efficiency and defect-repair Tracks. Kept whole as a 2-task owner-acceptance documentation card under Track 101B's same-files exception (both tasks update `docs/acceptance/install-upgrade.md` during one owner install/upgrade qualification session). Candidate or `file://`-remote proof does not satisfy U2. Kept separate from 115B and 115C because their acceptance files are disjoint, so all three run in parallel. Labelled 113A before the 2026-11-29 regeneration (110A before the 2026-11-29 promotion regeneration).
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
_blocked-by: Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e_
**Scheduling:** Placed in the final qualification wave (Group 115) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely to close SPEC O6.1/O3.3/O4.4 acceptance records. Its edges on shipped Tracks through 112B (all satisfied) and unfinished Tracks 113A, 113B, 113C, 114A and 114B (`wi-95c2e5`, `wi-04e0a6`, `wi-97fa0d`, `wi-d52f93`, `wi-f7c57e`) are priority-ordering edges only (no shared files), and 109B (shipped) also keeps this Track's real `/review-and-prep` runs in recorded run state; its technical edges on Track 94J (`v0.115.0`, PR #305) and Track 95B (`v0.116.0`, PR #308, item `d574f7e2`) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B (purely documentation evidence records, not changes to existing code paths). It gates no other Track. PM2 already has partial observations (PRs #250 and #253 and a consumer repository's review) and waits only on harness CLI version provenance, which the run's operator can record from the harness at run time; tools-mode PM1 waits on the orchestrator's paired tools-mode run, requested on 2026-11-15. By-hand runs recorded here can also supply rows harvested by Track 115C (`wi-9d6cf2`), and keeping 115B separate from 115A and 115C lets all three disjoint acceptance Tracks run in parallel. Labelled 113B before the 2026-11-29 regeneration (110B before the 2026-11-29 promotion regeneration).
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
_blocked-by: Track 70A, Track 72C, Track 71E, Track 74A, Track 76A, Track 75A, Track 26A, Track 23I, Track 23A, Track 26B, Track 65A, Track 66A, Track 66B, Track 72A, Track 79A, Track 80B, Track 87A, Track 89A, Track 90A, Track 91A, Track 90B, Track 91B, Track 92A, Track 94J, Track 95B, wi-2633cf, wi-cf1ea6, wi-3a82ed, wi-66cede, wi-50bc07, wi-76928e, wi-eef9cf, wi-95c2e5, wi-d30894, wi-814d4b, wi-75111f, wi-a3bf7d, wi-2fd9e8, wi-04e0a6, wi-97fa0d, wi-d52f93, wi-f7c57e_
**Status (2026-11-30):** Not done; holds stay open (unchanged since PR #291, `bbcdd0a`). PR #291 (`bbcdd0a`, merged 2026-11-22, documentation only, no release) added `docs/acceptance/workflow-drivers.md` as a holds-first matrix of 23 rows (14 `WD-*` and 9 `DS-*`; 0 pass, 23 hold at `8077fa2`), the runbooks for both drivers and seven post-92A telemetry observations. Criteria 1–2 still need the owner's real by-hand runs and one real external orchestrator's runs, each read back in telemetry; no row passes without its own live evidence on `producer_version >= 0.109.0`, and pending approvals or failures stay holds.
**Scheduling:** Placed in the final qualification wave (Group 115) under the developer's standing rule ("the tracks that are purely qualification for 1.0 are last"): this Track changes no code or workflow efficiency and exists solely for SPEC O3.3/O4.5 acceptance evidence. Its edges on shipped Tracks through 112B (all satisfied) and unfinished Tracks 113A, 113B, 113C, 114A and 114B (`wi-95c2e5`, `wi-04e0a6`, `wi-97fa0d`, `wi-d52f93`, `wi-f7c57e`) are priority-ordering edges only (no shared files), and 109B (shipped) also keeps this Track's real `/review-and-prep` runs in recorded run state; all technical blockers through Track 95B (`v0.116.0`, PR #308) are already satisfied. Kept whole as a 3-task owner-acceptance documentation card under Track 101B's same-files exception (all three tasks fill the same `docs/acceptance/workflow-drivers.md` matrix). **Report-only harvest available:** once installed, this Track's by-hand rows can be harvested from the developer's real by-hand runs across Claude, Codex, Muse, Grok Build and Antigravity as a report-only readback step, alongside orchestrated runs. The other developer-run record Tracks (115A, 115B) do not gate this one and run in parallel in Group 115; a run here can supply their rows, and this Track's real runs feed Track 116A (`wi-b1f0bd`). The external orchestrator may stop at a ready PR; a separate authorized run by hand proves landing. No consumer-repo edits, new spend, unattended release or acceptance-by-idle-status. The independently followed onboarding attempt moved to the public-release stage (Future). Labelled 113C before the 2026-11-29 regeneration (110C before the 2026-11-29 promotion regeneration).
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
**Scheduling:** Placed last (Group 116) under both the developer's standing rule ("Anything purely for 1.0 spec reqs and no other benefit should be last.") and its technical prerequisite on Track 115C (`wi-9d6cf2`): by design, this study changes no review gate, model choice or default itself — it delivers the SPEC O6.1–O6.3 offline cost report and formal adopt/reject/insufficient-evidence decisions from real runs supplied by Track 115C (and reads Tracks 86A and 94F instead of repeating them). Kept whole as one 4-task card under Track 101B's 0-to-1 and same-files exceptions (and the 2026-10-26 card-size rule): it stands up a greenfield offline report script, test and fixture set and reads the report the baseline builds. Its edge on Track 94F is satisfied (PR #299, `f6b4267`, docs-only: verdict `insufficient-evidence` with a bounded next measurement). Session weight 6. It shares `tests/helpers/touchfiles.ts` with Track 114A (`wi-d52f93`), which lands first through Track 115C's priority edges; Track 108C, which also shared it, shipped in `v0.133.0`. Labelled 114A before the 2026-11-29 regeneration (111A before the 2026-11-29 promotion regeneration).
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

Group display adjacency (from the packer's DEPENDS output, bins 1–4 named Groups 113–116 — display only, not a launch gate):
```
- Group 113 ← {}
- Group 114 ← {113}
- Group 115 ← {113, 114}
- Group 116 ← {115}
```

Track detail per group:
```
Group 113: Mechanical-merge helper ∥ /ship-and-land outcomes and re-asks ∥ side-by-side installs (in progress)
  +-- Track 113A .......... ~L . 1 task    (in flight: planning; novel tier)
  +-- Track 113B .......... ~M . 2 tasks   (in flight: review)
  +-- Track 113C .......... ~M . 4 tasks   (ready now; side-by-side installs, novel tier; + 2 gaps)

Group 114: /ship-and-land scripts into tested helpers ∥ doc-audit merge guard helper
  +-- Track 114A .......... ~M . 2 tasks   (same-code edge on 113B)
  +-- Track 114B .......... ~L . 1 task    (same-code edge on 113A, waits on 113C; novel tier)

Group 115: 1.0 qualification — install/upgrade gaps ∥ remaining real review and run-mode records ∥ two-driver workflow qualification
  +-- Track 115A .......... ~M . 2 tasks   (1.0-only; U1–U3 open; waits on 113A–114B incl. 113C)
  +-- Track 115B .......... ~S . 3 tasks   (1.0-only; remaining review runs + by-hand readbacks)
  +-- Track 115C .......... ~L . 3 tasks   (1.0-only; two-driver matrix + Track 93A spot-check gaps)

Group 116: 1.0 qualification — measured stage cost and optimization decisions
  +-- Track 116A .......... ~L . 4 tasks   (1.0-only; offline O6 cost study, follows 115C)
```

**4 Groups / 9 Tracks remaining**, 2 declared in progress (Tracks 113A, 113B) and 1 ready in Group 113 (Track 113C).

Only owner-confirmed acceptance in PROGRESS can satisfy a stage/checkpoint.

## Future

Deferred: docs/roadmap-future.md (267 items)

## Shipped

History: docs/roadmap-shipped.md
