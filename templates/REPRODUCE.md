# Reproduce our results

```bash
git clone <REPO_URL>
cd <PROJECT_SLUG>
npm ci
```

You need <RUNTIME_AND_VERSION>.

## 1. Evidence checks (no keys, no network)

| Command | What it does | You should see |
| --- | --- | --- |
| `npm run verify` | Checks hashes, recomputes every number, compares the README and the claims ledger | `VERIFY OK` |
| `npm run proof` | Replays the final run against the pass rules | `ALL PASS RULES MET` |
| `npm run verify:tamper` | Changes one byte in a temporary copy | `VERIFY FAILED`, then `TAMPER CHECK OK` |

**What this proves.** The numbers follow from the saved rows, and the files have not changed since their hashes were written.

**What it does not prove.** <WHAT_A_LIVE_RUN_COULD_SHOW_DIFFERENTLY>

## 2. Tests (no keys)

| Command | What it does | You should see |
| --- | --- | --- |
| `<TEST_COMMAND>` | <WHAT_IS_SIMULATED> | Every test passes |

<KNOWN_FAILED_CI_RUNS_AND_WHY>

## 3. Live checks (need keys, and give new results)

| Command | Needs | What it does |
| --- | --- | --- |
| `<BENCH_COMMAND>` | <KEY_NAME> | <WHAT_IT_CALLS_AND_WRITES> |

<WHY_NUMBERS_MAY_DIFFER>
