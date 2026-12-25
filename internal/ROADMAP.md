# Roadmap

Milestone checklists copied from `internal/PLAN.md` → Milestones and schedule. Tick items as they finish; move **Current** when a gate passes (via `/milestone-gate`). All times WAT.

**Current: M3**

## Schedule

| # | Milestone | When | Gate: done when |
| --- | --- | --- | --- |
| — | Sleep | 23 Dec 06:30–11:00 |  |
| M0 | Product and system definition | 23 Dec 11:00–13:30 | OPEN decisions answered; repo, CI, `lib/model` schemas merged; snippet spike result recorded |
| M1 | Experience design and frontend foundation | 23 Dec 13:30–19:30 | All screens on schema-valid labelled fixtures; demo storyboard and rough walkthrough recorded |
| M2 | Verification engine foundation | 23 Dec 19:30–23:30; 24 Dec 07:30–11:00 | Parse, resolve, evidence work on the corpus documents; contract tests pass; corpus labelled |
| — | Sleep | 23 Dec 23:30 – 24 Dec 07:00 |  |
| M3 | Claim-support assessment | 24 Dec 11:00–14:30 | Judge, grounding, rules, attention pass their tests; first corpus results recorded |
| M4 | End-to-end integration | 24 Dec 14:30–18:30 | Real paste → streamed results with real evidence; samples regenerated; run time measured; preview deployed (if approved) |
| M5 | Reliability, security, quality | 24 Dec 18:30–22:30; 25 Dec 07:00–09:30 | F01–F23 tested; privacy test passed; benchmarks run; Proof page live; feature freeze 09:30 |
| — | Sleep | 24 Dec 23:00 – 25 Dec 06:30 |  |
| M6 | Refinement, demonstration, submission | 25 Dec 09:30–18:00 | Video uploaded; Devpost complete; submitted; links checked in a private window |
| — | Buffer | 25 Dec 18:00–23:00 | Fixes only |

### M0: Product and system definition (2.5 h)

