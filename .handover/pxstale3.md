# PXSTALE3: a plan nobody could win gets more looks

Status: finished
Model and effort: the model named in the brief, effort medium
Branch: `pxstale3-timer-closure-gws8bg`, from `main` at `01bb0f4c5`, with `pxstale2-timer-closure-tqgycy` at `0b8694346` merged in, because that work is not on `main` yet. Landing this branch lands both. `main` at `936f6ee3e` was merged in at the end, with no conflicts.

## What was wrong

A dinner is 8 hours away. Everyone passes on every place, and the vote closes. The organiser is asked twice, and then no timer is left. The organiser adds a new place and everyone says In, but nothing locks. The plan stays open for good. (Major 1 of the PXSTALE2 review.)

## What changed

- **An open plan always has a next look.** When the lock time passes and no place can win, a timer waits 5 minutes before the start. If nothing can win then either, it looks again closer to the start. At the start, the plan's chat says once that its time came.
- **It locks soon, not at the last minute.** After the vote has closed, a vote, a Pass taken back, an answer or a new place makes the worker look. If a place can win now, the vote closes again within the hour, the organiser is asked, and the plan locks 15 minutes later. This covers members, guests on the guest page, and the concierge's new places.
- **It cannot be put off again and again.** A later vote does not move the new closing time. A vote that lands just before the worker's lock look does not move it either.
- **The organiser is not asked at the later looks**, only when the vote closes again.
- `plan/12`, K2 row: the new rule.

Code: `apps/api/src/modules/plans/loop.ts` and `routes.ts`, `votes/routes.ts`, `pitches/routes.ts`, `pitches/guest.ts`, `guests/routes.ts`, `ask/suggest.ts`. No migration, route or screen changed.

The merge had conflicts in 8 files. They were settled as the review said: the PXSTALE2 side for the code, its test and `plan/12`; `main`'s side for the three older hand-over and review files. Line 5 of `.handover/pxstale2.md` now has short branch names.

## Tests

On a real database with all 139 migrations. The test was written first. Before the fix, `plans-late-close.test.ts` gave:

`Tests  7 failed | 24 passed (31)`

Two more cases were added with the fix: a new place nobody votes on, and a guest's vote.

The whole API suite on the final code, before the last merge of `main`, in six parts, each on its own fresh database. The brief's task line names it.

| Part | Result |
| --- | --- |
| 1 | `Test Files  24 passed (24)`, `Tests  321 passed \| 1 expected fail (322)` |
| 2 | `Test Files  24 passed (24)`, `Tests  248 passed (248)` |
| 3 | `Test Files  23 passed (23)`, `Tests  250 passed \| 5 expected fail (255)` |
| 4 | `Test Files  23 passed (23)`, `Tests  325 passed \| 4 expected fail (329)` |
| 5 | `Test Files  23 passed (23)`, `Tests  285 passed (285)` |
| 6 | `Test Files  23 passed (23)`, `Tests  350 passed (350)` |

After the last merge of `main`, on fresh databases (the whole suite was not run again):

| Files | Result |
| --- | --- |
| Every `plans-*` contract test | `Test Files  24 passed (24)`, `Tests  429 passed (429)` |
| Guests, plan rules, member gone, votes, pitches | `Test Files  14 passed (14)`, `Tests  210 passed (210)` |
| Scenarios, worker, weekly | `Test Files  15 passed (15)`, `Tests  117 passed \| 10 expected fail (127)` |

API type check: clean. Lint of `apps/api/src/modules` and the changed tests: clean. Not run: web, phone and engine tests, and other packages' type checks (nothing there changed).

**Existing tests changed.** Three scenario tests (`sc-19`, and shape C in `shapes-bc`) expected no timer after K2 when nothing can win. That is the fault itself, so they now expect the next look 5 minutes before the start.

Earlier full runs had failures. One was real: every vote queued a job, which filled the shared test queue, so now only a vote after the close does. One was a wrong check of mine, and two came from using a test database twice. All are gone in the run above.

## Done when

- Major 1 fixed, with a test that failed first: done, for all three rows of the review's table.
- No plan is ever left open with no timer: done for group plans up to their start. The tests check it every 5 minutes until the start. After the start the plan says its time came, and no timer is left.
- All API tests and type checks: done.
- This hand-over: done.

## Known limits

- A plan already stuck before this lands has no timer. The next vote, answer, new place or saved setting starts it again; nothing else does.
- A new place nobody votes on can win, as in any vote with no votes. The organiser is asked first.
- When the vote closes again, only the organiser is told. Friends hear when it locks.
- A change no tap reports (a need changed in someone's profile, for example) is seen only at the look 5 minutes before the start.

## What is left

- Minors 2, 3 and 4 of the PXSTALE2 review. Not in this task.
- A short check of this branch by a session that did not write it.
- Nilay's yes on skipping the organiser's 15 minutes when a plan closes near its start is still not recorded.
