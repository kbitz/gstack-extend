# /ship-and-land reference: Merge-gate first-run adapter, no-deploy classification, and stop-at-merge-gate output

## From First-run setup when stopping at the merge gate

When land-and-deploy reaches Step 1.5, run only its detection block, exactly
as installed in the discovered copy: the read-only comparison against the
`land-deploy-confirmed` fingerprint. Act on its printed token:

- `CONFIRMED`: continue exactly as land directs; this adapter changes nothing.
- `FIRST_RUN` or `CONFIG_CHANGED`: do not stop. Do not read or execute the
  first-run validation section or present its dry-run confirmation. Apply the
  core's unconfirmed-setup rule, recording the actual token in the readiness
  report and `Ship and land` receipt. Then continue
  through land's CI gate, version-drift check and readiness report to the
  merge gate, with the other adapters above. Other blockers keep their
  installed behavior and are reported at the gate; only the first-run stop is
  replaced.

Use the core's unknown-detection gate. Once setup is confirmed, replace any
earlier unconfirmed note in the readiness report and receipt with the actual
confirmed status.

## From Projects with no deploy target

Set `_DEPLOY_DOC` to the instruction file the discovered land-and-deploy copy reads
for `## Deploy Configuration` in the bound checkout (`CLAUDE.md` or `AGENTS.md`).
Set `_DEPLOY_ALT` to the other file. Read it only if the host's file is absent.
Act on the token printed by this read-only check.

```bash
_DEPLOY_DOC="<bound checkout's host instruction file>"
_DEPLOY_ALT="<bound checkout's other instruction file>"
[ -f "$_DEPLOY_DOC" ] || _DEPLOY_DOC="$_DEPLOY_ALT"
if [ ! -f "$_DEPLOY_DOC" ]; then
  echo "NOT_NO_DEPLOY"
else
  awk '
    function trim(s) { sub(/^[ \t]+/, "", s); sub(/[ \t]+$/, "", s); return s }
    {
      line = trim($(0))
      if (match(line, /^(```+|~~~+)/)) {
        delimiter = substr(line, 1, RLENGTH)
        if (!fence) { fence = substr(delimiter, 1, 1); fence_len = length(delimiter) }
        else if (substr(delimiter, 1, 1) == fence && length(delimiter) >= fence_len && trim(substr(line, RLENGTH + 1)) == "") fence = ""
        next
      }
      if (fence) next
      if ($(0) ~ /^## Deploy Configuration([ \t]*$| \(configured by \/setup-deploy\)[ \t]*$)/) { insec = 1; seen = 1; next }
      if ($(0) ~ /^##? /) insec = 0
      if (!insec) next
      sub(/^- /, "", line)
      i = index(line, ":")
      if (i == 0) next
      key = trim(substr(line, 1, i - 1))
      gsub(/\*/, "", key)
      lk = tolower(trim(key))
      if (lk == "") next
      if (lk == "merge method" || lk == "project type" || lk == "pre-merge") next
      if (lk == "platform") pseen = 1
      if (tolower(trim(substr(line, i + 1))) != "none") fail = 1
    }
    END { print (seen && pseen && !fail) ? "NO_DEPLOY" : "NOT_NO_DEPLOY" }
  ' "$_DEPLOY_DOC"
fi
```

`NO_DEPLOY` requires all of: the section exists; a `Platform` field is present;
and every field value is exactly `none` (trimmed, case-insensitive), except
`Merge method`, `Project type` and `Pre-merge`, which describe the merge, not
a deploy target. Both files missing, a missing section or `Platform`, an empty
field value, or any other value — a production URL, a deploy workflow, a
deploy trigger, a status command, a health check, or any unlisted field —
prints `NOT_NO_DEPLOY`.
Only the exact section heading (optionally suffixed with
`(configured by /setup-deploy)`) counts; fenced examples do not record setup.

For `NO_DEPLOY`, apply **Projects with no deploy target** in the core. Inspect
current workflows and platform files as land requires. An observed or expected
deployment, an explicit verification URL, or failed or unknown detection takes
land's installed route. Poll expected runs under land's existing deadline.

## From Stop at the merge gate on request

- Name the PR, its full head SHA and every state the landing run will ask the
  user to accept on that head: the CI verdict (`NO_CHECKS`, or each named
  non-required failing or pending check), an unconfirmed first-run setup, each
  readiness warning and any deployment the merge triggers.
- Ask whether to land it or leave the PR open. To land, give the exact command
  that starts the landing run: `/ship-and-land <PR URL>`, plus this
  invocation's verification URL when the user passed one. Never fill in
  `--reviewed`: when this invocation accepted it, say to add it only if the
  user still accepts the prior review for that head. When this invocation
  validated a marked handoff, tell them to paste the same handoff again with
  it. Say that run rechecks the head, asks for each acceptance and the merge
  approval, then merges and reports. Leaving the PR open needs no action.

<!-- end of skills/references/ship-and-land/conditional-land-adapters.md -->
