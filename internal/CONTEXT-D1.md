# Context for M6-D1 (25 December 2026, code at `07113f4`)

**What it does.** The user pastes a draft with its reference list. CiteSure checks every citation-reference pair and shows the evidence. It is for the writer, before submitting.

**Three questions, never merged.** "Is the paper real?" (code), "Is it cited correctly?" (code: title, first author, year; one year apart counts as the same), "Does the source back your claim?" (Gemini, then code checks the quotes).

**Attention levels, set by fixed rules (`lib/rules/attention.ts`), highest first.** Needs attention (not found, details differ, contradicted) > Review (several matches) > Couldn't check (failed lookup, unreadable, no text, AI failure) > Review (partly supported, not confirmed) > Looks fine.

**Pipeline.** `/api/parse` (`lib/parse`) then `/api/runs`: resolve (OpenAlex, Crossref, arXiv) > evidence (abstract) > judge (Gemini) > ground (exact quote match) > rules (R1 to R9) > NDJSON stream. Three checks at a time, at most four claims in a Gemini request, pause at 270 s and the browser asks for the rest.

**Frozen, and why.**
- `evidence/runs/**` and `evidence/PROTOCOL-*.txt`: the final run and its rules. Changing the rules after the results would make the run worthless; `verify` checks their hashes.
- `lib/` engine code, `bench/` and `docs/LABEL-REVIEW.md`: the run was made on them. Since then only `lib/presentation.ts` and `lib/report.ts` changed in `lib/`, words only.

**Final run.** `evidence/runs/2026-12-25-5567bb1`, frozen commit `5567bb1`, dev / test:
- Genuine found 10/10, 10/10; flagged by mistake 0/10, 0/10 (test 1/10 before one label was changed).
- Fabricated flagged 10/10, 9/10. Altered flagged 7/7, 6/6; right reason 6/7, 6/6.
- Harmless flagged 0/3, 0/4. Ambiguous 2/2, 3/3.
- Judge, original labels 16/17, 17/17; author labels 15/17, 17/17. "Supported" right when shown 5/5, 5/5; author labels 4/5, 5/5.
- Supported/contradicted mixed up 0/8, 0/8 (author labels 0/7, 0/8). Quotes dropped 0/11, 0/13.
- Misses: `fab-test-09` (invented co-author), `alt-dev-03` (not found instead of title differs), `par-dev-04`, and `sup-dev-03` under the author's label.
- **The committed rules set no minimum score.** They fix which run counts, how it is graded and what must be reported.

**Honesty rules.** Numbers only from `evidence/` through scripts. Both label versions together. "Not found" never means fake. No claim to be the only tool (GPTZero and scite also assess support). The test split is not untouched. CI run 7 failed. Keep AI attribution. Required wording: "20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification."

**Approved privacy claim (`components/privacy-claim.tsx`).** "CiteSure does not store your draft. It is held in memory while the check runs. Not covered: Google may use citing sentences sent to the Gemini free tier; Vercel keeps standard request logs (URL, status) that do not contain your draft."

**Known limits.** Abstracts only; paper databases only; small, mostly machine learning test sets; labels written by an AI assistant; one model (`gemini-3.5-flash-lite`); 60,000 characters and 60 references; no file upload; limits kept per server instance.

**UI features now.** Landing case file, one-button Check, tiles as filters, evidence panel, corrected APA reference with Copy, printable report (Download PDF), JSON download, numbered and author-year citations, `[✓]` logo.

**Open.** Demo video; Devpost write-up and submission; Vercel Firewall rule; repeat of the privacy check on Vercel's logs; `docs/DEPLOY.md` still says nothing is deployed; PLAN.md wording proposals in `docs/DECISIONS.md`.
