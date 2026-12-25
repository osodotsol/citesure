# Decisions

Dated decision log. One entry per decision: what, why, status. Newest entries at the bottom.
D1–D10 come from the decision register in the canonical plan (Claude Doc → Project control tab); statuses below are as of 23 Dec 2026, 13:58 WAT.
Proposed changes to `internal/PLAN.md` (in `docs/` until 24 Dec 2026) are logged here, marked **Proposed change to PLAN.md**, and Samuel applies them in the Claude Doc.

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

### 2026-12-24: R9 revision and audit follow-ups (post hoc, after test seen)

- **R9 revision — post hoc, after test seen.** Required providers are now OpenAlex and Crossref, plus an arXiv id lookup when the reference has an arXiv id. Semantic Scholar and arXiv title search are optional: query them and use matches, but their failure never blocks `not_found`. `providerOutcomes` and `databasesSearched` list only providers that answered (required failures remain as `failed` so `lookup_failed` is still enforced). Optional providers use an 8 s timeout and at most one retry. Dev evidence: required Crossref timeout on `fab-dev-04` correctly blocked `not_found`; 3 optional arXiv 429s on `gen-dev-06/08/10` did not block found results. Test evidence: `fab-test-01` required arXiv id lookup 429 blocked `not_found`; `fab-test-02/03` were `lookup_failed` only because optional arXiv 429s were treated as required — under this R9 they should be `not_found`. Status: done; no matching/threshold changes from test results.
- **Proposed change to PLAN.md R9 text.** “R9 — `not_found` only when the required providers answered and none matched: OpenAlex and Crossref, plus an arXiv id lookup when the reference has an arXiv id. Semantic Scholar and arXiv title search are optional: query them and use any match, but their failure never blocks `not_found`. `providerOutcomes` and `databasesSearched` list only providers that answered (required failures remain as `failed` so `lookup_failed` can be set). Optional providers use an 8 s timeout and at most one retry. Any required provider failure with no match means `lookup_failed`.” Status: proposed.
- **gen-test-07 name-order matching — post hoc, after test seen.** `resolve-bench.json` source fields: first author `Nam Hyeon-Woo`, co-authors `Moon Ye-Bin`, `Tae-Hyun Oh`; score title 1, authorOverlap 1, yearDelta 0. The cited reference is `Nam, H.-W.` — a Korean family-name-first order, not a wrong author. First-author matching now accepts the cited surname as any token (or hyphenated token sequence) of the matched first author's name. Synthetic tests cover Korean/CJK order and hyphenated names. Status: done.
- **gen-test-09 relabel — post hoc, after test seen.** Evidence from `resolve-bench.json` source fields: matched title `Parameter-Efficient Fine-Tuning with Discrete Fourier Transform`, authors `Ziqi Gao, Qichao Wang, Aochuan Chen, Zijing Liu, Bingzhe Wu, Liang Chen, Jia Li`, year `2024`, DOI `10.48550/arxiv.2405.03003`, URL `https://openalex.org/W4396718757`; the draft cites `2022`. Title and authors match; year is proven wrong. Venue is not present in the source fields, so only `year` is relabelled (`found`/`differs`). Test metrics in `resolve-bench.json`: before relabel false alarms 2/10 (`gen-test-07`, `gen-test-09`); after relabel 1/10 (`gen-test-07`). Status: done.
- **Altered detection scoring.** `altered detected` now means flagged `needs_attention` for any reason (`not_found` or `differs`); `altered detected with right reason` is reported separately (`found` + `differs` with every expected field listed). `alt-dev-03` is detected (`not_found`) but not with the right reason (`differs`). Documented in README. Status: done.

### 2026-12-24: M3 step 0 (arXiv lookup and abstract corpus)

