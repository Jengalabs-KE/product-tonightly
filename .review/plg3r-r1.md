Round: 1
Findings: 13
Blockers: 0
Majors: 1

Part: plg3r, cancel and re-open on the group loop. Diff `origin/main...origin/oracle/plg3r` (merge base ad6fffae, branch
tip 7f2d264), judged against the plg3r section of `plan/G3-PARTS.md` on oracle/g3split (T10, T12, D4),
`plan/12-group-loop-build-out.md` (1.3 T10 and T12, 2.5, 2.7) and the hand-overs `.handover/plg3r-build.md`,
`plg3r-fix1.md` and `plg3r-rev1.md`. This is a fresh reviewer; the earlier report (rev1, 10 findings, 1 major) was
read before this file was written.

Earned check (decision 144 (6)):
- A test per edge case: the part's four named tests are all there now (cancel from `locked`, `booking`, `booked`; self
  text and nothing sent; re-open from `locked` and refusal from `booking`; re-open from `booked` self route with the
  text, and the agent refusal). The build added tests for walk-in, waiting-for-OK, checked-in, older plans, shape D and
  "keep or cancel?".
- Tests and lint pasted: the build pasted its server run (`Tests 115 passed (115)`). fix1 pasted typecheck, eslint,
  route-table, coverage and contracts, and named the four database files NOT RUN (no Docker), with why. **This item is
  missing for fix1**: its own four tests never ran, and one of them fails when run (finding 1, counted as the major).
- Self-check with known limits: both hand-overs have one.

## Old majors

1. Re-open refused from `booked` (rev1 finding 1): **fixed** in code.
   - `apps/api/src/modules/plans/close.ts:103-125`: `reopenLoop` accepts `booked`; refuses `booking` first (:107) and
     an agent booking (:111) before anything changes; ends each live self booking with `changeBooking` to
     `cancelled_by_user` and its log row (:121-125); returns `toSend` (none for a walk-in).
   - One transaction: `reopenPlan` runs `reopenLoop` inside `deps.db.service` (`apps/api/src/modules/votes/routes.ts:215`),
     so a later refusal in the same call (the "at least a minute from now" check at `close.ts:137`) rolls the booking
     cancel back too.
   - Live states: `liveBookings` (`close.ts:34-39`) takes `confirmed` and every non-final state, so a confirmed table,
     a `handed_off` or `counter_offered` attempt and a `draft` waiting for the OK are all caught. More than one booking:
     the loop ends each one.
   - Check-in: a check-in moves the plan to `happened` (`bookings/self/routes.ts:359`), which `reopenLoop` refuses
     ("Only a decided Plan"); the extra `arrived` check at :115 is a belt for a hand-edited row.
   - Walk-in: `recordSelfBooking` with `walk_in` inside limits sets `confirmed` and the plan `booked`
     (`bookings/self/routes.ts:230, 255`), so the walk-in test's `booked` assertion is right.
   - Contract: `ReopenPlanResponse` (`packages/contracts/src/plans.ts:144`) adds an optional `toSend`; older plans
     return the plain view (`votes/routes.ts:237-240`), so non-loop callers are unchanged.
   - Tests: the wrong test is gone; four replacement tests at `apps/api/test/contract/plans-cancel.test.ts:330-418`
     test the real route and check the database. Run here: three pass ("from booked (self route)", "from booking",
     "from booked with a walk-in"); "from booked with an agent booking" **fails in its own setup** (finding 1). With
     that fixture corrected locally (not committed) it passes, so the code's agent refusal is right.
   - Left over from it: findings 1 to 3 below.

## Findings

