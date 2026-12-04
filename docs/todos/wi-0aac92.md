### [review:files=bin/lib/workflow_metrics.py|tests/workflow-metrics.test.ts] Test gap: pin standalone metrics behavior when the telemetry helper is missing
- **ID:** wi-0aac92
- **Filed by:** worker
- **Test gap:** No demonstrated defect; filed under test-gaps=record.
- **Description:** The isolated standalone-load test provides a valid adjacent telemetry helper. The missing adjacent helper is not covered.
- **Hypothesis (untested):** Copy only workflow_metrics.py into a fixture and verify the first bind returns unavailable without writing a ledger.
- **Evidence:** Track 119C coverage audit at 1fbd4d668f47; the install-adjacent success and planted-cwd cases pass.
- **Revisit:** Next change to standalone metrics loading or installation layout.
- **Effort:** ?
