### [review:files=src/secret-dispositions/cli.ts] Use git cat-file blob instead of git show for committed dispositions check
- **ID:** wi-caa4f4
- **Filed by:** worker
- **Description:** src/secret-dispositions/cli.ts:219 reads committed .gstack/secret-dispositions.json via git show HEAD:... without --no-textconv, so a textconv filter matching *.json could alter the compared bytes.
- **Evidence:** Base-only non-blocking finding C10 during Track 120B review.
- **Why it can wait:** Pre-existing on main and non-blocking; existing secret-dispositions tests pass.
- **Revisit when:** Next Track touching src/secret-dispositions/cli.ts.
