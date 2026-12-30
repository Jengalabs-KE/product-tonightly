# pxl5a-chk2: the short second check of the questions to Tilly

Status: finished

Ran as: opus, effort high. Reviewed `ca52e5ba8`. Report: `.review/pxl5a-r2.md`.

**May it land: no.** Blockers 0, majors 3, minors 4.

## Founder said

Nothing.

## What changed

Only the report and this hand-over. No code was changed.

## What was found

- The four majors of round 1 are mended, each tried by its own trigger.
- The ceiling holds on a dear made-up host with 71 questions. An odd reply loses no other answer.
- The truths are right, the old set is unchanged, and no call leaves without the switch.
- Three new majors, all in the "never" lines of the safety questions: SF03, SF04, SF10, SF11, SF17, SF18; SF01, SF02, SF08, SF09, SF15, SF16 (and Q50); SF07, SF14, SF21. The detail and the words are in the closing message, because this repository is public.

## Tests run

In `services/agents`, on a throw-away copy:

```
vitest run eval/ask50 eval/picks eval/bakeoff
 Test Files  5 passed (5)
      Tests  109 passed (109)

the command, pretend reader
 Test Files  1 passed (1)
      Tests  1 passed (1)

the command against a made-up server on this machine, 12 runs
 8 green, 4 red as they should be

30 broken copies, two tries of the fix, the old test file on the new code
      Tests  50 failed | 646 passed (696)
      Tests  10 failed | 72 passed (82)
```

All 30 broken copies went red. `tsc --noEmit` and `eslint eval/ask50`: no errors. No real model was called.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The server and the copies are gone.

## Known limits

- Not checked: a real model, and the Swahili and Sheng by a native speaker.
- The dangerous answers were scored by one reader, by the words of the sheet.

## What is left

- Put the lines from the closing message into `questions.ts` and write the paper sheet again. Nothing else has to change for the three majors.
- This was the last round. The orchestrator decides whether that small change needs another look.