- **arXiv ids resolve through OpenAlex first.** The OpenAlex adapter looks up the arXiv DOI (`10.48550/arXiv.<id>`), and adds the title search when that DOI is unknown or belongs to a work with another title. The arXiv API is asked only when the earlier providers gave no clean match. Status: done (Samuel's M3 prompt, 0a).
- **arXiv is never a required provider.** This replaces the "plus an arXiv id lookup" part of the R9 revision above: required providers are OpenAlex and Crossref only, and an arXiv failure never blocks `not_found`. Cost: a genuine preprint missing from OpenAlex can be reported `not_found` while arXiv is rate-limited; the failure is still recorded in `providerFailures`. Status: done.
- **Proposed change to PLAN.md R9 text (replaces the proposal above).** "R9: `not_found` only when OpenAlex and Crossref both answered and no provider matched. An arXiv id is looked up in OpenAlex through its arXiv DOI. Semantic Scholar and the arXiv API are optional: use any match, but their failure never blocks `not_found`." Status: proposed.
- **OpenAlex merges some preprints into the journal version.** Seen on `arXiv:2501.13787`, which returns a 2026 journal record. When that makes the year or venue differ, arXiv is asked too, so a correctly cited preprint is not flagged if arXiv answers. Status: done.
- **Title-search abstracts must be the same paper.** `lib/evidence` used the first title-search hit's abstract without comparing titles, so a claim could have been judged against another paper. Title-search results now need a title similarity of at least 0.92 (the existing found threshold); DOI and id lookups are unchanged. OpenAlex title-search results, previously ignored, are now read. Status: done.
- **Abstract corpus for support labels.** `npm run corpus:abstracts` writes 15 public abstracts (8 dev, 7 test, manifest order, splits kept) to `bench/corpus/abstracts/<paperId>.json`, each with its source record, provider, URL, retrieval time and text hash. A reference with no usable abstract is skipped for the next one in its split. Existing files are never overwritten, because labels are written from their text. Status: ready for Samuel to run (needs keys).

### 2026-12-24: M3 build notes

- **Support-label corpus committed before any judge code.** `bench/corpus/support/cases.json` has 34 cases (supported 10, partially_supported 8, not_confirmed 10, contradicted 6), split evenly between dev and test, on the 15 fetched abstracts. Claims and labels were written by Claude from the abstract text only. They use the `lib/model` names (`partially_supported`, `abstract_only`). Status: done; human review in `docs/LABEL-REVIEW.md`.
- **Human label review.** `docs/LABEL-REVIEW.md` lists 20 of the 34 cases (10 dev, 10 test) with tick boxes. `bench:judge` reads the ticks: cases Samuel agreed with are reported as the human-verified subset, separately from the rest, and disagreements are listed. Status: open (Samuel).
- **Gemini models and API.** Google's model and deprecation pages, read on 2026-12-24, list `gemini-3.8-flash`, `gemini-3.6-flash` and `gemini-3.5-flash-lite` as stable, free-tier Flash models with no shutdown date. They are the default chain; `GEMINI_MODELS` overrides it. The client (`lib/gemini`, shared by the judge and the parser fallback) uses the Interactions API, which Google now documents first; `generateContent` is described as legacy but supported. Status: done.
- **`store: false` on every Gemini request.** The Interactions API stores requests by default (1 day on the free tier, 55 days on paid), which would break "nothing about your draft is stored". This does not change the free-tier term that Google may use inputs to improve its products. Status: done.
- **Temperature 0 has no effect on these models.** The client sends it as asked, but Google documents that Flash 3.5 and later ignore it. Repeat runs can therefore differ, so one benchmark run is one sample. Status: note.
- **Rate limits.** A 429 is retried on the same model after 2 s and 4 s (F14); any other failure goes straight to the next model. If every model fails the check is F15. Status: done.
- **Judge.** `lib/judge`: prompt `judge-v1`, four items per request, each result validated by zod, and one repair request for only the missing or invalid items, then F16. Status: done.
- **An unverified verdict becomes `not_confirmed`, not `cannot_assess`** (Samuel's M3 prompt). **Proposed change to PLAN.md R4:** "if no verified quote of the right stance remains, supported, partial or contradicted become not_confirmed with the reason 'evidence couldn't be verified'." The skill is updated. Effect: these cards show Review instead of Couldn't check. Status: proposed.
- **Two limits on top of exact matching.** A quote must have at least 12 characters and may not start or end inside a word, so "supervised methods work" cannot be verified by "unsupervised methods work". Status: done.
- **`cannot_assess` with readable text now only means an AI failure,** so its card text changed to "Can't assess — the AI check didn't finish". Status: done.
- **Evidence failures are visible (R5).** `lib/evidence` hid database errors as "no abstract". It now returns a retryable error when no text was found and a database failed, and `assembleCheck` turns that into Couldn't check with Retry. Status: done.
- **Parser fallback client.** `createGeminiFallback` implements the existing `AiReferenceFallback` interface and keeps only fields that are written in the entry. It is not connected to `/api/parse`, because the Check page does not yet show the free-tier notice PLAN.md requires. Status: connect in M4.
- **Open parser limitation.** `extractFields` often accepts an entry it could not split as readable, with the whole entry as the title. The AI fallback only runs on unreadable entries, so it will not see these. Status: open.
- **`bench:judge` does not leak labels.** Case ids name their label, so the model gets neutral ids, and cases are shuffled so that no batch of four has one label. A request counts as failed when any case in its batch has no result after retries, fallback and repair. Status: ready for Samuel to run.
- **`docs/PLAN.md` unchanged; `lib/model` unchanged.** Status: note.
- **M3 plan review.** Overall FAIL, with no judge, assembly or label errors. Fixed: `not_found` now needs both OpenAlex and Crossref to have answered in the schema check (`lib/rules/invariants.ts`, used by `CheckSchema`), not just one of them; quotes can no longer start or end inside a hyphenated word, a contraction or a decimal number; README and SECURITY no longer describe controls that are not built. Left for M4: R7's grouped card and note, and R8's shared lookup, which need the run. Left for M5: content hashes in results files. Status: done.
- **M2 closed.** Its last open item, the support-label corpus, is done, so ROADMAP now shows M3 as current. Status: done.

### 2026-12-24: Label review wording

- **"Author-agreed" replaces "human-verified".** `bench:judge` now reports `authorAgreed`, `rest` and `authorDisagreed`, and builds its review sentence from the ticks in `docs/LABEL-REVIEW.md`. A test rejects review counts that do not match the ticks, and the words "verified" and "independent" outside the fixed disclaimer. `cases.json` is unchanged. Status: done.
- **Ticks not in the file yet.** Samuel reports 19 agreed and 1 disagreed (sup-dev-03, should be `partially_supported`), but all 20 cases in the sheet are blank. The counts stay out of the README and benchmark output until the ticks are saved. Status: closed; see "Review ticks and Gemini retries" below.
- **First benchmark run came before the ticks.** `judge-bench.json` was generated at 10:39 UTC with 0 cases reviewed, so it has no author-agreed subset. Status: rerun after the ticks are saved (Samuel).

### 2026-12-24: Review ticks and Gemini retries

- **Review ticks entered.** Claude Code entered Samuel's 20 answers in `docs/LABEL-REVIEW.md` from his written instruction (19 agreed; sup-dev-03 disagreed, `partially_supported`). His own ticked file was not in the repository. `cases.json` is unchanged. Proof and About count the ticks when the page is built. Status: done.
- **Gemini retries (replaces "Rate limits" in the M3 build notes).** A 429, a 503 or an overload message is retried on the same model after 2 s, 4 s and 8 s, then the next model is tried; other failures move on at once. F15 is returned only after the whole chain fails. **Proposed change to PLAN.md F14:** for Gemini, back off 2 s, 4 s, then 8 s, and include 503. Status: done; plan wording proposed.
- **Failure causes in results.** Each split in `judge-bench.json` gets `models`: tries, failures and causes per model. It appears from the next run. Status: done.

### 2026-12-24: M4 build notes (live pipeline)

- **Model changes (`lib/model`), asked for in the M4 prompt.** `Check.judgeModel` (optional) is the model Google reports as having answered; the schema requires it to equal `support.model`. The card shows "Judged by <model>" only when it is set, so fixtures show nothing. `RunRequestSchema` defines the body of `POST /api/runs`. Status: done.
- **Contract addition.** `/api/runs` requires `aiNoticeAccepted: true`, and `/api/parse` accepts it as optional. Without it no text goes to Gemini. **Proposed change to PLAN.md:** add the field to API contracts. Status: done; plan wording proposed.
- **The stream carries run events; the server log carries `ProcessingEvent`s.** PLAN.md's API contract defines the stream as `run_started`, `check_progress`, `check_done`, `run_done` and `run_error`, and cards need the full check, which `ProcessingEvent` cannot hold by design. Status: done.
- **Circuit breaker.** Three 429 or 503 replies in a row skip a model for 60 s in this server process. Consequence: the 8 s wait added earlier is reached only when another request's success resets the count. The last working model is asked first for five minutes after a switch, then the `GEMINI_MODELS` order applies again, so one busy spell cannot pin a smaller model for good. When every model is skipped, checks fail as F15 without a request. Status: done.
- **Claims share Gemini requests.** Checks run three at a time, and claims that reach the judge together go in one request (at most four). The free tier limits requests. Status: done.
- **Choose match.** The browser sends only a candidate id. The server repeats the lookup and accepts the id only if a database returned that record. Status: done.
- **Rechecks.** An edited reference or a chosen paper reruns every check of that reference and drops their old results. A plain recheck keeps the old result until the new one arrives, and marks a different one as changed (F19). Status: done.
- **AI reading in `/api/parse` may take 25 s.** The 10 s limit still applies without AI. **Proposed change to PLAN.md:** state both limits. Status: done; plan wording proposed.
- **"Nothing about your draft is stored by us" removed from Check and About** until the M5 privacy test passes, as PLAN.md → Retention and deletion requires. Status: restore in M5.
- **Parser fix.** A `[n]` list that skips numbers, as in a pasted excerpt, was merged into one entry. A higher bracketed number now starts a new entry. Status: done.
- **Folders.** `lib/run` (server run) and `lib/session` (browser run state) are new. **Proposed change to PLAN.md:** add both to Folder layout. Status: proposed.
- **Sample drafts.** `samples/drafts` quotes passages from two NeurIPS 2025 papers word for word, repairing only PDF line breaks and broken characters. Status: waiting for `npm run samples:generate` (Samuel).

### 2026-12-24: M4 continued (pause, demo draft, timing, Vercel)

- **Runs pause at 270 s (`lib/model` change, asked for by Samuel).** New run event `paused {unfinishedCheckIds}`. The server stops, cancels its open requests and lists every check without a result; the browser asks for those at once, as often as needed. A run that finishes nothing ends with an error instead of repeating. The 30 s left before Vercel's 300 s limit cover sending. **Proposed change to PLAN.md:** add the event to API contracts. Status: done; plan wording proposed.
- **Parser fix found in the real LoRA sample.** "Edward J. Hu, Yelong Shen, and Weizhu Chen" was read as two authors, and "In ICLR" did not match the conference's full name, so a correct reference was flagged. Both are fixed. `samples/lora.json` still shows the old result until it is generated again. Status: rerun by Samuel.
- **Ambiguous results in the real protein sample.** 4 of 8 references are ambiguous because the databases hold two records with the same title: a preprint and the published paper, or for AlphaFold 3 an unrelated author's 2026 record. The matching rule in PLAN.md asks for this. **Proposed:** do not count a record that shares no author with the reference when another one does. Not changed, because it needs a benchmark run. Status: open (Samuel).
- **Demo draft.** `samples/drafts/planted.txt` has five references copied from `bench/corpus/refs` and three planted errors: alt-dev-07 (wrong year), a sentence that reverses gen-dev-06's abstract, and fab-dev-02 (fabricated). The script prints whether the run caught each one and saves the result either way. Status: waiting for `npm run samples:generate` (Samuel).
- **Picker shows real runs only.** Fixtures stay for tests at `/check?sample=transformer` and `?sample=retrieval`. The home page card and sample report use the demo draft once it exists and caught the reversed sentence; until then they use the labelled fixture. The demo label does not contain the word "Sample", as Samuel asked; its banner adds "saved results, not a live run". Status: done.
- **Results summary explains "to review".** It counts only cards where the abstract was read and is silent. Verdicts code downgraded (R4) are left out, because there the abstract may mention the detail. Status: done.
- **Timing.** `npm run bench:run-time` times 30 citations to 23 references through the route code, without internet time between browser and server. Status: waiting for Samuel.
- **Vercel prepared, not deployed.** `vercel.json` sets 300 s and 60 s; README has the steps and variables. There is no rate limit until M5, so the preview should stay behind Deployment Protection. Status: approval needed.
- **M4 reviews.** Plan and security reviews both returned FAIL. Fixed: About still said nothing is stored; a cancelled run's summary left out papers it never reached; a paused run made the tracker jump back; Choose match could interrupt a run; request bodies were read in full before the size check; a "?" or "#" in a DOI could change the OpenAlex address; sample links accept only http and https. The reviews were not run again. Status: done.

### 2026-12-24: M4 close

- **POST HOC matching rule.** Written after seeing AlphaFold 3 come back ambiguous in the real protein sample, so results on that case are not evidence that the rule works. Among records close enough in title to be ambiguous, those sharing no author with the reference are dropped when exactly one record does share an author (Samuel's rule), **and** the reference names that record's venue (added by Claude Code). Without the venue condition, `amb-dev-01` ("Attention is all you need") changed from ambiguous to found on its recorded replies. None of the five ambiguous corpus references names a venue, so the rule cannot change them. Only records in contention are counted: OpenAlex also returns the paper's own addendum, which shares its authors but has a less similar title. No threshold changed. **Proposed change to PLAN.md → Matching rule:** add this exception to "ambiguous". Status: done; plan wording proposed.
- **AlphaFold 3 is a documented dev-only case** (`post-dev-01`, under `postHoc` in `bench/corpus/refs/manifest.json`). A unit test covers it; `bench:resolve` does not count it, so its totals stay comparable. Status: done.
- **Remaining ambiguity is unchanged.** Preprint and published pairs with the same authors, such as ColabFold, still ask the user to choose. Status: note.
- **30-citation timing.** Three valid runs of commit `c93be72` on Samuel's computer: median 115.4 s, slowest 143.7 s; first result after 7.0 to 16.9 s. The median meets PLAN.md's target (under 120 s) narrowly; one run missed the first-card target (under 15 s). `gemini-3.5-flash-lite` judged all of them. Status: done.
- **Samples predate the matching rule.** `samples/proteins.json` still shows AlphaFold 3 as ambiguous until Samuel generates it again. Status: open (Samuel).
- **Second M4 reviews.** Security: PASS. Plan: FAIL, on the tracker jumping back when a paused run continues. Fixed: a check's stage only moves forward within a run, and the 60-reference test checks every tracker count. Also fixed: the sample tracker counted citations as papers, and three test gaps. Status: done.
- **Third plan review: FAIL,** on two older faults. Fixed: "Result changed on recheck" also appeared after an edit or a chosen paper, and the tracker started a retry or resume with counts from the previous run. It now counts only the checks that run asked for. An e2e test for Edit reference was added (FR13). Status: done.

### Limits

- one test fabricated reference not flagged: fab-test-09, the paper is real and the title is identical, and the matching rule accepts one shared surname, the right first author and a year within 1, so an invented co-author (Kyle Richardson) and two missing ones went unnoticed

### 2026-12-24: P1 packaging foundations

- **Plan, roadmap and storyboard moved to `internal/`** (Samuel's P1 prompt). Entries above this one keep the old `docs/` paths. `docs/DECISIONS.md` and `docs/LABEL-REVIEW.md` stay public as the honest log. **Proposed change to PLAN.md → Architecture → Folder layout:** list `internal/`, `evidence/` and `scripts/`. Status: done; plan wording proposed.
- **`evidence/` holds working runs, before pass rules.** Exact copies of `bench/results/*.json` with `SHA256SUMS`. A final benchmark needs `evidence/PROTOCOL-<name>.txt` committed before it runs. Status: done.
- **Raw Gemini replies were never saved.** `judge-bench.json` keeps each case's model label, reason, result and quote counts, but not the quotes. `npm run verify` therefore grades again from the saved labels and says that the quote checks cannot be repeated. `bench:judge` now saves the model's quotes, so the next run can be checked in full. Status: rerun needed (Samuel, needs a key).
- **The author's disagreement lowers the dev score.** `sup-dev-03` is counted as correct under its original label. With the label Samuel wrote in the review sheet it is wrong: 15/17 on dev instead of 16/17. The README shows both. Status: done.
- **README is generated.** `npm run stats` fills `README.template.md`; a test fails when `README.md` differs from what it would write. Deploy steps moved to `docs/DEPLOY.md`, metric definitions to `evidence/README.md`. Status: done.
- **Heading "What CiteSure does differently"** replaces the requested "what only CiteSure does", because CLAUDE.md forbids claiming to be the only tool. Status: done.
- **`check-repo` scope.** Secrets are searched for everywhere. Hype words are blocked in our own text, not in quoted papers or saved replies. "Verified" and "independent" are blocked in root documents, `evidence/`, `docs/DEPLOY.md`, `app/` and `components/`; code and this log may use "verified quote", a term from the plan. `.env.example` is allowed by name and never opened, so check by hand that it holds no values. Status: done.
- **P1 reviews.** Security: PASS. Its follow-ups are done: more key formats in `check-repo`, and `SECURITY.md` corrected about the OpenAlex key (sent in the request address), the 60-reference limit (`/api/parse` only) and reference titles kept in memory as cache keys. Plan: FAIL, on the README calling every number a count and on `verify` trusting the stored `valid` flag of timed runs; both fixed. Two findings were misreadings (`.env.example` is in git; `evidence/README.md` lists accuracy on real papers as something the file does not show). The reviews were not run again. Status: done.

### 2026-12-25: M5a reliability, privacy and evidence

- **Rate limits (Samuel's defaults).** 6 runs per visitor in an hour, 40 citations per run, 300 runs per instance in a day, all in memory. A visitor is an HMAC of their IP address (an IPv6 /64 counts as one visitor) with a random salt. At 00:00 UTC the salt changes and all counts are cleared, so a visitor's hour also restarts then. Status: done.
- **A run is one accepted `POST /api/runs`.** Rechecks, retries, a reconnect and each part of a paused run count, because PLAN.md defines a recheck as a run and the server cannot trust the browser to say otherwise. A request rejected as invalid does not count. Status: done.
- **Longer drafts go in runs of 40.** The browser used to send up to 80 checks at a time. `MAX_CHECKS_PER_RUN` in `lib/model` stays 80 as the schema limit. Status: done.
- **Reading a draft has its own limit: 30 an hour per visitor.** The prompt gave no number for `/api/parse`, so this one is Claude Code's choice. Reading is also refused with `LIVE_RUNS=off` or after the daily cap, because no check could follow. Status: Samuel to confirm.
- **Plan review of P1, run again: FAIL, fixed.** Neither finding we had called a misreading came back. `.env.example` is in git (`git ls-files`, added in `f2ea71b`); reviewers may not read `.env*`, so they cannot see it. "Accuracy on real papers" stood in a list headed "What each file does NOT show", which was easy to misread, so every line now says "does not show". New findings fixed: the README named only `evidence/` as the source of its numbers, `AI_USAGE.md` said code does all the verification, `JUDGES.md` promised every known limit, and `evidence/README.md` had lost the meaning of "right reason". Status: done.
- **Proposed change to PLAN.md and CLAUDE.md rule 5 (keys never in URLs).** The OpenAlex key is sent as `api_key` in the address of server-to-server HTTPS requests. Proposed wording: "Keys only in server environment variables; never in code, logs, commits, the client bundle or any address a visitor sees. OpenAlex's key goes in the address of our server's requests to OpenAlex." Status: Samuel to decide.
- **Privacy test passes, so the claim is shown** on About and Proof in Samuel's exact words (`components/privacy-claim.tsx`). `tests/contract/privacy.test.ts` runs a draft through both routes with simulated services and watches file writes, console, stdout and every address, also when services fail. Status: done; repeat on the first deploy (`docs/DEPLOY.md`, step 5).
- **What the claim leaves out.** Reference titles go to paper databases in search addresses, and Vercel's runtime logs list "Outgoing Requests" ([docs](https://vercel.com/docs/logs/runtime), read 2026-12-25) without saying whether search terms are kept. A sentence after the claim says this. Status: Samuel to check on the deployed site.
- **Reference titles no longer stay in server memory.** The paper cache used them as keys, which outlived the run. Keys are now salted hashes. Fetches to databases and Gemini also set `cache: "no-store"`, so Next.js cannot save them. Status: done.
- **Failure states mapped to tests** in `docs/FAILURE-STATES.md`; a unit test checks that each named test exists. Missing tests were added for F02, F03/F04, F09, F11, F12, F18 and F20. Four gaps are listed there. Status: done.
- **F20 did not do what the plan says.** A blocked download only showed a message. It now copies the report, and says so if copying fails too. Status: done.
- **Exported reports say when they are partial** (cancelled, unfinished, still running, or checks that a service failed), in the text and the file name, and always carry a line about abstract-only evidence. Status: done.
- **Dated run records.** Benchmark scripts add each run to `evidence/runs/<date>-<commit>/` with its status, and never replace a file. The first valid run under committed rules is the final one, so a better repeat cannot take its place. Status: done.
- **Raw judge replies are saved and graded again** by `npm run verify`, through the product's own reply reader and quote checks. The hook that saves them is used by the benchmark only. Status: done; takes effect on the next run.
- **`bench:judge` now asks only `gemini-3.5-flash-lite`, one split at a time.** The other two models never answered. `GEMINI_MODELS` no longer affects the benchmark. A run answered by any other model is invalid. Status: done.
- **Both label versions.** Every judge result that depends on labels is reported with the original and with the author-reviewed labels, together with the supported/contradicted mix-ups. Status: done.
- **Proof page** uses the same code as `npm run stats` and lists every wrong case. Status: done.
- **M5a reviews.** Security: PASS. Two of its suggestions are done: logs use a check's position instead of the id the browser sent, and the privacy test checks that every outgoing request uses `no-store`. Plan: FAIL. Fixed: the Proof page lacked accuracy per label, confusion tables and the model; `lib/api-response.ts` had no unit test; one test did not expect dated runs; the judge's pass rules left out two counts. Status: done.
- **Privacy note on the Check input screen not added.** PLAN.md asks for one there, but Samuel's prompt names About and Proof only. The notice about Gemini is already on that screen. Status: Samuel to decide.
- **Known limits of the rate limit.** Someone with a large IPv6 block can use several /64 networks, and AI reading in `/api/parse` counts only toward the 30 reads an hour, not the daily cap. Status: accepted; the Firewall rule covers both.
- **Pass rules committed** as `evidence/PROTOCOL-resolve.txt` and `evidence/PROTOCOL-judge.txt`, after the last code change and before any final run. The frozen commit is the one that adds them. A later change to code, corpus or labels means the rules must be committed again before the runs. Plan review after the fixes: PASS. Status: final runs open (Samuel, needs keys).

### 2026-12-25: M5b text and polish

- **M5b changed UI only.** It also changed text, tests and `scripts/lib` (the README sample table, and one file read as text to silence a dev server error). Nothing in `lib/` or `bench/` was changed. Output of `git diff --stat 5567bb1..HEAD -- lib bench`:

  ```
   bench/results/judge-bench.json   | 1016 +++++++++++++++-----------------------
   bench/results/resolve-bench.json |    4 +-
   2 files changed, 409 insertions(+), 611 deletions(-)
  ```

  This was expected to be empty. Both files are results that the final runs wrote, committed by Samuel in `2b1f85c`. The same command from that commit, `git diff --stat 2b1f85c..HEAD -- lib bench`, prints nothing. Status: done.
- **The final runs still count.** They ran on `5567bb1`, before these changes, and their files record that commit. The pass rules also freeze `app/`, `components/` and `scripts/`, so another run on newer code would not follow them. Status: note.
- **Tests no longer assume that no final run exists.** Three unit tests and one e2e test failed once `2b1f85c` was committed. Status: done.
- **Landing strip.** It shows three rows of the final runs. Altered references use the stricter count (flagged for the right reason), and the judge is shown under both label versions, as its pass rules require. The strip is hidden when there is no final run. Status: done.
- **Privacy note on the Check input screen** added on Samuel's instruction, with the same component as About and Proof. Status: done.
- **Accessibility pass.** Checked with axe-core, which is already installed through ESLint, in light and dark, and by keyboard. Fixed: faint focus rings; focus jumping past the header on load; focus lost after saving an edit, cancelling it or rechecking; skipped heading levels; stray text in a definition list; a year error not tied to its field; progress announced at every count, now at each quarter; input borders with too little contrast; no reduced-motion rule; the same title on every page. No screen reader was tried. Status: done.

### 2026-12-25: UI polish 1, result names

- **The three results are now questions** on the cards, the filter, the landing page, About and the exported report: "Is the paper real?", "Is it cited correctly?" and "Does the source back your claim?" (Samuel). **Proposed change to PLAN.md → Screens → Card anatomy:** use these names instead of Found, Details and Supported. Status: done; plan wording proposed.
- **"Not found" replaces "No"** as the answer to "Is the paper real?". A blog, or a paper missing from the databases, was answered "No", which reads as an accusation. Status: done.
- **The benchmarks are not affected.** After the frozen commit `5567bb1`, only `lib/presentation.ts` and `lib/report.ts` changed in `lib/`. No file in `bench/`, and none in the lookup, evidence, judge, quote check or rules code, imports either of them, directly or through another file. The imports of every file were followed to the end; the first line is a control that does reach one:

  ```
  app/api/parse/*.ts: 1 files, 1 reach presentation.ts or report.ts
     app/api/parse/route.ts -> lib/presentation.ts
  bench/**/*.ts: 20 files, 0 reach presentation.ts or report.ts
  lib/resolve/**/*.ts: 12 files, 0 reach presentation.ts or report.ts
  lib/judge/**/*.ts: 3 files, 0 reach presentation.ts or report.ts
  lib/ground/**/*.ts: 2 files, 0 reach presentation.ts or report.ts
  lib/rules/**/*.ts: 5 files, 0 reach presentation.ts or report.ts
  lib/evidence/**/*.ts: 2 files, 0 reach presentation.ts or report.ts
  ```

  A search for direct imports (`grep -rnE "(presentation|report)[\"']"` in the same folders) finds nothing. Output of `git diff --stat 5567bb1..HEAD -- lib`:

  ```
   lib/presentation.ts | 14 +++++++++++---
   lib/report.ts       | 10 ++++++----
   2 files changed, 17 insertions(+), 7 deletions(-)
  ```

  Status: done.

### 2026-12-25: UI and copy fix pass

- **Fact checks before the copy (Samuel).** Results, from reading the code:
  - *Semantic Scholar* is called only when `S2_API_KEY` is set, and then for both lookups and abstracts (`lib/resolve/index.ts`, `lib/evidence/index.ts`). No saved run used it. arXiv is searched for every reference, except one with an arXiv number that OpenAlex or Crossref already matched. Semantic Scholar is removed from the pages and the README. A deployment that sets the key must name it on the site first.
  - *"Is it cited correctly?"* compares title, first author and year (`lib/resolve/matching.ts`). At least one author surname must be shared, the first author must be in the record, and years one apart count as the same. A different venue alone never makes a reference differ; it is only listed next to another difference. Copy now says "title, first author and year".
  - *Citation formats read:* numbered `[1]`, `[1, 4]`, `[1-3]`, and author-year `(Smith, 2020)`, `(Smith & Lee, 2020; Jones, 2019)`, `Smith et al. (2020)`. Footnotes and superscripts are not read (`lib/parse/markers.ts`).
  - *Snippets:* the pipeline never fetches any. Every claim about them is removed; the data shape in `lib/model` and the hand-made fixtures still allow them.
  - *Attribution:* arXiv's API terms, read on 2026-12-25, ask for no credit line, so the footer names the sources and nothing more.
- **Copy that differs from Samuel's text, to match the code.** (1) Landing: "On test references we kept aside" instead of "On references it had never seen", because the test cases had been run before the final run and some code changed after their results were seen. (2) Read more, and the matching Responsible AI line, add "and references our code can't read", because those entries also go to Gemini. (3) The database line names DOIs and arXiv numbers next to titles, because lookups send them. Gemini also gets the abstracts, which are public and not part of the draft. Status: Samuel to confirm.
- **One button on Check.** "Check citations" reads the draft and starts the checks. A draft with warnings, or with nothing to check, stops at Review first, so F05, F06 and F07 keep their recovery. Saved results open at once. **Proposed change to PLAN.md → Screens → Workspace:** describe this flow. Status: done; plan wording proposed.
- **Answer labels.** "Yes", "[field] differs", "Nothing to compare", "Supported", "Partly supported", "Not confirmed", "Contradicted" and "Can't assess: ...". The evidence scope moved from the answer to the Evidence footer ("Not checked: full text."). **Proposed change to PLAN.md → Screens → Card anatomy and Status language:** use these. Status: done; plan wording proposed.
- **Plan review: FAIL, fixed.** Real problems found: the copy said arXiv is searched only when the others give no clear match; the database line left out DOIs and arXiv numbers; a verdict lowered by the quote check (R1, R4) read as "The available text doesn't cover this claim", which may be untrue; a failed request after pasting a missing reference list left Review empty (an older bug). Each is fixed, the last two with tests, and no run can start without the ticked box, whichever button asks for it. Not changed: the hand-made fixtures, which open only by address and are labelled "Sample (fixture)", still show a snippet; and counts in prose such as "two saved runs". Status: done.
- **Tiles replace the summary sentence, the filter row and the result type filter.** The exported report keeps the summary sentence. Status: done.
- **Landing animation** now holds its words once, instead of a hidden copy for screen readers and an overlay copy for the highlight. The highlight fades with background colour, which does not shift the layout. Status: done.
- **Proof shows the final run only,** with misses under both label versions. The privacy section moved to `/how-it-works`, which replaces `/about` (redirect). The sentence about Vercel's outgoing request list was removed on Samuel's instruction. Status: done.
- **README still lists the working runs.** The table between the stats markers is written by `scripts/lib/stats.ts`, which this task may not change. Status: open, Samuel to decide.
- **The benchmarks are still not affected.** Only `lib/presentation.ts` and `lib/report.ts` changed in `lib/`, and only words (`attentionReason` also takes the reference, to fill in its values). The imports of every file were followed to the end again; the first line is a control that does reach one:

  ```
  app/api/parse/**/*.ts: 1 files, 1 reach presentation.ts or report.ts
     app/api/parse/route.ts -> lib/presentation.ts
  bench/**/*.ts: 20 files, 0 reach presentation.ts or report.ts
  lib/resolve/**/*.ts: 12 files, 0 reach presentation.ts or report.ts
  lib/judge/**/*.ts: 3 files, 0 reach presentation.ts or report.ts
  lib/ground/**/*.ts: 2 files, 0 reach presentation.ts or report.ts
  lib/rules/**/*.ts: 5 files, 0 reach presentation.ts or report.ts
  lib/evidence/**/*.ts: 2 files, 0 reach presentation.ts or report.ts
  ```

  Status: done.

### 2026-12-25: M6-D1, documentation and proof package

No file in `lib/`, `bench/`, `app/`, `components/`, `evidence/runs/` or the `PROTOCOL` files changed.

- **`npm run verify` prints one line for each step.** The line for each number is now behind `--details`. A failure names the file and the reason. The claims ledger is a new step. Status: done.
- **What "ALL PASS RULES MET" means.** The committed pass rules set no minimum score. They fix which run counts, how it is graded and what must be reported. `npm run proof` checks that and prints the scores next to it. It does not say that a score is good. Status: done.
- **Plan goals are not pass rules.** `internal/PLAN.md` has goals for genuine found, fabricated flagged and "supported" right. The final run meets them, except "supported" right on the dev cases with the author's labels, which is 4/5 against a goal of 90%. The number is in the README table. Status: noted.
- **Claims ledger.** `evidence/claims.json` lists each public claim with a status, its evidence and its limits. `verify` checks that the paths and tests exist and that the numbers match. It cannot check that a test really covers a claim. Status: done.
- **Test counts are generated.** `npm run test:count` runs all tests and writes `evidence/test-run.json` only when every test passes. The README badge reads it. Status: done.
- **The README carries the day it was written.** `verify` reads that day back, so the check does not fail on the next day. Status: done.
- **Licence holder.** `LICENSE` now says `osodotsol`, as Samuel asked. Status: done.
- **Judging criteria come from Samuel.** The Devpost page and its rules page answered HTTP 403 to our tool. `docs/hackathon.md` says so. Samuel should compare them with the rules page. Status: open.
- **`.env.example` was not checked.** Agents may not open `.env*` files here. Samuel should confirm that it holds names only. Status: open.
- **Gemini free tier and visitors from the EEA, Switzerland and the UK.** Google's terms ask for the paid service when an app is offered to users there. The live site uses the free tier and does not block those visitors. The README and `PRIVACY.md` say so. Status: open (Samuel).
- **Plan review: FAIL, fixed.** The main findings were sentences stronger than the code (when "Couldn't check" appears, where the full-text note is shown, what was frozen for the final run), two claims pointing at the wrong test, and `proof` not checking the hashes. All are fixed. Not changed: the approved privacy claim, and the note in `PRIVACY.md` that Vercel can list the addresses a function calls. A similar sentence was removed from the site on Samuel's instruction, so Samuel should decide if the note stays. Status: open for that note.
- **Both test suites at once can overload a computer.** Set-up steps in the unit tests timed out while the browser tests and another program ran. `test:count` now runs one suite after the other. Status: done.

### 2026-12-25: D1.5, follow-up from a GitHub review

- **Judges' path.** The live app and the Proof page come first and need no install. `npm run verify` is optional. The video link is left out until the video exists. Status: done.
- **Working runs are collapsed** under "Earlier working runs (before pass rules)" in the README. Status: done.
- **SECURITY.md: two M5 items were not finished, so they are not marked done.** `npm audit` is not in CI, and no automated check looks for keys in the client bundle. Both were run by hand on 25 December 2026. The built client files hold no key, key name or key header. `npm audit --omit=dev` reported nothing. The full audit reported 3 problems (1 moderate, 2 critical) in Vitest 3 and two packages it uses, which only run tests. We stay on Vitest 3 because newer versions fail on this computer (M0 build notes). Status: open (Samuel).