1. [major] apps/api/test/contract/plans-cancel.test.ts:390 The part's required test "re-open from a `booked` plan
   with an agent booking refuses" fails before it reaches the code: the fixture inserts a `confirmed` booking with no
   `confirmed_by`, which the table check `bookings_check` (`state <> 'confirmed' or confirmed_by is not null`) refuses
   (`PostgresError: new row for relation "bookings" violates check constraint "bookings_check"`). fix1 never ran its
   database tests, so this was not seen; the earned check's "ran the tests its brief asked for" is missing for fix1,
   and the file is red. The code is right: with `confirmed_by = 'venue', confirmed_slot = slot` added to the insert, the
   test passes here (`Tests 2 passed | 18 skipped`, run with `-t "agent booking"`, then reverted). Fix: add
   `confirmed_by` and `confirmed_slot` to that insert, run the four database files and paste the count lines.
2. [minor] apps/mobile/src/features/plan/screens/Booking.tsx:320 Re-open from `booked` now cancels a confirmed self
   table in one call, and its text comes back only in that response. No caller reads it: mobile `Booking.tsx:320`
   ("Quick re-vote"), mobile `Result.tsx:118` and web `Decided.tsx:85` all drop the response. Today none of them is
   offered on a `booked` plan (they sit on the "no winner" and "re-plan" screens), so the path needs a stale screen or a
   second device: but then the table is marked cancelled, the organiser never sees the text, and the venue is never told
   (a no-show, plan/12 2.7). Before fix1 this call got a 409. plan/12 2.5 says re-open is "As cancel, on its own sheet".
   Fix: make re-open from `booked` need an explicit body flag (for example `cancelTable: true`), so a client that does
   not show `toSend` still gets the 409; hand the sheet to the app parts.
