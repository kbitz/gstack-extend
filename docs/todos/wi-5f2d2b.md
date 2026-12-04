### [full-review:necessary] Reject mismatched update.repo or update.projectNumber in roadmap-gh writeIdMap when existing map sets them
- **ID:** wi-5f2d2b
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** In writeIdMap, when session.exists is true, update.repo and update.projectNumber are silently discarded in favor of session.map.repo and session.map.projectNumber even if the caller passes a different non-empty repo slug or project number, so a future Track 118A apply caller with a mismatched target could merge another repository or project items into an existing map without invalid_update (note related inbox test-gap wi-b063fe).
- **Hypothesis (untested):** Keep preserving omitted fields on legacy hand-written maps, but verify whether writeIdMap should return invalid_update when session.map.repo or session.map.projectNumber is set and differs from update — re-investigate before implementing
- **Evidence:** Reviewer inspected src/roadmap-gh/config.ts:1065-1071 and tests/roadmap-gh.test.ts:5752-5887 at 1d0e088; no failure was reproduced.
- **Found in:** src/roadmap-gh/config.ts:1065-1071
- **Context:** `roadmap-gh` contract, auth-env, and state-root drift ahead of write-path enablement
- **Effort:** ? (user triages in /roadmap)
- **Scheduling note:** Should land as a small Track ahead of Track 118A-1b (the apply executor), not folded into it.
