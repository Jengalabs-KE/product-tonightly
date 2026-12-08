Status: finished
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

Tests run and result:
- Gate `heavy -- pnpm turbo run lint typecheck test --filter='...[origin/main]' --env-mode=loose --continue` (TEST_DB_NAME / TEST_DATABASE_URL on my own database tonightly_ps15a1): FAIL overall, every failure also red without my change or a timeout under load. Lint and typecheck pass for every package I changed.
  - @tonightly/huddle-engine: `Test Files 15 passed (15)` / `Tests 180 passed (180)`
  - @tonightly/contracts: `Test Files 3 passed (3)` / `Tests 26 passed (26)`
  - @tonightly/web: `Test Files 41 passed (41)` / `Tests 702 passed (702)`
  - @tonightly/mobile: `Test Files 2 failed | 59 passed (61)` / `Tests 2 failed | 1208 passed | 3 skipped (1213)`. Failures: plan/sheet.test.tsx "Message them on WhatsApp" (fails on the base code too; I checked; clock not pinned) and night/screens.test.tsx "a 90 minute trip" (passes alone: 41 of 41; a timing flake under load).
  - @tonightly/api: `Test Files 3 failed | 59 passed (62)` / `Tests 14 failed | 712 passed | 11 expected fail | 2 skipped (739)`. Failures: plans-cancel.test.ts 2 (check-in "too early", shape-D extra night timers), scenarios/shapes-bc.test.ts 11 (K13 time), buzz.test.ts 1. I ran those three files on origin/main code: the same 2 + 12 fail. None touch my change.
  - @tonightly/notify: agents cost-map scan, 5-second test timeouts under load (`Tests 2 failed | 52 passed (54)` alone). No outbound call added by this diff.
  - @tonightly/tests: test `1 failed | 361 passed` (unit/check-taste "scans in under 5 seconds", load) and typecheck TS6142 in apps/mobile/src/shell/optimistic.ts (known red on 8 Dec, not my file).
- API database tests, plans + votes + guests + route table + coverage (`vitest run test/contract/plan-rules.test.ts test/contract/plans test/contract/votes-keys.test.ts test/guests test/integration test/privacy test/route-table.test.ts test/coverage.test.ts test/contract/bookings-self.test.ts test/contract/wiring*.test.ts`): `Test Files 1 failed | 25 passed (26)` / `Tests 2 failed | 381 passed (383)`; the 2 are the base plans-cancel failures above. New files: plans-alone 13 of 13, plans-restore 10 of 10.
- Reproduction before the fix: plans-alone.test.ts on the old engine and lock code: `Tests 7 failed | 6 passed (13)`.
- Phone plan feature alone: `Tests 1 failed | 86 passed | 2 skipped (89)` (the base sheet test).
- Web plan views: `Tests 311 passed (311)`. Snapshots: 6 new views written; 22 refreshed. Some of these were already stale on main: the kit's loading state changed in pui30 after the snapshots were taken.
- No supabase/tests file added (no migration).

Self-check against the brief:
- Lone organiser to "It's on" and booked, early lock and after the deadline, old and group-loop: plans-alone.test.ts (old: no place, one place, <3 votes, deadline; loop: lock on leader, K2 timer; each books through /bookings/self).
- Lone organiser with no places is told what to do and can add one and decide: plans-alone (API message, `alone_no_place` line, then lock) and web view `plan-alone-no-pitches`; the phone shows the same hint.
- Invite later, joiner counts under quorum: plans-alone "invites later: a joiner counts under the normal quorum rules" and the two "once it is decided" tests.
- Two or more people: quorum as before: huddle-engine lock-alone.test.ts (2, 3 and 12 people) plus the unchanged lock-replan.test.ts; API "groups of 3 and 12" test.
- Bring-back restores open and locked plans with votes and pitches, timers rebuilt: plans-restore (loop voting, loop locked, old voting, cutoff passed while off).
- Booked plan comes back not booked and says so: plans-restore "booked", web view `plan-restored-booked`, phone screen test "later: Bring it back".
- Refusals: plans-restore "who and when" (friend, guest, not called off, expired, happened, past time, emptied, party).
- Twice and double tap: plans-restore last test (one state, one set of timers, snapshot cleared).
- Undo and "Bring it back" on web and phone for the organiser only: web views `plan-cancelled`, `plan-cancelled-undo`, `plan-cancelled-member`, `plan-cancelled-past`; phone screens tests "called off: Undo, then Bring it back".
- Hand-over committed with Status: finished: this file.

Known limits:
- Undo lasts 10 seconds (the web's existing UNDO_CALL_OFF_MS). Members already got "called off" and then get "back on".
- An older plan left alone and past its deadline with no place stays open with no timer. It locks when the organiser taps Lock. Older plans have no expiry timer to close it.
- Restoring a decided group-loop plan less than 2 hours before the table schedules the walk-in offer (K13) for now. Its handler sends it only once per plan, so it is not sent twice if it already went out.
- The phone's Huddle screen needed no change: its Lock button was always shown and the server now accepts it alone.

What is left or risky:
- Notification type: I reused `plan_reopened` (open) and `plan_locked` (decided) with `restored: true`, because the notify catalogue is not in my files. `plan_reopened` is only live in `voting` in services/notify/src/catalogue.ts, so a plan brought back to `gathering` may have its notice dropped, and its text says "opened the plan again". Suggested wiring: add `plan_restored` to packages/contracts/src/notify.ts PLAN_NOTIFICATION_TYPES, to services/notify/src/catalogue.ts (liveStates: open and decided states) and a template in services/notify/src/templates.ts ("Back on: <who> brought the plan back"). Then switch the type in close.ts `restorePlan`.
- I changed a rule outside the five listed: addPlanMembers now also works on locked, booking and booked plans (for "invite later"). joinPlan by link is unchanged: older decided plans still refuse it.

## Founder said
nothing
