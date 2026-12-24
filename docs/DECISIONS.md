# Decisions

Dated decision log. One entry per decision: what, why, status. Newest entries at the bottom.
D1–D10 come from the decision register in the canonical plan (Claude Doc → Project control tab); statuses below are as of 23 Dec 2026, 13:58 WAT.
Proposed changes to `docs/PLAN.md` are logged here, marked **Proposed change to PLAN.md**, and Samuel applies them in the Claude Doc.

Status values: approved · proposed · open · pending (waiting on evidence) · rejected · superseded.

## Register from the plan

| ID | Date | Decision | Alternatives considered | Why | Status |
| --- | --- | --- | --- | --- | --- |
| D1 | 2026-12-23 | Build the citation checker (claim support) and proceed at about 74.5/100 | Local-language misinformation; SME records; no-go | Scores about 74.5 after the competitor correction; next best about 55 | **Approved** (Samuel, 23 Dec 13:58) |
| D2 | 2026-12-23 | System first, experience early | Backend first; design first | Past losses from late front ends; Samuel's method brief | Approved |
| D3 | 2026-12-23 | Paste-only input in v1 | .docx; PDF; separate list box | Lowest format risk; PDF extraction unreliable | Proposed |
| D4 | 2026-12-23 | Three separate results plus evidence scope | One merged verdict | Different failures need different fixes; avoids a false "not supported" | Proposed |
| D5 | 2026-12-23 | One streamed server run, hosted on Vercel | Browser batches; async jobs | 300 s Hobby limit; keys and pacing server-side | **Approved** (Samuel, 23 Dec 13:58) |
| D6 | 2026-12-23 | Gemini Flash with a fallback chain; billing link before any public link | Free tier only; Adaption; Claude API | Tested on 23 Dec; free-tier data-use terms | **Open: decide Gemini billing before the M4 deploy.** Build on the free tier with the privacy notice until then |
| D7 | 2026-12-23 | Store nothing; drop Supabase and share links | Supabase cache and shared reports | Simpler and more private | Proposed |
| D8 | 2026-12-23 | Accept quotes only on exact match after normalisation | Fuzzy matching | Zero tolerance for fabricated evidence; revisit if drop rate above 10% | Proposed |
| D9 | 2026-12-23 | Full-text snippets only if the M0 spike passes | Always; never | Unknown coverage and rate limits | **Pending: M0 spike ran without a key and recommends OUT (0/5 snippets, 23 × 429). Re-run with S2_API_KEY to decide; until then snippets are OUT** |
| D10 | 2026-12-23 | Word-and-icon status levels; no percentages or traffic lights | Green/red verdicts; confidence scores | Avoids false certainty | Proposed |

Other decisions from the plan's OPEN list (not numbered in the register):

| ID | Date | Decision | Status |
| --- | --- | --- | --- |
| D11 | 2026-12-23 | Product name **CiteSure** (over Backed, Grounded) | **Approved** (Samuel, 23 Dec 13:58) |
| D12 | 2026-12-23 | Adaption credits as an optional second AI provider | **Open** (needed by M3) |

## Log

### 2026-12-23: Step 0, agent workspace setup

- **`docs/PLAN.md` source.** The repo folder was empty at Step 0. `docs/PLAN.md` was created as a markdown export of the canonical Claude Doc's main tab (rev 36, 23 Dec). The export replaced two diagrams with text placeholders. The Project control tab (registers) is not included. Samuel: replace with your own export if it differs. Status: done.
- **`bench/feasibility_test.py` missing.** Not found on disk; Samuel to add it (renamed from the working `citecheck_test.py`) before or during M0. Status: open.
- **`.env.example` is not readable by Claude Code.** `.claude/settings.json` denies `Read(./.env.*)`, which also matches `.env.example`, and deny rules override allow rules, so it can't be carved out. Kept the rule as specified rather than weakening it. Effect: agents can write `.env.example` but must not read it back; variable names are listed in `SECURITY.md` and PLAN.md → Architecture → Environment variables. Status: approved by Step 0 instructions.
- **Contract path: `lib/model/`, not `lib/contract.ts`.** PLAN.md → Working with Claude Code → Rules for `CLAUDE.md` says "Build to `lib/contract.ts`", but the folder layout, canonical data model and M0 checklist all say `lib/model/`. `CLAUDE.md` uses `lib/model/`. **Proposed change to PLAN.md:** change rule 1 to "Build to `lib/model/`". Status: proposed.

