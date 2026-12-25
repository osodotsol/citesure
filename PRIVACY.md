# Privacy

CiteSure does not store your draft. It is held in memory while the check runs. Not covered: Google may use citing sentences sent to the Gemini free tier; Vercel keeps standard request logs (URL, status) that do not contain your draft.

**Don't paste confidential work.**

## What goes where

| What | Goes to | Why | Kept there |
| --- | --- | --- | --- |
| Your full draft | Our server, on Vercel | To find the reference list and the citations | In memory while it is read. Not stored |
| Sentences with citations | Our server, then Google Gemini | To compare them with the abstract | By us: in memory during the run. By Google: see below |
| A reference entry our code cannot read | Google Gemini | To split it into title, authors and year | See below |
| Reference titles, DOIs and arXiv numbers | OpenAlex, Crossref and arXiv | To find the papers | By their own rules. We did not check how long |
| Abstracts of the papers | Our server, then Google Gemini | To judge the sentence | Public text. Our server may keep it in memory until it restarts |
| Your results | Your browser | To show them | Until you close the tab or press **Clear session** |
| Your IP address | Our server | To limit runs per visitor | Only as a salted hash in memory. The salt and the counts are replaced each day at 00:00 UTC |
| Codes, counts and timings of a run | Vercel's logs | To find faults | As long as Vercel keeps logs. They hold no draft text |

Semantic Scholar is contacted only if whoever runs the site sets `S2_API_KEY`.

Saved results send nothing to paper databases or to Gemini.

## You are asked first

**Check citations** stays off until you tick **I understand**. The server asks for the same consent: `/api/runs` refuses a request without it, and `/api/parse` then reads the draft with our own code only.

## Google's free tier

We use the unpaid Gemini API. [Google's terms](https://ai.google.dev/gemini-api/terms), read on 25 December 2026, say:

- Google uses what is sent, and the replies, to provide, improve and develop its products.
- Human reviewers may read it. Google says it first unlinks the data from the account and the key.
- Don't send sensitive, confidential or personal information.
- An app offered to users in the EEA, Switzerland or the UK may use only the paid service. **CiteSure uses the free one and does not block visitors from those places.** If you are there, open the saved results and don't run live checks.

The terms give no general time after which free-tier data is deleted. Each request sets `store: false`, so the API does not keep it for later retrieval. That does not change the points above.

## What we don't have

No accounts, no database, no cookies, no browser storage, no analytics, no third-party scripts, no share links.

## How this is checked

- [tests/contract/privacy.test.ts](tests/contract/privacy.test.ts) runs a draft through both routes with simulated services. It watches file writes, the console and every address that is called, also when services fail.
- [tests/unit/privacy.test.ts](tests/unit/privacy.test.ts) searches the source for browser storage, cookies, file writes and unexpected logging.
- [tests/unit/rate-limit.test.ts](tests/unit/rate-limit.test.ts) checks that the visitor limit holds a hash and never the address.

**Not checked:** the same test on Vercel itself. Vercel can list the addresses a function calls, and those contain reference titles.

How keys and requests are protected is in [SECURITY.md](SECURITY.md).
