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
| D9 | 2026-12-23 | Full-text snippets only if the M0 spike passes | Always; never | Unknown coverage and rate limits | **Pending: M0 snippet spike** |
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