### 2026-12-23: M0 plan corrections (proposed changes to PLAN.md)

Applied from Samuel's M0 prompt; each is a **Proposed change to PLAN.md** for Samuel to apply in the Claude Doc. Implemented in `lib/model/`, `lib/rules/`, the fixtures and the four updated skills.

1. **`Check.providerOutcomes`** — `Check` gains `providerOutcomes: { provider: Provider; status: "matched" | "no_match" | "failed" }[]`. Refinement (R9): identity `not_found` requires every outcome `no_match` (and at least one outcome); any `failed` with no match means `lookup_failed`. Also enforced: `lookup_failed` requires at least one `failed` outcome. Status: proposed.
2. **`attention` only when terminal** — `attention` is required only when `stage` is `done` or `couldnt_check` and must be absent otherwise. Status: proposed.
3. **Quote stance** — `supported` and `partially_supported` need at least one verified quote with stance `supports`; `contradicted` needs at least one with stance `contradicts` (R1). Status: proposed.
4. **Attention precedence** — `needs_attention` (not_found | differs | contradicted) > `review` if identity `ambiguous` > `couldnt_check` (lookup_failed | not_checked | cannot_assess | AI failure) > `review` (partially_supported | not_confirmed) > `looks_fine`. Implemented in `deriveAttention`. Status: proposed.
5. **Retry rule** — Retry is offered only when `error.retryable` is true; `cannot_assess` with no error (F10, metadata only) shows no Retry. Implemented as `canRetry`. Status: proposed.
6. **F02 wording** — the 60,000-character limit blocks in the browser before parsing and raises no Issue; the 60-reference cap is the F02 Issue. Status: proposed.
7. **Skills updated** — `.claude/skills/data-model`, `verification-rules`, `ui-system`, `failure-states` updated to match items 1–6. Status: done.

### 2026-12-23: M0 build notes

- **Vitest pinned to 3.x (`3.2.7`).** Vitest 5.1.2 and 4.1.12 both fail on this machine (Node 24.23.0, Windows) before any test runs: `TypeError: Cannot read properties of undefined (reading 'config')` at the first `describe`, even for a bare test outside the project. Vitest 3.2.7 works. Revisit at M5 if needed. Status: approved for M0.
- **`@types/node` bumped to ^24** — Vitest 5 required it; kept at ^24 to match the Node 24 runtime. Status: done.
- **`npm run typecheck` runs `next typegen` first** — Next 16 types such as `LayoutProps<"/">` are generated into `.next/types`, which is not committed; CI needs them before `tsc --noEmit`. Status: done.
- **`next dev` appends to `AGENTS.md`** — Next 16.5 adds two generated blocks (`nextjs-agent-rules`, `nextjs-agent-upgrade`) to `AGENTS.md` on `next dev`. Kept and committed so the tree stays clean; Samuel may remove them if unwanted. Status: note.
- **`.env.example` could not be written by the agent** — `.claude/settings.json` denies `Read(./.env.*)`, which the harness applies to Write too ("covered by a Read deny rule"). Earlier note said agents could write it; they cannot. Samuel: create `.env.example` with the names below and empty values. Status: open (Samuel).
  `GEMINI_API_KEY`, `GEMINI_MODELS`, `OPENALEX_API_KEY`, `CROSSREF_MAILTO`, `S2_API_KEY` (all with empty values, in `.env.example`, which `.gitignore` allows through via `!.env.example`).
