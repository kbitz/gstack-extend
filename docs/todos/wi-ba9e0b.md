### [review:files=src/roadmap-gh/config.ts|tests/roadmap-gh.test.ts] Define how map replacement preserves shared-directory metadata
- **ID:** wi-ba9e0b
- **Filed by:** worker
- **Description:** Atomic replacement starts with the existing file's read and write permissions and applies the current umask. The resulting inode may inherit ownership group or access-control metadata from its parent.
- **Hypothesis (untested):** Before supporting shared maps, specify which ownership and access metadata to retain and verify that an accepted replacement preserves the intended access policy.
- **Evidence:** The continuation's local security review traced replacement and mode checks. Shared-directory access and ACL behavior were outside the current fixture coverage.
- **Context:** Filed by /review-and-prep on https://github.com/kbitz/gstack-extend/pull/363 at fbe58d4 (2026-12-03).
- **Revisit when:** Before documenting shared map ownership as supported.
