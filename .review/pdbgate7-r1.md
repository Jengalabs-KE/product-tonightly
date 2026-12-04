# Review pdbgate7, round 1: database recheck on main 16c15746 (plscen)

Reviewer: pdbgate7-tests-a1, a fresh session that did not write this code. Opus 5.5, effort high.
Subject: main 16c15746 (plscen: `apps/api/test/scenarios/driver.ts`, `sc-05.test.ts`). Report only; nothing fixed.

Round: 1
Findings: 2
Blockers: 0
Majors: 2
1. [major] apps/api/test/contract/wiring2.test.ts:103 The whole `apps/api` run is red on main: "the notify drain ... decides every queued notification" inserts one notification and calls `notify.drain` once, but the drain takes only the 100 oldest queued rows (`services/notify/src/service.ts:139,147`, `order by deliver_after nulls first, created_at limit 100`). On the shared run database other files most likely left more than 100 older queued notifications that nothing drains (the scenario walks now run to the end and tell everyone at each step; I did not count them before the drop), so the new row is not in the batch and stays `queued`. Passes alone on a fresh database (19/19). Product behaviour is fine; the test assumes an empty queue. Fix: drain only the test's user (`drain(100, { userId: a.userId })`, which the service supports) or drain until that row is decided.
2. [major] apps/api/test/contract/plans-lifecycle.test.ts:401 The whole `apps/api` run is red on main: "Let Tilly pick" expects the proposal to be one of its own five places in Kilimani, on the premise (comment at line 370) that "each test uses its own area". That is false: `seedPlaces` (`test/helpers.ts:171`) puts its first place at 36.78, -1.29, which the area trigger files under Kilimani (checked on the run database), so places from every test that seeds places, the scenario walks included, are candidates; one of them was proposed. Passes alone on a fresh database (22/22). Fix: give `pickWorld` an area no helper seeds into (or move `seedPlaces`' default spot out of Kilimani), and keep the assertion.
Tests: fail
Verdict: fix needed

## What was asked, answered

1. **All 23 gate 6 failures are gone.** `test/scenarios`: 7 of 7 files pass; 27 passed, 15 expected fail, 0 failed, 0 skipped (42). No "pending timers" failure anywhere, in step 4 or step 5.
2. **The 10 formerly skipped tests all run now.** 1 is a real pass; the other 9 are `it.fails` findings that were already `it.fails` before plscen (`git diff 041f2282 16c15746` touches only `driver.ts`, `sc-05.test.ts` and pltod's `wiring.test.ts`). They were skipped in gate 6 only because their `beforeAll` walked a plan and hit the timer check. They now run their own assertion and fail as recorded, for known product gaps, not because of the timer model. Per file:
   - shapes-bc (2): "shape B finding: the winning slot is never applied" and "shape C finding: ..." > "a slot tie goes to the earlier slot": expected fail.
   - sc-05 (3): "the plan expires at K22 when nobody says anything": **pass** (was `it.fails`, now `it`, see 3); "the options keep the order the organiser offered them": expected fail; "an invited friend who never answered is also told at the lock": expected fail.
   - sc-04 (1): "a tie on In and Pass goes to the shorter trip ...": expected fail.
   - sc-06 (1): "the decided line says it was the organiser's pick": expected fail.
   - shipped-app (3): "the organiser can record their own booking", "We're here moves the plan to happened", "the check-in writes a visits row": expected fail (`buildApp` does not mount the self-booking routes).
   - Gate 6's per-file list already sums to 10 (2+3+1+1+3); there are no "other 2".
3. **plscen keeps the timers checked.** `TIMER_NAMES` now names `walkin_offer` K13; nothing is filtered out of `timers()`, and `check()` still compares every pending timer and its due time. At each locking step (T2 to T5) the walk arms K13 and K22 from the API and asserts their times against plan/12 1.6 (K13 two hours before the table, K22 48 hours after). `weAreHere` fires K13 on a booked plan and asserts the job said `not_applicable` and no walk-in notice went out; `bookAndGo` fires K22 after check-in and asserts `not_applicable`, no new notification, then the walk's `end()` and an empty timer list. That matches `timers.ts` (K22 stays set after check-in; the handler does nothing for a happened plan) and plan/12 K22 ("48 hours after the table time with no check-in and no answer"). The `sc-05.test.ts` change turns the K22 finding from `it.fails` into `it`: earned, since plg3t sets K22 at lock and the test passed on its own assertion (plan `expired` after table + 48 h + 1 min and a worker tick). Nothing was loosened or removed.
4. **Whole run against gate 6** (both 511 tests):

   | | failed | passed | expected fail | skipped | time |
   |---|---|---|---|---|---|
   | gate 6, 041f2282 | 23 | 472 | 6 | 10 | 246.6 s |
   | pdbgate7, 16c15746 | 2 | 494 | 15 | 0 | 323.7 s |

   The counts balance: the 23 fixed plus the sc-05 K22 test are 24 new passes in `test/scenarios` (3 to 27); 9 skipped became expected fail (6 to 15); outside the scenarios 469 tests, 467 pass and 2 fail (findings 1 and 2), which passed in gate 6. Both are shared-database order faults (each passes alone on a freshly rebuilt database), most likely exposed because the scenario walks now run to the end and leave more plan activity and queued notifications behind. `test/contract/wiring.test.ts` (pltod) passed; the run started 06:48 EAT.