- **Snippet spike (D9 evidence).** `bench/spikes/s2-snippets.ts` → `bench/results/spike-s2-snippets.json`. Endpoint confirmed from the official swagger (`https://api.semanticscholar.org/graph/v1/swagger.json`, fetched 23 Dec 2026): `GET /graph/v1/snippet/search` with `query` (required), `paperIds` (restrict to paper: paperId sha, `CorpusId:`, `DOI:`, `ARXIV:`, …), `limit` (default 10, max 1000), `fields` (`snippet.text`, `snippet.snippetKind`, `snippet.section`, …); snippets are ~500-word excerpts from title, abstract and body text. Run without `S2_API_KEY` (shared pool): every request answered HTTP 429 even after 2 s/4 s/8 s backoff — 0/5 papers returned a snippet, 23 rate-limit responses, median snippet latency n/a. Recommendation **OUT** (criteria: ≥4/5 relevant, ≤1 429, median ≤3 s). Re-run `npm run spike` with `S2_API_KEY` set to decide on the keyed pool; until then snippets are out of scope (abstracts only). Status: pending (re-run with key).
- **Scaffold versions** — Next.js 16.5.3, React 19.3.1, Tailwind 4.3.3 (`@tailwindcss/turbopack`), shadcn/ui (base-nova, `@base-ui/react`), zod 4.6.7, ESLint 10, TypeScript 5. Created in a temp folder and moved in; existing workspace files kept. Status: done.

### 2026-12-23: M1 build notes

- **Design tokens and type.** Off-white paper, near-black ink and one deep-blue accent, plus status tokens for the four attention levels. Dark mode uses the same token roles under `prefers-color-scheme: dark` (overridable with `.light`/`.dark`). Source Serif 4 for headlines, claims and source quotes; Inter for interface text, both via `next/font`. Shared shadcn/ui Card, Chip and Button styles. Status: done.
- **Sample fixtures.** `samples/fixtures/transformer.json` (full run) and `retrieval.json` (partial run), each labelled `Sample (fixture)`. Both sets cover every attention level and support label, an ambiguous match, an orphan marker (F06), an unreadable reference (F07), an F10 metadata-only `cannot_assess` card and a retryable failed lookup. Validated against `lib/model` in `tests/unit/samples.test.ts`; `lib/model` unchanged. Status: done.
- **M1 actions are UI only.** Recheck, Retry, Choose match and Edit reference update browser state and show a notice that the engine is not connected; Retry renders only when `error.retryable` is true. Export report (Markdown) and Clear session work in the browser. A typed draft shows a parser-not-connected notice; sample buttons load fixtures. Status: temporary until M2/M4.
- **Sample report URL.** Landing's "See a sample report" uses `/check?sample=transformer&report=1`; it loads the fixture directly at Results. Status: done.
- **Running tracker denominators.** The M1 simulated stream uses the check count for all three tracker lines; the spec example uses reference and citation denominators. Wire real counts in M4. Status: note.
- **D9 affects the demo's snippet card.** The Retrieval fixture exercises a Results-section snippet via Semantic Scholar so the UI is ready, but snippets remain OUT until an `S2_API_KEY` spike passes. If they stay out, the M6 demo uses the abstract for that card. Status: pending (D9).
- **Demo walkthrough not recorded in M1.** Storyboard, rehearsal outline and confusion list are in `docs/STORYBOARD.md`; recording needs a screen recorder and belongs in M6. Status: open.
- **`docs/PLAN.md` unchanged.** Status: note.

### 2026-12-23: M2b build notes

