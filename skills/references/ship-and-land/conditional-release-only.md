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
| TODOs (14) | Edit nothing. List detected completions and follow-ups in the PR body, as ship does when a TODO write is skipped. |
| Documentation audit (14.5) | When `git diff --name-only <prepared tree> <current tree>` lists only release metadata, reuse preparation's accepted audit for the reviewed base with its accepted status. Alternatively reuse the user's recorded named-risk decision for that same content; only that case keeps `Documentation: blocked` with its reason and scope. Use the hash-verified documentation section, unchanged, as ship's section file, with `Reused from /review-and-prep at <prepared tree>` beside it, not inside it. For Steps 18–19 this replaces the upstream rule against reusing another invocation's audit. Any legacy documentation-sync stage is read-only on this path; drift uses the same hand-back. When preparation's accepted audit ran under `documentation-scope=contracts`, keep its recorded `Documentation scope:` and any `Documentation re-audit scope:` lines and show them beside the section with `Reused from /review-and-prep at <prepared tree>`; reuse rules are otherwise unchanged. |
| Commit (15) | Commit release metadata only, then run Step 3's trailer check. |
| Verification Gate (16) | Follow **Verification Gate on this path** below instead of `gstack-ship-release finish`. |

## Verification Gate on this path

Do not call `gstack-ship-release finish` on this path. It requires this
invocation's Step 14.5 `--docs-post` snapshot, which this path replaces with
preparation's reused audit. Its pregate step also cannot verify preparation's
record on the release-stamped tree, so it would rerun the whole pregate with
every test lane.

Perform the rest of `finish`'s work directly, in its order: commit release
metadata only (the Commit (15) row); run each declared build; check the
release-metadata delta directly in place of its route and
documentation-freshness stages; check each required lane with
`gstack-evidence check --label <lane> --expect-cmd '<repository-derived command>' --max-age 24 --allow-paths <the release-metadata files this run changed>`,
the check `finish` itself runs; then run **Release-metadata test selection**'s
run (the full form under `full-suite=final`).

A lane that is no longer FRESH (for example past its 24-hour `--max-age 24`
window) runs its own command once on the final head with
`gstack-evidence run --label <lane> -- '<command>'` and is rechecked; a
failure, or a lane still not FRESH, is a post-write failure. Never fall back to
a full pregate run on this path.

Before Step 17's push, run `gstack-pregate --stage preflight --allow-repo-commands`
on the final tree with preparation's policy source, so publication has a
current record. That record has no lanes; cite preparation's immutable verified
full record for the prepared tree, including its path, SHA-256, policy source
and cleared requires-remote obligations, separately from the final preflight
record.

In Step 19, run `gstack-ship-receipt write` without its `--pregate` argument
pair on this path, keeping every other argument and its validation, because
neither record verifies for the final tree (preparation's names the prepared
tree; the preflight record holds no lanes) and its `PREGATE_STALE` recovery
would rerun the whole pregate. The `Ship and land` receipt carries both
records; the native receipt makes no pregate claim. A raw `secrets` failure in
the final preflight record still goes through **Reviewed secret findings** in
the core.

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
