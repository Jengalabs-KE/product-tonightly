Status: started
Model and effort I ran as: opus (Opus 5.5), medium

What I did: An organiser alone can now always decide, book or invite later, on older and group-loop plans (engine + API). New route POST /plans/:planId/restore brings a called-off plan back (Undo and "Bring it back" use it). Web and phone plan pages show Undo for 10 seconds after calling off, then "Bring it back" for the organiser only, and tell a lone organiser what to do.

Files changed:
- packages/huddle-engine/src/lock.ts, packages/huddle-engine/src/index.ts, packages/huddle-engine/test/lock-alone.test.ts (new)
- packages/contracts/src/routes.ts, packages/contracts/src/plans.ts
- apps/api/src/modules/plans/close.ts, apps/api/src/modules/plans/lock.ts, apps/api/src/modules/plans/routes.ts
- apps/api/test/contract/plans-alone.test.ts (new), apps/api/test/contract/plans-restore.test.ts (new)
- apps/web/src/consumer/plan/Decided.tsx, PlanHome.tsx, words.ts, _tests/views.tsx, _tests/views.test.tsx, _tests/__snapshots__/views.test.tsx.snap
- apps/mobile/src/features/plan/logic/rules.ts, screens/PlanHome.tsx, __tests__/fakePlanApi.ts, __tests__/screens.test.tsx, __tests__/logic.test.ts
- No migration: the restore snapshot lives in plans.settings.called_off.

Wiring files touched: packages/contracts/src/routes.ts (route restorePlan), packages/contracts/src/plans.ts (RestorePlanResponse), packages/huddle-engine/src/index.ts (exports organiserAlone, canDecideNow).

## F19 dead ends found (reproduced on the old code: 7 of 13 tests in plans-alone.test.ts failed before the fix)
Older plans (what today's apps create), organiser alone:
1. No places: "Lock it now" said 409 quorum_not_met "Not enough people have voted yet" (wrong advice; no "add a place").
2. One place and no votes: lock refused (quorum_not_met).
3. Three places, votes on fewer than 3: lock refused (quorum_not_met).
4. Deadline passed with places: extended 30 minutes, nudged nobody, then locked "needs organiser confirm".
5. Deadline passed with no places: extended, then locked with no winner (status locked, nothing to book; only re-open).
6. Everyone else said out or left: same as 1 to 3.
7. Invite later after deciding: addPlanMembers refused on a decided plan (also on group-loop plans).
Group-loop plans, organiser alone: lock on the leader, "Just pick", adding a place and the K2 timer already worked (tests pass on the old code too); only dead end 7 applied.

## Fixes
- Engine: `organiserAlone` (nobody but the organiser in; an unanswered invite still counts as in). Alone with a place: lock early any time (reason `organiser_alone`); at the deadline lock at once, no extension, no confirm. Alone with no place: new action `wait_for_place`. Two or more people: rules unchanged.
- API older plans: lock refused alone with no place says "It's just you so far. Add a place, then lock it. Or invite friends to pitch and vote." At the deadline with no place the plan stays open and posts that line once (message kind `alone_no_place`). Past the deadline, a new place or vote does not lock by itself; the organiser taps Lock (or the timer). A joiner brings the normal quorum back.
- addPlanMembers: also on locked, booking and booked plans (like a late joiner by the link).

## Bring it back (rules followed as given; none changed)
- Cancel stores `settings.called_off = { from, bookingCancelled }` on both plan kinds. Restore clears it.
- Refused: not the organiser (403), guest or non-member (404), party (409 conflict), plan emptied by fork.ts (no organiser, 403), not cancelled / expired / happened (409 plan_closed), less than a minute before its start or later (409 plan_closed).
- Returns to the stage it was in. booking/booked comes back `locked` when the cancel ended the booking (`bookingStaysCancelled: true`, message line says so). An older plan's cancel never ended bookings; if one still stands it keeps booking/booked.
- Votes, pitches, members kept. Open plans: the cutoff is kept if it is at least 20 minutes ahead, otherwise one hour from now (never after the start), extension given back; timers rebuilt on the new version. Locked loop plans: K16 recomputed, night timers rebuilt. Nothing is due at once.
- Members told it was off are told it is back: `plan_reopened` (open) or `plan_locked` (decided), payload `restored: true`; system message kind `restored`; plan_changes row (what = 'lock').
- Undo uses the same route. Double tap: the row lock serialises; the second call gets 409 "already on".
- A plan cancelled before this change comes back to voting.

Tests run and result: (filled in below)

## Founder said
nothing
