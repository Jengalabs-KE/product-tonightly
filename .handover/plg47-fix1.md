# Hand-over: plg47-fix1

Status: finished

Fixed the three majors in `.review/plg47-r1.md`. All changes are under `apps/mobile/src/features/plan/`.

| # | What I did | Test (fails before, passes after) |
| --- | --- | --- |
| 1 | `holdOffer` now refuses when the table is less than 2 hours after K7 (new reason `too_close`, with its own words on the hold sheet). | `loop.test.ts`: the three worked-example plans (8:00pm table): 3:20pm yes, 5:50pm yes, 7:10pm no. |
| 2 | "Yes, we went" and "No, we didn't" both go to `nightWent` (`PUT /plans/:id/night/went`). A yes refreshes the plan. On open, `getNight` is read, so an answer given before keeps the card away. The desk stand-in is no longer used. | `loopScreens.test.tsx`: yes sends `{went:true}` and not a desk check-in; no sends `{went:false}` and the card stays gone after reopening. The fake plan API now answers the night routes. |
| 3 | "More options" has "What are we deciding?" (the place, the time, both) and up to 3 start times in the window. It sends `shape: pick_time` or `pick_both` with `slots`. Next stays off until one time is chosen. | `loopScreens.test.tsx`: both shapes, 4 taps on times, body has the shape and exactly 3 slots. |

Minors left as they were (not on changed lines): 4 to 15.

## Test output
`npx vitest run src/features/plan`: `Test Files  5 passed (5)`, `Tests  127 passed (127)`. With the fixes reverted, 4 of the new tests fail. `eslint src/features/plan`: clean. No typecheck errors in `features/plan`.

## Done when
- Each blocker and major has a fix and a test: met (table above).
- Tests pass, hand-over finished and pushed: met.
