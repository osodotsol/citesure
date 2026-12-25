# Evidence

This folder holds the results behind every number we publish. There are two kinds:

- **The final run**, in `runs/2026-12-25-5567bb1/`. Its pass rules were committed first.
- **Working runs**, the `.json` results directly in this folder. They are exact copies of `bench/results/*.json`, made on 23 and 24 December 2026. No pass rule was written down before them, so they show how the code behaved on that day. They are not a final benchmark.

## Final runs

The pass rules are in `PROTOCOL-resolve.txt` and `PROTOCOL-judge.txt`. They were committed before any final run. The final runs of both are in `runs/2026-12-25-5567bb1/`. They were made on the commit that added the rules.

**The rules set no minimum score.** They fix which run counts, when it is invalid, how it is graded and what must be reported, every wrong case included. So "all pass rules met" means that the run was done and reported as promised. It does not mean that a score was good enough.

Each run of a benchmark script adds a file to `runs/<date>-<commit>/` and never replaces one. The file starts with a `run` block:

- `status`: `valid`, `invalid` (too many failed requests or a missing key) or `failed` (the script stopped early).
- `protocol`: the rules that were committed before the run, with their hash.
- `followsProtocol` and `notes`: whether the run may count as final, and if not, why.

The first valid run that follows the rules is the final one. Later runs stay in the folder but never replace it. The judge's files also hold every reply as Gemini wrote it, and `npm run verify` grades those replies again. The `run` block is written by our own script, so compare it with the commit dates in git.

## Files in this folder

Commit is the one recorded in the file. The working runs do not record whether there were uncommitted changes. Dates are UTC.

**Rules, ledger and hashes**

| File | What it shows | Made with | Date | Commit |
| --- | --- | --- | --- | --- |
| `PROTOCOL-resolve.txt` | Pass rules for finding papers | By hand | 2026-12-25, before the final run | `5567bb1` |
| `PROTOCOL-judge.txt` | Pass rules for judging support | By hand | 2026-12-25, before the final run | `5567bb1` |
| `claims.json` | Every public claim: its status, evidence and limits | By hand, checked by `npm run verify` | 2026-12-25 | The one that adds it |
| `test-run.json` | How many automated tests passed in one local run | `npm run test:count` | In the file | Its parent is in the file |
| `SHA256SUMS` | A hash of every `.json` and `.txt` file here | `npm run evidence:sums` | At the last change | The one that changes it |

**Final run**

| File | What it shows | Command | Date | Commit | Model |
| --- | --- | --- | --- | --- | --- |
| `runs/2026-12-25-5567bb1/resolve-bench.json` | Lookup and detail match on all reference cases, one row each | `npm run bench:resolve` (needs a key) | 2026-12-25 03:26 | `5567bb1` | None |
| `runs/2026-12-25-5567bb1/judge-bench.json` | Judge results on 34 sentences, with every reply as Gemini wrote it | `npm run bench:judge` (needs a key) | 2026-12-25 03:35 | `5567bb1` | `gemini-3.5-flash-lite` |

**Working runs**

| File | What it shows | Command | Date | Commit | Model |
| --- | --- | --- | --- | --- | --- |
| `resolve-bench.json` | As above, earlier code | `npm run bench:resolve` (needs a key) | 2026-12-24 14:49 | `e628249` | None: code and paper databases only |
| `judge-bench.json` | As above, without the raw replies | `npm run bench:judge` (needs a key) | 2026-12-24 13:01 | `5abd48a` | `gemini-3.5-flash-lite` answered every case; the two larger models in the list never answered |
| `run-time.json` | Time for 30 citations on one computer | `npm run bench:run-time` (needs keys) | 2026-12-24 14:15 to 14:20 | `c93be72` | `gemini-3.5-flash-lite` |
| `parse-accuracy.json` | Reference entries and citations read from small test drafts | `npm run bench:parse` | 2026-12-23 19:29 | `10e34d9` | None |
| `parse-spot-check.json` | What the parser read from three real papers | `npm run bench:parse-check` | 2026-12-23 21:25 | `6ea45e3` | None |
| `spike-s2-snippets.json` | A test of Semantic Scholar's text excerpts | `npm run spike` | 2026-12-23 14:56 | Not recorded | None |
| `runs/2026-12-25-fdbc220/parse-accuracy.json` | The parser test again, as a dated run | `npm run bench:parse` | 2026-12-25 | `fdbc220` | None |
| `runs/2026-12-25-fdbc220/parse-spot-check.json` | The three papers again, as a dated run | `npm run bench:parse-check` | 2026-12-25 | `fdbc220` | None |

