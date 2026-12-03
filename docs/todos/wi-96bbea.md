### [review:files=src/roadmap-gh/cli.ts|src/roadmap-gh/plan-pipeline.ts|src/roadmap-gh/config.ts|tests/roadmap-gh.test.ts] Exercise roadmap-gh snapshot inputs and incomplete Project reads
- **ID:** wi-96bbea
- **Filed by:** worker
- **Test gap:** no demonstrated defect; filed under test-gaps=record
- **Description:** Cover CLI preflight refusals for invalid maps and unavailable repo identity, explicit repo/project/trust overrides, external map input path rendering, unselectable Projects or incomplete field metadata, and incomplete pagination, fields or dependencies in the original Project snapshot.
- **Hypothesis (untested):** Offline runner fixtures can verify these CLI contracts without a real GitHub connection.
- **Evidence:** Track 118A-1c coverage audit C04, C05, C07, C08 and C14 on 6872dd8. Existing helper and end-to-end fixture tests pass. No failures were reproduced for these cases.
- **Revisit when:** The planner changes repo, Project or trust selection or the completeness gates.
