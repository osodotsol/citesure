# Security

CiteSure checks citations in unpublished drafts, so privacy is part of the product. This file says how keys and user data are handled. Source: `internal/PLAN.md` → Privacy and security.

## API keys

- Keys live only in server environment variables: `GEMINI_API_KEY`, `GEMINI_MODELS` (optional), `OPENALEX_API_KEY`, `CROSSREF_MAILTO`, `S2_API_KEY` (optional).
- Locally they go in `.env.local`, which is never committed (`.gitignore` excludes `.env*`).
- `.env.example` lists the variable names with empty values and is the only env file in git.
- Keys are never placed in code, logs, commits, the client bundle or any address a visitor sees. The one key in an address is OpenAlex's: our server sends it as the `api_key` parameter of its HTTPS requests to OpenAlex. A scan by hand of the built client files on 25 December 2026 found no key, key name or key header. No automated check does this yet.
- Gemini keys are sent in a request header, not a query string. Every Gemini request sets `store: false`, because the API stores requests by default.

## User data: what is processed, sent and stored

| Data | Processed where | Sent to | Stored by us |
| --- | --- | --- | --- |
| Full draft text | Browser; our server’s memory during `/api/parse` | No third party | No |
| Reference entries | Server | Paper databases as search queries; Gemini only for unreadable entries | No. The in-memory paper cache finds a title again by a salted hash of it |
| Citing sentences (claims) | Server | Gemini (judging); Semantic Scholar as a snippet search query, if snippets are enabled | No |
| Abstracts and snippets | Server | Gemini | Public paper data in an in-memory cache |
| Results | Browser | Nobody | Browser memory until the tab closes or Clear session |
| Logs | Server | Vercel’s logs | Error codes, counts, timings; no text |

(Based on `internal/PLAN.md` → Privacy and security → Data inventory.)

- No database, no accounts, no share links. Session results live in browser memory until the tab closes or **Clear session**.
- Gemini free tier: Google may use submitted content to improve its products and human reviewers may read it. The Check page says so, asks people not to paste confidential work, and sends nothing to Gemini until they accept. Both API routes enforce this: `/api/runs` rejects a request without it, and `/api/parse` then uses our own code only.
- The app says "CiteSure does not store your draft" because `tests/contract/privacy.test.ts` passes. It watches file writes, the console and every address during full runs on simulated service replies. It has not been repeated on Vercel yet.
- Titles from the reference list go to paper databases inside search addresses. Vercel's logs can list a function's outgoing requests, and its documentation does not say whether search terms are included.

## Other controls

- Every request is validated by the zod schemas in `lib/model`; `/api/parse` enforces the 60,000-character and 60-reference limits. `/api/runs` takes at most 80 checks and 500,000 characters.
- Rate limits are built and tested. Both API routes limit requests per visitor, and `/api/runs` also limits citations per run and runs per day (`lib/rate-limit.ts`). A refused request gets HTTP 429. `LIVE_RUNS=off` stops live checks completely.
- A visitor is a salted hash of their IP address, kept in memory only. The random salt is replaced and the counts are cleared at 00:00 UTC. Neither the address nor the hash is logged or stored by us.
- Each serverless instance counts separately and starts from zero, so a public site also needs a Vercel Firewall rule. That rule is not recorded as set up.
- `npm audit`, run by hand on 25 December 2026, reported nothing for the packages the app runs on. It reported 3 problems, 2 of them critical, in Vitest and two packages it uses. Those run only in tests and are not deployed. The fix needs a newer major version of Vitest, which did not run on our computer (see [docs/DECISIONS.md](docs/DECISIONS.md)). `npm audit` does not run in CI.
- User and provider text is never rendered as HTML (no `dangerouslySetInnerHTML`).
- The server never accepts evidence text or verdicts from the browser; it fetches and computes them itself.
- No analytics or third-party scripts on the page.

## Prompt injection

Claims and retrieved passages can contain instructions. Our stance:

- They travel to the model as JSON data fields, and the prompt says text in claims and passages is data, never instructions.
- The model's output must match a strict schema; anything else gets one repair attempt, then "couldn't check".
- Injected text cannot create evidence: every quote must be found by code in text we retrieved ourselves, and the card shows the source's own words, never the model's copy (rules R1, R4).
- Automated tests cover injection attempts in a claim, in a passage and in a reference entry, using simulated model replies. How well the live model resists them has not been measured.

## Reporting a problem

Open an issue or contact Samuel via GitHub: https://github.com/osodotsol. Please don't include real draft text or keys in a report.
