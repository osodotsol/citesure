# For judges: <PROJECT> in <N> minutes

<ONE_SENTENCE_ON_WHAT_IT_DOES>

- **Live app:** <LIVE_URL>
- **Demo video:** <VIDEO_URL>
- **Code:** <REPO_URL>

<WHETHER_THESE_STEPS_USE_SAVED_OR_LIVE_RESULTS>

## 1. <FIRST_ACTION> (<SECONDS> seconds)

Open <LIVE_URL> and press **<BUTTON>**.

**You should see:** <EXPECTED_SCREEN>

![<WHAT_THE_IMAGE_SHOWS>](<IMAGE_PATH>)

*<WHAT_THE_IMAGE_PROVES>*

## 2. Check our numbers yourself (<SECONDS> seconds)

```bash
git clone <REPO_URL>
cd <PROJECT_SLUG>
npm ci
npm run verify
```

**You should see:** `VERIFY OK`.

| Command | What it does | You should see |
| --- | --- | --- |
| `npm run proof` | Replays the final run from its saved files | `ALL PASS RULES MET` |
| `npm run verify:tamper` | Changes one byte in a temporary copy | `VERIFY FAILED`, then `TAMPER CHECK OK` |

## Before you score

- <MOST_IMPORTANT_LIMIT>
- <KNOWN_MISS_WITH_CASE_ID>
- <WHO_REVIEWED_THE_LABELS_AND_WHO_DID_NOT>
- What is built, partly built and not built: <LINK>
