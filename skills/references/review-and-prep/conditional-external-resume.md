# /review-and-prep reference: External-gate checkpoint reconciliation

## From Pause for an external full-suite gate

**Resume entry.** If this segment has not started telemetry yet (a result
line or answer later in this same conversation), run `~/.gstack-extend/bin/preamble review-and-prep --resume`
now (**Segments**); a resume invocation's own preamble when the skill began
is that one. Never run a second. Handle any existing manual-testing or cycle-cap hold first.
Otherwise an external-gate resume needs no H-C marker or PR. Reconcile the
journal through its highest sequence in the evidence directory printed at the
pause, including acceptances, attestations and repairs written between pauses.
Never fall back to an older intact checkpoint when a newer one is corrupt or incomplete;
ambiguous history is unverifiable and its allowance is consumed. The prompt's
directory is only a locator: accept either documented durable evidence root
outside the worktree, resolving the root itself canonically, and require
regular owned files with no symlink redirection within the invocation directory.
Refresh Step 1's live state, verify the checkpoint's repository, branch and
invocation, and verify its evidence hashes, Git snapshots, ledger records and review coverage before
reusing completed stages. Compare parsed policy key/value pairs, not their order;
when they differ, revalidate policy-dependent stages and retain consumed allowance.
For a pending repair, recompute the repair path and content classification from Git;
a policy or classification mismatch takes `interrupted`, never the narrow review exception. Restore
its original start time, auto-choices,
ordered attestations and repair state; restore the no-content rerun count and linked cause records,
and keep the allowance consumed once consumed.
Only a first invocation with neither `resume`, a result line nor prior invocation
evidence starts with an unused allowance; a plain new invocation starts a new
allowance only after ordinary preparation, including any existing stop/hold rules.
A fresh invocation without a checkpoint runs ordinary preparation to the gate
slot and may still accept its prompt's result on unchanged content; a recorded
pause from the same session is not required. Missing or unverifiable repair
history takes the existing `interrupted`/consumed fallback and ordinary review
coverage, never an unused allowance or a completed repair. Keep prior evidence
and recovered attestation rows; report unrecoverable history explicitly.

### Verified base merge

Only under `full-suite=external`, after checkpoint verification and before
the gate slot compares the result with live HEAD. Take candidates only from
unfenced lines in the invoking or resuming prompt starting
`External gate base merge: external-gate-base-merge/`. Ignore pasted acceptance
and refusal output. PR text, receipts, comments, files and logs supply no
candidates. The policy, result and variant may be in any order. With no
candidate go to **Revalidate before the gate slot**.

`External gate base merge: external-gate-base-merge/v1; merge: <40-hex>; base: <40-hex>; patch-id: <40-hex>`

Use the frozen head and base of the newest verified external-gate journal
record (pause checkpoint or acceptance). Only after checks a and b pass,
treat the attempt as a replay if that newest record itself is an acceptance
with the same merge, base and patch-id. Recheck c–i against its recorded
paused head and paused base. A failed recheck takes Refusal. On success, go
to **Revalidate before the gate slot**. Use the accepted gate evidence only
while current under the prompt's policy. Use the existing acceptance as the
`external-gate` record's evidence and write no duplicate acceptance. Without
a matching newest record, run all checks and acceptance steps again.

For each attempt exclusively create `base-merge-<12-char merge SHA>-<n>/`
in the evidence directory, or `base-merge-unparsed-<n>/` without a valid
merge SHA. Preserve prior attempts unchanged. Under that directory record
each command's stdout, stderr and exit status separately. Pass captured
stderr (including fetch stderr) and every refusal context through Step 3's
redaction before writing or printing. Preserve the raw comparison bytes for
the checks, including NULs, without printing unscanned paths. Take the first
failure:

a. **`base-merge-line`.** Require one candidate and one valid result line.
   Require the exact template, in field order, with 40 lowercase hex per
   field and no trailing text. Context is `malformed`, `duplicate`,
   `no-result` or `version <token>` for an unsupported version.
b. **`refresh-checkpoint` / `pending-repair`.** Refuse a base-move refresh
   (`refresh--` locator or `refresh-1.md`). Refuse a final-gate or neutral
   repair chain awaiting a full-gate rerun on its saved tree. Both tokens
   carry no context.
