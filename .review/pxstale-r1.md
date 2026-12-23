# Review pxstale, round 1: group plans decide themselves at the deadline

Round: 1
Blockers: 0
Majors: 1
Minors: 3
Tests: pass

Reviewed: `claude/group-plan-version-deadline-oy1jb3` at `b81ff987`, merged locally with `origin/main` at `ce05c6e8`. The merge has no conflict and was not pushed.
Reviewer: a session that did not write this code. Model opus, effort high. Report only, nothing fixed. Made-up data only, on a real database with all 139 migrations.

In short: the fault is fixed. A plan now decides itself after "Most people", the "then:" line and an offered seat. No version change can stop a deadline any more, and nothing locks twice. But when the lock falls at or after the plan's start, the plan now never decides at all, and choices on our own screens lead there. That needs a fix before landing.

## Findings

1. [major, new here] `apps/api/src/modules/plans/lock.ts:158`, with `packages/huddle-engine/src/v2/plan.ts:298`. **A plan whose vote closes 15 minutes or less before its start, or after it, never decides itself.** The lock comes 15 minutes after voting closes. If that is at or after the start, the new "time has started" check stops it. The plan then stays open for good, with no "It's on" and no alarm.
   - Proved by making plans through the API and letting time pass with the worker running:

   | Plan | On main | On this branch |
   | --- | --- | --- |
   | Phone, "In 1 hour", table in 60 minutes: voting closes 15 minutes before the start | locks at the start | stays open |
   | Web, "In 1 hour", table in 65 minutes | locks 10 minutes after the start | stays open |
   | Web, no closing time chosen, table in 30 minutes | locks 5 minutes after the start | stays open |
   | Web, no closing time chosen, table in 15 minutes | locks 20 minutes after the start | stays open, organiser not asked either |
   | Called off, then brought back 50 minutes before | locks 15 minutes after the start | stays open, organiser not asked either |

   - In the first three the organiser still gets "Time's up. Confirm the pick". The friends hear nothing.
   - Why major: this app is for tonight, and these are ordinary choices on both screens. The hand-over names this as a known limit, but not that our own buttons lead to it. Main was wrong too (too late); the right result is a lock before the start.
   - Smallest fix, two parts:
     - In `lockStep`, lock when voting closes if the usual lock time is at or after the start: `now >= k2LockAt(cutoff) || (now >= cutoff && k2LockAt(cutoff) >= plan.tableTime)`.
     - In `close.ts:333`, a plan brought back closes voting at least 15 minutes before the start, as re-open already does.
   - Tried in my copy: rows 1, 2, 3 and 5 lock before the start. The engine's 269 tests pass, and so do the new tests, the timer tests and the restore tests.
   - Row 4 stays open with this fix, because voting closes after the start. It needs the closing time capped before the start as well. Not tried.
   - This skips the organiser's 15 minutes to confirm on such plans. That is a product choice, so Nilay should say yes to it.

2. [minor, partly new] `apps/api/src/modules/plans/lock.ts:140`. **On a plan with several times to vote on, the check reads the proposed start, not the time that wins.**
   - New here: every time on offer was later than the proposed start. Main locks the plan 49 minutes before the winning time. This branch says "started" and leaves it open.
   - Also on main: the organiser changes the times to an earlier one. The plan locked and told 2 people "It's on" for a time that was already over.
   - Why minor: no screen offers or changes these times yet, only the API.
   - Smallest fix: on these plans, compare with the time that would win (`decideSlotOf`). Not tried.

3. [minor, new here] `apps/api/src/worker/handlers.ts:45`. **An early extra question to the organiser.** The timer fires, and the organiser moves the deadline later before the job runs. If everyone has voted, the organiser is asked "The group agrees. Lock the pick?". Before, that job did nothing.
   - Why minor: the words are true, nothing locks, and the gap is seconds, or a few minutes while a job is retried. It does use one of the organiser's 5 messages for the plan.
   - Smallest fix: on the deadline job, do nothing while the plan's deadline is still ahead. Not tried.

