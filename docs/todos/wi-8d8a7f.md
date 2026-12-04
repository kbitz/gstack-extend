### [full-review:necessary] Route remaining Bun-spawning test suites through tests/helpers/child-stdio.ts
- **ID:** wi-8d8a7f
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** Several Bun-spawning test suites bypass the Track 71E tests/helpers/child-stdio.ts convention used by ~17 sibling suites (tests/full-review-state-machines.test.ts:2,74, tests/secret-dispositions.test.ts:2,560,644,1128, tests/bun-prereq.test.ts:2,339,370,772,791,807, tests/outside-review.test.ts:584,658, and tests/roadmap-gh.test.ts:6393,6405,6425 spawning Bun-backed fake-gh/gh via pipe stdio), risking Linux seccomp sendto(2) EPERM failures on child process.stdout.write.
- **Hypothesis (untested):** Route those test-side Bun spawns through tests/helpers/child-stdio.ts (spawnSync / openChildStdio) and check whether tests/fixtures/roadmap-gh/fake-gh/fake-gh.ts needs file-backed stdio or a non-sendto stdout path when exercised via defaultGhRunner — re-investigate before implementing
- **Evidence:** Consistency-auditor inspected the five listed test files and tests/helpers/child-stdio.ts at 1d0e088; no seccomp failure was reproduced on this host.
- **Found in:** tests/full-review-state-machines.test.ts:2-74 (also tests/secret-dispositions.test.ts:2,560,644,1128, tests/bun-prereq.test.ts:2,339,370,772,791,807, tests/outside-review.test.ts:584,658, tests/roadmap-gh.test.ts:6393,6405,6425)
- **Context:** Test-harness safety, type-checking, and fixture-scrubbing regressions in `tests/`
- **Effort:** ? (user triages in /roadmap)
