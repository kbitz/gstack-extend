### [full-review:necessary] Delete dead pre-Track-92A resolver test helpers in tests/helpers/extend-root.ts and unused import in update.test.ts
- **ID:** wi-6ad1d7
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** Dead pre-Track-92A resolver test code island: WORKFLOW_SKILLS (lines 26-35), FOR_SKILL_LINE (lines 78-79), and FOR_POINTER_LINE (lines 80-81) have zero references anywhere, and resolverProbeScript() (lines 220-225) is only present as an unused import in tests/update.test.ts:51, making resolverProbeScript(), extractCanonicalSpan() (lines 192-200), SPAN_START (line 37), and SPAN_END (line 38) completely unreachable dead code.
- **Hypothesis (untested):** Delete all seven dead exports/helpers in extend-root.ts along with the unused import in tests/update.test.ts:51 — re-investigate before implementing
- **Evidence:** Hygiene inspected tests/helpers/extend-root.ts:26-38,78-81,192-200,220-225 and tests/update.test.ts:51 at 1d0e088; no failure was reproduced.
- **Found in:** tests/helpers/extend-root.ts:26-38,78-81,192-200,220-225 (also tests/update.test.ts:51)
- **Context:** Test-harness safety, type-checking, and fixture-scrubbing regressions in `tests/`
- **Effort:** ? (user triages in /roadmap)
