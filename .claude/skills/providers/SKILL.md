---
name: providers
description: Use when writing provider adapters (lib/resolve, lib/evidence, lib/judge model chain) or MSW recorded replies for OpenAlex, Crossref, Semantic Scholar, arXiv or Gemini. Holds the integrations table, pacing, timeout/retry/fallback rules (F13–F16), R9, what each provider returns and attribution duties.
---

# Providers

Source: `internal/PLAN.md` → Architecture (External integrations, API contracts, Environment variables); How it works; Verification model → Rules; System model → Failure states (F13–F16); Screens → About. Copied verbatim.

Adapter checklist: one adapter per provider in `lib/resolve/`; pace each provider separately; never let a provider error become `not_found` (R9); record real replies for MSW contract tests covering success, 404, 429, 503, timeout, malformed.

## What each provider is for

### External integrations (checked 23 Dec 2026)

| Service | Access | Limits and behaviour | Gives us | Risk and fallback |
| --- | --- | --- | --- | --- |
| [Gemini API](https://ai.google.dev/gemini/terms) | Free key (have) | Free tier: rate limits not published to us; 429 and 503 seen in our test. Free-tier inputs may be used by Google and read by human reviewers | Support judgment, messy-reference parsing | Fallback chain across Flash models; Couldn’t check |
| [OpenAlex](https://docs.openalex.org/how-to-use-the-api/rate-limits-and-authentication) | Free key required since 13 Feb 2026 | $1/day budget with a free key; max 100 requests/s | Search, metadata, abstracts (as a word index) | Next provider |
| [Crossref](https://crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/) | No key; email for the polite pool | Polite pool: 10 DOI lookups/s, 3 queries/s | DOI metadata; abstracts only sometimes | Next provider |
| [Semantic Scholar](https://api.semanticscholar.org) | No key (shared pool) or free key by request | Shared pool hit 429 in our test; snippet search returns \~500-word excerpts from title, abstract and body text ([client docs](https://semanticscholar.readthedocs.io/en/latest/usage.html)); data display requires attribution | Abstracts, open-access full-text snippets | Request a key today (OPEN); otherwise abstract-only |
| arXiv API | No key | Pace about 1 request per 3 s; 429 and timeouts seen in our test | Preprint metadata and abstracts | Last in the chain |

Full text is never assumed: metadata access is not full-text access, and paywalled papers are checked against their abstract at most.

## Lookup and evidence order

2. **Find each paper (code).** DOI or arXiv ID first; otherwise title search: OpenAlex, then Crossref, Semantic Scholar, arXiv. Score title, authors and year. Produces the identity and reference-accuracy results.
3. **Get the evidence (code).** The abstract (rebuilt from OpenAlex’s word index, or from Semantic Scholar or arXiv); plus, if the M0 spike passes, up to 3 full-text snippets from Semantic Scholar matching the claim, restricted to that paper. Records the evidence scope.
4. **Judge support (AI).** Gemini Flash gets the claim and numbered passages, and returns one of five support labels, a one-line reason, and the passage number and sentence it relied on. Four judgments per request; the next Flash model takes over if one is busy.
5. **Verify the quotes (code).** Each quoted sentence must appear in its passage after normalising spaces and punctuation. The card always displays the passage’s own text, never the model’s copy. Unverified evidence triggers the downgrade rules below.

## Pacing and concurrency

Run events: `run_started {runId, total}` · `check_progress {checkId, stage}` · `check_done {check}` · `run_done {summary}` · `run_error {code, message}`. A recheck is a run with one check (and an edited reference, if changed). The server runs 3 checks at a time and paces each provider separately.

## Environment variables

`GEMINI_API_KEY`, `GEMINI_MODELS` (optional fallback order), `OPENALEX_API_KEY`, `CROSSREF_MAILTO`, `S2_API_KEY` (optional). All server-only.

## R9 and R5

5. **R5** a database or AI failure → “couldn’t check”, retryable. Never converted into not\_found or not\_confirmed.
9. **R9** identity becomes not\_found only when every provider answered and none matched; if any provider failed, it is lookup\_failed.

## Failure rows (F13–F16)

| ID | Failure | Trigger | System behaviour | User sees | Recovery | Continues? | Auto-retry? | Never fabricated |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F13 | Database timeout | No answer in 8 s | Next provider; provider marked failed | Retrying | Automatic, then Retry | Yes | Yes, twice | not\_found (R9) |
| F14 | Rate limit | HTTP 429 | Back off 2 s, then 4 s; then next provider or model | Busy, retrying | Automatic, then Retry | Yes | Yes | A result |
| F15 | AI provider unavailable | Every model in the chain fails | Checks → Couldn’t check | The AI service is busy; try again shortly | Retry | Yes | After the chain | A support verdict |
| F16 | AI evaluation failure | Invalid JSON or missing items | One repair attempt, then Couldn’t check | Couldn’t check this one | Retry | Yes | Once | A support verdict |

## Attribution

The pipeline diagram, the three results explained, what is sent where, Responsible AI commitments, data sources and attribution (Semantic Scholar requires visible credit when its data is displayed).
- [ ] Third-party data credited (Semantic Scholar attribution, OpenAlex, Crossref, arXiv).
