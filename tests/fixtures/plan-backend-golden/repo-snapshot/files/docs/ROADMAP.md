# Roadmap

A condensed snapshot of the repository's planning layout.

## In Progress

### Group 114: Documentation-audit merge guard

_Depends on: none_

**This group delivers:** A tested path search for the documentation-audit merge guard.

##### Track 114B: Move the documentation-audit merge guard into a tested helper
_1 task . ~240 LOC incl. tests . high risk_
_id: wi-f7c57e_
_touches: src/review-state/, tests/review-state.test.ts_
_blocked-by: wi-95c2e5, wi-97fa0d_

- **Move path search into a helper** -- Implement and test the review-state subcommand. (L)

## Current Plan

_tombstone: 113_

### Group 115: Lock files-mode output

_Depends on: Group 114_

**This group delivers:** Golden regressions for the files-mode planning commands.

##### Track 115A: Lock files-mode pack, audit and ID output
_2 tasks . ~180 LOC incl. tests . low risk_
_id: wi-3316d3_
_touches: tests/plan-backend-golden.test.ts (new), tests/fixtures/plan-backend-golden/, tests/helpers/touchfiles.ts, .gstack/pregate.json_
_blocked-by: wi-f7c57e_

- **Add the golden harness** -- Compare the planning commands' output against a fixed snapshot. (S)
- **Register selection** -- Run the golden tests when their inputs change. (S)

### Group 116: Read-only plan backend

_Depends on: Group 115_

**This group delivers:** The read-only CLI for the plan backend.

##### Track 116A: Add the read-only plan backend CLI
_2 tasks . ~300 LOC incl. tests . medium risk_
_id: wi-c91ee1_
_touches: bin/roadmap-gh (new), src/roadmap-gh/, tests/helpers/touchfiles.ts, .gstack/pregate.json_
_blocked-by: wi-3316d3_

- **Map plan membership** -- Read plan membership and report the proposed diff. (M)

## Future

Deferred: docs/roadmap-future.md (1 item)

## Shipped

History: docs/roadmap-shipped.md
