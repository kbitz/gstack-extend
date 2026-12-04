### [full-review:necessary] Reuse resolveApplyStateRoot in computeDefaultStagingRawPath so relative GSTACK_STATE_ROOT does not skip GSTACK_HOME
- **ID:** wi-0cd5c1
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** computeDefaultStagingRawPath evaluates env.GSTACK_STATE_ROOT?.trim() || env.GSTACK_HOME?.trim() || join(home, ".gstack") before testing isAbsolute(), so a relative GSTACK_STATE_ROOT skips both an absolute GSTACK_HOME and $HOME/.gstack and falls back to ~/scratch, contradicting its JSDoc (config.ts:1562), docs/plan-backends.md:128, src/secret-dispositions/cli.ts:55, and sibling resolveApplyStateRoot (config.ts:1623-1653).
- **Hypothesis (untested):** Delete the duplicated env-var fallback chain in computeDefaultStagingRawPath and reuse resolveApplyStateRoot(env) directly — re-investigate before implementing
- **Evidence:** Reviewer and consistency-auditor inspected src/roadmap-gh/config.ts:1528-1533 at 1d0e088 and confirmed the short-circuit before isAbsolute(); no runtime failure was reproduced.
- **Found in:** src/roadmap-gh/config.ts:1528-1533
- **Context:** `roadmap-gh` contract, auth-env, and state-root drift ahead of write-path enablement
- **Effort:** ? (user triages in /roadmap)
- **Scheduling note:** Should land as a small Track ahead of Track 118A-1b (the apply executor), not folded into it.
