# For judges: CiteSure in 3 minutes

CiteSure asks three questions about each citation in a draft. Does the paper exist? Is it described correctly? Does its abstract support the sentence?

- **Live app:** TODO: add link
- **Video:** TODO: add link

## 1. Open the live app (30 seconds)

TODO: add link. You need no account.

## 2. Open the demo draft (1 minute)

On the Check page, choose **Demo draft (planted errors)**, then start the check from the review step. We put three mistakes in it on purpose:

| Mistake | What to look for |
| --- | --- |
| A real paper with the wrong year | Details differ |
| A real paper that says the opposite of the sentence | Contradicted, with the paper's own sentence |
| A paper that does not exist | Not found |

These are saved results of a real run, so they use no keys.

## 3. Open the Proof page (30 seconds)

It shows our test results, the cases CiteSure got wrong, what the numbers do not show and the known limits. The same numbers are under [Receipts in the README](README.md#receipts).

## 4. Check our numbers yourself (1 minute)

With Node 20 or later, in a copy of this repository:

```bash
npm ci
npm run verify
```

It needs no keys. It checks that the saved result files have not changed, recomputes each number and ends with `VERIFY OK` or `VERIFY FAILED`. [evidence/README.md](evidence/README.md) says what each file does not show.

## Before you score

- The judge reads abstracts, not full papers, so "not mentioned in the abstract" is a common answer.
- GPTZero Citation Check and scite also assess support. We don't claim to be the only one.
- The README lists [the main known limits](README.md#limits-and-safety), including a fabricated reference we missed.
