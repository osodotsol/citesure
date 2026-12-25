# How <PROJECT> could be wrong

<THE_TWO_WAYS_IT_CAN_MISLEAD>

| Risk | What could happen | Guard | Test | What is left |
| --- | --- | --- | --- | --- |
| **The AI invents evidence** | <HARM> | <CHECK_IN_CODE> | [<TEST_FILE>](<TEST_FILE>) | <REMAINING_RISK> |
| **The wrong record is matched** | <HARM> | <MATCHING_RULE> | [<TEST_FILE>](<TEST_FILE>) | <REMAINING_RISK> |
| **There is too little evidence** | <HARM> | <HONEST_ANSWER> | [<TEST_FILE>](<TEST_FILE>) | <REMAINING_RISK> |
| **A service is down or busy** | <HARM> | <RETRY_AND_FALLBACK> | [<TEST_FILE>](<TEST_FILE>) | <REMAINING_RISK> |
| **Instructions hidden in the input** | <HARM> | <ISOLATION_AND_SCHEMA> | [<TEST_FILE>](<TEST_FILE>) | <REMAINING_RISK> |
| **<KNOWN_GAP>** | <HARM> | None | None | Open |

## What the user should do

<ADVICE_BEFORE_ACTING_ON_A_RESULT>
