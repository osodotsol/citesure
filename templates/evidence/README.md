# Evidence

- **The final run**, in `runs/<RUN_DATE>-<RUN_COMMIT>/`. Its pass rules were committed first.
- **Working runs**, <WHERE_THEY_ARE_AND_WHY_THEY_ARE_NOT_FINAL>.

<WHAT_THE_PASS_RULES_FIX_AND_WHETHER_THEY_SET_A_MINIMUM_SCORE>

| File | What it shows | Command | Date | Commit |
| --- | --- | --- | --- | --- |
| `PROTOCOL-<NAME>.txt` | Pass rules | By hand | <DATE>, before the final run | <COMMIT> |
| `runs/<RUN_DATE>-<RUN_COMMIT>/<NAME>.json` | <WHAT_IT_SHOWS> | `<BENCH_COMMAND>` | <DATE> | <COMMIT> |
| `claims.json` | Every public claim with its status, evidence and limits | By hand, checked by `npm run verify` | <DATE> | <COMMIT> |
| `SHA256SUMS` | A hash of every file here | `npm run evidence:sums` | At the last change | The one that changes it |

## What each file does NOT show

- **`<FILE>`** does not show <LIMIT>.

## What the numbers mean

- **<NUMBER_NAME>**: <EXACT_DEFINITION>.
