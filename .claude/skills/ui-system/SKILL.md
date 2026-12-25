---
name: ui-system
description: Use when building or changing UI (pages, workspace states, result cards, evidence panel, status chips, design tokens). Holds the visual direction, status language, screen specs for landing, workspace, proof and about, card anatomy and accessibility requirements, copied verbatim from internal/PLAN.md.
---

# UI system

Describes the interface as built on 25 December 2026. It started from `internal/PLAN.md` → Screens; Samuel's later prompts changed it, and `docs/DECISIONS.md` logs each change. Where the two differ, this file and the code win.
Never show a number unless it is read from `evidence/` (through `scripts/lib/stats.ts`), from `samples/`, or computed at run time. Render all external text as text, never HTML.

### Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing |
| `/check` | Workspace with four states on one page: Input → Review → Running → Results |
| `/proof` | Results of the final run, misses, limits, all numbers |
| `/how-it-works` | Steps, the three answers, what is sent where, Responsible AI, who built it |
| `/about` | Redirects to `/how-it-works` |

There is no `/r/[id]` page: nothing is stored, so there is nothing to share by link.

Header: How it works, Proof, GitHub, and a small "Check a draft" button. Footer: one line with the hackathon, the repository and the data sources. No small label above a page title.

## Copy

Plain sentences, no hype words, no em dashes. Copy must match the code:

- **Sources:** OpenAlex, Crossref and arXiv. Semantic Scholar is called only when `S2_API_KEY` is set. If a deployment sets it, name it on the footer, landing and How it works first.
- **"Is it cited correctly?"** compares title, first author and year (one year apart counts as the same). A different venue is listed only next to another difference, so never say that we check the venue.
- **We read abstracts only.** Never mention snippets or full text as something we read.

## Visual direction

- **One light theme:** white page, near-black text, one green accent for the primary button, links and focus rings. Tokens are in `app/globals.css`; no colour is written in a component. `tests/unit/contrast.test.ts` checks WCAG AA.
- **Type:** Source Serif 4 for headlines, big numbers and the source's own words; Inter for the rest. Body 16 px, line height 1.6.
- **Avoid:** gradients, glows, shadows, robot or sparkle imagery, chat bubbles, dark mode, rows of marketing cards.
- **Motion:** the landing case file, progress and disclosure arrows. Nothing moves with reduced motion.

## Status and answers

Every status is an icon plus words, never colour alone, a percentage or a traffic light.

| Attention level | Shown when | Look |
| --- | --- | --- |
| Needs attention | Paper not found; details differ; or the abstract contradicts the sentence | Amber, warning icon |
| Review | Support only partial, or not confirmed; or several papers match | Slate, eye icon |
| Looks fine | Found, details match, supported by a quote code found in the abstract | Green, check icon |
| Couldn't check | A service failed, or no usable source text | Grey, pause icon; Retry only when `error.retryable` is true |

The three answers have their own tone (`components/answer.tsx`):

| Tone | Icon | Answers |
| --- | --- | --- |
| Good | Green check | Yes, Supported |
| Problem | Amber warning | Not found, "[field] differs", Contradicted, Partly supported |
| Neutral | Grey dash | Nothing to compare, Can't assess, Not confirmed, matches to choose from, Not checked |

Words come from `lib/presentation.ts`, also in the exported report.

## Screens

**Landing.** H1 at 64 to 68 px on a desktop, top aligned with the case file. One line of subhead, two buttons, one number from the test cases of the final run, one line of context, all on the first screen. The case file replays one saved result; its words are in the page once. Below: "Three questions per citation" and the scope line.

**Check, input.** Example line with "Clear and paste your own", the box with its hint on citation formats, then in this order: notice, Read more (closed), "I understand", "Check citations" (disabled until ticked), helper. Then the saved results, which open at once. A draft without warnings goes straight to Running; one with warnings, or with nothing to check, stops at Review.

**Results.** Four tiles with counts that are also filters, plus All. Export report and Clear session. Cards, most urgent first.

**Card, top to bottom:**

1. Status chip and "Reference n · [n]", then the verdict line, larger and bold.
2. The user's sentence with the marker highlighted (once above the group when a sentence has several references).
3. Three answer rows: question left, answer right, explanation under it. The answer that came from the AI has an "AI judgment" tag.
4. Reference as written beside the record found. Only fields that differ are listed: "Year: 2018 → record says 2021".
5. Evidence, open at first only when the card needs attention and has a quote. Its footer says what was searched, who judged and what was not checked.
6. Recheck, Edit reference, Choose match (if ambiguous), Mark reviewed.

**Proof.** Final run only: four result cards, "What it got wrong", "Limits" (seven at most, with the exact label-review disclaimer), "Show all numbers" (closed), "Check it yourself". Never show one version of the judge's labels without the other.

**How it works.** Six numbered steps without boxes, only the fourth tagged AI; the possible answers; what is sent where, with the fixed privacy claim from `components/privacy-claim.tsx`; Responsible AI; who built it.

<!-- from PLAN.md → Requirements → Non-functional requirements -->

| Area | Requirement |
| --- | --- |
| Accessibility | WCAG 2.2 AA contrast; full keyboard use; status chips have text labels for screen readers |

<!-- from PLAN.md → AI design and Responsible AI -->

### Responsible AI commitments

1. **Never accuses.** Results describe evidence, never honesty. “Not found” means not found in the databases searched.
2. **Shows the source’s own words** with where they came from.
3. **States what wasn’t checked,** on every card.
4. **The person decides.** No automatic grading, reporting or sharing.
5. **Sends only sentences with citations to the AI,** and references our code can’t read. Never the whole draft.
6. **Publishes its accuracy,** including failures, from reproducible benchmarks.
7. **Resists manipulation:** injected instructions in a claim or a passage are tested and cannot create evidence, because evidence must exist in retrieved text.
