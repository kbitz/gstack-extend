### [full-review:necessary] Align relative GSTACK_EXTEND_STATE_DIR handling in quota/common.py and merge-gate/store.ts with telemetry.py
- **ID:** wi-18fb7b
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** GSTACK_EXTEND_STATE_DIR relative-path handling diverges across state stores: bin/lib/telemetry.py:168-173 and bin/lib/workflow_metrics.py:169-174 ignore relative values and fall back to $HOME/.gstack-extend (docs/telemetry.md:153,2356), whereas bin/lib/quota/common.py:71-72 resolves relative values against cwd via .absolute() (risking SQLite state inside a project working tree) and src/merge-gate/store.ts:30-34 returns relative values verbatim while calling os.homedir() instead of respecting env.HOME.
- **Hypothesis (untested):** Import state_root from telemetry (already imported in quota/common.py:12) instead of duplicating it, and make src/merge-gate/store.ts:stateRoot ignore non-absolute GSTACK_EXTEND_STATE_DIR and prefer env.HOME when absolute — re-investigate before implementing
- **Evidence:** Reviewer inspected bin/lib/quota/common.py:71-72 and src/merge-gate/store.ts:30-34 alongside bin/lib/telemetry.py:168-173 at 1d0e088; no failure was reproduced.
- **Found in:** bin/lib/quota/common.py:71-72 (also src/merge-gate/store.ts:30-34)
- **Context:** Subprocess Git environment isolation and state-root precedence drift across helpers
- **Effort:** ? (user triages in /roadmap)
