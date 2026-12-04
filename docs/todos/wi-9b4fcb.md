### [full-review:necessary] Enforce cross-field persisted lifecycle invariants in review-state validateStoredState
- **ID:** wi-9b4fcb
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** [plain check] validateStoredState validates individual fields but admits impossible cross-field persisted lifecycle states trusted by store.ts, export.ts, build.ts, and fence.ts: finish === null with segments[last].end === "finished", finish !== null with segments[last].end !== "finished", non-final segments with end === null or mismatched end/ended_at, voices having both selected_attempt_id !== null and not_applicable !== null, pass.state === "completed" with completed_recorded_at === null, and finish.outcome === "stopped" with null delta_base or stop_count.
- **Hypothesis (untested):** Add targeted cross-field assertions inside validateStoredState mirroring applyCommand invariants so corrupt persisted state fails closed with corrupt, and add unit tests covering each impossible combination — re-investigate before implementing
- **Evidence:** Reviewer inspected src/review-state/state.ts:1073-1170 and downstream consumers in store.ts, show.ts, export.ts, and render.ts at 1d0e088; no failure was reproduced.
- **Found in:** src/review-state/state.ts:1073-1170
- **Context:** `review-state` evidence-boundary, validation, and filesystem-safety gaps
- **Effort:** ? (user triages in /roadmap)