- [ ] Samuel answers the OPEN decisions: go at 74.5, name, Vercel, Gemini billing, Semantic Scholar key request, Adaption.
- [ ] Samuel tries GPTZero’s citation check on one sample for 15 minutes; notes what it shows.
- [ ] Repo (public, MIT): Next.js, TypeScript, Tailwind, shadcn/ui; `.env*` ignored. (Local scaffold done; still to do: make it public, add MIT LICENSE, first push — needs Samuel.)
- [x] `lib/model`: types and zod schemas exactly as the Canonical data model; rule tables as data. (Includes M0 plan corrections; rules in `lib/rules/` as functions + tables.)
- [x] `CLAUDE.md`, `internal/PLAN.md`, `internal/ROADMAP.md`, `docs/DECISIONS.md`. (Kept through the M0 scaffold; CLAUDE.md commands filled in.)
- [x] CI: lint, typecheck, Vitest, Playwright running one test each. (`.github/workflows/ci.yml`, local only; first run happens after a push, which needs Samuel's approval.)
- [x] Spike (30 min): Semantic Scholar snippet search restricted to 5 known papers; record hit rate, speed, 429s. Decides whether snippets are in scope. (Recorded in `bench/results/spike-s2-snippets.json`: OUT without a key; re-run with `S2_API_KEY`.)
- [ ] OpenAlex key; Vercel hello deploy only if approved.

* **Skeptical focus:** product choice at 74.5; is the snippet spike good enough to matter?

### M1: Experience design and frontend foundation (6 h)

- [x] Design tokens, type, status chips per the Screens spec. (Off-white/ink/deep-blue tokens, dark mode from the same tokens, Source Serif 4 + Inter via `next/font`, shared Card/Chip/Button.)
- [x] Fixtures in `samples/fixtures/`, schema-valid, labelled “Sample (fixture)” until M4 replaces them; covering every attention level, all support labels, ambiguous, orphan markers, partial run. (`transformer.json` full run, `retrieval.json` partial run; validated in `tests/unit/samples.test.ts`.)
- [x] Landing, workspace (Input, Review, Running with simulated stream, Results), card and evidence panel, Proof placeholder (“benchmarks not yet run”), About.
- [x] Responsive check at 1440, 1024, 390 px; keyboard path through Results. (Playwright tests + manual screenshots.)
- [x] Playwright: landing → sample → results. (`tests/e2e/check.spec.ts`.)
- [x] **Demo storyboard** (scene list against the Demo plan) and list of what confused (`internal/STORYBOARD.md`).
- [ ] Rough 2-minute screen walkthrough recorded. (Not recorded in M1; rehearsal outline is in `internal/STORYBOARD.md`.)

* **Skeptical focus:** does a stranger understand the three results in 10 seconds? Is anything shown that the engine won’t produce?

### M2: Verification engine foundation (7.5 h)

- [x] Corpus documents and reference lists in `bench/corpus/` (Samuel labels support cases while the agent codes). (M2a added 8 parsing drafts; M2b added 55 reference-resolution cases with dev/test splits; M3 added 34 support-label cases.)
- [x] Parser: reference section, entry splitting (numbered, author-year), DOI and arXiv extraction, marker linking, claim sentences, issues; AI fallback. (Code parser + injected AI fallback interface; no real Gemini call.)
- [x] Resolver: OpenAlex, Crossref, Semantic Scholar, arXiv adapters; matching rule; R9; per-provider pacing; in-memory cache. (S2 excluded without `S2_API_KEY`; OpenAlex/Crossref/arXiv live.)
- [x] Evidence: abstract rebuild; snippets if the spike passed; evidence scope. (Abstracts only; snippets remain OUT per D9.)
- [x] Recorded replies (MSW) and contract tests for every adapter’s success and failure. (66 recorded dev replies; MSW covers success, 404, 429, 503, timeout, malformed.)
- [x] Wire Review screen to the real parser. (Typed/pasted drafts call `POST /api/parse`; sample buttons keep fixtures; run disabled with “Engine not connected yet”.)

* **Skeptical focus:** parsing accuracy on real drafts; is the matching rule catching NeurIPS-style near-miss fakes?

### M3: Claim-support assessment (3.5 h) ← CURRENT

- [x] Judge prompt and contract; batch of 4; output repair once; model chain. (`lib/judge`, `lib/gemini`; offline tests only, no live call yet.)
- [x] Grounding as specified; drop rate logged. (`lib/ground`; the drop rate is measured by `bench:judge`.)
- [x] Rules R1–R9 and attention as pure functions with full table tests. (`assembleCheck` in `lib/rules/assemble.ts`.)
- [ ] First corpus pass: support accuracy per label, grounding drop rate. (34 labelled cases and `bench:judge` ready; waiting for the label review and a keyed run by Samuel.)

* **Skeptical focus:** where does the judge fail? Is not\_confirmed dominating because evidence is too thin?

### M4: End-to-end integration (4 h)

- [x] `/api/runs` streaming, 3 checks at a time; cancel; resume remaining; retry failed; recheck one. (Tested with simulated services; no live run yet.)
- [x] Browser state for the session; cards update from events. (`lib/session`; memory only.)
- [x] Regenerate both samples with the real pipeline; replace fixtures in the UI; remove “fixture” labels. (All three generated on 24 Dec and shown in the picker. The demo draft's run caught all 3 planted errors, and the home page uses it.)
- [x] Time a 30-citation draft; record in DECISIONS.md. (3 valid runs in `bench/results/run-time.json`.)
- [ ] Preview deploy (approval needed). (`vercel.json` and the steps in `docs/DEPLOY.md` are ready.)

* **Skeptical focus:** is the core journey trustworthy without explanation?

### M5: Reliability, security, quality (6.5 h)

- [x] Tests for F01–F23 (unit or e2e with recorded replies). (`docs/FAILURE-STATES.md`; F03 and F04 are not built.)
- [x] Privacy test: full run, inspect logs, code review for storage calls; then finalise the privacy wording. (`tests/contract/privacy.test.ts`; look at the logs again on the first deploy.)
- [ ] Security checks: bundle has no keys, no HTML rendering of external text, size limits, rate limit.
- [x] Full benchmarks; Proof page and landing strip read results; README live/sample table. (Final runs on `5567bb1`. The live link is still a TODO.)
- [x] Accessibility pass. (`tests/e2e/a11y.spec.ts`; no screen reader was tried.) Feature freeze at 09:30 on 25 Dec.

* **Skeptical focus:** would a judge trust these numbers? Are any claims in the UI untested?

### M6: Refinement, demonstration, submission (8.5 h)

- [ ] UI polish from the M1 walkthrough notes; performance check.
- [ ] Final demo script; record on the deployed product; edit; captions; upload.
- [ ] Devpost write-up, screenshots, diagrams from this doc.
- [ ] Re-read the rules page; submit by 18:00; check every link in a private window.

* **Skeptical focus:** does the video prove the central value with real functionality only?
