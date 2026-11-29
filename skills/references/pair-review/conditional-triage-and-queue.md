# /pair-review reference: Group completion triage and Phase 2.5 post-testing fix queue

## From Group completion triage

For each parked bug from this group, the skill recommends a classification based on
whether the bug relates to the branch's changes or upcoming test groups. Present each
bug via AskUserQuestion:

- Question: "[Receipt from prior triage action if any]\n\n**Parked bug #N:** [Bug title]\n[Symptom from parked-bugs.md, one line]\nNoticed during: [group], item [item]\n\nRecommendation: [agent's classification reasoning — e.g. 'This looks like a cross-branch issue because...' or 'This relates to upcoming testing in the [group] group because...']\n\n**This bug surfaced during [group] testing. Fixing before [group] ships keeps the Group closure tight. Defer only if it's truly cross-branch.**"
- Options: ["Fix now (recommended)", "Send to TODOS.md", "Stay parked"]

**Defer nudge (E4):** "Fix now" is listed first to encourage closing out the
Group that surfaced the bug. Use "Send to TODOS.md" for genuinely cross-branch
bugs.

Before offering choices, reconcile any pending filing for the bug. Check
`<SESSION_DIR>/intake/bug-<N>.txt` and its `Intake:` path in `parked-bugs.md`.
Use either path and require agreement if both exist. Require real directories
named exactly `docs/` and `docs/todos/` in the bound worktree and a regular
canonical record matching the bug. Hold a changed HEAD record or any
pre-existing staging on the path. Retry via the isolated commit and rollback
under Send to TODOS.md, or verify the unchanged
record in HEAD. On confirmation mark `DEFERRED_TO_TODOS`, refresh the parked counts and move on.
Keep unresolved cases parked and skip their choices. A known no-write refusal
is retryable after clearing that attempt's empty receipt.

Behavior for each option:
- **Fix now** — blocks upcoming groups or relates to current area.
  Apply the Prepare-the-item safety rules throughout this parked-bug flow.
  If observation is unavailable, record the reason, keep the bug parked and
  retain any linked FAILED item; do not label it not reproduced or implement
  an unverified fix. An observed non-reproduction is a separate result.
  1. Checkpoint (skip if working tree is clean):

     ```bash
     git add -u
     _OUT=$(git commit -m "test: checkpoint before parked bug fix" 2>&1)
     _RC=$?
     if [ $_RC -ne 0 ]; then
       echo "$_OUT"
       if ! printf '%s' "$_OUT" | grep -q "nothing to commit"; then
         echo "BLOCKED: checkpoint commit failed. Do NOT proceed."
         exit 1
       fi
     fi
     ```

     If `$_OUT` mentions "nothing to commit," that's the clean-tree case —
     proceed without recording a checkpoint. If the bash block exits
     non-zero (BLOCKED case), **STOP**: do NOT proceed to step 2. Report
     BLOCKED to the user with the printed `$_OUT` tail.
  2. Reproduce the bug per its `Repro:` steps before fixing and record the
     reproduction in its `parked-bugs.md` entry (a bug that does not reproduce is
     recorded as not reproduced and is not fixed). Then the agent implements the
     fix.
  3. Commit:

     ```bash
     git add -u
     _OUT=$(git commit -m "fix: <description> (pair-review parked bug #<N>)" 2>&1)
     _RC=$?
     if [ $_RC -ne 0 ]; then
       echo "$_OUT"
       echo "BLOCKED: fix commit failed. Do NOT proceed."
       exit 1
     fi
     ```

     If the block exits non-zero (BLOCKED case — including "nothing to
     commit," which at fix-commit time means the agent's fix did not
     actually modify any tracked files), **STOP**: do NOT proceed to
     step 4 (rebuild/redeploy), step 5 (verify), or step 6 (mark FIXED).
     Report BLOCKED to the user with the printed `$_OUT` tail.
  4. Rebuild/redeploy using deploy.md
  5. Verify the fix per `Repro:` after the rebuild and record the verification in
     the bug's `parked-bugs.md` entry; ask the user to verify only a verified fix
  6. Update the bug's status to `FIXED` and record the fix commit hash
     only after agent verification and a passing human retest. A linked item's
     failed attempt stays; only a human retest of its own criteria can pass it.
