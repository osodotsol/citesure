<!-- README.md is generated. Edit README.template.md, then run `npm run stats`. -->

<div align="center">

<img src="<LOGO_PATH>" alt="<LOGO_DESCRIPTION>" width="72" height="72">

# <PROJECT>

**<PROMISE: one sentence that your tests can back>**

<TAGLINE>

[![CI](<CI_BADGE_URL>)](<CI_URL>)
{{tests-badge}}
[![Licence: <LICENCE>](https://img.shields.io/badge/licence-<LICENCE>-blue)](LICENSE)

[Live app](<LIVE_URL>) · [Demo video](<VIDEO_URL>) · [Judges: start here](#judges-start-here) · [Verify](REPRODUCE.md) · [How it works](#how-it-works) · [Run it](#run-it-yourself)

<img src="<HERO_IMAGE>" alt="<WHAT_THE_IMAGE_SHOWS>" width="900">

*<WHAT_THE_IMAGE_PROVES>*

</div>

## The problem

<SCENARIO: one person, one moment, one failure>

- **<DATE>.** [<PUBLIC_CASE>](<SOURCE_URL>): <WHAT_HAPPENED>

> **What this means for you.** <OUTCOME_FOR_THE_READER>

## What <PROJECT> does

```text
<INPUT>              ->  <OUTPUT>
<STRONG_ANSWER>      ->  <WHAT_MUST_BE_TRUE_FIRST>
<MISSING_EVIDENCE>   ->  <HONEST_ANSWER>
```

- **<FEATURE>.** <WHAT_IT_DOES_AND_WHERE_IT_STOPS>

## Judges: start here

1. **Try it.** Open <LIVE_URL> and press **<BUTTON>**. You should see <EXPECTED_SCREEN>.
2. **Verify it.** Run the commands below. You should see this output:

```bash
git clone <REPO_URL>
cd <PROJECT_SLUG>
npm ci
npm run verify
```

```text
{{capture-verify}}
```

3. **Read the proof.** The results are below, wrong cases included.

## Results

<WHAT_THE_PASS_RULES_FIX_AND_WHAT_THEY_DO_NOT>

<!-- stats:start -->
<!-- stats:end -->

### Tested, not claimed

| Behaviour | Test that proves it | File |
| --- | --- | --- |
| <BEHAVIOUR> | “<TEST_NAME>” | [<TEST_FILE>](<TEST_FILE>) |

## Criteria map

| Criterion | Where to look |
| --- | --- |
| <EXACT_CRITERION> | <FILES_SCREENS_EVIDENCE> |

## How it works

```mermaid
flowchart LR
  A["<CLIENT>"] --> B["<SERVER_STEP>"] --> C["<CHECK_IN_CODE>"]
  B <--> D(["<EXTERNAL_SERVICE>"])
```

1. `<STATE_NAME_IN_CODE>`: <WHAT_HAPPENS>

## What <PROJECT> does differently

| Approach | Good at | <QUESTION_1> | <QUESTION_2> |
| --- | --- | --- | --- |
| <OTHER_APPROACH> | <ITS_STRENGTH> | <ANSWER> | <ANSWER> |
| **<PROJECT>** | <YOUR_STRENGTH> | <ANSWER> | <ANSWER_WITH_LIMIT> |

<HOW_AND_WHEN_YOU_CHECKED_THE_OTHER_ROWS>

## Saved results

- [<SAMPLE_NAME>](<SAMPLE_URL>) (saved result): {{outcome-<SAMPLE_ID>}}.

{{samples-table}}

## AI in the product

**What it does.** <AI_ROLE>

**What it never decides.** <DECISIONS_LEFT_TO_CODE>

**How its output is checked.** <CHECKS>

**Which model.** `<MODEL_ID>`

## Engineering decisions and hard problems

- **<PROBLEM>.** <CHOICE_AND_REASON>

## What is real and what is not

| Capability | State | Note |
| --- | --- | --- |
| <CAPABILITY> | Real, Partial, Simplified, Not built or Not measured | <LIMIT> |

## Limits and safety

- **<KNOWN_MISS>.** <CASE_ID_AND_WHAT_WENT_WRONG>
- **<CHANGE_MADE_AFTER_SEEING_RESULTS>.** <EFFECT_ON_THE_NUMBERS>

### Privacy

<EXACT_PRIVACY_CLAIM>

- **To <SERVICE>:** <DATA_SENT>

### How I approach the build

1. <PRINCIPLE>

## Run it yourself

| Step | Command | What you should see |
| --- | --- | --- |
| Install | `npm ci` | npm says how many packages it added |
| Start | `npm run dev` | <START_SCREEN> |
| Test | `npm test` | Every test passes: {{tests-unit}} on {{tests-date}} |
| Check the evidence | `npm run verify` | `VERIFY OK` |
| Replay the final run | `npm run proof` | `ALL PASS RULES MET` |

| Name in `.env.local` | Needed | Used for |
| --- | --- | --- |
| `<ENV_NAME>` | <YES_OR_NO> | <PURPOSE> |

## Repository layout

```text
<FOLDER>/    <WHAT_IT_HOLDS>
```

## Built during <EVENT>

| Reused | Built for <PROJECT> |
| --- | --- |
| <LIBRARY_OR_DATA> | <OWN_WORK> |

## Costs

<COST_AND_TERMS_OF_FREE_TIERS>

## Credits and licences

| What | Used for | Licence or terms |
| --- | --- | --- |
| [<NAME>](<URL>) | <USE> | <LICENCE> |

**Licence: [<LICENCE>](LICENSE).**
