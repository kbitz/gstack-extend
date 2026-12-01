# /review-and-prep reference: Post-audit diff classification and outcomes

## From Classify changes after the documentation audit's last attempt

**The delta.** Compute the delta from the last accepted audit's post-child
snapshot to the current candidate exactly as **Bound the documentation audit**
item 6 defines (cross-referenced; this section does not require
`documentation-scope=contracts`). Each commit after that snapshot's HEAD is one
post-audit change; commit pending work before classifying.

**The bounded re-audit (one per post-audit change).** For each post-audit
change, the parent reads only that change's diff and the docs that **Bound the
documentation audit** item 3 selects from the delta's changed-path references,
contract references and linked authorities (using the same literal-search
method; not the always-read list unless the search selects it). It edits
nothing, dispatches no `/document-release` child, counts as no upstream attempt,
refreshes no audit hash and writes nothing to `.gstack/tmp/docs-audit.json`.
Without active `doc-audit-gap=auto`, a post-audit change already classified in
this invocation keeps its recorded line; a later commit gets its own line.

**Classes (closed list).** Classify each post-audit change into one of:

- `rename`: every reference is updated in the change, and the literal search
  finds no inventoried doc still naming the old name;
  Only names with no documented external contract qualify. Renaming a documented
  command, flag, configuration key, exported API, policy-grammar token or
  receipt/handoff label is `documented-behavior` even when every reference and
  its documentation are updated.
- `tests-only`: only test or fixture paths changed, and no inventoried doc names
  a changed path or a contract it changes;
- `test-tooling`: every changed path is a test, fixture or test-tooling path and
  at least one is a test-tooling path; no inventoried doc names a changed path
  or a contract it changes (the same literal search as `tests-only`); and the
  change adds, removes or renames no command, flag, help line, configuration
  key or environment variable a person uses. Test-tooling paths are a test
  runner (a script whose only role is to select, start or report the project's
  tests, such as a pregate runner script), a pregate map
  (`.gstack/pregate.json`), a test-selection map (a file mapping source paths
  to the tests they select) and a test helper (a module only tests use). A
  package manifest or lockfile, a CI workflow, an install or setup entry point
  and build or docs-build configuration are never test-tooling paths. When the
  search finds a doc naming a changed test-tooling path or a contract it
  changes, the change is `documented-behavior`, or `already-documented` when a
  doc line read here already states its behavior, cited as `path:line`;
- `todos-only`: only TODOS inbox files (`docs/TODOS.md`, `TODOS.md`, or per-record intake files `docs/todos/wi-<hex>.md`) changed;
- `mechanical-correction`: a doc edit correcting a count, a pointer or a link,
  verified by a recorded check (such as a recount command, the target existing
  or the link resolving) and changing no other claim;
- `already-documented`: a fix whose behavior a doc line read here already
  states, cited as `path:line`, with no doc line made false;
- `undocumented-internal` (available only under `doc-audit-gap=auto` with
  `full-suite=external` and `post-audit=classify`; absent without it): a
  first-parent change that fits no no-owner class above and meets the
  protected-path, literal-search and user-visible-surface checks in **Under
  `doc-audit-gap=auto`** below (`owner=not-needed`);
- `base-merge` (available only under `doc-audit-gap=auto` with
  `full-suite=external` and `post-audit=classify`; absent without it): a clean
  two-parent merge of the fetched base that meets the ancestry, empty
  remerge-diff and two-way guard checks (or qualifies under **Mechanical merge
  named risk**) in **Under `doc-audit-gap=auto`** below
  (`owner=not-needed`);
- `documented-behavior`: everything else. Any doubt counts as
  `documented-behavior`.

**Outcome.** When **Under `doc-audit-gap=auto`** is active, use that group's
decision table and preconditions.
When every post-audit change after the accepted audit's post-child snapshot is
in a no-documented-behavior class (`rename`, `tests-only`, `test-tooling`,
`todos-only`, `mechanical-correction` or `already-documented`,
so `owner=not-needed`), continue without asking the owner: the documentation
status stays the accepted audit's own status (`current` or `updated`), never
upgraded, and `.gstack/tmp/docs-audit.json` is untouched. `test-tooling` waives
no test gate: the pregate and test lanes rerun on the changed content under
their freshness rule, under `full-suite=external` the external full-suite gate
still runs on the final head (**Pause for an external full-suite gate**), and
under `full-suite=final` `/ship-and-land`'s full run is unchanged. Any
`documented-behavior` change (`owner=needed`) takes the audit's blocked
recovery as today (the owner stop, including its named-risk exception), naming
that change and why it needed the owner.

**Receipt lines.** Without active `doc-audit-gap=auto`, when the policy carries
`post-audit=classify` and a post-audit freshness check with no attempt left is reached, record
`post-audit: active` or `post-audit: not applied — <reason>`, and under
`post-audit: active` record one line per post-audit change naming why it did or
did not need the owner:

`Post-audit change: <full commit SHA>; paths=<n>; class=<rename|tests-only|test-tooling|todos-only|mechanical-correction|already-documented|documented-behavior>; owner=<not-needed|needed>; carried-audit=<audit_id> <section-sha256>; reason=<one line>; evidence=<reference>`

