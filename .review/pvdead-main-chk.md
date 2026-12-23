# Check of the pvdead merge: plan deadlines, nudges and asks

Blockers: 0
Majors: 0
Minors: 3 (1 new here, 2 left from round 1)
Tests: fail (1 old test, which fails the same on main without this branch and depends on the time of day. Everything else passes.)

Checked: `claude/pvdead-main-integration-1oe8cx` at `45bb4bf92`, merged locally with `origin/main` at **`f58ce8595`**. The merge was not pushed. Both were the newest when the last run ended (18:55 UTC, 23 Dec 2026).
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only.

**Ready to land.** No conflict with main. Finding 1 is a few lines and worth doing soon after.

Main moved twice during the check (`1a34c5bd4`, `6a3333550`, then `f58ce8595`). The results below are from the last one. The first gave the same single failure. The second run was stopped when main moved again.

## The two things that differ from the reviewed part

I put the reviewed part back together (its branch plus its patch) and compared it with this branch, file by file. `worker.ts` and `healthcheck.sh` are the same to the letter. The rest differs only by what main already had, and by the two things the hand-over names.

| What differs | Right? |
| --- | --- |
| **A plan that has started never locks by itself**, not even within 5 minutes of its lock time. | **Yes.** It is main's own rule, with main's tests. The 5-minute exception was for plans whose deadline falls at or after their start. Main refuses such a deadline or moves it earlier, so almost no plan needs the exception now. The organiser can still lock by hand (tested). |
| **The plan's chat says once that its time came.** The reviewed part said nothing. | **Yes.** It is main's line. Nobody gets a message or "It's on" (tested in the older flow and the group plan). This also answers part of round 2's finding 3. |

The major from round 1 (a late try tells everyone "It's on" after the night) stays closed. The code that was left out is gone completely: nothing refers to it.

## Findings

1. [minor, new here] `apps/api/src/worker/handlers.ts:52`. **A plan that no longer exists keeps the alert on for up to 7 days.** If a plan is deleted while its deadline is still ahead, its timers stay. When the time comes, the job fails because there is no plan, and now it is never dropped.
   - Proved on the merge: after 9 tries the job is still waiting to run again, with an alarm raised. On main it stops after 5 tries and the alert clears within an hour.
   - A group plan leaves two such jobs. The health check says FAIL at 10, so five deleted plans in one week are enough, and a real fault would be harder to see. The runbook's advice ("fix the cause and the plan locks") cannot work here.
   - Why minor: no user sees anything, and no plan is harmed.
   - Smallest fix: when the plan is gone, end the job as done. Tried: the job ends on its first try, and all worker tests pass. Add one test.

2. [minor, left from round 1, its finding 3] `docs/runbooks/outage.md`, case F. **After 7 days the alert says RECOVERED while the plan is still open.** The runbook does not say that the job gives up. Smallest fix: one sentence.

3. [minor, left from round 1, its finding 5] `docs/runbooks/outage.md`, case F. **The query for failing jobs also lists jobs that worked in the end**, if they needed five tries or more. Smallest fix: `where state = 'failed' or (state in ('queued', 'running') and attempts >= max_attempts)`.

## Do the new tests catch the faults?

Yes. I ran the branch's four changed test files against main's code (`1a34c5bd4`): `Tests  10 failed | 91 passed (101)`. The failures cover all three fixes: the deadline that keeps trying, nudges after a re-open, and asks that close. The two-worker test passes there, as it should: main has the lock already.

## What fails on main too

All in `apps/api/test/contract/plans-late-close.test.ts`. None of it comes from this branch.

- **"a vote that lands before the worker's lock look does not put it off".** Fails on main and on the merge, with the same error, at about 21:30 Nairobi time.
- **It depends on the time of day.** I ran the file with the city's clock moved, on `1a34c5bd4` and on the merge with it:

| Local time | Main | Merged |
| --- | --- | --- |
| About 18:30 | `10 failed, 23 passed (33)` | `10 failed, 23 passed (33)`, the same ten |
| About 21:30 (the real time) | 1 failed, 32 passed | the same 1 failed |
| About 09:30 | 33 passed | 32 passed, 1 failed (the next point) |

- **A second, random fault in the same file:** "The deadline must be before the time starts." The test reads the clock twice. If a millisecond passes in between, the deadline lands just after the start and is refused. It came once on the merge and twice on main, in tests that ask for a deadline exactly at the start. Fix: read the clock once.
- `docs/OPEN-ITEMS.md` lists the first fault as nine tests. It is ten at 18:30, and the second fault is not listed.

## Tests

Merged with main at `f58ce8595`. Real database with all 145 migrations, a fresh copy for each run.

| What | Result |
| --- | --- |
| API, all of `apps/api/test`, part 1 | `Test Files  37 passed (37)`, `Tests  485 passed, 1 expected fail (486)` |
| Part 2 | `Test Files  37 passed (37)`, `Tests  396 passed, 5 expected fail (401)` |
| Part 3 | `Test Files  1 failed, 36 passed (37)`, `Tests  1 failed, 515 passed, 4 expected fail (520)` |
| Part 4 | `Test Files  36 passed (36)`, `Tests  519 passed (519)` |
| Module: ask | `Test Files  16 passed (16)`, `Tests  124 passed (124)` |
| Module: seen | `Test Files  2 passed (2)`, `Tests  20 passed (20)` |
| Module: takes | `Test Files  11 passed (11)`, `Tests  143 passed (143)` |
| Module: whatsapp | `Test Files  10 passed (10)`, `Tests  82 passed (82)` |
| Module: whatsapp offline, with the real SQL | `Test Files  4 passed (4)`, `Tests  29 passed (29)` |
| Module: advisory | `Test Files  3 passed (3)`, `Tests  39 passed (39)` |
| Module: consents | `Test Files  1 passed (1)`, `Tests  31 passed (31)` |
| Module: editorial | `Test Files  1 passed (1)`, `Tests  6 passed (6)` |
| Module: freshness | `Test Files  2 passed (2)`, `Tests  20 passed (20)` |
| `infra/monitoring/test.sh` | `Result: 91 passed, 0 failed` |
| Typecheck and lint, API | clean |

`infra/monitoring/test-backup.sh` was run on the merge with `6a3333550`: `Result: 100 passed, 0 failed`. Main has not changed that folder since.

The API is the only package this branch changes. Not run: web, phone, notify, contracts, the plan rules engine, browser journeys, pgTAP and GitHub Actions. The branch changes none of their files.

## For landing

- No migration and no new setting.
- Main also changed `healthcheck.sh`, the monitoring README and `plans-repick-asks.test.ts`. Git merges all three without help, and their tests pass together.
- The new health check and the new worker must go live together, as the hand-over says.
- Commits have the right author and no credit lines.
