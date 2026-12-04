### [full-review:necessary] Consolidate duplicated GraphQL lexers in roadmap-gh gh.ts and mutate.ts to eliminate escape-handling drift
- **ID:** wi-a1a8b6
- **Deferred by:** developer, 2026-12-04: "Your recs are fine"
- **Description:** The hand-written GraphQL lexer in assertReadOnlyGraphQL() (src/roadmap-gh/gh.ts:879-971) is duplicated by a second production GraphQL lexer (lexGraphQLForAllowlist in src/roadmap-gh/mutate.ts:331-403), and the two lexers diverge subtly on trailing-backslash handling inside quoted strings (gh.ts:929 vs mutate.ts:368).
- **Hypothesis (untested):** Delete one of the two production GraphQL lexers and share one strict tokenizer between assertReadOnlyGraphQL() in gh.ts and assertAllowlistedMutationDocument() in mutate.ts — re-investigate before implementing
- **Evidence:** Hygiene and consistency-auditor inspected src/roadmap-gh/gh.ts:879-971 and src/roadmap-gh/mutate.ts:331-403 at 1d0e088; no failure was reproduced.
- **Found in:** src/roadmap-gh/gh.ts:879-971 (also src/roadmap-gh/mutate.ts:331-403)
- **Context:** `roadmap-gh` contract, auth-env, and state-root drift ahead of write-path enablement
- **Effort:** ? (user triages in /roadmap)
- **Scheduling note:** Should land as a small Track ahead of Track 118A-1b (the apply executor), not folded into it.
