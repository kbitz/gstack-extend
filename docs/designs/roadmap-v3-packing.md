# Roadmap v3 — packing is a program

Groups are display batches showing parallelism. Tracks are one-PR / one-session
cards, and each Track's `_blocked-by:` line is its only launch order. The LLM
drafts Tracks; `bin/roadmap-pack` assigns Groups.

## Rules

- Unspecified Group `_Depends on:_` is **none**. Serial is opt-in. Group `_Depends on:` is packer display **output** (`DEPENDS` lines), not input, and adds no wait. Pack from a draft with `--from` / `--stdin`. `BINS: EMPTY` = no unshipped Tracks; `BINS: CYCLE` = `_blocked-by` loop. `_blocked-by:` names immutable `wi-` work-item IDs (with legacy Track labels still accepted by readers).
- Session weight: S=1, M=2, L=4, XL=5. Weight 5 warns (`WEIGHT_WARN`); ≥6 fails. A task tagged `~N lines (del)` is S; title verbs are not enough.
- Markdown-only and delete-only Tracks skip the code file-fanout cap.
- Shared docs are not collisions. `CLAUDE.md` is, one Track per Group.
- `PACKING` fails when written Groups ≠ packer bins, when a Group is missing a display `_Depends on:` copy of `DEPENDS`, or while a packer-derived same-code edge is missing from the later Track's `_blocked-by:`. A Track dependency cycle also fails `PACKING` because the packer cannot report Track ordering for that graph. Live `Hotfix:` Groups are excluded from packing.
- A collision split puts the later Track in a later bin. `TRACK_EDGES` shows the projected edge, and `SAME_CODE_TO_WRITE` lists it until it is on the later Track's `_blocked-by:`. Fill width is one number (`min(parallelism_cap, 8)`); a leftover over that cap stays a ready sibling. Bins are emitted in topological order. Same-layer / FFD ties break by packIdent (scheduling touches + normalized title), never ID or live document order — packing is invariant under rename and under regroup.
- `_tombstone: 84, 86, 90` reserves Group numbers. STRUCTURE fails an unshipped Group that reuses one. Shipped Groups may keep a tombstoned number.
- STYLE_LINT `unordered collision` fires only when the pair is genuinely unordered: no `_blocked-by` path and no packer-bin path (a written Group `_Depends on:` does not suppress it).
- Optional `docs/roadmap-shipped.md` is merged for frozen IDs. Archive ID collisions warn.
- `_touches:` drift: `bin/roadmap-touches drift --track <id>`. Created files are `path (new)`.

See `skills/roadmap.md` Step 2 for the regen ritual.
