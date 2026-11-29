### [review:files=skills/references/review-and-prep/conditional-post-audit-reuse.md|tests/skill-protocols-review-and-prep.test.ts] Test gap: Check named-risk Git version and command error outcomes
- **ID:** wi-ef5a17
- **Test gap:** no demonstrated defect; filed under `test-gaps=record`
- **Description:** Current checks lock the diagnostic vocabulary. They do not distinguish the outcomes when patch-id fails on old Git and on a supported release.
- **Hypothesis (untested):** Use isolated command outcomes to check that an unsupported verbatim mode gives the upgrade context and an unexpected modern Git error gives command-failed.
- **Upstream severity:** INFORMATIONAL
- **Found in:** skills/references/review-and-prep/conditional-post-audit-reuse.md:151
- **Evidence:** Read-only coverage audit at `5ea3585`. E16 passed on that commit. The audit reproduced no failure on this path.
- **Context:** Filed by /review-and-prep on the Track 108A feature branch at `5ea3585` (2026-11-28 EST). Draft creation follows the external test gate.
- **Effort:** ? (user triages in /roadmap)