4. [minor, new here] `apps/api/test/contract/plans-version-deadline.test.ts:100`. **Two of the new tests do not prove a lock is stopped at every hour.** The two "time has started" group tests use places with opening hours. Run in the morning, those places are shut and could not win anyway. With the check taken out at that hour, the plan still did not lock, and only the job's reported word failed.
   - Smallest fix: set the places' `hours` to null in those tests. My own checks needed the same change.

## Already on main, not counted

- **"It's on" can still arrive after the start.** The lock is in time, but the message rules check the message's age (12 hours), not the plan's time. Proved on the rules alone: a plan locks at 23:20 for 8am, quiet hours hold the message to 9am, and it is then sent. The same happens if messages run late. This branch does not touch it, but the brief asks for nothing announced after the start, so that part is not true yet. Smallest fix: set `expiresAt` to the start on `plan_locked`; the rules already read it.
- **Moving a plan's time can leave it with no timer.** A plan made yesterday for tomorrow, moved today to 90 minutes from now through `PATCH /plans`, gets a closing time that has already passed. Both timers are skipped (`loop.ts:266`) and it never decides. The same on main and here. No screen sends this today. "Move to another day" counts from now, so it should be safe (by reading).
- An open plan that passes its start never ends by itself. It stays in the list as open. Finding 1 makes more of these.

## What was checked

| Question | Answer |
| --- | --- |
| "Most people" | Closed. The test fails on the old code and passes here |
| The "then:" line | Closed, the same |
| An offered seat | Closed, the same |
| Any other version change that leaves a deadline behind | None. I went through every place that raises a plan's version. The two deadline jobs no longer compare it, so none can |
| Other timers that still compare a version | Nudges on older plans only (in the hand-over). Party reminders are set again when the time changes. The booking check and the weekly prompt compare their own numbers, on purpose |
| Locked after the start by a timer or a vote | No, except the earlier time in finding 2 |
| Announced after the start | Not by a late lock. Yes by a late message, see above |
| The organiser's own tap after the start | Still locks and tells the others, as intended |
| Double lock | None. 12 plans with the deadline and lock jobs on separate workers at once, half with the organiser tapping too: one result and one message per person each time. 6 older plans with a vote check and a deadline job at once: one result each |
| The "started" check taken out | 3 of the 6 new tests fail, as they should |

## Tests

| What | Result |
| --- | --- |
| API: new file, worker, timers, hand-over, fork, alone, member gone, card, happened | `Test Files  11 passed (11)`, `Tests  170 passed (170)` |
| API: cancel, lifecycle, move, restore, plans, rules, I decide, slots, coming | `Test Files  9 passed (9)`, `Tests  166 passed (166)` |
| API: plan flow, group flow, no-leak, seats, scenarios, vote keys, re-pick asks, guests | `Test Files  14 passed (14)`, `Tests  111 passed \| 10 expected fail (121)` |
| API: bookings, Tilly booking, messages, bill split, parties | `Test Files  10 passed (10)`, `Tests  167 passed (167)` |
| API: guests, list, repeat, from an item or request, age, home safe | `Test Files  15 passed (15)`, `Tests  208 passed (208)` |
| New file on main's code | `Tests  6 failed (6)`, as the hand-over says |
| New file with the "started" check taken out | `Tests  3 failed \| 3 passed (6)` |
| Typecheck of the API | clean |
| Lint of plans, worker and the changed tests | clean |

Not run: the other API test files, web and phone tests (no code there changed), GitHub Actions.

## For landing

- The commits have the right author and no AI credit.
- `claude/pvdead-etgzol` conflicts with this branch in `handlers.ts`. The hand-over's advice is right: keep that branch's retries and this branch's `deadline`. It also conflicts in `services/agents/src/finder/extract.ts`, which this branch does not touch.
- Finding 1 of `.review/pvdead-r1.md` (a lock after the night is over) is closed here.

Verdict: not ready to land. Fix finding 1, with Nilay's yes on locking such plans when voting closes. Then a short check of finding 1 is enough.
