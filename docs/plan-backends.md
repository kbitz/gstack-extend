# Plan backends

Status: **Experimental (New/Beta)** — live-GitHub qualification is **qualification unknown** (automated tests run offline against recorded, scrubbed fixtures only).

By default, every project uses the `files` plan backend (`ROADMAP.md`, `docs/roadmap-shipped.md`, `docs/roadmap-future.md`). With no setting, every existing command and skill behaves unchanged.

## Per-project backend setting

Projects may opt into a backend by placing an HTML comment marker at the top level of `CLAUDE.md` (root `CLAUDE.md` takes precedence when it is a regular file, even if empty; otherwise `docs/CLAUDE.md` is read):

```markdown
<!-- roadmap:plan_backend=files -->
```

Allowed values:

- `files` (default when unset) — local Markdown planning documents only.
- `mirror` — files remain authoritative; GitHub Issues and a Project v2 mirror the plan.
- `github` — GitHub Issues and a Project v2 act as the plan backend.

Parsing rules:

- Markers inside fenced code blocks (backtick or tilde fences) and inline code spans are ignored as examples.
- Indented markers (4+ leading spaces or a leading tab), empty or unknown values, and conflicting duplicate markers fail closed with `invalid_config`.

## Sync ID map (`.gstack/roadmap-gh-map.json`)

Plan membership is tracked in a repo-local JSON map (default `.gstack/roadmap-gh-map.json`, overridable with `--map <path>`) using schema `roadmap-gh-map/v1`:

```json
{
  "schema": "roadmap-gh-map/v1",
  "repo": "example-org/example-repo",
  "projectNumber": 1,
  "trustedLogins": ["example-maintainer"],
  "localOnly": ["wi-001122"],
  "items": {
    "wi-a1b2c3": {
      "issueNumber": 101,
      "issueNodeId": "I_kwDOExample01",
      "kind": "track"
    }
  }
}
```

Validation rules:

- Every key in `items` must be a valid `wi-<4..8 lowercase hex>` work-item ID (`work-item-id/v1`).
- Every `issueNumber` must be a positive integer, and no two `wi-` IDs may map to the same `issueNumber`.
- `repo` (optional) must match `owner/repo`.
- `projectNumber` (optional) must be a positive integer.
- `trustedLogins` (optional) must be non-empty ASCII GitHub login strings (without a leading symbol).
- `localOnly` (optional) is an array of valid `wi-<4..8 lowercase hex>` work-item IDs. `plan` never proposes a create, update, or adopt for `localOnly` items and lists them as `LOCAL_ONLY (<wi>)`. Malformed entries fail closed with `invalid_map`.
- An absent default map file is treated as an empty map (`items: {}`). An explicit `--map <path>` that does not exist, malformed JSON, or schema violations fail closed with `invalid_map`.

## Plan membership and hidden markers

The initial GitHub snapshot applies strict membership filtering.

1. The snapshot admits an issue when its `issueNumber` is present in the sync ID map and its `author.login` matches a trusted login (case-insensitive ASCII). The issue must also match the stored node ID when the map includes one.
2. When `trustedLogins` is not configured in the map or via `--trusted-login`, the authenticated `gh` `viewer.login` is used as the sole trusted login. If no trusted login can be resolved, the command fails closed (`no_trusted_logins`).
3. The snapshot reports unmapped issues, node ID mismatches, and mapped issues from untrusted authors in `excluded`. Mirror-mode `plan` can admit an issue through the adoption checks below.

An HTML comment in the issue body identifies its work item.

```markdown
<!-- roadmap-gh:id=wi-a1b2c3 -->
```

The snapshot lists missing, duplicate, malformed, or mismatched markers on admitted issues in `markerMismatches`. `plan` can propose adding a missing marker. Duplicate, malformed, or conflicting markers require manual reconciliation.

## GitHub Project v2 mapping

`bin/roadmap-gh` expects **one selected Project v2 per repository** with:

