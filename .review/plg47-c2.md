Check: 2
Fixed: 0
Still open: 1
Tests: pass
1. [major] apps/mobile/src/features/plan/screens/Members.tsx:44, :176-180, :189-194 (with apps/api/src/modules/plans/routes.ts:323-328 and :289-291) still open: the link and the one-place message are fixed, but the add rows and the keycode now shown on a locked "Let Tilly pick" plan do not work. The API turns them down.

# plg47 targeted check 2 (mobile): Members on a locked shape D plan

Reviewer: Opus 5.5, effort high. A fresh session; I did not write this code.
Read: `git diff d1c67593..a7b963a9` (fix commit `fbd8979f`) and `.handover/plg47-fix3.md`, then the API routes the diff calls.

## What the fix gets right

- `Members.tsx:43-44`: a locked shape D plan (`isRsvp(plan) && status === "locked"`) now counts as open on Members. Cancelled or other locked plans still fall to `isOpen(status)`, which is false, so they show no share block. This is covered by the new "not Let Tilly pick" test.
- `Members.tsx:49-51` and `logic/simple.ts:62-65`: one helper, `rsvpShareMessage`, builds the message on both Members and New Plan step 3: "At <place>. Say if you're in.", then the link and the code, with no "vote". This is covered by the new locked shape D test.
- Sharing by link works end to end. `joinPlan` by link code finds the plan whatever its status, and lets a person join a locked loop plan (`routes.ts:291`, `:299`). So the WhatsApp share and "Share another way" are fixed.
- The new locked shape D test fails on the old code. On the old code `open` was `isOpen("locked")`, which is false, so there was no `invite-text`, and `find("invite-text")` (`findByTestId`) throws. The fix hand-over reports the same red run.

## Why the major is still open

The round 2 case asked for "no way to add anyone" to be fixed. The fix shows the add rows and the keycode, but two of the three ways in still fail against the real API:

1. **"Add from crews and recent plans" (and "See who" after contacts) fails.** `Members.tsx:92` calls `addPlanMembers`. The route runs `requireOpen(row)` (`routes.ts:327`, `read.ts:64-66`), and `isOpen` allows only `draft`, `gathering` and `voting` (`engine.ts:85-86`). On a locked shape D plan, the organiser picks friends and taps "Add 2". They get "This Plan is decided or closed. Changes are off." Nobody is added. The fix put this row on screen for exactly this plan, so it is a main action that always fails.
2. **The keycode fails.** The notice at `Members.tsx:176-180` says "Say the code K P T R W Z. They tap Plan, then Join with a code." The shared message ends "Or open Plansy and enter KPTRWZ." But `joinPlan` by keycode looks only in `status in ('draft', 'gathering', 'voting')` (`routes.ts:289-290`). A friend who enters the code gets "That code doesn't match an open Plan." Only the link works.
3. **Why the tests miss it.** The fake API in `__tests__/fakePlanApi.ts` has no `addPlanMembers` handler. Its keycode join (`:175-177`) does not check status. The new test only checks that the rows and the code are on screen; it never adds anyone or joins by code.

What would close it (for the fixer, not done here): either let `addPlanMembers` and the keycode lookup accept a locked loop plan, as the link join already does (`routes.ts:299`), with API contract tests; or hide the add rows and the keycode (and drop the code from the message) on a locked shape D plan, so people are sent to the link. Plan/12 row 44 and 1.1 say shape D takes late joiners, so the first is the closer match.

## The fix hand-over's known limits

- **Intro line changed** (`Members.tsx:153`): "Friends without the app can still say they're in from the link." It is right for shape D, and it is in scope. It holds for the link. With the keycode broken (point 2), the line itself is fine.
- **Fallback to the invite message** (`Members.tsx:45-51`) when no decided or active pitch is found. In normal use this should not happen. The API locks shape D on its one pitch at create (`routes.ts:562-570`, `loop.ts:245` sets `decided_pitch_id`). `withdrawPitch` needs an open plan, so the pitch cannot be withdrawn after the lock. `listPitches` lists the plan's pitches whatever the status. So it would only happen on odd paths, such as a place taken down or a failed pitch read. If it does happen, Members shares `inviteMessage`: "Say if you're in and vote: <link>". That is vote wording on a plan with no vote (minor, not a major).

## Other checks asked

- Locked plan that is not shape D: no share block and no add rows (test, and `isOpen` is false). Right.
- Cancelled shape D: `rsvpLocked` needs `status === "locked"`, so a cancelled one shows nothing. Right. Not tested directly; I read the code.
- Booking or booked shape D: the `rsvpLocked` check is only for `locked`. If a shape D plan moves on to `booking` or `booked`, Members hides the share block again, but `joinPlan` by link still takes late joiners in those states (`routes.ts:299`). This is outside the round 2 case, so it is a minor note only.

## Tests

All four checks the brief names ran in this session. None of them touch the real API, so a pass here does not clear the major.

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: ok.
- `pnpm --filter "@tonightly/mobile^..." build`: ok.
- `timeout 900 pnpm --filter @tonightly/mobile exec vitest run src/features/plan`: Test Files 5 passed (5), Tests 133 passed (133). This matches the fix hand-over.
- `timeout 900 pnpm --filter @tonightly/mobile typecheck`: 0 errors.
- I did not run the old code. I read the new locked shape D test against it: it would fail there (see above).
- I did not run the API contract tests. They need the database (Docker), which is on the server, and they are outside this check. The API findings come from reading `routes.ts`, `read.ts` and `engine.ts`.