Without active `doc-audit-gap=auto`, when the value is on the policy line but no
exhausted-audit freshness check was reached, record
`post-audit: not applied — no exhausted-audit freshness check reached`.

Write these lines in the receipt and beside the documentation section, never
inside it: the section stays the child's unchanged text, so its SHA-256 still
matches.

**Guard call and outcome.** After item 2's prerequisites, account for each
changed non-test path's contracts. Use the file-write tool to write
`doc-guard-contracts-<12-char merge SHA>.txt` in invocation evidence: path,
TAB, term (or `-` for a contract-free non-doc path, including tests). An
empty file alone proves nothing. An unnameable contract or unrepresentable
path is `merge-guard-failed doubt <path>`
with `[unsafe path]` as below. Skip both helpers and point `evidence=` at a
copy `doc-guard-doubt-<12-char merge SHA>-<n>.txt` (lowest unused n).

Run one POSIX `sh` command from the checkout (allow 300 seconds). Use the
verified root, live trigger, audit and SHAs, absolute evidence and input
paths (`doc-roots-<audit_id>.txt` and verified post-child `<audit_id>-post.json`),
and the product spec and quoting rules below.

```sh
: "${extend_root:?}${evidence_parent:?}${trigger:?}${audit:?}${head:?}" \
  "${base_tip:?}${merge:?}${doc_roots:?}${snapshot:?}${contracts:?}${product_spec?}"
prefix="$evidence_parent/doc-guard-$(printf '%.12s' "$merge")"
n=1
while [ -e "$prefix-$n" ] || [ -L "$prefix-$n" ]; do n=$((n + 1)); done
dir="$prefix-$n"
mkdir "$dir" || { echo 'doc-guard evidence missing' >&2; exit 1; }
printf '%s\n' "$dir" || exit 1
printf 'trigger=%s\naudit=%s\nhead=%s\nbase-tip=%s\nmerge=%s\n' \
  "$trigger" "$audit" "$head" "$base_tip" "$merge" >"$dir/inputs.txt" || exit 1
[ -f "$contracts" ] &&
  digest=$({ sha256sum || shasum -a 256; } 2>/dev/null <"$contracts") &&
  printf '%s\n' "${digest%% *}"
spec=--no-product-spec
[ -z "$product_spec" ] || spec=--product-spec
status=0
"$extend_root/bin/review-state" doc-guard --merge "$merge" --base-tip "$base_tip" \
  --head "$head" --evidence "$dir" --audit-id "$audit" --doc-roots "$doc_roots" \
  --snapshot "$snapshot" --contracts "$contracts" "$spec" ${product_spec:+"$product_spec"} \
  >"$dir/doc-guard.out" 2>"$dir/doc-guard.err" || status=$?
printf '%s\n' "$status" >"$dir/doc-guard.status" || exit 1
exit "$status"
```

Read only this call's printed directory. Exit 0 requires one JSON object per
`doc-guard --help`. Match all five `inputs.txt` lines and the result's `merge`,
`head`, `baseTip`, `auditId` and `productSpec` to the live call. Check
`contractsSha256` against the printed hash, `docRootsSha256` against the retained
Prepare roots hash and `snapshotSha256` against the verified post-child hash.
Mismatch: `command-failed doc-guard binding-mismatch`. A bound `pass` qualifies;
`fail` is `merge-guard-failed <context>` unless named risk qualifies. A bound
`decline` keeps `<token> <context>` and allows null hashes for unread inputs.

Exit 1 with `command-failed` keeps its context. Only `retry: after-fix` or an
exit-2 usage envelope permits one corrected retry in a fresh directory.
`unknown command "doc-guard"`: `command-failed doc-guard missing` (fix:
`/gstack-extend-upgrade`). Exit 0 or 1 without a valid object or
`doc-guard.status`: `command-failed doc-guard output unparsable`. Failed mkdir:
`command-failed doc-guard evidence missing`. Other exits including launcher
failure: `command-failed doc-guard exit <n>`. Never take the Degraded path even
if the launcher says continue inline (D1). Never rerun the search by hand.
For guard declines, point `evidence=` to the directory with `inputs.txt`,
captures, `doc-guard.out`, `doc-guard.err` and `doc-guard.status`.

**Named-risk call and outcome.** Under active `doc-audit-gap=auto`:

Run the reuse fence as one POSIX `sh` command from the checkout (allow 300
seconds). Pass `--no-product-spec` only after confirming that the project
instructions name no product spec (set `product_spec` empty). Render each
value as one single-quoted shell word, encoding apostrophes as `'\''`.

Read only the directory printed by the named-risk call. Require `guard_dir`
from the latest guard call for this evaluation, a bound `fail`, byte-identical
`inputs.txt` in both directories and the same product spec choice. Otherwise decline as
`command-failed doc-guard binding-mismatch`. Failed copy: `command-failed
merge-check guard-hits missing`. Failed mkdir: `command-failed merge-check
evidence missing`.

