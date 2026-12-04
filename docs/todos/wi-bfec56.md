### [full-review:necessary] Fix broken ExpectedSetupSkill type import in tests/helpers/skill-budgets.ts
- **ID:** wi-bfec56
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** Broken type import (TS2305): import type { ExpectedSetupSkill } from "./expected-setup-skills.ts" references a type that tests/helpers/expected-setup-skills.ts does not export (masked at runtime only because Bun erases import type without running tsc, leaving SKILL_BUDGETS and BudgetRaiseEntry.skill unverified against the real 11-skill union).
- **Hypothesis (untested):** Export type ExpectedSetupSkill = (typeof EXPECTED_SETUP_SKILLS)[number] from tests/helpers/expected-setup-skills.ts (or define it locally) so SKILL_BUDGETS is type-checked against the 11 setup skills — re-investigate before implementing
- **Evidence:** Hygiene inspected tests/helpers/skill-budgets.ts:16 and tests/helpers/expected-setup-skills.ts:1-15 at 1d0e088 and directly verified ExpectedSetupSkill is not exported; no runtime test failure was reproduced.
- **Found in:** tests/helpers/skill-budgets.ts:16
- **Context:** Test-harness safety, type-checking, and fixture-scrubbing regressions in `tests/`
- **Effort:** ? (user triages in /roadmap)
