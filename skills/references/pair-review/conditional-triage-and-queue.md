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
  File one intake record for the bug:

  ```bash
  "$_EXTEND_ROOT/bin/todo-file" "<repo-root>" \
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

  Pass each value as a single-line argument, quoting it as data. Keep every
  Repro step in order and use the observed Symptom as Evidence when the bug
  has no separate agent evidence. Use `--option=value` for option-like values.
  The helper supplies ID and filer provenance. Never pass `ID`, `Deferred by`,
  or `Filed by` as `--field` keys.
  Pass the developer's verbatim typed deferral words, or `Send to TODOS.md` if
  they clicked that option. Omit `--developer-words` only if there was no
  explicit developer deferral. The helper then records `Filed by: worker`.

  Read `FILED <id> docs/todos/<id>.md` from stdout. On a non-zero exit, report
  the refusal and keep the bug parked. Do not mark `DEFERRED_TO_TODOS` or write
  a hand-rolled `TODOS.md` fallback. Leave classification into Groups or Tracks
  to /roadmap triage.

  Stage and commit only the returned path from the repository root:

  ```bash
  git add -- "docs/todos/<id>.md" || exit 1
  _OUT=$(git commit -m "chore: file parked bug (<description>)" -- "docs/todos/<id>.md" 2>&1)
  _RC=$?
  if [ $_RC -ne 0 ]; then echo "$_OUT"; exit "$_RC"; fi
  ```

  The captured `$_OUT` surfaces any real failure (pre-commit hook reject,
  missing `user.email`, etc.). If staging or committing fails, report the filed
  path and use it for any commit retry. Update the bug's status to
  `DEFERRED_TO_TODOS` after the commit succeeds.
- **Stay parked** — this-branch, non-blocking. Remains for Phase 2.5.

Update `session.yaml` parked_bugs counts after each triage decision. Write to disk.

---

## From Phase 2.5: Post-Testing Fix Queue

If parked bugs remain, present each via AskUserQuestion (same format as group-completion
triage):

- Question: "[Receipt from prior action if any]\n\n**Parked bug #N:** [Bug title]\n[Symptom from parked-bugs.md, one line]\nNoticed during: [group], item [item]\n\nRecommendation: [agent's classification]\n\n**Deferring this bug keeps it in the roadmap's closure debt for [group]. Fix now if it's on-branch or blocks the current Group's ship.**"
- Options: ["Fix now (recommended for on-branch bugs)", "Send to TODOS.md", "Skip"]

Behavior for each option:
- **Fix now** — apply the Prepare-the-item safety rules throughout this parked-bug flow; checkpoint, reproduce per the bug's `Repro:` before fixing (a bug that does not reproduce is recorded as not reproduced and is not fixed), agent implements fix, commit, rebuild, verify after the rebuild, record both steps in the bug's `parked-bugs.md` entry, ask the user to verify only a verified fix, mark FIXED only after a passing human retest. Unavailable observation is not non-reproduction: keep the bug parked with its reason and any linked FAILED item unchanged.
- **Send to TODOS.md** — cross-branch. File one intake record for the bug:

  ```bash
  "$_EXTEND_ROOT/bin/todo-file" "<repo-root>" \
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

  Follow the group completion rules for quoting single-line arguments, using
  `--option=value`, and leaving reserved `--field` keys to the helper. Pass the
  developer's verbatim typed deferral words or `Send to TODOS.md` if clicked.
  Omit `--developer-words` only if there was no explicit developer deferral.
  On a non-zero exit, report the refusal, keep the bug parked, and skip
  `DEFERRED_TO_TODOS` and any hand-rolled `TODOS.md` fallback. On success,
  use `FILED <id> docs/todos/<id>.md` and follow the separate pathspec commit
  above before updating `DEFERRED_TO_TODOS`.
- **Skip** — not worth fixing now, mark SKIPPED

If a fix fails (build error), use the existing deploy error handling: present the
error via AskUserQuestion with options: ["Fix the build issue", "Skip this bug"].

<!-- end of skills/references/pair-review/conditional-triage-and-queue.md -->
