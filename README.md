# CiteSure

CiteSure checks a draft's citations: for each citation–reference pair it asks three separate questions — does the cited paper exist, does the reference describe it correctly, and does the paper's own text support the sentence that cites it — and shows the evidence behind every answer. One AI judgment (Gemini Flash) decides claim support; code checks everything around it (including that every quote exists in the source) and derives the attention level by fixed rules. It never judges honesty, never says "fake", and stores nothing about your draft. Built for SLAY HACKS 2026; spec in [docs/PLAN.md](docs/PLAN.md).

## Status (M0)

| Feature | Status |
| --- | --- |
| Home page | Built (product name and tagline only) |
| Canonical data model (`lib/model`) | Built: zod schemas, types, rules R1–R4/R9 and attention derivation |
| Paste and parse (`/api/parse`) | Not built |
| Streamed check run (`/api/runs`) | Not built |
| Paper lookup (OpenAlex, Crossref, Semantic Scholar, arXiv) | Not built |
| Claim-support judge (Gemini) | Not built |
| Evidence panel and results cards | Not built |
| Samples | Not built |
| Markdown export | Not built |
| Proof page | Not built |
| Live data | None — nothing is live yet |
| Sample data | None yet (fixtures exist in `tests/fixtures/` for tests only) |

Anything not listed as built is not built.

## Benchmark metric definitions (`resolve-bench`)

- **False alarm** — a genuine reference flagged `needs_attention` (`not_found` or `differs`). It does not include `lookup_failed` or `ambiguous`.
- **Missed fabricated** — a fabricated reference not flagged (`not_found` or `differs`). `lookup_failed` is not flagged under R9.
- **Altered detected** — an altered reference flagged `needs_attention` for any reason (`not_found` or `differs`). **Altered detected with right reason** is reported separately: `found` + `differs` with every expected differing field listed.
- Counts are reported as **n/N**, never as percentages.
- **Per-split validity** — a split is invalid when `OPENALEX_API_KEY` is missing or more than 20% of its **required-provider** requests failed. Invalid split numbers are hidden in console output and must not be reported. Optional-provider failures are reported separately.
- Required providers under the revised R9 are OpenAlex and Crossref (plus an arXiv id lookup when the reference has an arXiv id). Semantic Scholar and arXiv title search are optional and never block `not_found`.
- Altered detection and tolerated-case false alarms are reported separately. No thresholds or matching are tuned on the test split.