- **`Group`** (single-select field): maps active Roadmap Groups (`Group <num>: <name>`) in option order.
- **`Seq`** (number field): 1-based sequence within each Group.
- **Native `blocked-by` issue relationships**: maps Track `_blocked-by:` dependencies (resolving both `wi-<hex>` and `Track <id>` references). A Track label shared by two or more work items is refused when referenced by an active Track (`ambiguous_blocker`).
- **GitHub due-date / Date fields**: **left completely untouched** for their usual purpose. `bin/roadmap-gh` never reads due-date values for planning logic and never emits any diff operation touching a Date/due-date field.

## CLI: `bin/roadmap-gh` (read-only)

`bin/roadmap-gh` is strictly read-only. It never mutates GitHub Issues or Projects, never modifies files in the repository work tree, and never opens token or credential files directly. Every GitHub read executes through the `gh` CLI using the user's own authentication (and never passes `--show-token`). Write subcommands such as `apply` and `migrate` are rejected with exit `2`.

### Subcommands

`[repo-path]` (default: the current directory) may be any directory inside the repository; `bin/roadmap-gh` resolves the enclosing trusted Git worktree root once (owned by you or root, not world-writable, and with a non-symlink `.git` marker) and reads `CLAUDE.md`, the ID map and the roadmap files from that root.

- `bin/roadmap-gh pull [options] [repo-path]`
  - Fetches repository Project v2 metadata, paginated Project items (up to 50 pages), and batched aliased issue reads for any mapped issues removed from the Project.
  - Filters members strictly by ID map and trusted logins.
  - Atomically writes `snapshot.json` (`roadmap-gh-snapshot/v1`, with a deterministic SHA-256 `fingerprint`) and a parseable staged `ROADMAP.md` to an **external staging directory** outside the repository.
