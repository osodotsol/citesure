# Reproduce our results

Three levels, from the quickest to the one that needs keys. All commands run in a copy of this repository, after:

```bash
git clone https://github.com/osodotsol/citesure.git
cd citesure
npm ci
```

You need Node 20 or later. CiteSure was built on Node 24.

## 1. Evidence checks (no keys, no network)

| Command | What it does | You should see |
| --- | --- | --- |
| `npm run verify` | Compares each evidence file with its hash, grades the judge's saved raw replies again, recomputes every number, and compares the README and the claims ledger with them | Four `✔` lines, then `VERIFY OK` |
| `npm run verify -- --details` | The same, with one line for each number | A long list, then `VERIFY OK` |
| `npm run proof` | Replays the final run class by class, with dev and test counts and every wrong case, against the pass rules | `ALL PASS RULES MET` |
| `npm run verify:tamper` | Copies the evidence to a temporary folder, changes one byte of a result and runs verify on the copy | `VERIFY FAILED: evidence/runs/... has changed`, then `TAMPER CHECK OK` |

`verify` and `proof` end with exit code 1 when something is wrong. `verify:tamper` ends with 0 when verify refused the changed copy.

**What this proves.** The numbers follow from the saved rows, and the files have not changed since their hashes were written. **What it does not prove.** It cannot show that the paper databases or Gemini would answer the same today. It also cannot rule out that files and hashes were changed together, so compare them with the commit dates in git:

```bash
git log --format="%h %cI %s" -- evidence/PROTOCOL-resolve.txt evidence/PROTOCOL-judge.txt evidence/runs
```

You should see the commit with the pass rules before the commit with the final run.

## 2. Tests (no keys)

| Command | What it does | You should see |
| --- | --- | --- |
| `npm test` | Unit and contract tests. Paper databases and Gemini are simulated | Every test passes |
| `npx playwright install chromium` | Downloads the test browser, once. Needs network | The download finishes |
| `npm run test:e2e` | Browser tests against a local server | Every test passes |
| `npm run lint` and `npm run typecheck` | Code checks | No errors |
| `npm run check:repo` | Looks for keys, `.env` files and wording we don't allow | `check-repo: ... files ok` |

The counts of our last full run are in [evidence/test-run.json](evidence/test-run.json). GitHub Actions runs `check:repo`, `verify`, lint, typecheck and all tests on every push. Not every run there passed: run 7, on the commit that added the final results, failed because three tests assumed that no final run existed yet.

## 3. Live checks (need keys, and give new results)

Put `GEMINI_API_KEY` and `OPENALEX_API_KEY` in `.env.local` ([docs/DEPLOY.md](docs/DEPLOY.md) lists the names).

| Command | Needs | What it does |
| --- | --- | --- |
| `npm run bench:resolve` | OpenAlex key | Looks up all reference cases again |
| `npm run bench:judge` | Gemini key | Judges all 34 sentences again |
| `npm run bench:run-time` | Both keys | Times one draft with 30 citations |
| `npm run samples:generate` | Both keys | Runs the three sample drafts again and **overwrites** the files in `samples/` |

- Expect small differences. The databases change, and the model can answer differently each time.
- The benchmark commands add a file to `evidence/runs/` and never replace one. Your run will not count as final, because the code has changed since the rules were committed. The file says so.
- The benchmark commands also update the hashes. If you change or add a file in `evidence/` by hand, `verify` fails until you run `npm run evidence:sums`. That is on purpose.

To check one draft by hand: `npm run dev`, open http://localhost:3000/check, tick the box and press **Check citations**.

## Update the README after a change

```bash
npm run test:count      # runs all tests and saves the counts
npm run evidence:sums   # writes the hashes
npm run stats           # writes README.md
npm run captures        # saves the output of verify and verify:tamper
npm run stats           # puts the new output in README.md
npm run verify
```
