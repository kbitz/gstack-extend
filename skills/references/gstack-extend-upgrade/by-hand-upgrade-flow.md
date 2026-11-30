# /gstack-extend-upgrade reference: Interactive inline upgrade flow

## From Inline upgrade flow

#### Step 1: Session kind

```bash
case "${GSTACK_SESSION_KIND:-}" in spawned|unattended) echo "UPGRADE_SESSION=spawned" ;; *) echo "UPGRADE_SESSION=interactive" ;; esac
_AUTO=$("$_EXTEND_ROOT/bin/config" get auto_upgrade 2>/dev/null || true)
echo "AUTO_UPGRADE=${_AUTO:-false}"
```

**If `UPGRADE_SESSION=spawned`:** Ask nothing, never run `bin/update-run` whatever `AUTO_UPGRADE` says, write no snooze or config state, and continue with the skill. Put this line in the run's final message, before any fenced prompt and any result, handoff, stage or pause line the skill ends with, and never inside a fence or a versioned receipt field: `gstack-extend v{new} is available (running v{old}); not upgraded in this spawned session. To upgrade, run /gstack-extend-upgrade in an interactive session.` The rest of this flow applies only to `UPGRADE_SESSION=interactive`; Step 3's command checks the session kind again and prints `UPGRADE_SKIPPED spawned-session` instead of running.

#### Step 2: Ask the user (or auto-upgrade)

**If `AUTO_UPGRADE=true`:** Skip asking. Log "Auto-upgrading gstack-extend v{old} → v{new}..." and go to Step 3.

**Otherwise**, use AskUserQuestion:
- Question: "gstack-extend **v{new}** is available (you're on v{old}). Upgrade now?"
- Options: ["Yes, upgrade now", "Always keep me up to date", "Not now", "Never ask again"]

For "Yes" and "Always", go to Step 3.

**If "Not now":** Write snooze state using the offered version for `{new}`.
```bash
_SNOOZE_FILE=~/.gstack-extend/update-snoozed
_REMOTE_VER="{new}"
_CUR_LEVEL=0
if [ -f "$_SNOOZE_FILE" ]; then
  _SNOOZED_VER=$(awk '{print $(1)}' "$_SNOOZE_FILE")
  if [ "$_SNOOZED_VER" = "$_REMOTE_VER" ]; then
    _CUR_LEVEL=$(awk '{print $(2)}' "$_SNOOZE_FILE")
    case "$_CUR_LEVEL" in *[!0-9]*) _CUR_LEVEL=0 ;; esac
  fi
fi
_NEW_LEVEL=$((_CUR_LEVEL + 1))
[ "$_NEW_LEVEL" -gt 3 ] && _NEW_LEVEL=3
echo "$_REMOTE_VER $_NEW_LEVEL $(date +%s)" > "$_SNOOZE_FILE"
```
Say "Next reminder in 24h" (48h at level 2, 1 week at level 3). Tip: `"$_EXTEND_ROOT/bin/config" set auto_upgrade true`. Go to Step 5.

**If "Never ask again":**
```bash
"$_EXTEND_ROOT/bin/config" set update_check false
```
Say "Update checks disabled. Run `"$_EXTEND_ROOT/bin/config" set update_check true` to re-enable." Go to Step 5.

#### Step 3: Upgrade

```bash
case "${GSTACK_SESSION_KIND:-}" in spawned|unattended) echo "UPGRADE_SKIPPED spawned-session" ;; *) "$_EXTEND_ROOT/bin/update-run" "$_EXTEND_ROOT" ;; esac
```

The guard's `UPGRADE_SKIPPED spawned-session` line is not `bin/update-run` output and not a failure.
- On `UPGRADE_SKIPPED spawned-session`: this is not a failure. Show no retry command; follow the `UPGRADE_SESSION=spawned` branch above.

If output has a `SETUP_SKIPPED_HOSTS <csv>` line, whatever the result, name each listed host and relay setup's stderr reason and fix. See **Shared-directory migration** in the checkout's `docs/installation.md` for shared paths. Never say every host was refreshed. A `failed` row means the refresh did not finish and may have left previous copies.

- On failure: **Treat absent `UPGRADE_OK` as failure** after handling the guard. Relay any Upgrade summary as printed. Say "Upgrade failed: {reason}. Run `"$_EXTEND_ROOT/bin/update-run" "$_EXTEND_ROOT"` to retry." Go to Step 5.

For "Always": **Only on a confirmed `UPGRADE_OK <old> <new>`, enable auto-upgrade:**
```bash
"$_EXTEND_ROOT/bin/config" set auto_upgrade true
```
Say "Auto-upgrade enabled. Future updates will install automatically."

#### Step 4: Show what's new

On `UPGRADE_OK <old> <new>`, use those versions. Read `$_EXTEND_ROOT/CHANGELOG.md` at the installed commit (`git -C "$_EXTEND_ROOT" show <to>:CHANGELOG.md` when a range is present). Use `## [<version>]` entries newer than {old} through {new}, newest first. Compare numerically with zero padding (0.47.0 equals 0.47.0.0). Group into at most 7 bullets by theme, user-facing changes first, keeping every `### Upgrade notes` item. With `WHATS_NEW_RANGE from=<from> to=<to> channel=main`, instead summarize `git -C "$_EXTEND_ROOT" log --oneline <from>..<to>` in at most 7 bullets.

Say "gstack-extend v{new} — upgraded from v{old}!", then "What's new:" and the bullets, then the Upgrade summary block as printed. Omit unavailable parts from older updaters. Close by saying this session keeps v{old} and the next invocation uses v{new}.

#### Step 5: Continue

Continue with the skill, following its Mid-run upgrade rule if present.

<!-- end of skills/references/gstack-extend-upgrade/by-hand-upgrade-flow.md -->
