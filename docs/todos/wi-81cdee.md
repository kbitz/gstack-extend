### [review:files=src/roadmap-gh/config.ts|tests/roadmap-gh.test.ts] Allow writes to explicit maps with long basenames
- **ID:** wi-81cdee
- **Filed by:** worker
- **Description:** An explicit file name can fit on disk while the sibling temporary name exceeds that filesystem's component limit after the writer adds its suffix.
- **Hypothesis (untested):** Verify the limit using a long, valid explicit name and consider a short opaque sibling name.
- **Evidence:** The native red-team fallback compared prepareIdMapWrite with the temporary filename format specified in the approved plan. This is an edge of that format.
- **Context:** Filed by /review-and-prep on https://github.com/kbitz/gstack-extend/pull/363 at fbe58d4 (2026-12-03).
- **Revisit when:** When apply starts supporting write workflows with operator-supplied map paths.
