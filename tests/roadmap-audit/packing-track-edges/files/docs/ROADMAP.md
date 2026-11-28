# Roadmap

## In Progress

_(none)_

## Current Plan

#### Group 1: Mixed lanes
_Depends on: none_

##### Track 1A: One
_1 task . ~S . low risk . [a.ts]_
_id: wi-a10001_
_touches: src/a.ts_
_out: 1B, 2A, 2B, 3A_
_produces: a.ts helper_

- **Write helper A** -- . _src/a.ts, ~20 lines._ (S)

##### Track 1B: Two
_1 task . ~S . low risk . [b.ts]_
_id: wi-b10001_
_touches: src/b.ts_
_out: 1A, 2A, 2B, 3A_
_produces: b.ts helper_

- **Write helper B** -- . _src/b.ts, ~20 lines._ (S)

#### Group 2: Parallel dependents
_Depends on: Group 1_

##### Track 2A: Consumer A
_1 task . ~S . low risk . [c.ts]_
_id: wi-a20002_
_touches: src/c.ts_
_blocked-by: wi-a10001_
_read-first: 1A_
_out: 2B, 3A_
_produces: c.ts uses helper A_

- **Consume helper A** -- . _src/c.ts, ~20 lines._ (S)

##### Track 2B: Consumer B
_1 task . ~S . low risk . [d.ts]_
_id: wi-b20002_
_touches: src/d.ts_
_blocked-by: wi-b10001_
_read-first: 1B_
_out: 2A, 3A_
_produces: d.ts uses helper B_

- **Consume helper B** -- . _src/d.ts, ~20 lines._ (S)

#### Group 3: Follow-up
_Depends on: Group 1, Group 2_

##### Track 3A: Follow-up on B after A
_1 task . ~S . low risk . [b.ts]_
_id: wi-a30003_
_touches: src/b.ts_
_blocked-by: wi-a20002, wi-b10001_
_read-first: 1B, 2A_
_produces: b.ts follow-up_

Prerequisite: Track 2A (`wi-a20002`). Same-code ordering: `wi-b10001` shares `src/b.ts`.

- **Update helper B** -- . _src/b.ts, ~20 lines._ (S)

## Future

## Shipped

History: docs/roadmap-shipped.md