- **Send to TODOS.md** — cross-branch bug, fix on another branch later.
  Use the preamble's `_EXTEND_ROOT=…` line in each fresh shell. Create the
  private `<SESSION_DIR>/intake/` directory and persist the filing decision
  and exact words on the bug before invoking the helper. Redirect stdout
  exclusively to the receipt. Reuse that decision on confirmed no-write retry:

  ```bash
  "$_EXTEND_ROOT/bin/todo-file" '<repo-root>' \
    --tag '[pair-review:group=<group-slug>,item=<item-index>]' \
    --title '<Bug title>' \
    --field 'Symptom: <Symptom field from parked-bugs.md>' \
    --field 'Repro: <Repro steps from parked-bugs.md on one line>' \
    --field 'Evidence: <human observation or recorded agent evidence from parked-bugs.md>' \
    --field 'Noticed during: <group>, item <item>' \
    --field 'Context: Found on branch <branch> (<date>). Parked during /pair-review. Re-verify per the repro steps before fixing. If it no longer reproduces, close as resolved.' \
    --field 'Effort: ? (user triages in /roadmap)' \
    --developer-words '<developer verbatim deferral words>'
  ```

  Take `group=` and `item=` values from the bug's own parked-bugs.md
  `Noticed during:` field. No value may contain `[`, `]`, `,`, `;`, `|`, a backtick or `$(`.
  For bugs parked before testing, use `--tag '[pair-review:group=pre-test]'`
  with no `item=` key. For an unsafe group slug, use
  `--tag '[pair-review:item=<item-index>]'` and keep the group name in
  **Noticed during:**. Use only a safe item index in `item=`.
  Tags carry no `files=` key; file paths stay in the entry body.
  `group=` names the test group that surfaced the bug; `pre-test` records that
  it was parked before testing. Neither promises Roadmap Group routing.

  Pass substitutions as literal argv elements, never as shell source. Keep
  values single-line and control-free. In Bash, single-quote each substituted
  argument and encode any embedded apostrophe as `'\''`. Keep Repro steps in
  order and use the observed Symptom as Evidence when no other evidence exists.
  Use `--option=value` for option-like values.
  The helper supplies ID and filer provenance. Never pass `ID`, `Deferred by`,
  or `Filed by` as `--field` keys.
  Pass the developer's verbatim typed deferral words, or `Send to TODOS.md` if
  they clicked that option. Omit `--developer-words` only if there was no
  explicit developer deferral. The helper then records `Filed by: worker`. Ask for
explicit single-line wording if the typed words cannot be passed verbatim.

  Read `FILED <id> docs/todos/<id>.md` from the receipt. On a non-zero exit, report
  the refusal and keep the bug parked. Clear the empty receipt immediately on a
  confirmed no-write refusal. Keep ambiguous receipts for recovery. Do not mark `DEFERRED_TO_TODOS` or write
  a hand-rolled `TODOS.md` fallback. Leave classification into Groups or Tracks
  to /roadmap triage.

  Persist the verified path as `Intake:` on the bug's entry in `parked-bugs.md`
  before staging. Use the validated ID in the commit subject. Stage and
  commit only that path from the repository root:

  ```bash
  git add -- "docs/todos/<id>.md" || exit 1
  _RC=0
  _OUT=$(git commit -m 'chore: file parked bug (<id>)' -- "docs/todos/<id>.md" 2>&1) || _RC=$?
  if [ "$_RC" -ne 0 ]; then
    printf '%s\n' "$_OUT" >&2
    git restore --staged -- "docs/todos/<id>.md"
    exit "$_RC"
  fi
  ```

  On failure, keep the recorded path. If the file remains staged, resolve
  that staging before a later checkpoint or fix commit. Mark
  `DEFERRED_TO_TODOS` only after verifying the committed record.
