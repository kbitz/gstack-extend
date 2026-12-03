### [review:files=tests/roadmap-gh.test.ts|src/roadmap-gh/gh.ts] Test gap: Check the SOURCE lexical-parent link fallback
- **ID:** wi-cb75c9
- **Filed by:** worker
- **Description:** The isolated parent-traversal probe is green, but the permanent test only uses a plain link chain. Add the case where a linked parent makes resolved and lexical targets coincide.
- **Evidence:** Continuation testing specialist and the passing owned-file repro. No remaining product defect. Revisit on the next SOURCE test change.
- **Context:** Full continuation of draft PR #364 at 6969ab4.
- **Upstream severity:** INFORMATIONAL
- **Effort:** ? (user triages in /roadmap)
- **Test gap:** no demonstrated defect; filed under test-gaps=record
