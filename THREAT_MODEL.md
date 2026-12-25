# How CiteSure could be wrong

A tool that checks citations can mislead in two ways: by missing a bad citation, or by flagging a good one. This page lists how each could happen, what guards against it, and what is left. The tests use simulated services unless we say otherwise.

| Risk | What could happen | Guard | Test | What is left |
| --- | --- | --- | --- | --- |
| **The AI invents evidence** | A verdict rests on a sentence the paper never wrote | Code must find every quote in the abstract. Otherwise it is dropped, and a verdict without a quote becomes "Not confirmed" | [ground.test.ts](tests/unit/ground.test.ts), [assemble.test.ts](tests/unit/assemble.test.ts) | None known for the quote itself |
| **The AI misreads real evidence** | A real quote, a wrong verdict | The quote is shown, so the reader can judge. The card marks the verdict as AI judgment | [Results](README.md#results), both label versions | Real. `par-dev-04` and `sup-dev-03` are examples |
| **The wrong paper is matched** | The sentence is compared with another paper's abstract | Fixed title, author and year thresholds. Close candidates are shown to the user to choose. An abstract found by title must have nearly the same title | [resolve.test.ts](tests/unit/resolve.test.ts), [evidence.test.ts](tests/unit/evidence.test.ts) | Two papers with the same title and a shared surname |
| **An invented detail is accepted** | A real paper with a made-up co-author passes | The first author must be right, and one author must be shared | `fab-test-09` in the [final run](evidence/runs/2026-12-25-5567bb1/resolve-bench.json) | Open. The co-author list is not compared in full |
| **A real paper is not found** | A good citation is flagged | The card says "No database we searched has this paper", never "fake". The user can edit the reference and check again | [failure-states.test.ts](tests/unit/failure-states.test.ts) | Books, blogs, websites and very new papers |
| **The abstract is too short** | It does not mention the claim, but the paper does | The answer is "Not confirmed", never "not supported". The results list and the report say that the full text was not checked | [failure-states.test.ts](tests/unit/failure-states.test.ts) | Common. Someone has to read the paper |
| **There is no abstract** | Nothing to compare | "Can't assess". No verdict is possible | [assemble.test.ts](tests/unit/assemble.test.ts), [invariants.test.ts](tests/unit/invariants.test.ts) | The user reads the source |
| **The paper was retracted** | A retracted paper looks fine | None | None | Open. Not built |
| **A paper database is down** | A missing answer is read as "not found" | "Not found" needs an answer from both OpenAlex and Crossref. Otherwise the card says the lookup failed and offers a retry | [resolve.test.ts](tests/unit/resolve.test.ts), [adapters.test.ts](tests/contract/adapters.test.ts) | If only arXiv is down, a paper that only arXiv has can be reported as not found |
| **Gemini is down or busy** | No verdict, or a rushed one | Waiting, retries, then the next model. After that "Couldn't check", never a verdict | [gemini.test.ts](tests/contract/gemini.test.ts), [runs.test.ts](tests/contract/runs.test.ts) | The check has to be repeated |
| **Rate limits** | Free services refuse us, or a visitor uses up our allowance | Pacing for each service. Limits per visitor, per run and per day. `LIVE_RUNS=off` stops live checks | [rate-limit.test.ts](tests/unit/rate-limit.test.ts), [adapters.test.ts](tests/contract/adapters.test.ts) | Limits are counted per server instance. A public site also needs a Vercel Firewall rule |
| **Instructions hidden in a draft or an abstract** | The model obeys the text and reports "supported" | Text travels as data. Replies must fit a schema and may only answer what was asked. Quotes must come from the abstract | [judge.test.ts](tests/unit/judge.test.ts) | An attack could still push the model to a wrong verdict that quotes a real sentence. The live model's resistance is not measured |
| **The parser misreads the draft** | A citation is linked to the wrong entry, or missed | Warnings for entries it cannot read and for citations without an entry. The user can edit references | [parse.test.ts](tests/unit/parse.test.ts) | Footnotes and superscripts are not read. An entry can be accepted with the whole text as its title |
| **A long run is cut off** | Results are lost | The run pauses at 270 seconds and the browser asks for the rest. Finished cards stay | [pause.test.ts](tests/contract/pause.test.ts) | None known |
| **Our own numbers are wrong** | The README promises too much | Every number is recomputed from saved rows. The rules were committed before the final run | [verify.test.ts](tests/unit/verify.test.ts), [proof.test.ts](tests/unit/proof.test.ts) | Few cases, and some code changed after test results were seen |

## What the user should do

CiteSure describes evidence. It does not decide whether a citation is right, and it never judges honesty. Read the source before you change a citation, and before you accuse anyone of anything.

Keys, logs and privacy are covered in [SECURITY.md](SECURITY.md) and [PRIVACY.md](PRIVACY.md). Each failure state and its test is in [docs/FAILURE-STATES.md](docs/FAILURE-STATES.md).
