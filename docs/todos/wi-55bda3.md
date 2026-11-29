### [review:files=src/review-state/build.ts|tests/review-state.test.ts] Test gap: Assert the narrowed pregate help text
- **ID:** wi-55bda3
- **Test gap:** no demonstrated defect; filed under `test-gaps=record`
- **Description:** The help test compares CLI output to the help generator. It has no separate check for the narrowed guidance and its documentation anchor.
- **Hypothesis (untested):** Add one CLI help assertion for the narrowed requirements and verify the documented anchor.
- **Upstream severity:** INFORMATIONAL
- **Found in:** src/review-state/build.ts:220
- **Evidence:** Read-only coverage audit of d4e697b. The approved plan suites and CLI smoke passed on that candidate. No current failure was shown.
- **Context:** Filed by /review-and-prep on mmm/71eb8a3e at d4e697b (2026-11-29 EST). Draft creation follows the external test gate.
- **Effort:** ? (user triages in /roadmap)
