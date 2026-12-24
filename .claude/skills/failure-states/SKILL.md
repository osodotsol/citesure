---
name: failure-states
description: Use when writing error handling, streaming, cancel, resume, retry or session/check state logic (app/api/runs, browser session state, lib/rules transitions). Holds session states, check states, invalid transitions, the F01–F23 failure table and the run event stream, copied verbatim from internal/PLAN.md.
---

# Failure states

Source: `internal/PLAN.md` → System model; Architecture → API contracts. Copied verbatim (the check-state diagram is the export's text form), with the M0 plan corrections (logged in `docs/DECISIONS.md`).
Every check must end in a terminal state (done, couldnt_check, cancelled). Each F-row needs a test by M5.
Retry is shown only when `error.retryable` is true (`canRetry` in `lib/rules/attention.ts`); cannot_assess with no error (F10) shows no Retry.

## System model

The system has two state machines: the session (one per pasted draft) and the check (one per citation-reference pair). Every failure has a defined state, message and recovery, so a partial result is always shown instead of a fabricated complete one.

### Session states

| State | Entered when | Can go to |
| --- | --- | --- |
| input | Workspace opens, or user goes back | parsing (Read my references) |
| parsing | Text submitted to `/api/parse` | review; input (on F01–F05) |
| review | Parse returns | running (Check N citations); input |
| running | Run stream opens | complete; partial; cancelled |
| complete | Every check is Done | running (recheck one); exported |
| partial | Run ended with some checks in Couldn’t check | running (Retry those); exported |
| cancelled | User pressed Cancel | running (Resume remaining); exported |
| exported | Report downloaded or copied | any earlier results state |

Clearing the session returns to input and wipes all browser state.

### Check states

*Diagram: Every check ends as Done, Couldn't check or Cancelled (lifecycle of one citation check · 8 states)*

Retry\
Queued · Waiting for a free slot · Runs 3 at a time\
Resolving the paper · Ambiguous: user picks one · Not found: goes to Done\
Getting evidence · No usable text: to Done · Provider down: retry twice\
Judging support (AI) · Busy model: next model · Invalid answer: retry once\
Verifying quotes · Quote must be in the text · Unverified: downgrade (R4)\
Done · Three results + attention · Rules R1 to R9 applied\
Couldn't check · After retries fail at any · step; Retry re-queues\
Cancelled · From any step on Cancel · Finished cards are kept

A check reaches a support verdict only through Resolving (found), Getting evidence (text available) and Verifying quotes; any other path ends at Done with cannot\_assess, or at Couldn’t check.

**Invalid transitions (rejected by code and covered by tests):**

- Queued → Done with a support verdict (skips evidence).
- Resolving (not\_found, ambiguous, lookup\_failed) → Judging.
- Getting evidence (scope none or metadata\_only) → Judging.
- Judging → Done without Verifying quotes.
- Couldn’t check → any verdict other than via Retry → Queued.

### Failure states

| ID | Failure | Trigger | System behaviour | User sees | Recovery | Continues? | Auto-retry? | Never fabricated |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F01 | Empty input | Box empty or whitespace | Parse blocked | Paste your draft to begin | Paste | n/a | No | Anything |
| F02 | Too long | Over 60 references (the 60,000-character limit is blocked in the browser before parsing and raises no Issue) | Extra references not checked; the F02 Issue records the cap | We’ll check the first 60 references | Split the draft | Yes | No | Results for unchecked references |
| F03 | Unsupported file (.docx stretch only) | Not .docx, or over 5 MB | Rejected before upload | Only .docx up to 5 MB | Paste instead | n/a | No | File contents |
| F04 | Corrupted document | Text extraction fails | Rejected | We couldn’t read this file; paste the text | Paste | n/a | No | Partial text |
| F05 | Missing reference list | No list detected | Review shows fallback box | We couldn’t find a reference list; paste it or mark where it starts | User supplies | Yes | No | References |
| F06 | Citation without entry | Marker has no matching entry | Flagged; not checked | \[9\] has no matching reference | Fix the draft | Yes | No | A guessed match |
| F07 | Malformed reference | Code and AI can’t extract a title | Entry marked unreadable; its checks not\_checked | We couldn’t read this reference; edit it to check | Edit | Yes | No | Parsed fields |
| F08 | Several possible matches | Ambiguous rule | Up to 3 candidates shown | Two papers match; which did you mean? | Pick one | Yes | No | An automatic pick |
| F09 | Not found | R9: all providers answered, none matched | identity not\_found | No database we searched has this paper | Check the details | Yes | No | The word “fake” |
| F10 | Metadata only | Found, no abstract or snippets | support cannot\_assess | Found, but no readable text is available | Read it yourself | Yes | No | A support verdict |
| F11 | Paywalled | Closed access | Scope abstract\_only or metadata\_only | Full text is paywalled; checked against the abstract only | Read full text | Yes | No | Full-text claims |
| F12 | Insufficient content | Text doesn’t cover the claim | not\_confirmed with scope | The available text doesn’t cover this claim | Read full text | Yes | No | “Not supported” |
| F13 | Database timeout | No answer in 8 s | Next provider; provider marked failed | Retrying | Automatic, then Retry | Yes | Yes, twice | not\_found (R9) |
| F14 | Rate limit | HTTP 429 | Back off 2 s, then 4 s; then next provider or model | Busy, retrying | Automatic, then Retry | Yes | Yes | A result |
| F15 | AI provider unavailable | Every model in the chain fails | Checks → Couldn’t check | The AI service is busy; try again shortly | Retry | Yes | After the chain | A support verdict |
| F16 | AI evaluation failure | Invalid JSON or missing items | One repair attempt, then Couldn’t check | Couldn’t check this one | Retry | Yes | Once | A support verdict |
| F17 | Partial processing | Run ends with failed checks | Session partial | 5 of 31 couldn’t be checked | Retry those | Yes | No | Results for failed checks |
| F18 | Ungrounded quote | Quote not in its passage | R4 downgrade | Evidence couldn’t be verified | Recheck | Yes | No | Model text shown as source text |
| F19 | Conflicting assessments | Recheck gives a different label | Latest shown, marked changed | Result changed on recheck | Inspect evidence | Yes | No | An averaged label |
| F20 | Export failure | Download blocked | Copy to clipboard instead | Download blocked; copied instead | Paste it | Yes | No | A partial file shown as complete |
| F21 | User cancellation | Cancel pressed | Stream aborted; queued checks cancelled; finished kept | Stopped: 18 of 31 checked | Resume | Yes | No | Results for cancelled checks |
| F22 | Unexpected server error | Unhandled exception | `run_error` event; browser keeps results | Something broke on our side; results so far are kept | Retry | Partly | No | Anything |
| F23 | Stream dropped or 300 s limit | Connection ends early | Browser starts a new run with the remaining checks | Reconnecting | Automatic once | Yes | Once | Duplicate results |

Information kept in every failure: the user’s text in the browser, finished checks, and error codes (no text) in server logs.

<!-- from PLAN.md → Architecture → API contracts -->

### API contracts

| Route | Request | Response | Limits |
| --- | --- | --- | --- |
| `POST /api/parse` | `{ text }` | `ParseResult { references, citations, claims, issues, stats }` | 60,000 chars; under 10 s |
| `POST /api/runs` | `{ references, claims, checks: [{ id, claimId, referenceId, chosenCandidateId? }] }` | Stream of newline-delimited JSON events (below) | 80 checks; 300 s |

Run events: `run_started {runId, total}` · `check_progress {checkId, stage}` · `check_done {check}` · `run_done {summary}` · `run_error {code, message}`. A recheck is a run with one check (and an edited reference, if changed). The server runs 3 checks at a time and paces each provider separately.
