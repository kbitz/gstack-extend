### [full-review:necessary] Repair three broken drained-intake links in docs/installation.md
- **ID:** wi-f06fde
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** Three broken relative links (`todos/wi-ef7087.md`, `todos/wi-a4f47f.md`, `todos/wi-f6afdf.md`) in the "Compared with upstream gstack" table in docs/installation.md:432-434 point to deleted intake files that were already drained into docs/roadmap-future.md:377-379.
- **Hypothesis (untested):** Repoint those three links to docs/roadmap-future.md (or plain work-item IDs) so the installation guide has no dead relative links — re-investigate before implementing
- **Evidence:** Hygiene inspected docs/installation.md:432-434 and docs/roadmap-future.md:377-379 at 1d0e088 and directly confirmed none of those three files exist in docs/todos/; no test failure was reproduced.
- **Found in:** docs/installation.md:432-434
- **Context:** Documentation broken links, CLI/schema contract lag, and `--scan-state` parser drift
- **Effort:** ? (user triages in /roadmap)