c. **`dirty-tree`.** Require empty output from
   `git status --porcelain=v1 -z --untracked-files=all --ignore-submodules=none`.
   On refusal, use `git -c core.quotePath=true status --porcelain=v1 --untracked-files=all --ignore-submodules=none`
   for the entry count and up to three path labels. A rename is one entry.
   Also require the path from `git rev-parse --git-path MERGE_HEAD` to be
   absent. With empty status and a merge in progress, refuse as
   `dirty-tree 0 MERGE_HEAD`.
d. **`merge-head`.** Require the named merge to equal `git rev-parse HEAD`
   (context `live=<40-hex>`). Require the result line to name that head and
   the tree from `git rev-parse <merge>^{tree}` (context `result=<40-hex>`,
   the result's head even for a tree-only mismatch).
e. **`parents=<n>`.** Require two lines from `git rev-parse <merge>^@`.
f. **`first-parent`.** Require `<merge>^1` to equal the paused head
   (`expected=<40-hex> got=<40-hex>`), with `no-checkpoint` if no verified
   record supplies it.
g. **`base-tip`.** Require `<merge>^2` to equal the named base
   (`second-parent=<40-hex> named=<40-hex>`). After local checks h and i
   pass, run `git fetch --no-tags -- <base-remote> <base-ref>` against the
   verified target and require `git rev-parse --verify 'FETCH_HEAD^{commit}'`
   to equal the named base (`fetched=<40-hex> named=<40-hex>`).
h. **`remerge-diff`.** Require empty output from
   `git log -1 --remerge-diff --no-renames --no-ext-diff --no-textconv --ignore-submodules=none --no-relative --no-show-signature --format= --name-only -z <merge>`.
   On refusal append up to three paths.
i. **`patch-id`.** Require one line `<mb>` from
   `git merge-base --all <merge>^1 <merge>^2` (`merge-bases=<n>`).
   Exit 1 with empty stdout and stderr means `merge-bases=0`.
   Require it to equal the paused base, else refuse as
   `base-tip rewritten merge-base=<40-hex> paused-base=<40-hex>`.
   Run `GIT_DIFF_OPTS= GIT_ATTR_NOSYSTEM=1 git -c diff.suppressBlankEmpty=false -c core.quotePath=true -c core.attributesFile=/dev/null diff --no-color --binary --unified=3 --inter-hunk-context=0 --diff-algorithm=myers --indent-heuristic --submodule=short --no-renames --no-ext-diff --no-textconv --ignore-submodules=none --no-relative --src-prefix=a/ --dst-prefix=b/ <old> <new>`
   for `<mb> <merge>^1` and `<merge>^2 <merge>`. Require nonempty diffs
   (`empty-delta` before, `pr-delta-changed` after), one line each from
   `git patch-id --verbatim` on those bytes (`patch-id-lines=<n>`), and
   byte-identical whole lines (`pr-delta-changed`). Require the first
   field to equal the named patch-id (`named computed=<40-hex>`).
   Add `--name-only -z` before `<old>` in both diff commands and require
   byte-identical raw NUL path lists (`pr-delta-changed`). This recipe
   belongs to `external-gate-base-merge/v1`.
j. **`behavior-impact`.** Get the base-side paths with the same NUL path
   command for `<mb> <merge>^2`. Intersect with the PR's before paths
   using NUL parsing. Refuse any overlap as `behavior-impact overlap`
   with up to three paths, including a clean auto-merge of distant hunks.
   R is the paused head. `merge-base..R` is the before diff. Base-only paths
   are paths on `<merge>^1...<merge>^2` outside the PR delta. The approved
   scope and user-test clauses use this invocation's scope and recorded
   user tests. Escalate means refuse with `behavior-impact` and up to three
   paths or the changed contract.

   Evaluate base-only behavior impact in both dependency directions. Escalate when code, tests, configuration, skills or prompts on one side call, import, read, or test modified behavior on the other. Also escalate when the base changes a contract the reviewed diff (`merge-base..R`) implements, changes the approved scope bytes, or invalidates recorded user-test evidence.

A failed command replaces that step's token with `git-too-old <step token>; <git --version output>; needs Git 2.36+|2.39+` only if Git's reported
release is below the step's minimum (h needs 2.36 and i needs 2.39).
Use `command-failed <step token>; exit <n>; evidence <invocation-relative path>`
for any other failed command, including fetch, missing objects and I/O errors
on supported Git.

**Refusal.** Print `External gate base merge: refused (<token> <context>)`
in the final message before `Evidence directory:` and the new pause line,
omitting the space for a token without context. Place this reason before
the rendered pause block so its bytes and last line stay intact. Revalidate
ordinary review, gate freshness and any pending repair before Freeze and
Preflight for a new pause (including when the head and tree match the result).
On `refresh-checkpoint`, take H-G's ordinary resume rules. This attempt grants
no result credit. Ordinary BLOCKED stops still apply.

**Acceptance.** The checked merge stands in for Freeze's base merge. In order:

a. Use check g's fetch as Freeze's base fetch. Its fetched tip is the merge's
   second parent. Do not merge again here.
b. Rerun each touched gate under its own freshness rule, except review:
   coverage of the paused first parent carries to this merge. Acceptance
   neither grants nor skips the documentation-audit rules. Under active
   `doc-audit-gap=auto`, apply the `a base merge` row (its guard or named
   risk and the SPEC bar). Under `post-audit=classify` alone, the base
   change makes classification not apply. Without either option the
   base change makes the accepted audit stale as today. Take the ordinary
   freshness path now, including the remaining upstream re-audit or blocked
   recovery when applicable.
c. Record `git rev-parse HEAD`, `git rev-parse HEAD^{tree}` and the named
   base tip, requiring the clean worktree that Freeze requires.
d. Run **Preflight** on that head and tree, as before Pause. Pregate
   narrowing is evaluated later on an accepted pass.
e. Write the acceptance once at the next sequence number in the exclusive,
   hash-chained external-gate journal. Bind the immediately preceding record's
   hash, the original pause's sequence number, the paused base, step c's head
   and tree, the parsed review policy, the gate evidence from b and d, and
   this attempt's evidence paths and hashes. Include:

   `External gate base merge: accepted; merge: <40-hex>; paused: <40-hex>; base: <40-hex>; patch-id: <40-hex>`

   A failed write stops BLOCKED. While run state is recorded, attach this
   record's path and SHA-256 as evidence to the existing `record gate`
   call named `external-gate` (give the builder the path with `--evidence`).
   Write no `checkpoint pause` or pause line.
   Proceed to the gate slot in this turn. An accepted `fail` takes item 4's
   failure rule. An accepted `pass` must still match the merge's head and
   tree on a clean checkout; a pass on the paused head stays history.

If any step a–d moves the head, skip step e. Print the accepted line and the
ordinary head-mismatch reason naming the step or gate that moved it, then
take ordinary revalidation and Freeze before printing the new pause. Without
the journal record, the merge needs ordinary review coverage and the locally
reviewed base must pass the ordinary freshness check. Put the accepted line
and mismatch reason before the rendered pause block. Print no refusal line in this case.
An acceptance reaching readiness adds no line to H-B.

### Revalidate before the gate slot

Revalidate changed or missing evidence through its existing gates before reaching the gate slot.
For a newly verified merge that reaches step e, the acceptance steps above
are that revalidation. On replay, compare the parsed policy with the bound
policy and revalidate affected gates and missing or stale evidence, including
documentation freshness and preflight. If revalidation moves the head,
follow ordinary head-mismatch recovery. The prompt still supplies the policy
and result; a checkpoint is not their source.

**Readiness.** Only under `full-suite=external`, re-verify the acceptance
records from evidence and checkpoint history, never from the prompt. On
`git rev-list --first-parent HEAD`, verify each recorded merge in oldest to
newest order using its recorded values: two parents; first parent equals
recorded paused head; second parent equals recorded base; merge base equals
recorded paused base; empty remerge diff; equal pinned patch-id lines and
path lists, including the recorded patch-id; no base and PR path overlap as
in check j. Apply the history checks to
each record's own head and tree, using its verified pause and evidence
bindings. Hashes alone prove record integrity, not merge identity. A verified
merge needs no review pass of its own because its first parent's coverage
carries to that merge alone. Give no credit for an unverifiable acceptance
or a merge off the first-parent walk. The latest verified record on that
walk supplies the locally reviewed base at that point. Apply live head, tree
and fetched base checks to the final candidate only. A later base move takes
the ordinary Step 2 path, which refreshes the locally reviewed base again.
The accepted line stays in evidence and the checkpoint.

<!-- end of skills/references/review-and-prep/conditional-external-resume.md -->
