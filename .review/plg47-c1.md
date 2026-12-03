Check: plg47 targeted, after fix1 (head 55ffa127fb463117780deaec509dc8cba89a3bc2)
Reviewer: opus, high
Result: not clean (1 major still open: part of finding 2)

Scope: `git diff af006441a..HEAD`, which is one commit (55ffa12) with no merges from main. It changes 7 files under `apps/mobile/src/features/plan/` and adds `.handover/plg47-fix1.md`. I checked it against the three majors in `.review/plg47-r1.md`.

## Checks run on this Mac (worktree only, one at a time)

- `npx vitest run src/features/plan` (in `apps/mobile`): `Test Files  5 passed (5)`, `Tests  127 passed (127)`. That is 124 before plus 3 new tests. One existing test was rewritten.
- `npx eslint src/features/plan`: exit 0.
- `npx tsc --noEmit -p apps/mobile`: 7 errors, none in `features/plan`. They are the same 7 Mac-only errors in `features/takes` that round 1 found: `DidYouGo.tsx` and `didYouGo.ts` clash on the Mac's case-insensitive disk.
- I did not run "fails before". Doing that would mean changing files, and this check may change only its own file. I judged from the code instead. Each new test relies on something the fix added: the reason `too_close`, the testIDs `what-*` and `slot-*`, and the `/night/went` calls. So each would fail on af006441a.
- No database tests: the diff has no API or database code.

## Findings

| Finding | Severity | Fixed / still open / new | Evidence (file:line or test output) |
| --- | --- | --- | --- |
| r1-1: the hold was offered inside K6's 2 hours | major | Fixed | `logic/loop.ts:102`: `table - confirmBy < 2 * HOUR` now gives `too_close`. The hold sheet has its own words for it (`logic/copy.ts:257`, `screens/LoopSection.tsx:258`). The test at `__tests__/loop.test.ts:311` covers the worked example (8:00pm table): K7 at 3:20pm is a yes, 5:50pm is a yes and 7:10pm is a no. It passes. |
| r1-2a: the "Did you go?" answer was lost | major | Fixed | `screens/LoopSection.tsx:124-130`: both answers now go through `PUT /plans/:id/night/went`, and the desk stand-in is no longer used. On open, `getNight` is read (`:69`), so a past answer keeps the card away. That covers answers given in the takes flow too, which uses the same route. Tests: `loopScreens.test.tsx:430-454`. |
| r1-2b: after "Yes, we went" the plan never becomes `happened`, so the Take nudge and Same again never show | major | Still open | The real `nightWent` only writes `plan_night` (`apps/api/src/modules/night/routes.ts:67-74`). In the API, only a booking check-in sets `happened` (`apps/api/src/modules/bookings/self/routes.ts:359`). Both cards need `status === "happened"` (`logic/cards.ts:154-157`). The new fake API sets `p.status = "happened"` on a yes (`__tests__/fakePlanApi.ts:135`), but the real route does not. So the "A yes refreshes the plan" step (`LoopSection.tsx:128`) changes nothing in a release build. Round 1 named this result in finding 2. The fix hides it behind a fake that acts differently from the API. Fix: on the phone, show the Take nudge and Same again once `me.went === true` (from `getNight` or the answer just given), without waiting for `happened`. Or ask for an API change so a yes moves the plan to `happened`. Make the fake match the real route either way. |
| r1-3: shapes B and C could not be made | major | Fixed | `screens/OpenPlanForm.tsx:177-199` adds "What are we deciding?" (the place, the time, both) and up to 3 start times. It sends `shape: pick_time` or `pick_both` with `slots` (`:120`). Next stays off until one time is picked (`:93`, `:135`). The API takes these (`apps/api/src/modules/plans/routes.ts:518`, `setSlots` at `:586`: at most 3, all in the future). Test: `loopScreens.test.tsx:140`. It checks both shapes, refuses a 4th time and checks exactly 3 slots in the body. |
| new: a start time equal to the end of the window is offered | minor | New | `OpenPlanForm.tsx:89`: `m <= win[1]` lists the window's end as a start time (for example, "11pm" when the window ends at 11pm). Use `m < win[1]`. |
| new: the fake night route skips the API's rules | minor | New | `__tests__/fakePlanApi.ts:129-139` has no "decided" check (409) and no "started" check (409), unlike `night/routes.ts:21` and `:70`. Today's tests do not depend on this, but the fake should follow the real route (see r1-2b). |
| r1 minors 4 to 15 | minor / low | Still open, as the fix brief allowed | No changed line touches them. Finding 7 (`too_late` used for "too early") is next to the new `too_close` line. It was left as it was, which is fine. |

## Summary

Majors 1 and 3 are fixed and tested. Major 2 is half fixed. The answer is now recorded and the card stays away. But in a release build, a yes still never leads to the Take nudge or Same again, because the real route does not move the plan to `happened`. The test passes only because the fake does. One more fix round is needed for r1-2b.