- **F05 fallback.** Review now shows a “Paste the reference list / mark where it starts” box when no list is found. Submitting the box appends `References` and re-parses; e2e covers the flow. Status: done.
- **Reference resolution corpus.** `bench/corpus/refs/manifest.json` has 55 labelled cases (20 genuine from a real NeurIPS 2025 paper’s references, 20 fabricated from GPTZero’s NeurIPS table, 10 altered, 5 ambiguous), split dev/test and committed before resolver code. Status: done; support-label corpus still M3/M5.
- **Resolver.** `lib/resolve` adds OpenAlex/Crossref/S2/arXiv adapters, DOI/arXiv-first lookup, title-search fallback, 8 s timeout, 429/5xx retry with 2 s/4 s backoff, per-provider pacing (OpenAlex 100 ms, Crossref 333 ms, S2 1.1 s, arXiv 3 s), a 500-entry LRU cache of public provider data, providerOutcomes, R9 and the PLAN matching thresholds. S2 is excluded when `S2_API_KEY` is unset. Status: done.
- **Matching tuning on dev only.** Deduplication now recognises arXiv DOIs (`10.48550/arxiv.*`) and same-work candidates; venue/year tie-breakers stop preprint-plus-published duplicates from becoming false “ambiguous” results when the reference names a venue. Tuning used the dev split only. Status: done.
- **Evidence.** `lib/evidence` rebuilds OpenAlex abstracts from the inverted index, then falls back to S2 (keyed), arXiv and Crossref with JATS stripping; scope is `abstract_only`, `metadata_only` or `none`. No snippet code (D9 OUT). Status: done.
- **Recorded replies and contract tests.** `bench/scripts/record-replies.ts` recorded 66 sanitized dev replies (OpenAlex/Crossref/arXiv; S2 skipped without a key). `tests/contract/adapters.test.ts` uses MSW to cover success, 404, 429, 503, timeout and malformed responses per adapter. `msw@3.0.13` is a devDependency (3.4 MB unpacked). Status: done.
- **Resolve benchmark, honest numbers.** `bench/results/resolve-bench.json` (full chain, no keys in this run): dev genuine recall 0.9, fabricated flagged 0.3, false alarms 1, altered detection 0.2, ambiguous handled 1.0, found-with-abstract 1.0; test genuine recall 1.0, fabricated flagged 0.0, false alarms 2, altered detection 0.0, ambiguous handled 1.0, found-with-abstract 1.0. OpenAlex failed 25/27 dev and 28/28 test requests on the shared no-key budget, so R9 correctly turns many fabricated lookups into `lookup_failed`; a Crossref+arXiv probe on dev flagged 10/10 fabricated and found 9/10 genuine. Re-run with `OPENALEX_API_KEY` for a fair benchmark. Status: needs a keyed re-run.
- **Real-paper parse spot-check.** `bench/results/parse-spot-check.json` runs `lib/parse` on three NeurIPS 2025 PDFs. Counts: Primacy 60/84 (capped at 60 by F02), NeuralPLexer3 43/40, COME 38/37. Spot-checks: COME 10/10 titles correct; Primacy 8/10; NeuralPLexer3 0/10 (its `Authors et al. Title. Venue. URL (Month Year).` style is not yet parsed). Status: done; NeuralPLexer3 style is an open parser limitation.
- **Parser bug fixes from the spot-check.** (1) form feeds before `References` are normalised; (2) the reference section now stops at `NeurIPS Paper Checklist`; (3) the first `References` heading is used when a PDF has main and appendix lists; (4) IEEE-style entries without a year parenthesis gain an authors/title/venue/year fallback. Each is covered by unit tests. Status: done.
- **`docs/PLAN.md` unchanged; `lib/model` unchanged.** Status: note.

### 2026-12-23: M2a build notes

