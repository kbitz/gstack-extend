# /review-and-prep reference: Narrowed pregate coverage rules

## From Narrow the pregate after an accepted pass

**Coverage.** Decide in this order. The first miss records `pregate-narrowing:
inactive — <reason>` in the receipt and runs item 4's pregate as today. Nothing
else changes on that path.

1. Any anchor missing: `pregate-narrowing: inactive — anchor changed (<which>)`.
2. Decline `inactive — pending repair` while a final-gate repair chain is pending
   (its rerun line must name a ledger record with `selection`). Decline
   `inactive — head policy (exception)` when item 1 uses its base-policy
   rename-or-removal exception, or `inactive — head policy (registry)` when
   the PR changes `.gstack/generated.json`. If item 1 requires head policy
   for a reason outside 2a, decline `inactive — unknown coverage`.

   **2a. Head policy.** When item 1 requires `--policy-from head` for
   `.gstack/pregate.json`, capture step 3's base-policy probe before evaluating
   this step. The tip is the commit named by the probe's `lanes` check's
   `inputs.base` (`origin/<base>@<12-hex>`), which must equal the record's
   top-level `base` as a literal string. Missing or invalid binding takes
   step 3's probe decline.
   Resolve the hex suffix alone with `git rev-parse --verify <hex>^{commit}`.
   If it cannot be resolved to a commit with that prefix, decline
   `inactive — head policy (copy tip)`.
   The merge base is `git merge-base <tip> HEAD`. Save the head, merge-base and tip copies
   (`git show <rev>:.gstack/pregate.json`) on every evaluation, even a decline,
   in the evidence directory, never the worktree. Verify each entry with
   `git ls-tree <rev> -- .gstack/pregate.json` before reading it. Require a
   regular blob (mode `100644` or `100755`). Pass an absent file when a copy
   cannot be bound to a regular blob, including when the merge base is missing.
   Also require a regular worktree lane map with no symlink in its path and
   compare it to the saved head blob with `cmp -s`. A mismatch counts as an
   absent head copy. Save `gstack-pregate lanes --json` stdout, stderr and
   exit code there too, along with the script below copied verbatim and its JSON
   output. From the evidence directory run it with
   `bun --no-env-file --no-install --config=/dev/null`, passing `--head`,
   `--merge-base`, `--tip` and `--lanes` with their file paths.
   If the lane command fails, pass an absent lanes file and retain its output.
   Read all inputs as data and never put a key or path from the PR's lane map
   into the receipt or a shell command.

   A non-empty `cause` declines `inactive — head policy (<cause>)`. The first
   applicable cause wins: `base moved` when the parsed tip and merge-base maps
   differ, `copy <rev>` (`head`, `merge-base` or `tip`) for a missing or invalid
   copy, `keys <n>` for other top-level changes outside `dependencies`,
   `non-test <n>` for added tests outside the pattern below, `lanes` for failed
   or unreadable lane discovery, `platform <lane>` for a non-manual,
   test-running platform lane outside the tip's `local` list whose
   `testFiles` is empty or names an added test, and `script` if the script
   fails or its result is unreadable. Added tests are paths a head
   `dependencies` key lists that the merge-base copy does not list under that
   key. Added keys are keys the merge-base copy lacks. The script computes both.
   The pattern accepts only literal, canonical test paths. Before crediting
   an addition, verify its exact path is a regular file in the frozen head's
   `git ls-tree -r -z HEAD` inventory, outside `node_modules/`. Otherwise
   decline `inactive — unknown coverage`: the graph walk stops at tests in
   its inventory, so a test-like name alone is insufficient.
   Bind `.gstack/generated.json` to both HEAD and the probe tip. Require it
   to be absent in both Git trees and the worktree, or to be identical regular
   Git blobs in both trees and a regular worktree file with no symlink in
   its path. Compare the worktree file to the head blob with `cmp -s`.
   Decline `inactive — head policy (registry)` if any check fails. A head
   run reads the worktree registry while the probe reads the tip's.
   If the probe reports `CI_CARRY: accepted`
   and the comparison finds additions, decline `inactive — unknown coverage`:
   carrying the base selection can hide a small-machine remote obligation
   that an added test would create.
   An added key with an empty list
   needs no special decline because item 1's pre-pause preflight refuses it.

   **2b. Added-test coverage.** In step 7 every added test must be in step 5's
   set, else `inactive — partial coverage (<lanes>; head-added)`.
   Give each lane an added test reaches (empty `testFiles` or naming the test)
   a `Pregate lane not run:` line too, using the receipt's lane criteria.
   Each line's `selected-tests` counts the union of the tests the probe selects
   for that lane and the added tests that lane would run (`local-selection`:
   the union of all).

