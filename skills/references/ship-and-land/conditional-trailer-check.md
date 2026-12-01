# /ship-and-land reference: Co-author trailer stripping script

## From Commit without co-author trailers

```bash
"<extend-root>/bin/trailer-check" --repo "<bound checkout>" --since "<full SHA: local HEAD bound in Step 1, or the last tip this invocation pushed>" --base "<full SHA: fetched base tip>"
```

The check reports `TRAILERS: CLEAN`, `TRAILERS: STRIPPED <old> -> <new>` or
`TRAILERS: BLOCKED — <reason>`. See `trailer-check --help` for what it checks and rewrites.

<!-- end of skills/references/ship-and-land/conditional-trailer-check.md -->
