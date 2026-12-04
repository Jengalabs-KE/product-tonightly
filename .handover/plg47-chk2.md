# Hand-over: plg47 chk2 (targeted check 2, mobile)

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/plg47-chk2-a1-pjgcz9 (from origin/oracle/plg47 at a7b963a9)
Report: `.review/plg47-c2.md`

## Result

Check 2: Fixed 0, Still open 1, Tests pass.

The round 2 major is still open. On a locked "Let Tilly pick" plan, Members now shows the link, the one-place message ("At <place>. Say if you're in.", no vote) and the share buttons, and sharing by link works. But two things the fix now puts on screen fail against the real API:
- "Add from crews / contacts" calls `addPlanMembers`, which runs `requireOpen` and returns 409 "This Plan is decided or closed" (`apps/api/src/modules/plans/routes.ts:327`).
- The keycode, shown in the notice and the message, is looked up only in draft, gathering and voting plans (`routes.ts:289-290`), so "Join with a code" fails.

The tests miss this because the fake API has no `addPlanMembers` and does not check status for a keycode join.

Minor notes (not part of the count): when no pitch is found, Members falls back to the invite message, which has vote wording. I found no normal path where this happens. A shape D plan in booking or booked hides the share block, although the link join still takes people in.

## Checks run

- install, build of the mobile app's dependencies: ok.
- `vitest run src/features/plan`: 133 of 133 pass.
- mobile typecheck: 0 errors.
- I read the new locked shape D test against the old code: it would fail there.
- API contract tests: not run (they need the database, which is on the server). The API findings come from reading the code.

## Founder said

(nothing)
