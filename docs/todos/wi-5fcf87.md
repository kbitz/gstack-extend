### [review:files=src/review-delegate/cli.ts] Align review-delegate worktreeState and toplevel env with cleanGitEnv
- **ID:** wi-5fcf87
- **Filed by:** worker
- **Description:** src/review-delegate/cli.ts worktreeState() (line 257) and tools-mode rev-parse --show-toplevel (line 594) still use gitEnv() which drops all GIT_* variables, whereas changedSources() and snapshotDiff() use cleanGitEnv(process.env) preserving GIT_CONFIG_GLOBAL/SYSTEM and caller transport controls.
- **Evidence:** Pre-existing on main (base-only non-blocking finding C7 during Track 120B review).
- **Why it can wait:** Non-blocking informational divergence; existing review-delegate tests pass.
- **Revisit when:** Next Track touching src/review-delegate/cli.ts or consolidating Git environment helpers.
