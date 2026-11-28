### [review:files=src/audit/lib/pack.ts|tests/lib-pack.test.ts] Test gap: Verify distinct sorted witnesses in same-code repair output
- **ID:** wi-dd758f
- **Test gap:** no demonstrated defect; filed under test-gaps=record
- **Description:** Current missing-edge coverage checks one literal file. The separate FOLDER_ONLY tests exercise folder matches without checking the SAME_CODE_TO_WRITE repair witnesses.
- **Hypothesis (untested):** When these messages or match rules change, exercise multiple normalized witnesses including a folder/file overlap and verify deduplication and ordering.
- **Upstream severity:** INFORMATIONAL
- **Found in:** src/audit/lib/pack.ts:734
- **Evidence:** Preparation coverage audit traced the path to current tests and found no failing behavior.
- **Context:** Filed by /review-and-prep for the Track-level roadmap edges change (2026-11-28).
- **Effort:** ? (user triages in /roadmap)
