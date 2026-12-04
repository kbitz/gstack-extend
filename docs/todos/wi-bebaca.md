### [full-review:necessary] Unify drifted findPersonalIdentifiers scrubber across roadmap-gh and plan-backend-golden tests
- **ID:** wi-bebaca
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** findPersonalIdentifiers in tests/roadmap-gh.test.ts:822-860 is a drifted copy of tests/plan-backend-golden.test.ts:32-83 that misses .home.arpa/.ts.net and multi-label private hostnames, omits all bare/URL non-example hostname checks, and allows orgs as a forge owner on line 839 so github.com/orgs/<real-org>/projects/1 bypasses the forge-owner check completely.
- **Hypothesis (untested):** Extract plan-backend-golden.test.ts stricter findPersonalIdentifiers into a shared helper under tests/helpers/ (handling github.com/orgs/<owner> by checking the org segment) and delete both inline copies — re-investigate before implementing
- **Evidence:** Consistency-auditor inspected tests/roadmap-gh.test.ts:822-860 and tests/plan-backend-golden.test.ts:32-83 at 1d0e088 and confirmed "orgs" is allowlisted on line 839; no failure was reproduced.
- **Found in:** tests/roadmap-gh.test.ts:822-860
- **Context:** Test-harness safety, type-checking, and fixture-scrubbing regressions in `tests/`
- **Effort:** ? (user triages in /roadmap)
