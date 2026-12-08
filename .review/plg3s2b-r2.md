# Review plg3s2b, round 2

Reviewed: the fix diff `git diff 24b4fc7f origin/oracle/plg3s2b -- apps packages services` (head ea42438). It touches only
`apps/api/src/modules/plans/repick.ts`, `apps/api/test/plans-repick-pure.test.ts` and
`apps/api/test/contract/plans-repick-asks.test.ts`. I also read round 1's report, the fix hand-over, the worker's timer sweep
(`apps/api/src/worker/worker.ts`), K16 in `loop.ts` and the engine, every place that closes `repick_ask_lapse` timers, and
the migrations the new database cases depend on. Report only; nothing fixed. Reviewer: a fresh session that did not write
this code and did not review round 1.

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/plans/repick.ts:233 An ask's timer is fixed when the ask is made. If a table is confirmed or "Deposit paid" is set after the ask, K16 moves sooner, but nothing runs at the new K16, so the ask shows "open" for up to 30 minutes after it should have lapsed (the builder's known limit 1). Re-run: ask 4:45pm, table 8pm, confirmed at 4:50pm, so K16 is 5pm; the only timer is 5:15pm, and the ask lapses then, 15 minutes late. Deposit paid at 4:50pm after the same ask: open until 5:15pm. No wrong decision follows: once a booking stands, Swap is refused ("A booking is under way"), so the organiser can at most Keep it in that window. It does lapse in the end, which was round 1's real problem. Fix: when the bookings module confirms a table or marks a deposit paid, add a `repick_ask_lapse` timer at the new K16 if the plan has an open ask; or have `listAsks` and `keepAsk` lapse what is already due before they answer.
2. [low] apps/api/src/modules/plans/repick.ts:232 The new `select repick_close_at` in `createAsk` reads the same value `loadLoop` already returned as `loop.repickCloseAt` (same transaction, same locked row). It is harmless but does nothing extra. Fix: drop the query and pass `loop.repickCloseAt` only.
3. [low] apps/api/test/contract/plans-repick-asks.test.ts:299 The "booking cancelled between the ask and its timer" case makes the ask before the booking exists, so the ask's timer is never at the 3-hour K16, and the test accepts either "lapsed" or "open with one timer". It still proves a timer is put back, but not the case it names. Fix: confirm the table first, ask, check the timer is at the 3-hour K16, cancel the booking, run the worker, then expect "open" and one timer 30 minutes after the ask.
Tests: pass
Verdict: minors only

## Round 1's major (finding 1): fixed

The attack, re-run against the real `askDueAt` and `planAskLapse` (a scratch script, not committed) and traced through the
worker:

- Table 8pm, confirmed 3pm, ask 4:45pm. `createAsk` sets the timer to the soonest of 30 minutes, the live K16 (5pm) and the
  stored K16 (6:30pm): 5pm. At 5pm the sweep marks the timer fired and queues the job; `lapseAsks` then reads the live K16
  (5pm, because the table is confirmed), so the ask is due at 5pm and lapses. Result: `{"lapseIds":["a"],"nextDueAt":null}`.
- `createAsk` and `lapseAsks` now use the same function (`askDueAt`), so the timer and the worker can no longer disagree
  about when an ask is due. The worker no longer trusts only the stored `repick_close_at`.

## The new logic, attacked

- Open ask with no unfired timer: none found. `lapseAsks` lapses every due ask and, for the rest, keeps one unfired timer at
  or before the next due time (adds one if none). The sweep marks a timer fired and commits before the job runs
  (`worker.ts` `sweepTimers`), so the timer that is firing is never counted as covering. Every other path that closes these
  timers also closes the asks first: Keep only when no ask is still open; a swap closes every open ask. (A plan called off
  because its last member left keeps its asks open with no timer, but that is outside this fix and has nobody to show them to.)
- Re-armed in a loop or duplicated: no. A re-armed timer is always later than now (anything due at now lapses), and each run
  adds at most one. Two runs at once are serialised by the plan row lock, and the second sees the first's timer.
- Booking cancelled or moved later between ask and timer: K16 moves later, the ask is not yet due, and a timer is put back
  for 30 minutes after the ask (re-run: next due 5:15pm). The stored K16 still caps it, as `createAsk` does, so the two agree.
- "Deposit paid" after the ask: the live K16 becomes "now", so the next run lapses every open ask. The run comes only when
  an existing timer fires (finding 1).
- Two asks with different due times: the first timer lapses the first ask and finds the second ask's own timer covering it;
  a second run changes nothing (re-run: 4pm and 4:20pm asks, a 4:30pm run lapses the first, next due 4:50pm, no new timer).
- A handler run twice or late: twice does nothing more. Late lapses everything due and adds nothing (re-run at 7pm: both lapse).
- The old timer beside an earlier new one (known limit 2): harmless. When the old one fires it finds nothing due, or puts
  back one timer. Not scored.

## The builder's known limits, judged

- A later table confirmation (or deposit) does not move an ask's timer: minor (finding 1). It is now bounded at 30 minutes
  and the ask always lapses.
- An old timer can sit beside an earlier new one: no finding (see above).
- The database cases were written but never run: still not run (no database here; see Tests). Read against
  `supabase/migrations/`: `plans.agreed_window` exists (`tstzrange`, b08_05, no check on it), and the API reads its start as
  the table time (`engine.ts` `a_start`, `loop.ts` `tableTime`). `job_timers` has no unique index on `(target_id, kind)`, so
  one timer per ask and a re-armed one can sit side by side. `env.admin.sql.begin` is used the same way in
  `bookings-self.test.ts` and `approvals-standing.test.ts`. The direct state change to `cancelled_by_user` meets no trigger
  (`bookings_scope` fires only on `plan_id` or `requested_slot`). Moving an ask's `created_at` back 31 minutes does not stop
  the second ask (the engine does not filter asks by lock time). In the first case, the 90-minute K16 is 10 minutes away, so
  the ask is allowed and its timer is 10 minutes away, and the old code would have failed it ("none_due"). I found no
  insert, update or expectation that would fail on a real database. They stay unproven until run on jenga-cloud.

## Nothing extra, nothing broken

- Visibility, Keep and the plan row locks are unchanged. `lapseAsks` still locks the plan row first.
- The ordinary K17 cases (30 minutes, or the stored K16 if sooner) still hold: pure test, and the old SQL rule is a special
  case of the new one.
- Only finding 2 is extra work, and it is harmless.
- Round 1 minors 2, 3 and 4 are untouched and not made worse; not re-scored.

## Rules

No secrets, personal data, hard-coded paths or tool names in the diff. No `main` changes. Made-up names only.

## Tests this review ran

- `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo run build`: done.
- apps/api `TEST_DB_REUSE=1 vitest run test/plans-repick-pure.test.ts test/route-table.test.ts test/coverage.test.ts test/fix1-wire.test.ts`:
  pass, 4 files, 34 tests. (Without `TEST_DB_REUSE=1` the global setup tries to start the test database and stops.)
- apps/api `tsc --noEmit`: clean.
- `test/contract/plans-repick-asks.test.ts` and `test/contract/plans-lifecycle.test.ts`: not run, needs the database. This
  container has no Docker daemon, so `apps/api/scripts/test-db.sh` cannot build it.
- `pnpm install --frozen-lockfile` put every package in place, then stopped on ignored build scripts (esbuild, sharp). The tests did not need those scripts.
