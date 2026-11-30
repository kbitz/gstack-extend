---
name: gstack-extend-init
description: |
  Bootstrap a new gstack-extend-onboarded project. Scaffolds the canonical
  layout (CLAUDE.md, ROADMAP.md, TODOS.md, PROGRESS.md, CHANGELOG.md, VERSION,
  docs/), registers the project in ~/.gstack-extend/projects.json, and runs
  the post-render audit. Per-language test command detected automatically. Use
  when asked to "init a new project", "bootstrap a project with
  gstack-extend", "scaffold project docs", or "onboard <path>".
allowed-tools:
  - Bash
  - Bash(~/.gstack-extend/bin/preamble:*)
  - Read
  - AskUserQuestion
---

## Preamble (run first)

```bash
~/.gstack-extend/bin/preamble gstack-extend-init --require gstack-extend
```

If the start command exits 1 with an `ERROR:` line on stdout, relay that line verbatim and stop without Telemetry finish. This check comes before the other preamble handling below.

Run the start command above exactly as written, with no `cd`, expansion, absolute path or wrapper. If the harness refuses or holds it, do not run its steps by hand: tell the user to allow the command (`docs/installation.md#start-command`) and stop (plan-track notes it once in its final message, skips Telemetry finish for this run, and continues). Shell variables do not survive between commands. Every later command that uses `$_EXTEND_ROOT` (a fenced block, or an inline command in prose or `SHARED:upgrade-flow`) starts with the `_EXTEND_ROOT=…` line the preamble printed, copied verbatim. Commands shown to the user use the literal root path, never `$_EXTEND_ROOT`. Init's later blocks call `"$_EXTEND_ROOT/bin/gstack-extend"` directly. If the printed lines are no longer in context, re-run the same start command with ` --root` added at the end (it prints only the root lines and runs neither update-check nor telemetry). If no `EXTEND_ROOT:` line was printed, never guess a root. Relay the `EXTEND_ROOT_UNVERIFIED:` fix if one was printed. If neither line was printed, tell the user: `No gstack-extend install found under ~/.claude or ~/.codex. Project-local (vendored) installs are not supported. Fix: run setup --host auto from your gstack-extend checkout (README: Installation).` roadmap, pair-review and full-review then run Telemetry finish with `--outcome error` and stop, because their tool and session-state steps need the root. Relay any `INSTALL_WARN … reason=retired_host` line once with its Fix link in the run's final message before any fenced prompt, result, handoff, stage or pause line, and never inside a fence or a receipt field.

If the shell cannot run `~/.gstack-extend/bin/preamble` (exit 127 or 126), tell the user: `PREAMBLE_MISSING: gstack-extend's start command ~/.gstack-extend/bin/preamble is missing or not executable: this install predates it, or setup has not run since the checkout was updated. Fix: in your gstack-extend checkout (README: Installation), run ./setup --host auto, then start this skill again. See docs/installation.md#start-command.` If the command exits 2 with stderr starting `preamble: PREAMBLE_USAGE:`, tell the user: `PREAMBLE_ARGS: gstack-extend's start command rejected this skill's arguments, most likely because the installed command is older than this skill text. Fix: first rerun the skill's start line exactly as written; if it is rejected again, in your gstack-extend checkout (README: Installation), run ./setup --host auto, then start this skill again. See docs/installation.md#start-command.` On any other non-zero exit (or exit 2 without that stderr prefix), relay stderr verbatim, then tell the user: `PREAMBLE_FAILED: gstack-extend's start command failed unexpectedly. Fix: in your gstack-extend checkout (README: Installation), run ./setup --host auto, then start this skill again; if it fails again, report the output of bash -x ~/.gstack-extend/bin/preamble gstack-extend-init. See docs/installation.md#start-command.` On any of these three start-command failures, every skill except plan-track relays the applicable message and stops without Telemetry finish; plan-track relays the message once in its final message, skips Telemetry finish for this run, and continues.

