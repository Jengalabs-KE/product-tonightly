# PXSTALE2: a plan is never left open with no timer and nobody told

Status: finished
Model and effort: the model named in the brief, effort medium
Branch: `claude/pxstale2-timer-closure-tqgycy`, from `claude/pxstale-fix1-7wp71g` at `21d7d8b0e`, because that work is not on `main` yet. Landing this branch lands both. `main` was not merged in.

## What was wrong

The organiser confirms an earlier time. With no closing time chosen, the closing time is worked out again from the new start. If that was already past, no timer was set. The plan stayed open for good, and nobody was told.

## What changed

- **A fresh closing time.** When an open plan's lock time has already passed and its start is still ahead, the vote closes in an hour, or 15 minutes before the start if that is sooner (half-way there when it starts within 30 minutes). This is the rule a plan brought back already has; both now use one function. It covers a confirmed time, a saved setting, and a vote opened after the close.
- **One more look.** A plan that locks as its vote closes had lost its second try (finding 2). If no place can win, the organiser is asked, and the worker looks again shortly before the start. The organiser is not asked twice.
- **The time has already started.** If an earlier time that has begun is confirmed, or the worker is late, the plan itself says once: "The time came before this plan was decided. Organiser: pick a place, or call the plan off." It is a line in the plan's chat, not a push. Nothing is announced as "on". Older plans get the same line.
- `plan/12`, K2 row: the new rule.

Code: `apps/api/src/modules/plans/loop.ts`, `close.ts`, `lock.ts`. No migration, route or screen changed.

## The review's tables

| Case | Before | Now |
| --- | --- | --- |
| Made 4 hours before, one hour earlier confirmed after 75 minutes | no timers | locks before the start |
| Made 8 hours before, 2 hours from now confirmed after 90 minutes | no timers | locks before the start |
| Made yesterday for 19:00, 14:00 confirmed this morning | no timers | locks before the start |
| Every option turned down, then opened to a vote with 9 minutes to go | stays open | locks before the start |
| Vote closed, then a time 15 minutes away confirmed | no timers | locks before the start |
| A setting saved between the close and the worker's look | no timers | locks before the start |
| Every option passed, then only a vote changes (plan that locks as its vote closes) | stays open | locks before the start |

In each, the friend is told "It's on" once.

## Tests

All on a real database with all 139 migrations. Only the changed files and those beside them, as the session rules say; the full API suite was **not** run, although the task line asks for it. The merge session tests the merged result.

`plans-late-close.test.ts` with the old source: `Tests  9 failed | 14 passed (23)`. The 9 are the new cases (the seven above and two for a time that has started).

With the fix:

| Files | Result |
| --- | --- |
| Restore, timers, alone, plans, cancel, late close | `Test Files  6 passed (6)`, `Tests  100 passed (100)` |
| Lifecycle, lock line, plan rules, member gone, version deadline, re-pick asks, happened | `Test Files  7 passed (7)`, `Tests  141 passed (141)` |
| Move, hand-over, fork, I decide, worker, slots, repeat | `Test Files  7 passed (7)`, `Tests  145 passed (145)` |
| Plan flow, group messages, agent on a moved plan, scenarios | `Test Files  10 passed (10)`, `Tests  79 passed \| 10 expected fail (89)` |

API type check: clean. Lint of `src/modules/plans` and the changed test file: clean.

An earlier parallel run failed 31 tests. 27 came from my set-up: the runs shared one fake-phone counter. Four scenario tests were right: my first version gave the extra look to every plan, so I narrowed it.

## Done when

- A test that failed first, for every case in the table: done.
- No plan left open with no timer and nobody told: done for every case above, and for a time that has already started.
- All API tests: not run in full, see above. Type checks: done.

## Known limits

- A plan with time to spare where no place can win: the organiser is asked at the close and again 15 minutes later, then no timer is left. If only a vote changes after that, the organiser has to lock it. Same as `main`, and what `plan/12`'s scenarios expect.
- The fresh closing time is kept as if the organiser had chosen it. If they then confirm a later time, the vote still closes within the hour.
- The "time came" line is not pushed, so people see it only when they open the plan.

## What is left

- Finding 3 of the review (minor): an older plan that had no extra time is still stored as `extension`. Not in this task.
- Nilay's yes on skipping the organiser's 15 minutes when a plan closes near its start is still not recorded.
