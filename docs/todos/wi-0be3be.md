### [review:files=skills/references/review-and-prep/conditional-post-audit-reuse.md|tests/skill-protocols-review-and-prep.test.ts] Test gap: Lock whole-line and path equality in the named-risk instructions
- **ID:** wi-0be3be
- **Test gap:** no demonstrated defect; filed under `test-gaps=record`
- **Description:** The executable Git fixture implements comparisons in its own classifier. It can keep refusing the rename fixture if the source instructions drop the path equality clause.
- **Hypothesis (untested):** Strip each owning instruction independently with fresh digests and require the protocol check to fail for both the complete patch-id line and the raw NUL path list comparison.
- **Upstream severity:** INFORMATIONAL
- **Found in:** skills/references/review-and-prep/conditional-post-audit-reuse.md:142
- **Evidence:** Read-only coverage audit at `5ea3585`. E16 passed on that commit. The audit reproduced no failure on this path.
- **Context:** Filed by /review-and-prep on the Track 108A feature branch at `5ea3585` (2026-11-28 EST). Draft creation follows the external test gate.
- **Effort:** ? (user triages in /roadmap)
