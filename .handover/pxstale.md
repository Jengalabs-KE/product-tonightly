# PXSTALE: an open plan decides itself after its version goes up

Status: finished
Model and effort: opus, medium
Branch: `claude/group-plan-version-deadline-oy1jb3`, from `origin/main` at `0b845c70b`

## What was wrong

"Most people", the "then:" line and taking an offered seat raise a plan's version. The deadline timers kept the old version. When the time came they were dropped as "stale", and the plan stayed open for good with no alarm.

## What changed

- `apps/api/src/worker/handlers.ts`: the two deadline jobs (`plan.deadline`, `plan.lock_confirm`) no longer compare the version. The rules read the deadline the plan has now, so a plan whose deadline moved ahead stays open. This also covers any other change that raises the version, and open plans whose timers are already behind but have not fired yet.
- `apps/api/src/modules/plans/lock.ts`: once a plan's time has started, no timer or vote locks it. The job ends with `started`, and nobody is messaged. The organiser's own tap still locks it.
- `apps/api/src/modules/plans/loop.ts`: the version check is gone here too.
- `fork.ts`, `handover.ts`: one comment each, no code.
- New test file `apps/api/test/contract/plans-version-deadline.test.ts`, 6 tests.
- `apps/api/test/worker/worker.test.ts`: the "timer for an old version" test now expects `open`, not `stale`. The plan stays open, as before.

No migration, route, screen or contract changed.

## Tests

The new file on the old code, before the fix: `Tests  6 failed (6)`. The first three failed because the organiser was never asked and the plan never locked. The older-plan test failed because the plan locked after its time had started. The two started group-plan tests failed on the job's reported result.

After the fix, on a real database with all 138 migrations, in three parts:

| Files | Result |
| --- | --- |
| New file, worker, timers, hand-over, fork, alone | `Test Files  6 passed (6)`, `Tests  99 passed (99)` |
| Cancel, lifecycle, move, restore, plans, plan rules, member gone | `Test Files  7 passed (7)`, `Tests  142 passed (142)` |
| Plan flow, no-leak, seats, I decide, scenarios | `Test Files  11 passed (11)`, `Tests  85 passed \| 10 expected fail (95)` |

Typecheck of the API: clean. Lint of `src/modules/plans`, `src/worker`, `test/worker` and the new file: clean. The full suite was not run, as the brief says.

## Done when

- A plan decides itself after "Most people" is set: done, test failed first.
- The same after the "then:" line is set: done, test failed first.
- The same after an offered seat is taken: done, test failed first.
- A plan whose time has started is never locked by a timer or a vote: done, for the proposed time, the agreed time and older plans.

## Known limits

- Plans whose deadline timer already fired as "stale" before this lands stay open. The organiser can lock them by hand. No repair job was added.
- If the lock would only come at or after the plan's start, the plan now stays open. This can happen when the cutoff is within 15 minutes of the start (30 for an older plan that extends). The organiser can still lock it. Whether to lock such a plan early instead is a product choice for Nilay.
- Older plans (not the group loop) still drop a nudge after "Most people" or a seat taken, because nudges compare the version. Not part of this task.

## For landing

- `pvdead` (`claude/pvdead-etgzol`) changes the same lines in `handlers.ts`. Keep its `DEADLINE_JOBS` and its retries, and this branch's `deadline`, which passes no version. This branch also closes findings 1 and 2 of `.review/pvdead-r1.md`; run pvdead's worker tests after the merge.

## Left

Nothing on this task.
