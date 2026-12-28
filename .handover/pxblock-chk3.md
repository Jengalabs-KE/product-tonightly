# pxblock-chk3: blocking a person, short check of the small repair (round 3)

Status: finished
Ran as: the model and effort the brief sets (effort high), unchanged. No name here, as the brief asks. Branch: the one this session was given.

**Verdict: it may land.** 0 blockers, 0 majors, 1 minor. The report is `.review/pxblock-r3.md`.

## What changed
Only two files, the report and this hand-over. No code, no database step, no switch.

## Tests run
On the join with today's main, c894e238b (main moved during this check):

```
Web, whole run                           Test Files  228 passed (228)    Tests  2999 passed (2999)
Cost map (services/agents)               Test Files  2 passed (2)        Tests  61 passed (61)
API contract tests, part 1 of 3          Test Files  31 passed (31)      Tests  484 passed (484)
API contract tests, part 2 of 3          Test Files  30 passed (30)      Tests  438 passed (438)
API contract tests, part 3 of 3          Test Files  30 passed (30)      Tests  382 passed (382)
API, WhatsApp module                     Test Files  12 passed (12)      Tests  121 passed (121)
```

On 944551a24, which holds main 27ffd33b4, before main moved:

```
Phone app, whole, nothing beside it      Test Files  183 passed (183)    Tests  2819 passed | 2 skipped (2821)
Web, whole run                           Test Files  228 passed (228)    Tests  2999 passed (2999)
Web, first screens (part of its run)     67 measured, 0 over 300.0 KB
Cost map (services/agents)               Test Files  2 passed (2)        Tests  61 passed (61)
API, plans-late-close.test.ts            Test Files  1 passed (1)        Tests  37 passed (37)
API, pxblock-places.test.ts              Test Files  1 passed (1)        Tests  68 passed (68)
```

Also throw-away tests of the web's bill page on real API answers: 4 to record the answers, 16 on the page, all green in the end. The page tests were red at first, because they expected the payer's name, which main already hides across a block. The new tests were run without their repair: red in all 5 tries (counts in the report).

## Done when
- The report is pushed: yes.
- No test runs any more: yes. The local database is stopped.
- Major 1, both directions, bill before and after the block, each person on it: yes, closed.
- Minor 5: closed, but for one rare case on the web (finding 1).
- Each new test red without its repair: yes. The clock repair was read only, as it can't be made red on demand.
- The join with today's main, count lines: yes. Main moved in `apps/api`, so all API contract tests ran. The phone's whole run is from before the move; nothing it reads changed.
- The three step numbers are free: yes, on main and on the 828 branches with a commit since 21 December.

## Known limits
- No real phone and no real browser.
- Finding 1 was read in the code, not tried.
- Types and lint were not run.

## What is left
- The landing, by the orchestrator: rename the branch (decision 146), keep both sets of rows where `docs/OPEN-ITEMS.md` conflicts, look at the step numbers again, and add the one row at the end of the report to `docs/OPEN-ITEMS.md`.

## Founder said
Nothing.
