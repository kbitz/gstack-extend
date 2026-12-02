### [review:files=src/roadmap-gh/gh.ts] Consider redacting unknown remote-helper prefixes without @ in redactRemoteUrl
- **ID:** wi-b3ce0d
- **Filed by:** worker
- **Description:** redactRemoteUrl echoes the remote-helper prefix when the target URL contains no `@` (e.g. `helper::https://host/org/repo.git`).
- **Hypothesis (untested):** Decide whether non-standard helper prefixes without `@` should be masked to `<redacted>` or kept for transport diagnostics.
- **Priority:** P3
- **Evidence:** Outside review (structured) on PR #356 at 289565d; low risk because helper prefixes are normally transport names.
- **Context:** Filed by /review-and-prep continuation under test-gaps=record.
