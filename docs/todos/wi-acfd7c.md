### [review:files=tests/helpers/touchfiles.ts|tests/claude-md-rules.test.ts|.gstack/pregate.json] Test gap: pin selection of the CLAUDE working-rule suite
- **ID:** wi-acfd7c
- **Filed by:** worker
- **Description:** Independently assert that changes to the working-rule instructions and pregate config each select the working-rule tests.
- **Evidence:** Track 108C coverage audit. Both edges are present and the generated map agrees, but parity alone would pass if both copies lost an edge.
- **Revisit when:** working-rule checks or pregate dependency generation next change.