- **Parser stages.** `lib/parse` implements reference-section detection, numbered/author-year/hanging-indent splitting, field extraction (title, authors, year, venue, DOI, arXiv ID), numbered and author-year marker linking, sentence splitting safe for “et al.”, “e.g.”, decimals and “Fig.”, claim extraction, and Issues F02/F05/F06/F07/duplicate_reference. Output is validated through `ParseResultSchema`; `lib/model` unchanged. Status: done.
- **AI fallback is an interface only.** `parseDraft(text, { aiFallback })` calls the injected function only for entries the code parser could not read and marks a recovered entry `parsedBy: "ai"`. No real Gemini call is made in M2a; tests use a stub. Status: temporary until M3/M4.
- **`POST /api/parse`.** Strict zod request `{ text }`; empty/whitespace returns F01, over 60,000 characters returns `TEXT_TOO_LONG`, malformed JSON/extra fields return `INVALID_REQUEST`; logs never contain draft text (only error codes and timings). Contract tests cover success, limits, malformed input, logging and the 10 s ceiling. Status: done.
- **Parsing corpus and accuracy.** `bench/corpus/docs` has 8 drafts (numbered, author-year, no list, over limit, malformed/duplicate/orphan, empty, garbage, non-English) and `bench/corpus/expected` was committed before parser code. `npm run bench:parse` writes `bench/results/parse-accuracy.json`: entry-split 72/72 (100.0%), marker-link 19/19 (100.0%) on this small parsing corpus; this is not a claim about arbitrary student drafts. Status: done; expand corpus in M2b/M5.
- **Review wiring.** Typed or pasted drafts call `POST /api/parse` and render the real ParseResult in Review, including warnings and reference editing. Sample buttons still load fixtures labelled “Sample (fixture)”. For parsed drafts the run button is disabled with “Engine not connected yet”; sample runs keep the M1 simulated stream. Status: temporary until M4.
- **Fixture envelope.** `SampleFixtureSchema` in `lib/samples.ts` is a fixture-only envelope around `ParseResultSchema` and `CheckSchema`; it is not part of the canonical engine data model. Status: note (from M1 plan review).
- **M1 review follow-ups left open.** Rough walkthrough unrecorded; F04 “mark where the list starts” fallback box not built; F20 clipboard fallback deferred to M5; fixture `yearDelta` inconsistency left untouched because M2a gate says fixtures untouched except copy fixes. Status: open.
- **`docs/PLAN.md` unchanged.** Status: note.

### 2026-12-23: M2c fixes

- **Parser guards and NeuralPLexer3 style.** `extractFields` now rejects empty titles, single-letter titles, URL titles, titles equal to the venue, and titles that look like author lists, marking them `readable=false` (F07). Added the `Authors et al. Title. Venue. URL (Month Year)` and multi-author `Surname, Initials` styles, plus venue-in-title splitting and month stripping. NeuralPLexer3 spot-check titles: **10/10 correct** (was 0/10). Status: done.
- **Over-splitting fixes.** Numbered reference splitting only starts a new entry when the number matches the next expected index, so wrapped lines such as `3. Nature...` no longer split an entry. Reference sections also stop at lettered appendix headings such as `A Technical Appendices and Supplementary Material`. Counts now: Primacy 60/84 (capped by F02), NeuralPLexer3 40/40, COME 37/37. Regression tests cover both. Status: done.
- **Altered corpus revision — made AFTER seeing M2b results.** The old ±1-year cases moved to a new **tolerated by design** category (expected `matches`/`minor_differences`, must not be flagged). Added 10 new altered cases: year off by ≥2 (4), wrong first author (3), changed title words (3), split dev/test. Corpus revision committed before any resolver change. Status: done; post-hoc revision noted honestly.
- **Resolver changes after the corpus commit.** `differsFields` now flags a reference whose first-author surname is not shared, even when a co-author is shared. `titleSimilarity` is now 70% token-bag Dice plus 30% token-sequence Levenshtein similarity, so reordered title words are not treated as identical. Status: done.
- **Resolve benchmark reporting.** `resolve-bench` now reports altered detection and the tolerated-case false-alarm rate separately, adds `databasesSearched`, per-provider failure counts and overall failure rate, and writes `valid: false` with a loud warning when `OPENALEX_API_KEY` is missing or more than 20% of provider requests fail. Key values are never printed. `bench:resolve` now runs via `npx tsx --env-file=.env.local`; it was **not run** in M2c, so `bench/results/resolve-bench.json` remains the M2b output until Samuel runs the keyed benchmark. Status: ready for Samuel.

### 2026-12-24: M2d provider infrastructure fixes

