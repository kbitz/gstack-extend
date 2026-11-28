# /review-and-prep reference: Narrowed pregate coverage rules

## From Narrow the pregate after an accepted pass

**Coverage.** Decide in this order. The first miss records `pregate-narrowing:
inactive — <reason>` in the receipt and runs item 4's pregate as today. Nothing
else changes on that path.

1. Any anchor missing: `pregate-narrowing: inactive — anchor changed (<which>)`.
2. Item 1 requires `--policy-from head` or runs the PR on the base policy under
   its rename-or-removal exception, or a final-gate repair chain is still
   pending: `inactive — head policy` or `inactive — pending repair`. The probe
   refuses head policy without `--allow-repo-commands`, and a repair's rerun
   line must name a ledger record with `selection`.
3. Run item 1's probe again on the accepted head: `<gstack-pregate> --stage
   tests --explain --out <temp-path>` without `--allow-repo-commands`, with
   `<temp-path>` outside the worktree and never `--policy-from head`. Its
   `lanes` check must be `incomplete` with `REPO_COMMANDS_NOT_ALLOWED` and an
   empty `requires_remote`. Anything else is `inactive — probe <status/code>`:
   a touched file with no test lane (`PREGATE_NO_LANE`), a requires-remote
   obligation, or a `pass` with nothing selected. Also decline if the probe
   detail or lines report any touched file with no test lane, including under
   no policy (`inactive — probe no test lane`): that probe can retain
   `REPO_COMMANDS_NOT_ALLOWED` even though execution would report
   `PREGATE_NO_POLICY`. Unknown or unreadable probe fields decline too.
4. Read the `--explain` output. Any `lane <id>: file set unknown` line is
   `inactive — unknown coverage (<cause>)`. So is a hash mismatch: the selected
   test paths the provenance lines name, sorted bytewise, joined by newlines and
   hashed with SHA-256, must equal the record's `inputs.selection`. The hash
   proves the list complete and nothing else.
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
   coverage (<lanes>)`. Every selected test inside it is `pregate-narrowing:
   active`.

A matching name or hash alone does not establish coverage. Coverage is judged on
the tests this diff selects, so a lane with no selected test is not a partial
case. Copy the probe record and full output to the evidence directory and hash
them. Write the decision, those durable paths, the derived list with its hash
and the command's derived set there too.

**Narrowed run.** On `active`, run only the pregate's other checks, wrapped as
`gstack-evidence run --label pregate-preflight -- '<gstack-pregate> --stage
preflight --allow-repo-commands'` with the default `--out`. Never give this run
the `tests` label: it is not a test run, and that label would displace the latest
`tests` entry. Item 4's install step does not run, because no lane runs.
Required lanes outside the pregate still run under their own labels. A failure
takes item 4's failure rule; evaluate a raw `secrets` failure with **Reviewed
secret findings**, adding `--stage preflight`.

**Narrowing receipt.** Record `pregate-narrowing: active` and, for each lane the
run did not execute, one line:

`Pregate lane not run: <lane>; selected-tests=<n>; attestation-row=<k>; head=<40-hex>; tree=<40-hex>`

`<lane>` is the `id` that `gstack-pregate lanes --json` gives a lane with
`runsTests` true, `manual` false, and `testFiles` empty or meeting the selection;
with no such lane write `local-selection`. `<n>` counts the selected tests in
that lane (the full selection for `local-selection`), and
`<k>` is the attestation row's 1-based position among the receipt's `External
gate attestation:` rows. The `Test selection:` line reads `skipped — covered by
External gate attestation row <k>` and says the run is not the full suite.

**No credit.** The narrowed run is a preflight record, not a full pregate record,
and it grants no test credit. `/ship-and-land` requires the full set of checks,
which a record without `lanes` lacks, and accepts only a command without
`--stage`. No `tests` record is written, relabelled or imported for it, and no
record implies a test run that did not happen.

<!-- end of skills/references/review-and-prep/conditional-pregate-narrowing.md -->
