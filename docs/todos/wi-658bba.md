### [full-review:necessary] Share repository-slug resolution between roadmap-gh doctor.ts and plan-pipeline.ts
- **ID:** wi-658bba
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** src/roadmap-gh/doctor.ts:171-219 duplicates the repository-slug resolution sequence (--repo vs idMap.repo conflict check, parseRepoSlug, and detectRepoFromGit fallback) implemented independently in src/roadmap-gh/plan-pipeline.ts:126-155.
- **Hypothesis (untested):** Consolidate repo-slug resolution into one helper shared by doctor.ts and plan-pipeline.ts and delete the duplicate branch — re-investigate before implementing
- **Evidence:** Hygiene inspected src/roadmap-gh/doctor.ts:171-219 and src/roadmap-gh/plan-pipeline.ts:126-155 at 1d0e088; no failure was reproduced.
- **Found in:** src/roadmap-gh/doctor.ts:171-219
- **Context:** `roadmap-gh` contract, auth-env, and state-root drift ahead of write-path enablement
- **Effort:** ? (user triages in /roadmap)
- **Scheduling note:** Should land as a small Track ahead of Track 118A-1b (the apply executor), not folded into it.
