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

Pass the instruction file the discovered land-and-deploy copy reads for
`## Deploy Configuration` in the bound checkout (`CLAUDE.md` or `AGENTS.md`)
as `--doc` and the other file as `--alt`. The helper reads the alternate only
when the host file is absent.

```bash
"<extend-root>/bin/deploy-config" --doc "<bound checkout's host instruction file>" --alt "<bound checkout's other instruction file>"
```

The helper prints `NO_DEPLOY` only for an active section with a `Platform` field
and every deploy field set to `none`, and prints `NOT_NO_DEPLOY` otherwise. See
`deploy-config --help` for the full rule.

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
