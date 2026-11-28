### [review:files=src/audit/lib/pack.ts|tests/lib-pack.test.ts] Test gap: Verify declared dependencies survive mixed transitive reduction
- **ID:** wi-59bdbf
- **Test gap:** no demonstrated defect; filed under test-gaps=record
- **Description:** The packer has separate coverage for declared edges and inferred-only reduction. No durable assertion combines both in one graph with a redundant declared dependency.
- **Hypothesis (untested):** When this projection is changed, add a mixed graph and check that transitive reduction removes only inferred edges.
- **Upstream severity:** INFORMATIONAL
- **Found in:** src/audit/lib/pack.ts:697
- **Evidence:** Preparation coverage audit traced the path to current tests and found no failing behavior.
- **Context:** Filed by /review-and-prep for the Track-level roadmap edges change (2026-11-28).
- **Effort:** ? (user triages in /roadmap)