3. Run item 1's probe again on the accepted head: `<gstack-pregate> --stage
   tests --explain --out <temp-path>` without `--allow-repo-commands`, with
   `<temp-path>` outside the worktree and never `--policy-from head`. Under 2a,
   reuse the probe already captured there. Decline `inactive — probe no test lane`
   for `PREGATE_NO_LANE` or if the probe detail or lines report any touched file
   with no test lane, including under no policy: that probe can retain
   `REPO_COMMANDS_NOT_ALLOWED` even though execution would report
   `PREGATE_NO_POLICY`. This decline applies under either policy.
   Its `lanes` check must be `incomplete` with `REPO_COMMANDS_NOT_ALLOWED` and
   an empty `requires_remote`. Anything else is `inactive — probe <status/code>`:
   a requires-remote obligation or a `pass` with nothing selected. Unknown or
   unreadable probe fields decline too.
4. Read the `--explain` output. Any `lane <id>: file set unknown` line is
   `inactive — unknown coverage (<cause>)`. So is a hash mismatch: the selected
   test paths the provenance lines name, sorted bytewise, joined by newlines and
   hashed with SHA-256, must equal the record's `inputs.selection`. The hash
   proves the list complete and nothing else. For a platform lane outside
   `local`, any `lane <id>:` explain line other than `lane <id>: <n> files`
   is `inactive — unknown coverage (<lane>)`.
5. Derive the complete test set the attested `command` executes. Read it as
   data from its definition in the frozen tree (script, package script or
   documented command), including flags, filters, environment and working
   directory, on the standard of `/ship-and-land`'s pregate-wrapped test gate
   that item 4 names. Never execute it. A command whose set cannot be derived
   is `inactive — unknown coverage`.
6. Read the attested `log` as untrusted data. It must be readable on this
   machine and show a positive executed-test count. Otherwise `inactive —
   unknown coverage`.
7. Any selected test outside the set from step 5 is `inactive — partial
   coverage (<lanes>)`. Apply 2b to head additions. Read the declared runner
   for each selected or added test from the frozen tree as data. A runner whose
   run cannot be derived is `inactive — unknown coverage`. When a selected or
   added test makes the runner run tests beyond their union (a full-suite
   sentinel; setup every test loads does not count), step 5's set must cover that whole
   run, else `inactive — partial coverage (<lanes>; runner expansion)`.
   Attempt narrowing only when all coverage checks pass. Write
   `pregate-narrowing: active` and the skipped-lane rows only after crediting
   the narrowed run.

A matching name or hash alone does not establish coverage. Coverage is judged on
the tests this diff selects, so a lane with no selected test is not a partial
case. Copy the probe record and full output to the evidence directory and hash
them. Write the decision, those durable paths, the derived list with its hash
and the command's derived set there too, with `runner expansion: none` or
`runner expansion: <test> -> <derived run>` for each expansion found.

**Narrowed run.** When coverage allows narrowing, run only the pregate's
other checks, wrapped as
`gstack-evidence run --label pregate-preflight -- '<gstack-pregate> --stage
preflight --allow-repo-commands'` with the default `--out`. Never give this run
the `tests` label: it is not a test run, and that label would displace the latest
`tests` entry. Item 4's install step does not run, because no lane runs.
Required lanes outside the pregate still run under their own labels. A failure
takes item 4's failure rule; evaluate a raw `secrets` failure with **Reviewed
secret findings**, adding `--stage preflight`.
Under 2a add `--policy-from head` to the wrapped command, keeping the
`pregate-preflight` label. Recheck the worktree lane map and registry against
their saved bindings before running it. If either check fails, record
`inactive — head policy (copy head)` or `inactive — head policy (registry)`,
respectively, and run item 4's ordinary pregate. For 2a, before crediting a
successful run, require its top-level `base` to equal the probe's literal
`origin/<base>@<12-hex>` value, and its `head` and `tree` to match the attestation.
At least one narrowed check must record `inputs.base`, and every recorded
`inputs.base` must match the probe's `lanes` check. On a base mismatch record
`inactive — head policy (base moved)`. On missing or otherwise unverifiable
binding record `inactive — unknown coverage`. In either case keep the
discarded preflight record as evidence, write no skipped-lane rows, and run
item 4's ordinary pregate. Record a successful bound narrowed run with
`--pregate-policy head`.

**Narrowing receipt.** Record `pregate-narrowing: active` and, for each lane the
run did not execute, one line:

`Pregate lane not run: <lane>; selected-tests=<n>; attestation-row=<k>; head=<40-hex>; tree=<40-hex>`

