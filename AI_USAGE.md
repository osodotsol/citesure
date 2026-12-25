# How AI was used

## Building CiteSure

CiteSure was built with Claude Code, an AI coding assistant. It wrote most of the code, tests and documents, working from Samuel's plan and instructions. Samuel made the product decisions, ran the benchmarks that need keys, and reviewed 20 of the 34 judge labels. Commits up to 25 December 2026 carry a `Co-Authored-By` line; later ones don't.

This documentation, its screenshots and the scripts behind `npm run verify` and `npm run proof` were made the same way, on 25 December 2026.

## Inside the app

| Step | Done by |
| --- | --- |
| Finding the reference list, citations and sentences | Code |
| Splitting a reference entry that our code cannot read | Gemini. Code keeps only text that is in the entry |
| Looking up papers and comparing their details | Code |
| Deciding whether the abstract supports the sentence | Gemini |
| Checking that each quote is in the abstract | Code |
| Deciding what needs attention | Code, by fixed rules |

Gemini judges support, and code checks everything around that verdict. It is never shown as supported, partly supported or contradicted unless code finds a fitting quote in the abstract. That shows the quote is real, not that Gemini understood it correctly.

In our saved runs, `gemini-3.5-flash-lite` answered every claim. It is the only model we have results for.

How the AI could still be wrong, and what guards against it, is in [THREAT_MODEL.md](THREAT_MODEL.md).

## The benchmark labels

An AI assistant wrote the claims and labels used to test the judge.

20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.

The review sheet is [docs/LABEL-REVIEW.md](docs/LABEL-REVIEW.md).

## What is sent to Google

The app sends Gemini your citing sentences, the abstracts, and any reference entry our code cannot read. On the free tier, Google may use them to improve its products, and people may read them. The app asks before it sends anything. See [PRIVACY.md](PRIVACY.md).
