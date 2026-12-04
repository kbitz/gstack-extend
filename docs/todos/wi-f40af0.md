### [full-review:necessary] Remove duplicate JSON parse, validation, and lstat work in roadmap-gh prepareIdMapWrite
- **ID:** wi-f40af0
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** prepareIdMapWrite() duplicates work already done by readIdMapForUse() (lines 771-841), leaving unreachable error branches: readIdMapForUse() parses JSON and validates via parseIdMapValue() then discards ignoredKeys, so prepareIdMapWrite() re-parses read.bytes and re-validates on lines 911-929 solely for ignoredKeys (making lines 915-922 dead) while also re-canonicalizing readRoot and re-lstatSyncing the map file (related existing inbox record wi-2e5c75).
- **Hypothesis (untested):** Return ignoredKeys and the existing lstat result from readIdMapForUse() so prepareIdMapWrite() deletes the second JSON parse, unreachable error branches, and duplicate filesystem calls — re-investigate before implementing
- **Evidence:** Hygiene inspected src/roadmap-gh/config.ts:876-988 at 1d0e088; no failure was reproduced.
- **Found in:** src/roadmap-gh/config.ts:876-988
- **Context:** `roadmap-gh` contract, auth-env, and state-root drift ahead of write-path enablement
- **Effort:** ? (user triages in /roadmap)
- **Scheduling note:** Should land as a small Track ahead of Track 118A-1b (the apply executor), not folded into it.
