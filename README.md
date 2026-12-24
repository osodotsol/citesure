# CiteSure

CiteSure checks a draft's citations: for each citation–reference pair it asks three separate questions — does the cited paper exist, does the reference describe it correctly, and does the paper's own text support the sentence that cites it — and shows the evidence behind every answer. One AI judgment (Gemini Flash) decides claim support; code checks everything around it (including that every quote exists in the source) and derives the attention level by fixed rules. It never judges honesty and never says "fake". Built for SLAY HACKS 2026; spec in [docs/PLAN.md](docs/PLAN.md).

## Status (M4 in progress)

| Feature | Status |
| --- | --- |
| Home, Check and About pages | Built; the sample checks shown there are labelled |
| Canonical data model (`lib/model`) | Built: zod schemas, types, rules and attention level |
| Paste, parse and review (`/api/parse`) | Built and used by the app; nothing is deployed yet. Entries the code can’t read go to Gemini only after the notice is accepted |
| Paper lookup and abstracts (OpenAlex, Crossref, Semantic Scholar, arXiv) | Built, benchmarked and connected to the app |
| Claim-support judge (Gemini) and quote checks | Built and connected to the app; tested with simulated replies |
| Streamed check run (`/api/runs`): cancel, resume, retry, recheck | Built; run on two real passages and a demo draft (`samples/`), and timed (`bench/results/run-time.json`). A run pauses itself after 270 s and the browser continues it |
| Evidence panel, results cards and Markdown export | Built; work on samples and live runs |
| Samples | Saved results of real runs, written by `npm run samples:generate` and never edited by hand. One is a demo draft with three planted errors, also shown on the home page. Hand-made fixtures in `samples/fixtures/` are used by tests and are labelled |
| Proof page | Placeholder; shows no benchmark numbers |

Anything not listed as built is not built.

## Numbers

<!-- stats:start -->

Working runs, before pass rules were written. Not a final benchmark.

| Claim | Dev | Test | Command | File |
| --- | --- | --- | --- | --- |
| Genuine references found | 10/10 | 10/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Genuine flagged by mistake | 0/10 | 0/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Genuine flagged by mistake, before one label was changed after the test | 0/10 | 1/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Fabricated references flagged | 10/10 | 9/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Altered references flagged | 7/7 | 6/6 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Altered flagged for the right reason | 6/7 | 6/6 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Harmless differences flagged by mistake | 0/3 | 0/4 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Ambiguous references reported as ambiguous | 2/2 | 3/3 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| AI judge gave the labelled answer | 16/17 | 17/17 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| The same, using the author’s label where the author disagreed | 15/17 | 17/17 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| The same, only labels the author agreed with | 8/9 | 10/10 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| “Supported” was right when shown | 5/5 | 5/5 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| Model quotes dropped because they are not in the abstract | 0/11 | 0/13 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |

These have no dev and test split:

| Claim | Number | Command | File |
| --- | --- | --- | --- |
| Reference entries split correctly (small test drafts) | 72/72 | `npm run bench:parse` | [parse-accuracy.json](evidence/parse-accuracy.json) |
| Citation markers linked correctly (same drafts) | 19/19 | `npm run bench:parse` | [parse-accuracy.json](evidence/parse-accuracy.json) |
| Timed runs of 30 citations that were valid | 3/3 | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |
| Median time of the valid runs | 115.4 s | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |
| Slowest valid run | 143.7 s | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |

Judge labels: 20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.

Runs: resolve-bench.json: 2026-12-24, commit e628249; judge-bench.json: 2026-12-24, commit 5abd48a; parse-accuracy.json: 2026-12-23, commit 10e34d9; run-time.json: 2026-12-24, commit c93be72.

<!-- stats:end -->

## Deploy to Vercel

Nothing is deployed yet. The free Hobby plan is enough: it allows functions to run for 300 s, which [vercel.json](vercel.json) sets for `/api/runs`.

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. Keep the detected Next.js settings.
3. Before the first deploy, add these under **Environment Variables**. Tick **Sensitive**, and never give a name the `NEXT_PUBLIC_` prefix, which would send the value to browsers.

   | Name | Needed | Used for |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | Yes | Judging claim support |
   | `OPENALEX_API_KEY` | Yes | Paper lookup and abstracts |
   | `CROSSREF_MAILTO` | Recommended | An email address sent to Crossref with each lookup, for its faster pool |
   | `GEMINI_MODELS` | No | Comma-separated models to use instead of the built-in list |
   | `S2_API_KEY` | No | Semantic Scholar lookups |

4. Deploy, then open `/check`, load a sample, and run one short pasted draft.
5. In **Logs**, check that lines hold only codes and timings, never draft text.

There is no per-visitor rate limit yet, so anyone with the link can use up your Gemini and OpenAlex allowance. Keep the preview behind **Settings → Deployment Protection** until that is built.

## Benchmark metric definitions (`run-time`)

- `npm run bench:run-time` times one run of 30 citations to 23 references through the real route and services. It leaves out internet time between browser and server.
- Each call adds one run. The **median** and **slowest** time use only valid runs of the latest commit. A run is invalid when a check is missing or more than 20% of checks failed.

## Benchmark metric definitions (`resolve-bench`)

- **False alarm** — a genuine reference flagged `needs_attention` (`not_found` or `differs`). It does not include `lookup_failed` or `ambiguous`.
- **Missed fabricated** — a fabricated reference not flagged (`not_found` or `differs`). `lookup_failed` is not flagged under R9.
- **Altered detected** — an altered reference flagged `needs_attention` for any reason (`not_found` or `differs`). **Altered detected with right reason** is reported separately: `found` + `differs` with every expected differing field listed.
- Counts are reported as **n/N**, never as percentages.
- **Per-split validity** — a split is invalid when `OPENALEX_API_KEY` is missing or more than 20% of its **required-provider** requests failed. Invalid split numbers are hidden in console output and must not be reported. Optional-provider failures are reported separately.
- Required providers under the revised R9 are OpenAlex and Crossref. An arXiv id is looked up in OpenAlex through its arXiv DOI. Semantic Scholar and the arXiv API are optional and never block `not_found`.
- Altered detection and tolerated-case false alarms are reported separately. No thresholds or matching are tuned on the test split.

## Benchmark metric definitions (`judge-bench`)

- 34 labelled claims (17 dev, 17 test) on 15 public abstracts, committed before the judge was written. Labels were written by an AI assistant. Cases the author ticked Agree in `docs/LABEL-REVIEW.md` are reported separately as **author-agreed**, and disagreements are listed by id. 20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.
- **Correct per label** counts the result shown after the quote checks. A case with no result counts as wrong and appears as `couldnt_check` in the confusion matrix.
- **Quotes dropped** is the number of sentences the model returned that are not in the abstract, out of all it returned.
- A **request** is one batch of up to four claims, counted after retries and model fallback. A split is invalid when `GEMINI_API_KEY` is missing or more than 20% of its requests failed. Invalid numbers are hidden in console output and must not be reported.