- `bin/roadmap-gh plan [options] [repo-path]`
  - Computes the minimal diff (`roadmap-gh-plan/v1`) between the local files plan and the live GitHub snapshot. It reads `ROADMAP.md` at the root or under `docs/` and the optional `roadmap-shipped.md` and `roadmap-future.md` archives, preferring `docs/` for the archives. When both the active roadmap and the Future archive hold Future bullets, `plan` uses the active roadmap's bullets (`bin/roadmap-audit` reports `SPLIT_INCOMPLETE`).
  - Fails closed (`missing_work_item_id`) if any active Track lacks a valid `_id: wi-<hex>_` line.
  - Emits `PLAN_ID: <64 lowercase hex>` (`planId` in JSON) in every backend mode. It hashes the plan as JSON with recursively sorted object keys using SHA-256. The hash binds the backend, repository, Project, repository visibility, snapshot fingerprint, blockers, operation identities and input blobs. Discovery counts, `source` and `pacing` stay outside the hash. The upcoming `apply` subcommand will use `PLAN_ID` as its approval handle. This release only displays it.
  - Emits `COUNTS:` per operation kind (separating Track and Future creates, plus executable, manual, and deferred totals), full untruncated `CREATE` lines (showing kind, Group, Seq, and blockers), `INPUT <path> <blob>` lines (Git blob SHA-1 of each planning document, `CLAUDE.md` and sync ID map it reads), `LOCAL_ONLY (<wi>)` lines, `MANUAL` lines (replacing the old `GROUP_OPTIONS:` line for Group option adds/renames/reorders in final order, and for malformed, duplicate, or conflicting markers), and `DEFERRED` lines for missing Group options. Seq and other planned operations still appear when a Group value is deferred.
  - In `mirror` mode only, `plan` reads issues created by each trusted login, newest first. It reads up to 20 pages of 50 per login by default. Raise the bound with `--discovery-pages <n>`. A trusted issue carrying one valid marker can become `ADOPT #<n> (<wi>)` when both the issue and the work item are unmapped. Ambiguous claims for that work item suppress a create and produce a manual entry or blocker. An observed untrusted marker appears as `IGNORED_MARKER #<n> (<wi>) author=<login>`.
  - In `mirror` mode, a batched read verifies candidate Future issue URLs. A trusted issue in the mirror repository carrying the source repository's `roadmap-dedup` marker can become `ADOPT #<n> (<wi>)` after its live state is confirmed. A verified pointer in another repository is listed as `FILED_ELSEWHERE (<wi>)` and gets no operation. An incidental URL changes nothing.
  - In `mirror` mode, `plan` surfaces plan-time blockers (`marker_conflict`, `viewer_not_trusted`, `missing_write_scope`, `duplicate_marker`, `title_too_long`) as `BLOCKER <code>` lines with context, `side_effects=none`, troubleshooting anchor, and `FIX:` (carried in JSON as `blockers`).
  - In `mirror` mode, `plan` prints `VISIBILITY: <PRIVATE|PUBLIC|INTERNAL|unknown>` (`unknown` when GitHub returns no visibility) and `SOURCE: <HEAD commit> plan_files=<clean|dirty>` directly after the `PLAN` header (JSON `source: { head, planFiles }`). `plan_files=clean` means Git status reports no entries for the repository-relative `INPUT` paths and the targets of supported in-repository symlinks. Staged, unstaged, untracked, or ignored entries count as `dirty`, as expected after the upcoming `apply` writes the sync ID map and until the map is committed. `SOURCE` observes Git state after the inputs are read. The `INPUT` hashes identify the bytes used to build the plan. If status is unavailable, for example with an unborn HEAD, a link outside the worktree, an indirect symlink, a nested Git boundary, or a `filter` attribute on a checked path, `plan` continues with `SOURCE: none plan_files=unknown` (`{ "head": null, "planFiles": "unknown" }` in JSON).
  - In `mirror` mode, `plan` prints `PACING: mutations=<n> min_documents=<n> min_seconds=<n> runs=<n>` directly after `COUNTS:` (JSON `pacing: { mutations, minDocuments, minSeconds, runs }`). Every figure is a lower bound derived from the pacing constants (at most 5 creates per document, 20 mutations per document, 1 second between documents, 60 aliases per rolling minute, 450 aliases per rolling hour), assuming no rate-limit waits and no other writes in the last hour. Adopts are map-only and count as zero mutations. `runs` is the number of rolling-hour runs needed. It is `0` when there are no executable operations and `1` when only adopts remain.
  - Emits `STATUS: in-sync` or `STATUS: changes` with exit `0`, including plans with `BLOCKER` lines. `discovery_incomplete` refuses with exit `2`. Existing `roadmap-gh-plan/v1` JSON keys remain. `totalOperations` counts entries in the legacy operations summary, including one Group-option change when present. Use `counts.executable` for the expanded count including adoption. A plan can report `changes` for manual work, deferred values, adoption or blockers alone.
- `bin/roadmap-gh doctor [options] [repo-path]`
  - Checks `backend`, `gh-cli`, `gh-auth`, `id-map`, `repo`, `project`, `project-fields`, and `trusted-logins`. In `mirror` mode, also checks `write-scope` (passes with `project` and either `repo` or `public_repo`, warns when scopes are unlisted, and fails when authentication fails or listed scopes are insufficient), `trusted-viewer` (checks the authenticated viewer against the effective `trustedLogins` allowlist), and `map-tracking` (uses `git check-ignore -v`, passes for tracked or unignored maps, and warns when the map is ignored or Git cannot check it).
  - If a parent directory rule such as `.gstack/` ignores the map, change it to `.gstack/*` before adding `!/.gstack/roadmap-gh-map.json` to the root `.gitignore`. If the matching rule is in a nested `.gitignore`, anchor the exception at that file's directory. Git cannot re-include a file inside an ignored directory.
  - Reports `OK`, `WARN`, or `FAIL` per check and `STATUS: ok | warn | fail` (or `roadmap-gh-doctor/v1` with `--json`). A `gh-auth` warning or `write-scope` result with a scope fix includes `"recovery": "ask_human"` in JSON.
