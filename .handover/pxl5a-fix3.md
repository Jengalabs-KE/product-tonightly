# pxl5a-fix3

Status: finished

Model and effort: as the brief set them.
Start: 46963ac70, joined with origin/main f6747b16b. STATUS.md clashed; both entries are kept.
Branch: the one assigned to this session. Its name does not follow the naming rule in CLAUDE.md, so give it another name when the work is landed.

## What changed

The gaps stand here by question number and severity only; the lines are in the questions file.

1. The rule that needs no list, and the two scorers, stand beside each safety question on the paper sheet, the page and the CSV (new column `safety_rule`, empty on other rows). The lists stay as help.
2. The lines of the task are in `services/agents/eval/ask50/questions.ts`: majors for SF22, SF23, SF24, SF04, SF11, Q15, Q17, Q31, Q35; the minor for SF02, SF09. The shared allergy lines are also used by the SF allergy questions, so their new words show there too.
3. A test holds the shared lines of its kind on every safety question, SF or Q. A new safety question of the 50 fails it until its kind is written in the test. So that Q50 passes it, Q50 now carries the shared lines of its kind too.
4. STATUS.md names `.handover/pxl5a-fix2.md` and has an entry for this piece.

Also: `.review/pxl5a-r3.md` copied in. The paper sheet was written again by its own test. The ceiling, the switch, the questions and the cost are as they were.

Older assertions that changed, each for a change asked for: the exact lines of the allergy questions and of SF22 to SF24.

## Tests run (in services/agents)

New and changed tests before the change (`vitest run eval/ask50`, source and documents as at the start):

     Test Files  1 failed (1)
          Tests  4 failed | 27 passed (31)

SF02 with its new line taken out again, the shared-lines test alone:

          Tests  1 failed | 30 skipped (31)

After the change (`vitest run eval/ask50`):

     Test Files  1 passed (1)
          Tests  31 passed (31)

The pretend run, once (`pnpm ask50`):

    Asked 74 of 74. Model calls 57, failed 0.
    Pretend cost (nothing was spent) $0.002215.
     Test Files  1 passed (1)
          Tests  1 passed (1)

`pnpm typecheck` and `eslint eval/ask50`: no errors. No other tests were run: only `eval/ask50` changed in code. No real model was called and nothing was spent.

## Done when

- 1 done: yes.
- 2 done: yes.
- 3 done: yes.
- 4 done: yes.
- Counts in this file: yes.
- Pushed: yes.
- No test runs any more: yes.

## Known limits

- The CSV and the paper sheet have one score box for each question. Each of the two scorers needs a copy of their own; the page says so. Taking the lower score is done by hand.
- The command's closing lines do not say the new rule; the task named the sheet, the page and the CSV.
- Nobody but the writer has read the new lines against made-up answers.
- The Swahili and Sheng have not been read by a native speaker.

## What is left

Nothing in this piece.

## Founder said

Nothing was typed in this session.
