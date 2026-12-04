### [full-review:necessary] Strip inherited GIT_* env vars consistently across six remaining TypeScript Git helpers
- **ID:** wi-5c4fbb
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** Git subprocess environment isolation is inconsistent across TypeScript helpers: whereas review-state/store.ts:68, review-delegate/cli.ts:214, roadmap-gh/gh.ts:347, merge-gate/exec.ts:53, layout-scaffold/git.ts:14, pregate-deps/graph.ts:187, and audit/lib/git.ts:81 strip inherited GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE/GIT_COMMON_DIR, six sibling helpers (doc-guard.ts:224-225, merge-check.ts:298, outside-review/prompt.ts:45, docs-ship/git.ts:18, secret-dispositions/cli.ts:17,195, and audit/cli.ts:167,733 which omits isolateEnv: true) pass inherited GIT_* repo overrides to git, allowing hooks or wrappers to redirect repository checks silently.
- **Hypothesis (untested):** Pass isolateEnv: true in src/audit/cli.ts and reuse existing cleanGitEnv helpers in doc-guard.ts, merge-check.ts, prompt.ts, docs-ship/git.ts, and secret-dispositions/cli.ts instead of partial ad-hoc env clones — re-investigate before implementing
- **Evidence:** Reviewer inspected src/review-state/doc-guard.ts:224-225, merge-check.ts:298, src/outside-review/prompt.ts:45, src/docs-ship/git.ts:18, src/secret-dispositions/cli.ts:17,195, and src/audit/cli.ts:167,733 at 1d0e088; no failure was reproduced.
- **Found in:** src/review-state/doc-guard.ts:224-225 (also src/review-state/merge-check.ts:298, src/outside-review/prompt.ts:45, src/docs-ship/git.ts:18, src/secret-dispositions/cli.ts:17,195, src/audit/cli.ts:167,733)
- **Context:** Subprocess Git environment isolation and state-root precedence drift across helpers
- **Effort:** ? (user triages in /roadmap)
