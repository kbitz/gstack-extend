### [review:files=bin/deploy-config|tests/ship-and-land-helpers.test.ts] Test gap: Strengthen deploy classifier boundary fixtures
- **ID:** wi-efe0a8
- **Filed by:** worker
- **Test gap:** no demonstrated defect, filed under test-gaps=record
- **Description:** Test a symlinked primary with a distinct conflicting alternate, a relative assignment-shaped name, and a parser that writes a token then exits nonzero.
- **Evidence:** The audit verified primary selection, stdin redirection and the status guard in source. Existing fixtures cover symlinks to the alternate, spaces and equals signs, and failed opens. No defect was shown.
- **Revisit when:** The deploy helper's selection, arguments or parser handling next changes.
- **Context:** Track 114A review at 061422b.