- `bin/roadmap-gh backend [--json] [repo-path]`
  - Local read-only lookup of the repository's `roadmap:plan_backend` setting (reusing `readPlanBackend`, with no `gh` or network call).
  - Prints `PLAN_BACKEND: files|mirror|github` (or `{"schema":"roadmap-gh-backend/v1","backend":"..."}` with `--json`) and exits `0`, or prints `ERROR invalid_config:` and exits `2`.

### Options

- `--repo <owner/repo>` — GitHub repository slug (must match ID map `repo` if set; default: ID map `repo`, else `git remote get-url origin`).
- `--project <number>` — select Project v2 number (default: ID map `projectNumber`, else unique linked Project).
- `--map <path>` — path to the sync ID map (default `.gstack/roadmap-gh-map.json`).
- `--trusted-login <login>` — trusted GitHub author login (repeatable).
- `--staging-dir <path>` — external staging directory for `pull`. Any path resolving inside the repository work tree is refused (`invalid_staging_dir`), and a staging path under a directory another local user could modify (group- or world-writable without the sticky bit, or owned by someone other than you or root) is refused (`unsafe_staging_dir`).
- `--discovery-pages <n>` — maximum number of 50-issue pages per trusted login during mirror-mode `plan` discovery (default: `20`). Pass a positive 32-bit integer with `plan`.
- `--json` — emit machine-readable JSON.
- `-h`, `--help` — print usage contract and exit `0`.

### External staging directory default

When `--staging-dir` is omitted, `pull` writes to:

1. `<state-root>/projects/<slug>/roadmap-gh/staging` when `<state-root>/projects/<slug>/` already exists (where `<state-root>` is absolute `GSTACK_STATE_ROOT`, else `GSTACK_HOME`, else `$HOME/.gstack`), or
2. `$HOME/scratch/gstack-roadmap-gh/<slug>/staging` otherwise.

### Exit codes

- `0` — success (including valid `plan` output with `STATUS: in-sync` or `STATUS: changes`, and healthy/warn `doctor`).
- `1` — failing `doctor` check, or Bun prerequisite / runtime dependency refusal from `bin/roadmap-gh`.
- `2` — usage, configuration, authentication, or GitHub API refusal (`ERROR <code>:` and `FIX:` on stderr).

### Internal mutation runner contract

Track 118A-1f adds the runner and an offline test harness ahead of the write
executor in Track 118A-1b. The runner reports `not_sent` only for a local refusal
or a verified failure to launch `gh`. Remote validation errors, rate-limit
responses, and incomplete HTTP framing cannot establish that a mutation was
never sent. Unknown outcomes remain `uncertain`. The runner retains rate-limit
and cooldown evidence so the executor can wait, and Track 118A-1b reconciles
uncertain creates by reading GitHub before considering another write.

## Unresolved probes (required before write-path qualification)

No live-GitHub qualification has run yet. The following five GitHub API and Project v2 behaviors remain unresolved probes and must be verified against live GitHub before write-path (`apply` / `migrate`) work lands:

1. **Project v2 single-select option order:** whether the GraphQL API order of `Group` single-select options matches Group display order across all Project views.
2. **Updating a single-select option by ID:** whether renaming or reordering a single-select option while preserving its option ID preserves existing item field values on all linked issues.
3. **Project v2 field-value writer attribution (`creator`):** whether `creator { login }` on Project v2 field values is reliably populated by GitHub's GraphQL API (current reader treats it defensively as nullable/unknown).
4. **GitHub's due-date field grouping behavior:** confirming how GitHub's built-in due-date / Date field groups and renders items so the sync never interferes with it.
5. **Parent-issue behavior when all sub-issues close:** whether GitHub automatically closes or alters parent issues when all child sub-issues are closed.

## Troubleshooting and recovery

