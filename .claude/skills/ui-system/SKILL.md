---
name: ui-system
description: Use when building or changing UI (pages, workspace states, result cards, evidence panel, status chips, design tokens). Holds the visual direction, status language, screen specs for landing, workspace, proof and about, card anatomy and accessibility requirements, copied verbatim from internal/PLAN.md.
---

# UI system

Source: `internal/PLAN.md` → Screens; User journey → Information architecture; Requirements → Non-functional; AI design → Responsible AI commitments. Copied verbatim, with the M0 plan corrections (logged in `docs/DECISIONS.md`).
Never show a number unless it is read from `bench/results/` or computed at run time. Render all external text as text, never HTML.

### Information architecture

| Route | Purpose |
| --- | --- |
| `/` | Landing: understand in 5 seconds, start in 10 |
| `/check` | Workspace with four states on one page: Input → Review → Running → Results |
| `/proof` | Benchmark results, method, limits, how to reproduce |
| `/about` | How it works, privacy, Responsible AI, data sources |

There is no `/r/[id]` page: nothing is stored, so there is nothing to share by link.

## Screens

The product should feel like a library tool, not a chatbot: quiet, legible, precise. Every status is a word plus an icon, never a percentage or a traffic light.

### Visual direction

- **Palette:** off-white “paper” background, near-black ink text, one deep-blue accent for actions and links. Dark mode derived from the same tokens.
- **Type:** a serif for headlines (Source Serif 4), Inter for interface text; body 16 px, line height 1.6; source quotes in the serif to read as “the paper’s words”.
- **Avoid:** gradients, glows, robot or sparkle imagery, chat bubbles, more than two calls to action, rows of marketing cards.
- **Components:** shadcn/ui on Tailwind; one card style, one table style, one status chip style.
- **Motion:** only the progress tracker and cards appearing; no decoration.

### Status language (replaces green/red verdicts)

| Attention level | Shown when | Look |
| --- | --- | --- |
| Needs attention | Paper not found; details don’t match; or the available text contradicts the claim | Amber outline, warning icon |
| Review | Support only partial, or not confirmed by the available text | Slate outline, eye icon |
| Looks fine | Found, details match, supported by verified evidence | Thin green outline, check icon, no fill |
| Couldn’t check | A service failed, or no usable source text | Grey dashed outline, pause icon; Retry only when `error.retryable` is true (F10 cannot_assess with no error shows no Retry) |

Inside each card, the three results are shown separately (see Verification model), each with its own word.

### 1. Landing (`/`)

| Block | Content |
| --- | --- |
| Header | Name; links: How it works, Proof, About |
| Headline | Your references are real. But do they say what you claim? |
| Subline | A real paper can still be cited for something it never says. Paste your draft: we find each source, check its details, and show whether its text backs your sentence, with the evidence. |
| Actions | **Check my citations** (primary); See a sample report (text link) |
| Hero visual | One real card from a sample: three result rows and an evidence quote |
| What we check | Three short lines: Found? Details match? Supported by the text we could read? |
| Proof strip | Numbers read live from the benchmark file; hidden until benchmarks have run |
| Limits line | Checks abstracts and open-access snippets, not paywalled full text. Never judges honesty. |
| Footer | SLAY HACKS 2026; open source; data from OpenAlex, Crossref, Semantic Scholar, arXiv |

### 2. Workspace (`/check`): Input

- Paste box: “Paste your draft, including the reference list.”
- Two sample buttons, each labelled **Sample**.
- Privacy note, exact wording finalised in M5: what is sent (citing sentences and reference entries) and to whom (Google’s Gemini API), and that nothing is stored by us.
- Over 60,000 characters: blocked in the browser before sending (no Issue). Over 60 references: allowed, the F02 Issue says “We’ll check the first 60 references”.
- Button: **Read my references** (runs parsing only).

### 3. Workspace: Review

- Counts: references, citations, sentences.
- Reference list with parsed title, authors, year; edit icon per entry.
- Warnings: markers with no entry; entries that couldn’t be read; duplicates.
- Button: **Check N citations**; secondary: Back to edit.

### 4. Workspace: Running

- Tracker: Finding papers (12/23) · Getting evidence (9/23) · Checking claims (14/31).
- Cards stream in below; Cancel keeps finished results.

### 5. Workspace: Results

- **Summary line:** 23 references: 19 found, 3 not found, 1 needs a choice. 31 citations: 4 need attention, 9 to review, 15 look fine, 3 couldn’t be checked.
- Filters by attention level and by result type.
- **Card anatomy:**
  - Attention chip and a one-line reason.
  - The user’s sentence with the marker highlighted.
  - Reference as written → the record found (title, authors, year, venue, link). Differing fields underlined, with what the record says.
  - Three rows: **Found:** yes / no / two possible matches · **Details:** match / differ (which) · **Supported:** label + evidence scope, e.g. “Not confirmed by the abstract — full text not available”.
  - **Evidence panel** (expand): the source’s own text with the relied-on sentence highlighted; where it came from (Abstract via OpenAlex; or snippet, section “Results”, via Semantic Scholar); retrieved time; open-source link.
  - **Not checked:** what evidence was unavailable.
  - Actions: Recheck · Edit reference · Choose match (if ambiguous) · Mark reviewed.
- Page actions: **Export report** (Markdown) · Clear session.

### 6. Proof (`/proof`)

Reads `bench/results/*.json` only: NeurIPS 2025 replay (caught, missed, false alarms on real references); claim-support accuracy per label with a confusion table; hard-case results with failures listed; run date, commit, model, the reproduce command; known limits.

### 7. About (`/about`)

The pipeline diagram, the three results explained, what is sent where, Responsible AI commitments, data sources and attribution (Semantic Scholar requires visible credit when its data is displayed).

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
5. **Sends the minimum** to third parties and stores nothing about the user’s document (Privacy and security).
6. **Publishes its accuracy,** including failures, from reproducible benchmarks.
7. **Resists manipulation:** injected instructions in a claim or a passage are tested and cannot create evidence, because evidence must exist in retrieved text.