If output shows `UPGRADE_AVAILABLE <old> <new>`: follow the **Inline upgrade flow** below.
If `JUST_UPGRADED <from> <to>`: tell user "Running gstack-extend v{to} (just updated!)" and continue.

<!-- SHARED:upgrade-flow -->
### Inline upgrade flow

**If `UPGRADE_SESSION=spawned`** (printed by the start command when `GSTACK_SESSION_KIND` is `spawned` or `unattended`, or when that variable is `spawned` or `unattended` even without the line): Ask nothing, skip reading the interactive upgrade flow below, never run `bin/update-run` whatever `auto_upgrade` says, write no snooze or config state, and continue with the skill. Put this line in the run's final message, before any fenced prompt and any result, handoff, stage or pause line the skill ends with, and never inside a fence or a versioned receipt field: `gstack-extend v{new} is available (running v{old}); not upgraded in this spawned session. To upgrade, run /gstack-extend-upgrade in an interactive session.`

**Otherwise (interactive session):**
Run `~/.gstack-extend/bin/preamble gstack-extend-upgrade --ref by-hand-upgrade-flow --expect 8a436aa401ae2e29` before running the interactive upgrade flow when `UPGRADE_AVAILABLE <old> <new>` was printed and `GSTACK_SESSION_KIND` is neither `spawned` nor `unattended`.

Check the `REFERENCE_END` digest and verify that numbered lines run from 1 through its `lines=<N>` count. If truncated, retry with `--lines 1-1` and read bounded ranges before following Steps 1–5. If the read fails, relay `SKILL_REFERENCE_*` or the start-command fix for `PREAMBLE_USAGE` or a missing launcher. Tell the user to run `/gstack-extend-upgrade` or `"<root>/bin/update-run" "<root>"` (using the verified literal root), and continue without upgrading.
<!-- /SHARED:upgrade-flow -->

---

# /gstack-extend-init — Bootstrap a new project

This skill is a thin conversational wrapper around `gstack-extend init`. The CLI does the actual work (scaffold, render, register, audit); the skill gathers arguments and reports.

## Step 1 — Gather the target

If the user already named a project (`/gstack-extend-init my-app` or "onboard `/path/to/repo`"), use that. Otherwise ask:

> "Where should I bootstrap? Give me an absolute path (will be created if missing) or a name relative to the current directory."

Use AskUserQuestion with examples:
- A) `~/dev/my-new-project` (new dir under home)
- B) `$PWD/.` (current dir)
- C) Other path (free-form)

## Step 2 — Detect state via `--dry-run`

Before any writes, run dry-run to show the user what would happen:

```bash
"$_EXTEND_ROOT/bin/gstack-extend" init "<target>" --dry-run
```

Print the output. If it ends in `dry-run complete`, you have a clean picture: target state, language detected, each file the real run would create or skip, mkdir plan. If dry-run errors out:

- `partially onboarded`: the target already has some canonical files. Ask whether to `--migrate` (backfill missing files; never overwrites an existing file) or pick a different target.
- `already onboarded`: the target is already registered. Suggest the user re-run with `--migrate` if they want to refresh the registry entry (slug, path, remote), or treat as no-op. `--migrate` keeps one entry per project and its original `created_at`; a `slug: <new> (was: <old>)` line means the slug changed, usually because a git remote was added after init, and the old entry will be replaced.
- If the user chooses `--migrate`, preview it before any write: run `"$_EXTEND_ROOT/bin/gstack-extend" init "<target>" --migrate --dry-run`, show its `slug:` line and its `would create` / `would skip` lines, and get confirmation before the real run in Step 4.
- `invalid characters`: ask for a valid name (`[a-zA-Z0-9._-]+`).
- `refusing to create …` (a file or folder init would create lands outside the project, sits behind a dangling link, or a path it needs is not a directory): show the message and explain that init never writes outside the project or through a link. Ask the user how to fix that path; never move, replace or delete their links or files yourself. In a headless run, stop and report BLOCKED with the message.

