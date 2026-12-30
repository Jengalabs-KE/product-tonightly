# pxsize-chk2: hand-over

Status: finished

Task: short check of the repair, round 2 of 2 (`352c11bdd`, the difference from `4afb7abb3`).

Model and effort I ran as: as the brief sets them (effort: high). The name is not written in this public file.

Founder said: nothing was typed in this session beyond the brief.

## Result

`.review/pxsize-r2.md`. 0 blockers, 1 major, 3 minors. May it land: **no**, not as it stands.

The major is finding 1 of round 1, much smaller now. On lines of about 48 to 52 KB a second `main` asks for the terms in time and the repair goes on (at 50: 14 of 15 against 1 of 15). The next opening asks. A wait of 4.5 seconds in place of 4 mends it (tried, 15 of 15 from 48 to 52). Findings 2 to 4 are closed.

## What changed

Two files: the report and this hand-over. No code. Every try was made in side copies, which are gone.

## Tests run

```
src/consumer/plan and the four files of the terms   Test Files  40 passed (40)   Tests  830 passed (830)
the three cases of the light copies, six runs       Tests  1 failed | 2 passed (3), each, as they should
page wait back at 3 seconds                         Tests  2 failed | 34 passed (36), as they should
checking library taken by ui-web                    Tests  2 failed (2), as they should
no loading line                                     Tests  4 failed (4), as they should
no focus on the card                                Tests  2 failed | 2 passed (4), as they should
a link that waits 4 seconds                         Tests  42 passed (42): not noticed, see finding 3
terms files with the tried 4.5 seconds              Tests  78 passed (78), test numbers adjusted
size check                                          Budget kept; plan page 258.4 KB
```

Not run: the whole web suite, types, lint, the database tests. No workflow was started.

## Done when

| Line | Result |
|---|---|
| The report is pushed | yes, `.review/pxsize-r2.md` on this branch |
| No test runs any more | yes; the servers I started are stopped |

## Known limits

- The slow lines were made by the browser. No real phone.
- Round 1 saw 4 seconds as enough. I could not repeat that, and do not know why it differed.

## What is left

- The one number of finding 1, with the test line that names it. This was the last round, so whether that small change needs another look, or the work lands with an open row, is for the orchestrator.
- The branch name breaks the repository's naming rule (decision 146). It was assigned, and I pushed only there.