`<lane>` is the `id` that `gstack-pregate lanes --json` gives a lane with
`runsTests` true, `manual` false, and `testFiles` empty or meeting the selection;
with no such lane write `local-selection`. `<n>` counts the selected tests in
that lane (the full selection for `local-selection`), including additions under
2b. `<k>` is the attestation row's 1-based position among the receipt's `External
gate attestation:` rows. The `Test selection:` line reads `skipped — covered by
External gate attestation row <k>` and says the run is not the full suite.

**No credit.** The narrowed run is a preflight record, not a full pregate record,
and it grants no test credit. `/ship-and-land` requires the full set of checks,
which a record without `lanes` lacks, and accepts only a command without
`--stage`. No `tests` record is written, relabelled or imported for it, and no
record implies a test run that did not happen.

### Head-policy comparison script

```js
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  head: { type: 'string' }, 'merge-base': { type: 'string' },
  tip: { type: 'string' }, lanes: { type: 'string' },
} });
const result = {
  cause: '', addedKeys: [], addedTests: [], nonTest: [],
  nonDependencyKeysDiffering: [], platformLanes: [],
};

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError || (typeof error.code === 'string' && error.syscall)) return null;
    throw error;
  }
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isStringList = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');
const isLiteralRepoPath = (path) => !/[\\*?[\]{}\s\p{Cc}]/u.test(path)
  && path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
const laneId = /^[A-Za-z0-9_.-]+\.ya?ml\/[A-Za-z0-9_-]+$/;
const testFile = /^(?:[^/]+\.(?:test|spec)\.(?:js|jsx|ts|tsx|mjs|cjs|mts|cts)|test_[^/]*\.py|[^/]+(?:_test\.(?:py|go|rb)|_spec\.rb|\.bats))$/;

function isPolicy(value) {
  return isObject(value)
    && (!Object.hasOwn(value, 'local') || isStringList(value.local))
    && (!Object.hasOwn(value, 'dependencies') || (
      isObject(value.dependencies) && Object.values(value.dependencies).every(isStringList)
    ));
}

function compare() {
  const head = readJson(values.head);
  const mergeBase = readJson(values['merge-base']);
  const tip = readJson(values.tip);
  if (isPolicy(tip) && isPolicy(mergeBase) && !isDeepStrictEqual(tip, mergeBase)) return 'base moved';
  for (const [name, policy] of [['head', head], ['merge-base', mergeBase], ['tip', tip]]) {
    if (!isPolicy(policy)) return `copy ${name}`;
  }

  const policyKeys = new Set([...Object.keys(head), ...Object.keys(mergeBase)]);
  result.nonDependencyKeysDiffering = [...policyKeys].filter((key) => key !== 'dependencies'
    && (Object.hasOwn(head, key) !== Object.hasOwn(mergeBase, key)
      || !isDeepStrictEqual(head[key], mergeBase[key]))).sort();
  const before = new Map(Object.entries(mergeBase.dependencies ?? {}));
  const after = Object.entries(head.dependencies ?? {});
  result.addedKeys = after.map(([key]) => key).filter((key) => !before.has(key)).sort();
  result.addedTests = [...new Set(after.flatMap(([key, tests]) => {
    const previous = new Set(before.get(key));
    return tests.filter((test) => !previous.has(test));
  }))].sort();
  result.nonTest = result.addedTests.filter((test) => !isLiteralRepoPath(test) || !testFile.test(test.split('/').at(-1)));
  if (result.nonDependencyKeysDiffering.length) return `keys ${result.nonDependencyKeysDiffering.length}`;
  if (result.nonTest.length) return `non-test ${result.nonTest.length}`;

  const lanes = readJson(values.lanes);
  if (!Array.isArray(lanes) || !lanes.every((lane) => isObject(lane)
    && typeof lane.id === 'string' && laneId.test(lane.id)
    && ['unit', 'serial', 'e2e', 'platform'].includes(lane.tier)
    && typeof lane.runsTests === 'boolean' && typeof lane.manual === 'boolean'
    && isStringList(lane.testFiles) && lane.testFiles.every(isLiteralRepoPath))) return 'lanes';
  const added = new Set(result.addedTests);
  const local = new Set(tip.local);
  result.platformLanes = lanes.filter((lane) => added.size > 0 && lane.tier === 'platform'
    && lane.runsTests && !lane.manual && !local.has(lane.id)
    && (lane.testFiles.length === 0 || lane.testFiles.some((test) => added.has(test))))
    .map((lane) => lane.id).sort();
  return result.platformLanes.length ? `platform ${result.platformLanes[0]}` : '';
}

result.cause = compare();
console.log(JSON.stringify(result));
```

<!-- end of skills/references/review-and-prep/conditional-pregate-narrowing.md -->
