### [review:files=skills/references/review-and-prep/conditional-post-audit-reuse.md|tests/skill-protocols-review-and-prep.test.ts] Test gap: Lock all three SPEC path sources for named-risk reuse
- **ID:** wi-b83fc4
- **Test gap:** no demonstrated defect; filed under `test-gaps=record`
- **Description:** The fixture tests each side and the local delta with fixture-owned list selection. The protocol does not independently bind that scope to the owning skill instruction.
- **Hypothesis (untested):** Mutate the SPEC checks to omit one list at a time and require a protocol failure. Preserve the late merge fixture where only the local PR delta reveals the SPEC change.
- **Upstream severity:** INFORMATIONAL
- **Found in:** skills/references/review-and-prep/conditional-post-audit-reuse.md:144
- **Evidence:** Read-only coverage audit at `5ea3585`. E16 passed on that commit. The audit reproduced no failure on this path.
- **Context:** Filed by /review-and-prep on the Track 108A feature branch at `5ea3585` (2026-11-28 EST). Draft creation follows the external test gate.
- **Effort:** ? (user triages in /roadmap)
