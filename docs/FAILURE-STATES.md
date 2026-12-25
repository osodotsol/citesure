# Failure states and their tests

Each row is a failure from the plan and the tests that cover it. `tests/unit/failure-states.test.ts` fails if a row is missing or a test named here does not exist. Services are simulated in every test.

| ID | Failure | Tests |
| --- | --- | --- |
| F01 | Empty input | `tests/e2e/check.spec.ts`: “input blocks empty and over-limit drafts in the browser”; `tests/contract/privacy.test.ts`: “no-store, and the text is not repeated” |
| F02 | Too long | `tests/unit/parse.test.ts`: “caps references at 60 and raises F02”; `tests/unit/failure-states.test.ts`: “F02: a citation of reference 61 is flagged, never checked” |
| F03 | Unsupported file | Not built. `tests/unit/failure-states.test.ts`: “F03/F04: no page or route accepts a file” |
| F04 | Corrupted document | Not built. `tests/unit/failure-states.test.ts`: “F03/F04: no page or route accepts a file” |
| F05 | Missing reference list | `tests/unit/parse.test.ts`: “returns F05 for no reference list and for empty input”; `tests/e2e/check.spec.ts`: “F05 fallback lets the user paste a missing reference list” |
| F06 | Citation without entry | `tests/unit/parse.test.ts`: “flags duplicates, unreadable entries and orphan markers”; `tests/unit/session.test.ts`: “makes one check per sentence and reference, without repeats or orphans” |
| F07 | Malformed reference | `tests/unit/parse.test.ts`: “leaves the entry unreadable when the fallback fails or is absent”; `tests/unit/resolve.test.ts`: “returns not_checked for unreadable references” |
| F08 | Several possible matches | `tests/unit/resolve.test.ts`: “returns ambiguous for two close candidates”; `tests/e2e/live.spec.ts`: “retry, recheck and choose match rerun only the checks they affect” |
| F09 | Not found | `tests/unit/resolve.test.ts`: “returns not_found when every provider answers with no match”; `tests/unit/failure-states.test.ts`: “F09: not found says what was searched, and never calls the paper fake” |
| F10 | Metadata only | `tests/unit/assemble.test.ts`: “R3: metadata only cannot carry a judgment and offers no Retry (F10)”; `tests/e2e/check.spec.ts`: “fixture sample → results” |
| F11 | Paywalled | `tests/unit/failure-states.test.ts`: “F11: a result from the abstract says the full text was not checked” |
| F12 | Insufficient content | `tests/unit/failure-states.test.ts`: “F12: a claim the text doesn't cover is not confirmed, never not supported” |
| F13 | Database timeout | `tests/contract/adapters.test.ts`: “times out and returns a retryable failure”; `tests/contract/adapters.test.ts`: “Crossref retries a timeout and succeeds”; `tests/unit/resolve.test.ts`: “blocks not_found when a required provider fails” |
| F14 | Rate limit | `tests/contract/adapters.test.ts`: “Crossref retries a 429 and honours Retry-After”; `tests/contract/gemini.test.ts`: “waits 2 s, then 4 s, before the third busy reply makes it move on” |
| F15 | AI provider unavailable | `tests/contract/gemini.test.ts`: “fails as F15 only after every model is still busy”; `tests/contract/runs.test.ts`: “turns a busy AI service into a retryable couldnt_check, never a verdict” |
| F16 | AI evaluation failure | `tests/unit/judge.test.ts`: “repairs once, asking only for the items that were missing or invalid”; `tests/unit/assemble.test.ts`: “AI failure %s becomes couldnt_check with Retry” |
| F17 | Partial processing | `tests/unit/run.test.ts`: “R5: a judge failure is couldnt_check and makes the run partial”; `tests/e2e/check.spec.ts`: “partial fixture shows the partial banner and Retry only when retryable” |
| F18 | Ungrounded quote | `tests/unit/assemble.test.ts`: “R1/R4: an unverified quote removes the verdict and is counted”; `tests/unit/failure-states.test.ts`: “F18: the card says the evidence couldn't be verified and shows no model quote” |
| F19 | Conflicting assessments | `tests/unit/session.test.ts`: “F19: marks a recheck that gives a different result, but not a retried failure”; `tests/e2e/live.spec.ts`: “retry, recheck and choose match rerun only the checks they affect” |
| F20 | Export failure | `tests/e2e/live.spec.ts`: “F20: a blocked download copies the report instead, and says when that fails too” |
| F21 | User cancellation | `tests/unit/session.test.ts`: “F21: cancel keeps finished cards and leaves the rest to resume”; `tests/e2e/live.spec.ts`: “cancel keeps finished cards and resume sends only the rest” |
| F22 | Unexpected server error | `tests/unit/run.test.ts`: “F22: one crash keeps the other results and ends with run_error”; `tests/unit/session.test.ts`: “F22: keeps results after run_error” |
| F23 | Stream dropped or time limit | `tests/e2e/live.spec.ts`: “a dropped connection continues once with the unfinished checks”; `tests/contract/pause.test.ts`: “pauses at 270 s and the browser finishes all 60 references by itself” |

## Gaps

- **F03 and F04 are not built.** Only pasted text is accepted. The test shows that no upload exists, not how a bad file would be handled.
- **F11 does not name a paywall.** The card says that only the abstract was available. We do not look up whether the paper is closed access.
- **F13 and F14 show no "Retrying" message.** Retries happen on the server, and the progress counter waits.
- **F15 has no message of its own.** The card says the AI check didn't finish and offers Retry, without saying that the AI service is busy.