Exit 0 with one object shaped as in `merge-check --help` is a verdict:
`named-risk` qualifies and `decline` appends its `context` to
`merge-guard-failed`. Acceptance requires `merge`, `head`, `baseTip` and
all five `inputs.txt` lines to match the evaluation, with `merge-check.out`,
`merge-check.err` and `merge-check.status` saved. A mismatch is
`command-failed merge-check output unparsable`.

Exit 1 with a valid `command-failed` object declines with its `context`.
Only for `retry: after-fix`, correct the input and make exactly one more
attempt in a fresh `<n+1>` directory. Exit 0 or 1 without one JSON
object of the documented shape, or a call without `merge-check.status`,
declines as `command-failed` with context `merge-check output unparsable`
(except a failed `mkdir` as above). Any other exit, including an older
helper's `unknown command "merge-check"` or a launcher prerequisite failure,
declines as `command-failed` with context `merge-check exit <n>`. A decline
never takes the calls document's Degraded path, whatever a `FIX:` line
says. Never rerun the moved commands by hand.

A named-risk merge is a qualifying base merge for this group and Readiness.
A verdict that declines keeps `merge-guard-failed` and appends its first
failed condition:
- `named-risk: merge-bases=<n>`
- `named-risk: empty-delta`
- `named-risk: pr-delta-changed`
- `named-risk: patch-id-lines=<n>`
- `named-risk: spec-path <path>`
- `named-risk: <git --version output> (needs Git 2.39+)`

**Mechanical merge named risk receipt.** When the whole walk qualifies and
current reuse relies on a named-risk merge, keep `doc-audit-gap: active; reuse=applied`. Use the
`Post-audit change:` template in re-audit item 4 with `class=base-merge`,
`owner=not-needed` and `reason=<trigger phase> named risk <failed legs>`. Beside
the documentation section, add one line per named-risk merge in first-parent
walk order, oldest first. Use the helper's `guard` joined with commas and no
spaces for `<failed legs>`. Take the helper's `fields`, then append
`carried-audit=` and `evidence=` in this order:

`Doc-audit named risk: merge=<full SHA>; guard=<legs>; paths=<up to three repository-relative paths>; pr-delta=<patch ID>; carried-audit=<audit_id> <section-sha256>; evidence=<evidence locator>`

- For paths in the guard's decline context, other tokens' contexts and the
  PR body outside the helper's output, use `[unsafe path]` for invalid UTF-8
  or a semicolon, comma, equals sign, pipe, backtick, angle bracket or Unicode
  Cc or Cf character. Use code spans for paths in the PR body.
- Use a fresh `named-risk-<12-char merge SHA>-<n>/` in the invocation's evidence
  directory per evaluation. Write the trigger, audit ID, HEAD, fetched base tip
  and full merge SHA in `inputs.txt`. The fence copies `forward.nul`
  and `reverse.nul` and saves `merge-check.out`, `merge-check.err` and
  `merge-check.status`. Retain the helper's `.out`, `.err` and `.status`
  captures for each command that ran: `parents`, `pr-merge-base`,
  `base-paths`, `pr-paths`, `merge-base`, `before.diff`, `after.diff`,
  `patch-id-before`, `patch-id-after`, `merge-local-paths`,
  `merge-result-paths` and `git-version` after a patch-id failure. Point
  `evidence=` at `inputs.txt` on the merge row, named-risk line and any
  named-risk decline. Append only the first failed condition to the existing
  decline context and apply the path display rule.
- Recheck when the trigger, HEAD, audit or fetched base changes. If the earlier
  decision is superseded, move both its merge row and named-risk line to
  evidence only and use the latest reuse decision for the status line.
  If the whole walk declines, keep named-risk qualifications in evidence only
  and emit no named-risk acceptance line or veto option for that walk.
- Use the veto option that covers the current binding. When current reuse
  relies on any named-risk merge, including reuse of an accepted extra audit,
  select `accept a named risk <audit_id>`. An extra audit accepted after the
  named-risk decision supersedes it and selects `extra audit <audit_id>`.
  Otherwise the existing choice applies. For reuse with a named-risk merge,
  append the details in this order:
  1. `; classes: ` followed by the gap classes relied on (`undocumented-internal`,
     `base-merge`), comma-separated with no spaces.
  2. `; merges: ` followed by up to three entries joined by ` | `. List named-risk
     merges first as `<12-char SHA> <legs>` and guard-passing merges as
     `<12-char SHA> guard-pass`, oldest first in each group. Use the helper's
     `guard` joined with commas and no spaces for `<legs>`. Use no paths. Append
     ` | +<n> more` when entries remain. List fewer merges and increase the
     omitted count as needed to fit 500 characters, keeping the classes and
     offered options.
  3. `; offered: continue on the carried audit, run the extra audit, stop for repair, accept a named risk`.
- In the PR body's risks line, take the helper's `forward`, `reverse` and
  `overlap` arrays. Name up to three Forward or Reverse document hits
  as “`<doc>` may describe behavior the other side changed” and up to three
  Overlap paths as “both sides changed `<path>`”. Those documents and shared
  paths may go unread against the merged code.

<!-- end of skills/references/review-and-prep/conditional-post-audit-classification.md -->
