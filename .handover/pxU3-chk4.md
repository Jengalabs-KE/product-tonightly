# pxU3-chk4

Status: finished

Model and effort: the model set in the brief (not named here), effort high.

## Result
May it land: **no**, not as it is. 0 blockers, 1 major, 3 minors. See `.review/pxU3-r4.md`.

- Last round's major is closed: the line with the names always stands above "named above".
- New major, one line to mend: under "Tomorrow", an event that starts between 0:00 and 5:00 on tomorrow's date is named "on other days" with tomorrow's date. The fix was tried and its tests pass.

## What changed
Only `.review/pxU3-r4.md` and this file. No code.

## Tests run
```
today-day.test.tsx, as it is                       Tests  103 passed (103)
with today, today-states and look-rules            Test Files  4 passed (4)   Tests  124 passed (124)
today-day.test.tsx, both source files as before    Tests  7 failed | 96 passed (103)
  only the sentence as before                      Tests  5 failed | 98 passed (103)
  only the line as before                          Tests  2 failed | 101 passed (103)
today-day.test.tsx, with the fix tried             Tests  103 passed (103)
the checker's sweep (not committed)                Test Files  4 passed (4)   Tests  6 passed (6)
consumer.test.ts, this branch                      Tests  1 failed | 204 passed (205)
consumer.test.ts, main                             Tests  1 failed | 203 passed (204)
typecheck of apps/web                              no errors
lint of the three changed files                    no errors
```
The one red test expects a date without its year. It is red on main too.

## Done when
- 1, the sentence under four buttons at three hours: done. It is so; one line beside it is not (major 1).
- 2, the day after each name: done. Right as a date; major 1 is where it contradicts the line.
- 3, nothing else changed, new tests red without their change: done, both yes.
- The report is pushed: yes, with this file.
- No test runs any more: yes.

## Known limits
- Drawn by the real component with made-up replies. No server, build or browser was run.
- The whole web suite was not repeated.
- The assigned branch does not follow the naming rule in `CLAUDE.md`. The session allows no other.

## What is left
- Mend major 1 with a test, or let the owner accept it with its row.
- Add the ready rows.

## Founder said
Nothing in this session.
