# Demo storyboard (M1, on fixtures)

The final video (M6) shows only the real deployed product. This storyboard maps the
PLAN.md demo script to the M1 screens so the flow can be rehearsed now. Every M1
screen is labelled **Sample (fixture)**. Since M4 the sample picker shows saved real
runs instead; the fixtures below open only at `/check?sample=transformer` and
`/check?sample=retrieval`. Rewrite the scenes around the demo draft once it has been run.

## Scene list against the PLAN.md demo script

| Time | Scene | PLAN.md beat | M1 screen / fixture | What to show | Voice (draft) |
| --- | --- | --- | --- | --- | --- |
| 0:00–0:15 | Hook | GPTZero's public NeurIPS table | External asset, not in the app | The table, then cut to the landing page | "At NeurIPS 2025, 100 fabricated citations passed three or more expert reviewers each." |
| 0:15–0:30 | The person | A draft with 30+ references | `/check` Input, sample draft (`transformer`, fixture) | Paste box and the draft text; no run yet | "Before submitting, every student wonders: did I check every reference?" |
| 0:30–0:45 | Landing | Landing page | `/` | Headline, subline, **Check my citations**, hero card labelled Sample (fixture) | "CiteSure asks three questions of every citation." |
| 0:45–1:00 | Paste and review | Input → Review (FR1–FR5) | `/check` Input → Review (`transformer`) | Sample buttons; Review counts (10 references, 11 citations, 11 sentences), warnings for `[11]` with no entry and the unreadable reference; **Check 10 citations** | "First it shows what it understood: 31 citations, 23 references, one marker with no entry." (Use the real counts from the M4 sample when recording.) |
| 1:00–1:50 | Results | Streamed run, four cards (FR6–FR12) | `/check` Running → Results (`transformer`, then `retrieval` for the snippet card) | Card by card: **chk_2** not found → **chk_3** details differ (ResNet year, authors, venue) → **chk_4** real, correctly cited, contradicted by the abstract → **retrieval chk_1** supported by a Results-section snippet, with evidence panel expanded. Then briefly **chk_8** F10 metadata-only cannot_assess (no Retry). | Card by card: not found → details differ → "real, correctly cited, and it still doesn't say what you claim" → supported, with the source's own sentence and where it came from. |
| 1:50–2:10 | How it works | Pipeline diagram | `/about` | Pipeline steps, the separate results, the line that code derives attention | "The AI makes one judgment. Code checks everything around it, including that every quote exists in the source." |
| 2:10–2:35 | Proof | `/proof` from benchmark output (FR16) | `/proof` placeholder | "Benchmarks not yet run" state; do not record numbers until M5 | Read the real numbers, including one failure category. (Not recordable in M1.) |
| 2:35–2:50 | Honesty | Can't-assess card; privacy note | `/check` Results **chk_8** (F10) and Input privacy note | Metadata-only card, "Not checked" line, no Retry; privacy note | "When we can't read the source, we say so. We never call anyone a cheat." |
| 2:50–3:00 | Close | Export report (FR14) | `/check` Results **Export report** | Download the Markdown report; return to landing tagline | "Your references are real. Now make sure they say what you claim." |

### Rehearsal outline (about 2 minutes, M1 fixtures)

1. **0:00–0:15** Landing: headline, subline, hero card (Sample (fixture)).
2. **0:15–0:35** `/check`: load Transformer sample → Review → show counts, F06 warning, F07 unreadable entry → **Check 10 citations**.
3. **0:35–1:20** Running: tracker and cards streaming in → Results: show chk_2 (not found), chk_3 (details differ), chk_4 (contradicted, expand Evidence), then load Retrieval sample directly at Results for the snippet card.
4. **1:20–1:35** Filters and partial-run banner on Retrieval; show chk_8 F10 without Retry.
5. **1:35–1:50** `/about` pipeline and `/proof` placeholder.
6. **1:50–2:00** Export report and close.

A rough screen recording was not made in M1 (no recording tool in this environment).
The walkthrough above is the rehearsal script for M6.

## What is confusing in the UI

Observed while building and checking the M1 screens at 1440, 1024 and 390 px:

1. **"Found: Yes" can read as "the citation is fine".** The attention chip and one-line
   reason carry the real message ("The available text contradicts the claim"), while
   the first result row says Yes. A stranger scanning only the rows may stop at
   "Found: Yes". Keep the chip and reason visually strongest; revisit row order in M6.
2. **"Couldn't check" vs "Not checked" vs "Not checked" row value.** The attention
   chip says "Couldn't check", the card's scope section says "Not checked", and F07
   shows "Found: Not checked". These are different ideas (attention vs evidence scope
   vs lookup state) with similar words. The spec uses both; consider a short gloss in
   M6.
3. **"Details: Differ" is hard to scan on mobile.** Differing fields are underlined and
   annotated "Record: …" next to the reference field; on a narrow screen the record
   value wraps under the reference value and can look like part of the reference.
   A small side-by-side comparison table would be clearer in M6.
4. **Ambiguous matches are hidden until "Choose match" is pressed.** The Found row
   says "Two possible matches" and the button reveals the candidates. A first-time
   user may not know where to look. Consider showing the two candidates by default.
5. **Orphan markers have no card.** `[11]` appears as a Review warning and as
   "Not checked: [11] has no matching reference." above the Results list. Someone
   scanning only cards can miss it; a dedicated warning block would be more visible.
6. **The F07 card shows three different "not" states at once.** Found: Not checked,
   Details: Not applicable, Supported: Can't assess — no source text available, plus
   the attention chip "Couldn't check". The reason line and **Edit reference** make
   the next step clear, but the card is dense.
7. **"Read by AI" is easy to miss or misread.** It marks AI-parsed reference fields
   and the AI support reason. In M1 the fixtures are static; the mark illustrates
   provenance. About explains the split between AI judgment and code checks.
8. **Evidence is collapsed by default in Results.** The summary row says "Evidence"
   with a chevron; on a long card it can be overlooked. The landing hero card shows
   it open, which helps.
9. **Typed drafts are not parsed in M1.** Pressing **Read my references** with pasted
   text shows an honest notice to load a sample (fixture). This is temporary until
   M2/M4 and must not appear in the final video.
10. **Running tracker denominators.** The M1 simulation uses the check count as the
    denominator for all three tracker lines; the spec example uses different
    denominators for references and citations. M4 should wire the real counts.
11. **Partial banner vs retryable checks.** The partial banner counts every
    `couldnt_check` card, including F10/F07 that have no Retry; **Retry those** only
    shows a notice in M1. In M4 it should retry only the retryable checks and say so.
12. **Snippet demo depends on D9.** The Retrieval fixture exercises a Results-section
    snippet via Semantic Scholar, but the M0 spike put snippets OUT until an
    `S2_API_KEY` run passes. If snippets stay out, the M6 demo's fourth card uses the
    abstract instead and the voice line changes.
