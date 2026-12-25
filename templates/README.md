# Proof kit

Templates taken from this project, for any project that publishes numbers and wants readers to be able to check them. Project details are replaced by `<PLACEHOLDERS>`.

| File | What it becomes |
| --- | --- |
| [README.template.md](README.template.md) | The README source, with places for generated numbers |
| [JUDGES.md](JUDGES.md) | A short walkthrough that says what the reader should see |
| [REPRODUCE.md](REPRODUCE.md) | Checks in three levels: evidence, tests, live |
| [THREAT_MODEL.md](THREAT_MODEL.md) | How the product could be wrong, and the guard for each case |
| [evidence/README.md](evidence/README.md) | What each evidence file shows, and does not show |
| [evidence/claims.schema.json](evidence/claims.schema.json) | JSON Schema of the claims ledger |
| [scripts/](scripts/) | `verify`, `verify:tamper`, `proof` and `stats` |
| [.githooks/pre-commit.template](.githooks/pre-commit.template) | Runs your repository check on each commit |

## How to use it

1. Copy the folder to the root of the new project.
2. Search for `<` and replace each placeholder.
3. Remove `.template` from the script and hook names. The ending keeps this project's own lint and type checks away from them.
4. Write the parts that are not here, because they depend on your data:
   - `scripts/lib/evidence-numbers.ts` recomputes each number from your saved rows. It exports `readEvidence`, `readRuns` and `readFinalRuns`.
   - `scripts/lib/result-classes.ts` lists the rows of your results table.
   - `scripts/evidence-sums.mjs` writes and checks the hashes.
   - `<CHECK_SCRIPT>` looks for keys and wording you don't allow.
   - The benchmark helpers that `proof.ts` and `stats.ts` import from `bench/`, `lib/` and `components/`.

   The versions in [this project's scripts folder](../scripts/) are working examples.
5. Commit the pass rules before the final run. Never change them after you see the results.

The scripts will not run as they are. They show the structure, and the imports tell you what to supply.
