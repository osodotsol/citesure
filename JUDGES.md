# For judges: CiteSure in 3 minutes

CiteSure asks three questions about each citation in a draft. Is the paper real? Is it cited correctly? Does the source back the claim?

Built for students and researchers checking a draft before they submit, and useful to anyone who cites papers, like journalists and analysts.

- **Live app:** https://citesure-eosin.vercel.app (no account)
- **Demo video (3:55):** https://youtu.be/mWIi7nonmlo
- **Proof page:** https://citesure-eosin.vercel.app/proof
- **Code:** https://github.com/osodotsol/citesure

Steps 1 and 2 use a **saved result** of a real run. It opens at once and calls no paper database and no AI.

## 1. Open the demo (30 seconds)

Open the [live app](https://citesure-eosin.vercel.app) and press **See it catch 3 planted errors**.

**You should see:** a Results page with four counts: **3 Needs attention**, 0 Review, **2 Looks fine**, 0 Couldn't check. A box at the top names the three mistakes we put in on purpose.

![Results page of the demo draft: 3 Needs attention, 0 Review, 2 Looks fine, 0 Couldn't check](docs/screenshots/04-results-tiles.png)

*Shows that the saved run caught all three planted errors.*

## 2. Read three cards (60 seconds)

**Card [2], a real paper with the wrong year.** You should see "Your reference says 2018. The record says 2021." and a suggested reference with a **Copy** button.

![Card for reference 2: the year differs, with a suggested corrected reference](docs/screenshots/06-card-wrong-year-corrected.png)

*Shows that the mistake is named and a corrected reference is offered.*

**Card [3], a real paper that says the opposite.** You should see **Yes**, **Yes**, then **Contradicted**. Evidence is open, and the sentence from the abstract is highlighted: the gap *widens*, and the draft says it *narrows*. An existence check alone would pass this citation.

![Card for reference 3: real and cited correctly, but contradicted by the highlighted sentence of the abstract](docs/screenshots/05-card-contradicted-evidence.png)

*Shows the source's own words beside the claim.*

**Card [4], an invented paper.** You should see **Not found**, then "Nothing to compare" and "Can't assess: no text to read". The card never says "fake".

![Card for reference 4: not found, nothing to compare, can't assess](docs/screenshots/07-card-not-found.png)

*Shows that a missing paper gets no guess about its content.*

Press **Download PDF** if you want the same results as a report. Your browser's print window opens, and you can save the PDF there.

![The report view with every card on one page](docs/screenshots/08-pdf-report.png)

*Shows the report a writer can keep or send to a supervisor.*

## 3. Open the Proof page (30 seconds)

Open the [Proof page](https://citesure-eosin.vercel.app/proof), or press **Proof** at the top. There is nothing to install.

**You should see:** four result boxes with dev and test counts, then "What it got wrong" with every missed case, then the limits.

![Proof page with four result boxes and the start of the list of mistakes](docs/screenshots/09-proof-summary.png)

*Shows that the misses are published next to the results.*

The full table is under [Results in the README](README.md#results).

## 4. Optional: check our numbers yourself

You need Node 20 or later. You need no keys.

```bash
git clone https://github.com/osodotsol/citesure.git
cd citesure
npm ci
npm run verify
```

**You should see:** four lines that start with `✔`, then `VERIFY OK`. The same output is saved in [11-verify-ok.txt](docs/screenshots/11-verify-ok.txt).

Two more commands, if you have time:

| Command | What it does | You should see |
| --- | --- | --- |
| `npm run proof` | Replays the final run from its saved files, twelve classes, against the pass rules | `ALL PASS RULES MET` |
| `npm run verify:tamper` | Changes one byte in a temporary copy of a result and checks it | `VERIFY FAILED` with the file name, then `TAMPER CHECK OK` ([saved output](docs/screenshots/12-verify-failed-tamper.txt)) |

The pass rules set no minimum score. They fix which run counts, how it is graded and what must be reported.

## 5. Try your own text (optional)

Press **Check a draft**. The page opens with an example, or you can clear it and paste your own. Tick **I understand** and press **Check citations**.

**You should see:** cards that appear one by one. We have not measured how long this takes on the live site. On one computer, 30 citations took about two minutes. A visitor gets 6 runs an hour by default. If a service is busy, a card says "Couldn't check" and offers a retry.

Google may use the sentences you send, because we are on Gemini's free tier. Don't paste confidential work.

![The Check page with the notice about Gemini opened and the button disabled until the box is ticked](docs/screenshots/03-consent-read-more.png)

*Shows that nothing is checked before you agree.*

## Before you score

- The AI reads abstracts, not full papers, so "Not confirmed" is a common answer.
- GPTZero Citation Check and scite also assess support. We don't claim to be the only one.
- We missed a fabricated reference with an invented co-author (`fab-test-09`). It stays in the count.
- The test cases are few, and some code changed after we saw their results. The [limits](README.md#limits-and-safety) list each change.
- 20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.
- What is built, partly built and not built: [the table in the README](README.md#what-is-real-and-what-is-not).
- Where each criterion is covered: [docs/hackathon.md](docs/hackathon.md).
