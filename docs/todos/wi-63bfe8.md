### [review:files=skills/references/review-and-prep/conditional-post-audit-reuse.md|tests/skill-protocols-review-and-prep.test.ts] Test gap: Exercise both empty named-risk deltas
- **ID:** wi-63bfe8
- **Test gap:** no demonstrated defect; filed under `test-gaps=record`
- **Description:** The fixture covers nonempty mismatches and invalid patch ID output. It has no explicit empty before or empty after case following a failed guard.
- **Hypothesis (untested):** Construct qualifying merge shapes with an empty before delta and an empty result delta. Check the empty-delta and pr-delta-changed outcomes separately.
- **Upstream severity:** INFORMATIONAL
- **Found in:** skills/references/review-and-prep/conditional-post-audit-reuse.md:141
- **Evidence:** Read-only coverage audit at `5ea3585`. E16 passed on that commit. The audit reproduced no failure on this path.
- **Context:** Filed by /review-and-prep on the Track 108A feature branch at `5ea3585` (2026-11-28 EST). Draft creation follows the external test gate.
- **Effort:** ? (user triages in /roadmap)
