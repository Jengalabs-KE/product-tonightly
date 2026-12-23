# PXSTALE fix 1: a plan for soon decides itself before it starts

Status: finished
Model and effort: opus, medium
Branch: `claude/pxstale-fix1-7wp71g`, from `claude/group-plan-version-deadline-oy1jb3`, merged with `origin/main` at `b6934a8d4`. The first review is copied to `.review/pxstale-r1.md`.

## What was wrong

A plan locks 15 minutes after its vote closes. When that fell at or after the start, the plan stayed open for good. Ordinary choices on our own screens led there.

## What changed

- **The lock comes in time.** If the usual 15 minutes would end under 5 minutes before the start, or after it, the plan locks when the vote closes. Otherwise the organiser still gets the 15 minutes.
- **The vote always closes before the start.** At the latest 5 minutes before, or half-way there when the start is under 10 minutes away. This covers plans with no closing time chosen, a closing time the organiser asked for at (or just before) the start, and a start that moves to before the closing time. The closing time stored and shown is the moved one.
- **Brought back:** the vote closes in an hour, or 15 minutes before the start if that is sooner (half-way there when it starts within 30 minutes).
- **Older plans (no group loop):** the same latest closing time, also on re-open. The extra 30 minutes is given only if it ends at least 5 minutes before the start. Otherwise the plan locks and asks the organiser to check, as it does after the extra time.
- **"It's on" ends at the start.** A message held back by quiet hours or a slow send is dropped once the plan has started. An organiser who locks by hand after the start still tells everyone.
- If no place can win, the organiser of such a plan is asked once, not twice.
- Minor 2: a plan with several times to vote on is checked against the time that would win.
- Minor 3: an old timer does nothing while the deadline is still ahead, so no early question.
- Minor 4: the tests' places have no opening hours, so the hour of the day does not matter.
- `plan/12`, K1 and K2 rows: the new rule in one line each.

The rules are in `packages/huddle-engine/src/v2/ktable.ts` (`lastCutoff`, `lockAtFor`) and, for older plans, `packages/huddle-engine/src/lock.ts` (`lastClose`). No migration, route or screen changed.

## The review's table

| Plan | Now |
| --- | --- |
| Phone, "In 1 hour", table in 60 minutes | locks 15 minutes before the start |
| Web, "In 1 hour", table in 65 minutes | locks 5 minutes before |
| Web, no closing time, table in 30 minutes | locks 10 minutes before |
| Web, no closing time, table in 15 minutes | locks 5 minutes before |
| Called off, brought back 50 minutes before | locks 15 minutes before |

## Tests

Before the fix (the old source with the new tests):

- `plans-late-close.test.ts` (new): `Tests  12 failed | 2 passed (14)`. The 2 that passed guard what already worked.
- `plans-version-deadline.test.ts`: `Tests  3 failed | 6 passed (9)`. The 3 are minors 2 and 3.

After the fix, on a real database with all 139 migrations:

| Files | Result |
| --- | --- |
| Late close, version deadline, restore, timers, alone, plan flow | `Test Files  6 passed (6)`, `Tests  74 passed (74)` |
| Plans, cancel, lifecycle, lock line, plan rules, member gone | `Test Files  6 passed (6)`, `Tests  121 passed (121)` |
| Move, hand-over, fork, I decide, worker | `Test Files  5 passed (5)`, `Tests  110 passed (110)` |
| Scenarios, group flow, group messages, no-leak | `Test Files  10 passed (10)`, `Tests  57 passed \| 10 expected fail (67)` |
| Slots, seats with hidden votes | `Test Files  2 passed (2)`, `Tests  33 passed (33)` |
| Vote keys, vote totals | `Test Files  2 passed (2)`, `Tests  7 passed (7)` |
| Repeat | `Test Files  1 passed (1)`, `Tests  16 passed (16)` |
| Huddle engine package | `Test Files  20 passed (20)`, `Tests  270 passed (270)` |
| WhatsApp flow against the engine | `Test Files  1 passed (1)`, `Tests  2 passed (2)` |
| Notify: policy and templates | `Test Files  2 passed (2)`, `Tests  118 passed (118)` |

Typecheck of the API and the engine: clean. Lint of the engine, `src/modules/plans`, `src/modules/votes`, `src/worker` and both test files: clean. The full suite was not run, as the brief says.

One old engine test was changed on purpose: "a plan for right now" made 10 minutes ahead now closes 5 minutes before the start, not at it.

## Done when

- A plan whose vote closes 15 minutes or less before its start, or after it, still decides: done, tests failed first.
- It never announces after its time in a misleading way: done for "It's on". The tests check the message carries the start as its end. That a message past its end is dropped was already in the notify rules.
- Every case in the review's table ends in a sensible state: done, all five lock before the start.
- Minors: 2, 3 and 4 done.

## For Nilay

- When a plan's vote closes this near the start, the organiser's 15 minutes to confirm is skipped, so the friends hear in time. The review asked for his yes on this. The brief asked for the fix, so it is built, but his yes is not recorded here.

## Known limits

- A plan made for a time that has already started still does not decide itself. The organiser can lock it.
- A plan that already asked its organiser to confirm before this lands, and whose lock was due after the start, stays open. The organiser can lock it.
- Moving a plan's time through the API can still leave it with a closing time already past and no timer (in the review under "Already on main"). No screen sends this. Not changed.
- An open plan that passes its start still does not end by itself. Also on main, not changed.
- With several times to vote on, the closing time is still worked out from the proposed start. No screen offers such plans yet.

## For landing

- `turbo run build` fails in this container ("Exec format error"), so the packages were built with `pnpm build` in each. Build `huddle-engine` before the API tests.
- `claude/pvdead-etgzol` still conflicts in `handlers.ts`. The advice in `.handover/pxstale.md` stands.

## Left

A short check of finding 1.