## Step 3 — Optional `--name` override

If the auto-derived display name (basename of target) doesn't match what the user wants, ask once:

> "Display name will be `<basename>`. Use a different name?"

If yes, append `--name <user-name>` to the next invocation. Validate against `[a-zA-Z0-9._-]+` and re-ask on failure.

## Step 4 — Confirm and execute

Show the user a one-line summary of what's about to happen ("Init `<target>` as `<name>`, register slug `<slug>`, audit") and use AskUserQuestion:

- A) Yes, run it
- B) Show me dry-run again (the same flags as the command below, plus `--dry-run`)
- C) Cancel

If A:

```bash
"$_EXTEND_ROOT/bin/gstack-extend" init "<target>" --name "<name>"
```

If the user chose `--migrate` in Step 2, add `--migrate` to this command. If Step 3 changed the name after the Step 2 preview, re-run the preview with these exact flags plus `--dry-run` and confirm again before running it.

Stream the output. Three outcomes:

- **Exit 0 + SUCCESS banner:** the project is onboarded. The CLI prints a "Next 30 minutes" checklist (`/project-spec` then its `/roadmap` step, `/full-review`). Restate it.
- **Exit 1, audit failed:** the CLI per D3.A leaves rendered files in place and prints the audit output + retry hint. Walk the user through the failing audit sections; suggest `--migrate` retry after fixes.
- **Exit 1, scaffold/register failed:** the CLI prints a specific reason. Surface it; suggest the obvious fix (permission, disk full, invalid name).

## Step 5 — Subcommand stubs

If the user asks for `list`, `status`, or `migrate` (the bulk operation, not the `--migrate` flag), the CLI prints `coming in a future Group`. Acknowledge: "Those subcommands are reserved namespace; not implemented yet. For now, `gstack-extend init --migrate <dir>` covers single-project backfill." `gstack-extend doctor telemetry` is implemented (a local telemetry fidelity report); project drift checks under `doctor` remain future work.

## Headless invocation

When invoked by another agent or in a non-interactive context, skip the AskUserQuestion gates. Default to:

```bash
"$_EXTEND_ROOT/bin/gstack-extend" init "<target>" --no-prompt
```

The `--no-prompt` flag makes the CLI fail loudly on any unresolvable input rather than waiting for stdin.

## Completion status

- **DONE** — exit 0, project onboarded, "Next 30 minutes" printed.
- **DONE_WITH_CONCERNS** — exit 1 from audit, files left in place. Surface the failing audit sections.
- **BLOCKED** — bin not found, registry corrupt, permission errors. State the blocker, suggest the fix.

<!-- SHARED:telemetry-finish -->
### Telemetry finish

Run when this invocation completes or deliberately pauses. Set `--outcome` to the actual result (`success`, `error`, `abort`, `blocked`, or `unknown`). Use `blocked` at a deliberate pause, where the run stops for a person and a later resume continues it. Telemetry is optional; see [docs/telemetry.md](https://github.com/kbitz/gstack-extend/blob/main/docs/telemetry.md). State, tier gating, and session wall-clock duration are handled by the binary; do not copy session values between calls.

```bash
_GE_CALL="$HOME/.gstack-extend/bin/telemetry-call"
if [ -f "$_GE_CALL" ] && [ -x "$_GE_CALL" ]; then "$_GE_CALL" finish --skill "extend:gstack-extend-init" --outcome unknown || true
elif [ "${GSTACK_EXTEND_TELEMETRY_DEBUG:-}" = "1" ]; then echo 'telemetry skipped: gstack-extend-telemetry unresolvable or stale. Fix: re-run ./setup. See docs/telemetry.md.' >&2; fi
true
```
<!-- /SHARED:telemetry-finish -->