3. [minor] apps/api/src/modules/plans/close.ts:113 A `locked` plan with a live self booking (a `draft` waiting for the
   organiser's OK) refuses re-open ("Cancel the booking first"), while a `booked` plan's confirmed table is ended
   automatically. The part says re-open works from `locked`. It is safe (nothing changes, the message says what to do),
   but the two cases disagree. Fix: end that booking the same way and return its text, or note the choice in the code
   and plan/12.
4. [minor] apps/api/src/modules/plans/close.ts:164 (old minor 2, still holds) "Keep or cancel?" is only a chat line
   every member sees; the part's table gives plg3r the organiser's in-app type `plan_keep_or_cancel`, and there is no
   TODO naming the part that adds it. Fix: a TODO at `askKeepOrCancel` naming plg3n1, or write the type once it merges.
5. [minor] apps/api/src/modules/plans/close.ts:179 (old minor 3, still holds) "Asked once" is keyed to the newest join
   time, so a friend who comes back in and goes out again is not asked about; a guest saying out and a member leaving
   never raise it. Fix: key the repeat on "someone was in since the last question"; call it from the guest answer and
   leave paths.
6. [minor] apps/api/src/modules/plans/close.ts:91 (old minor 4, still holds, now wider) Cancel and re-open leave the
   plan's `open` `booking_desk_requests` rows open. After a re-open from `booked`, an open `change` request still points
   at the table just cancelled, and an open `hold` request survives a re-open (T10: "A hold is released first"). Fix:
   set the plan's open desk rows to `dropped` in `closePlan` and `reopenLoop`, with a test.
7. [minor] apps/api/src/modules/plans/close.ts:140 (old minor 5, still holds) Re-open stops every pending timer of the
   plan, any kind, as `replaced`, but `settleLoop` re-creates only K1 and K2 (K4 on shape D). Timers other parts add to
   an open plan (K3 `plan_suggestions_close` from plg3t, K9 `organiser_silent` from plg3h, an expiry timer) would be
   lost for good. On main today an open loop plan has only K1 and K2, so nothing is lost yet. Fix: stop only lock-phase
   and booking timers, or let `scheduleLoopTimers` own every loop kind; test that a K3 timer survives.
8. [minor] apps/api/src/modules/plans/close.ts:135 (old minor 6, still holds) The re-open cutoff is capped at the table
   time, not before it, so K2 can fall after the night starts. Fix: cap at the table time less the K2 gap and refuse
   when there is no room.
9. [minor] apps/api/src/modules/plans/close.ts:85 (old minor 7, still holds) Cancel's text is given once, in the
   response; the booking is already `cancelled_by_user`, and no screen shows `toSend`. Matches G4's own cancel on main.
   Fix: let `planBooking` give the text again for the last self booking a cancel ended; app parts show it.
10. [minor] apps/api/src/modules/plans/routes.ts:368 (old minor 8, still holds) When the organiser leaves and nobody is
   left, `removeMember` cancels a group-loop plan without ending a live self booking, logging a `cancel` change or
   giving the text. Pre-existing. Fix: use `closePlan`'s loop path there, or refuse the leave while a booking is live.
11. [low] apps/api/src/modules/bookings/self/routes.ts:34 (old low 9, still holds) Files outside the part's list:
    `export` on `isSelfRoute` and `COLUMNS` in G4's file, and the response wiring in `packages/contracts/src/routes.ts`.
    Small and named in the hand-overs; G4's owner or the integrator agrees (D7).
12. [low] apps/api/src/modules/plans/close.ts:149 (old low 10, still holds) Re-open is logged as
    `plan_changes.what = 'lock'`. Main has since added the plan card (`plans/card.ts`), which shows the newest change
    as `whatChanged`: after a re-open it gives `what: "lock"` with the line "The organiser opened the vote again.". A
    screen that picks its icon or heading from `what` shows a lock. Fix: add `reopen` to the check in a later migration.
13. [low] apps/api/src/modules/plans/close.ts:105 The refusal from `booking` says "There is a booking on this Plan.
    Cancel the booking first", and the comment at :112 still speaks of "today's refusal" for `locked`; with `booked` now
    allowed, the wording reads oddly next to it. Fix: "A venue is still answering. Cancel the request first, then open
    the vote again."

## Main since the task started

Main moved from ad6fffae to 5f50a40. It changed `apps/api/src/modules/plans/routes.ts`, `plans/loop.ts`, `plans/read.ts`
and `packages/contracts/src/plans.ts` and `routes.ts`. `git merge-tree` of main and oracle/plg3r merges with no
conflict. The only interaction found is finding 12 (the new card shows the re-open row as a `lock` change).
`loopView` now takes the caller id; `reopenLoop` and `closePlan` do not call it, so nothing breaks. Checked by a trial
merge (aborted, nothing committed): typecheck of contracts and api passes, and `plans-cancel.test.ts` plus
`route-table.test.ts` give `Tests 1 failed | 28 passed (29)`, the same single failure as finding 1 and nothing new.

## Test runs (this session)

Each command ran under `timeout 900`. Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then
`pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine build`; Docker started here, the database-only stack
started with `scripts/db-start.sh -x <every other service>` (every migration applied), and `tonightly_api_test` built
with `TEST_DB_FROM_TEMPLATE=1 bash apps/api/scripts/test-db.sh` (the plain mode stops on `schema "private" does not
exist` in this container). Cause of rev1's `signIn` stop: this container sets `TEST_DATABASE_URL` to a server that is
not running; the runs below pass the repo's default URL (port 54422) and `signIn` works.

- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass (both `tsc --noEmit` clean).
- `TEST_DB_REUSE=1 vitest run test/route-table.test.ts test/coverage.test.ts`: pass, `Test Files 2 passed (2)` /
  `Tests 11 passed (11)`.
- `pnpm --filter @tonightly/contracts exec vitest run`: pass, `Test Files 2 passed (2)` / `Tests 12 passed (12)`.
- `vitest run test/contract/plans-cancel.test.ts`: **fail**, `Tests 1 failed | 19 passed (20)`. The failure is
  "from booked with an agent booking: refuses and nothing changes", `bookings_check` in its setup (finding 1).
- `vitest run test/contract/plans.test.ts test/contract/plan-rules.test.ts test/contract/bookings-self.test.ts`: pass,
  `Test Files 3 passed (3)` / `Tests 55 passed (55)`.
- Not run: the full suite and lint (not in this round's list). GitHub Actions: none run, none changed.

Tests: fail
Verdict: fix needed
