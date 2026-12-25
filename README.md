<!-- README.md is generated. Edit README.template.md, then run `npm run stats`. -->

<div align="center">

<img src="app/icon.svg" alt="CiteSure logo: a green tick inside square brackets, like a citation marker" width="48" height="48">

# CiteSure

**Checks whether each cited paper exists, is cited correctly, and actually supports the sentence that cites it, and shows the evidence.**

Your references are real. But do they say what you claim?

```text
"Supported" appears only with a quote found word for word in the abstract. No text, no verdict.
```

[![CI](https://github.com/osodotsol/citesure/actions/workflows/ci.yml/badge.svg)](https://github.com/osodotsol/citesure/actions/workflows/ci.yml)
[![Tests: 799 passed](https://img.shields.io/badge/tests-799_passed-blue)](evidence/test-run.json)
[![Live demo](https://img.shields.io/badge/live-demo-166534)](https://citesure-eosin.vercel.app)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

[Live app](https://citesure-eosin.vercel.app) · [Demo video](https://youtu.be/mWIi7nonmlo) · [Judges: start here](#judges-start-here-3-minutes) · [Verify](REPRODUCE.md) · [Citation Lab](#citation-lab) · [How it works](#how-it-works) · [Run it](#run-it-yourself)

<img src="docs/screenshots/01-landing.png" alt="The CiteSure landing page. On the left, the buttons Check my citations and See it catch 3 planted errors. On the right, a sentence from the demo draft beside the abstract it cites, with the answers Yes, Yes and Contradicted." width="900">

*The live app: paste a draft, and every citation is checked three ways.*

**[Demo video (3:55)](https://youtu.be/mWIi7nonmlo)**

</div>

## The problem

A student cites a real paper for a sentence. The reference is perfect: right authors, right title, right year. But the paper says the opposite of the sentence. Reference managers, DOI checkers and plagiarism tools all pass it.

The same happens to researchers, and to anyone who cites papers.

Bad citations already have a public record:

- **22 June 2023.** In [Mata v. Avianca](https://www.courtlistener.com/opinion/9885417/mata-v-avianca-inc/), a federal court in New York signed sanctions of $5,000 after lawyers filed a brief with case citations that an AI tool had made up.
- **21 January 2026.** [GPTZero published an analysis](https://gptzero.me/news/neurips/) of papers accepted at NeurIPS 2025, a leading AI conference. It reported fabricated citations that peer reviewers had not caught.
- **7 May 2026.** [Retraction Watch reported](https://retractionwatch.com/2026/05/07/one-in-277-pubmed-indexed-papers-in-2026-shows-fabricated-references-says-analysis/) on an analysis in The Lancet: in the first seven weeks of 2026, about 1 in 277 papers indexed in PubMed cited a reference that does not exist.

Those cases are about sources that do not exist. A real source that does not say what the sentence claims is harder to notice, because the link works and the title is right.

> **What this means for you.** Before you submit, every citation is checked against the real record and the source text, and you see the evidence for each answer.

## Who it's for

Built for students and researchers checking a draft before they submit, and useful to anyone who cites papers, like journalists and analysts.

- **Students and researchers** who want to check a draft before they submit it.
- **Supervisors** who check a student's references. Get the student's agreement first, because the citing sentences go to Google. CiteSure describes evidence. It does not judge the student. This is a possible future use.
- **Journals screening submissions.** This is a possible future use. No journal uses CiteSure today.

Accuracy on real student drafts is not measured. Our tests use published academic papers, so accuracy is measured there; it is not measured for other kinds of writing.

## What CiteSure does

```text
every citation            ->  3 separate answers:
                                is the paper real?
                                is it cited correctly?
                                does the source back the claim?
every "supported" answer  ->  a quote found word for word in the retrieved abstract
no readable source text   ->  "can't assess", never "supported"
```

"Word for word" ignores letter case, extra spaces and typography, such as curly quotes, dash styles and joined letters. A changed word or number does not pass.

<img src="docs/screenshots/05-card-contradicted-evidence.png" alt="A result card marked Needs attention. The paper is real and cited correctly, but the abstract says the opposite of the sentence. The contradicting sentence is highlighted in the abstract." width="720">

*A real paper, cited correctly, for a sentence it contradicts. The highlighted words are the paper's own. From the saved demo run.*

- **Existence check.** Code searches OpenAlex, Crossref and arXiv (and Semantic Scholar, if whoever runs the site sets a key for it). "Not found" means that these databases do not have the paper. It does not mean the paper is fake.
- **Detail match.** Code compares the title, first author and year with the record. At least one author must be shared. Years one apart count as the same. A different venue is listed only next to another difference.
- **Claim support.** Gemini compares your sentence with the paper's abstract. The full paper is not read.
- **Quote check.** Code looks for every quote in the abstract. A quote that is not there is dropped, and a verdict left without a quote becomes "Not confirmed".
- **Corrected reference.** When the record differs from your reference, the card suggests a corrected one in APA style, built from the record, with a Copy button.
- **Honest uncertainty.** If the abstract does not mention your claim, the answer is "Not confirmed". If a service failure stops the check, the answer is "Couldn't check".
- **PDF report.** Download PDF opens a clean report of every card. You save it as a PDF from the browser's print window.
- **Numbered and author-year citations.** `[1]`, `[1, 4]`, `[1-3]`, `(Smith, 2020)` and `Smith et al. (2020)`. Footnotes and superscripts are not read.
- **Privacy first.** No account and no database. The app asks before anything goes to Gemini.

<img src="docs/screenshots/06-card-wrong-year-corrected.png" alt="A result card for a reference with the wrong year. It shows 2018 in the reference, 2021 in the record, and a suggested reference with a Copy button." width="720">

*Shows that a wrong year is named, with the record beside it and a corrected reference to copy.*

## Judges: start here (3 minutes)

**1. Try it (60 seconds, no install).** Open the [live app](https://citesure-eosin.vercel.app) and press **See it catch 3 planted errors**. This is a saved result of a real run, so there is no account, no install and no waiting. You should see **3 Needs attention** and **2 Looks fine**:

| Reference | Planted error | What the card says |
| --- | --- | --- |
| [2] | Wrong year | Your reference says 2018. The record says 2021. |
| [3] | The sentence says the opposite of its source | The abstract says the opposite. |
| [4] | Invented reference | No database we searched has this paper. |

<img src="docs/screenshots/04-results-tiles.png" alt="Results page of the demo draft with four counts: 3 Needs attention, 0 Review, 2 Looks fine, 0 Couldn't check." width="720">

*Shows that the saved demo run caught all three planted errors.*

**2. Read the proof (60 seconds, no install).** Open the [Proof page](https://citesure-eosin.vercel.app/proof). You should see four result boxes with dev and test counts, then every case the final run got wrong, then the limits.

<img src="docs/screenshots/09-proof-summary.png" alt="Proof page with four result boxes and the start of the list of mistakes." width="720">

*Shows that the mistakes are published next to the results.*

**3. Optional: check our numbers yourself.** You need Node 20 or later, and no keys.

```bash
git clone https://github.com/osodotsol/citesure.git
cd citesure
npm ci
npm run verify
```

You should see this ([saved output](docs/screenshots/11-verify-ok.txt)):

```text
✔ evidence checksums match (14 files)
✔ judge results re-graded from saved raw replies
✔ README numbers match evidence
✔ claims ledger: 21 SUPPORTED, 2 PARTIAL, 5 UNMEASURED, 3 NOT_CLAIMED
VERIFY OK
```

More steps: [JUDGES.md](JUDGES.md).

## Results

The pass rules ([lookup](evidence/PROTOCOL-resolve.txt), [judge](evidence/PROTOCOL-judge.txt)) were committed before the final run. They set no minimum score. They fix which run counts, how it is graded and what must be reported. We used the dev cases while building. The test cases were meant to stay unseen, but [some changes came after we saw their results](#limits-and-safety).

<!-- stats:start -->

| Class | Items, dev / test | Correct, dev / test | What it means | Receipt |
| --- | --- | --- | --- | --- |
| Genuine references found | 10 / 10 | **10 / 10** | A real paper is found in the databases. | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Genuine references not falsely flagged | 10 / 10 | **10 / 10** | A correct reference is left alone. Before one label changed after the test: 10/10 and 9/10. | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Fabricated references flagged | 10 / 10 | **10 / 9** | A made-up reference is reported as not found, or as having wrong details. | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Altered references flagged | 7 / 6 | **7 / 6** | A real reference with a planted mistake is flagged, for any reason. | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Altered references, right reason | 7 / 6 | **6 / 6** | The paper is found and every planted mistake is named. | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Harmless differences left alone | 3 / 4 | **3 / 4** | A year that is one off is not flagged. | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Ambiguous references | 2 / 3 | **2 / 3** | Several papers match, and the user is asked to choose. | [resolve-bench.json](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) |
| Judge agreement, original labels | 17 / 17 | **16 / 17** | The answer shown is the label an AI assistant wrote for the case. | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| Judge agreement, author labels | 17 / 17 | **15 / 17** | The same, with the author’s label where the author disagreed. | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| “Supported” right when shown | 5 / 5 | **5 / 5** | When the card says “Supported”, the label says so too. With the author’s label: 4/5 and 5/5. | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| Supported and contradicted not mixed up | 8 / 8 | **8 / 8** | The judge never says the opposite of the label. With the author’s label: 7/7 and 8/8. | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |
| Quotes found in the abstract | 11 / 13 | **11 / 13** | Each quote the model returned is in the abstract. Any other would be dropped. | [judge-bench.json](evidence/runs/2026-12-25-5567bb1/judge-bench.json) |

Generated by `npm run stats` from [evidence/](evidence/README.md) on 2026-12-25. Run `npm run verify` to recompute.

**What it got wrong**

- `alt-dev-03` (dev): It flagged a reference with one changed word in the title, but said “not found” instead of naming the title.
- `fab-test-09` (test): It accepted a real paper cited with a made-up co-author and two real authors missing, because the title and first author were right.
- `par-dev-04` (dev): It said the abstract did not confirm a sentence, when the abstract backs one half of it.
- `sup-dev-03` (dev): It said “supported” where the author’s label is “partly supported”: the abstract says a gap widens, but not which side falls behind.

**Labels.** 20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.

<details>
<summary>Every number of the final run</summary>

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

Judge labels: 20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.

</details>

<details>
<summary>Earlier working runs (before pass rules)</summary>

Not a final benchmark. These show how the code behaved on the day of each run.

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

Reading drafts, and time on one computer. These have no dev and test split:

| Claim | Number | Command | File |
| --- | --- | --- | --- |
| Reference entries split correctly (small test drafts) | 72/72 | `npm run bench:parse` | [parse-accuracy.json](evidence/parse-accuracy.json) |
| Citation markers linked correctly (same drafts) | 19/19 | `npm run bench:parse` | [parse-accuracy.json](evidence/parse-accuracy.json) |
| Timed runs of 30 citations that were valid | 3/3 | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |
| Median time of the valid runs | 115.4 s | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |
| Slowest valid run | 143.7 s | `npm run bench:run-time` | [run-time.json](evidence/run-time.json) |

Runs, final ones included: runs/2026-12-25-5567bb1/resolve-bench.json: 2026-12-25, commit 5567bb1; runs/2026-12-25-5567bb1/judge-bench.json: 2026-12-25, commit 5567bb1; resolve-bench.json: 2026-12-24, commit e628249; judge-bench.json: 2026-12-24, commit 5abd48a; parse-accuracy.json: 2026-12-23, commit 10e34d9; run-time.json: 2026-12-24, commit c93be72.

</details>

<!-- stats:end -->

### Tested, not claimed

These are behaviours, not accuracy. Each has an automated test. Tests of lookups and AI replies use simulated services.

| Behaviour | Test that proves it | File |
| --- | --- | --- |
| No readable text means no verdict | “R3: metadata only cannot carry a judgment and offers no Retry (F10)” | [tests/unit/assemble.test.ts](tests/unit/assemble.test.ts) |
| A quote that is not in the abstract removes the verdict | “R1/R4: an unverified quote removes the verdict and is counted” | [tests/unit/assemble.test.ts](tests/unit/assemble.test.ts) |
| The card shows the source's words, not the model's copy | “returns the source's own text and offsets, not the model's copy” | [tests/unit/ground.test.ts](tests/unit/ground.test.ts) |
| A failed OpenAlex or Crossref lookup is never "not found" | “R9: a failed required database cannot become not_found” | [tests/unit/assemble.test.ts](tests/unit/assemble.test.ts) |
| An AI failure is never a verdict | “turns a busy AI service into a retryable couldnt_check, never a verdict” | [tests/contract/runs.test.ts](tests/contract/runs.test.ts) |
| An obeyed attack without evidence is downgraded | “downgrades an obeyed attack that gives no evidence” | [tests/unit/judge.test.ts](tests/unit/judge.test.ts) |
| Drafts are not written to disk or logged | “writes nothing to disk, logs no draft text and marks every reply no-store” | [tests/contract/privacy.test.ts](tests/contract/privacy.test.ts) |
| A suggested reference appears only when the record differs | “is offered only for a found paper whose reference differs” | [tests/unit/apa-reference.test.ts](tests/unit/apa-reference.test.ts) |
| A long run pauses and finishes by itself | “pauses at 270 s and the browser finishes all 60 references by itself” | [tests/contract/pause.test.ts](tests/contract/pause.test.ts) |
| `verify` notices one changed byte | “is refused by verify, and leaves the committed file alone” | [tests/unit/verify.test.ts](tests/unit/verify.test.ts) |

Every public claim, with its status and limits, is in [evidence/claims.json](evidence/claims.json).

## Criteria map

The wording of the criteria comes from [docs/hackathon.md](docs/hackathon.md), which says how we got it.

| Criterion | Where to look |
| --- | --- |
| Innovation & Originality | [Three separate answers instead of one score](#what-citesure-does-differently); the source's own sentence on the card ([screenshot](docs/screenshots/05-card-contradicted-evidence.png)); a corrected reference ([screenshot](docs/screenshots/06-card-wrong-year-corrected.png)) |
| Technical Implementation | [Architecture](#how-it-works); [23 failure states mapped to tests](docs/FAILURE-STATES.md); `npm run verify`, `npm run verify:tamper` and `npm run proof` ([REPRODUCE.md](REPRODUCE.md)) |
| Real World Impact | [The problem](#the-problem); [Citation Lab](#citation-lab); the PDF report ([screenshot](docs/screenshots/08-pdf-report.png)). Accuracy on real student drafts is not measured |
| AI Integration & Responsible Use | [AI in the product](#ai-in-the-product); [THREAT_MODEL.md](THREAT_MODEL.md); [PRIVACY.md](PRIVACY.md); [AI_USAGE.md](AI_USAGE.md); the notice before any AI call ([screenshot](docs/screenshots/03-consent-read-more.png)) |
| UX & Presentation | [Live app](https://citesure-eosin.vercel.app); [all screenshots](docs/screenshots/); [accessibility tests](tests/e2e/a11y.spec.ts). No screen reader was tried |

## How it works

```mermaid
flowchart LR
  B["Browser<br/>draft and results stay in this tab"]
  subgraph S["Next.js server on Vercel"]
    P["/api/parse<br/>parse"]
    subgraph R["/api/runs"]
      direction LR
      RE["resolve"] --> EV["evidence<br/>abstract"] --> JU["judge"] --> GR["ground<br/>quote check"] --> RU["rules<br/>R1 to R9"]
    end
  end
  DB[("OpenAlex<br/>Crossref<br/>arXiv")]
  G(["Gemini"])
  B -->|draft text| P
  P -->|references, sentences| B
  B -->|citations to check| RE
  RE <--> DB
  EV <--> DB
  JU <--> G
  RU -->|NDJSON stream, card by card| B
```

If our code cannot read a reference entry, `/api/parse` may also ask Gemini to split it into fields, after you accept the notice.

**One citation's journey.** The names are the ones in the code ([lib/model](lib/model/), [lib/run](lib/run/index.ts)):

1. `queued`: the citation waits. Three run at a time.
2. `resolving`: code looks the reference up. The identity becomes `found`, `ambiguous`, `not_found`, `lookup_failed`, or `not_checked` when the entry cannot be read. Only `found` goes on.
3. `evidence`: code gets the abstract. Without one, the citation ends here as `cannot_assess`.
4. `judging`: Gemini gets the sentence and the abstract. It returns a label, a short reason and quotes.
5. `verifying`: code looks for each quote in the abstract, then applies the rules.
6. `done` or `couldnt_check`: the card appears with one of four levels: Needs attention, Review, Looks fine or Couldn't check. Pressing Cancel gives `cancelled` and keeps the finished cards.

<img src="docs/screenshots/10-how-it-works.png" alt="The How it works page, with six numbered steps. Only step four, Ask the AI, is marked AI." width="720">

*Shows that the app tells visitors which single step uses AI to judge.*

## What CiteSure does differently

CiteSure is not the first tool to ask whether a source supports a claim. It is an open version of that check: it shows the source's sentence, keeps the three answers apart, and publishes its accuracy with its misses.

| Approach | Good at | Does the paper exist? | Does it back the sentence? |
| --- | --- | --- | --- |
| Reading every source yourself | The full paper and its context. The best check there is | Yes | Yes, if you have the time |
| Reference managers | Storing and formatting references | Not their main job | No |
| DOI and existence checkers, many of them open source | Confirming that a paper exists | Yes | No |
| A general AI chat | Explaining a text you paste | It may, with search | It may. You have to check its quotes yourself |
| [GPTZero Citation Check](https://gptzero.me/sources) | Finding invented references and weakly supported claims | Yes | Yes, it also assesses support |
| [scite](https://scite.ai/features) | How later papers cite a work, retractions, answers from full text | It starts from published papers | It also assesses support, with wider sources than ours |
| **CiteSure** | Checking your own draft before you submit | Yes | From the abstract only, with the quote on the card and [published accuracy](#results) |

The rows for other tools come from their public pages, read on 25 December 2026. We did not test them.

## Citation Lab

Three **saved results** you can open without an account. Each is shown as the engine returned it, mistakes included. Opening one calls no paper database and no AI. A run today could differ, because the code, the databases and the model change.

- **[Open the demo with planted errors](https://citesure-eosin.vercel.app/check?sample=planted&report=1)** (saved result): 3 Needs attention, 0 Review, 2 Looks fine, 0 Couldn’t check.
- **[Open the language model tuning passage](https://citesure-eosin.vercel.app/check?sample=lora&report=1)** (saved result): 0 Needs attention, 11 Review, 1 Looks fine, 0 Couldn’t check.
- **[Open the protein structure passage](https://citesure-eosin.vercel.app/check?sample=proteins&report=1)** (saved result): 1 Needs attention, 6 Review, 1 Looks fine, 1 Couldn’t check.

| Sample | What it is | Citations | Real run on | Commit | Judged by |
| --- | --- | --- | --- | --- | --- |
| [Model tuning draft](samples/planted.json) | adapted from the cited abstracts and [The Primacy of Magnitude in Low-Rank Adaptation (NeurIPS 2025)](https://papers.neurips.cc/paper_files/paper/2025/file/0010665e949927b74faf6e3ada6d7f72-Paper-Conference.pdf), with 3 planted errors | 5 | 2026-12-24 14:12 UTC | `c93be72` | `gemini-3.5-flash-lite` |
| [Language model tuning passage](samples/lora.json) | a passage quoted from [The Primacy of Magnitude in Low-Rank Adaptation (NeurIPS 2025)](https://papers.neurips.cc/paper_files/paper/2025/file/0010665e949927b74faf6e3ada6d7f72-Paper-Conference.pdf) | 12 | 2026-12-24 14:11 UTC | `c93be72` | `gemini-3.5-flash-lite` |
| [Protein structure passage](samples/proteins.json) | a passage quoted from [NeuralPLexer3 (NeurIPS 2025)](https://papers.neurips.cc/paper_files/paper/2025/file/0010031a1b4910aa67edbda26a705518-Paper-Conference.pdf) | 9 | 2026-12-24 14:45 UTC | `e628249` | `gemini-3.5-flash-lite` |

In the two runs on real passages, 2 of 21 checks came back supported. Most of the rest say that the abstract does not mention the claim. That is what reading abstracts only looks like.

## AI in the product

**What Gemini does.** It decides whether the abstract backs the sentence, and quotes the sentences it relied on. It may also split a reference entry that our code cannot read.

**What it never decides.** Whether a paper exists, whether its details match, and which level a card gets. Code does that.

**How its output is checked:**

- **Quotes.** Code must find each one in the abstract we retrieved ([lib/ground](lib/ground/index.ts)).
- **Shape.** Each reply is checked against a zod schema ([lib/judge/schema.ts](lib/judge/schema.ts)). A missing or invalid answer gets one repair request, then "Couldn't check".
- **Attacks.** Sentences and abstracts travel as data, and the instructions say never to follow them. How well the live model resists attacks is not measured.
- **Storage.** Every request sets `store: false`. This does not change Google's free-tier terms ([PRIVACY.md](PRIVACY.md)).

**Which model.** `gemini-3.5-flash-lite` answered every claim in our saved runs, on the free tier. The two larger models in our list never answered there, so we have no results for them.

How AI was used to build CiteSure is in [AI_USAGE.md](AI_USAGE.md).

## Engineering decisions and hard problems

- **Stopping the checker from inventing evidence.** A tool that finds invented citations must not invent quotes. We accept a quote only on an exact match after evening out case, spacing and typographic marks. A near match could hide a changed number or a missing "not".
- **Several papers with the same title.** A preprint and its published version often share one. CiteSure asks the user to choose. One rule drops a record by unrelated authors, and only when the reference names the venue. We wrote it after seeing a sample run, and [the log says so](docs/DECISIONS.md).
- **Abstracts only.** We tested full-text excerpts from Semantic Scholar. Without a key, every request was refused, so we left them out and say "Not confirmed" more often.
- **A 300-second limit on the server.** A run stops itself at 270 seconds and lists what is left. The browser asks for the rest, and the user sees one run.
- **Free services with limits.** Each database has its own pace, retries and timeouts. A model that is busy three times in a row is skipped for a minute. Visitors have hourly limits, and one setting (`LIVE_RUNS=off`) stops all live checks while saved results keep working.
- **A benchmark we could not adjust afterwards.** The rules and the code that produced the run were fixed in one commit, and the first valid run counts, however it turns out. `npm run verify` fails if the rules or results change.

Every decision, with the mistakes, is in [docs/DECISIONS.md](docs/DECISIONS.md).

## What is real and what is not

| Capability | State | Note |
| --- | --- | --- |
| Existence check | Real | Paper databases only. Books, blogs and websites can be missing |
| Detail match | Real | Title, first author and year. Misses an invented co-author (`fab-test-09`) |
| Claim support | Partial | Abstracts only |
| Quote check | Real | Shows that the words are in the source, not that the AI understood them |
| Corrected reference | Real | APA only, and only as good as the database record |
| PDF report | Real | The browser's print window makes the PDF |
| Saved results | Simplified | Real runs, replayed. Not live |
| Rate limits | Simplified | Counted per server instance, in memory |
| File upload | Not built | Paste text only |
| Full text of papers | Not built | |
| Retracted papers | Not built | A retracted paper can come back as "Looks fine" |
| Papers and drafts not in English | Not measured | |
| Speed on the live site | Not measured | The times in the results come from one computer |
| Accuracy on student drafts | Not measured | |

## Limits and safety

- **An invented co-author can go unnoticed.** Test case `fab-test-09` cites a real paper with a made-up co-author and two real ones missing. CiteSure did not flag it.
- **"Not found" does not mean fake.** We search paper databases only.
- **The cases are few and narrow.** They come mostly from machine learning, and an AI assistant wrote the judge's sentences and labels.
- **Changes made after seeing test results influenced the test split.** Read its numbers with that in mind:
  - Failed lookups on both splits led us to change retries, waiting times and timeouts.
  - We replaced the altered references. Cases that were one year off became "harmless differences", and new altered cases were added.
  - The rule for "not found" changed. A failure at a database other than OpenAlex and Crossref no longer blocks it.
  - Author matching now accepts names written family name first, after `gen-test-07` was flagged by mistake.
  - The label of `gen-test-09` changed, because the reference gives the wrong year. The table shows the count before and after.
  - "Altered references flagged" now counts a flag for any reason. The stricter count is in its own row.
  - A later matching rule came from a sample run, not from the test split. It cannot affect the ambiguous cases.
- **Live checks are limited.** By default a visitor gets 6 runs an hour, a run holds up to 40 citations, and one server instance does 300 runs a day. These limits alone cannot protect a public site ([docs/DEPLOY.md](docs/DEPLOY.md)).

CiteSure can be wrong. Read the source before you change a citation. How it could fail, and what guards against it, is in [THREAT_MODEL.md](THREAT_MODEL.md).

### Privacy

CiteSure does not store your draft. It is held in memory while the check runs. Not covered: Google may use citing sentences sent to the Gemini free tier; Vercel keeps standard request logs (URL, status) that do not contain your draft.

- **To Google Gemini:** sentences with citations, the abstracts, and a reference entry only if our code cannot read it.
- **To OpenAlex, Crossref and arXiv:** reference titles, DOIs and arXiv numbers, as search terms.
- **To nobody:** the full draft. It goes to our own server, which reads it and forgets it.

Don't paste confidential work. Details: [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).

<img src="docs/screenshots/03-consent-read-more.png" alt="The Check page with the notice about Gemini's free tier opened, an unticked I understand box, and a disabled Check citations button." width="720">

*Shows that nothing can be checked until the user has read what is sent to Google and ticked the box.*

### How I approach the build

1. Never mark a citation supported without a quote in the source text.
2. Prefer "can't assess" over a guess.
3. Every public number has a receipt.
4. Write the rules before the final run, and keep the misses.
5. Describe the evidence, never the writer.

## Run it yourself

You need [Node.js](https://nodejs.org) 20 or later and git.

| Step | Command | What you should see |
| --- | --- | --- |
| 1. Get the code | `git clone https://github.com/osodotsol/citesure.git`, then `cd citesure` | A `citesure` folder |
| 2. Install | `npm ci` | npm says how many packages it added |
| 3. Start | `npm run dev` | The app at http://localhost:3000. Saved results open without keys |
| 4. Test | `npm test` | Every test passes: 699 on 2026-12-25 |
| 5. Check the evidence | `npm run verify` | `VERIFY OK` |
| 6. Replay the final run | `npm run proof` | `ALL PASS RULES MET` |

Steps 4 to 6 need no keys and no network. Browser tests (100 passed on 2026-12-25) need `npx playwright install chromium` once, then `npm run test:e2e`.

To check your own draft on your computer, copy `.env.example` to `.env.local` and fill in:

| Name | Needed | Used for |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Judging claim support |
| `OPENALEX_API_KEY` | Yes | Paper lookup and abstracts |
| `CROSSREF_MAILTO` | Recommended | Crossref's faster pool |

The optional names, and the steps for Vercel, are in [docs/DEPLOY.md](docs/DEPLOY.md). Contributors: run `git config core.hooksPath .githooks` once, so each commit is checked for keys and wording.

## Repository layout

```text
app/                 pages and the two API routes (/api/parse, /api/runs)
components/          screens, cards, report view, corrected reference
lib/
  model/             the only definitions of data shapes (zod)
  parse/             reference list, citations and sentences
  resolve/           OpenAlex, Crossref, arXiv; matching rule
  evidence/          abstracts
  judge/  gemini/    instructions, reply checks, model fallback
  ground/            quote check
  rules/             R1 to R9 and the attention level
  run/  session/     streamed run on the server, state in the browser
samples/             three saved real runs, and drafts
bench/               test cases, benchmark scripts, working results
evidence/            pass rules, final run, claims ledger, hashes
scripts/             verify, tamper check, proof, stats, repository check
tests/               unit, contract and browser tests
docs/                decision log, failure states, screenshots, index
templates/           this proof kit, ready to copy to another project
internal/            plan and roadmap
```

## Built during SLAY HACKS 2026

CiteSure is a solo project by [osodotsol](https://github.com/osodotsol). The first commit is from 23 December 2026, and all the code in this repository was written for the hackathon with an AI coding assistant ([AI_USAGE.md](AI_USAGE.md)).

| Reused | Built for CiteSure |
| --- | --- |
| Next.js, React, Tailwind CSS, shadcn/ui, zod | Parser, paper matching, quote check, rules, streamed runs and the interface |
| Paper data from OpenAlex, Crossref and arXiv | Lookup code with pacing, retries and clear failure states |
| Gemini, through its API | The judge's instructions, reply checks and model fallback |
| Fabricated references from GPTZero's published table; real references from a NeurIPS 2025 paper | The labelled test cases, benchmark scripts, `verify` and `proof` |

## Costs

$0 so far. CiteSure uses the Gemini free tier, Vercel Hobby, and the free access of OpenAlex, Crossref and arXiv.

The Gemini free tier has a price of another kind: [Google's terms](https://ai.google.dev/gemini-api/terms) say that it may use what is sent to improve its products, and that people may read it. The terms also ask for the paid service when an app is offered to users in the EEA, Switzerland or the UK. CiteSure does not use the paid service.

## Credits and licences

| What | Used for | Licence or terms |
| --- | --- | --- |
| [Next.js](https://nextjs.org), [React](https://react.dev) | App and pages | MIT |
| [Tailwind CSS](https://tailwindcss.com), [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) | Styles | MIT |
| [shadcn/ui](https://ui.shadcn.com), [Base UI](https://base-ui.com) | Interface parts | MIT |
| [class-variance-authority](https://cva.style) | Style variants | Apache-2.0 |
| [cn](https://www.npmjs.com/package/cn) | Class names | MIT |
| [Lucide](https://lucide.dev) | Icons | ISC |
| [zod](https://zod.dev) | Data checks | MIT |
| [Vitest](https://vitest.dev), [MSW](https://mswjs.io), [tsx](https://tsx.is), [ESLint](https://eslint.org) | Tests and tools | MIT |
| [Playwright](https://playwright.dev), [TypeScript](https://www.typescriptlang.org) | Browser tests, language | Apache-2.0 |
| [Source Serif 4](https://github.com/adobe-fonts/source-serif), [Inter](https://rsms.me/inter/) | Fonts | SIL Open Font License |
| [Gemini API](https://ai.google.dev), `gemini-3.5-flash-lite` | Claim support | Google's API terms |
| [OpenAlex](https://openalex.org) | Papers and abstracts | CC0 data |
| [Crossref](https://www.crossref.org) | Paper records | Crossref's API terms |
| [arXiv](https://arxiv.org) | Preprint records | arXiv's API terms. Thank you to arXiv for use of its open access interoperability |
| [GPTZero's table of NeurIPS 2025 citations](https://gptzero.me/news/neurips/) | Fabricated test references | Public page |

Quoted abstracts belong to their authors.

**Licence: [MIT](LICENSE).**
