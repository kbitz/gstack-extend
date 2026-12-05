### [review:files=tests/docs-ship.test.ts|tests/review-delegate.test.ts|tests/secret-dispositions.test.ts] Isolate pre-existing test fixture git helpers with GIT_ENV
- **ID:** wi-845afd
- **Filed by:** worker
- **Description:** Pre-existing test fixture helpers in tests/docs-ship.test.ts (repo), tests/review-delegate.test.ts (git), and tests/secret-dispositions.test.ts (git) inherit process.env instead of passing GIT_ENV, so an absolute GIT_DIR or GIT_INDEX_FILE in the test runner environment can redirect fixture setup writes.
- **Evidence:** Base-only finding C8 during Track 120B review; Track 120B criterion 3 restricts edits to existing test helpers.
- **Why it can wait:** Pre-existing on main and tests pass in normal runs; isolating pre-existing test helpers is outside Track 120B scope.
- **Revisit when:** Next Track touching these test suites or standardizing test fixture Git isolation.