- **Diagnosis from `resolve-bench.json`.** The keyed run is `valid: true` because `OPENALEX_API_KEY` was present and overall provider failure rate was 14.87% (dev 8.33%, test 21.21%). Failures: dev Crossref 8; test Crossref 10 and arXiv 11. The existing JSON does not record failure causes; only `failed` status. Test fabricated refs: 1/10 flagged; 9/10 are `lookup_failed` because Crossref/arXiv failed, and `fab-test-09` was a false positive (`found`/`matches`).
- **Crossref infrastructure.** Added `mailto` query parameter plus `User-Agent`, per-provider concurrency limit of 2, `Retry-After` support, retry on 429/5xx/timeout up to 3 attempts, and a 15 s timeout. Status: done.
- **arXiv infrastructure.** Kept a single serialised per-provider queue, ≥3 s spacing, retries on 429/5xx/timeout up to 3 attempts, and a 15 s timeout. Status: done.
- **Retry/backoff and failure semantics.** `fetchProvider` now honours `Retry-After` (seconds or HTTP date), uses 2 s/4 s default backoff otherwise, and leaves a provider `failed` after retries are exhausted (R9 unchanged; failed is never counted as no_match). Status: done.
- **Failure cause logging.** Adapters now carry error `kind`, HTTP `status` and message into internal provider failures; `resolve-bench` writes per-case `providerFailures` and aggregated `providerFailureCauses` into the results JSON. The existing results file predates this and will gain causes on the next keyed run. Status: done.
- **Matching change from dev evidence only.** Dev misses `alt-dev-08` and `alt-dev-09` were wrong-first-author altered cases that still returned `matches`; the matches branch now returns `differs` when `differsFields` finds an author mismatch. No matching or threshold change was made from test-split results. Status: done.
- **Test false alarms, not used for matching changes.** `gen-test-09` is a genuine reference from the source paper whose cited year (2022) disagrees with the record (FourierFT is 2024), so it is flagged as `differs`; the corpus label is likely wrong. `fab-test-09` is the fabricated MuSR reference: title/authors match, year is off by 1 (tolerated) and venue EMNLP vs ICLR is not checked by the matches branch, so it returns `found`/`matches`. Status: open; do not tune on test split.

### 2026-12-24: M2e M2 audit close

- **Per-split validity.** `bench/scripts/lib/validity.ts` marks a split invalid when `OPENALEX_API_KEY` is missing or >20% of its provider requests failed. `resolve-bench` writes `valid` and `validityWarnings` per split, top-level `valid` is the AND of splits, and invalid split numbers are hidden from console output. Status: done; unit tests added.
- **Metric definitions.** False alarm = genuine reference flagged `needs_attention` (`not_found` or `differs`); missed fabricated = fabricated reference not flagged (`not_found` or `differs`). They are counted separately and reported as n/N in console and README. Status: done.
- **Current keyed run audit (commit 90ca669).** Dev valid (0/96 failures); test valid (4/99 failures, all arXiv: 2 timeouts F13, 2 rate-limited 429 F14). False alarms: dev 0/10, test 2/10 (`gen-test-07`, `gen-test-09`). Missed fabricated: dev 0/10, test 2/10 (`fab-test-07` timeout, `fab-test-08` 429). Missed altered: dev 1/7 (`alt-dev-03`), test 0/6. Status: reported.
- **Label audit — post hoc, after test seen.** No relabels were made. The current results JSON does not contain the matched record authors, year, DOI or URL required as evidence, so `gen-test-09` and `fab-test-09` were left unchanged. `resolve-bench` now records `sourceAuthors`, `sourceYear`, `sourceDoi`, `sourceUrl` and `sourceScore`, and writes `testMetricsBeforeRelabels` and `testMetricsAfterRelabels` (currently identical; `relabelsApplied: []`). Status: open for next keyed run.
- **arXiv infrastructure adjustment.** Failures were timeouts and 429s; increased arXiv spacing to 4 s and timeout to 20 s. No matching or threshold changes were made from test-split results. Status: done.