## What each file does NOT show

- **`test-run.json`** does not show that the app is accurate. The tests use simulated services. It is one run on one computer.
- **`claims.json`** does not prove a claim by itself. `npm run verify` checks that the evidence it names exists and that its numbers match. Whether a test really covers a claim is for the reader to judge.
- **`resolve-bench.json`** does not show how CiteSure does on student drafts or outside machine learning. The genuine references come from one NeurIPS 2025 paper and the fabricated ones from one published table. The test split is not untouched: code, scoring and one label changed after its results were seen (listed in the main README under Limits). Database replies also change over time.
- **`judge-bench.json`** does not show how the judge does with full papers, since every case uses an abstract. The claims and labels were written by an AI assistant. It is one run, and the model can answer differently next time. The model's quotes were not saved, only how many it gave and how many were dropped, so the quote checks cannot be repeated from the working run's file. The final run saved every reply. An earlier run the same day was replaced and not kept.
- **`run-time.json`** does not show the time a visitor would wait. It was measured on one computer and leaves out internet time between browser and server.
- **`parse-accuracy.json`** does not show accuracy on real papers. The drafts are small and were written for this test, and it stores a count per draft.
- **`parse-spot-check.json`** does not show accuracy. For three real papers it stores how many references the parser read and the first ten of them. The first paper lists more references than the limit of 60, so the rest were not read.
- **`spike-s2-snippets.json`** does not show whether Semantic Scholar snippets would help. Without a key we shared a public request limit, and every request was refused (HTTP 429).

## Check the files

| Command | What it does |
| --- | --- |
| `npm run verify` | Checks the hashes, grades the saved replies again, recomputes every number, and compares the README and `claims.json` with them |
| `npm run proof` | Replays the final run class by class against the pass rules |
| `npm run verify:tamper` | Shows that one changed byte is noticed, on a temporary copy |

None of them needs a key or a network. More in [REPRODUCE.md](../REPRODUCE.md).

`npm run evidence:sums` writes `SHA256SUMS`, and `npm run verify` checks it. Matching hashes show that a file has not changed since the hashes were written. They cannot show that it was right when it was written.

## What the numbers mean

**Finding papers (`resolve-bench`)**

- **Genuine flagged by mistake**: a genuine reference reported as not found, or as having wrong details. A failed lookup or an ambiguous match is not counted here.
- **Fabricated flagged**: a fabricated reference reported as not found, or as having wrong details. A failed lookup does not count as flagged.
- **Altered flagged**: a real reference with a planted mistake, flagged for any reason. **For the right reason** means the paper was found and every planted mistake was named.
- A split is invalid when `OPENALEX_API_KEY` is missing or more than 20% of the requests to OpenAlex and Crossref failed. Semantic Scholar and the arXiv API are optional and do not count.

**Judging support (`judge-bench`)**

- Results that depend on labels are shown twice: with the original labels, and with the author's label where the author disagreed.
- **Mixed up** counts cases labelled supported that came back contradicted, or the reverse, out of all cases with either label.
- **Correct** counts the result a user would see, after the quote checks. A case with no result counts as wrong.
- **Quotes dropped** are sentences the model returned that are not in the abstract, out of all it returned.
- A request holds up to four claims and is counted after retries. A split is invalid when `GEMINI_API_KEY` is missing or more than 20% of its requests failed.

**Time (`run-time`)**

- Each call to the command adds one run. The median and slowest time use only valid runs of the latest commit. A run is invalid when a check is missing or more than 20% of checks failed.