- **Stay parked** — this-branch, non-blocking. Remains for Phase 2.5.

Update `session.yaml` parked_bugs counts after each triage decision. Write to disk.

---

## From Phase 2.5: Post-Testing Fix Queue

If parked bugs remain, present each via AskUserQuestion (same format as group-completion
triage):

- Question: "[Receipt from prior action if any]\n\n**Parked bug #N:** [Bug title]\n[Symptom from parked-bugs.md, one line]\nNoticed during: [group], item [item]\n\nRecommendation: [agent's classification]\n\n**Deferring this bug keeps it in the roadmap's closure debt for [group]. Fix now if it's on-branch or blocks the current Group's ship.**"
- Options: ["Fix now (recommended for on-branch bugs)", "Send to TODOS.md", "Skip"]

Before offering choices, apply the group completion rules for reconciling
pending filings using the per-bug receipt and `parked-bugs.md`.

Behavior for each option:
- **Fix now** — apply the Prepare-the-item safety rules throughout this parked-bug flow; checkpoint, reproduce per the bug's `Repro:` before fixing (a bug that does not reproduce is recorded as not reproduced and is not fixed), agent implements fix, commit, rebuild, verify after the rebuild, record both steps in the bug's `parked-bugs.md` entry, ask the user to verify only a verified fix, mark FIXED only after a passing human retest. Unavailable observation is not non-reproduction: keep the bug parked with its reason and any linked FAILED item unchanged.
- **Send to TODOS.md** — cross-branch. Follow the group completion rules for
  the preamble line, directory creation and per-bug receipt. File only if
  no pending record exists:

  ```bash
  "$_EXTEND_ROOT/bin/todo-file" '<repo-root>' \
    --tag '[pair-review:group=<group-slug>,item=<item-index>]' \
    --title '<Bug title>' \
    --field 'Symptom: <Symptom field from parked-bugs.md>' \
    --field 'Repro: <Repro steps from parked-bugs.md on one line>' \
    --field 'Evidence: <human observation or recorded agent evidence from parked-bugs.md>' \
    --field 'Noticed during: <group>, item <item>' \
    --field 'Context: Found on branch <branch> (<date>). Parked during /pair-review Phase 2.5. Re-verify per the repro steps before fixing. If it no longer reproduces, close as resolved.' \
    --field 'Effort: ? (user triages in /roadmap)' \
    --developer-words '<developer verbatim deferral words>'
  ```

  Take `group=` and `item=` values from the bug's own parked-bugs.md
  `Noticed during:` field. No value may contain `[`, `]`, `,`, `;`, `|`, a backtick or `$(`.
  For bugs parked before testing, use `--tag '[pair-review:group=pre-test]'`
  with no `item=` key. For an unsafe group slug, use
  `--tag '[pair-review:item=<item-index>]'` and keep the group name in
  **Noticed during:**. Use only a safe item index in `item=`.
  Tags carry no `files=` key; file paths stay in the entry body.

  Follow the group completion rules for literal single-line argv, using
  `--option=value`, and leaving reserved `--field` keys to the helper. Pass the
  developer's verbatim typed deferral words or `Send to TODOS.md` if clicked.
  Omit `--developer-words` only if there was no explicit developer deferral.
  On a non-zero exit, report the refusal, apply group completion's empty-receipt
  rule, keep the bug parked, and skip
  `DEFERRED_TO_TODOS` and any hand-rolled `TODOS.md` fallback. On success,
  read `FILED <id> docs/todos/<id>.md` from the receipt. Follow the full group
  completion sequence for recording `Intake:`, committing the path, isolating
  residual staging and verifying HEAD before updating `DEFERRED_TO_TODOS`.
- **Skip** — not worth fixing now, mark SKIPPED

If a fix fails (build error), use the existing deploy error handling: present the
error via AskUserQuestion with options: ["Fix the build issue", "Skip this bug"].

<!-- end of skills/references/pair-review/conditional-triage-and-queue.md -->
