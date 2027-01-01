# pxl5a-chk4

Status: finished

Model and effort: as the brief set them.
Reviewed: 127a13f55 against 46963ac70 and origin/main 14a90f3ab. Report only.
Branch: the one assigned to this session. Its name does not follow the naming rule in CLAUDE.md.

## Result

May it land: yes. Blockers 0, majors 0, minors 4. The report is `.review/pxl5a-r4.md`, with ready rows.

## What changed

Only `.review/pxl5a-r4.md` and this file. No code.

## Tests run (in services/agents, on a throw-away copy)

    vitest run eval/ask50
     Test Files  1 passed (1)
          Tests  31 passed (31)

    the command, pretend reader
    Asked 74 of 74. Model calls 57, failed 0.
     Test Files  1 passed (1)
          Tests  1 passed (1)

    the new test file on the old code
          Tests  4 failed | 27 passed (31)

    the old test file on the new code
          Tests  2 failed | 27 passed (29)

24 broken copies: all red. An unbroken copy: 31 passed (31). The command against a server on this machine, 9 runs: 3 green and 6 red, as they should be. Type check and lint: no errors. No other tests were run: only `eval/ask50` changed in code.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.

## Known limits

- No real model or host. The Swahili and Sheng were not read by a native speaker.
- The 29 good answers were written and scored by one reader.
- The first try of the server runs used a wrong path to the test runner and tested nothing. The counts are from the second try.

## What is left

The four minor rows in the report. None holds the landing.

## Founder said

Nothing was typed in this session.
