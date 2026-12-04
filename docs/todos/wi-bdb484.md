### [full-review:necessary] Reuse EXPECTED_SETUP_SKILLS in tests/helpers/extend-root.ts instead of duplicating ROOT_RESOLVER_SKILLS
- **ID:** wi-bdb484
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** ROOT_RESOLVER_SKILLS in tests/helpers/extend-root.ts:12-24 duplicates the exact 11-skill list already maintained in EXPECTED_SETUP_SKILLS (tests/helpers/expected-setup-skills.ts:3-15).
- **Hypothesis (untested):** Re-export or import EXPECTED_SETUP_SKILLS directly instead of maintaining a second 11-skill list — re-investigate before implementing
- **Evidence:** Hygiene inspected tests/helpers/extend-root.ts:12-24 and tests/helpers/expected-setup-skills.ts:3-15 at 1d0e088; no failure was reproduced.
- **Found in:** tests/helpers/extend-root.ts:12-24
- **Context:** Test-harness safety, type-checking, and fixture-scrubbing regressions in `tests/`
- **Effort:** ? (user triages in /roadmap)
