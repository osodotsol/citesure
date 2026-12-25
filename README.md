<!-- README.md is generated. Edit README.template.md, then run `npm run stats`. -->

# CiteSure

[![CI](https://github.com/osodotsol/citesure/actions/workflows/ci.yml/badge.svg)](https://github.com/osodotsol/citesure/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

**CiteSure checks whether each paper you cite exists, whether you described it correctly, and whether its abstract supports your sentence.**

On 21 January 2026, [GPTZero published an analysis](https://gptzero.me/news/neurips/) of papers accepted at NeurIPS 2025, a leading AI conference. It found references to work that does not exist, and peer reviewers had not caught them.

In plain words: experts can miss a made-up reference. A real paper cited for something it never says is even easier to miss, because the link works and the title is right. CiteSure looks for both before you submit.

**Live app:** TODO: add live link · **Video:** TODO: add video link · [For judges](JUDGES.md) · [Evidence](evidence/README.md) · [Decision log](docs/DECISIONS.md) · [How AI was used](AI_USAGE.md) · [Security](SECURITY.md)

> ### Judges: start here (3 minutes)
>
> 1. Open the live app: TODO: add live link.
> 2. On the Check page, open the saved result **Planted errors demo**. It shows a real run on a draft with three mistakes we put in on purpose.
> 3. Open the Proof page. It shows the results of the [final run](evidence/runs/2026-12-25-5567bb1/), the cases CiteSure got wrong and its limits.
> 4. Run `npm ci`, then `npm run verify`. It needs no keys, recomputes the numbers below from the saved results and ends with `VERIFY OK`.
>
> More detail: [JUDGES.md](JUDGES.md)

## Receipts

The results are counts, such as 9/10, and the times are in seconds. They are recomputed from the saved results in [evidence/](evidence/README.md) and the labels in `bench/corpus` and `docs/LABEL-REVIEW.md`. We used the dev cases while building. The test cases were meant to stay unseen, but [some changes came after we saw their results](#limits-and-safety).

<!-- stats:start -->

Final runs, under [pass rules](evidence/README.md) committed first:

| Claim | Dev | Test | Command | File |
| --- | --- | --- | --- | --- |
| Genuine references found | 10/10 | 10/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Genuine flagged by mistake | 0/10 | 0/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Genuine flagged by mistake, before one label was changed after the test | 0/10 | 1/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Fabricated references flagged | 10/10 | 9/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Altered references flagged | 7/7 | 6/6 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Altered flagged for the right reason | 6/7 | 6/6 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Harmless differences flagged by mistake | 0/3 | 0/4 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Ambiguous references reported as ambiguous | 2/2 | 3/3 | `npm run bench:resolve` | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| AI judge gave the labelled answer | 16/17 | 17/17 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| The same, using the author’s label where the author disagreed | 15/17 | 17/17 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| The same, only labels the author agreed with | 8/9 | 10/10 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| “Supported” was right when shown | 5/5 | 5/5 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| “Supported” was right when shown, using the author’s label | 4/5 | 5/5 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| Supported and contradicted mixed up | 0/8 | 0/8 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| Supported and contradicted mixed up, using the author’s label | 0/7 | 0/8 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| Model quotes dropped because they are not in the abstract | 0/11 | 0/13 | `npm run bench:judge` | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |

Working runs, before pass rules were written. Not a final benchmark.

| Claim | Dev | Test | Command | File |
| --- | --- | --- | --- | --- |
| Genuine references found | 10/10 | 10/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Genuine flagged by mistake | 0/10 | 0/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Genuine flagged by mistake, before one label was changed after the test | 0/10 | 1/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Fabricated references flagged | 10/10 | 9/10 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Altered references flagged | 7/7 | 6/6 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Altered flagged for the right reason | 6/7 | 6/6 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Harmless differences flagged by mistake | 0/3 | 0/4 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| Ambiguous references reported as ambiguous | 2/2 | 3/3 | `npm run bench:resolve` | [resolve-bench.json](evidence/resolve-bench.json) |
| AI judge gave the labelled answer | 16/17 | 17/17 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| The same, using the author’s label where the author disagreed | 15/17 | 17/17 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| The same, only labels the author agreed with | 8/9 | 10/10 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| “Supported” was right when shown | 5/5 | 5/5 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| “Supported” was right when shown, using the author’s label | 4/5 | 5/5 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| Supported and contradicted mixed up | 0/8 | 0/8 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| Supported and contradicted mixed up, using the author’s label | 0/7 | 0/8 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |
| Model quotes dropped because they are not in the abstract | 0/11 | 0/13 | `npm run bench:judge` | [judge-bench.json](evidence/judge-bench.json) |

These have no dev and test split:

| Claim | Number | Command | File |
| --- | --- | --- | --- |
| Reference entries split correctly (small test drafts) | 72/72 | `npm run bench:parse` | [parse-accuracy.json](evidence/parse-accuracy.json) |
| Citation markers linked correctly (same drafts) | 19/19 | `npm run bench:parse` | [parse-accuracy.json](evidence/parse-accuracy.json) |
| Timed runs of 30 citations that were valid | 3/3 | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |
| Median time of the valid runs | 115.4 s | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |
| Slowest valid run | 143.7 s | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |

Judge labels: 20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.

Runs: runs/2026-12-25-5567bb1/resolve-bench.json: 2026-12-25, commit 5567bb1; runs/2026-12-25-5567bb1/judge-bench.json: 2026-12-25, commit 5567bb1; resolve-bench.json: 2026-12-24, commit e628249; judge-bench.json: 2026-12-24, commit 5abd48a; parse-accuracy.json: 2026-12-23, commit 10e34d9; run-time.json: 2026-12-24, commit c93be72.

<!-- stats:end -->

The commands that call paper databases or Gemini need keys. `npm run verify` checks the saved results without any.

## Saved samples

The samples in the app are saved results of real runs. Opening one replays the file and calls no service. A run today could differ, because the code, the paper databases and the model change.

| Sample | What it is | Citations | Real run on | Commit | Judged by |
| --- | --- | --- | --- | --- | --- |
| [Model tuning draft](samples/planted.json) | adapted from the cited abstracts and [The Primacy of Magnitude in Low-Rank Adaptation (NeurIPS 2025)](https://papers.neurips.cc/paper_files/paper/2025/file/0010665e949927b74faf6e3ada6d7f72-Paper-Conference.pdf), with 3 planted errors | 5 | 2026-12-24 14:12 UTC | `c93be72` | `gemini-3.5-flash-lite` |
| [Language model tuning passage](samples/lora.json) | a passage quoted from [The Primacy of Magnitude in Low-Rank Adaptation (NeurIPS 2025)](https://papers.neurips.cc/paper_files/paper/2025/file/0010665e949927b74faf6e3ada6d7f72-Paper-Conference.pdf) | 12 | 2026-12-24 14:11 UTC | `c93be72` | `gemini-3.5-flash-lite` |
| [Protein structure passage](samples/proteins.json) | a passage quoted from [NeuralPLexer3 (NeurIPS 2025)](https://papers.neurips.cc/paper_files/paper/2025/file/0010031a1b4910aa67edbda26a705518-Paper-Conference.pdf) | 9 | 2026-12-24 14:45 UTC | `e628249` | `gemini-3.5-flash-lite` |

## What CiteSure does differently

CiteSure is not the only tool that assesses support. [GPTZero Citation Check](https://gptzero.me/sources) and [scite](https://scite.ai/features) do too. CiteSure goes deeper on one question: does the source say this?

- **Three separate answers.** Paper found, details match, and claim supported are never merged into one score, because each problem needs a different fix.
- **The source's own words.** A verdict of supported, partly supported or contradicted needs a sentence that our code found in the abstract. If the AI quotes something that is not there, the quote is dropped.
- **It says what it could not check.** When the abstract does not mention a claim, the answer is "Not confirmed", never "not supported".
- **For the writer, before submitting.** It describes evidence and never judges honesty.
- **Results you can check.** The test cases, saved results and misses are in this repository.

## How it works

1. **Parse.** Code splits the reference list and links each citation to its sentence.
2. **Find.** Code looks up each reference in OpenAlex, Crossref and arXiv. It skips arXiv when the reference has an arXiv number that the other two already matched.
3. **Read.** Code fetches the abstract.
4. **Judge.** Gemini decides whether the abstract supports the sentence and quotes the sentences it relied on. This is the only verdict AI makes.
5. **Check the quotes.** Code looks for each quote in the abstract.
6. **Decide what needs attention.** Fixed rules in code set the level, never the AI.

If our code cannot read a reference entry, Gemini may also be asked to split it into title, authors and year.

## Run it yourself

You need Node 20 or later.

```bash
npm ci
npm run dev       # http://localhost:3000
npm test          # unit and contract tests, no keys or network
npm run verify    # check the evidence, no keys or network
```

The saved samples open without keys. To check your own draft, copy `.env.example` to `.env.local` and fill in `GEMINI_API_KEY` and `OPENALEX_API_KEY`. The other names are explained in [docs/DEPLOY.md](docs/DEPLOY.md), with the steps for Vercel.

Contributors: run `git config core.hooksPath .githooks` once, so each commit is checked for keys and wording.

## Limits and safety

- **The judge reads abstracts only.** Many claims rest on details that only the full paper contains. In our two saved runs on real passages (`samples/lora.json` and `samples/proteins.json`), 2 of 21 checks came back supported. Most of the rest say that the abstract does not mention the claim.
- **An invented co-author can go unnoticed.** Test case `fab-test-09` cites a real paper with a made-up co-author and two real ones missing. CiteSure did not flag it.
- **Blogs and websites show as not found.** We search paper databases only, so "not found" does not mean fake.
- **One model did all the judging.** Only `gemini-3.5-flash-lite` worked for us on the free tier. The two larger models in our list never answered, almost always because of rate limits, so we have no results for them.
- **The cases are few and narrow.** They come mostly from machine learning, and an AI assistant wrote the judge's claims and labels.
- **Changes made after seeing test results influenced the test split.** Read its numbers with that in mind:
  - Failed lookups on both splits led us to change retries, waiting times and timeouts.
  - We replaced the altered references. Cases that were one year off became "harmless differences", and new altered cases were added.
  - The rule for "not found" changed. A failure at a database other than OpenAlex and Crossref no longer blocks it.
  - Author matching now accepts names written family name first, after `gen-test-07` was flagged by mistake.
  - The label of `gen-test-09` changed, because the reference gives the wrong year. The table shows the count before and after.
  - "Altered references flagged" now counts a flag for any reason. The stricter count is in its own row.
  - A later matching rule came from a sample run, not from the test split. It drops papers with the same title by unrelated authors, and it cannot affect the ambiguous cases.

  The dated entries are in [docs/DECISIONS.md](docs/DECISIONS.md).
- **Google may use what you send.** On the free tier, Google may use your citing sentences to improve its products, and people may read them. The app asks before sending anything. Don't paste confidential work.
- **Live checks are limited.** By default a visitor gets 6 runs an hour, a run holds up to 40 citations, and one server instance does 300 runs a day. A longer draft uses several runs, and so do rechecks. Each serverless instance counts separately and forgets its counts when it restarts, so these limits alone cannot protect a public site. It also needs a Vercel Firewall rule, which is not set up yet ([docs/DEPLOY.md](docs/DEPLOY.md)).

CiteSure can be wrong. Read the source before you change a citation.

## Reused and built

| Reused | Built for CiteSure |
| --- | --- |
| Next.js, React, Tailwind CSS, shadcn/ui, zod | Parser, paper matching, quote checks, rules, streamed runs and the interface |
| Paper data from OpenAlex, Crossref and arXiv | Lookup code with pacing, retries and clear failure states |
| Gemini, used through its API | The judge's instructions, reply checks and model fallback |
| Fabricated references from GPTZero's published table; real references from a NeurIPS 2025 paper | The labelled test cases, benchmark scripts and `npm run verify` |

## Built during the hackathon

The first commit is from 23 December 2026, and all the code in this repository was written for SLAY HACKS 2026. The [decision log](docs/DECISIONS.md) records what changed and why, including mistakes.

## Engineering decisions

- **AI makes one judgment, and code checks it.** A model can invent a quote, so none is shown unless code finds it in the source.
- **A failed lookup is not "not found".** If OpenAlex or Crossref does not answer and nothing matched, the card says the check failed and offers a retry.
- **Quotes must match exactly** once spacing and punctuation are evened out. A near match could hide a changed number or a missing "not".
- **Long runs pause and continue.** The server stops before the host's time limit, and the browser asks for the remaining checks.
- **No database and no accounts.** Results stay in the browser's memory until you close the tab.

## Costs

Nothing so far. Every service we use is on its free tier.

## Licence

[MIT](LICENSE)
