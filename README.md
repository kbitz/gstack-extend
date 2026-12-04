# gstack-extend

Extension skills for [gstack](https://github.com/garrytan/gstack): plan work,
implement it, review it, test it with a human, and ship it.

## Product direction

The repository is public, and the project is in public beta. [The project
spec](docs/SPEC.md) defines 1.0 as the maintainer's own real use: a dependable
complete skill workflow, run stage by stage by hand or launched by an
orchestrator, plus a published orchestration contract that says what a
workspace host or orchestrator must provide. No particular host or orchestrator
is required, and support claims cover only the combinations actually exercised.
Conductor is no longer supported. A public release is the planned next stage.
Quota-driven routing and unattended shipping remain later work. The
[roadmap](docs/ROADMAP.md) lists the required work;
[acceptance records](docs/PROGRESS.md#acceptance) distinguish pending proof from
shipped code. The [compatibility catalog](docs/compatibility.md) lists stable
interfaces, experimental exclusions, support conditions and recovery links.
Workspace hosts and agent harnesses are separate support axes.

## Skills

Each skill links to its full instructions. **Stable** skills are used and tested
regularly; **New** skills are still settling in; **Beta** skills need more field use.

| Skill | What it does | Status |
|-------|-------------|--------|
| [`/project-spec`](skills/project-spec.md) | Establishes users, MVP outcomes, audience limits and release policy for a new or existing project, then runs roadmap. | New |
| [`/roadmap`](skills/roadmap.md) | Admits work against the selected product target and produces an execution plan with visible outcomes and audits, where each Track names the Tracks that must land before it starts and Groups show which Tracks can run together. | Stable |
| [`/plan-track`](skills/plan-track.md) | Turns one approved card into a plan for `/implement` in a single session that works alone, with no review pipeline. Use upstream `/autoplan` for a card that needs the full review pipeline, or `/plan-track` for a small, well-specified card. | New |
| [`/implement`](skills/implement.md) | Executes an approved plan, checks completeness, runs targeted tests, and hands off for review. | Stable |
| [`/review-and-prep`](skills/review-and-prep.md) | Reviews the work, runs local checks and `/ship`'s pre-release gates, prepares a draft PR, and marks it ready after required testing and applicable Greptile review. | Stable |
| [`/pair-review`](skills/pair-review.md) | Guides manual testing of the checks that need your judgment or access, prepares each with the agent's evidence, verifies a fix itself before asking you to retest, and resumes across sessions. Works with web, native, and CLI projects. | Stable |
| [`/ship-and-land`](skills/ship-and-land.md) | Reuses verified preparation, runs remaining release checks, then merges and verifies deployment through gstack. | New |
| [`/docs-ship`](skills/docs-ship.md) | Takes a docs-only PR to the merge gate in one session: classifies it, checks scope, claims, rules, links and the tests that read the changed files, writes any bump the release policy asks for, and records a receipt. At `PASS` it asks whether to merge and merges only on your explicit answer; with no way to ask it stops with the merge command. | New |
| [`/full-review`](skills/full-review.md) | Reviews the codebase with three specialist agents, looks for implicit state machines, and turns approved findings into backlog items. | Stable |
| [`/gstack-extend-upgrade`](skills/gstack-extend-upgrade.md) | Checks for updates and upgrades the installed checkout. | Stable |
| [`/gstack-extend-init`](skills/gstack-extend-init.md) | Bootstraps project docs, registers the project, and audits the scaffold. | New |

## Installation

Requires [Git](https://git-scm.com/), [Bun](https://bun.sh/) 1.3.3 or newer (runtime and development floor; `--no-env-file` landed in 1.3.3 while earlier versions silently ignore it and still load `.env`), and Claude Code or
Codex. `setup`, `gstack-extend init`, and every Bun-backed launcher under `bin/` (`roadmap-audit`, `roadmap-id`, `roadmap-pack`, `roadmap-touches`, `roadmap-renumber`, `roadmap-gh`, `todo-file`, `layout-scaffold`, `merge-gate`, `outside-review`, `secret-dispositions`, `docs-ship`, `pregate-deps`, `full-review-state-machines`, `review-delegate`, `review-state` — and the experimental `gstack-extend-telemetry derive`, which runs it — and `upstream-check`) check for Bun 1.3.3+ before writing or executing and refuse with an actionable fix if it is missing or too old. Install
[gstack](https://github.com/garrytan/gstack#install--30-seconds) for the review,
shipping, and deployment workflows these skills build on.

```bash
git clone https://github.com/kbitz/gstack-extend.git ~/.claude/skills/gstack-extend
~/.claude/skills/gstack-extend/setup --host auto
```

`--host auto` detects agents. To select a supported agent explicitly, use
`--host claude` or `--host codex`. Without a host flag, setup installs for
Claude Code. See [Retired install hosts](docs/installation.md#retired-install-hosts)
for leftover Cursor or OpenCode copies.

`setup` installs the pinned `marked` runtime dependency in the checkout. If a
manual `git pull` leaves a planning command reporting `PREREQ_DEPS_MISSING`,
rerun `<checkout>/setup --host auto`. See [requirements and recovery](docs/installation.md#requirements).

Check that the start command can find the installed checkout:

```bash
~/.gstack-extend/bin/preamble plan-track --root
```

The output shows `EXTEND_ROOT:` and `_EXTEND_ROOT=` for the checkout. See
[Start command](docs/installation.md#start-command) for recovery and permission details.

Update with `/gstack-extend-upgrade`. A fresh skill start checks for updates
once it finds a verified checkout. A caller that launches skills without a
person sets `GSTACK_SESSION_KIND=spawned` to suppress upgrade prompts and automatic
upgrades. See [Update checks](docs/installation.md#update-checks). Uninstall with:

```bash
~/.claude/skills/gstack-extend/setup --host auto --uninstall
```

See [installation and troubleshooting](docs/installation.md) for host paths,
install ownership, and recovery steps.

## Typical workflow

Start with an approved plan (upstream `/autoplan`, or `/plan-track` for a
small, well-specified card), then use a fresh session for each handoff:

```text
/implement          # Build the plan and check completeness
/review-and-prep    # Review, test, prepare the PR
/ship-and-land      # Version, ship, merge, and verify deployment
```

A small, well-specified card can also start from `/plan-track`, which plans it in
one session with no review pipeline.

A docs-only PR, including the commit `/roadmap` or `/project-spec` leaves,
skips that path: run `/docs-ship`, which asks before merging and, with no way
to ask, stops with the merge command. See the
[docs-ship contract](docs/docs-ship.md) for what counts as docs-only.

If preparation pauses for manual testing, run `/pair-review`, then
`/review-and-prep resume`. Versioning and release notes happen during shipping.
The PR workflows require GitHub access through `gh`. `/review-and-prep` runs
Greptile at most once per PR when applicable, and asks you how to proceed
instead of blocking silently when that run fails, stalls, goes stale, or would
repeat when the PR is marked ready. The PR's receipt records the outcome. A
fix-scope question with one recommended, reversible option proceeds without
waiting; the receipt lists each such choice for your veto. For lighter
hand-launched reviews (one full cycle, then delta repair cycles), run
`~/.claude/skills/gstack-extend/bin/config set review_default light`. See
the linked skill instructions for setup and gates.

An optional, owner-written `.gstack/review-rules.md`, read from the base
branch, gives every review part repository rules alongside the approved plan's
accepted decisions; see
[settled decisions](docs/workflow-handoffs.md#settled-decisions-and-gstackreview-rulesmd).

Greptile's `labels` filter selects PRs; `autoReview` controls automatic events.
For a single explicitly requested review, use `"autoReview": []` while keeping
existing filters. If an approved repair starts from `.greptile.json`, the
workflow proposes renaming and amending it, preserving its settings. Existing
duplicate files are consolidated in the same approved change. Trigger checks
use the PR's source-branch configuration; a separate base-branch change is not
required.

`/review-and-prep` includes a `review-and-prep/v1` marker and reviewed snapshot
in its final prompt. Paste that prompt to run `/ship-and-land`; it trusts those
completed reviews across sessions/models after one receipt lookup and checks
subsequent changes.
The [stage-handoff contract](docs/workflow-handoffs.md) specifies each handoff and how a caller should treat it.

Both wrappers support [reviewed secret-scanner dispositions](docs/secret-dispositions.md):
user-approved, committed exact-line exceptions for MEDIUM false positives, with
the raw pregate failure retained. HIGH findings remain blocking.
Ordinary preparation also runs `/ship`'s pregate, coverage audit and documentation audit
on the head it hands off. For a code PR (not the prose-only profile) whose
prepared head is still the PR head, with an unmoved base and reusable full
pregate and test evidence, `/ship-and-land` can take a release-only path: it reuses
the fresh test evidence and those audits, writes only the version metadata,
CHANGELOG entry, project-required release-history entries for that version,
and PR receipt, then runs the tests that release metadata selects (the full suite
instead when `full-suite=final` is in force), and hands a finding that needs any
other change back to `/review-and-prep`. Acceptance entries inform the version
decision. A pregate narrowed after an accepted external pass leaves a preflight
record, so shipping takes its `FULL` path and runs its own test gate; see
[Grammar H-F](docs/workflow-handoffs.md#grammar-h-f-external-gate).
`/ship-and-land --no-land` stops at the merge gate and
ends by asking whether to land: it names the head and what landing would ask
you to accept, such as no CI, and gives the command that starts the landing run,
which asks for merge approval itself. With a blocker, it names the repair instead.
Prose-only docs use one repo fact-check, the documentation audit and plan/scope
checks, with or without preparation.
Both code and docs use severity filtering and delta rechecks; code specialists
and Red Team run in parallel when needed. Use `/ship-and-land --reviewed` to
explicitly accept prior code review and coverage audit outside a marked
preparation handoff. Test runs, QA probes, CI, required manual testing and merge
approval retain their own gates.

If the target base moves after your prepared PR is marked ready, open a fresh
session in the same checkout and send `Run /review-and-prep refresh` followed by
`Cause: base_moved` on its own line. With a verified receipt and an eligible
delta, refresh reruns the final gate and hands the remaining coverage and
documentation audits to `/ship-and-land`. If refresh escalates, run ordinary
`/review-and-prep` on the same draft PR. See the
[base-move refresh contract](docs/workflow-handoffs.md#grammar-h-g-base-move-refresh).

Use `/project-spec` once at inception or to organize an existing project, and
again when deliberately changing its goals. It produces `docs/SPEC.md` and
finishes through `/roadmap`. Routine `/roadmap` runs use that spec to select work
for the intended users, preserving deferred items with revisit triggers. Each
Track states its outcome and acceptance, and its `_blocked-by:` line names the
Tracks that must land before it starts; Groups only show which Tracks can run
together and summarize what their batch delivers. `/full-review` remains the periodic codebase review.

Adoption consolidates existing intent into one current spec, retires replaced
plans/specs with explicit superseded notices, and updates active references.
Historical links preserve decision rationale without feeding old scope back
into routine planning; current implementation contracts and evidence retain
their declared roles.

The spec distinguishes MVP-1 (personal use), MVP-2 (a small supported alpha
group), public-beta and public-release, with private-only as an independent
audience policy. Projects choose their own version checkpoints before
public-beta; strict SemVer starts at public-beta by default. Stage acceptance
lives in progress records, not in the version number. `docs/SPEC.md` counts as
the product spec only when it carries the template's `## Authority` section, so
an existing file of another kind at that path keeps its meaning. See the
[project-spec workflow](skills/project-spec.md) for the spec format, adoption
path, local/issue backlog options and consumer-instruction block.

## Command-line tools

Setup exposes `gstack-extend` through `~/.local/bin` when available. If it is not
on your PATH, use `~/.claude/skills/gstack-extend/bin/gstack-extend` directly.

- **Project setup:** `gstack-extend init /path/to/project --dry-run` previews the
  scaffold; `--migrate` fills missing files in an existing project. Writes require
  `jq`. See [`/gstack-extend-init`](skills/gstack-extend-init.md) and `gstack-extend init --help`.
- **TODO intake:** Run `<checkout>/bin/todo-file --help` for the command that files
  individual backlog records with a work-item ID and filer provenance.
  See the [intake CLI contract](docs/source-tag-contract.md#cli-bintodo-file).
- **Quota ledger (experimental):** `gstack-extend quota status --refresh` checks
  remaining vendor capacity; `gstack-extend doctor quota` diagnoses adapters.
  Only explicit quota commands sample vendors. [Quick start and JSON contract](docs/quota-ledger.md).
- **Telemetry:** `gstack-extend doctor telemetry` checks local skill-run records;
  `gstack-extend-telemetry report [--json] [--by-host] [--state-dir DIR]...` summarizes them by
  [run mode](docs/telemetry.md#run-mode-report) (user-directed or orchestrated),
  per host with `--by-host`, and reads state directories synced from other
  machines with repeated `--state-dir` (an absolute path).
  Optional usage telemetry follows gstack's settings; local execution provenance
  is on by default and never uploaded. `/review-and-prep` and `/ship-and-land`
  also keep optional local [workflow metrics](docs/telemetry.md#workflow-metrics)
  under the same provenance switch. [Configuration and data contracts](docs/telemetry.md).
  Claude Code outside calls use [bounded prompts and local parse recovery](docs/outside-review.md),
  with per-section byte counts and reported cache usage. Savings remain unmeasured
  until the first real review after release.
- **Merge gate (shadow-only):** `~/.claude/skills/gstack-extend/bin/merge-gate check --base <ref>`
  reports whether a change would merge, and why. It never merges, pushes, or updates
  refs, and it is not on PATH. [Usage and verdict contract](docs/merge-gate.md).
- **Python dependency maps:** `~/.claude/skills/gstack-extend/bin/pregate-deps --check`
  checks `.gstack/pregate.json` against Python imports under `src/` (repeat
  `--root DIR` for other source roots). Run without `--check` to write the map;
  removals require `--prune`. [Usage, ownership, and limits](docs/pregate-deps.md).
- **Plan backends (New/Beta, read-only):** projects default to `files` mode.
  `~/.claude/skills/gstack-extend/bin/roadmap-gh <pull|plan|doctor|backend>` inspects
  GitHub Issues and Project v2 fields read-only via `gh` (and prints the
  configured backend locally with `backend`) without changing
  files-mode behavior or mutating the repository. [Plan backends](docs/plan-backends.md).

## Development

Development and tests need Bun 1.3.3 or newer (`engines.bun` in `package.json`).
Install the pinned runtime and development dependencies once per checkout before
running tests.

```bash
bun install --frozen-lockfile   # Once per checkout; never changes bun.lock
bun run test        # Select tests from the committed diff against the base branch
TOUCHFILES_INCLUDE_UNCOMMITTED=1 bun run test   # Also select from staged, unstaged and untracked changes
bun run test:full   # Run all tests, including checks for uncommitted changes
```

On a fresh checkout, `scripts/full-suite.sh` runs the install and then every
test (`EVALS_ALL=1 bun run test`) in one command, exiting with the suite's
status.

`bun run test` prints which test files it ran and skipped, and why. A run of
every file prints that reason once. Editing one
skill runs that skill's tests plus the shared skill rules. A release-only diff
(`VERSION`, `CHANGELOG.md`, and the `version` field of `package.json`) selects
six suites covering release metadata, telemetry, Bun prerequisites, setup and
upgrades. Any other `package.json` change still runs everything.
See the [skill-edit selection measurements](docs/acceptance/skill-test-selection.md)
for the before/after file lists, timings, and limits.

Setup and upgrade tests install packages in temporary checkouts from an isolated
cache seeded from this checkout. If Bun reports a missing `ajv` or `marked`
package in your checkout, run `bun install --frozen-lockfile` there.
[`CLAUDE.md`](CLAUDE.md) covers test selection, fixtures, and skill conventions,
and [the skill core-versus-reference rule](docs/skill-references.md) governs
when conditional skill text lives in `skills/references/` and how size budgets
and digests are maintained.
[`VERSION`](VERSION) is the version source of truth. Starting with the first
release cut from a base containing this policy, gstack-extend uses SemVer core
`MAJOR.MINOR.PATCH`, without prefixes or suffixes. The first cutover is a 0.x
MINOR with disclosure and migration guidance; historical four-part tags and
records stay intact. Consumer projects retain their own schemes and init defaults.
See the [release policy](docs/SPEC.md#release-policy),
[cutover procedure](CLAUDE.md#versioning), and
[qualification evidence](docs/acceptance/release-compatibility.md).
[Stage-runs schema v4](docs/telemetry.md#versions) is one example of the
versioned provenance schemas in SPEC's [Stable surfaces](docs/SPEC.md#release-policy);
the [compatibility catalog](docs/compatibility.md) lists the full set of surfaces.
O5 acceptance remains pending in the [acceptance records](docs/PROGRESS.md#acceptance).
Release history is in [CHANGELOG.md](CHANGELOG.md); planned work is in
[docs/ROADMAP.md](docs/ROADMAP.md).

## Acknowledgments

Built by [@kbitz](https://github.com/kbitz) with [Claude Code](https://claude.com/claude-code)
(Anthropic), [Codex](https://openai.com/codex/) (OpenAI), and [Grok](https://x.ai/grok)
(xAI, via [Cursor](https://cursor.com/)).

## License

[MIT](LICENSE)