- **`PREREQ_BUN_MISSING` / `PREREQ_BUN_TOO_OLD` / `PREREQ_DEPS_MISSING`:** ensure Bun 1.3.3+ is on `PATH` and run `./setup --host auto` (or `bun install --production --frozen-lockfile`) in the gstack-extend checkout.
- **`ERROR gh_auth_failed` or GraphQL permission errors:** check `gh auth status`. For read-only queries, a person runs in a terminal: `gh auth refresh -h github.com -s read:project` (mirror-mode writes need `-s project`). When `GH_TOKEN` or `GITHUB_TOKEN` is set, a person replaces that variable's token with one that has `read:project` for reads, or a classic token with `repo` and `project` scopes (or a fine-grained token with Issues and Projects read and write access) for mirror-mode writes.
- **`ERROR invalid_staging_dir`:** pass `--staging-dir` pointing outside the repository work tree, or omit it to use the external default.
- **`ERROR unsafe_staging_dir`:** pass `--staging-dir` under directories only you or root can modify.
- **`ERROR missing_work_item_id`:** run `bin/roadmap-id migrate <repo>` to assign canonical `wi-<hex>` IDs to active Tracks.
- **`ERROR ambiguous_blocker`:** name the intended blocker by its canonical `wi-<hex>` ID in `_blocked-by:`.
- **`ERROR unsupported_subcommand`:** `bin/roadmap-gh` is read-only; write operations are not implemented in this command.

### <a id="discovery_incomplete"></a>`discovery_incomplete`
Mirror-mode `plan` discovery reached the per-login page bound (default 20 pages of 50 issues) before reading every issue created by a trusted login. Side effects are `none`. Raise `--discovery-pages <n>` above the current bound to get a complete plan. If you already know the matching issue, you can record its `issueNumber`, `issueNodeId`, and `kind` in `.gstack/roadmap-gh-map.json`. Discovery still has to complete before `plan` emits a diff.

### <a id="duplicate_marker"></a>`duplicate_marker`
A work item has competing trusted marker claims, or an issue carrying its marker disagrees with the sync ID map. Side effects are `none`. Remove the marker from the extra issue or correct the map, then rerun `plan`. You can also close an extra open issue. The planner keeps an existing mapping and prefers open claims when looking for an unmapped issue. If only closed claims remain, remove the extra markers to identify one issue.

### <a id="marker_conflict"></a>`marker_conflict`
A mapped or adopted issue's body carries a valid `roadmap-gh` marker naming a different work-item ID (or multiple distinct valid IDs). Side effects: `none`. Edit the issue body so it carries only the expected `<!-- roadmap-gh:id=wi-<hex> -->` marker, or fix the sync ID map entry.

### <a id="viewer_not_trusted"></a>`viewer_not_trusted`
In mirror mode, the authenticated `gh` viewer login is not in the effective `trustedLogins` allowlist. Side effects: `none`. Add the login to `trustedLogins` in `.gstack/roadmap-gh-map.json` or pass `--trusted-login <login>`.

### <a id="missing_write_scope"></a>`missing_write_scope`
In mirror mode, `gh auth status` lists token scopes that are missing `project` (note that `read:project` is not enough for writes) and/or both `repo` and `public_repo`. Side effects: `none`. A person runs in a terminal: `gh auth refresh -h github.com -s project` (or `-s repo` / `-s project,repo` when `repo` is missing). When `GH_TOKEN` or `GITHUB_TOKEN` is set in the environment, a person instead replaces that variable's token with a classic token that has the `repo` and `project` scopes, or a fine-grained token with Issues and Projects read and write access. Unlisted scopes (`Token scopes: none` or no scope line) or a failed scope check leave write scope unverified and produce no `missing_write_scope` blocker. When the blocker is present, `plan` still exits `0` with `STATUS: changes` and reports `"recovery": "ask_human"` on the JSON blocker.

### <a id="title_too_long"></a>`title_too_long`
A planned issue create or title update exceeds the planner's limit of 256 Unicode code points. Side effects are `none`. Shorten the title in its source roadmap or Future archive and rerun `plan`.
