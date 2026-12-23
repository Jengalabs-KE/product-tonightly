# pvdead: plan deadlines, nudges, asks and the two-worker test

Status: finished

**This branch lands only after pf20 is on main.** It starts from `claude/pf20-fix3-4oxzai` (`5a970c9c`) with main at `d826d8c` merged in. pf20's own open findings are not fixed here. A dry merge with main at `3892a15` has no conflict.

Model opus, effort medium.

## For the orchestrator

- **Four fixes, one commit each.** They can be picked without the merge: `94008cc` (two workers), `bdd39c8` (nudges), `deed1e1` (asks), `ca7769a` (deadline).
- **The merge had 17 conflicts, not five.** Main had since landed pf35a, its own count of who is coming. See "The merge".
- **pf20's two migrations are now older than main's latest.** They are `20261222200000` and `20261222200100`; main is at `20261223130000`. They may need new numbers when pf20 lands. I changed none and added none.
- **Main has five failing tests of its own**, listed under "Tests". This branch does not cause them.
- **The branch name does not follow the repository's naming rule.** I pushed only to the assigned branch.
- **No migration and no new setting.**

## Were the findings still there?

All four were still on main. Nothing was skipped.

## What changed

**1. A deadline that keeps failing.** After 5 failed tries the job was dropped and the plan stayed open.
- The worker now keeps the job (`plan.deadline` and `plan.lock_confirm`) and tries again every 5 minutes. The plan locks at the next try once the cause is gone.
- The fifth failure raises one alarm per plan: one error in the log and one `plan_deadline_failing` row in the audit log. Later failures are warnings.
- The server's health check counts such a job as failed until it works, so its alert goes out and "RECOVERED" comes only when the job works.
- A worker that dies on a late try no longer ends the job.
- Late tries read the plan as it is now, so a plan that changed meanwhile is still decided.
- After 7 days the job stops, with no second alarm.

**2. Nudges after a re-open.** The nudge times were counted from the day the plan was made, so they were already past. They now count from the re-open, in both the older flow and the group loop. In the group loop, a friend who had the reminder before the lock can get it again. The organiser's once-an-hour limit stays.

**3. Asks for another place.** Open asks now lapse, and their timers stop, when the vote is re-opened or the plan is called off, expires, happened, or lost its last member. The asker gets no extra message, as when a plan moves to another day.

**4. The two-worker test.** The old test passed with the lock taken out. The new one holds worker 1's claim open and expects worker 2 to take the next job at once. The old test stays.

## Shared files changed

- `apps/api/src/worker/worker.ts` and `handlers.ts`: only the two deadline jobs behave differently.
- `infra/monitoring/healthcheck.sh`: the `failed_jobs` count and its wording. Also one row in its README and case F in `docs/runbooks/outage.md`. **The server needs the new script and the new worker together**, or the alert clears after an hour.
- `apps/api/src/modules/votes/routes.ts`: the re-open stores `reopened_at` in the plan's settings.

## The merge

- The files named in `.review/pf20-c2.md` are settled as it says, with its finding 3 (the browser journey tests) in the same commit.
- Main's `coming` count is used wherever both sides had one. pf20's `going` field stays, because `Decided.tsx`, `SelfBooking.tsx` and the guest "It's on" page read it.
- The web plan header keeps pf20's "N invited" after main's count.
- WhatsApp keeps pf20's rule on made-up suggestions and main's outbox.
- pf20's test for "personalised picks off" now expects the whole taste profile to be gone, as main does (`4b649b2`).

## Tests

Only the files changed and those beside them.

| What | Result |
| --- | --- |
| Worker, asks, cancel and re-open, plan rules (final code) | `Test Files 6 passed (6)`, `Tests 105 passed (105)` |
| Asks, cancel, restore, hand-over, happened, timers, move | `Test Files 7 passed (7)`, `Tests 140 passed (140)` |
| Plans, lifecycle, plan rules, I decide, coming, screen claims, slots, phone plan, ps34 messages | `Tests 1 failed, 139 passed (140)`; the one is the taste profile test, fixed in `4b649b2` |
| Screen claims, card, seats, after that fix | `Test Files 3 passed (3)`, `Tests 38 passed (38)` |
| API WhatsApp, database | `Test Files 8 passed (8)`, `Tests 73 passed (73)` |
| API Ask, database | `Tests 1 failed, 117 passed (118)`; main's own failure |
| Contracts | `Test Files 25 passed (25)`, `Tests 347 passed (347)` |
| Web: plan, night, guest, consumer tests | `Test Files 77 passed (77)`, `Tests 1296 passed (1296)` |
| Web plan views, after the header edit | `Tests 513 passed (513)` |
| Phone: night and plan | `Test Files 21 passed (21)`, `Tests 354 passed, 2 skipped (356)` |
| `infra/monitoring/test.sh` | `Result: 89 passed, 0 failed` |
| notify (no database) and WhatsApp service | 14 of 15 and 28 of 29 files pass; the failing file in each is the cost map check, main's own failure |

Typecheck is clean for api, web, mobile, contracts, notify and whatsapp. Lint is clean for api and for the web and phone folders the merge touched.

**Failing on main too** (run on a clean copy of main):
- Cost map, 4 tests: `apps/api/src/lib/limits.ts: makes outbound calls and is not a listed adapter in the cost map`. That file only imports address checks.
- Ask, 1 test: "with every free host at its limit, the Ask is answered by the rules". It fails on the pf20 branch too.

**Each new test failed first:**
- Two workers: `expected 'waited' not to be 'waited'`, both with only SKIP LOCKED removed and with the whole lock removed. The old test passed both times.
- Nudges: `expected [] to deeply equal [ 50, 85 ]` and `expected [] to have a length of 1`.
- Asks: `expected [ 'open' ] to deeply equal [ 'lapsed' ]`. The test that an answered ask keeps its answer passed before too; it is a guard.
- Deadline: `expected { state: 'failed' } to match object { state: 'queued', attempts: 5 }`.

Not run: the browser journeys changed in the merge, notify's database tests, pgTAP, the full suite, GitHub Actions.

## Done when

- A deadline that keeps failing raises one alarm and is tried again when the cause is gone: **yes**. Test "raises one alarm, keeps trying, and locks the Plan once the cause is gone"; it runs the health check's own query.
- A re-opened plan nudges as a new one does: **yes**, both flows.
- No ask stays open on a closed plan: **yes**, from now on. See the first limit.
- The two-worker test fails when the lock is taken out: **yes**, shown both ways.

## Known limits

- Asks already stuck open on staging stay open. That needs a one-off clean-up of the data.
- A person who asked before the re-open cannot ask again after the next lock: one ask per person per plan, as before.
- Votes are kept on a group-loop re-open (decision D4), so only people who have not voted are nudged.
- The health check repeats an alert that is still on after its usual wait (`ALERT_REPEAT_MINUTES`).
- The hand-over case (last member leaves) has no test of its own for asks.

## Seen nearby, not changed

- A plan **moved** to another day, or **brought back** after being called off, can lose its nudges in the same way: they still count from the day it was made. By reading. The fix is the same few lines.

## Line for STATUS.md

> **23 Dec 2026: plan deadlines, nudges and asks (pvdead).** A deadline that keeps failing raises one alarm and is tried every 5 minutes until it works. A re-opened plan nudges again. Asks for another place close when a plan is re-opened or ends. The two-worker test now needs the lock. Closes these open minors: the deadline with no alarm, no nudges after a re-open, the two-worker test, and plg3s2b-c2 findings 1 and 2.

## What is left

Land pf20, then this branch. Put the new health check and the new worker live together.
