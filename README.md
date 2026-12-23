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
