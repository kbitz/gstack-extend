# /ship-and-land reference: Release-only stage table, hand-back template, and post-write recovery

## From Release-only path

On this path reuse the receipt's `Ship gates` coverage and documentation audits
only after the provenance and binding checks under **Release-only path** in the core; pregate and test lanes keep
their own evidence rules. These rows replace the matching rows under **Ship overrides** in the core.
Other rows keep their wrapper behavior:

| Installed ship stage | Release-only behavior |
|---|---|
| Merge base (3) | Must be a no-op. If it changes HEAD, leave this path. |
| Run tests / Eval Suites (5–6) | No suite runs before the release commit. Reuse the FRESH test/eval evidence and verified full pregate copy that qualified this path. Missing evidence selects the existing `FULL` path before release writes. Release-metadata checks run after the release commit, at Verification Gate (16) (the full form under `full-suite=final`). |
| Test Coverage Audit (7) | Reuse preparation's bound audit or its recorded waiver. |
| Version/CHANGELOG (12–13) | Write any project-required release-history entries for this version alongside the other release metadata. |
| TODOs (14) | Edit nothing. List detected completions and follow-ups in the PR body, as ship does when a TODO write is skipped. |
| Documentation audit (14.5) | Inventory changes with `git diff --name-only <prepared tree> <current tree>` and reuse preparation's accepted audit for the reviewed base only after Step 3's hunk check verifies that every change is release metadata. Alternatively reuse the user's recorded named-risk decision for that same content; only that case keeps `Documentation: blocked` with its reason and scope. Use the hash-verified documentation section, unchanged, as ship's section file, with `Reused from /review-and-prep at <prepared tree>` beside it, not inside it. For Steps 18–19 this replaces the upstream rule against reusing another invocation's audit. Any legacy documentation-sync stage is read-only on this path; drift uses the same hand-back. When preparation's accepted audit ran under `documentation-scope=contracts`, keep its recorded `Documentation scope:` and any `Documentation re-audit scope:` lines and show them beside the section with `Reused from /review-and-prep at <prepared tree>`; reuse rules are otherwise unchanged. |
| Commit (15) | Commit release metadata only, then run Step 3's trailer check. |
| Verification Gate (16) | Follow **Verification Gate on this path** below instead of `gstack-ship-release finish`. |

## Verification Gate on this path

Do not call `gstack-ship-release finish` on this path. It requires this
invocation's Step 14.5 `--docs-post` snapshot, which this path replaces with
preparation's reused audit. Its pregate step also cannot verify preparation's
record on the release-stamped tree, so it would rerun the whole pregate with
every test lane.

Commit release metadata only (the Commit (15) row), then run each declared
build. Require a clean index and worktree after the builds and apply Step 3's
hunk check to the diff from the prepared tree in place of `finish`'s route and
documentation-freshness stages. A release-record file may change only the
selected version's release-history entries. Unexpected changes are a post-write
failure.

For each required lane, run
`gstack-evidence check --label <lane> --expect-cmd "$lane_command" --max-age 24 --allow-paths "$release_paths"`.
Pass one comma-separated argument of verified release-metadata paths. Use the
repository-derived command for an ordinary lane and the validated record's exact
command for a qualifying pregate-wrapped `tests` record, as specified under
**Test evidence**. Pass that exact command as data to `check`.

A lane that is no longer FRESH may be rerun only for age-out. Verify that the
original qualifying record is more than 24 hours old and that the same record
passes the same check without `--max-age`. That comparison diagnoses age-out
only. Run the lane once on the final head with
`gstack-evidence run --label <lane> -- "$rerun_command"` and recheck FRESH with
that command. Rerun the documented main command for wrapped `tests` evidence.
Under `full-suite=final`, the required full-form run also refreshes an aged-out
`tests` lane. Record that single run under `tests` and recheck FRESH against
the full-form command. Any other stale reason, failed run, or failed recheck is
a post-write failure. Never fall back to a full pregate run on this path.

Run **Release-metadata test selection** next unless its full-form run already
refreshed `tests`. If the release-metadata test selection is unknown, run the
documented full test form. After the tests and before Step 17, resolve the final
preflight gate. Run `gstack-pregate --stage preflight --allow-repo-commands --base <base> --out <final preflight record>`
on the final tree with preparation's policy source and a fresh output file.
Resolve a raw `secrets` failure through **Reviewed secret findings** in the
core. An unresolved preflight failure stops before the push. Cite preparation's
immutable verified full record, with its path, SHA-256, tested tree, policy
source and cleared requires-remote obligations, separately from the final
preflight record, which has no lanes.

Use row 11.5's stage-table route. Skip `gstack-review-scope summary`.
In Step 19, run `gstack-ship-receipt write` without its `--pregate` argument
pair on this path and omit the `--review-loop` pair under row 11.5. Keep every
other argument and its validation. Neither pregate record verifies for the
final tree: preparation's names the prepared tree and the preflight record
holds no lanes. Native `PREGATE_STALE` recovery would rerun the whole pregate.
The `Ship and land` receipt carries both records; the native receipt makes
no pregate claim.

Preparation findings include documentation drift, a coverage gap the
threshold decision does not accept, a pregate or test failure, a missing plan
item, or actionable review feedback. Use the hand-back under **Release-only
path** in the core and name the finding.

A post-write failure, such as a build, a release check or the final preflight, stops before the
push. Fix it when the fix stays within release metadata. Otherwise, before any
push, identify any uncommitted release writes this invocation owns. Restore only
those named paths from the prepared HEAD after verifying their entire diff is
this invocation's release metadata and no intervening writer changed them;
use `git restore --source=<prepared HEAD> --staged --worktree -- <owned paths>`.
If ownership is uncertain, preserve the changes and report them. Then
verify the intervening commits are only this invocation's unpushed release
commits, then use `git reset --keep <prepared HEAD>`. Check its exit status,
HEAD equality and the complete working-tree status before claiming restoration.
Preserve unexpected local changes; if recovery fails or leaves changes, report
the remaining commits/paths and error without claiming a clean branch.
After a push, preserve published history and name the retained release commits
and current local/remote heads in the hand-back. This routing also applies to
new feedback and non-release findings during later ship or land readiness
checks. Never reset published release commits to make the hand-back look clean.
The receipt records
`path: release-only`, each reused record with its source, and every check-only
run.

<!-- end of skills/references/ship-and-land/conditional-release-only.md -->
