# CiteSure

Solo hackathon build for SLAY HACKS 2026. Deadline 25 Dec 2026 23:00 WAT (own target 18:00).
Owner: Samuel (GitHub: osodotsol).

## Product (PLAN.md → Overview, Verification model)

A web app that checks a draft's citations: does each cited paper exist, and does it support the sentence that cites it.
Each citation-reference pair gets three separate results plus an evidence scope: identity, reference accuracy, claim support.
One AI judgment (Gemini Flash) decides support; code checks everything around it, including that every quote exists in the source.
The attention level is derived by fixed rules in code (R1–R9), never by the AI. Nothing about the user's draft is stored.

## Stack

Next.js (App Router), TypeScript, Tailwind, shadcn/ui, zod, Vitest, MSW, Playwright, Vercel. Package manager: npm.

## Where things are

- `internal/PLAN.md`: the spec (copy of the canonical Claude Doc). Read only the headings a task needs, never the whole file.
- `internal/ROADMAP.md`: milestone checklists; current milestone marked.
- `docs/DECISIONS.md`: dated decision log (public, with `docs/LABEL-REVIEW.md`).
- `evidence/`: hashed copies of results, and the pass rules (`PROTOCOL-<name>.txt`) for final benchmark runs.
- `README.template.md`: source of `README.md`, which `npm run stats` writes.
- `scripts/`: evidence sums, verify, stats and the repository check.
- `lib/model/`: canonical types and zod schemas: the only definitions of data shapes.
- Folder layout: PLAN.md → Architecture → Folder layout.

## Skills (`.claude/skills/`, load when the task matches)

- `verification-rules`: results, support wording, R1–R9, attention, matching, quote verification, judge contract.
- `data-model`: entities, validation rules, provenance.
- `providers`: OpenAlex, Crossref, Semantic Scholar, arXiv, Gemini: limits, pacing, retries, fallbacks.
- `failure-states`: session and check states, invalid transitions, F01–F23, run events.
- `ui-system`: visual direction, status language, screen specs, card anatomy.
- `testing`: suites, corpus, metrics, requirements, anti-hardcoding rules.
- `milestone-gate`: close a milestone (invoke as `/milestone-gate`).

Subagents (`.claude/agents/`): `plan-reviewer`, `security-reviewer` (read-only).

## Rules

1. Build to `lib/model`. Never change it without a dated entry in `docs/DECISIONS.md`.
2. No number in UI copy unless read from `bench/results/` or computed at run time.
3. Sample data only in `samples/`, always labelled Sample on screen.
4. Every module in `lib/` gets unit tests in the same task.
5. Keys only in server environment variables; never in code, URLs, logs, commits or the client bundle.
6. Never render user or provider text as HTML (no `dangerouslySetInnerHTML`).
7. Logs hold error codes, counts and timings only; never draft text, claims or passages.
8. Commit after each task with a clear message (run lint, typecheck, test first).
9. Never deploy, push, create accounts, or add a paid service or a dependency over 1 MB: prepare, then ask Samuel.
10. Don't edit `internal/PLAN.md`. Propose changes as a DECISIONS.md entry and tell Samuel.
11. Numbers in README.md come only from `npm run stats`. Edit `README.template.md`, never `README.md`.
12. Commit `evidence/PROTOCOL-<name>.txt` (the pass rules) BEFORE any final benchmark run. Never change the rules after seeing the results.
13. Every milestone report confirms that `evidence/` and the docs are up to date.
14. Do not add `Co-Authored-By` lines to new commits. Never remove or rewrite existing ones.
15. Never claim CiteSure is the only tool that checks claim support (GPTZero and scite also do).

## Commands

- `npm run dev` (Next.js dev server, port 3000)
- `npm run lint` (ESLint)
- `npm run typecheck` (`next typegen && tsc --noEmit`)
- `npm test` (Vitest; pinned to 3.x, see DECISIONS.md)
- `npm run test:e2e` (Playwright; starts the dev server, Chromium)
- `npm run spike` (bench/spikes/s2-snippets.ts; needs network)
- `npm run evidence:sums` (hash `evidence/` after copying results in)
- `npm run verify` (hashes and every headline number; no keys, no network)
- `npm run stats` (write README.md from the template and `evidence/`)
- `npm run check:repo` (secrets, .env files, wording; also the pre-commit hook: `git config core.hooksPath .githooks`)

Node >= 20 (built on Node 24), npm. CI: `.github/workflows/ci.yml` runs check:repo, verify, lint, typecheck, unit and e2e on push and PR.

## End of milestone

Run the `milestone-gate` skill (`/milestone-gate`).
