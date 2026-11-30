# Skill telemetry

Skill authors: [Author quickstart](#author-quickstart).
Operators: [Diagnose and interpret](#diagnose-and-interpret).
Consumers validating stage-runs rows: [Schema validation](#schema-validation).
Consumers joining the files: [Join contract](#join-contract).
Anyone checking claims: [Evidence](#evidence).
Step/pass timing for `/review-and-prep` and `/ship-and-land`:
[Workflow metrics](#workflow-metrics); their reviewer subagent join keys:
[Reviewer join file](#reviewer-join-file); their finish-captured token usage:
[Run token usage](#workflow-metrics-usage).

All eleven installed skills carry optional start and finish calls. They record local
frequency, session wall-clock duration, and reported outcome, and finish records
which harness, model, and effort level ran the skill (see
[Execution provenance](#execution-provenance)). They do not measure token spend or
output quality (for `/review-and-prep` and `/ship-and-land`, finish records run
token usage in the bound step ledger; see [Run token usage](#workflow-metrics-usage)). Python 3.9+ provides JSON escaping and state handling; missing
Python skips telemetry without failing the skill, and missing gstack skips only the
skill-usage rows.

## Three datasets

- **skill-usage.jsonl** contains local, model-invoked skill telemetry. A
  `skill_start` row means a start ran with gstack's tier on. A `skill_run` row
  records a completion append; it does not prove the wrapper saw a successful return. A
  missing row is not evidence that a run did not happen.
- **stage-runs/\<host>.jsonl** (plus historical **stage-runs.jsonl**) contains a local
  provenance row when a finish or [review-state derive](#review-state-derive) ran
  with provenance on and the append succeeded. It
  answers which harness, model, and effort level the producer recorded, whether the
  run was user-directed or orchestrated, optional hand-run usability signals, and
  where each value came from, in the published [schema](stage-runs.schema.json) any
  caller can validate and join. One row is one successful append, not proof of one
  independent run.
- **Transcript-derived counts from other tools** count transcript tool-use records
  whose name is Skill, potentially gathered across machines. Instrumenting these skills does
  not change those counts. Fleet totals cannot be the denominator of a local
  telemetry ratio.
- A fourth, local-only companion: **workflow-metrics ledgers** (one file per
  invocation under `analytics/workflow-metrics/`) hold optional step/pass
  events for `/review-and-prep` and `/ship-and-land` only, and their finishes
  record run usage in the step ledger when a run is bound. They are never
  uploaded, never joined for you, and never change what the three datasets
  above record. See [Workflow metrics](#workflow-metrics).

Parse JSONL as JSON, never with grep: compact and spaced serialization are equally
valid. Pairing gstack-extend's own stage-runs rows with skill-usage uses
`(skill, session_id)`. Rows other callers write, and the quota ledger, join
stage-runs by `session_id` alone. Historical planning counts are in
[Evidence](#evidence).
Compare starts and finishes on the same machine and time window; fleet
invocation totals alone do not establish local pairing.

## Configuration and storage

~~~sh
gstack-config get telemetry
gstack-config set telemetry off
~~~

The off tier (also missing, unreadable, or invalid config) produces no new
skill-usage rows. Anonymous and community tiers enable them, and also let
gstack-telemetry-sync upload the file. Enabling is an explicit choice:
gstack-config set telemetry community. Provenance rows have their own switch; with
both off, start and finish write nothing, not even a handoff.

The sink follows the selected **gstack-telemetry-log**. Loggers using the shared
`gstack-state-root.sh` resolver (observed in gstack 1.91.11.0) select
GSTACK_STATE_ROOT → GSTACK_HOME → GSTACK_STATE_DIR → CLAUDE_PLUGIN_DATA
(only when CLAUDE_PLUGIN_ROOT contains `gstack`, ignoring case) → $HOME/.gstack.
Start, finish's private-file preflight, and the doctor ask that exact colocated
resolver, then use analytics/skill-usage.jsonl. Relative overrides and embedded
CR/LF characters follow upstream unchanged. An unavailable or failing resolver
skips usage writes and makes the doctor report unavailable; local provenance
can still record, without inventing a completion for an unwritten start.
An existing start keeps its handoff so finish can retry; a late resolver failure
also preserves the provenance acknowledgement, preventing a duplicate on retry.

Older loggers keep their GSTACK_STATE_DIR → $HOME/.gstack sink behavior.
Their **gstack-config** lookup is GSTACK_STATE_ROOT → GSTACK_HOME →
GSTACK_STATE_DIR → $HOME/.gstack, so setting only GSTACK_HOME changes config
lookup for those releases. With the shared resolver, upstream config selects
the most restrictive telemetry tier across the selected root and $HOME/.gstack;
an `off` in either keeps usage off. Tier selection stays upstream's responsibility.
Where the run and handoff files go, and what `GSTACK_HOME` moves, is in the
[stage handoff contract](workflow-handoffs.md#state-root).
Tests isolate HOME and overrides, copy the optional resolver, and omit the
network sync helper so they never upload fixture rows or write to the user sink.

### gstack helper lookup

`gstack-telemetry-log` and `gstack-config` share one candidate list. The doctor
prints that list when a helper is missing. First match wins, and two candidates
that name the same directory are listed once:

1. Absolute PATH entries, displayed as the token `PATH (absolute entries)` and never expanded.
2. `$GSTACK_DIR/bin`, only when `GSTACK_DIR` is absolute. PATH outranks it. `GSTACK_DIR` is a fallback location for a non-standard layout, not an override.
3. `$CLAUDE_CONFIG_DIR/skills/gstack/bin`, only when `CLAUDE_CONFIG_DIR` is set and absolute.
4. `~/.claude/skills/gstack/bin`.
5. `$CODEX_HOME/skills/gstack/bin`, only when `CODEX_HOME` is set and absolute. gstack's own setup installs there when `CODEX_HOME` is set.
6. `~/.codex/skills/gstack/bin`, always. A relative or empty `CODEX_HOME` drops only its own candidate.

The former default lookup under `~/.cursor/skills/gstack/bin` and
`~/.config/opencode/skills/gstack/bin` is retired. Use an absolute `GSTACK_DIR`
for a custom layout.

Every candidate is home-anchored or an absolute `GSTACK_DIR`, `CLAUDE_CONFIG_DIR`,
or `CODEX_HOME`. Nothing cwd-relative or repository-local is probed. gstack's
Factory and Kiro roots are excluded, as are repository-local `.agents` and
`.cursor` roots. `GSTACK_DIR`, `CLAUDE_CONFIG_DIR`, and `CODEX_HOME` carry the
same trust as an absolute PATH entry: the path must be absolute, and an absolute
path that points into a repository is still accepted. A relative value is ignored.

When either helper does not resolve, debug output and `gstack-extend doctor telemetry`
share the substring `gstack helper unresolvable:`, name only the missing helper(s),
and list the searched locations as JSON-quoted paths (PATH remains the display token).
The doctor warning then says either `provenance
rows still record` or `provenance is off, so nothing records`, and ends with the
install fix (`./setup --host <host>` in the gstack checkout, or set `GSTACK_DIR`),
then `rerun gstack-extend doctor telemetry`, then `See docs/telemetry.md`. JSON
adds `gstack_logger` and `gstack_config`, each a resolved path or null. Such a
machine writes no skill-usage rows. With provenance on, stage-runs still records.

When `GSTACK_DIR` is unset, finish runs the logger with `GSTACK_DIR` set to the
real checkout containing that logger (its resolved path, two directories up), so
a helper under a host runtime root still reports gstack's real version. An
explicit `GSTACK_DIR` is passed through unchanged.

Activation directly appends a JSON-escaped v1 skill_start row. Completion delegates
to gstack-telemetry-log with --source gstack-extend and **--no-sweep**. Upstream
still owns its richer completion schema and tier-dependent sync. Start never
invokes a sweeper. Neither path creates a .pending-* marker or finalizes other
sessions. This repairs the old wrapper's missing --no-sweep defect. The flag needs
gstack 1.80.0.0 or newer: an older logger ignores it and still finalizes other
sessions' markers, so finish checks that the logger mentions the flag and, if it
does not, writes nothing, keeps the handoff, and (in debug mode) says to upgrade
gstack. Start never invokes the logger, so an old logger does not affect it. Start
rows are ordinary rows in gstack's shared sink, which gstack's own dashboards
(`gstack-analytics`, `/retro`) do not know about, so they may count a start as a
run; the old activation rows behaved the same way. Those dashboards also count each
paused segment's `skill_run` (outcome `blocked`) as a run that did not succeed, so
paused runs lower their success rate.

Routing activation through the logger would put background network sync on the
skill-start critical path, a cost identified in the earlier design. Direct
activation avoids that cost and supplies proper escaping instead of upstream's
stripping escaper. Repository names containing quotes, backslashes, newlines, or
Unicode are escaped, never rejected. Only the controlled skill argument is
validated against ^extend:[a-z0-9-]+$.

Start atomically writes one handoff per invocation to GSTACK_EXTEND_STATE_DIR (default
$HOME/.gstack-extend; a relative `GSTACK_EXTEND_STATE_DIR` is ignored), under
telemetry/<hash>/<sha256 of session_id>.json. The hash includes repository root plus skill,
so one root+skill has one directory and each start adds a file: a second start never
replaces the first. The handoff stores `skill` (the `extend:<name>` argument), `root`
(the git toplevel, otherwise cwd — the same string that enters the hash), `harness`, and
`seq` (an arrival stamp that orders starts sharing a second; never a duration or an
age), beside `session_id`, `start`, and `usage`, plus `work_item` when the launcher set
one ([Work item and launcher quick-start](#work-item-and-launcher-quick-start)). `harness` is a session-fingerprint hash, not a harness name:
the SHA-256 hex digest of the compact JSON list of `[name, value]` pairs, sorted
by name, for each marker whose value passes `valid_session`. The markers are
`CLAUDE_CODE_SESSION_ID`, `CODEX_THREAD_ID`,
`GROK_SESSION_ID`, `MUSE_SESSION_ID`, and `ANTIGRAVITY_CONVERSATION_ID` (the same session-marker gate `detect()` uses). Names
are hashed with the values, so equal IDs from different harnesses do not collide.
No valid marker stores null. Debug mode names the markers that contributed and
never prints their values.

**Upgrade during an open stage.** The Grok change added valid `GROK_SESSION_ID`
to the fingerprint without requiring `GROK_AGENT=1`, the Muse change added valid
`MUSE_SESSION_ID`, and the Antigravity change adds valid
`ANTIGRAVITY_CONVERSATION_ID` without requiring `ANTIGRAVITY_AGENT=1`. A
non-resumable stage started with only the newly added harness marker before the
upgrade has a null fingerprint and can still pair within the 24-hour bound
(`ADOPTION_BOUND_S`). If another harness marker was already part of the start
fingerprint, adding a marker across the upgrade changes that fingerprint. An
implicit finish for a non-resumable stage then refuses the handoff as belonging
to another session. Finish open stages before upgrading or pass the stage's
original telemetry session ID to `--session-id` at finish. Existing rows retain
their original values.

A valid explicit `--session-id` keeps its previous behavior and is never
age-bounded. An explicit `--start` alone does not bypass adoption. With a valid
explicit `--session-id`, an explicit `--start` still supplies the time, and a
handoff whose `session_id` matches may supply `start` when `--start` is omitted.
A flag followed directly by another flag (a missing value) skips the call; a value
that merely starts with -- is accepted. Without valid state, finish writes nothing.
A finish that wrote every enabled output consumes only its matching handoff and
leaves a completion marker ([Collision limit](#collision-limit)). The handoff records
each output as its write is acknowledged, so a retry after a partial failure or a
crash skips those outputs. A logger run that timed out, exited nonzero, or failed
after it may have started is recorded as uncertain: the retry checks the skill-usage
sink for that session's `skill_run` before it delegates again. An explicit retry with
the original ids after the run completed writes nothing until its marker ages out (the
remaining bounds are in the [Join contract](#join-contract)). A start whose
skill-usage append fails still saves that handoff when provenance is on, and
finish records the provenance row without sending a skill-usage completion for
the start that never landed.
State is separate from gstack analytics. There is no sweep or crash
detection, no historical backfill, and no inferred failure. The age rule is
[Handoff adoption](#handoff-adoption).

### Collision limit

Each invocation keeps its own handoff and its own completion record, so concurrent
starts of one skill in one checkout no longer overwrite each other. **The guarantee
is bounded.** Attribution is exact whenever pairing is unambiguous: an explicit
`--session-id` finish, a single adoptable handoff, or several handoffs that the
fingerprint rule narrows to one. Among indistinguishable open starts (same class, same
or unknown fingerprint) a start-less finish pairs deterministically: oldest first,
except that resumable starts pair newest first (exact fingerprint matches first).
An outcome can land on the wrong start when finishes arrive in a different order from
their class's pairing order. The skill call shapes carry no identity
that could do better, so this limit is documented and test-locked, not repaired, and
no planned change gives them one: the residual is unowned until one does. Resumable
skills adopt across sessions by design, so a finish in another known session can still
adopt a resumable start. Repeated explicit finishes are duplicate-free, within the
bounds below.

How a start-less finish picks among open handoffs: the first class below that has an
adoptable handoff wins, and the debug line names that reason.

| Order | Class | Within the class | Debug reason |
|---|---|---|---|
| 1 | Resumable skill, fingerprints equal (both known) | newest start first | `resumable (exact)` |
| 2 | Resumable skill, any other fingerprint (unknown, or a different known session) | newest start first | `resumable (newest)` |
| 3 | Non-resumable skill, fingerprints equal (both known) | oldest start first | `exact fingerprint` |
| 4 | Non-resumable skill, either fingerprint unknown, at most 86400 seconds old | oldest start first | `unknown fingerprint` |

Two missing fingerprints are unknown, never equal. A resumable finish takes the newest
start in its class because each resume starts its own segment, so the newest open start
is the current segment. An older open start may be an interrupted segment, a lost pause
finish or a pause recorded by an older release, and must not capture the current
segment's finish. "Oldest" and "newest" are the saved
`seq`, so starts in the same second still pair in the order they began. When nothing is
adoptable the finish is refused and the refusal is recorded on the newest handoff with a
valid `start`; a handoff without one is never adopted and never takes the record. Debug
mode prints `adopted handoff session=<id> pairing=<reason> candidates=<n> handoff=<path>`
and never a harness marker value.

**Repeated finishes.** A finish that wrote every output that was owed writes a
completion marker at `telemetry-completed/<hash>/<sha256 of session_id>.json` (the same
directory shape as handoffs, mode 0600), then removes its handoff. An explicit finish
(`--session-id`) checks that marker first, with or without a handoff and even when the
state lock cannot be taken. A marker for this session, skill and root makes it a no-op
for every output, including one enabled only after the first finish (debug mode says so).
A marker that is damaged or describes another run is ignored, so it can never suppress a
row. Start-less finishes never read markers: a repeated start-less finish adopts the next
open start or writes nothing. To re-run an explicit finish on purpose, delete that
session's marker file.

| Record | Kept | Removed |
|---|---|---|
| Open handoff | until a finish consumes it | never automatically; a refused handoff stays, and an explicit finish can use it at any age |
| Adoption window (start-less, non-resumable, unknown fingerprint) | 86400 seconds from `start` | nothing is removed; the handoff is refused, not deleted |
| Completion marker | at least 30 days from `completed_at` (the file's mtime when that is missing, invalid or in the future); only files with mtime at least 29 days old are examined, so copying or touching a marker can extend retention | by the next start for the same root+skill that takes the lock and finds it eligible; other roots' markers are never touched |

Retries are duplicate-free in two separate ways. A retry of the same handoff is
duplicate-free through its `done` list for as long as the handoff exists. An explicit
retry after the run completed is duplicate-free until the next same-key start prunes the
marker after 30 days; after that it writes again, and that is the documented bound.
An explicit session id identifies one run: use a fresh id for a new run. Reusing
an id after completion is a retry even with a different `--start` or legacy
`--duration`. This changes the older behavior that appended on every explicit finish.

**Lock stall.** A finish holds the root+skill lock for its whole run, so a second finish
for the same root+skill waits for all lock holders ahead of it. Each holder may run
the logger (15-second timeout), scan the sink and collect provenance; the lock wait
itself has no timeout. That serialization is intended. Telemetry still never fails a skill.

**Unconfirmed logger runs.** A logger run that timed out, exited nonzero, or failed after
it may have started is uncertain: the handoff keeps `usage_uncertain`, and the retry looks
for this session's `skill_run` in the last 8 MiB of the skill-usage sink before it
delegates again. Found: nothing more is written. Not found: it delegates. A sink that
cannot be read safely (a link, a FIFO, an extra hard link, a failing state-root resolver)
holds: nothing is delegated, the flag stays, and a debug line names the fix. A failure
before the logger ran (missing flag support, sink checks, exec) is not uncertain.

**Bounds that remain.** Each can produce a wrong pairing or a duplicate row:

- Finishes arriving in a different order from their class's pairing order among equal starts (above).
- In the resumable classes, which pair newest first, a newer open start of the same skill
  and harness session takes the next start-less finish: a status-only invocation that
  skipped its own finish, or a mid-run re-invocation such as `/pair-review done`. The
  earlier start then stays open as a deferred finish, and the row carries the newer
  start's `session_id` and a shorter duration. The reverse holds too: a status finish
  whose own start never ran takes the live run's handoff, and the run's own finish then
  writes nothing.
- An abandoned start in an oldest-first class can take the next run's finish;
  later serial runs can stay one start behind until that unmatched handoff is resolved.
- A completed handoff retained after marker-write or cleanup failure still participates
  in pairing. It can take a later start-less finish, skipping outputs recorded in `done`.
  An output enabled after the first finish can still be written using the later finish's
  outcome. A persistent failure can keep taking finishes in that class. Repair the state
  directory and retry the retained run with its explicit ids before finishing later runs.
- An explicit retry after its marker was pruned (30 days).
- A `skill_run` outside the last 8 MiB of the sink, written by upstream's background
  sync after the scan, or rotated away. For an oversized sink the first tail fragment
  is always discarded, even if the seek happens to land on a line boundary.
  The scan matches only `skill_run` rows; a swept
  pending start (upstream turns `.pending-*` files into `skill_run` rows with outcome
  `unknown`) carrying the same session id can satisfy it falsely.
- A crash between an effect (the append, or the logger returning) and the save that
  records it.
- An explicit finish with no readable handoff cannot remember partial progress or a failed
  completion-marker write. If either occurs, a retry can duplicate provenance and
  rerun the logger, even when every output already landed. As before, malformed or
  unreadable handoffs count as absent for explicit recovery; after repair, a retained
  handoff can be adopted again by a start-less finish. Repair state before retrying.
- After lock acquisition fails, an explicit finish can still delegate usage without
  saving progress or a new marker. A later retry can duplicate that completion.
- The scan relies on upstream writing `session_id` on `skill_run` rows. If it stops, an
  uncertain retry degrades to a possible duplicate.

**If you need exactness today:** finish with explicit `--session-id` and `--start` from the
`GE_TELEMETRY:` line or keep one open start per root+skill. With several indistinguishable
starts, start-order finishes are exact only in the oldest-first classes; resumable
starts require reverse start order.
Explicit `--session-id` and `--start` together also remain the escape hatch when no
handoff exists. Different checkouts have different roots and separate stores. A finish
never reads another root's handoffs. Handoffs are local. A resume in another checkout or
on another machine runs its own start and records through its own segment, so the paused
segment's `blocked` row and the resumed segment's row each pair inside their own root.

### Handoff adoption

A start-less finish reads only its own root+skill handoffs: the per-invocation files
plus any legacy single-slot file. It judges each one by the rule below, then pairs among
the adoptable ones in the order under [Collision limit](#collision-limit). The rule
applies when the finish has no valid explicit `--session-id`, including a legacy
`--duration` finish and a handoff a previous finish already attempted (`done` or `row`).
Only files named by the hash of their own `session_id` count; a copy under another name,
an unparseable file, or a temp file is not a handoff and never blocks one that is.
Evaluating it never
raises: a missing, empty, or non-string `harness` counts as an unknown fingerprint, and a
non-integer `start` counts as invalid. `start` is checked first. Bools, negatives, floats, and
non-numeric strings are invalid. A numeric string and a JSON integer are valid.
An invalid or missing `start` keeps the older debug line, `missing or malformed
start/session state`, with no reason and no `root=`.

The 24-hour bound is 86400 seconds, inclusive. A future `start` counts as age 0.
The bound matches the ceiling upstream uses when it nulls `duration_s`.

| Skill class | Fingerprint | Age | Result | Debug reason | Fix |
|---|---|---|---|---|---|
| No handoff for this root+skill |  |  | write nothing | `no handoff for this repository root` | Start never ran in this root, the handoff was already consumed, or start ran in another root. Finish from the repository root where start ran, or pass `--session-id` and `--start` from the `GE_TELEMETRY: session=… start=…` line |
| Any |  | `start` missing or invalid | write nothing; older message, no reason |  | Run start again, or pass both flags |
| Resumable: `pair-review`, `review-and-prep`, `full-review` | any | any, once `start` is valid | adopt |  |  |
| Non-resumable | both non-null and equal | any | adopt |  |  |
| Non-resumable | both non-null and different | any | refuse; the handoff stays | `handoff from another session` | Finish in the harness session that ran start, or pass both flags from the `GE_TELEMETRY` line |
| Non-resumable | either value null | at most 86400 seconds | adopt |  |  |
| Non-resumable | either value null | older than 86400 seconds | refuse; the handoff stays | `handoff too old`, with age and bound | Run start again for a new run, or pass both flags from the `GE_TELEMETRY` line |

A refused handoff keeps every existing key and gains `refusals`, a list of at most
10 `{reason, at}` entries. The oldest entry is dropped first. `reason` is
`handoff from another session` or `handoff too old`.

Outcomes of a start-less finish, exhaustively: no handoff file at either location is
`no handoff for this repository root`; files exist but none parses with a valid session
id keeps the older malformed line (no reason, no `root=`) and the files; handoffs exist
but none has a valid `start` takes that same malformed path with no refusal recorded;
valid-start handoffs exist but none is adoptable is the refusal above, recorded on the
newest one. A file or link where the per-root directory belongs gets its own line,
`handoff store is not a readable directory`.

A finish that adopts nothing prints exactly one debug line. Other debug lines,
such as `gstack helper unresolvable:`, may precede it. `root=` and `handoff=` are
JSON-quoted, so a newline in the path stays on one line:

~~~
telemetry skipped: missing or malformed start/session state (handoff from another session; candidates=2; root="/path/to/repo"; handoff="/Users/me/.gstack-extend/telemetry/<hash>/<sha256>.json"). Fix: finish in the harness session that ran start, or pass --session-id and --start from the GE_TELEMETRY: session=… start=… line. See docs/telemetry.md.
~~~

**Known limits.** A cross-root finish writes nothing unless it passes explicit
`--session-id` and `--start`. It never reads another root's handoff. A same-skill
handoff already in the destination root is judged by the rule above. Inside one
harness session, a start-less non-resumable finish adopts that session's open
start in the same root at any age. A subagent with the same valid markers and
values as its parent counts as the same session. A finish inside a nested harness (`codex exec`
launched from Claude Code) carries an extra marker and counts as another session,
so a non-resumable finish there is refused. Resumable adoption stays unbounded,
so a start-less finish can adopt an abandoned resumable start. That is the fallback:
a resumable skill documents `/<name> resume`, each deliberate pause finishes `blocked`
and each resume runs start, so the normal pairing is one start to one finish per segment.
Revisit the fallback when the doctor coverage report shows resumable pause durations. An unknown-fingerprint
adoption within 24 hours can still belong to another run, so a successful join is
not proof of attribution. A start-less finish of a non-resumable skill from another
harness session is refused; a resume that runs its own start, as every skill's start
block says, pairs with that start for any skill. Unbounded cross-session adoption of
an existing handoff stays specific to the resumable skills. Observed on 2026-09-29 with Claude Code 2.1.284: `CLAUDE_CODE_SESSION_ID`
stayed constant across real CLI user turns and a `claude --resume`. Two start/finish
runs paired, including a finish after resume; debug named only that marker. The
check used isolated telemetry storage and real logger/config copies with network
sync omitted. Compaction and a Conductor chat continuation were not exercised.
Within-run marker stability in Codex, Grok, and Muse has not been verified by
this real-harness check; their automated tests use simulated markers.
The marker stays in the fingerprint.

**Upgrading existing handoffs.** Handoffs written before the adoption rule have no
`skill`, `root`, or `harness`. A start-less finish of a non-resumable skill adopts
one only within 24 hours. Resumable skills are unaffected. To finish an older
non-resumable run, pass the original wrapper-issued session id and start epoch from
that run's `GE_TELEMETRY: session=… start=…` line. Those values are not harness markers
such as `CODEX_THREAD_ID`. When upgrading from an older build that included
`CURSOR_CONVERSATION_ID` in a pending run's fingerprint, finish the run before
upgrading or pass its original `--session-id` and `--start` when finishing
after the upgrade. A handoff written before per-invocation files sits at
telemetry/<hash>.json. It is still read as a candidate (the pre-rule shape included), a
finish that consumes it removes it, and a new start never writes it or replaces it.
Reading it has no sunset. On downgrade, an older copy sees none of the per-invocation
handoffs and resumes slot behavior over the legacy file only. A new start no longer
replaces an open one, but pass the original ids anyway: a start-less finish pairs by the
order above, not by which run you mean.

If you previously disabled provenance with a relative `GSTACK_EXTEND_STATE_DIR`,
that old config is no longer read by telemetry. After upgrading, rerun
`"$HOME/.claude/skills/gstack-extend/bin/config" set provenance false` with the same
environment, or use an absolute state-directory override for both commands.

~~~sh
gstack-extend-telemetry finish --skill "extend:roadmap" \
  --session-id extend-ORIGINAL --start ORIGINAL_EPOCH --outcome success
~~~

### Work item and launcher quick-start

A launcher that starts one agent per task can key every row to its task with one
environment variable and no change to any skill. Set it before the harness starts:

~~~sh
export GSTACK_EXTEND_WORK_ITEM="issue-1234"   # 1 to 200 printable characters
~~~

Start saves the value in that run's handoff and prints it, JSON-quoted, on the
`GE_TELEMETRY:` line it already prints. Without a value, or if saving the handoff
fails, the line has only the session and start fields:

~~~text
GE_TELEMETRY: session=extend-0a1b2c3d-0000-4000-8000-000000000001 start=1790000000 work_item="issue-1234"
~~~

When the state directory or per-key lock cannot be created or locked (`state-unwritable`), start instead prints one unavailable line on stdout and exits 0 without minting a session:

~~~text
GE_TELEMETRY: unavailable reason=state-unwritable dir="/Users/me/.gstack-extend" error=EACCES
~~~

When saving the handoff fails after the session id is minted (`handoff-unwritable`), start prints the `GE_TELEMETRY: session=… start=…` line first (without `work_item`), followed on the next line by:

~~~text
GE_TELEMETRY: unavailable reason=handoff-unwritable dir="/Users/me/.gstack-extend/telemetry/<hash>" error=ENOTDIR
~~~

Neither unavailable line matches the `GE_TELEMETRY: session=(\S+) start=(\d+)…` recovery regex below.

Finish puts the value in the stage-runs row, also when it runs in a later session or
with explicit ids (the handoff carries it). The identifying fields of that row:

~~~text
{"stage":"roadmap","session_id":"extend-0a1b2c3d-0000-4000-8000-000000000001","work_item":"issue-1234",...}
~~~

Join the launcher's key to its rows (the second argument is the default analytics directory or a single stage-runs file):

~~~sh
python3 -c 'import json, os, sys
from pathlib import Path
base = Path(sys.argv[2])
files = [base] if base.is_file() else [p for p in [base / "stage-runs.jsonl"] + sorted((base / "stage-runs").glob("*.jsonl")) if p.is_file() and not p.is_symlink()]
for path in files:
    for line in open(path, "rb"):
        try:
            row = json.loads(line)
        except (ValueError, RecursionError):
            continue
        if isinstance(row, dict) and row.get("work_item") == sys.argv[1]:
            print(row.get("stage"), row.get("session_id"), row.get("outcome"), row.get("started_at"))' \
  "issue-1234" "$HOME/.gstack-extend/analytics"
~~~

To finish a run by hand, take the values from its `GE_TELEMETRY:` line. `work_item`
is a JSON string, so read it with a JSON reader, not by splitting on spaces or quotes:

~~~sh
python3 -c 'import json, re, sys
match = re.fullmatch(r"GE_TELEMETRY: session=(\S+) start=(\d+)(?: work_item=(.+))?", sys.argv[1].rstrip("\n"))
if match is None:
    sys.exit("Expected a GE_TELEMETRY line from start")
try:
    item = json.loads(match[3]) if match[3] else ""
except (ValueError, RecursionError):
    sys.exit("Expected a GE_TELEMETRY line from start")
print(match[1], match[2], item)' "$GE_LINE"
# then: gstack-extend-telemetry finish --skill "extend:<name>" --session-id SESSION --start START [--work-item ITEM]
~~~

List the open handoffs (skill, root, session id, work item, whether a logger run is
unconfirmed, file) while diagnosing a missing or wrong row:

~~~sh
python3 -c 'import glob, json, os, stat
base = os.environ.get("GSTACK_EXTEND_STATE_DIR", "")
base = base if os.path.isabs(base) else os.path.expanduser("~/.gstack-extend")
for path in sorted(glob.glob(base + "/telemetry/*/*.json") + glob.glob(base + "/telemetry/*.json")):
    try:
        with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)) as stream:
            if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
                continue
            state = json.load(stream)
    except OSError:
        continue
    except Exception:
        state = {}
    if not isinstance(state, dict):
        state = {}
    print(state.get("skill"), state.get("root"), state.get("session_id"), state.get("work_item"),
          state.get("usage_uncertain", False), path, sep="\t")'
~~~

A leftover handoff can be a run still in progress, a paused or abandoned run, or a
partially completed finish awaiting retry. Inspect `done`, `row` and `usage_uncertain`
before deleting a file you know is abandoned: deletion discards its remaining recovery
and deduplication metadata. Existing ledger and skill-usage rows stay unchanged; an
explicit finish without that metadata can write again. Open handoffs are not aged out.
A leftover marker (`telemetry-completed/`) records completion; deleting one re-arms an
explicit finish for that session, which can then write again.

## Workflow metrics

Optional local step/pass measurement for `/review-and-prep` and
`/ship-and-land` (Track 24A). It answers which phases ran, were reused, waited,
retried or needed corrections within one invocation. It does not select
models, change any review or release gate, or trigger Greptile. Delegated
attempts can record provider-reported token usage; unreported counts stay
unknown, and broader usage attribution and the efficiency study remain later
work. Schema:
[workflow-metrics.schema.json](workflow-metrics.schema.json). Target: from an
installed checkout to a first understood summary in at most five minutes using
the quickstart below (a target, not measured first-user evidence; rehearsed
fixture timings are in [Overhead qualification](#workflow-metrics-overhead)).

### What it can and cannot claim

Three evidence grades stay separate. **Contract verified**: fixture tests
exercise the real helper's validation, storage, replay and read algebra.
**Installed capture observed**: an actual wrapper run on a named host produced
readable records (the two-wrapper smoke below; until it is run, this grade is
unverified). **Analysis usable**: a named run's summary answers observed
phases, explicit reuse/repetition and unknown durations without guessing.
Counts are recorded finding observations and known same-run links, never
unique issues across workflows; cross-run semantic deduplication is
unsupported. A clean pass is not quality evidence, and a successful capture
does not prove every required voice ran unless the pass declares and closes it.

Time is qualified, always. The helper stamps UTC wall milliseconds at capture;
v1 derives only `observed_wall_duration_ms` and overlap unions, labelled
`clock_basis=utc-wall` and `clock_quality=clock-sensitive`.
`qualified_elapsed_ms` stays null with reason `unavailable-clock-domain`: a
positive delta does not prove reliable elapsed time, forward/backward clock
changes and sleep/suspend may be inside it, and elapsed time is never active
model or inference time. Missing boundaries are unknown, never zero.
Concurrent children overlap; summaries union their intervals instead of
summing them. A candidate change keeps the observed wall delta and marks its
attribution mixed; time is never split between candidates by inference.

### Configuration, storage and privacy

Detailed capture inherits the local provenance switch: `provenance=false` (or
`off`) in the state config disables it, and
`GSTACK_EXTEND_WORKFLOW_METRICS=off` (or `false`) disables only this companion. Disabled
calls return before identity lookup, directory creation or any mutation, and
no setting here can enable upstream upload — gstack's tier never uploads this
ledger. Rollback is that opt-out for future invocations; history is retained,
never migrated, backfilled, auto-deleted or silently repaired.

Records for one invocation live at
`$GSTACK_EXTEND_STATE_DIR/analytics/workflow-metrics/<sha256(session_id)>.jsonl`
(default under `$HOME/.gstack-extend/`), mode 0600, with a per-run lock under
the state root's `workflow-metrics-locks/`. Writes take the lock without blocking (contention
is a dropped `lock-busy` capture, never a retry or a wait), refuse symlinks,
FIFOs, extra hard links and unsafe directories without repairing them, check
the written byte count, and confirm the file plus its directory entries with
fsync before reporting `recorded`/`replayed`; anything less is `unconfirmed`,
which the stable event ID can reconcile (below). That is a cooperative
serialized append, not crash-atomic storage or a power-loss guarantee.
Ceilings, all refusing with a fixed reason rather than truncating: 16 KiB per
producer event on stdin (one EOF-terminated UTF-8 JSON object; depth 8; arrays
256; a 250 ms healthy-local read deadline for pipes; terminal stdin is
rejected — use a pipe, heredoc or redirected file), 4096 records and 8 MiB per
run, a 16 KiB result envelope (diagnostics at most 4 KiB) and a 2 KiB receipt
line. Local filesystem stalls have no hard wall-time guarantee. The stdin,
fsync and lock paths have been exercised on macOS only; Linux behavior is
unverified until a named profile is qualified.

Only allowlisted, bounded fields are recorded: controlled enums, UUIDs and
hashes. No free-form command output, prompts, finding bodies, exception
messages, credential material or raw private paths enter the ledger or the
receipt, and invalid input is never echoed back. Local records do not
authenticate producer claims: any same-user process could write them, so treat
them as observations from the producing session, not proof of work. Model and
effort are recorded per voice attempt only when a tool result or launcher
configuration actually supplied them (`requested_*` versus `reported_*` with
their sources; anything else is null with a controlled reason). Launcher
configuration is a requested source only: a reported value needs
`reported_source:"tool-result"`, and an `unavailable` source carries null
values. Nothing here
scans credentials, process tables or vendor usage services. The two carve-outs
are finish usage capture for a bound `/review-and-prep` or `/ship-and-land` run
([Run token usage](#workflow-metrics-usage)), which reads the listed harness session logs
(`~/.claude/projects/` and `~/.codex/sessions/`) and `voices.jsonl`, never
credentials, process tables, the quota store or the network. It parses records
in memory, retaining only token, model, window and parent-link data; prompt and
reply prose is not stored. The other carve-out is the manual installed smoke
below, which may read only tool-call
IDs and timestamps from its own session's local log, never content.

### Caller identity

Every streamed producer call carries the exact `extend-<uuid>` session ID its own
invocation's legacy start printed. Metrics never adopts a handoff by
directory, time or order. The first `begin` with `kind:"run"` binds to that
invocation's saved handoff by direct lookup (one bounded `git rev-parse`
from the checkout) and stores the binding in the run record, so reads keep
working after legacy finish consumes the handoff; a finish *before* any bind
leaves capture unavailable. The wrapper keeps the ID for metrics only — the
SHARED start/finish blocks are byte-identical and their no-copying rule still
governs legacy calls. A paused run's resume runs its own legacy start and
records a new run under the ID that start printed; it never reuses the paused
segment's ID, and a read of the new run counts only its own segment. Joining to a stage-runs row is by that ID; it does
not retroactively prove an ambiguous implicit legacy finish was attributed
correctly. The experimental [review-state derive](#review-state-derive) command
also supports recorded completion markers and deterministic session IDs for
segments whose start could not write a handoff; its binding rules are separate.

Producers send metrics calls one at a time from the invocation's own session:
the per-run lock never waits, so parallel tool calls or subagents drop events
as `lock-busy`. Voice intervals under parallel dispatch are therefore
parent-observed, not per-voice runtime. Every ID is lowercase
(see [IDs](#workflow-metrics-ids)). If the run `begin` is not `recorded` or
`replayed`, the invocation emits nothing further and its receipts carry the
literal status line. Context compaction that loses the retained IDs or a
pending payload leaves the affected capture unknown; IDs are never guessed.

### Operations

`gstack-extend-telemetry metrics --help` and `metrics <operation> --help`
print the field lists without touching stdin or state. Producers (`begin`,
`end`, `decision`, `pass`, `correction`) take one JSON object on stdin with
`v:1` (`pass` also accepts `v:2`, `v:3` and `v:4`), `stage`, `session_id`
and a caller-stable UUID `event_id`. They print one envelope
`{v, status, reason, session_id, event_id, data, diagnostics}`.
Statuses: `recorded`, `replayed`, `disabled`, `unavailable`, `conflict`,
`partial`, `unconfirmed`, and `ok` (a clean read). The launcher exits 0 in
every case — inspect `status`; a missing or invalid envelope after a crash is
unavailable/unknown, never success. Identical replay of an `event_id` returns
the original persisted timestamp without appending; the same ID with changed
content is `conflict`. For `unconfirmed` or a missing envelope, reconcile with
`metrics read --session-id <id> --event-id <event_id>`. For `decision`, `pass`
and `correction`, replay the exact same payload at most once; conflicting,
partial or unreadable snapshots stop replay. A `begin` or `end` instead follows
the [boundary reconciliation rule](#workflow-metrics-replay): a visible record
counts without another append, and an absent boundary stays missing.

- `begin`/`end`: one observed boundary of a `run|phase|voice|wait|fix` step.
  `begin` carries a controlled phase (or a `wait_category`:
  `human|external-review|checks|deploy|tool|other`); `end` carries
  `outcome: completed|failed|paused|cancelled`. A pause records an open wait
  or a `paused` end, never an invented finish; a wait ended `paused` has an
  unknown duration (`open-wait`), because its real end was not observed.
  Records without `context` inherit the candidate: an `end` inherits its
  `begin`'s, and a pass's attempts and voice records inherit its `started`
  record's; a `begin` or `started` without context falls back to the run's
  candidate. Once the candidate changes (it is first observed, a base merge,
  a fix or release commit), every later step `begin` and pass `started`
  carries the override; only an explicit different override makes a step
  mixed or an attempt cross-candidate.
- `decision`: `RUN|REUSE|N/A` plus a controlled reason, one per visited phase,
  under the phase of the work decided about (a reused test run is
  `phase:"tests"`, not `reuse`). Reuse is a decision with no new work
  interval. A decision carries the `step_id` of the execution it governs (a
  span's decision shares its step's); a `REUSE`, `N/A` or unspanned visit uses
  a fresh one, and revisiting a phase uses a new one. Repeats of the same
  choice for one `step_id` and phase count once; differing choices are a
  conflict and count as none. A `RUN` decision no begun step of its phase
  carries is an [untimed visit](#workflow-metrics-untimed).
- `pass`: a review round (`scope: local|greptile`) over one candidate.
  `started` declares the nonempty required-voice set; each `attempt` is a
  distinct try (retries/fallback link their predecessor; a completed attempt
  carries `findings`, where an empty array means zero and
  failed/partial/missing attempts leave counts null); `voice-complete`
  selects exactly one completed attempt or records an explicit
  `not-applicable` (visible, zero findings — metrics cannot waive a voice a
  policy requires); `completed` closes the round. Findings keep their source
  severity plus a documented normalization (P0/critical→critical, P1/high→high,
  P2/medium→medium, P3/low→low, info→info, unknown→unclassified; normalization
  does not claim rubric equivalence), separate adjudication
  (`accepted|rejected|deferred|duplicate|unclassified`) and resolution
  (`open|fixed|unknown`) counts, and explicit same-run duplicate links.
  Local passes, Greptile passes and fix cycles are three separate counts —
  Greptile keeps its once-per-PR semantics and is never added to local passes
  or upstream cycles, and metrics never triggers it. A count is unknown, never
  zero, when its records are orphaned or when its work shows up only as a
  phase (`local-pass`, `external-review` or `fix` ran with no pass or fix
  record). One 16 KiB producer event holds about 100 v1 findings; a voice with
  more cannot be captured whole. A v2 finding is larger (it carries its
  [attribution](#workflow-metrics-attribution)), so an event holds fewer; the
  v2 count is not measured here. A `finding_id` is unique within one attempt
  (voices may reuse each other's IDs), and `duplicate_of` names another
  finding. A `pass` may send `v:2`, which adds `found_by` and
  `attribution_reason` to every finding; the request's `v` selects the
  finding shape, so a v1 finding carrying either key is `invalid-input` and a
  v2 finding missing one is too. A `v:3` request keeps the v2 finding shape
  and allows an optional `delegate` object on an `attempt` (see
  [delegated attempts](#workflow-metrics-delegated)). A `v:4` request also
  adds `finding_key` and `finding_class` to each finding (see
  [finding identities](#workflow-metrics-finding-identities)). Stored
  `pass` lines keep the record wrapper `v:1` for every request version.
  Helpers that predate a request version answer `unsupported-version` to
  that request and read the stored line as `malformed-record`.
- `correction`: append-only `retry|fallback|parent|finding|fix-cycle` records
  referencing existing IDs. Supersession is explicit (`supersedes_event_id`),
  acyclic and unambiguous, or the affected totals stay unknown — never
  last-write-wins, never a rewrite of history. A `finding` correction targets
  one finding by its `finding_id` plus whatever pass, voice and attempt it
  names, resolved once across every selected local and Greptile finding;
  several corrections to one finding must form a single chain, each
  superseding the one before it. A correction that matches no finding or
  more than one, and a `duplicate_of` naming no finding in the run, leave the
  affected totals unknown. A `duplicate` is declared on the finding
  (`duplicate_of`); a correction cannot set it. Producers emit a `finding`
  correction when a finding's resolution or adjudication changes after its
  attempt was recorded (a fix lands: `resolution:"fixed"`), `retry` or
  `fallback` when a voice attempt is retried or replaced, and `fix-cycle`
  when a fix batch closes.
- `finding-cycles`: review-state derive appends a snapshot of the segment's
  advisory cycle counts as a `v:3` record (`record_v3`) with request `v:1`.
  See [finding identities and cycle counts](#workflow-metrics-finding-identities).
- `read --session-id <id> [--event-id <uuid> | --usage]`: the only reader, for one named
  run. It creates nothing, takes no lock, and returns compact phase/wait/pass
  summaries (never raw events), the clock qualification above, and a
  `receipt_text` of at most 2 KiB built from safe counts, statuses and IDs.
  With `--usage` (mutually exclusive with `--event-id`; passing both is
  `invalid-input`) it returns the [run token usage projection](#workflow-metrics-usage)
  from the `v:2` `usage` record (`record_v2`) written at finish;
  a plain `read` ignores `v:2` `usage` records except for counting the line in
  `data.records`, leaving `receipt_text` and all v1 fields unchanged.
  The local and Greptile finding totals each add `by_part` (per part:
  `reported`, `accepted`, `rejected`) and `unattributed` (counts by reason,
  including the read-only `v1-record`); see
  [Finding attribution](#workflow-metrics-attribution). `receipt_text` does not
  carry them.
  `data.finding_cycles` holds the latest `finding-cycles` snapshot or `null`
  when the record is absent or integrity issues make the summary partial.
  The snapshot leaves `receipt_text` unchanged.
  With `--event-id` it also returns `data.event`: that event's `status`
  (`match`, `absent` or `unknown`) with its digest and timestamp, for
  reconciliation; only a valid snapshot can report absence. Malformed rows,
  torn tails, event conflicts and broken references make the read `partial`
  with the affected totals null (an unreadable or torn line may have been any
  pass, correction or fix record, so those counts are null); a partial read's envelope reason is `partial-tail`, `event-conflict`
  or otherwise `malformed-record`, and `unknown_reasons` names the cause.
  Nothing is silently
  dropped and then called complete, and a snapshot can never prove complete
  capture of events a producer omitted. An in-progress run (open steps,
  unfinished passes) reads `ok` and names its unknowns.

Each wrapper reads a snapshot immediately before writing each receipt or
report it already produces (including a PAUSED or blocked receipt, the
pre-ready receipt and a landing readiness report) and includes that
snapshot's `receipt_text`, or the literal
`Workflow metrics (local, optional): capture=disabled|unavailable|partial (<reason>).`
when no summary exists. If any metrics call after the run `begin` ended
without `recorded` or `replayed` and was not reconciled, it adds the literal
`capture=partial (<reason>)` line beside the snapshot, because a read cannot
see a dropped call. The `receipt_text` reports local passes, Greptile passes,
fix cycles, local and Greptile finding counts separately, and excluded `N/A`
voices. It ends the run step just before its legacy finish;
at a deliberate pause it ends the step `paused`, just before the `blocked` finish. After a
resume the snapshot counts that segment only, and the receipt says so. No PR body, comment or report is written or
edited only to refresh metrics — never after readiness or merge, and the
metrics line comes before a readiness report's merge decision. It preserves
every existing receipt/handoff label and cannot authorize readiness, landing
or merge. Wrappers map their existing headings to stable phase IDs in their
own "Workflow metrics" sections; the owner of a wrapper change updates that
mapping in the same change.

<a id="workflow-metrics-attribution"></a>

#### Finding attribution (v2 `pass`)

A `pass` request with `v:2` or later names, on every finding, the part that reported it.
`found_by` is an array of at most 8 unique labels and `attribution_reason`
explains an empty one:

- Labels: `specialist:<name>` (the `specialist` field of a specialist's
  finding; `<name>` is lowercase letters, digits and hyphens), `red-team` (one
  spelling: `specialist:red-team` is invalid), `native-adversarial` (the
  in-host adversarial pass, or a delegated `adversarial` part whose
  `delegate` object names the provider), `core` (the core checklist), `qa`
  (exploratory QA probes), `greptile`, and `outside:challenge` or
  `outside:structured` (an outside voice, by its phase).
- Each label comes from that part's own record, never inferred from the
  finding's text, file, category or scope. A finding several parts reported
  keeps every part (the kept finding of a merge lists every source its merge
  names, and a `duplicate_of` row keeps its own part).
- A finding that cannot be attributed sends `found_by: []` with
  `attribution_reason`: `unlisted-part` for a part outside the label list above,
  `unsupported` for a name outside the label grammar, `not-reported` when the
  part's record does not say. `attribution_reason` is `null` exactly when
  `found_by` is nonempty. A producer never sends `v1-record`: the read uses it
  for a finding stored by a v1 `pass`.
- Upstream's review log is read, never edited, for attribution; the wrapper
  neither writes nor appends to it.

In a read, each scope's `findings` and `greptile_findings` add `by_part`
(label to `{reported, accepted, rejected}`, after corrections apply; a merged
finding counts under every part that reported it) and `unattributed` (counts
for `not-reported`, `unlisted-part`, `unsupported` and `v1-record`). More than
24 distinct parts in one scope leave `by_part` null and add the non-integrity
reason `too-many-parts`, so the read stays `ok`. Both fields are null when the
scope's totals are unknown.

<a id="workflow-metrics-delegated"></a>

#### Delegated attempts (v3 `pass`)

A `/review-and-prep` part that a caller sent to a configured provider
([delegated review](delegated-review.md)) is one `attempt`. A `pass` request with
`v:3` or `v:4` may add a `delegate` object to an `attempt`. The helper
returns `invalid-input` for delegation on v1 or v2 requests or on any other
state. The object has exactly these keys:

- `provider`: the configuration's label (`[a-z][a-z0-9-]{0,31}`), and `model`:
  the configured model name (the same identifier grammar as `model_context`).
- `outcome`: `credited` or `fell-back`, and `fallback_reason`: `null` or one of
  `unresolved-claim`, `timeout`, `failed`, `refused`, `needs-context`,
  `uncredited`, `unparsed-finding` or `worktree-changed`. `credited` holds
  exactly when the attempt's `attempt_outcome` is `completed` and the reason is
  `null`; `fell-back` holds exactly when it is `failed` and the reason is set.
- `replay`: whether the runner replayed a saved result instead of calling the
  provider again.
- `wall_ms`, `input_tokens`, `output_tokens`, `cache_read_input_tokens` and
  `cache_creation_input_tokens`: non-negative integers, or `null` when the
  provider did not report them.

A fallback is the failed delegate attempt, then a host attempt whose
`predecessor_attempt_id` names it, then a `fallback` correction. The delegate
carries no prompt text, reply prose or finding body, and `found_by` keeps the
part's own label (`specialist:<part>` for the four specialists, `red-team` for
`red-team`, and `native-adversarial` for `adversarial`): the provider and model
are on the attempt, never inside a finding.

A read adds `data.delegated`: per provider label (sorted), `attempts`,
`credited`, `fell_back`, `by_reason`, `wall_ms`, the four token sums and
`tokens_unreported` (non-replay attempts whose input or output count was not
reported), plus `reported`, `accepted` and `rejected` for the findings of the
selected attempts of completed local passes, after corrections. A replay adds
no spend, so `wall_ms` and the token sums cover non-replay attempts that
reported them; the three finding counts are null when the local findings are
unknown. With no delegated attempt it is `{}`, and it is null when the read is
partial. A run with more than 8 distinct provider labels leaves it null and adds
the non-integrity reason `too-many-providers`, so the read stays `ok`. The
`receipt_text` line is unchanged.

<a id="workflow-metrics-finding-identities"></a>

#### Finding identities and cycle counts (v4 `pass` and v3 `finding-cycles` record)

Review-state derive exports every `pass` attempt with request `v:4` inside
record wrapper `v:1`. A completed attempt carries `finding_v4` objects.
The optional `delegate` shape is the same as on a v3 attempt.

| Field | Value |
|---|---|
| `finding_id` | ID unique within the attempt. |
| `severity_source`, `severity_rubric` | Severity and rubric from the source finding. |
| `adjudication`, `resolution` | Review disposition and fix status. |
| `duplicate_of` | ID of another finding or `null`. A duplicate requires the other finding's ID. |
| `found_by`, `attribution_reason` | Reporting part labels and reason when none are known, as in [finding attribution](#workflow-metrics-attribution). |
| `finding_key` | Opaque `fk1:` followed by 16 lowercase hexadecimal digits, or `null` when no key is available. A non-null key requires a non-null class. |
| `finding_class` | `safety`, `concurrency`, `contract`, `validation`, `scope`, `test-gap`, `docs`, `performance`, `maintainability`, `correctness`, `other`, or `null` when no class is available. A class can be present without a key. |

Both keys are required on a v4 finding, including when the value is `null`.
The ledger carries the opaque key and class without the repository file
path, source line or receipt classification. Older `pass` request versions
remain readable with their original finding shapes. Versioned record and
request shapes are published in the
[workflow-metrics schema](workflow-metrics.schema.json).

Finish open reviews before upgrading across this format change. If a ledger
already contains derived v2 or v3 attempts, deriving that same run with the
new helper can return `event-conflict` because the attempt IDs stay the same
while their request contents change. The existing records remain readable.

Example `pass` attempt ledger line with a keyed finding.

~~~json
{"v":1,"op":"pass","event_id":"00000000-0000-4000-8000-000000000005","request_digest":"a47959ff5add0bf40224dfcc19486fe4adc66787f7c824799e84f396211d3756","captured_at_ms":1700000000002,"producer_version":null,"request":{"v":4,"stage":"review-and-prep","session_id":"extend-00000000-0000-4000-8000-000000000001","event_id":"00000000-0000-4000-8000-000000000005","state":"attempt","scope":"local","pass_id":"00000000-0000-4000-8000-000000000003","voice_id":"core","attempt_id":"00000000-0000-4000-8000-000000000004","predecessor_attempt_id":null,"attempt_outcome":"completed","findings":[{"finding_id":"core-1","severity_source":"P2","severity_rubric":"core","adjudication":"accepted","resolution":"open","duplicate_of":null,"found_by":["core"],"attribution_reason":null,"finding_key":"fk1:0123456789abcdef","finding_class":"correctness"}]}}
~~~

A `finding-cycles` record uses wrapper `v:3` (`record_v3`) and request
`v:1`. Its `request.cycles` holds 1 to 32 `finding_cycle` objects in
first-pass order. Each cycle belongs to the segment of its last pass with a
known segment. Review-state derive skips cycles with no known segment.
The counts describe selected attempts and use the same definitions as
[the review handoff](workflow-handoffs.md#finding-identity-and-cycle-counts).

When a resumed local cycle moves to a later segment, derive refreshes the
former segment's snapshot if it still owns other cycles. If it has none,
its previously written snapshot stays in its ledger as history. Consumers
combining segments of one review should use the entry from the latest
segment for each recurring local cycle.

| Field | Value |
|---|---|
| `run` | Number of distinct prior stops plus one. Integer from 1 to 2147483647. |
| `cycle` | Local cycle number from 1 to 2147483647, or `greptile`. |
| `coverage` | `full`, `delta`, or `mixed` when the cycle has both. |
| `observed` | `complete` or `partial`. Partial means a pass is open or a required voice has neither a selected attempt nor an explicit N/A. |
| `new` | Distinct keyed findings without an earlier match. |
| `carried` | Distinct keyed findings matching an earlier key or run-local ID. |
| `repeated_premise` | New findings whose path and class match an earlier pair. |
| `repeated_premise_pairs` | Distinct earlier pairs hit by those new findings. |
| `unkeyed` | Distinct findings with no keyed report. |
| `prior` | `none`, `imported`, `partial`, `unavailable:not-supplied`, `unavailable:corrupt`, `unavailable:newer-schema`, `unavailable:not-stopped`, `unavailable:head-mismatch`, `unavailable:binding-mismatch`, `unavailable:digest-mismatch`, `unavailable:unusable-file`, or `unavailable:not-recorded`. |

Counts are integers from 0 to 2147483647. The helper requires
`repeated_premise_pairs <= repeated_premise <= new`, with the two
repeated-premise counts zero together. It uses repository paths to compute
pair counts in run state and exports only the counts. Derive uses cycle
counts, pass progress and ownership changes to identify each snapshot.
Repeating derive on unchanged state replays the existing record. Run derives
serially for a review so their append order follows review-state progress.

Example `finding-cycles` ledger line after completing that cycle.

~~~json
{"v":3,"op":"finding-cycles","event_id":"00000000-0000-4000-8000-000000000008","request_digest":"381e8b6b506ee4c566952c64da8ff970660e00e0cf30ca02dbae9c7a1cb1cb9e","captured_at_ms":1700000000005,"producer_version":null,"request":{"v":1,"stage":"review-and-prep","session_id":"extend-00000000-0000-4000-8000-000000000001","event_id":"00000000-0000-4000-8000-000000000008","cycles":[{"run":1,"cycle":1,"coverage":"full","observed":"complete","new":1,"carried":0,"repeated_premise":0,"repeated_premise_pairs":0,"unkeyed":0,"prior":"none"}]}}
~~~

`metrics read` exposes the latest appended snapshot in
`data.finding_cycles`. The field is `null` on a pre-change ledger, when the
segment has no snapshot, or when integrity issues make a read partial.
An open cycle can report `observed: "partial"` in an otherwise valid read.
The cycle records count toward `data.records` and do not change the pass and
finding reductions, `receipt_text` or `read --usage`. If the summary exceeds
16 KiB, the reader returns the compact `partial` envelope with
`reason: "capacity"` and only `capture` in `data`.

<a id="workflow-metrics-usage"></a>

#### Run token usage (v2 `usage` record and `read --usage`)

When a first (non-retried) `finish` for `extend:review-and-prep` or
`extend:ship-and-land` runs on a bound workflow-metrics ledger and workflow
metrics are enabled, the finish helper inspects local harness session logs and
`voices.jsonl` and appends one `v:2` `usage` record (`record_v2` in
`docs/workflow-metrics.schema.json`) with deterministic `event_id`
`uuid5(NAMESPACE_URL, f"gstack-extend:usage:{session_id}")`. Plain `metrics read`
ignores `v:2` `usage` records except in `data.records` (`receipt_text` is
unchanged); `metrics read --session-id <id> --usage` returns the usage
projection.

- **Sources and relations.** Each source stores a 64-hex `ref`
  (`sha256` of `<harness>:<raw_session_id>`), its `agent`, and a `parent_ref`
  when linked; raw harness IDs, paths and message bodies are never stored.
  `relation` is `own` for the harness session, `subagent` for a direct child,
  `nested` for a descendant, or `cross-harness` for another session considered
  by path and time. Claude children come from the session's `subagents/`
  directory or inline `isSidechain` records. Nested Claude links use
  `toolUseId`; an unlinked `spawnDepth > 1` child remains nested with an
  unknown pass. Codex descendants follow `parent_thread_id` chains.
  Only usage facts in `begin_ms <= ts < end_ms` count. Claude streaming
  copies of one message ID keep the largest in-window output count. Codex
  cumulative counters become deltas, with decreases starting a new epoch
  and copied history below `subagent_history_start_ordinal` skipped.
- **Evidence grades.** A source carries `evidence`; its buckets refer to it
  through a `source` index. The parent and explicitly linked children are
  `direct`. Other sessions must start inside the window, have no parent link,
  and have a cwd inside the run's root to become candidates. A unique candidate
  contained in a unique outside-call interval is `correlated`. Independently,
  candidates can correlate to the run without a pass link when no foreign
  session is active in the checkout. Both alternatives require a known original
  session start and complete discovery within the scan and capacity limits.
  Missing, unreadable, truncated or malformed discovery input also suppresses
  correlation while retaining observed usage. This includes failed directory
  enumeration and a discovered join file disappearing before it can be read.
  Ambiguous candidates are `unknown` with `ambiguous`. The three grades have
  separate totals and are never summed into one exact figure.
- **Pass join via `voices.jsonl` and `cli_reported`.** Capture searches under
  `<state-root>/projects/*/<stage>/` and `~/scratch/<stage>/`, where state root
  follows `GSTACK_STATE_ROOT`, then `GSTACK_HOME`, then `~/.gstack`. Discovery
  reaches depth 4 and reads at most 64 recent matching files of at most 1 MiB
  each. Exceeding either file limit adds `capacity` and suppresses correlation
  from incomplete discovery while retaining observed usage. A same-stage row
  is kept when `metrics.session_id` matches the run,
  or when `subagent_ref.id` names its child and no different session ID is
  supplied. Matching a child's ID gives `link_evidence: "direct"`; unique
  outside-call containment gives `link_evidence: "correlated"`. Links hold
  `pass_id`, `attempt_id`, `voice_id`, `pass` and `attempt`, with unknown
  members null. Linked nested children inherit an ancestor's pass link.
  Provider-reported `outside` and `delegate` token counts populate the
  separate `cli_reported` list. Their class disjointness is unverified, so
  they are never added to log totals or used as observed model labels.
- **Step placement.** Each fact goes to the innermost containing non-run
  step, with `placement: "step"` and its `step_id`. Containing steps that do
  not nest produce `"overlapping"`; no containing step produces
  `"outside-steps"`. Both have a null `step_id` and appear under
  `by_phase.unattributed`. Phase names come from the ledger's begin records,
  not stored bucket fields. A child whose facts continue past the end of the
  step holding its first fact gets `outlived-step`. A child with an observed
  record after the run step's end gets `may-continue`, while its usage through
  finish stays counted. Records at or after the capture window's end also get
  the flag, including when no run end was recorded.
- **Windows.** For each Codex source and slot (`primary` or `secondary`),
  capture retains the first and last in-window rate-limit reading (one when
  only one exists), up to eight observations overall. Each entry contains
  `slot`, `limit_id`, `window_minutes`, `used_percent`, `resets_at`, `ts_ms`,
  `reset_crossed` and `attributable: false`. The last reading's
  `reset_crossed` is true when a reset time moved by more than 60 seconds or
  a percentage fell between readings. These are raw account-wide
  observations, not a run's consumption or a calculated percentage delta.
  Plan names, credit balances and account identifiers are dropped. Claude
  reports no window observations (`windows: []` when it is the only source)
  and adds `window-not-reported`; no percentage is inferred.
- **Budgets.** Capture uses a 3-second cooperative wall-clock budget and a
  64 MiB input-byte budget, with a 32 MiB tail per log. The time budget is
  checked between bounded units of work; a single file operation cannot be
  interrupted by that check. The byte limit bounds input read, not peak
  memory. Exhausting either budget leaves `status: "partial"` with
  `scan-budget`. Original first-record metadata is retained separately for
  session eligibility. When a Codex tail starts mid-file, its first
  `token_count` seeds the baseline and emits no fact. If more than 256 buckets
  or a serialized record above 64 KiB remain, buckets are merged by
  `(source, model)`, setting `step_id: null` and `placement: "outside-steps"`
  with `too-many-buckets`. If still too large, buckets are cleared with
  `capacity`; projected token totals are null with that reason, never zero
  consumption. Source/pass links are retained when they fit. If metadata alone
  still exceeds 64 KiB, sources, windows and provider-reported observations are
  cleared too, leaving a compact partial capture with `capacity`.
- **`read --usage` projection.** Returns `capture` (`ok`, `partial` or
  `missing`), `reasons`, `stage`, `harness`, `window` (`{begin_ms, end_ms}`),
  `observed_through_ms`, and `totals` (`{direct, correlated, unknown}`). Each
  total has the five token classes `input`, `cache_read`, `cache_write`,
  `output` and `reasoning`, plus `null_reasons`; reasoning is a subset of
  output and is never added twice. `by_model` groups by model and evidence
  (at most 16 groups, otherwise null with `too-many-models`). `by_phase`
  groups by phase with separate direct/correlated classes. `by_pass` holds
  pass/attempt IDs or numbers, voice, link evidence and classes (at most 32
  groups, otherwise null with `too-many-passes`). `children` holds counts
  named `direct`, `correlated`, `unknown`, `outlived-step` and `may-continue`.
  `cli_reported` and `windows` remain separate. Missing usage records yield
  `capture: "missing"` and `no-usage-record`. Broken references or multiple
  usage records make capture partial with the corresponding reason.
- **Limits.** Grok records `status: "unavailable"` with
  `unverified-source`; its projection has partial capture and null token
  totals. Cursor is no longer classified for new runs (`telemetry_usage.collect`
  treats `"cursor"` as `"unknown"` with `harness-session-unknown`), while
  `cursor` remains accepted in `docs/workflow-metrics.schema.json` (and
  `bin/lib/workflow_metrics.py`'s `USAGE_HARNESSES` enum) solely so historical
  v2 usage records still validate and parse. Missing logs and unknown harness
  IDs also leave totals null.
  Unreported token classes are null with `not-reported`. Claude window
  percentages remain unknown. Events written after `finish` are not counted;
  `may-continue` can only flag records already observed by capture, not
  predict later writes. Concurrent foreign sessions in the same checkout
  prevent run-only correlation; unique outside-call containment can still
  establish a correlated pass link. `cli_reported` is never summed
  into log totals. Helpers predating this schema read a stored `v:2` line as
  `malformed-record` (`partial`).

| Reason | Meaning |
|---|---|
| `unverified-source` | The detected harness (`grok`) has no verified local token log format. |
| `harness-session-unknown` | The parent harness session ID was not supplied and could not be uniquely resolved. |
| `log-missing` | A local log or join file was missing or could not be read. An unreadable source is incomplete and its evidence-grade token totals are null. |
| `log-truncated` | The 32 MiB tail window started after `begin_ms`, so earlier in-window events may be missing. |
| `scan-budget` | Capture exhausted its cooperative 3 s budget or 64 MiB input-byte budget. |
| `malformed-record` | A log, `voices.jsonl` or ledger line failed JSON or schema validation. |
| `not-reported` | A token class (such as `reasoning` on Claude or `cache_write` on Codex) is not reported by that harness. |
| `unsupported` | A log record carried an identifier outside the bounded safe-ID grammar. |
| `ambiguous` | Multiple candidate sessions or `voices.jsonl` intervals matched without a unique link, or a foreign session was active in the checkout. |
| `outlived-step` | A child session logged events after its initial step's `end` boundary. |
| `may-continue` | A child logged events after the run step ended, or at/after capture ended. Usage observed before capture ended stays counted; later tokens may be uncounted. |
| `window-not-reported` | The harness log did not report account rate-limit window percentages. |
| `too-many-buckets` | Buckets were merged by `(source, model)` to stay within the 256-bucket or 64 KiB record cap. |
| `too-many-sources` | More than 64 sources were discovered; extras were truncated. |
| `too-many-models` | More than 16 `(model, evidence)` groups appeared in `read --usage`, leaving `by_model` null. |
| `too-many-passes` | More than 32 pass/attempt groups appeared in `read --usage`, leaving `by_pass` null. |
| `capacity` | A voices-file limit prevented complete discovery, or bucket count or record size still exceeded capacity after merging. Incomplete discovery suppresses correlation; cleared buckets leave projected token totals null. |
| `no-usage-record` | `read --usage` ran on a ledger that has no `v:2` `usage` record (`capture: "missing"`). |
| `missing-reference` | A bucket or link references a `step_id`, `pass_id` or `attempt_id` absent from the ledger. |
| `conflicting-usage` | More than one `v:2` `usage` record or a conflicting `event_id` was present. |
| `partial-tail` | The ledger ends with a torn line or exceeds 8 MiB. |
| `event-conflict` | One `event_id` in the ledger holds two different payloads. |

<a id="workflow-metrics-unknown"></a>

#### Unknown reasons in a read

`data.unknown_reasons` (also printed as `unknown=` in `receipt_text`) says
why a value is unknown. The first eight make the read `partial`; the rest
(an in-progress run, a paused wait, a backward clock, work recorded only as a
phase, more finding parts in one scope or more delegate providers in one run than the read reports) leave it `ok`.

| Reason | Meaning |
|---|---|
| `malformed-record` | A stored line failed validation; it was not counted. |
| `partial-tail` | The last line is torn or the file exceeds 8 MiB. |
| `event-conflict` | One `event_id` holds two different payloads; both are excluded. |
| `missing-begin` | An `end` has no `begin`; fix cycles become unknown. |
| `missing-reference` | A record names a parent, attempt, pass, fix step or duplicate that is absent. |
| `conflicting-terminal` | An entity was declared or closed twice with different content. |
| `competing-correction` | Corrections do not form one unambiguous chain. |
| `cross-candidate` | A selected attempt explicitly names a different candidate than its pass. |
| `missing-end` | A step is still open. |
| `incomplete-pass` | A pass has not closed every required voice, or has not completed. |
| `clock-invalid` | A step's end is earlier than its begin. |
| `open-wait` | A wait ended `paused`; its duration is unknown. |
| `unrecorded-work` | A phase ran with work recorded only as a decision (an [untimed visit](#workflow-metrics-untimed)), or a `local-pass`, `external-review` or `fix` phase ran with no pass or fix record. |
| `too-many-parts` | One scope's findings name more than 24 distinct parts; `by_part` is null for that scope. |
| `too-many-providers` | A run's delegated attempts name more than 8 distinct provider labels; `delegated` is null. |

The envelope reasons `clock-invalid` and `candidate-changed` are reserved in
v1: reads report clock problems through `unknown_reasons` and candidate drift
through `mixed_candidate_steps` and `cross-candidate`.

### Quickstart (isolated, copyable)

Prerequisites: an installed gstack-extend checkout whose `gstack-extend-telemetry`
is on PATH (if it is not, follow [Installation](installation.md#installation)
first), `git`, `python3` 3.9+, and Bun only for this repo's tests. The block runs
in a subshell with a temporary HOME and state root, no inherited state override
and no upstream tier, so nothing uploads, no real ledger is touched, and your
shell keeps its HOME, environment and working directory. The temporary state is
removed on exit unless you set `KEEP=1`:

~~~sh
(
  WM_HOME="$(mktemp -d)" || exit 1
  trap '[ "${KEEP:-}" = 1 ] || { [ -n "$WM_HOME" ] && [ -d "$WM_HOME" ] && rm -rf "$WM_HOME"; }' EXIT
  GXT="$(command -v gstack-extend-telemetry)" || { echo 'gstack-extend-telemetry is not on PATH' >&2; exit 1; }
  export HOME="$WM_HOME" GSTACK_EXTEND_STATE_DIR="$WM_HOME/.gstack-extend"
  unset GSTACK_STATE_ROOT GSTACK_HOME GSTACK_STATE_DIR GSTACK_DIR CLAUDE_PLUGIN_DATA CLAUDE_PLUGIN_ROOT CLAUDE_CONFIG_DIR CODEX_HOME GROK_HOME
  mkdir "$WM_HOME/repo" && git init -q "$WM_HOME/repo" && cd "$WM_HOME/repo" || exit 1
  SID="$("$GXT" start --skill 'extend:review-and-prep' \
    | sed -n 's/.*session=\(extend-[0-9a-f-]*\).*/\1/p')"
  RUN_STEP="$(python3 -B -I -c 'import uuid;print(uuid.uuid4())')"
  EV() { python3 -B -I -c 'import uuid;print(uuid.uuid4())'; }
  "$GXT" metrics begin <<JSON
{"v":1,"stage":"review-and-prep","session_id":"$SID","event_id":"$(EV)","step_id":"$RUN_STEP","parent_step_id":null,"kind":"run","phase":"run","context":{"candidate_head":null,"candidate_tree":null,"candidate_base":null,"binding":"unknown","skill_sha256":null,"parent_session_id":null}}
JSON
  PHASE_STEP="$(EV)"
  "$GXT" metrics begin <<JSON
{"v":1,"stage":"review-and-prep","session_id":"$SID","event_id":"$(EV)","step_id":"$PHASE_STEP","parent_step_id":"$RUN_STEP","kind":"phase","phase":"evidence"}
JSON
  "$GXT" metrics decision <<JSON
{"v":1,"stage":"review-and-prep","session_id":"$SID","event_id":"$(EV)","step_id":"$(EV)","phase":"tests","decision":"REUSE","reason":"matching-evidence"}
JSON
  "$GXT" metrics end <<JSON
{"v":1,"stage":"review-and-prep","session_id":"$SID","event_id":"$(EV)","step_id":"$PHASE_STEP","outcome":"completed"}
JSON
  "$GXT" metrics end <<JSON
{"v":1,"stage":"review-and-prep","session_id":"$SID","event_id":"$(EV)","step_id":"$RUN_STEP","outcome":"completed"}
JSON
  "$GXT" metrics read --session-id "$SID"
  "$GXT" finish --skill 'extend:review-and-prep' --outcome success
)
~~~

Expected reading: each producer prints `status:"recorded"`; the read prints
`status:"ok"` with the `evidence` phase started/completed, a `REUSE` decision
for `tests` with no work interval, `qualified_elapsed_ms:null` (wall time is
clock-sensitive), and a `receipt_text` restating those counts. With
`GSTACK_EXTEND_WORKFLOW_METRICS=off` every metrics call instead prints
`status:"disabled"` and writes nothing; deleting the handoff first (or running
`finish` before the first `begin`) prints `unavailable`/`identity-missing`.
Missing data always reads as unknown — never as zero work.

<a id="review-state-derive"></a>

### Review-state derive

This command and [`review-state export`](designs/review-run-state.md#d8-commands-result-envelope-and-reason-codes) are experimental internal helpers. `/review-and-prep` calls them by default while recording its run state ([`docs/review-run-state-calls.md`](review-run-state-calls.md)). Run derive from the recording
checkout after recording state, and rerun it there to recover a missed write.

`gstack-extend-telemetry derive --dir DIR` invokes `bin/review-state export --dir DIR`
and writes the run's workflow-metrics records. These include `begin(kind=run)`,
`pass` v2 boundaries and v4 attempts with attribution, finding identities and
optional delegate metadata, `correction` for `finding`/`retry`/`fallback`,
`end` on closed recorded segments other than interrupted ones, and
`finding-cycles` snapshots. Derive writes the snapshot after the other records
for that segment. If snapshot validation fails, the segment result reports
the failure and retains its already written records. Derive also writes any
missing `stage-runs` rows for closed segments whose `session_id` was `null`
(`derived: true`). It uses the existing
`workflow_metrics.mutate` and `provenance_row(..., derived=True)` write paths,
leaving `review-run-state.json` untouched.

- **Segment binding:** each segment binds when its ledger already has a `begin(kind=run)`
  record (`already-bound`, retaining that run's actual step ID), when its recorded `session_id` matches an active handoff
  (`handoff`) or a completion marker (`completed-marker`) for this checkout and
  `extend:review-and-prep`, or when `derived: true` and its `session_id` equals
  `"extend-" + uuidv5("9aa572eb-215f-452f-99e8-2bfdf0329cf3", "<run_id>:segment:<n>")`
  with `run.repo` matching this checkout's `realpath(git rev-parse --git-common-dir)`
  (`derived`). Missing identity gives `identity-missing`; a repository mismatch
  gives `identity-mismatch`, and ambiguous/unreadable handoffs retain their existing
  refusal. An already-bound run containing another writer's pass, correction or
  terminal events refuses with `event-conflict` rather than mixing two projections.
- **Cross-segment corrections:** finding corrections derive into the session of their
  target pass's segment, and `supersedes_event_id` walks the `supersedes` chain to the
  nearest ancestor correction that emitted a metrics record (skipping receipt-only and
  `fixed_in`-only corrections), so `metrics read` never reports `missing-reference` for
  a cross-segment or skipped correction.
- **Delegated counts and fallback corrections:** a recorded delegated attempt's unreported
  counts (`wall_ms` or any of the four token counts) derive as `null` in the `pass` v4
  `delegate`, and a host attempt that names a failed delegated attempt as its predecessor
  derives a `fallback` correction.
- **Stage-runs rows for derived segments:** closed `derived: true` segments append one
  schema-version-4 row (`agent`, `model`, and `effort` `null` with `*_source: "unknown"`,
  `started_at` and `duration_s` from the segment bounds, `outcome` and `branch` from the
  export — where an interrupted derived segment writes `outcome: "unknown"` and duration up to its last helper-stamped write) and write a `telemetry-completed` marker so repeated `derive` or `finish` calls
  are idempotent within this checkout while its marker exists. Markers share finish's
  30-day retention; a rerun after pruning can duplicate a row. Export may read the
  same repository from another worktree, but marker binding/deduplication is
  checkout-scoped. Derived work item and run mode come from the deriving process's
  launch signals, never from harness detection. Skill-usage rows are not derived.
- **Opt-out:** `provenance=false` disables both sinks. The independent
  `GSTACK_EXTEND_WORKFLOW_METRICS=off` switch disables metrics only; eligible
  provenance rows can still be written. A metrics failure does not suppress a
  valid derived provenance row.
- **Result and recovery:** `derive --dir DIR` always exits 0 and prints one `v:1` JSON envelope
  with `status: ok|partial|unavailable|disabled`, `reason`, and `data`. `data.current`
  carries the latest segment's `segment`, `session_id`, `run_step_id` and `run_begin`
  (`recorded`, `replayed`, `disabled` or `unavailable`); `data.sessions` reports each
  segment's binding and recorded/replayed/failed counts. `data.stage_runs` reports
  written/present/skipped counts and `data.skipped` lists unknown-segment records.
  Non-`ok` results also print one stderr recovery line with this anchor. Once the
  telemetry directory is writable, rerun `derive --dir DIR` with the same directory,
  from this repository. A blocked marker store or failed marker save reports
  `stage-runs-marker-unwritable` rather than success; a crash or marker-save failure
  after append can still leave an unmarked row, so inspect that row before retrying.

<a id="workflow-metrics-isolation"></a>

### Isolating examples and fixtures

Anything that runs the launcher writes state: `start` and `finish` write a
handoff, a stage-runs row and an upstream usage row, and `metrics` writes a
ledger. A test or a copied example must therefore never reach your real stores.
Two preludes cover the two cases.

**Test and example prelude.** A temporary HOME and state directory, and no
inherited override of the resolver chain (`GSTACK_STATE_ROOT`, `GSTACK_HOME`,
`GSTACK_STATE_DIR`, `GSTACK_DIR`, `CLAUDE_PLUGIN_DATA`, `CLAUDE_PLUGIN_ROOT`,
`CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `GROK_HOME`). Run it in a subshell so your
shell keeps its HOME and working directory, resolve the launcher to an absolute
path before changing HOME, and remove the temporary state on exit unless
`KEEP=1`:

~~~sh
(
  GX_TMP="$(mktemp -d)" || exit 1
  trap '[ "${KEEP:-}" = 1 ] || { [ -n "$GX_TMP" ] && [ -d "$GX_TMP" ] && rm -rf "$GX_TMP"; }' EXIT
  GXT="$(command -v gstack-extend-telemetry)" || { echo 'gstack-extend-telemetry is not on PATH' >&2; exit 1; }
  export HOME="$GX_TMP" GSTACK_EXTEND_STATE_DIR="$GX_TMP/.gstack-extend"
  unset GSTACK_STATE_ROOT GSTACK_HOME GSTACK_STATE_DIR GSTACK_DIR CLAUDE_PLUGIN_DATA CLAUDE_PLUGIN_ROOT CLAUDE_CONFIG_DIR CODEX_HOME GROK_HOME
  mkdir "$GX_TMP/repo" && git init -q "$GX_TMP/repo" && cd "$GX_TMP/repo" || exit 1
  # the examples that write go here, calling "$GXT" instead of gstack-extend-telemetry
)
~~~

A launcher that is not on PATH is covered by [Installation](installation.md#installation).
The workflow-metrics quickstart above and the legacy start/finish examples in this
document use this form. The one exception is recovering a real older run (the
`finish --session-id extend-ORIGINAL` command in Handoff adoption), which exists to
write the real store.

<a id="workflow-metrics-guard"></a>

### Real-store guard (this repository's tests)

Every telemetry test file registers `cleanupTelemetryFixtures` in `afterAll`. A
`beforeAll` hook in the shared fixture module takes a read-only snapshot of your
real stores before the first test (outside any per-test timeout; the first
`makeTelemetryFixture()` takes it if the hook did not); cleanup harvests the `extend-<uuid>` session IDs the suite's fixture homes
minted (from their handoffs, stage-runs rows and workflow-metrics ledger
records; the launcher mints them at random), compares, clears the snapshot and
removes the fixture homes even when the comparison fails. A failure fails the
test run. After a successful comparison, cleanup takes the next suite's snapshot
outside any test body. The guard follows no symbolic link: a symlinked store root
or a link inside a store is skipped and reported by path. A symlinked root remains
`unverified` (or fails in strict mode), even when its target is watched separately;
point an override at the real directory to verify that store. The guard changes
nothing in a real store.

Stores are your HOME's `.gstack-extend/` and `.gstack/analytics/`, plus any state
root an inherited `GSTACK_EXTEND_STATE_DIR`, `GSTACK_STATE_ROOT`,
`GSTACK_STATE_DIR`, `GSTACK_HOME`, `CLAUDE_PLUGIN_DATA` or `CLAUDE_PLUGIN_ROOT`
points to. Canonical roots are watched once, retaining both owners when the
upstream and extension roots coincide: extension ledgers still fail on a prefix
rewrite; only upstream's `analytics/skill-usage.jsonl` may read `unverified`.
It checks three things:

- **Append-only ledgers** (`*.jsonl` under a store's `analytics/`): path, size
  and the SHA-256 of exactly the stat'd byte length, with no size cap. A
  pre-existing gstack-extend ledger must keep its byte prefix (a real session may
  append concurrently, which is allowed), and an appended range or a new file must
  not contain a harvested ID. A shrink or rewrite of upstream's `skill-usage.jsonl`
  reads `unverified` rather than failing.
- **Name-keyed trees**: for each harvested ID, no file named with the SHA-256 of
  the full `extend-<uuid>` string may exist under `telemetry/` (including its
  per-checkout subdirectories), `telemetry-completed/`, `telemetry-locks/`,
  `analytics/workflow-metrics/` or `workflow-metrics-locks/`. Real sessions
  legitimately rewrite and delete unrelated handoffs, completion markers and
  locks. Those mutations are not checked by name; JSONL ledgers remain subject
  to the append-only check above, including `analytics/workflow-metrics/`.
- **Escaped roots**: a new or changed handoff or completion marker whose `root`
  lies under the runner's temporary directory (compared by plain path and by
  realpath, since macOS reports `/private/var/...`), or an appended or new row that
  names such a path, means a child inherited a state override and left nothing to
  harvest in its fixture home.

A store missing before and after passes. An unreadable store reads `unverified`
with a warning naming the path. Every failure line starts
`REAL-STORE-GUARD:<code>` and gives what (the store label, a `~/`-relative path and
size), the context (the suite file, the matched synthetic session ID, and the
names, never values, of inherited state variables), the fix (find the spawn in
that suite that escaped isolation and run it through `makeTelemetryFixture` or the
[isolation prelude](#workflow-metrics-isolation)) and the recovery (side effects
are complete; never edit, move or delete the real rows; report them to the owner;
rerun after the fix). Each comparison ends with one summary line,
`REAL-STORE-GUARD: verified|unverified|failed (<files> files, <ms> ms)`;
`unverified` names its cause (an unreadable store, a skipped symlink, or a
rewritten upstream ledger) and its fix (restore read access, replace the link or
confirm the rotation, and rerun). `GSTACK_EXTEND_STORE_GUARD=strict` makes
`unverified` fail. There is no off switch.

| Code | Meaning |
|---|---|
| <a id="workflow-metrics-guard-prefix-rewrite"></a>`prefix-rewrite` | A pre-existing gstack-extend ledger lost or changed its byte prefix. |
| <a id="workflow-metrics-guard-appended-id"></a>`appended-id` | An appended range or a new file in a real store contains a session ID a fixture minted. |
| <a id="workflow-metrics-guard-named-file"></a>`named-file` | A file named for a fixture session ID exists in a real store's keyed trees. |
| <a id="workflow-metrics-guard-escaped-root"></a>`escaped-root` | A real store records a state root under the runner's temporary directory. |
| <a id="workflow-metrics-guard-unexpected"></a>`unexpected` | The guard itself raised (the line carries the error class and a compact trace), or strict mode turned an `unverified` result into a failure. |

For a suite that cannot use the fixtures, or for the manual smoke, the same
module has a shell entry (`bun tests/helpers/telemetry-env.ts --snapshot <file>`
and `--compare <file> [--ids <file>] [--harvest <dir>]...`).

Evidence level: the guard detects fixture-minted session IDs reaching the real
stores and rewrites of gstack-extend's append-only ledgers. A writer outside the
fixtures is covered by the entry-point inventory and its isolation repairs, not
by the guard. As of Track 31A that inventory is: every test that runs the
launcher's `start`, `finish` or `metrics` (the telemetry, telemetry-contract,
telemetry-doctor and workflow-metrics suites, and the skill telemetry blocks
they execute) does so through `makeTelemetryFixture`, whose child environment is
only a temporary `HOME` and `PATH`; the setup, update and init suites run with
their own temporary HOME and state directory and never call those operations; and
the documented examples that write follow the
[isolation prelude](#workflow-metrics-isolation).

<a id="workflow-metrics-span"></a>

### Recording a span at its boundary

The helper stamps each record with the UTC wall time at which it is appended;
a caller supplies no time. A span is therefore exactly as truthful as the moment
its two records are written, and a record written after the work reads as a
burst. These rules are stage-agnostic so a later stage can adopt them by
reference; `/review-and-prep` and `/ship-and-land` carry them in their own
"Workflow metrics" sections. Fixtures cannot observe agent timing, so the
rules are pinned by drift-locks and helper tests, and boundary truth is
confirmed only by the manual smoke below. Where upstream measures a duration
itself (pregate stage and lane times, upstream autoplan timing), that
measurement is authoritative: wrapper spans are orchestration boundaries.

<a id="workflow-metrics-boundary"></a>

**Boundary.** A step's `begin` is emitted in the tool call that starts its
work, ahead of the work's first command. Its `end` is emitted in the same call
right after the command returns, or, for work that returns later (a subagent, a
background command or an external result), in the first tool call after the
result arrives. Work with no command of its own (a completion audit, scope
reading, triage) gets a short dedicated call for its `begin` immediately before
the work and another for its `end` right after its result is decided. When
several voices are dispatched together, their `begin` records go one after
another in a single Bash call immediately before the one dispatch message,
never inside it; each voice's `end` goes in the first tool call after that
voice's own result arrives, and voices whose results arrive together end
together (parent-observed). A pass `started` precedes the dispatch of its
voices; each `attempt` and `voice-complete` is emitted as that voice's result is
consumed, and `completed` when the round closes. Every phase visit a stage
executes gets a span, except a `tests` lane inside a pregate run (see
[test time](#workflow-metrics-pregate-time)). A command that may outlast the
host's tool-call timeout, any background command and any subagent use the
[cross-call form](#workflow-metrics-span-cross-call): a same-call `end` that
runs in a backgrounded process would race the non-waiting run lock and drop as
`lock-busy`.

<a id="workflow-metrics-no-backfill"></a>

**No backfill.** Never write a `begin` or `end` for a boundary that has already
passed or has not happened yet. A missed `begin` leaves only the phase's
`decision`; if a step's `begin` was not `recorded`, `replayed` or reconciled
(`match`), emit no `end` for it. A missed `end` leaves the step open
(`missing-end`). A wait is ended `paused` only at an actual pause. A command
that fails, or hits its own timeout inside the call, ends `failed` in that call;
work the user stops ends `cancelled`; if the host kills the tool call so the
same-call `end` never runs, the step stays open.

<a id="workflow-metrics-replay"></a>

**Replay.** When a `begin` or `end` call returns `unconfirmed` or no envelope,
reconcile it once with `metrics read --event-id`. A `match` counts the record as
written and appends nothing; `absent` (or an unreadable snapshot) leaves the
boundary missing, because replaying later would stamp a later time. `decision`,
`pass` and `correction` keep the one-replay rule above, since no interval is
ever derived from their timestamps. The span library does this inside the same
call.

<a id="workflow-metrics-ids"></a>

**IDs.** Mint each new `event_id`, `step_id`, `pass_id` and `attempt_id` from a
random generator (`python3 -B -I -c 'import uuid;print(uuid.uuid4())'`, or
`uuidgen | tr A-Z a-z`) in the tool call that first uses it, and print it for
later reference. Never derive an ID from the session ID, a counter, another ID
or a typed pattern, and never reuse an ID for a different event or entity: a
step keeps its `step_id` across its `begin`, `end` and governing `decision`; a
pass and an attempt keep theirs; a replay keeps its `event_id`. Ledgers written
before this rule can hold hand-patterned IDs (for example one repeated digit or
a zero-padded counter) from real sessions. Those rows are real observations,
retained unchanged, and an ID's shape alone never classifies a row as
synthetic. The experimental [review-state derive](#review-state-derive) projection
instead uses deterministic UUIDv5 IDs for replay; this rule governs streamed
capture, not that projection.

<a id="workflow-metrics-id-shape"></a>

The shape criterion used to select ledgers worth tracing, which selects and
never attributes: a ledger row is selected when any UUID-formatted value in its
request satisfies at least one of (A) the first 8-hex group is one repeated hex
digit; (B) the last 12-hex group is a zero-padded counter (at least seven
leading zeros, then one to five hex digits); (C) it copies segments of the run's
own session UUID (the first or last group equals the session's group at the same
position, or at least two of the three middle groups do). The 2026-10-25 trace
applied it to every local ledger: 39 scanned, 3 selected, and each selected
ledger traced to a real wrapper session (a published preparation receipt, its
evidence copies and a stage-runs row), none to a test or example. That is why
the fix is the random-ID rule above. Revisit trigger: the criterion matches a
ledger whose records carry a `producer_version` above the release that ships
that rule; check it per record whenever the criterion is next run.

**Decisions.** The governing `RUN` decision of an executed phase visit is
emitted by the span's `begin` and shares its `step_id`. A second step in the
same visit (for example the full pregate run after its `--explain` probe) sets
`NODECISION=1`. A reused or inapplicable phase records a `REUSE` or `N/A`
decision with a fresh `step_id` and no span. A `tests` decision made inside a
pregate run carries the enclosing `pregate` step's `step_id`: it governs that
execution, so it reads as covered.

<a id="workflow-metrics-untimed"></a>

**Untimed visits.** A `RUN` decision is timed when a begun step of the same
phase has its `step_id` (a `tests` decision is also timed by a begun `pregate`
step it names). A decision that carries the `kind:"run"` step's ID is never
covered. Each remaining `RUN` decision is an untimed visit: the read adds it to
that phase's `unknown_durations`, `observed_wall_duration_ms` is `null` while
`unknown_durations` is above zero, and the run-level `unrecorded-work` reason
names it in the receipt's `unknown=` list. `REUSE` and `N/A` decisions add
nothing, and no stored row or schema value changes. A phase with `RUN` above
zero, `unknown_durations: 0` and a `null` duration was timed elsewhere (a
`tests` decision covered by its pregate step) or reused.

For records written by producer 0.50.0 or earlier, which gave decisions fresh
IDs, or with no readable `producer_version`, a decision may instead be offset
by one unpaired top-level step of the same phase (a step nested under a step of
its own phase never offsets); a mixed-version ledger offsets only its older
records.

<a id="workflow-metrics-read-semantics"></a>

Reads by this release and later pair decisions this way and count untimed
visits, so reads of old ledgers with untimed `RUN` visits now show a nonzero
`unknown_durations`, a `null` duration and `unrecorded-work`; consumers keyed on
the old zero will see that change. Stored rows are untouched. The launcher has
no `--version`: read the installed checkout's `VERSION` file for the reader's
version, and the release notes name the release that first counts untimed
visits.

<a id="workflow-metrics-span-same-call"></a>

**Same-call form.** `bin/lib/workflow-span.sh` is sourced into each Bash call
(the shell is new every call, so set the retained values first). It keeps the
launcher's always-exit-0 contract and the work's own exit status separate. Each
site writes three lines: begin, the work block, end.

~~~sh
GX_STAGE='review-and-prep'; GX_SID='<session ID the start printed>'; GX_CAPTURE=1; GX_LIB='<retained library path>'; GX_RUN='<run step_id>'
[ -f "$GX_LIB" ] && . "$GX_LIB" 2>/dev/null || { gx_span_begin() { :; }; gx_span_begin_wait() { :; }; gx_span_end() { :; }; }
gx_span_begin PHASE "$GX_RUN" phase
GX_E=$-; set +e; ( set -e -o pipefail; WORK ); rc=$?; case "$GX_E" in *e*) set -e ;; esac
gx_span_end "${GX_STEP:-}" "$rc"
(exit "$rc")
~~~

`GX_SID`, `GX_LIB` (the library's path) and `GX_RUN` (the run step's `step_id`)
are retained values; set `GX_CAPTURE=1` only when the run `begin` was `recorded`
or `replayed`, otherwise `0`, and the work still runs with no launcher call.
`PHASE` is a controlled phase; `phase` is the step kind (`phase`, `fix` or
`voice`; `gx_span_begin_wait CATEGORY "$GX_RUN"` opens a wait and emits no
decision). A fourth argument is a candidate `context` override object, and a
fourth argument to `gx_span_end` sets its outcome to `paused` or `cancelled`. `WORK` is
written inline, never through `eval`; it runs in a subshell with `errexit` and
`pipefail`, so a command that fails early in a list stops the list and yields
its nonzero status, and variables or `cd` made inside it do not persist (put any
later line that needs them inside the block). The call ends with
`(exit "$rc")` so its status equals the work's; a bare `exit` would end the
call's shell. The function prints `SPAN step=<id> phase=<phase> begin=<status>
end=pending`, then `SPAN step=<id> phase=<phase> begin=<status> end=<status|skipped>
rc=<n>`. Quote those lines in later calls. Any `begin=`, `end=` or `decision=`
value other than `recorded`, `replayed`, `match`, `pending` or `skipped`
makes the receipt carry `capture=partial (<reason>)`. The pattern is valid in
bash and zsh and avoids zsh's reserved `status` and `path`.

To obtain the retained library path, run once (with the run `begin`), resolving
the launcher through the telemetry helper:

~~~sh
_GE_BIN=$("$HOME/.gstack-extend/bin/telemetry-call" --resolve 2>/dev/null)
GX_LIB=$(if [ -n "$_GE_BIN" ]; then python3 -B -I -c 'import os,sys;print(os.path.join(os.path.dirname(os.path.realpath(sys.argv[1])),"lib","workflow-span.sh"))' "$_GE_BIN" 2>/dev/null; fi)
[ -f "$GX_LIB" ] || GX_LIB=; printf 'GX_LIB=%s\n' "$GX_LIB"
~~~

An empty `GX_LIB` (an older checkout) or a missing expected `SPAN` line leaves
span capture unavailable; with `GX_CAPTURE=1`, record `capture=partial
(library-unavailable or missing-span)` in the receipt and continue the workflow.

<a id="workflow-metrics-span-cross-call"></a>

**Cross-call form.** For a background command, a subagent return, commandless
work or any command that may outlast the host's tool-call timeout, the first call
emits the decision and `begin` and prints the `SPAN` line (`end=pending`); the
later call, in the first tool call after the result arrives, takes the step and
begin status from that line and emits only the `end`:

~~~sh
GX_STAGE='review-and-prep'; GX_SID='<session ID the start printed>'; GX_CAPTURE=1; GX_LIB='<retained library path>'; GX_RUN='<run step_id>'
[ -f "$GX_LIB" ] && . "$GX_LIB" 2>/dev/null || { gx_span_begin() { :; }; gx_span_begin_wait() { :; }; gx_span_end() { :; }; }
gx_span_begin PHASE "$GX_RUN" phase
# ... start the work (run it in the background) and end this call.
# First call after the completion notice, with the same first two lines:
# Set rc from the observed result in this new shell (0 for success, nonzero for failure).
# If the result is unknown, leave the span open; do not call gx_span_end.
gx_span_end 'STEP-FROM-THE-SPAN-LINE' "$rc" 'BEGIN-FROM-THE-SPAN-LINE'
~~~

A begin reconciled in a later call, or whose `begin=` is not `recorded`,
`replayed` or `match`, never gets an `end`. An empty or nonnumeric `rc` also
leaves the span open and prints `end=missing rc=unknown`; never infer success
from an unset variable in a new shell.

<a id="workflow-metrics-pregate-time"></a>

**Test time inside pregate.** A pregate run that executes the tests lane is one
`pregate` span; no `tests` child spans the whole run. The `tests` decision
carries the `pregate` step's `step_id`, so it reads covered. The authoritative
test-execution time for that run is pregate's own `stage2_ms` and per-check
`ms`, in the pregate record the wrappers already preserve with its path and
SHA-256:

~~~sh
python3 -B -I -c 'import json,sys;r=json.load(open(sys.argv[1]));print("stage2_ms",r.get("stage2_ms"));[print(c["id"],c.get("ms")) for c in r["checks"] if c.get("stage")=="tests"]' PREGATE_RECORD
~~~

A `tests` span is the wrapper's span wherever it runs a test command directly: a
fallback main-suite run after a pregate run, and any run without a pregate
runner, gets its own `tests` span.

<a id="workflow-metrics-voice-begin"></a>

**Voice timing.** A voice `begin`, emitted in the Bash call before the one
dispatch message, includes the time spent writing that dispatch; its `end` is
parent-observed when the voice's result arrives. The manual smoke records the
delta between each voice `begin` and its dispatch tool call's own timestamp.

### Diagnostic reasons

Each reason has one fixed action; messages contain no copied user text.

| Reason | Action |
|---|---|
| <a id="workflow-metrics-capture-disabled"></a>`capture-disabled` | None needed; detailed capture is off. |
| <a id="workflow-metrics-invalid-input"></a>`invalid-input` | Send one valid object (the diagnostic names the field/constraint and safe counts); see `metrics <operation> --help`. |
| <a id="workflow-metrics-unsupported-version"></a>`unsupported-version` | Use request `v:1` or upgrade gstack-extend. A `pass` also accepts `v:2` for attribution, `v:3` for delegated attempts and `v:4` for finding identities. |
| <a id="workflow-metrics-identity-missing"></a>`identity-missing` | Provide the original start ID, or continue unavailable; never start or adopt another legacy run for metrics. |
| <a id="workflow-metrics-identity-mismatch"></a>`identity-mismatch` | Use this invocation's ID in its own checkout/stage, or continue unavailable. |
| <a id="workflow-metrics-ambiguous-binding"></a>`ambiguous-binding` | Run the first metrics call from the same git checkout as the legacy start, or continue unavailable. |
| <a id="workflow-metrics-capture-missing"></a>`capture-missing` | No bound run exists for that ID; continue without capture. |
| <a id="workflow-metrics-unsafe-path"></a>`unsafe-path` | Inspect the configured state root yourself; the helper never chmods, moves or deletes. |
| <a id="workflow-metrics-io-error"></a>`io-error` | Inspect the configured state root; continue the workflow without this capture. Reconcile an `unconfirmed` write by [targeted read](#workflow-metrics-replay); absent `begin`/`end` boundaries stay missing, while `decision`/`pass`/`correction` allow one identical replay. |
| <a id="workflow-metrics-lock-busy"></a>`lock-busy` | Drop this capture attempt; do not retry it. |
| <a id="workflow-metrics-capacity"></a>`capacity` | Mark capture partial and continue; do not truncate the run file. |
| <a id="workflow-metrics-malformed-record"></a>`malformed-record` | Mark capture partial and continue; do not repair the run file in place. A read also returns it when stored records contradict or orphan each other; `data.unknown_reasons` names which. |
| <a id="workflow-metrics-partial-tail"></a>`partial-tail` | Mark capture partial and continue; never append behind torn bytes. |
| <a id="workflow-metrics-event-conflict"></a>`event-conflict` | The original event stands; changed content is a new caller decision, never an overwrite. |
| <a id="workflow-metrics-clock-invalid"></a>`clock-invalid` | Treat the affected duration as unknown; wall time is clock-sensitive. |
| <a id="workflow-metrics-candidate-changed"></a>`candidate-changed` | Start a new pass for the new candidate; observed wall time stays labelled mixed. |

<a id="workflow-metrics-overhead"></a>

### Overhead qualification

Helper runtime only — it excludes added model turns and host transport, which
fixtures cannot establish; those are observed (or left explicitly unqualified)
by the installed smoke below. Method: five warmups, then 30 interleaved
samples per scenario on one named machine/revision, reporting raw values'
nearest-rank p50/p95 and peak RSS. The healthy-local p95 target of 100 ms per
invocation is a target, not a gate or a measured guarantee. Results from the
Track 24A implementation exercise are recorded with the implementation
handoff (machine, OS/Python/filesystem, revision, per-scenario p50/p95 and
peak RSS, and unchanged legacy start/finish timings on base versus branch);
rerun the exercise on your machine before quoting any number as yours.

A span adds records, not turns, where it can: a command step's records share
its own call; commandless steps and subagent-return ends add one short call each;
each helper record costs the measured launcher time reported below. The installed
smoke records the added calls and turns.

One measured run (macOS 27 arm64, Python 3.15.0, APFS, revision 6f94155 plus
the uncommitted Track 24A change; real launcher subprocess per sample, so
every figure includes Python and `telemetry.py` startup): disabled producer
p50 163 ms / p95 194 ms; normal append 163/225 ms; near-cap append (4,000
seeded records) 231/270 ms; contended append 163/239 ms; normal read
163/250 ms; near-cap read 237/335 ms; peak RSS ≈28 MB (append) and ≈43 MB
(near-cap read). Unchanged legacy paths on the same machine: start p50
155→156 ms and finish 178→178 ms (base→branch), so the dispatch adds no
measurable legacy cost. The 100 ms p95 target was **not met in this run, and
neither was the pre-existing launcher invocation** (legacy start p95
171–228 ms). Machine load was not controlled, so absolute figures may be high;
the interleaved base/branch comparison is the part to rely on. The marginal
metrics cost is ≈0 ms at normal run sizes and ≈70 ms of record scanning near
the 4,096-record cap. That is reported, not gated: no index, split or weakened
guarantee follows from it.

### Installed two-wrapper smoke (manual, separate from fixtures)

Fixture success is not host acceptance. On a real host/harness combo, run
each wrapper once on a throwaway branch/PR and record, per wrapper: the exact
retained session ID and its bound run; one observed phase interval; one
`REUSE` decision with no new interval; one wait (manual pause or external
review); one retry/correction when the run naturally has one; the receipt
metrics line; and a deliberate missing-capture case
(`GSTACK_EXTEND_WORKFLOW_METRICS=off`, and a run whose retained ID was lost, for
example after context compaction)
read as disabled/unknown rather than zero. Also record the added tool calls
and agent turns versus the same workflow with capture disabled, noting which
metrics calls shared an existing tool call; where a comparable enabled/disabled
run is not practical, mark end-to-end overhead unqualified. File the result
with host, harness and gstack-extend versions beside the workflow's other
acceptance evidence; no part of this smoke is a release or 1.0 gate.

Run the smoke with isolated destinations for both gstack-extend and upstream
state, and bracket it with the [real-store guard](#workflow-metrics-guard)'s
snapshot and compare. The host smoke prelude keeps your real HOME, so the host
keeps its configuration, sign-in and installed skills; it moves only the state
directories. Run it from the gstack-extend checkout, in the shell that launches
the host. First set `GSP` to the absolute path of `bin/gstack-paths` in the
active host's installed gstack checkout; use that installation even for a custom
host profile. The prelude verifies it before changing the destinations:

~~~sh
gx_prepare_smoke() {
  local _gx_source _gx_snapdir _gx_ext _gx_up _gx_dir _gx_resolved
  [ -x "$GSP" ] && _gx_source="$("$GSP" --get GSTACK_STATE_ROOT)" && [ -d "$_gx_source" ] || return 1
  _gx_snapdir="$(mktemp -d)" || return 1
  _gx_ext="$(mktemp -d)" || return 1
  _gx_up="$(mktemp -d)" || return 1
  for _gx_dir in "$_gx_snapdir" "$_gx_ext" "$_gx_up"; do
    case "$_gx_dir" in /*) [ -d "$_gx_dir" ] || return 1 ;; *) return 1 ;; esac
  done
  [ "$_gx_ext" != "$_gx_up" ] && [ "$_gx_ext" != "$_gx_source" ] && [ "$_gx_up" != "$_gx_source" ] || return 1
  bun tests/helpers/telemetry-env.ts --snapshot "$_gx_snapdir/real-stores.snapshot" && [ -s "$_gx_snapdir/real-stores.snapshot" ] || return 1
  # Copy only configuration and first-run prompt markers, never credentials, profiles or caches.
  if [ -f "$_gx_source/config.yaml" ]; then cp "$_gx_source/config.yaml" "$_gx_up/" || return 1; fi
  # Bash leaves unmatched globs literal, including when the launching shell is zsh.
  bash -c 'for f in "$1"/.*-prompted "$1"/.*-seen "$1"/.*-shown; do if [ -f "$f" ]; then cp "$f" "$2/" || exit 1; fi; done' smoke "$_gx_source" "$_gx_up" || return 1
  _gx_resolved="$(GSTACK_STATE_ROOT="$_gx_up" GSTACK_STATE_DIR="$_gx_up" "$GSP" --get GSTACK_STATE_ROOT)" || return 1
  [ "$_gx_resolved" = "$_gx_up" ] || return 1
  # Publish destinations only after every prerequisite succeeds. Preserve host profile variables.
  SNAP="$_gx_snapdir/real-stores.snapshot" EXT_ISO="$_gx_ext" UP_ISO="$_gx_up"
  export GSTACK_EXTEND_STATE_DIR="$EXT_ISO" GSTACK_STATE_ROOT="$UP_ISO" GSTACK_STATE_DIR="$UP_ISO"
  unset GSTACK_HOME GSTACK_DIR CLAUDE_PLUGIN_DATA CLAUDE_PLUGIN_ROOT
}
if gx_prepare_smoke; then
  printf 'SMOKE_READY: isolated state prepared; launch the host from this shell.\n'
else
  printf 'Smoke setup failed; do not launch the host. State destinations were not changed.\n' >&2
  false
fi
~~~

Only after `SMOKE_READY`, launch the host from that shell and run each wrapper
once. If setup fails, fix the reported prerequisite and rerun it first. A host that cannot
pass these variables through reports its smoke as unverified and is not run
against the real stores. Afterwards compare, with the overrides removed so the
guard reads your real stores (the run's session IDs are harvested from the
isolated directories, and none may appear in a real store):

~~~sh
( unset GSTACK_EXTEND_STATE_DIR GSTACK_STATE_ROOT GSTACK_STATE_DIR
  bun tests/helpers/telemetry-env.ts --compare "$SNAP" --harvest "$EXT_ISO" --harvest "$UP_ISO" )
~~~

On a host whose local session log carries tool-call timestamps (Claude Code),
also compare each span's `begin` and `end` with the timestamps of the tool calls
that contain them, and each voice `begin` with its dispatch tool call's own
timestamp ([voice timing](#workflow-metrics-voice-begin)). Read only the smoke
session's own tool-call IDs and timestamps; this field-only command prints
nothing else and never content:

~~~sh
python3 -B -I -c 'import json,sys
for line in open(sys.argv[1]):
    try:
        entry = json.loads(line)
    except ValueError:
        continue
    content = (entry.get("message") or {}).get("content")
    for item in content if isinstance(content, list) else []:
        if isinstance(item, dict) and item.get("type") in ("tool_use", "tool_result"):
            print(item["type"], item.get("id") or item.get("tool_use_id"), entry.get("timestamp"))' SMOKE_SESSION_LOG
~~~

Report the deltas and any missing span. Other hosts' boundary timing stays
unvalidated. Fixtures cannot observe agent timing, so this smoke, the
drift-locked rules and the helper tests are the whole evidence for boundary
truth, and the report says so.

## Reviewer join file

`/review-and-prep` and `/ship-and-land` append one JSON line per reviewer
attempt and outside call to `voices.jsonl` in the workflow's evidence
directory (a unique branch/invocation subdirectory under an existing
`<state-root>/projects/<slug>/<stage>/`, otherwise `~/scratch/<stage>/`, where
`<stage>` is `review-and-prep` or `ship-and-land`, and `<state-root>` is the
[state root](workflow-handoffs.md#state-root)). It lets a consumer that
reads the harness's own session logs attribute each reviewer's tokens to its
part exactly, instead of matching task names by keyword. The agent writes it
from what it observed; no helper validates it. It is optional, local and
best-effort: a missing or failed write never changes a review, a gate or a
handoff, and the file is never uploaded, put in a PR body or quoted in a
receipt (a receipt may name its local path). It is separate from the
workflow-metrics ledger, whose v1 records accept no extra keys; finish usage
capture joins to it and to stage-runs by `session_id`, with no stage-row field.

| Field | Value |
|---|---|
| `v` | `1` |
| `stage` | `review-and-prep` or `ship-and-land` |
| `recorded_at` | UTC time the line was written |
| `pr` | `<owner/repo>#<number>`, or null before a PR exists |
| `head` | candidate HEAD, 40 hex, or null |
| `candidate` | the pass's candidate snapshot SHA when one was taken, else null |
| `pass`, `attempt` | 1-based pass number in this invocation and attempt number for this voice |
| `scope` | `full` or `delta` |
| `voice_id` | the workflow-metrics voice ID when captured, otherwise the reviewer's name (`testing`, `red-team`, `adversarial-native`, `outside-challenge`, `documentation-audit`, ...) |
| `host` | `claude`, `codex`, `cursor`, `opencode` or `unknown` |
| `subagent_ref` | `{kind, id, name}`: `kind` is `thread-id`, `agent-id`, `outside-process` or `none`; `id` is the identifier the spawn result or outside command returned; `name` is the task name the dispatcher used |
| `dispatched_at`, `returned_at` | UTC times the parent observed, or null |
| `time_basis` | `parent-observed`: under parallel dispatch these bound the wait, not the reviewer's own runtime |
| `outcome` | `completed`, `failed`, `partial` or `unknown` |
| `metrics` | `{session_id, pass_id, attempt_id}` of the matching workflow-metrics records, or null |
| `unknown_reason` | null, `not-reported`, `not-named` or `capture-missing` |
| `outside` | Optional content-free Claude Code adapter measurement, described below; absent for other attempts |
| `delegate` | Optional content-free delegated-part measurement: the [runner](delegated-review.md)'s `call_id`, `provider`, `model`, `replay`, `dispatched`, `parse`, `verdict`, `outcome`, `fallback_reason`, `wall_ms` and the four token counts (null when unreported); absent for other attempts |

The [bounded outside adapter](outside-review.md) supplies `outside` with
`call_id` (SHA-256), `phase` (`challenge` or `structured`), `replay`, `dispatched`
(whether this invocation actually sent the call), `state_error` (operation or
null), and `parse`
(`valid`, `recovered`, `failed`, `not-applicable`), `credited`, and `verdict`.
`prompt` contains `supplied_bytes`, `sections` (`diff`, `criteria`, `instructions`,
`other_context`), `shared_prefix_bytes`, `shared_prefix_sha256`, and
`provider_overhead_bytes: null`. Counts are UTF-8 bytes of serialized sections;
instructions include delimiters, policy, scope metadata and the task message,
so the four section sizes sum exactly to supplied bytes. They are not token
estimates and exclude unobservable CLI/provider overhead. No content is stored.
The optional `cache_read_input_tokens`, `cache_creation_input_tokens`,
`input_tokens` and `output_tokens` are provider-reported nonnegative counts or
null. A replay is local reclassification of the original attempt, not another
paid call; retain its original attempt row instead of counting it twice.
`parse: failed` is missing coverage even though transport completed. These
fields add no keys to workflow-metrics or stage-runs schemas.

When the host's spawn tool takes a name, the dispatcher names each reviewer
`<voice_id>_p<pass>_a<attempt>`, so a harness log that records the name still joins when
the spawn result returns no identifier. Normalize the name to the host's allowed
characters (lowercase letters, digits and underscores on Codex), preserve the
original `voice_id`, and record the actual dispatched name. Values come from tool results and
variables the harness exports, never from credential files or process
listings.

```json
{"v":1,"stage":"review-and-prep","recorded_at":"2026-10-20T21:04:11Z","pr":"example-org/example-repo#42","head":"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1","candidate":null,"pass":2,"attempt":1,"scope":"delta","voice_id":"testing","host":"codex","subagent_ref":{"kind":"thread-id","id":"019a0000-0000-7000-8000-000000000000","name":"testing_p2_a1"},"dispatched_at":"2026-10-20T21:01:02Z","returned_at":"2026-10-20T21:04:09Z","time_basis":"parent-observed","outcome":"completed","metrics":null,"unknown_reason":null}
```

## Execution provenance

skill-usage.jsonl has no model or agent field, and gstack-skill-start drops its
`--model` argument (upstream), so no gstack row says which vendor ran a stage.
When provenance is on and the append succeeds, finish appends one row to
`$GSTACK_EXTEND_STATE_DIR/analytics/stage-runs/<host>.jsonl` (default
`$HOME/.gstack-extend/analytics/stage-runs/<host>.jsonl`, where `<host>` is the
configured `host_id` or the sanitized lowercase short nodename from
`os.uname().nodename`, or `unknown-host` when unavailable; historical rows remain in
`$GSTACK_EXTEND_STATE_DIR/analytics/stage-runs.jsonl`). **The files are local-only**:
gstack-telemetry-sync never reads them, so branch and work item never leave the
machine. Each file is created mode 0600; new directory permissions follow the
process umask. A symlink, FIFO, or extra hard link at the file path, or a symlink
at `stage-runs/` itself, is not written. A symlinked `analytics/` directory remains
supported. The provenance config and the finish handoff are read the same way,
so none of those stand-ins can stall a skill.

The machine-readable contract is [stage-runs.schema.json](stage-runs.schema.json),
a self-contained JSON Schema (draft-07) for gstack-extend's own hand-run rows
(`source` `gstack-extend`, `rung` 0); [Schema validation](#schema-validation)
shows how to check a ledger against it. External callers can join these rows by
session_id and write their own source labels under their own contracts. The
table below is the reader's reference; the schema is authoritative where they differ.

| Field | Hand-run value |
|---|---|
| `stage` | Skill name without `extend:`, e.g. `roadmap` |
| `agent` | `claude`, `codex`, `grok`, `muse`, or `antigravity`; null when unverifiable; historical rows may carry `cursor` |
| `model` | Model ID from detection, a finish flag, or `GSTACK_EXTEND_MODEL`; see `model_source` |
| `effort` | Effort level from detection, a finish flag, or `GSTACK_EXTEND_EFFORT`, in that source's vocabulary (`xhigh`, `high`); see `effort_source` |
| `rung` | Always 0: a hand-run skill has no fallback chain |
| `outcome` | `success`, `error`, `abort`, `blocked` or `unknown`; a paused segment ends blocked (see Paused and resumed segments in the join contract); this producer maps other values to unknown |
| `started_at` | UTC start; null when an explicit `--start` or a legacy `--duration` cannot be represented as a UTC time |
| `duration_s` | Session wall-clock seconds including human waits, never capped |
| `session_id` | Wrapper-issued IDs are `extend-<uuid>`; an explicit `--session-id` can be any valid ID |
| `repo` | origin's owner/name (never its host or credentials); the root's name without a parseable origin; null outside git or when git cannot be read |
| `branch` | Branch at finish; null outside git or when detached |
| `work_item` | The launcher's key: finish's `--work-item`, else the value start saved from `GSTACK_EXTEND_WORK_ITEM`, else that variable at finish; null when none is valid |
| `source` | `gstack-extend`: the writer label, which any caller can choose |
| `route` | `cli`, `sdk`, or `unknown`; v2/v3 rows may carry historical `conductor` |
| `entrypoint_raw` | The selected harness entrypoint marker, when present |
| `schema_version` | `4`: the row format, not a release |
| `producer_version` | Release in the VERSION file of the gstack-extend installation that constructed the row; null when unknown |
| `agent_source` | `flag`, `detected`, or `unknown`: where `agent` came from |
| `model_source` | `flag`, `detected`, `requested`, or `unknown`: where `model` came from |
| `effort_source` | `flag`, `detected`, `requested`, or `unknown`: where `effort` came from |
| `workspace_host` | `GSTACK_EXTEND_WORKSPACE_OWNER` label (1–200 printable Unicode code points, not blank), or null; see [Host attribution](#host-attribution) |
| `run_mode` | `user-directed`, `orchestrated`, or `unknown`: whether the run was driven interactively by a user or launched by an orchestrator; see [Run mode](#run-mode) |
| `run_mode_source` | `session-kind`, `work-item`, `run-mode-env`, `unrecognized-run-mode-env`, `launcher-state-root`, `malformed-signal`, `host-managed-workspace`, `cli`, `paseo-entrypoint`, `terminal-session`, `host-app-session`, `entrypoint-unqualified`, `entrypoint-unavailable`, `harness-unqualified`, or `no-harness`: which signal decided `run_mode` (`cli` and `paseo-entrypoint` are Claude's legacy equivalents of `terminal-session` and `host-app-session`); see [Run mode](#run-mode) |
| `questions` | Non-negative integer count of distinct `AskUserQuestion` tool-use blocks in the stage window on Claude Code for non-orchestrated runs, or null; see [Hand-run usability signals](#hand-run-usability-signals) |
| `user_wait_s` | Non-negative integer rounded total seconds waiting on `AskUserQuestion` tool results and post-`end_turn` human resumes in the stage window on Claude Code for non-orchestrated runs, or null; see [Hand-run usability signals](#hand-run-usability-signals) |
| `resumes` | Non-negative integer count of in-window human prompts immediately following an `end_turn` assistant record on Claude Code for non-orchestrated runs, or null; see [Hand-run usability signals](#hand-run-usability-signals) |
| `user_signals_source` | `session-log`, `orchestrated`, `no-harness`, `harness-unsupported`, or `session-log-unavailable`: where `questions`, `user_wait_s`, and `resumes` came from; see [Hand-run usability signals](#hand-run-usability-signals) |
| `blocked_reason` | Token matching `[a-z0-9][a-z0-9-]{0,63}` from `--blocked-reason` when `outcome` is `blocked` and `run_mode` is not `orchestrated`, else null |
| `blocked_reason_source` | `flag`, `not-blocked`, `not-supplied`, or `orchestrated`: where `blocked_reason` came from |

**Work item.** `work_item` resolves in this order: a valid `--work-item` flag, then the
value start saved in the handoff from `GSTACK_EXTEND_WORK_ITEM`, then that variable in
the finish environment, else null. Every source must be 1 to 200 printable characters
(the flag's bound); a rejected one counts as absent, and debug mode names the source and
the bound it failed. The saved value always beats the finish environment, so a finish
under another launcher's variable can only tag a run that saved nothing (a legacy or
hand-started run). A run started by hand, with no flag and no variable at start or
finish, keeps null. A saved retry row keeps the work item of its first construction. The
value stays local: the handoff, stage-runs, and start's `GE_TELEMETRY:` line; it is
removed from the environment of the delegated skill-usage logger and never forwarded.
See the [quick-start](#work-item-and-launcher-quick-start).

**Requested model and effort.** Set `GSTACK_EXTEND_MODEL` and `GSTACK_EXTEND_EFFORT` in the
agent's environment before the harness starts. Finish reads them from its own environment when
it constructs the row; start does not save them. Each variable fills only a `model` or `effort`
still null after detection and finish flags, with source `requested`. Each value must be 1 to
200 printable characters and must not be blank; a rejected value counts as absent, and debug mode prints a line
naming the variable and the bound, never the value. A saved retry row keeps its first
construction. Nested harnesses and subagents inherit the variables, so `requested` states the
launch request, not which harness served it. Configured defaults are never read.

<a id="host-attribution"></a>

### Host attribution

`workspace_host` is separate from the executing harness (`agent`) and
launch classifier (`route`/`entrypoint_raw`). At the first finish that constructs
a v4 row, only `GSTACK_EXTEND_WORKSPACE_OWNER` supplies `workspace_host`
([Orchestration contract](orchestration-contract.md#what-a-host-or-orchestrator-provides)).
When the variable is unset or empty, `workspace_host` is `null`. When it is set,
its value is copied verbatim if `clean()` accepts it: 1–200 printable Unicode
code points, not blank, with outer spaces preserved. A non-empty value that fails
`clean()` yields `null` and emits a value-free debug trace
with code `HOST_LABEL_INVALID`, the variable name, its validation rule and the null result.
The draft-07 label constraints use Unicode categories and code-point length. Tests
compare the supported Python/Bun runtimes on a bounded corpus; they do not prove
equivalence across every Unicode-version pair. A plain hand-run has `null`
`workspace_host`. `PASEO_HOME`, default/custom/configured worktree roots,
arbitrary cwd and lookalike directory names never establish a launch.

Historical v2 and v3 rows recorded `workspace_host` (`paseo`, `conductor`, or
`unknown`) and `host_agent_id` from `PASEO_AGENT_ID` (Paseo commit
[14e638451652e443ac8b9f74c50c9bfd4b967cb6](https://github.com/getpaseo/paseo/blob/14e638451652e443ac8b9f74c50c9bfd4b967cb6/packages/server/src/server/agent/agent-manager.ts),
`buildLaunchContext` exporting `PASEO_AGENT_ID`) and Conductor's
[environment-variable contract](https://www.conductor.build/docs/reference/environment-variables)
(`CONDUCTOR_SESSION_ID`). Those rows remain valid under the v2 and v3 schema
branches, and saved v2/v3 retry rows keep their original construction. The v4
writer removes `host_agent_id` and no longer reads `PASEO_AGENT_ID` or
`CONDUCTOR_SESSION_ID`. Environment assertions are local attribution, not authentication,
permission or ownership. They describe the constructing process's inherited context,
not guaranteed identity at start. No host state is saved by start.

Host attribution is independent of harness, model or route evidence. Route cannot
replace `workspace_host`. Debug-only `HOST_LABEL_INVALID` names the variable,
rule and resulting `workspace_host=null` class, never raw values. Saved replay
cannot repair attribution. Ask the launcher owner for the correct original
context on the next new invocation; never invent a label or rewrite a saved row.
Quiet mode remains silent and optional telemetry remains nonfatal.

<a id="run-mode"></a>

### Run mode

`run_mode` and `run_mode_source` classify whether a stage run was driven interactively
by a user (`user-directed`), launched by an orchestrator (`orchestrated`), or lacks
sufficient evidence (`unknown`). One by-hand rule applies to every harness: a
detected harness, launch-surface evidence of a terminal or orchestrator-host
session from the detected session's own environment or named session log, and no
orchestration or workspace-owner signal give `user-directed`, with
`run_mode_source` naming the evidence.

Each qualified harness provides one evidence reader that maps raw evidence from
the detected session's own environment or its own named regular session log
(read within the first 64 KiB, `LOG_HEAD_BYTES`, from inside the harness's
configured home, which must be absolute, never through a linked directory or log
inside that home, and never from a sibling log, a non-regular file or directory presence) onto two shared launch-surface
classes:

- `terminal` — the session's own evidence matches the harness's terminal rule,
  recording `run_mode: "user-directed"` and `run_mode_source: "terminal-session"`
  (`"cli"` for Claude). The table below shows which launch surfaces share that
  evidence, including Antigravity's headless print mode.
- `host-app` — the session's own evidence names an orchestrator-host client in
  the shared host table (`HOST_APP_CLIENTS` in `bin/lib/telemetry.py`, compared
  exactly and case-sensitively as one provider of orchestrator-host evidence under
  [SPEC O4.2](SPEC.md#o4-publish-the-orchestration-contract)), recording
  `run_mode: "user-directed"` and `run_mode_source: "host-app-session"`
  (`"paseo-entrypoint"` for Claude). `HOST_APP_CLIENTS` is the only place that
  lists which client names mean a host app.

Claude's `"cli"` and `"paseo-entrypoint"` are the legacy equivalents of
`"terminal-session"` and `"host-app-session"`. Claude keeps its existing
`entrypoint_raw` field and maps `CLAUDE_CODE_ENTRYPOINT=Paseo` in its reader.
Codex, Grok Build, Muse, and Antigravity launch-surface fields stay in their session logs. Telemetry emits only
the mapped source and omits the raw log values from debug traces. A log read
failure yields `unknown` and finish continues.

Finish evaluates signals in this exact 10-rule precedence:

1. `GSTACK_SESSION_KIND` equal to `spawned` or `unattended` → `orchestrated` / `session-kind`.
2. An accepted launcher work item saved at start from `GSTACK_EXTEND_WORK_ITEM`, else supplied by that variable at finish → `orchestrated` / `work-item`. A manual `--work-item` finish flag alone does not classify a run as orchestrated.
3. `GSTACK_EXTEND_RUN_MODE=orchestrated` → `orchestrated` / `run-mode-env`.
4. Any other non-empty `GSTACK_EXTEND_RUN_MODE` → `unknown` / `unrecognized-run-mode-env`.
5. A non-default absolute `GSTACK_HOME` (normalized path different from `$HOME/.gstack`) → `unknown` / `launcher-state-root`.
6. A malformed non-empty `GSTACK_SESSION_KIND`, a rejected saved or finish-environment `GSTACK_EXTEND_WORK_ITEM`, or a relative non-empty `GSTACK_HOME` → `unknown` / `malformed-signal`.
7. Any non-empty `GSTACK_EXTEND_WORKSPACE_OWNER`, including whitespace-only or malformed values → `unknown` / `host-managed-workspace`. A host-managed checkout without an orchestration signal is not proof of hand use, even when its attribution label is rejected.
8. No detected harness (including runs from unsupported harnesses and non-orchestrated `review-state derive` projections where `derived=True`) → `unknown` / `no-harness`.
9. Detected and final harness differ (an `--agent` override to or from another harness), or the detected harness has no launch-surface reader (all five supported harnesses now provide a reader; historical pre-`v0.104.0` Muse rows and pre-reader Grok rows remain as recorded) → `unknown` / `harness-unqualified`.
10. Detected and final harness match and have a launch-surface reader (`claude`, `codex`, `grok`, `muse`, `antigravity`): the reader returns no class (evidence missing, unclean, unreadable, past the 64 KiB `LOG_HEAD_BYTES` head-read bound, reached through a link inside the harness's configured home or under a relative one, from a non-regular file, or the reader raised) → `unknown` / `entrypoint-unavailable`; the reader returns `other` (a surface the harness can identify as unqualified, such as an SDK launch or a subagent) → `unknown` / `entrypoint-unqualified`; the reader returns `terminal` → `user-directed` / `terminal-session` (`cli` for Claude); the reader returns `host-app` → `user-directed` / `host-app-session` (`paseo-entrypoint` for Claude).

`PASEO_AGENT_ID` is never read: Paseo sets it for every agent it launches, so it
cannot distinguish the owner's hand session in the Paseo app from an
orchestrated worker launched through Paseo. The run-mode signal separates them.
An orchestrator that launches workers through an orchestrator host or a terminal
entrypoint without setting `GSTACK_EXTEND_RUN_MODE=orchestrated` (or
`GSTACK_EXTEND_WORKSPACE_OWNER`, `GSTACK_EXTEND_WORK_ITEM`, or
`GSTACK_SESSION_KIND=spawned|unattended`) will have those workers counted as
`user-directed` (`terminal-session`, `host-app-session`, `cli`, or
`paseo-entrypoint`); `run_mode_source` shows why each row got its mode.
Codex's rollout header records the thread's creation surface. In
[Codex CLI 0.170.0](https://github.com/openai/codex/blob/rust-v0.170.0/codex-rs/rollout/src/recorder.rs#L1020-L1032),
resuming a thread appends to its existing rollout without a fresh header, so a
resumed thread keeps its creation class: a thread started in the TUI and resumed
with `codex exec resume` reads `terminal-session`, and one started with
`codex exec` and resumed in the TUI reads `entrypoint-unqualified`. A launcher
(an orchestrator or a script) that resumes a thread must supply a run-mode
signal. Muse's open record likewise supplies the recorded client for the
named session, so orchestrators must signal every launch, including a reopen.
Antigravity's observed Paseo ACP (`agy acp`) and headless `agy -p` / stream-JSON
print sessions share the `transcript.jsonl` step-0 record
`("USER_INPUT", "USER_EXPLICIT")`. The terminal TUI classification uses
fixtures with that same record and awaits a live readback. Automated print
launches must set `GSTACK_EXTEND_RUN_MODE=orchestrated`,
`GSTACK_SESSION_KIND=spawned|unattended`, or `GSTACK_EXTEND_WORK_ITEM` to count
as orchestrated. A workspace-owner signal alone keeps the mode `unknown`.
Historical v3 rows that recorded `run_mode_source` `Paseo`, `sdk-cli`, `sdk-ts`,
`acp`, or `none` remain valid under the v3 schema branch. The classifier never
inspects parent process command lines or orchestrator directories. Hand-use
capture is qualified by real readbacks for the owner's observed Claude `cli` and
`paseo-entrypoint` launch types plus an orchestrated interactive run, while
non-Claude classifications (`codex` `terminal-session`, `grok` `terminal-session`,
`muse` `host-app-session`, and `antigravity` `terminal-session`) are fixture-qualified
until their post-merge by-hand readbacks. Antigravity's evidence is summarized
below. See [the hand-use record](acceptance/hand-use-telemetry.md) for dated
readbacks, the earlier harness inventory, and upstream request status. This is
not fleet-wide SPEC O6 acceptance.

| Harness | Detection | Evidence read by reader | What maps to `terminal` (`terminal-session`; Claude `cli`) | What maps to `host-app` (`host-app-session`; Claude `paseo-entrypoint`) | Reason for any class that cannot qualify |
|---|---|---|---|---|---|
| `claude` | `CLAUDECODE=1` or non-empty `CLAUDE_CODE_SESSION_ID`; model and effort from `$CLAUDE_CONFIG_DIR/projects/*/<session>.jsonl` (default `~/.claude`) | `CLAUDE_CODE_ENTRYPOINT` from the detected session's environment (`clean(raw) == raw`) | `CLAUDE_CODE_ENTRYPOINT=cli` → `user-directed` / `cli` (legacy mapping for `terminal-session`; qualified by real readback) | `CLAUDE_CODE_ENTRYPOINT=Paseo` → `user-directed` / `paseo-entrypoint` (legacy mapping for `host-app-session`; qualified by real readback) | Both classes qualify. Any other clean `CLAUDE_CODE_ENTRYPOINT` (`sdk-*`, `acp`, `claude-desktop`, `claude-vscode`, `remote-daemon`, `github-action`, lowercase `paseo`, …) maps to `other` (`unknown` / `entrypoint-unqualified`); missing, empty or unclean values return no class (`unknown` / `entrypoint-unavailable`) |
| `grok` | Valid `GROK_SESSION_ID` or `GROK_AGENT=1` (non-`"1"` profile names ignored); model and effort from `$GROK_HOME/sessions/<encoded-cwd>/<session>/{events.jsonl,summary.json}` (default `~/.grok`). Grok's local shell tool (`run_terminal_command`, observed on terminal CLI and Paseo `grok acp` with `grok 1.0.92`) exports Grok markers, while ACP `terminal/create` without marker forwarding remains unmarked (`agent: null`, `unknown` / `no-harness`) | `prompt_context.json` (`audience`, `is_non_interactive`) and, when present, `summary.json` (`session_kind`, plus `info.id` matching the session directory name when present) within `LOG_HEAD_BYTES` (64 KiB) under an absolute `GROK_HOME` (default `$HOME/.grok`), opened without following links below `GROK_HOME`, for the named `GROK_SESSION_ID` session or (when `GROK_SESSION_ID` is absent and `GROK_AGENT=1`) the sole regular session whose `events.jsonl` was touched since stage start | `prompt_context.json` `audience == "primary"` and `is_non_interactive` equal to `false`, with `summary.json` absent or `session_kind` unset → `user-directed` / `terminal-session` (fixture-qualified; post-merge readback pending). Covers both terminal CLI and host-app Paseo `grok acp` sessions, which share the same `prompt_context.json` shape without recording a host client name | None (unqualified separately — Paseo `grok acp` does not persist a host client name in Grok's session files and maps to `terminal-session`) | `host-app` cannot qualify separately because `grok acp` does not record a host client name in `prompt_context.json`, `summary.json`, or `events.jsonl`. `is_non_interactive: true`, any clean `audience != "primary"` (such as `"subagent"`), or any non-null `summary.json` `session_kind` (`"headless"`, `"subagent"`) maps to `other` (`unknown` / `entrypoint-unqualified`). Missing, unreadable, malformed, or over-bound `prompt_context.json` (or unreadable, malformed, linked, over-bound, or session-mismatched `summary.json`), non-boolean `is_non_interactive`, missing, unclean, or whitespace-padded `audience`, a linked directory or file inside `GROK_HOME`, a relative `GROK_HOME` (or relative `HOME` without `GROK_HOME`), an invalid non-empty `GROK_SESSION_ID`, or zero or multiple active sessions when `GROK_SESSION_ID` is absent return no class (`unknown` / `entrypoint-unavailable`). ACP `terminal/create` without forwarded markers remains unmarked (`no-harness`) |
| `codex` | Non-empty `CODEX_THREAD_ID`; model and effort from `$CODEX_HOME/sessions/YYYY/MM/DD/rollout-*-<thread>.jsonl` (default `~/.codex`) | First `type: "session_meta"` record (`payload.originator` and `payload.source`), whose `payload.id` must name `CODEX_THREAD_ID`, within the first 64 KiB (`LOG_HEAD_BYTES`) of the detected session's own named regular rollout log under an absolute `CODEX_HOME` | `(payload.originator, payload.source)` in `{("codex_cli_rs", "vscode"), ("codex-tui", "vscode")}` → `user-directed` / `terminal-session` (fixture-qualified; post-merge readback pending). Host-app `codex app-server` sessions that pass Codex's non-originating `clientInfo.name="codex_app_server_daemon"` share `("codex_cli_rs", "vscode")` and also classify as `terminal-session` | None (unqualified) | `host-app` cannot qualify separately because `codex app-server` sessions using Codex's non-originating `clientInfo.name="codex_app_server_daemon"` record the same `("codex_cli_rs", "vscode")` pair as the terminal TUI instead of a host client name. Non-interactive `("codex_exec", "exec")`, subagent object sources (`{"subagent": ...}`), and any other clean `(originator, source)` map to `other` (`unknown` / `entrypoint-unqualified`); a missing, symlinked, over-bound or malformed rollout, a linked `sessions` or date directory inside `CODEX_HOME`, a header naming another thread, or a relative `CODEX_HOME` returns no class (`unknown` / `entrypoint-unavailable`) |
| `muse` | Valid `MUSE_SESSION_ID`; model from `runtime.session` `model_completed` events in `$XDG_DATA_HOME/muse/sessions/YYYY/MM/DD/<session>/session.jsonl` (default `$HOME/.local/share`); effort stays `null` unless supplied via flags or `GSTACK_EXTEND_EFFORT` | First `payload_type: "session.opened.observed"` record (`payload.kind == "session_opened"`, `payload.record.client_info_name`) within the first 64 KiB (`LOG_HEAD_BYTES`) of the detected session's own named top-level regular `session.jsonl` | None (unqualified) | `payload.record.client_info_name` in `HOST_APP_CLIENTS` → `user-directed` / `host-app-session` (fixture-qualified; post-merge readback pending) | `terminal` cannot qualify because Muse records `client_info_name` only at the MSP serve open boundary and omits it on both interactive `tui` and headless `exec` opens (as well as pre-`#23124` `1.4.14` logs and subagent logs), and exports no entrypoint environment variable. Any other clean non-empty `client_info_name` maps to `other` (`unknown` / `entrypoint-unqualified`); missing `client_info_name`, missing `session.opened.observed`, or a missing, symlinked or over-bound log, or one reached through a linked `muse`, `sessions`, date or session directory inside the data home, or a relative data home (a relative `HOME` with no absolute `XDG_DATA_HOME`), returns no class (`unknown` / `entrypoint-unavailable`) |
| `antigravity` | `ANTIGRAVITY_AGENT=1` (non-`"1"` values ignored without a valid ID) or valid `ANTIGRAVITY_CONVERSATION_ID`; model recorded verbatim from `PLANNER_RESPONSE` records in `$ANTIGRAVITY_APP_DATA_DIR/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` (default `$HOME/.gemini/antigravity-cli`); effort stays `null` because `transcript.jsonl` has no separate effort field (finish flags or `GSTACK_EXTEND_EFFORT` can supply it) | Opening JSONL line (`step_index == 0`, `type`, `source`) within the first 64 KiB (`LOG_HEAD_BYTES`) of the detected session's own regular `transcript.jsonl` under an absolute `ANTIGRAVITY_APP_DATA_DIR`, opened without following links below `ANTIGRAVITY_APP_DATA_DIR` (`PASEO_AGENT_ID` is never read) | `("USER_INPUT", "USER_EXPLICIT")` at `step_index == 0` → `user-directed` / `terminal-session` (fixture-qualified; post-merge readback pending). Observed in Paseo ACP (`agy acp`) and headless `agy -p` / stream-JSON, including legacy Paseo print launches. Terminal TUI behavior is fixture-qualified | None (unqualified separately — Paseo ACP and stream-JSON launches do not record a host client name in `transcript.jsonl` and map to `terminal-session`) | `host-app` cannot qualify separately because `transcript.jsonl` records no host client name. Subagent `("SYSTEM_MESSAGE", "SYSTEM")` and any other clean `(type, source)` pair at `step_index == 0` map to `other` (`unknown` / `entrypoint-unqualified`). Missing or invalid `ANTIGRAVITY_CONVERSATION_ID`, missing, empty, malformed or over-bound opening line, non-`0` or boolean `step_index`, missing, unclean, or whitespace-padded `type`/`source`, a linked directory or file below `ANTIGRAVITY_APP_DATA_DIR`, a non-regular file (FIFO), or a relative `ANTIGRAVITY_APP_DATA_DIR` (or relative `HOME` without it) return no class (`unknown` / `entrypoint-unavailable`) |

Unsupported harnesses, `review-state derive`, and historical ledger rows:

- **Non-orchestrated `review-state derive` (`derived=True`)** projections record `unknown` / `no-harness` because `derive` never attributes the deriving shell's harness ([Deriving from review state](#review-state-derive)).
- **Existing stage-run ledger rows are never rewritten** — including historical pre-`v0.104.0` Muse `harness-unqualified` rows (`0.102.0`–`0.103.0`, written after Muse detection landed and before `muse_launch_surface()` shipped in `v0.104.0`), pre-reader Grok `harness-unqualified` rows, and historical `no-harness` rows (including prior Antigravity `no-harness` rows).

<a id="hand-run-usability-signals"></a>

### Hand-run usability signals

Symlinked transcript files are refused by the shared transcript reader, including
for existing model/effort detection. Keep the transcript file itself regular;
this does not prohibit a configured transcript directory outside its default path.

For non-orchestrated runs (`run_mode` is not `orchestrated`) when the final `agent`
is `claude` and detection did not identify another harness, and the active session's transcript
(`~/.claude/projects/*/<session>.jsonl`, honoring `CLAUDE_CONFIG_DIR`) is a readable
regular file whose last 8 MiB covers `begin` and contains at least one non-sidechain
`assistant` record in `[begin, end]`, finish scans non-sidechain `user` and `assistant`
records with parseable timestamps to populate:

- `questions`: non-negative integer count of distinct `tool_use` blocks named `AskUserQuestion` (deduplicated by block `id`) in `assistant` records with timestamps in `[begin, end]`.
- `resumes`: non-negative integer count of in-window human prompts (non-`isMeta` `user` records whose `message.content` is a nonblank string or a non-empty list of only `text`/`image` blocks containing nonblank text or an image) immediately preceded in the conversation by a non-sidechain `assistant` record whose `message.stop_reason` is `end_turn` (the run stopped and the user restarted it inside the same segment). A formal resume (`/review-and-prep resume`, `/pair-review resume`, `/full-review resume`) is its own segment and row; `resumes` counts only in-segment restarts.
- `user_wait_s`: non-negative integer (`round(total)`, at least 0) summing (a) for each in-window `AskUserQuestion` block, the in-window `user` record carrying a `tool_result` with that `tool_use_id` (`user_ts - ask_ts`), plus (b) for each counted in-segment resume, `user_ts - max(prev_assistant_ts, begin)`.
- `user_signals_source`:
  - `orchestrated`: `run_mode` is `orchestrated` (all three counts are `null`).
  - `no-harness`: final `agent` is `null` (all three counts are `null`).
  - `harness-unsupported`: final `agent` is not `claude`, or detected `agent` was not `claude` while one was detected (all three counts are `null`).
  - `session-log-unavailable`: `claude` with a missing, unreadable, non-regular, idle-window, or clipped-tail transcript (all three counts are `null`).
  - `session-log`: the three integer counts were read from the Claude session log.
  Only structural markers and whether a human prompt is nonblank affect counts.
  Question `input`, answer `content`, and `toolUseResult` values are not inspected
  for counts; no prompt, question, or answer text is stored, returned, or traced.
- `blocked_reason` and `blocked_reason_source`: `--blocked-reason TOKEN` accepts a token matching `[a-z0-9][a-z0-9-]{0,63}`.
  - `run_mode` is `orchestrated` → `null` / `orchestrated`.
  - `outcome` is not `blocked` → `null` / `not-blocked` (any `--blocked-reason` flag is ignored with a value-free debug trace).
  - `outcome` is `blocked` with a valid token → `token` / `flag`.
  - `outcome` is `blocked` without a valid token → `null` / `not-supplied` (a rejected value is never echoed).

<a id="per-host-files"></a>

### Per-host files and migration

Finish appends to `$GSTACK_EXTEND_STATE_DIR/analytics/stage-runs/<host>.jsonl`
(file mode `0600`, new directory permissions governed by the process umask), where `<host>` is:

1. The `host_id` config key (`"$HOME/.claude/skills/gstack-extend/bin/config" set host_id <id>`) when it matches `[a-z0-9][a-z0-9-]{0,62}`, which gives same-named machines distinct files. An invalid value is ignored with a value-free debug trace.
2. Otherwise the first label of `os.uname().nodename` (before the first `.`), lowercased, with characters outside `[a-z0-9]` mapped to `-`, collapsed and stripped of leading/trailing `-`, and capped at 63 characters (or `unknown-host` when empty). `socket`, `getfqdn`, and DNS are never used.

The legacy `$GSTACK_EXTEND_STATE_DIR/analytics/stage-runs.jsonl` is read forever (before
the sorted `analytics/stage-runs/*.jsonl` files) and never written again by the new writer.
Upgrade every reader before moving the legacy file. Rollback is safe: an older writer
appends to the legacy path again, and both locations stay readable. Because each machine
writes to its own `analytics/stage-runs/<host>.jsonl`, per-host files from several
machines may be copied or synced into one state root's `analytics/stage-runs/` directory
when each machine has a distinct `<host>`, or read in place by passing multiple
`--state-dir DIR` flags to `gstack-extend-telemetry report`.

Before syncing `analytics/` between machines, you may optionally run this manual
no-clobber move of `stage-runs.jsonl` to `stage-runs/<host>.legacy.jsonl` (which
cannot collide with a live writer file because writer host names contain no `.`).
It refuses a symlink or non-regular source or an existing target, never copies or
concatenates, and prints the row count before and after. If removing the source
fails, it removes only the new link created by this attempt, retaining the source.
An interrupted process or failed cleanup needs manual inspection before retrying:
both names may remain, and readers would count both until the extra link is removed.

~~~sh
python3 -I -c 'import os, re, sys
from pathlib import Path
base = os.environ.get("GSTACK_EXTEND_STATE_DIR", "")
root = Path(base) if os.path.isabs(base) else Path.home() / ".gstack-extend"
src = root / "analytics" / "stage-runs.jsonl"
if src.is_symlink() or not src.is_file():
    sys.exit("refused: source is missing, a symlink, or not a regular file")
cfg = root / "config"
host = None
if not cfg.is_symlink() and cfg.is_file():
    for line in cfg.read_text(encoding="utf-8", errors="replace").splitlines():
        k, sep, v = line.partition("=")
        if sep and k == "host_id" and re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", v.strip()):
            host = v.strip()
            break
if not host:
    raw = os.uname().nodename.split(".", 1)[0].lower()
    host = re.sub(r"[^a-z0-9]+", "-", raw).strip("-")[:63].rstrip("-") or "unknown-host"
dest_dir = root / "analytics" / "stage-runs"
dest_dir.mkdir(parents=True, exist_ok=True)
if dest_dir.is_symlink() or not dest_dir.is_dir():
    sys.exit("refused: stage-runs directory is a symlink or not a directory")
dest = dest_dir / f"{host}.legacy.jsonl"
if os.path.lexists(dest):
    sys.exit("refused: target already exists")
def count_rows(p):
    return sum(1 for line in p.read_bytes().splitlines() if line.strip())
before = count_rows(src)
source_info = src.stat()
os.link(src, dest)
try:
    os.unlink(src)
except OSError:
    try:
        target_info = dest.lstat()
        if (target_info.st_dev, target_info.st_ino) == (source_info.st_dev, source_info.st_ino):
            os.unlink(dest)
    except FileNotFoundError:
        pass
    except OSError:
        sys.exit("migration incomplete: source remains and new link cleanup failed; inspect both names before retrying")
    sys.exit("refused: could not remove source; original retained")
after = count_rows(dest)
print(f"migrated rows: before={before} after={after}")'
~~~

<a id="run-mode-report"></a>

### Run-mode report

~~~sh
gstack-extend-telemetry report
gstack-extend-telemetry report --json
gstack-extend-telemetry report --by-host --state-dir "$HOME/.gstack-extend"
~~~

`gstack-extend-telemetry report [--json] [--by-host] [--state-dir DIR]...` reads
`analytics/stage-runs.jsonl` and sorted `analytics/stage-runs/*.jsonl` under
`$GSTACK_EXTEND_STATE_DIR` (default `~/.gstack-extend`) or each absolute `--state-dir DIR`
in argument order without taking locks, resolving the logger, or writing state.
Explicit `--state-dir` roots replace the default root. `--json` and `--by-host`
may each appear once; `--state-dir DIR` repeats, in any order. Unknown arguments,
duplicate singleton flags, or a missing, empty or relative `DIR` print a value-free
invalid-arguments message to stderr and return 0, preserving the command's
existing nonfatal convention. Symlinked root aliases are allowed; individual
ledger symlinks and symlinked `analytics/stage-runs` directories are not followed.
When the same underlying regular file `(st_dev, st_ino)` is reached more than once
(for example, a repeated root, a root alias or a hard-linked ledger), it is read
once. Distinct copied files still count separately.

A missing root contributes no files. `files.unreadable` retains the existing
per-root accounting for failed directory entries and read attempts, so a failed
input reached through repeated or aliased roots may be counted more than once.

The report accepts v3 and v4 run modes; versions 5 and above are counted under
`rows.unsupported`. It prints the skill-by-mode table across `orchestrated`,
`user-directed`, `unknown`, and `unrecorded` (legacy, v1, and v2 rows), with
`runs`, `outcomes` (`success`, `error`, `abort`, `blocked`, `unknown`), and
`last_seen` per cell. It lists `empty_cells` (each installed skill ×
`orchestrated|user-directed|unknown` with zero runs across the combined report),
and reports `files` (`read`, `unreadable`) and `rows` (`counted`, `routed`,
`malformed`, `invalid`, `unsupported`).

With `--by-host`, JSON adds a `hosts` array whose entries are
`{"host": "<label>", "cells": {"<mode>": {"runs": n, "outcomes": {...}, "last_seen": null}}}`.
Text appends a `Host` table after `Empty cells`, with one row per host × mode.
There is no per-host skill breakdown. The label comes from the ledger filename,
never row contents: root `analytics/stage-runs.jsonl` is `(legacy)`; otherwise the
text before the first dot is used when it matches `[a-z0-9][a-z0-9-]{0,62}`,
including `unknown-host`, and an invalid prefix is `(unattributed)`.
A machine's live and migrated `<host>.legacy.jsonl` files merge under one label;
sync conflict copies ending in `.jsonl` are also read as separate ledgers.
Legacy files from all listed roots share `(legacy)` and cannot be separated by
machine in that aggregate; use the per-host migration above when that historical
breakdown is needed. `(unattributed)` similarly combines invalid filename prefixes.
Labels sort alphabetically, with `(legacy)` and `(unattributed)` last.
When a label appears in more than one listed root after inode deduplication,
counts are combined and stderr warns with the duplicate-label count only:
`telemetry report: N host label(s) appeared in more than one state directory; copied ledgers, if present, are counted twice`.
A repeated label alone does not establish that two files are copies.
Without the new flags, text and JSON retain their previous shape.
It never prints session IDs, branch, repo, work item, or file paths, and prints the
stage-runs filename stem as a host label only when `--by-host` is passed.
`last_seen` is the greatest valid `started_at` in the cell, or null if none is valid.
If the installed skills directory is unavailable, JSON adds `installed_skills: null`,
retains observed stages, and leaves `empty_cells` empty because installed coverage is unknown.

### Versions

Every newly constructed row has all 29 fields in table order: the v1 20 fields,
`workspace_host`, then `run_mode`, `run_mode_source`, `questions`, `user_wait_s`,
`resumes`, `user_signals_source`, `blocked_reason`, and `blocked_reason_source`, with
`schema_version` 4. This is the row
format, unrelated to skill-usage v and the start-finish protocol marker. Changes
to row shape or meaning add a branch and retain the historical branches; a
release alone does not change schema_version.

<a id="producer-version"></a>

### Producer version

producer_version comes from the VERSION file in the wrapper's real installation
checkout (resolving symlinks), never the caller repository, upstream gstack or an
environment override. New v2, v3 and v4 rows accept exactly three or four dot-separated ASCII
numeric components after trimming, including 1.0.0 and legacy four-part releases.
Missing, unreadable, unsafe (symlink/FIFO/hard-link/non-regular), over-128-byte,
non-UTF-8 or malformed files degrade to null. Prefixes, suffixes, non-ASCII digits
and other component counts are malformed. Debug-only PRODUCER_VERSION_UNKNOWN
reports a fixed failure class, never contents or private paths. Restore or upgrade
the normal installation; only newly constructed rows improve. Saved retries retain
the original producer, including null. These reader fixtures cover producer
grammar. Track 28A separately qualifies the updater, tagging and candidate transition in
[release compatibility](acceptance/release-compatibility.md); a real published-tag
upgrade remains pending.

| Row branch | Required shape | Producer grammar |
|---|---|---|
| Legacy (absent schema_version) | Original 13 fields; route and entrypoint_raw individually optional; no version/source/host metadata | No producer field |
| v1 (schema_version 1) | Original 20 fields, no host keys | Four numeric parts or null |
| v2 (schema_version 2) | All 22 v2 fields | Three or four numeric parts or null |
| v3 (schema_version 3) | All 30 v3 fields | Three or four numeric parts or null |
| v4 (schema_version 4) | All 29 v4 fields (no `host_agent_id`) | Three or four numeric parts or null |

Absent legacy keys stay unknown, with no defaults or release inference. Missing
required keys or cross-version keys are invalid; stripping a version does not
make a metadata-bearing row legacy. Historical v0/v1/v2/v3 acceptance is unchanged.

**Retries keep their first construction.** A failed append saves the exact row.
A retry reuses its order, values, version, producer, host, sources, duration and
work item without detecting markers again, including legacy/v1/v2/v3 saved rows under
a newer writer. Completion markers still suppress an already-completed retry.

**Reader-first migration and rollback.** The supported in-repo readers are
stage-runs.schema.json and the executable validator below (legacy/v1/v2/v3/v4),
`gstack-extend-telemetry report`, and quota's existing-field projection of
agent/model/effort/route across `analytics/stage-runs.jsonl` and
`analytics/stage-runs/*.jsonl`. Before shipping the writer, the existing release
owner checks those reader tests and publishes the schema and migration guidance
with the release. Consumers pinned to v1, v2 or v3 upgrade their reader/schema and
file-discovery path (`analytics/stage-runs/*.jsonl` alongside legacy
`analytics/stage-runs.jsonl`) before opting into the new writer release. Apply
SPEC's existing 0.x MINOR disclosure/migration policy for the `schema_version: 4`
row transition; no release number is reserved here. An
old reader reports v4 unsupported and keeps it. Roll back the writer while
retaining a reader capable of every emitted version, including v4, and retain all
ledger rows. Never delete, rewrite, backfill or re-stamp them.
Track 28A records the post-release in-repo v2 reader compatibility check,
including three-part producers, against SPEC's stable provenance surface.
Installed two-host acceptance remains with Tracks 30B/30C; the real
published-release upgrade and owner-confirmed O5 acceptance remain pending.

**Acquisition and unknowns.** Existing detectors read harness markers and
session logs for the stage window; unavailable detected values remain null
until finish flags or requested variables supply them:

- **Claude Code** exports CLAUDECODE and CLAUDE_CODE_SESSION_ID. The transcript
  `~/.claude/projects/*/<session>.jsonl` (CLAUDE_CONFIG_DIR honored) records model
  and effort on every response. Only the stage's own responses count: sidechain
  (subagent) and synthetic entries are skipped, and a skill run inside a subagent,
  whose parent transcript sits idle, gets null rather than the parent's model.
  Claude can start a command before appending the response that issued it, so a
  window with no response yet is re-read for up to a second.
- **Codex** exports CODEX_THREAD_ID. Its rollout
  `~/.codex/sessions/year/month/day/rollout-*-<thread>.jsonl` (CODEX_HOME honored)
  opens each turn with a `turn_context` carrying model and effort. The turn open
  when the stage began counts, since a skill usually runs inside one turn.
- **Grok Build** sets `GROK_SESSION_ID` (a valid session identifier) or `GROK_AGENT=1`
  (Grok's shell forces `"1"`; a user-set profile name in `GROK_AGENT` is not a marker).
  The wrapper reads that session's `events.jsonl` under `~/.grok/sessions/<encoded directory>/`
  (GROK_HOME honored): model from `turn_started`, or from summary.json when the
  log has no turn, and effort from summary.json. A session id that is missing or
  not a single file leaves model and effort null and never falls back to a sibling
  session's log. With no session id (`GROK_AGENT=1` alone), only one
  events log changed since the stage began is attributable; zero or several
  leave model and effort null. Under ACP (`grok acp`) when the host advertises
  client terminal capability, `xai-grok-shell-terminal`'s `terminal/create` request
  does not forward `GROK_SESSION_ID` or `GROK_AGENT=1`, leaving child commands unmarked.
- When **Muse Code** exports `MUSE_SESSION_ID`, the wrapper reads that session's
  `session.jsonl` under `$XDG_DATA_HOME/muse/sessions/YYYY/MM/DD/<session>/`
  (default `$HOME/.local/share` when `XDG_DATA_HOME` is unset or relative), taking
  `model` from `runtime.session` `model_completed` events inside the stage window.
  Effort stays null because the session log does not record an effort value (finish
  flags or `GSTACK_EXTEND_EFFORT` can supply it). Only the named session's log is
  read, never a sibling session's log or a `<session>/subagent/<child>/session.jsonl`
  log, and a missing or unreadable log leaves model null. In the observed Paseo
  launch, `MUSE_SESSION_ID` reached commands in Muse's own shell.
- When **Antigravity** exports `ANTIGRAVITY_AGENT=1` or a valid
  `ANTIGRAVITY_CONVERSATION_ID`, the wrapper reads that conversation's regular
  `transcript.jsonl` under `$ANTIGRAVITY_APP_DATA_DIR/brain/<conversation-id>/.system_generated/logs/`
  (default `$HOME/.gemini/antigravity-cli`, refusing relative roots and any
  symlinked directory or file below `ANTIGRAVITY_APP_DATA_DIR`), taking `model`
  verbatim from `PLANNER_RESPONSE` records (with `carry=True`, since
  `PLANNER_RESPONSE` carries the turn-start `created_at` timestamp and subagents
  receive distinct conversation IDs). Effort stays null because
  `transcript.jsonl` has no separate effort field (finish flags or
  `GSTACK_EXTEND_EFFORT` can supply it). A missing, invalid, linked, or
  unreadable log leaves model null without reading sibling conversations or
  database/config files.
- **Cursor telemetry classification is retired.** Finish ignores `--agent cursor`
  as an invalid override. The `CURSOR_CONVERSATION_ID`,
  `CURSOR_AGENT` and `CURSOR_INVOKED_AS` markers and the `CURSOR_SDK_REASONS`
  diagnostics are retired. Route classification for nested Claude and Codex
  runs ignores inherited `CURSOR_AGENT` markers.
  New stage-run rows use schema version `4`. Historical rows carrying `cursor` still
  validate and parse under the stage-runs and workflow-metrics schemas.
  [Cursor and quota](#cursor-and-quota)

Logs are read from their last 8 MiB. The model/effort pair behind the most turns
in the window wins, ties going to the later pair, so a mid-stage fallback shows
only when it carried the stage. A nested harness (codex exec run from Claude Code)
inherits the outer markers: process ancestry chooses the nearest marked harness
by argv[0] basename, then command name. Arguments never enter logs or output.
When ancestry is unavailable, the latest comparable log wins; without evidence
the agent remains null. A failed
detection costs only the detected values, never the row.

Explicit finish flags override detection: `--agent claude|codex|grok|muse|antigravity`, `--model`,
`--effort`, and `--work-item`. When `--agent` names a different harness than the
detected one, the detected model and effort are dropped. These flags never reach
gstack's logger.

`agent_source`, `model_source`, and `effort_source` label the value the row
actually holds. `flag` means an accepted flag supplied it, even one equal to the
detected value. `detected` labels that acquisition path, never proof of a served
or billed model. `requested` means the launcher's `GSTACK_EXTEND_MODEL` or
`GSTACK_EXTEND_EFFORT` variable supplied a value that detection and flags left
null; it is never proof of a served or billed model.
Existing Cursor SDK metadata is requested configuration even when the historical
detector labels it `detected`.
`unknown` means the value is null, and a null value is always `unknown`. A
rejected flag changes nothing, so the detected value keeps `detected`: an
`--agent` outside the accepted names above, or a blank, non-printable, or over-200-character
`--model` or `--effort`. A valid `--agent` naming another harness drops the detected
model and effort first, so an omitted `--model` or `--effort` is then null and
`unknown` unless `GSTACK_EXTEND_MODEL` or `GSTACK_EXTEND_EFFORT` fills it as
`requested`. `source` is the writer label; the three `*_source` fields are evidence
origins. A `flag` or `requested` label records who supplied the value, not that it is correct.

The v2, v3 and v4 schemas allow outcome `blocked` and source `requested` for non-null
model/effort only; agent_source remains flag/detected/unknown and every null value
requires unknown. `blocked` is emitted at a deliberate pause (see Paused and resumed
segments in the join contract below). `requested` is emitted only from
`GSTACK_EXTEND_MODEL` and `GSTACK_EXTEND_EFFORT` when detection and finish flags leave
a field null. Existing flags,
detection, optional capture and upstream skill-usage behavior are unchanged.

**Switch.** Provenance is on by default and independent of gstack's tier, because
its rows stay local while enabling the tier also enables the upload. Turn it off
with `"$HOME/.claude/skills/gstack-extend/bin/config" set provenance false` (`off`
also works). For `provenance`, the config command follows telemetry: both ignore a
relative `GSTACK_EXTEND_STATE_DIR` and use `$HOME/.gstack-extend`. Other config keys
retain their existing state-directory behavior. Use an absolute override when quota
should read these provenance rows: quota still resolves a relative state root against
its working directory, so it would look for stage-runs in a different directory.
A missing config stays on. An unreadable config stays off: a file
that cannot be read is not evidence the switch is still on. With provenance on, start writes the handoff even when the tier is
off, and a missing or broken gstack costs only the skill-usage rows.

## Schema validation

[stage-runs.schema.json](stage-runs.schema.json) covers rows whose `source` is
`gstack-extend` (hand-run, `rung` 0). Check each JSONL line in this order:

1. Parse the line as one JSON object. Blank lines are skipped. Malformed JSON,
   `null`, an array, or a scalar is invalid.
2. Read `source`. A missing, blank, or non-string `source` is invalid. Any other
   label belongs to another producer: route that row to its own contract rather
   than reporting a malformed gstack-extend row.
3. Read `schema_version`. Absent means legacy; positive safe integers 1/2/3/4 select
   v1/v2/v3/v4. Safe integers 5 through Number.MAX_SAFE_INTEGER are unsupported: keep
   the row and upgrade the reader. All other types/values, including unsafe
   integers and nonfinite numbers, are invalid without echoing their value.
4. Validate against the matching closed legacy/v1/v2/v3/v4 schema branch. Never coerce
   values, fill defaults, or drop unknown keys to make a row pass.

Keep every row, duplicates included, and never rewrite the ledger to make it
validate. Pin a release tag or commit of the schema, or vendor a copy: the file
on main gains branches over time. A new schema version adds a branch and keeps
the existing ones, and a reader pinned to an older copy reports rows with a newer
version as unsupported (step 3) instead of misreading them.

The `muse` and `antigravity` values extend the shared `agent` enum. Update pinned schema copies
before validating version 4 rows with `agent: "muse"` or `agent: "antigravity"`. The `terminal-session`
and `host-app-session` values likewise extend the v4 `run_mode_source` enum and
`user-directed` branch, so update pinned schema copies before validating
version 4 rows that carry them.

The v2/v3 `host_agent_id` and v4 `workspace_host` patterns require Unicode property escapes and Unicode-mode
ECMA-262 regex evaluation, as provided by the pinned Ajv's default
`unicodeRegExp: true`. Draft-07 support alone does not establish compatibility:
readers using other regex engines must verify these capabilities before rollout.

Validity is shape, not truth. A valid row, including one whose sources say
`flag`, does not prove that capture was complete, that attribution is right, or
that a reviewer was independent (see the Join contract's
[What provenance can and cannot prove](#join-contract)).

### Validate with the checkout

The command needs Bun 1.2 or newer and the checkout's pinned development
dependencies. From the gstack-extend checkout root, install them once:

~~~sh
bun install --frozen-lockfile
~~~

The install uses the committed `bun.lock` and fails rather than change it. Ajv 8
is a development dependency only; the skills and telemetry need no package. The
command below runs with `--no-install`, so it never downloads anything. If Bun
reports `Cannot find package 'ajv'`, run the install above. Run the command from
the checkout root in Bash. This block defines `validate_stage_runs` for reuse below
and, with no input, validates its included synthetic 29-field v4 row:

~~~sh
validate_stage_runs() {
bun --no-install -e '
import Ajv from "ajv";
import { createReadStream, readFileSync, statSync } from "node:fs";

const DOC = "See docs/telemetry.md#schema-validation";
const FIELDS = ["stage", "agent", "model", "effort", "rung", "outcome", "started_at", "duration_s", "session_id",
  "repo", "branch", "work_item", "source", "route", "entrypoint_raw", "schema_version", "producer_version",
  "agent_source", "model_source", "effort_source", "workspace_host", "host_agent_id", "run_mode", "run_mode_source",
  "questions", "user_wait_s", "resumes", "user_signals_source", "blocked_reason", "blocked_reason_source"];
const EXAMPLE = {"stage":"roadmap","agent":"claude","model":"claude-opus-5","effort":"xhigh","rung":0,"outcome":"success","started_at":"2026-09-20T12:00:00Z","duration_s":3,"session_id":"extend-example","repo":"acme/widget","branch":"main","work_item":null,"source":"gstack-extend","route":"cli","entrypoint_raw":"cli","schema_version":4,"producer_version":"1.0.0","agent_source":"detected","model_source":"detected","effort_source":"detected","workspace_host":"example-host","run_mode":"user-directed","run_mode_source":"cli","questions":null,"user_wait_s":null,"resumes":null,"user_signals_source":"session-log-unavailable","blocked_reason":null,"blocked_reason_source":"not-blocked"};
const EVIDENCE = "a null value needs source unknown; a non-null agent or v1 value needs flag/detected; non-null v2 model/effort needs flag/detected/requested";
const KEEP = "keep the saved row unchanged; correct the producer to ";
const WHY = {
  required: ["a required field is missing", KEEP + "emit every field required by this branch"],
  additionalProperties: ["this schema branch rejects an extra field", KEEP + "emit only fields documented for this branch"],
  type: ["a value has the wrong JSON type", KEEP + "emit the documented type"],
  const: ["a value differs from the fixed contract value", KEEP + "emit the documented value"],
  enum: ["a value is outside the documented set", KEEP + "emit a documented value"],
  pattern: ["a string does not match the documented format", KEEP + "emit the documented format"],
  minLength: ["a string is too short", KEEP + "respect the documented code-point bound"],
  maxLength: ["a string is too long", KEEP + "respect the documented code-point bound"],
  not: ["a value violates a branch constraint", KEEP + "respect the documented nonblank rule"],
  minimum: ["a number is below the documented minimum", KEEP + "emit a nonnegative value"],
  "false schema": ["a field is forbidden in this schema branch", "keep the saved row unchanged; fix the producer or use the appropriate reader/contract"],
};
const counts = { rows: 0, blank: 0, v4: 0, v3: 0, v2: 0, v1: 0, legacy: 0, invalid: 0, unsupported: 0, routed: 0 };
let shown = 0;
let hidden = 0;
function report(line, where, keyword, cause, fix) {
  if (shown === 20) return hidden++;
  shown++;
  console.error(`line ${line}: ${where} ${keyword}: ${cause}. Fix: ${fix}. ${DOC}`);
}

let validate;
try {
  validate = new Ajv({ strict: true, allErrors: true }).compile(JSON.parse(readFileSync("docs/stage-runs.schema.json", "utf8")));
} catch {
  console.error(`schema unavailable: run from the gstack-extend checkout root. ${DOC}`);
  process.exit(1);
}
async function* utf8(file) {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for await (const chunk of createReadStream(file)) yield decoder.decode(chunk, { stream: true });
  yield decoder.decode();
}
async function* jsonLines(file) {
  let pending = "";
  let afterCR = false;
  for await (let chunk of utf8(file)) {
    if (afterCR && chunk) {
      if (chunk.startsWith("\n")) chunk = chunk.slice(1);
      afterCR = false;
    }
    let start = 0;
    for (let i = 0; i < chunk.length; i++) {
      if (chunk[i] !== "\r" && chunk[i] !== "\n") continue;
      yield pending + chunk.slice(start, i);
      pending = "";
      if (chunk[i] === "\r") {
        if (chunk[i + 1] === "\n") i++;
        else if (i + 1 === chunk.length) afterCR = true;
      }
      start = i + 1;
    }
    pending += chunk.slice(start);
  }
  if (pending) yield pending;
}
const file = process.env.STAGE_RUNS_FILE;
let lines = [JSON.stringify(EXAMPLE)];
if (file) {
  try {
    if (!statSync(file).isFile()) throw new Error();
    lines = jsonLines(file);
  } catch {
    console.error(`input unreadable: pass a readable JSONL file. ${DOC}`);
    process.exit(1);
  }
}

let line = 0;
try {
  for await (const text of lines) {
    line++;
    if (text.trim() === "") { counts.blank++; continue; }
    counts.rows++;
    let row;
    try { row = JSON.parse(text); } catch { row = undefined; }
    if (row === null || typeof row !== "object" || Array.isArray(row)) {
      counts.invalid++;
      report(line, "(root)", "json", "the line is not one JSON object", "keep the saved row unchanged; correct the producer to emit one JSON object per line");
      continue;
    }
    if (typeof row.source !== "string" || row.source.trim() === "") {
      counts.invalid++;
      report(line, "/source", "source", "the writer label is missing, blank or not a string", "keep the saved row unchanged; correct the producer to name its writer");
      continue;
    }
    if (row.source !== "gstack-extend") { counts.routed++; continue; }
    let kind = "legacy";
    if (Object.hasOwn(row, "schema_version")) {
      const version = row.schema_version;
      if (!Number.isSafeInteger(version) || version <= 0) {
        counts.invalid++;
        report(line, "/schema_version", "version", "not a positive safe integer", "keep the saved row unchanged; correct the producer, never guess a version");
        continue;
      }
      if (version > 4) {
        counts.unsupported++;
        report(line, "/schema_version", "unsupported", `version ${version} is newer than supported versions 1/2/3/4 (and legacy)`, "keep the saved row unchanged; upgrade the reader/schema");
        continue;
      }
      kind = version === 1 ? "v1" : version === 2 ? "v2" : version === 3 ? "v3" : "v4";
    }
    if (validate(row)) { counts[kind]++; continue; }
    counts.invalid++;
    const seen = new Set();
    for (const error of validate.errors) {
      if (error.keyword === "if") continue;
      const field = error.keyword === "required" ? error.params.missingProperty : error.instancePath.slice(1);
      const where = FIELDS.includes(field) ? "/" + field : "(root)";
      if (seen.has(where + error.keyword)) continue;
      seen.add(where + error.keyword);
      const [cause, fix] = WHY[error.keyword] ?? ["the row fails the contract", "keep the saved row unchanged; check the producer against the appropriate reader/contract"];
      const evidence = (where === "/agent_source" || where === "/model_source" || where === "/effort_source") && (error.keyword === "const" || error.keyword === "enum");
      report(line, where, error.keyword, evidence ? EVIDENCE : cause, evidence ? "correct the producer, never the saved row" : fix);
    }
  }
} catch {
  console.error(`input unreadable or invalid UTF-8 after line ${line}. ${DOC}`);
  process.exit(1);
}
if (hidden) console.error(`${hidden} more diagnoses not shown`);
console.log(`summary: rows=${counts.rows} valid=${counts.v4 + counts.v3 + counts.v2 + counts.v1 + counts.legacy} v4=${counts.v4} v3=${counts.v3} v2=${counts.v2} v1=${counts.v1} legacy=${counts.legacy} invalid=${counts.invalid} unsupported=${counts.unsupported} routed=${counts.routed} blank=${counts.blank}`);
process.exitCode = counts.invalid || counts.unsupported ? 1 : 0;
'
}
validate_stage_runs
~~~

The command reads UTF-8 strictly. An unreadable file or invalid UTF-8 stops
validation with exit status 1 and a fixed diagnosis, without repairing bytes or
including private input in the diagnosis.

Expected output, with exit status 0:

~~~text
summary: rows=1 valid=1 v4=1 v3=0 v2=0 v1=0 legacy=0 invalid=0 unsupported=0 routed=0 blank=0
~~~

The included synthetic sample demonstrates shape, not installed-host evidence.
workspace_host identifies the configured workspace owner (or v2/v3 launch host),
agent the harness, route the independent launch classifier, and session_id this
telemetry invocation. Source labels describe acquisition, not serving or billing.

To check one ledger, set `STAGE_RUNS_FILE` and call `validate_stage_runs` in the
same Bash shell. To validate every ledger, run the following after defining the
function above. Discovery uses the shared reader's order: the regular non-symlink
legacy file first, then sorted regular non-symlink `*.jsonl` files in a real
`stage-runs/` directory. This includes configured `host_id` filenames, other
hosts and migrated `.legacy.jsonl` files without guessing the current host name.
Each file gets one validator invocation; any failure makes the block fail.

~~~sh
(
  _GE_STATUS=0
  _GE_COUNT=0
  while IFS= read -r -d '' STAGE_RUNS_FILE; do
    export STAGE_RUNS_FILE
    _GE_COUNT=$((_GE_COUNT + 1))
    validate_stage_runs || _GE_STATUS=1
  done < <(python3 -I -c 'import os, sys
from pathlib import Path
base = os.environ.get("GSTACK_EXTEND_STATE_DIR", "")
root = Path(base) if os.path.isabs(base) else Path.home() / ".gstack-extend"
legacy = root / "analytics/stage-runs.jsonl"
files = [legacy] if not legacy.is_symlink() and legacy.is_file() else []
directory = root / "analytics/stage-runs"
if not directory.is_symlink() and directory.is_dir():
    for path in sorted(directory.iterdir(), key=lambda p: p.name):
        if path.name.endswith(".jsonl") and path.name != ".jsonl" and not path.is_symlink() and path.is_file():
            files.append(path)
for path in files:
    sys.stdout.buffer.write(os.fsencode(path) + b"\0")')
  if [ "$_GE_COUNT" -eq 0 ]; then
    echo 'No stage-runs ledgers found; nothing validated.' >&2
    _GE_STATUS=1
  fi
  exit "$_GE_STATUS"
)
~~~

As the writer does, this uses an absolute state-directory override and ignores
a relative one. The command reads the file one line at a time and never writes it.
Line endings are LF, CRLF or CR, including CRLF split across read chunks.
Unicode line/paragraph separators inside JSON strings remain data. It compiles
the schema once, with Ajv's strict mode and all errors, and no coercion, defaults,
or network references. It prints at most 20 diagnoses, then a count of the rest,
and always the complete per-row counts; a row with several problems counts once.
Each diagnosis names the line, the field (from the fixed list of contract fields,
or `(root)` for unknown keys and whole-line problems), the failed check, the
cause, the fix, and this section. It never prints row values, unknown key names,
parser messages, raw validator details, or the input path. It exits 1 when any row
is invalid or unsupported, or when the input or schema cannot be read. Rows routed
to other producers and blank lines do not fail it. Diagnoses and truncation notices
go to stderr; the summary alone goes to stdout. The validated safe schema version
is the only row value printed. For example, a v4 row whose
`model` is null but whose `model_source` is `flag`, followed by a row with
`schema_version` 5, prints (the first two lines on stderr):

~~~text
line 1: /model_source const: a null value needs source unknown; a non-null agent or v1 value needs flag/detected; non-null v2 model/effort needs flag/detected/requested. Fix: correct the producer, never the saved row. See docs/telemetry.md#schema-validation
line 2: /schema_version unsupported: version 5 is newer than supported versions 1/2/3/4 (and legacy). Fix: keep the saved row unchanged; upgrade the reader/schema. See docs/telemetry.md#schema-validation
summary: rows=2 valid=0 v4=0 v3=0 v2=0 v1=0 legacy=0 invalid=1 unsupported=1 routed=0 blank=0
~~~

### Contributor setup

Development and tests need Bun 1.3.3 or newer (`engines.bun` in `package.json`;
the text `bun.lock` alone needs 1.2). The suites run launchers that start Bun with
`--no-env-file --no-install --config=/dev/null`, whose three flags first coexist in
1.3.3. Legacy start/finish, metrics and report need no Bun: the wrapper is Python
and the skill blocks only call it. Experimental `derive` invokes `bin/review-state`,
which needs Bun 1.3.3+. Run `bun install
--frozen-lockfile` once per checkout before `bun run test`, `bun run test:full`,
or the telemetry suites. The telemetry suites compile the actual schema and run
the exact command above. Tests never install packages: without the install they
stop at `Cannot find package 'ajv'`. `bun.lock` is a global touchfile, so a
lockfile change runs the full suite.

## Join contract

Optional workflow-metrics v1 records already bind to the same session_id, including
after the start handoff is consumed. Join on that ID; no companion pointer is
needed. A join identifies associated optional records, not complete capture.
Missing companion capture means unknown, never zero work. Detailed metrics and
run token usage (`metrics read --usage`) stay in the workflow-metrics ledger
and join by `session_id`, with no stage-row field.

For a wrapper-issued start plus a finish that recovers both values from the
handoff, where one finish attempt both built the stage-runs row and delegated
the completion, and `duration_s` is at most 86400: the rows share
`(skill, session_id)`, `skill_start.ts` minus `started_at` is normally 0 or 1
second, and the durations are equal. A successful join establishes structural
correspondence, not correct run attribution. No bound on the start-time gap is
guaranteed: a process pause or a clock step can exceed one second.

The worked example is the three-line block under [Author quickstart](#author-quickstart).
Stage-runs `stage` `roadmap` joins skill-usage `skill` `extend:roadmap` with the
same `session_id`.

1. Keep rows with `source` equal to `gstack-extend`. `source` is a label the writer chooses: any caller that writes that label is indistinguishable from the wrapper.
2. Treat a skill-usage row as legacy unless `v` is the integer 1, `session_id` is a non-empty string, and `event_type` is `skill_start` or `skill_run` (the doctor's rule). Drop legacy rows. A modern v1 `skill_run` with no matching start is an unpaired completion of unknown issuance. `ts` and ID shape are hints only, and none is attributed to the pre-rollout wrapper without independent evidence.
3. To pair gstack-extend's own stage-runs rows with skill-usage, key on `(skill, session_id)`, mapping stage-runs `stage` to `extend:<stage>`. Rows other callers write to stage-runs, and the quota ledger, join by `session_id` alone. `(skill, session_id)` is a correlation key, not a unique key: expect duplicate or conflicting rows for one key and keep them visible rather than silently picking one, especially for rows outside the guarantees below (other writers, pruned markers, a `skill_run` beyond the logger scan).
4. A session ID without the `extend-<uuid>` shape came from explicit flags or an older writer and may stay unpaired locally. An explicit retry that reuses the original IDs pairs normally and, while its completion marker lives, writes nothing new. The `extend-` prefix alone does not prove the wrapper issued the ID.
5. Sort per dataset. Stage-runs file order is finish order within each file: sort by `started_at` across files, null last (an unrepresentable explicit start or legacy duration). Sort `skill_start` by `ts` (its start time). A `skill_run` `ts` is its finish time. Skill-usage file order interleaves starts and finishes.
6. Dispatch stage-runs rows by `source`, then `schema_version`, as in [Schema validation](#schema-validation). Treat an absent key in a legacy row as unknown; a v1/v2/v3/v4 row missing a required key is malformed.

**Paused and resumed segments.** A run that pauses is several segments. Each segment is
one start and one finish: one stage-runs row and, with the tier on, one `skill_start`
and one `skill_run`.

- Pauses map to segment outcomes using the [stage-handoff contract](workflow-handoffs.md)'s
  status words. `paused`, a resumable skill's `stopped` (including the
  `/review-and-prep` external-gate pause), an
  exit-question or configuration pause, and a `/pair-review` or `/full-review` PAUSE all
  end the segment with `blocked`. Other BLOCKED or NEEDS_CONTEXT exits keep their actual
  outcome. `/ship-and-land` has no deliberate pause or resume. Its `stopped` exits
  (a merge-gate stop, a release-only hold, a hand-back to preparation or a declined
  merge) complete the invocation and finish `success`, and its `blocked` exits finish
  `error`. A status-only invocation (`/pair-review status`, `/full-review status`)
  finishes `unknown`: it pairs its own start and reports no run outcome. A short
  `unknown` row can therefore be a status check, not a segment outcome, even when it
  carries the run's `work_item`.
- A resume is `/review-and-prep resume` (or the `continue` handoff), `/pair-review resume`
  or `/full-review resume`. It runs its own start, in whichever checkout or on whichever
  machine it runs, and its finish writes its own row. Work that continues later in the
  same conversation after a pause (an answered question, a result line, the first action
  after a PAUSE that continues the work) is a resume too and runs its own start, once.
- Segments link by `work_item` when the launcher set it for every segment. Without it
  the segments are unlinked, which is unknown, not an error. `(stage, repo, branch)` and
  `started_at` order are a hint, never identity.
- The time between a `blocked` row's end and the next segment's `started_at` is
  unobserved and unknown, never zero. A consumer that summed one `duration_s` per paused
  run now sees several shorter segments, and gstack's own dashboards count each `blocked`
  segment as a run that did not succeed.
- A pause recorded by an older release leaves an open handoff and no `blocked` row. A
  segment whose agent skipped the pause finish stays an open handoff the same way. A
  resume that skips its own start has no handoff: its start-less finish adopts another
  open handoff of that skill in that root by the [Collision limit](#collision-limit) order
  (an exact fingerprint match first, newest first), which can be an older abandoned start whose `session_id`,
  `started_at` and saved `work_item` the row then carries, or writes nothing when none is
  open. Each skill therefore runs start again whenever work continues after a pause,
  including later in the same conversation.
- Legacy, v1, v2, v3 and v4 readers stay compatible across segments, and legacy and v1
  rows never carry `blocked`.
- Future cards: segments cover the resumable cross-checkout case. "Recover a telemetry
  finish run from a different repository root" keeps only a start-less finish whose own
  start ran in another root. "In-flight marker and crash detection for extend telemetry"
  stays deferred: `blocked` records only a deliberate pause, and an interrupted segment
  stays an open handoff.

Session IDs match `[A-Za-z0-9][A-Za-z0-9._:-]{0,199}` (the wrapper's `valid_session`).
gstack-extend's `ts` and `started_at` use UTC `YYYY-MM-DDTHH:MM:SSZ` at second
precision, so string order equals time order. Upstream `skill_run.ts` uses the
same format, read in gstack 1.89.1.0 source and seen on captured `skill_run` rows
whose `gstack_version` is 1.87.4.0 and 1.87.5.0.

The upstream duration cap and successful exits without a write in the table
below were read in gstack 1.89.1.0's logger source. The `--no-sweep` guard is
the current wrapper's handling of a logger whose source lacks that flag.

| Case | Effect | Consumer handling | Source |
|---|---|---|---|
| Explicit `--session-id` finish | Carries the caller's ID, which need not have the `extend-<uuid>` shape | Do not require the `extend-` prefix | `an explicit --session-id never borrows the start time of a different session's handoff` in tests/telemetry.test.ts |
| Explicit `--start` or legacy `--duration` finish | `started_at` comes from that value, not from any `skill_start` row; a value that cannot be represented as a UTC time makes `started_at` null. A legacy `--duration` without `--session-id` writes only when [Handoff adoption](#handoff-adoption) accepts the slot. `--start` without `--session-id` does not bypass a refusal | Do not expect `started_at` to match a start row | `legacy finishes date the row from their duration; an unrepresentable start is null, never a crash` and `a legacy duration finish with an implicit session follows the rule` in tests/telemetry.test.ts |
| Different attempts | Stage-runs `duration_s` is fixed by the first attempt that built the row (a failed append saves the row for reuse). `skill_run.duration_s` comes from the attempt that delegated: null above 86400, which upstream nulls, or, on a later attempt with the handoff-recovered start and a nondecreasing clock, greater than or equal to stage-runs `duration_s`. A changed explicit `--start` gives no ordering. Stage-runs never caps | Do not equate the two durations across attempts | `a finish retried after a partial failure never duplicates either row` and `provenance duration stays wall-clock past a day while skill-usage nulls it` in tests/telemetry.test.ts |
| Retry spans an upgrade | The retry appends the saved row unchanged: `producer_version` and the sources name the attempt that constructed it, and a row saved by a pre-version writer stays a legacy row | Do not read `producer_version` as the release that appended the row | `a retried row keeps its construction metadata across an upgrade; a saved legacy row stays legacy` in tests/telemetry.test.ts |
| Start without `skill_start` | Tier off, gstack unavailable at start, a transient gstack-config failure, or a failed append: the handoff records `usage: false` when provenance is on, so finish sends no `skill_run` even if the tier is on by then. With provenance off, a start that wrote no `skill_start` saves no handoff | Expected when the tier is off, not a failure | `a failed skill-usage start does not invent a completion; provenance off writes no handoff` in tests/telemetry.test.ts |
| Tier turned off before finish | Consumes the handoff and leaves that `skill_start` unpaired permanently. With provenance off, turning the tier off before finish leaves the handoff (`usage: true`) for a later start-less finish to adopt under the rule | Do not treat the unpaired start as a crash | `tier turned off before finish consumes the handoff and leaves that skill_start unpaired` in tests/telemetry.test.ts |
| Same-root collision | Each start keeps its own handoff. Attribution is exact when pairing is unambiguous (explicit finishes, one adoptable handoff, fingerprints that narrow to one). Among indistinguishable open starts a start-less finish pairs oldest first (resumable skills: newest first, exact fingerprint first), which can attach an outcome to the wrong start when finishes arrive in a different order from the selected class | A join is not proof of attribution; for exactness pass explicit ids or keep one open start per root+skill; start-order finishes work only in the oldest-first classes | `same-root collision keeps each invocation: finishes pair first start with first finish, with their own identity` in tests/telemetry-contract.test.ts; `indistinguishable starts pair oldest first, and out-of-order finishes keep that documented limit`, `resumable skills pair exact fingerprints first, then everything else newest first` and `a fingerprinted same-root collision pairs each session with its own start; a third session is refused` in tests/telemetry.test.ts |
| Paused and resumed segments | A deliberate pause finishes its segment `blocked`; the resume, possibly in another checkout, starts and finishes its own segment. Each start pairs with exactly one finish, and `work_item` links the segments only when the launcher set it | Treat segments as separate runs; the gap between them is unknown; do not sum or merge them without `work_item` | `a blocked finish records blocked in the ledger and the logger for every resumable skill` and `a paused run resumed in another checkout records each segment, and each start pairs with exactly one finish` in tests/telemetry.test.ts; `paused and resumed segments` in tests/telemetry-contract.test.ts |
| Finish whose own start never ran | Adopts the same-root handoff only under [Handoff adoption](#handoff-adoption). An unknown fingerprint within 24 hours still joins while outcome and duration can belong to a different run | A join is not proof this finish's start wrote the handoff | `an unknown-fingerprint handoff within 24 hours is adopted and a join is not proof` in tests/telemetry.test.ts |
| Finish from a different repository root | Writes nothing. Debug says `no handoff for this repository root`. The other root's handoff is untouched. A same-skill handoff already in the destination root is judged by the adoption rule | Do not search other roots to repair it | `a finish from a different repository root writes nothing` and `a cross-root finish into an occupied destination slot is judged by the rule` in tests/telemetry.test.ts |
| Upstream logger exits 0 without writing | Its own tier read or a failed append: the wrapper records the completion as delivered and the `skill_start` stays unpaired | A delivered completion is not a `skill_run` row | untested |
| Logger without `--no-sweep` | `skill_start` is written, but this finish writes no `skill_run`. The handoff remains; with provenance on, a successful provenance append adds `done: ["provenance"]`. With provenance off it remains untouched. After upgrading the logger, another finish adopts the retained handoff only under [Handoff adoption](#handoff-adoption) | Upgrade gstack and retry finish; do not infer a permanent missing completion | `a logger without --no-sweep support is not delegated to; the handoff is kept and debug explains the upgrade` in tests/telemetry.test.ts |
| Run spans a gstack-extend upgrade | Notably `/gstack-extend-upgrade`: start and finish follow different wrapper versions and may leave no row | Do not infer a missing row is a skipped skill | untested |
| Explicit retry after success | A second finish with the original IDs, skill and repository root writes nothing: the first finish left a completion marker, kept 30 days. After the next same-key start prunes it, a retry writes again. Start-less finishes never read markers | Keep duplicates visible for rows outside this bound (other roots or writers, pruned markers); delete the marker to re-arm a retry on purpose | `an explicit retry with the original ids appends neither a second stage-runs row nor a second skill_run` in tests/telemetry-contract.test.ts; `markers are pruned by the next same-key start, only for that key, and a post-prune retry writes again` in tests/telemetry.test.ts |
| Logger timeout after writing | A timeout, nonzero exit, or other failure after the logger may have started is recorded as uncertain (`usage_uncertain`), and the retry looks for this session's `skill_run` in the last 8 MiB of the sink before delegating again: found means no second row, not found means it delegates, an unreadable sink holds. The scan relies on upstream writing `session_id` on `skill_run` rows (gstack-telemetry-log line 274 when this was written); if upstream drops it, an uncertain retry degrades to a possible duplicate, and a swept pending start can satisfy the scan falsely | Treat a timeout as unknown until the retry; keep duplicates visible for rows outside the bound (beyond the tail, written after the scan, or an explicit finish with no handoff) | `timeout-after-write: the retry finds the row in the sink and delegates nothing`, `timeout-no-write: nothing was written, so the retry delegates and exactly one skill_run exists (a skill_start never satisfies the scan)` and `an unreadable sink holds: nothing is delegated and the flag stays; a later no-logger attempt completes the handoff` in tests/telemetry.test.ts |

`repo` does not join across datasets. `skill_start.repo` is the checkout directory
name (`Path(root).name`; under a workspace manager that is the workspace name, not
a repository). Stage-runs `repo` is the last two path segments of the origin URL
(nested groups collapse to those two); without a parseable origin it is the
checkout directory name; outside git or when git cannot be read it is null.
Upstream `skill_run` has no `repo`. Its
`_repo_slug` is upstream-owned: read in gstack 1.89.1.0 source, the logger sets it
from the trailing owner/name of `git remote get-url origin`, stripping `.git`
and replacing `/` with `-` (for example, `acme-widget`), and it is an empty
string outside git. It is not a join key. The same source sets `_branch` from
`git rev-parse --abbrev-ref HEAD`, which is `HEAD` on a detached checkout, while
stage-runs `branch` is null there. Both keys appear on captured `skill_run` rows
at gstack 1.87.4.0 and 1.87.5.0. Outside git, `skill_start.repo` is the string
`unknown` while stage-runs `repo` and `branch` are null. These divergences are
current behavior.

A `skill_start` row means a start ran with gstack's tier on. A `skill_run` row
records a completion append, even if the logger later timed out or failed. A finish-produced stage-runs row means
a finish ran with provenance on and its append succeeded; [review-state derive](#review-state-derive)
can also recover a row for a closed segment whose start had no session ID. A missing row is not
evidence that a run did not happen. Upstream nulls `skill_run.duration_s` above
86400 seconds (read in gstack 1.89.1.0 source, `gstack-telemetry-log`); stage-runs
never caps. `skill_run.gstack_version` is upstream's version, seen on captured
rows. Skill-usage rows carry no gstack-extend version. A v1/v2 stage-runs row carries
`producer_version`, the release that constructed it; a legacy row carries none.

**What provenance can and cannot prove.** One stage-runs row per extend-skill
finish whose append succeeded, or per closed derived segment recovered by
[review-state derive](#review-state-derive). The detection rules below describe
finish-produced rows; derived rows keep harness, model and effort unknown.
Unless a valid `--agent` overrides detection,
the agent is the harness detected for the finish command: the nearest marked
ancestor when several harness markers are present, otherwise the latest
comparable harness log when ancestry is unavailable. Model and effort are the pair behind the most turns in the
window. Subagent (sidechain) turns are skipped. Nested reviewer voices
(outside-voice CLIs, subagents, external review services) write no row. In a v1/v2
row an accepted `--agent`, `--model`, or `--effort` override says `flag`, and in a v2
row a null `model` or `effort` filled from `GSTACK_EXTEND_MODEL` or `GSTACK_EXTEND_EFFORT`
says `requested`. Legacy
rows do not mark overrides, so any legacy value may have come from a flag. Neither
a `flag`, `detected`, or `requested` label nor schema validity proves that a value is correct,
that capture was complete, or that attribution is right. These rows alone
cannot certify that a review had an independent voice. Run token usage joins
from the workflow-metrics ledger by `session_id`, with no stage-row field.

## Author quickstart

Skill bodies (including frontmatter) must not use `$<digit>`, `$ARGUMENTS` or `${CLAUDE_*}` because hosts substitute them; use named shell variables and awk `$(0)`/`$(1)`/`$(2)` field expressions instead.

After setup wires the binaries, run these independently from the same repository.
"Telemetry is enabled" means gstack's tier, which is distinct from the provenance
switch. With the tier on, one start and finish write two skill-usage rows plus
one stage-runs row. With the tier off and provenance on (the default), they write
no skill-usage rows and one stage-runs row. Python 3.9 or newer is optional; without
it every call is a silent no-op. When `~/.local/bin` is not wired, call the
binaries directly:
`~/.claude/skills/gstack-extend/bin/gstack-extend-telemetry` and
`~/.claude/skills/gstack-extend/bin/gstack-extend doctor telemetry`. The doctor's
`gstack_config` field is the resolved path of gstack's config helper, or null.
A skill that pauses across harness sessions has to be listed in `RESUMABLE` in
`bin/lib/telemetry.py`. Today that set is `pair-review`, `review-and-prep`, and
`full-review`. A resumable skill documents `/<name> resume`; each deliberate pause
finishes `blocked`, and each resume runs start. Unbounded cross-session adoption remains
as the fallback. Other skills are refused when a later session finishes a start-less
run. See [Handoff adoption](#handoff-adoption), including the upgrade note for
handoffs written before that rule.

Two wrappers also emit optional step/pass metrics (`/review-and-prep` and
`/ship-and-land`) keyed to the session ID printed at start. The start and
finish calls keep their own session values. Authors changing those wrappers
update their phase mapping in the same change. See
[Workflow metrics](#workflow-metrics).

**Historical block sizes.** Track 49A measured the UTF-8 bytes of both fences
together before (base `a74abf4`, with the lookup inline) and after (a call to
the `telemetry-call` helper). `tests/skill-protocols.test.ts` pins the recorded
rows and checks that the current skills have moved their telemetry start into
the preamble command. The table includes `/autoplan-lean` as measured and
predates `/plan-track`.

| Skill | Before (bytes) | After (bytes) | Saved (bytes) |
|---|---:|---:|---:|
| `pair-review` | 2341 | 729 | 1612 |
| `roadmap` | 2333 | 721 | 1612 |
| `project-spec` | 2343 | 731 | 1612 |
| `full-review` | 2341 | 729 | 1612 |
| `gstack-extend-upgrade` | 2361 | 749 | 1612 |
| `gstack-extend-init` | 2355 | 743 | 1612 |
| `review-and-prep` | 2349 | 737 | 1612 |
| `implement` | 2337 | 725 | 1612 |
| `ship-and-land` | 2345 | 733 | 1612 |
| `autoplan-lean` | 2345 | 733 | 1612 |
| `docs-ship` | 2337 | 725 | 1612 |

The marker lines and the prose around each fence did not change.

~~~sh
(
  GX_TMP="$(mktemp -d)" || exit 1
  trap '[ "${KEEP:-}" = 1 ] || { [ -n "$GX_TMP" ] && [ -d "$GX_TMP" ] && rm -rf "$GX_TMP"; }' EXIT
  GXT="$(command -v gstack-extend-telemetry)" || exit 1
  export HOME="$GX_TMP" GSTACK_EXTEND_STATE_DIR="$GX_TMP/.gstack-extend"
  unset GSTACK_STATE_ROOT GSTACK_HOME GSTACK_STATE_DIR GSTACK_DIR CLAUDE_PLUGIN_DATA CLAUDE_PLUGIN_ROOT CLAUDE_CONFIG_DIR CODEX_HOME GROK_HOME
  mkdir "$GX_TMP/repo" && git init -q "$GX_TMP/repo" && cd "$GX_TMP/repo" || exit 1
  "$GXT" start --skill "extend:roadmap"
  "$GXT" finish --skill "extend:roadmap" --outcome success
  tail -n 1 "$GSTACK_EXTEND_STATE_DIR"/analytics/stage-runs/*.jsonl
)
gstack-extend doctor telemetry --days 30
~~~

This block follows the [isolation prelude](#workflow-metrics-isolation), so the
smoke start and finish touch only a temporary HOME. The doctor reads your real
sinks and writes nothing.

Start prints GE_TELEMETRY: session=extend-<uuid> start=<epoch>. Finish needs neither
value copied. To read the last appended row from each existing legacy and per-host
file without writing anything, run this Bash block. `tail` prints filename headers
when there is more than one file; these are per-file last rows, not one globally
newest run. Use `report` for each skill/mode cell's latest `started_at`.

~~~sh
(
  shopt -s nullglob
  case "${GSTACK_EXTEND_STATE_DIR:-}" in
    /*) _GE_ANALYTICS="$GSTACK_EXTEND_STATE_DIR/analytics" ;;
    *) _GE_ANALYTICS="$HOME/.gstack-extend/analytics" ;;
  esac
  _GE_FILES=()
  for _GE_FILE in "$_GE_ANALYTICS/stage-runs.jsonl" "$_GE_ANALYTICS"/stage-runs/*.jsonl; do
    if [ -f "$_GE_FILE" ] && [ ! -L "$_GE_FILE" ]; then _GE_FILES+=("$_GE_FILE"); fi
  done
  if [ "${#_GE_FILES[@]}" -gt 0 ]; then tail -n 1 "${_GE_FILES[@]}"; fi
)
~~~

`skill_start.repo` is the checkout directory name (a workspace name under
Conductor), not a repository identifier. The `skill_run` line below is abridged:
upstream adds metadata fields. No event key is introduced: historical rows already
use that key for prepared-not-started. **duration_s is session wall-clock**,
including human waiting within a segment, not model/token spend. A deliberate pause
ends its segment, so the time until the resume is in neither row (see Paused and
resumed segments in the [Join contract](#join-contract)). Upstream silently nulls
values above 86400 seconds (gstack 1.89.1.0 source), so a segment longer than a day
loses its `skill_run` duration.

~~~json
{"v":1,"event_type":"skill_start","skill":"extend:roadmap","session_id":"extend-example","ts":"2026-09-20T12:00:00Z","repo":"example","source":"gstack-extend"}
{"v":1,"ts":"2026-09-20T12:00:03Z","event_type":"skill_run","skill":"extend:roadmap","session_id":"extend-example","duration_s":3,"outcome":"success","source":"gstack-extend"}
{"stage":"roadmap","agent":"claude","model":"claude-opus-5","effort":"xhigh","rung":0,"outcome":"success","started_at":"2026-09-20T12:00:00Z","duration_s":3,"session_id":"extend-example","repo":"acme/widget","branch":"main","work_item":null,"source":"gstack-extend","route":"cli","entrypoint_raw":"cli","schema_version":4,"producer_version":"1.0.0","agent_source":"detected","model_source":"detected","effort_source":"detected","workspace_host":"example-host","run_mode":"user-directed","run_mode_source":"cli","questions":null,"user_wait_s":null,"resumes":null,"user_signals_source":"session-log-unavailable","blocked_reason":null,"blocked_reason_source":"not-blocked"}
~~~

Start telemetry through the skill's [start command](installation.md#start-command).
For finish, copy the complete `SHARED:telemetry-finish` block below and replace
the quoted `"extend:full-review"` argument with the skill's name. Keep the quotes
for the drift check. Both calls use `telemetry-call`, which `setup` installs as a
file at `$HOME/.gstack-extend/bin/telemetry-call` for both managed hosts. That path
ignores `GSTACK_EXTEND_STATE_DIR`. The helper and the doctor look for the wrapper
on PATH, then under `$HOME/.claude/skills/gstack-extend/bin`, then through
`.extend-root` pointers under `$HOME/.claude/skills` and `$HOME/.codex/skills` in that order.
A candidate must be an absolute regular file and carry the `telemetry-protocol:
start-finish-v1` line, so a relative PATH entry such as node_modules/.bin, or an
older wrapper another checkout re-linked onto PATH, is skipped instead of run.
The line is a version-compatibility probe, not a trust check, and the same
absolute-path rule protects the wrapper's lookup of gstack's own helpers. It does
not protect other commands: a relative PATH entry still affects git, python3, and
everything else an agent runs, so remove such entries from PATH.
The helper replaces itself with the wrapper (`exec`). The ancestry lookup in
`bin/lib/telemetry.py` walks past the preamble process to find the nearest
matching harness.
Skills no longer embed a `SHARED:telemetry-start` block: `~/.gstack-extend/bin/preamble <skill>`
runs the start call before the inline upgrade flow (so a segment can straddle an
in-place upgrade), and resume passages run `~/.gstack-extend/bin/preamble <skill> --resume`.
Use `--root` to recover the checkout path. Running the plain start command again
can create a second segment with a fresh session ID and leave an open start, as
an interruption can. The doctor counts distinct session IDs as separate
activations. Its `duplicate-starts` counter counts repeated start rows for the
same skill and session ID.
`telemetry-call --resolve` prints the wrapper's path, or nothing; the
workflow-span library lookup uses it. GSTACK_EXTEND_DIR is not required.
CWD-relative pointers are ignored. Upgrade invokes setup again to refresh the
helper. If a manual pull brings in the start command for the first time, rerun
setup before starting a skill. `GSTACK_EXTEND_TELEMETRY_DEBUG=1` and the doctor
diagnose a missing `telemetry-call` or an unusable telemetry wrapper. Managed-host
uninstall removes `telemetry-call` when neither Claude Code nor Codex keeps an
`.extend-root` pointer.

<!-- SHARED:telemetry-finish -->
### Telemetry finish

Run when this invocation completes or deliberately pauses. Set `--outcome` to the actual result (`success`, `error`, `abort`, `blocked`, or `unknown`). Use `blocked` at a deliberate pause, where the run stops for a person and a later resume continues it. Telemetry is optional; see [docs/telemetry.md](https://github.com/kbitz/gstack-extend/blob/main/docs/telemetry.md). State, tier gating, and session wall-clock duration are handled by the binary; do not copy session values between calls.

```bash
_GE_CALL="$HOME/.gstack-extend/bin/telemetry-call"
if [ -f "$_GE_CALL" ] && [ -x "$_GE_CALL" ]; then "$_GE_CALL" finish --skill "extend:full-review" --outcome unknown || true
elif [ "${GSTACK_EXTEND_TELEMETRY_DEBUG:-}" = "1" ]; then echo 'telemetry skipped: gstack-extend-telemetry unresolvable or stale. Fix: re-run ./setup. See docs/telemetry.md.' >&2; fi
true
```
<!-- /SHARED:telemetry-finish -->

## Diagnose and interpret

~~~sh
gstack-extend doctor telemetry --days 30
gstack-extend doctor telemetry --days 30 --json
~~~

Run the doctor first. A manual `start` adds an open handoff that a later start-less
finish may pair, and a manual `finish` can adopt and consume one, so never run another
start for the run being diagnosed. To debug a real run, export `GSTACK_EXTEND_TELEMETRY_DEBUG=1` before
launching the harness. Run a synthetic debug start only inside the
[isolation prelude](#workflow-metrics-isolation), replacing its example lines with
`GSTACK_EXTEND_TELEMETRY_DEBUG=1 "$GXT" start --skill "extend:roadmap"`.
The adoption reasons are defined in [Handoff adoption](#handoff-adoption).
Cursor model, route, and quota notes are in [Cursor and quota](#cursor-and-quota).
Doctor pairing is not model coverage.

| Reason | Meaning | Fix |
|---|---|---|
| `no handoff for this repository root` | This finish's root+skill has no handoff file. Start never ran here, the handoff was already consumed, or start ran in another root | Finish from the repository root where start ran, or pass `--session-id` and `--start` from the `GE_TELEMETRY` line |
| `handoff from another session` | A non-resumable skill found a handoff whose fingerprint is a different known session | Finish in the harness session that ran start, or pass those two values |
| `handoff too old` | A non-resumable skill found an unknown fingerprint older than 86400 seconds. The line includes the age and the bound | Run start again for a new run, or pass those two values |
| `adopted handoff session=<id> pairing=<reason> candidates=<n>` | Not a skip: a start-less finish paired this open start. `pairing` is one of the four reasons in the [Collision limit](#collision-limit) table; the count includes every open handoff with a valid session id, even one with an invalid start | If the wrong start was paired, finish each run with its own `--session-id` and `--start` |
| `this run already finished (completion marker …)` | An explicit finish found its marker and wrote nothing. The line also names currently enabled outputs not recorded as done, including outputs that were never owed | Delete the marker file to re-run it on purpose |
| `completion marker … is malformed or describes another run` | The marker was ignored and the explicit finish proceeded | None, or delete the marker |
| `completion marker store is not a readable directory` | The marker store was ignored and the explicit finish proceeded without its retry protection | Repair the state directory's shape and permissions |
| `could not write the completion marker` | Every output landed but the marker did not. An existing handoff retains progress for a duplicate-free retry; without a handoff, retrying can duplicate both outputs | Repair the state directory's permissions; recover a retained handoff with its explicit ids before finishing later runs |
| `skill-usage sink is unreadable …` | An earlier logger run was unconfirmed and the sink cannot be checked, so nothing was delegated | Repair the sink path (no link, FIFO, or extra hard link), then finish again |
| `handoff store is not a readable directory` | The root+skill handoff directory cannot be read, or a file or link occupies its path | Repair the directory shape and permissions while preserving open handoffs, then retry finish |
| `ignored <source> work item (<problem>)` | A work item was present but unusable (not a string, blank, over 200 characters, or non-printable), so that source counts as absent | Pass 1 to 200 printable characters |
| `gstack helper unresolvable:` | `gstack-telemetry-log` or `gstack-config` was not found. The line names the missing helper(s) and the searched locations. Provenance may still record | Install gstack for this host (`./setup --host <host>` in the gstack checkout) or set `GSTACK_DIR`, then rerun `gstack-extend doctor telemetry` |
| `gstack state resolver unavailable` | The selected modern logger's colocated resolver is missing or fails. Skill-usage stays unwritten; provenance may still record | Reinstall gstack, then rerun `gstack-extend doctor telemetry` |
| `PRODUCER_VERSION_UNKNOWN` | The installation's VERSION is missing, unsafe, oversized, not UTF-8, or not a three- or four-part ASCII numeric release. A newly constructed row has null `producer_version`; this diagnosis does not prove append success | Restore or upgrade the gstack-extend installation. Rows already saved for a retry keep their original producer value; see [Producer version](#producer-version) |
| `GE_TELEMETRY: unavailable reason=state-unwritable\|handoff-unwritable dir=… error=…` | Start could not create or lock `telemetry-locks/` in the state directory (`state-unwritable`, printed instead of the session line) or could not save the invocation handoff under `telemetry/<key>/` after minting the session id (`handoff-unwritable`, printed on the line after `GE_TELEMETRY: session=… start=…`) | Repair `GSTACK_EXTEND_STATE_DIR` (or `~/.gstack-extend`) permissions and directory shape. For `error=ERANGE`, inspect handoff `seq`/`start` values and the system clock instead. For `handoff-unwritable`, finish can still recover with explicit `--session-id` and `--start` from the session line |

Doctor is read-only and always exits zero for missing/empty sinks, malformed
JSON, partial tails, and bad arguments. Debug mode prints the resolved binaries,
tier and sink, the provenance switch and sink, and the detected agent, model, and
effort. It explains missing gstack/config, disabled tiers, rejected input,
unwritable sinks/state, an unknown producer release, or upstream failure with
corrective commands. Doctor reports skill-usage.jsonl only.
The skill guard and doctor diagnose an unresolvable extend binary: a missing
binary cannot diagnose itself. Normal skip paths remain silent (except start's `GE_TELEMETRY: unavailable` stdout line when the state or handoff directory is unwritable). Missing Python
is diagnosed by the shell guard in debug mode, or by doctor. Doctor also warns
(text mode, and `warnings` plus `stale_wrapper` and `logger_supports_no_sweep` in
JSON) about a stale wrapper that predates the start/finish protocol and about a
gstack logger without --no-sweep; both mean completions or starts are being
skipped rather than misfiled. JSON `call_helper` is the path of the `telemetry-call`
helper the skill blocks run, or null when `setup` has not installed it; text mode
then prints one line saying every skill's telemetry call is skipped.
JSON `start_command` is the path to the runnable `~/.gstack-extend/bin/preamble`
or null. When it is unavailable, text mode explains that skill preambles
produce zero starts and points to rerunning setup.

Every installed skill appears, including zero-row skills. Activity counts include
legacy rows, but ratios exclude them. Completions the pre-rollout wrapper wrote
carry the current row shape but no matching start, so they show as unpaired-finish
until they age out of the window. JSON also includes duplicate/retry/legacy
counts, window-crossing completions, and parse diagnostics.

| Case | Treatment |
|---|---|
| Numerator | Distinct (skill, session_id) in-window v1 skill_start records with v1 skill_run completion |
| Denominator | Those distinct in-window starts, excluding deferred resumable finishes |
| Window | Inclusive UTC [now - days, now], default 30 days; future rows excluded |
| Duplicate starts | One invocation per key; earliest start sets the window; duplicates reported |
| Retried finishes | One match per key; extra finishes reported |
| File order | Join all history before filtering; finish-before-start file order still pairs |
| Start outside window | An in-window finish is crossing-window, not unpaired |
| Legacy / session alias / missing v or ID | Visible separately; no invented IDs or pairing |
| Finish without matching start | Unpaired-finish, never a crash or negative numerator |
| pair-review, review-and-prep, full-review | Resumable: unmatched starts are deferred finishes, excluded from the ratio. A deliberate pause finishes its segment `blocked` and the resume pairs too. An unmatched resumable start can be a segment still running, an interrupted segment, a failed finish, a lost pause finish or a pause from an older release; the doctor cannot tell which, so its lifecycle stays unknown. Adoption is unbounded. Revisit when the doctor coverage report shows resumable pause durations |
| Pause/resume | Each segment is one start and one finish: a deliberate pause finishes `blocked`, and the resume runs its own start and finishes when it completes. A resume that runs its own start pairs for any skill; only resumable skills adopt an existing handoff across harness sessions, and a non-resumable start-less finish from another session is refused |
| Other unfinished runs | Unpaired starts until finish arrives; can temporarily lower the ratio, without proving failure |
| Disabled telemetry | No new observations; historical rows still display; no inferred disabled-period invocations |
| Missing transcripts | Advisory count unavailable, not zero; pairing remains measurable |
| No eligible starts | Insufficient evidence, never a fabricated 0% or 100% |
| Every skill shows insufficient evidence and the tier is off | No skill-usage rows are written while the tier is off; stage-runs still records. To collect pairing evidence run `gstack-config set telemetry anonymous` or `gstack-config set telemetry community`. Both write local pairing rows; the logger adds a persistent `installation_id` only for `community`, while `anonymous` writes null and also drops the field from uploads (gstack 1.89.1.0 logger/sync source). Sync strips `repo`, `_repo_slug`, and `_branch` before upload (read in gstack 1.89.1.0 `gstack-telemetry-sync`: jq deletes the fields; the sed fallback mis-strips a value containing an escaped quote). Either tier also enables gstack's upload |

Transcripts are read recursively, including subagents/, with tool-use IDs
deduplicated. They are **Claude-only, local-only, retention-deleted** and do not
cover Codex, Grok, or Cursor. The counter reads `~/.claude/projects` only and
ignores `CLAUDE_CONFIG_DIR`. These counts are advisory, never ratio inputs.
A skipped start has no row and cannot be detected by in-skill telemetry; perfect
pairing does not establish complete invocation coverage.

## Decision rule

The doctor evaluates the 95% rule from historical rows whatever the current tier.
Turning the tier off stops new evidence and does not erase old evidence. Where a
window has no eligible v1 starts, the rule has insufficient evidence: the deferred
marker and crash-detection work has no trigger there. A tier-independent trigger
for periods without eligible observations is the deferred "Bounded handoff
cleanup and a tier-independent marker trigger" item in
[roadmap-future.md](roadmap-future.md).

After rollout, collect a fresh 30-day report and publish per-skill pairing.
If any skill is below 95% with an eligible start denominator and nonzero local
transcript invocations, **schedule the deferred in-flight marker and crash-detection work** rather than
re-arguing that trigger. Doctor exposes schedule_marker_work in JSON and a
decision message in text. Deferred resumable runs are excluded. Missing
transcripts or zero eligible starts provide insufficient evidence for the trigger.
Diagnose skipped starts separately: markers cannot repair a command never run.

The capture in [Observed coverage](#observed-coverage) found no eligible v1 starts
in its window, so the post-rollout 30-day report has insufficient evidence on the
files that were read. This change ships no hook, gstack sweep patch, or
marker/crash detection subsystem.

## Cursor and quota

Cursor telemetry classification and Cursor quota reading/settlement are retired
([SPEC Audience and target](SPEC.md#audience-and-target) dropped Cursor support
on 2026-11-21). The writer ignores `--agent cursor` as an invalid override and
emits stage-runs schema version `4`. The schemas and the corresponding readers
accept historical rows carrying `cursor`.
[Stage-runs schema](stage-runs.schema.json),
[workflow-metrics schema](workflow-metrics.schema.json).

Historical model and effort values taken from the Conductor SDK store are requested
configuration for one stage window; they are not served or billed proof, and
they do not authorize quota routing or independence certification. Billed model
and consumption stay in the [quota ledger](quota-ledger.md). Telemetry start and
finish never start a quota sampler or write quota records. Only explicit quota
commands read vendor usage. The quota runs CLI is not this ledger: it fills
stage, agent, model, effort, and route from provenance (omitting stored legacy
Cursor rows from provenance enrichment) and does not print source labels. A
quota row can name a model while the stage-runs source is `unknown`, or take its
model and effort from a `requested` stage-runs value. That is not a substitute
for this row and not permission to sample.

Conductor's private Cursor SDK store (`~/Library/Application Support/com.conductor.app/cursor-sdk-store/`) is no longer read ([SPEC Audience and target](SPEC.md#audience-and-target) retired Conductor support on 2026-11-06). Historical v1 through v4 rows still accept `agent: "cursor"`. The v1 through v3 schema branches also retain `route: "conductor"`.

<a id="cursor-sdk-historical-route"></a>

### Historical route caveat

Inspected producer `0.36.0.1` contains the pre-repair defect: numeric or
malformed SDK bounds could yield an overbroad `conductor` route. That route
alone is not proof of a correct run window. The reader is unchanged through
`0.36.1.0`. The statement in
[review-independence evidence](designs/review-independence.md#8-provenance-feasibility)
that integer dates and list params fail `cursor_turns()` is a dated pre-repair
observation, not a current claim that those shapes stay unreadable. Do not
rewrite old rows, the dated capture below, or Track 22A receipts. Schema
version and source labels are satisfied independently of native-route
correctness. A row with no `producer_version` keeps unknown producer status.
This change does not lexically compare four-part versions. Release `0.36.2.0`
ships the repair and is the bound for the fixed implementation, for NDJSON
shards only; earlier or unknown producer rows stay uncertified without their
own implementation evidence. A Conductor Cursor row written on a SQLite-layout
build, whose `producer_version` predates `0.36.7.0`, the first release that
reads SQLite shards, shows a reader gap, not run evidence: its null model, null effort and
`unknown` route say nothing about the run. The 0.36.2.0 repair could record
`route` `unknown` for invalid or ambiguous store evidence. It also stopped
copying model or effort from the store to explicit CLI rows
(`CURSOR_INVOKED_AS`). Those values stayed null unless finish flags supplied
them. The repair left the row schema, field order, source labels and finish flags
unchanged, and `unknown` was already a valid route, so the spec's 0.x policy
treats this as a fix. A consumer that relied on the old overbroad label or
those CLI values should read the `0.36.2.0` entry in the CHANGELOG.
Later producers could also fill otherwise-null CLI values from the requested
variables.

<a id="cursor-ledger-recipe"></a>

### Read a known row

The projections below are synthetic. They are not native evidence.

| Projection | What the whitelisted fields show |
|---|---|
| detected | `model_source` and `effort_source` are `detected`, and a historical unique in-window store match could set `route` to `conductor` |
| flag | `model_source` or `effort_source` is `flag` because finish passed `--model` or `--effort`. CLI stays `route` `cli` |
| requested | `model_source` or `effort_source` is `requested` because `GSTACK_EXTEND_MODEL` or `GSTACK_EXTEND_EFFORT` filled a null value after detection and flags. CLI stays `route` `cli` |
| unknown | `model` and `effort` are null and those sources are `unknown` |

Several stage-runs lines for one session are a ledger choice: narrow with
`stage` and `started_at`. Do not keep the last line because it is last.
The recipe never reads the SDK store, never prints an
unlisted key, and never writes.

```python
# gstack-extend-cursor-ledger-recipe
import json
import os
import sys
from pathlib import Path

FIELDS = (
    "stage", "session_id", "started_at", "agent", "route", "model", "effort",
    "schema_version", "producer_version", "agent_source", "model_source",
    "effort_source", "outcome", "entrypoint_raw",
)

def state_root():
    override = os.environ.get("GSTACK_EXTEND_STATE_DIR")
    if override and os.path.isabs(override):
        return Path(override)
    return Path.home() / ".gstack-extend"

def project(row):
    projected = {}
    for field in FIELDS:
        value = row.get(field) if isinstance(row, dict) else None
        if isinstance(value, (str, int, float, bool)) or value is None:
            projected[field] = value
        else:
            projected[field] = None
    return projected

def ledger_files():
    analytics = state_root() / "analytics"
    legacy = analytics / "stage-runs.jsonl"
    files = [legacy] if legacy.is_file() and not legacy.is_symlink() else []
    host_dir = analytics / "stage-runs"
    try:
        if host_dir.is_dir() and not host_dir.is_symlink():
            for entry in sorted(host_dir.iterdir(), key=lambda p: p.name):
                if entry.suffix == ".jsonl" and entry.is_file() and not entry.is_symlink():
                    files.append(entry)
    except OSError:
        pass
    return files

def main():
    session = sys.argv[1] if len(sys.argv) > 1 else ""
    stage = sys.argv[2] if len(sys.argv) > 2 else None
    started = sys.argv[3] if len(sys.argv) > 3 else None
    files = ledger_files()
    if not files:
        print("missing-file")
        return
    matches = []
    malformed = 0
    opened = 0
    for ledger in files:
        try:
            stream = ledger.open("rb")
        except OSError:
            continue
        opened += 1
        with stream:
            for line in stream:
                if not line.strip():
                    continue
                try:
                    row = json.loads(line)
                except (ValueError, RecursionError):
                    malformed += 1
                    continue
                if not isinstance(row, dict) or row.get("session_id") != session:
                    continue
                if stage is not None and row.get("stage") != stage:
                    continue
                if started is not None and row.get("started_at") != started:
                    continue
                matches.append(project(row))
    if not opened:
        print("missing-file")
        return
    if malformed:
        print("malformed-lines: " + str(malformed))
    if not matches:
        print("no-match")
        return
    if len(matches) > 1:
        print("multiple-match")
    for match in matches:
        print(json.dumps(match, ensure_ascii=True, separators=(",", ":")))

main()
```

Run it with the session you already know, under `python3 -I` so a module in
the current directory is never imported. Optional later arguments are the
exact `stage` and exact `started_at`. A relative `GSTACK_EXTEND_STATE_DIR` is
ignored. An absolute one is the state root. The default is `~/.gstack-extend`.

```sh
python3 -I - 'known-session' 'implement' '2026-10-08T18:00:00Z' <<'PY'
# gstack-extend-cursor-ledger-recipe
# paste the fenced program above, including its main() call
PY
```

`missing-file` means the ledger path is not a regular file. `no-match` means
the session, and any stage or start you passed, hit nothing. `multiple-match`
means more than one ledger line still qualifies; read those projections and
narrow the selectors. `malformed-lines: N` counts skipped lines, including
lines that are not UTF-8, and does not print them. None of these results is a native Conductor receipt.

## Evidence

Records state their capture date up front, or identify the documentation date
when no capture timestamp was retained. Contract sections above stay undated.

### Observed coverage

Captured 2026-09-25T12:28:18Z: stage-runs rows were read and their key sets checked
on one machine's files; skill-usage has no v1 `skill_start` in the window, so
pairing is unvalidated. This is a one-machine field smoke check. The files carry
no machine identifier. Tier read at capture: off. The effective tier during the
window is not established. The config lookup documented at capture was
`GSTACK_STATE_ROOT`, then `GSTACK_HOME`, then `GSTACK_STATE_DIR`, then
`$HOME/.gstack`; that does not establish which root any earlier process used.
See [Configuration and storage](#configuration-and-storage) for the current
rules for both gstack generations.
Provenance config file was absent, which the writer treats as on.

| Question | Status | Evidence |
|---|---|---|
| Schema conformity | demonstrated | 14 stage-runs rows. 8 lack `route` and `entrypoint_raw`; 6 include both. Every row's other keys matched the field table as it stood at capture. The writer then wrote no schema version, so these are pre-version rows; they were not re-checked against the later published schema |
| Pairing among recorded starts | unmeasured | 0 v1 `skill_start` and 0 v1 `skill_run` with `source` `gstack-extend` in the window |
| Invocation capture completeness | unmeasured | Claude transcript counts disagree with Claude stage-runs counts for two skills; Codex, Grok, and Cursor have no transcript counter |
| Attribution correctness | unmeasured | No paired start exists in the window to check. The same-root collision is characterized in code, not observed as a field row here |
| Producer identity | unmeasured | All 14 stage-runs rows declare `source` `gstack-extend`. Label presence is demonstrated, but the label is self-declared: any caller writing it is indistinguishable from the wrapper |

Window: 2026-09-22T14:50:06Z through 2026-09-25T12:28:18Z, from the earliest
stage-runs `started_at` to capture time. Sources: skill-usage.jsonl (1975 rows,
1 malformed line, 84 with `source` `gstack-extend`), stage-runs.jsonl (14 rows,
0 malformed), leftover handoff files, lock files, and `transcripts(since, now)`
over that window. gstack-extend doctor telemetry --json reported tier off, zero
warnings, `logger_supports_no_sweep` true, and insufficient evidence for all nine
skills (0 skills with an eligible v1 denominator).
The nine-skill set is historical (gstack-extend 0.29.0.1): it includes the
since-retired review-apparatus and test-plan skills and predates ship-and-land.

| Skill | stage-runs (by harness) | Leftover handoffs | Claude transcripts | v1 skill_start | v1 skill_run |
|---|---|---:|---:|---:|---:|
| pair-review | 1 (codex 1) | 1 | 0 | 0 | 0 |
| roadmap | 3 (claude 1, codex 2) | 0 | 1 | 0 | 0 |
| full-review | 0 | 0 | 0 | 0 | 0 |
| review-apparatus | 0 | 0 | 0 | 0 | 0 |
| test-plan | 0 | 0 | 0 | 0 | 0 |
| gstack-extend-upgrade | 3 (claude 3) | 0 | 1 | 0 | 0 |
| gstack-extend-init | 0 | 0 | 0 | 0 | 0 |
| review-and-prep | 1 (grok 1) | 2 | 1 | 0 | 0 |
| implement | 6 (claude 1, codex 3, cursor 2) | 1 | 1 | 0 | 0 |
| unattributed | 0 | 2 |  | 0 | 0 |

All 14 stage-runs rows have `source` `gstack-extend` and `outcome` `success`.
Agents: claude 5, codex 6, grok 1, cursor 2. Routes: 8 rows have no `route` key,
4 `conductor`, 1 `cli`, 1 `unknown`. Model is non-null on 12 rows and null on 2;
effort is non-null on 12 and null on 2. The capture does not cross-tabulate those
nulls with agent.

Of 84 gstack-extend skill-usage rows, 44 are legacy under the doctor's modern-row
rule, 40 are v1 `skill_run`, and 0 are v1 `skill_start`. None of them fall inside
the window. The last gstack-extend row is a `skill_run` at 2026-09-21T03:25:14Z
with `gstack_version` 1.87.4.0. Another source, `live`, has a tier-gated
`skill_run` at 2026-09-22T15:06:51Z with `gstack_version` 1.87.5.0, inside the
window. A stage-runs window that overlaps landed tier-gated upstream rows and
contains no `skill_start` is unexplained. It is not attributed to the tier read
at capture.

Six leftover handoffs, all start-only (no `done` key and no saved `row`).
Lifecycle of a start-only handoff is unknown: the file stores no lifecycle state.
Three are resumable skills (pair-review 1, review-and-prep 2), one is
non-resumable (implement), and two matched no enumerated checkout and are
unattributed. No handoff held a saved stage-runs row. The capturing run identified
no handoff of its own. An orphan handoff omits the skill, so it is attributable
only by rehashing `sha256(json([root, skill]))` unless it holds a saved
stage-runs row. 22 lock files: 6 share a hash with a current handoff, 5 rehash to
a skill that has a stage-runs row, and 11 are slot-used with no handoff and no
attributed stage-runs row. Locks identify persistent repository/skill slots,
not invocations; stage-runs rows carry no root to link them conclusively. The
lock counts do not establish a run count or place those runs in this window.

Gaps from this capture: zero v1 skill-usage rows in the window; four skills have
no stage-runs row (full-review, review-apparatus, test-plan, gstack-extend-init);
six start-only handoffs whose lifecycle is unknown; two handoffs unattributed;
eleven slot locks with no current handoff or attributable row, not eleven
missing runs; rows were read from one machine's files and carry no
machine identifier; no Codex, Grok, or Cursor transcript denominator. Claude
transcripts versus Claude stage-runs in the window match for seven skills.
gstack-extend-upgrade is unexplained (1 transcript, 3 Claude rows).
review-and-prep is unexplained (1 transcript, 0 Claude rows). Candidate causes,
not a finding: the doctor's whole-day window differs from this exact window; the
counter counts only Skill tool_use blocks, so a typed slash command may not
count; a paused run has a handoff but no row; the counter reads only
`~/.claude/projects` and ignores `CLAUDE_CONFIG_DIR`; a run spanning an upgrade
may leave no row.

### How this record was captured

Documented method, not a re-runnable script. The script stays private. A
re-runnable capture is the doctor-coverage TODO. Re-capture after any change to
the writer, the doctor, or the upstream fields this contract names
(`_repo_slug`, `_branch`, `gstack_version`, the 86400-second nulling).

Sources: `analytics/skill-usage.jsonl` under the selected logger's state root
(default `~/.gstack`; see [Configuration and storage](#configuration-and-storage)),
`$GSTACK_EXTEND_STATE_DIR/analytics/stage-runs.jsonl`, `telemetry/*.json`, and
`telemetry-locks/*.lock` (default `~/.gstack-extend`). An absent file is zero
rows with the absence recorded. Malformed JSONL lines are counted. A failure to
load the transcript counter is recorded as unavailable, never 0. Classification:
a skill-usage row is modern only when `v` is the integer 1, `session_id` is a
non-empty string, and `event_type` is `skill_start` or `skill_run`; everything
else with `source` `gstack-extend` is legacy. Handoffs split into start-only,
finish-attempted (a `done` key), and append-failed (a `row` key). A saved `row`
is attributed by `row.stage`; otherwise the hash is matched against git toplevels
enumerated under the home directory's clone and workspace parents, count only.
Claude counts call `transcripts(since, now)` on the exact window. gstack-extend
VERSION at capture: 0.29.0.1, commit af56fceba44df88139be2d51a9ab865245b03cc0.
gstack VERSION file at capture: 1.89.1.0. Upstream field behavior above was read
in that version's `gstack-telemetry-log` and `gstack-telemetry-sync` source;
`_branch`, `_repo_slug`, and `gstack_version` were also present on captured
`skill_run` rows. Unresolved: the two per-skill transcript mismatches, and the
absence of `skill_start` rows beside in-window tier-gated upstream rows.

### Pre-rollout baseline

Local implementation baseline captured 2026-09-20, before installing the
new blocks. Window: 2026-08-21T23:33:55.854332+00:00 through 2026-09-20T23:33:55.854332+00:00.

| Skill | Activation rows | Completion rows | Paired / eligible | Advisory transcripts |
|---|---:|---:|---:|---:|
| pair-review | 5 | 2 | 0/0 | 1 |
| roadmap | 20 | 20 | 0/0 | 15 |
| full-review | 2 | 2 | 0/0 | 0 |
| review-apparatus | 0 | 0 | 0/0 | 0 |
| test-plan | 1 | 1 | 0/0 | 0 |
| gstack-extend-upgrade | 0 | 0 | 0/0 | 0 |
| gstack-extend-init | 0 | 0 | 0/0 | 1 |
| review-and-prep | 0 | 0 | 0/0 | 0 |
| implement | 0 | 0 | 0/0 | 0 |

All nine ratios are **insufficient evidence**: historical starts lack the new
joinable schema. The scan also found one malformed line and one nameless row.
This is a pre-rollout baseline, not a zero-percent failure score. It includes
the since-retired review-apparatus and test-plan skills for historical accuracy.

### Review-apparatus diagnosis

In the 2026-09-20 planning sample, the review-apparatus claim of two invocations
but zero rows was a
**fleet-denominator versus local-numerator comparison error, not a skipped
block**. On the examined machine, zero local invocations and zero rows were
consistent. That diagnosis discharged the coverage hard stop. In that sample,
71% of recent transcript files were nested under
subagents.

### Full-history planning counts

Recorded in v0.27.2.0 on 2026-09-21; the original capture timestamp was not
retained. Corrected full-history planning counts, separate from the 2026-09-25
capture: roadmap 31 activation / 32 completion, full-review 3/3,
test-plan 1/1, pair-review 7/3, review-apparatus 0/0, plus one nameless
completion. Those totals alone do not establish pairing.
