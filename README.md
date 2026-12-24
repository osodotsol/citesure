# CiteSure

CiteSure checks a draft's citations: for each citation–reference pair it asks three separate questions — does the cited paper exist, does the reference describe it correctly, and does the paper's own text support the sentence that cites it — and shows the evidence behind every answer. One AI judgment (Gemini Flash) decides claim support; code checks everything around it (including that every quote exists in the source) and derives the attention level by fixed rules. It never judges honesty, never says "fake", and stores nothing about your draft. Built for SLAY HACKS 2026; spec in [docs/PLAN.md](docs/PLAN.md).

## Status (M4 in progress)

| Feature | Status |
| --- | --- |
| Home, Check and About pages | Built; checks shown there are labelled sample fixtures |
| Canonical data model (`lib/model`) | Built: zod schemas, types, rules and attention level |
| Paste, parse and review (`/api/parse`) | Built and used by the app; nothing is deployed yet. Entries the code can’t read go to Gemini only after the notice is accepted |
| Paper lookup and abstracts (OpenAlex, Crossref, Semantic Scholar, arXiv) | Built, benchmarked and connected to the app |
| Claim-support judge (Gemini) and quote checks | Built and connected to the app; tested with simulated replies |
| Streamed check run (`/api/runs`): cancel, resume, retry, recheck | Built; tested with simulated services, not yet timed or tried on a real draft |
| Evidence panel, results cards and Markdown export | Built; work on samples and live runs |
| Samples | Labelled fixtures in `samples/fixtures/`; not yet replaced by real runs. `npm run samples:generate` writes those |
| Proof page | Placeholder; shows no benchmark numbers |

Anything not listed as built is not built.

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
