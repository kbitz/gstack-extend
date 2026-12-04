### [full-review:necessary] Align review-state merge-check with doc-guard symlink, NUL-byte, and O_NONBLOCK file safety
- **ID:** wi-d0fe4c
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** merge-check diverges from its paired sibling src/review-state/doc-guard.ts (which writes the same --evidence directory) on path and file safety: line 370 checks statSync(evidence) (following symlinked --evidence directories instead of doc-guard.ts:103,266-268 resolve() + lstatSync symlink refusal), line 108 omits NUL-byte rejection on --evidence (doc-guard.ts:100), and readRegularFile (lines 284-287) does a TOCTOU statSync + readFileSync without O_NONBLOCK (hanging on FIFOs, unlike doc-guard.ts:147-155).
- **Hypothesis (untested):** Share doc-guard.ts readInput and --evidence symlink/NUL preflight check with merge-check.ts and delete merge-check.ts readRegularFile and statSync check — re-investigate before implementing
- **Evidence:** Consistency-auditor inspected src/review-state/merge-check.ts:108,284-376 and src/review-state/doc-guard.ts:100-155,264-276 at 1d0e088; no failure was reproduced.
- **Found in:** src/review-state/merge-check.ts:284-376
- **Context:** `review-state` evidence-boundary, validation, and filesystem-safety gaps
- **Effort:** ? (user triages in /roadmap)
