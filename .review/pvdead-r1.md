# Review pvdead, round 1: plan deadlines, nudges, asks and the two-worker test

Round: 1
Blockers: 0
Majors: 1
Minors: 5
Tests: pass

Every test for this branch's own work passes on a real database. The suites are not all green, but every test that failed here also fails on `main` (see "Failing on main too").

Reviewed: `claude/pvdead-etgzol` at `c329ada7`. The hand-over says it is built on pf20, so I reviewed only its own commits (`bcacd5fc` to `c329ada7`, the merge included) and did not merge main. A dry merge with main at `3892a151` has no conflict.
Reviewer: a session that did not write this code. Model opus, effort high. Report only, nothing fixed. Made-up data only.

In short: the four fixes work, and each new test fails when its fix is taken out. One new problem must be fixed first. If a deadline's fault clears only after the night is over, the plan still locks and everyone is told "It's on". I also found a worse bug that is on `main` today, with the same cause as finding 2. It is not counted here, but it should be fixed with this branch.

## Findings

1. [major, new here] `apps/api/src/worker/worker.ts:19` and `apps/api/src/worker/handlers.ts:51`. **A late try can lock a plan after its night is over, and tells everyone "It's on".** The job is tried for 7 days, and nothing checks whether the plan's time has passed.
   - How to trigger: a plan's deadline job keeps failing, and the cause is fixed the next day. Proved on the test database with a night two days ago: the plan went to `locked` and 3 "It's on" messages were queued, one per person. With this fix taken out, the plan stays open and no message is queued.
   - What people read, from the real message code the next morning: "It's on: Mon 21 Dec, 8pm at Made-up Grill." The notify rules do not hold it back: they check the message's age, not the plan's time (read in `services/notify/src/policy.ts:188-196`).
   - Why major: it is a false message to the whole group, in the very case this fix is for. The group loop has no check either (by reading).
   - Smallest fix: in `deadline()`, when the plan's time has started, do not lock. End the job and send nothing. Add a test. Not tried.

2. [minor] `apps/api/src/worker/handlers.ts:54`. **A plan that changes during the first five tries is still lost, with no alarm.** The plan's old version is ignored only after the fifth try. Before that, any change that raises the version makes the next try end as "stale" and "done".
   - How to trigger: the job fails twice, the organiser sets the "then:" line, the cause goes. Proved: job `done`, result `stale`, plan still `voting`, no deadline timer left, no alarm.
   - Why minor: the first five tries take about two and a half minutes. But "Done when" line 1 is not true in this case.
   - Smallest fix: always pass `expectedVersion: null` for the two deadline jobs. The rules read the plan's present deadline anyway. Tried: the plan locks, and 194 of 195 nearby tests pass. The other one, "a timer for an old version of the Plan does nothing", expects the word `stale`; it now gets `open`, and the plan stays open as it should.

3. [minor] `apps/api/src/worker/worker.ts:171`. **After 7 days the alert says RECOVERED while the plan is still open.** The job becomes `cancelled`, which the health check does not count. The branch's own test shows the count going to 0. The runbook (`docs/runbooks/outage.md`, case F) says RECOVERED means the plan locked.
   - Smallest fix: say in the runbook that the job also stops when it gives up. Decide this together with finding 1, which changes when it gives up.

4. [minor] `apps/mobile/src/features/night/screens/Night.tsx.orig`. **A leftover merge file was committed** in `26e2a2b1`: 28 KB of old screen code that nothing uses. It is the only such file on the branch, and main has none.
   - Smallest fix: delete it.

5. [minor] `docs/runbooks/outage.md:58`. **The runbook's "failing jobs" query also lists jobs that worked.** It asks for `attempts >= max_attempts` in any state. Proved: a deadline job that worked on its seventh try is still listed, with its old error.
   - Smallest fix: `where state = 'failed' or (state in ('queued', 'running') and attempts >= max_attempts)`.

6. [minor] `apps/web/src/consumer/plan/Decided.tsx:154` and `SelfBooking.tsx:72`. **The web still has two head counts.** The merge keeps pf20's `going` beside main's `coming`. Only `coming` knows a head count the organiser set by hand. Proved: after setting 12, the API sends `coming` 12 and `going` 1. The web header would say 12, while the panel below it and the booking form would ask for a table for 1. The phone uses `coming` everywhere.
   - Why minor: no screen sets the head count yet, only the API. Main's web page did not use it here either.
   - Smallest fix: use `comingOf` and `tableSizeOf` on those two screens.

## Already on main, not counted

**[would be major] A group plan never decides itself after someone sets "Most people" or the "then:" line.** Both raise the plan's version and leave the deadline timers on the old one (`apps/api/src/modules/plans/routes.ts:252`, `fork.ts:202`). When the time comes, the timer is "stale" and the plan stays open for good, with no alarm.
- Proved on `main` at `3892a151` and on this branch, with no fault at all: an open plan with a vote, "Most people" set to 8, deadline passed. Job `done`, result `stale`, plan `voting`. "Most people" is a button on web and phone.
- Taking an offered seat (`routes.ts:537`) raises the version the same way. By reading.
- The fix in finding 2 closes it. Tried for both: the plan locks.

## Is removed code really unused?

Yes. This task removes very little: no file, route, job, job kind, table or setting.
- The merge drops pf20's `going` from the web and phone night cards, because main's `coming` replaces it. Nothing reads the old field. Typecheck is clean on web and phone.
- `going` stays in the contract and the API, and is still used by three web screens, so it is not dead yet.
- Two gmaps test files are gone against pf20 because main removed them.
- No migration is added or changed.
- The dead code I found was added, not removed: finding 4.

## The four fixes

| Fix | Checked by taking it out | Result |
| --- | --- | --- |
| Two workers | Removed `skip locked` from the claim | 1 test fails, the new one |
| Deadline keeps trying | Put the old "drop after five" back | 3 tests fail, all new |
| Nudges after a re-open | Made the re-open time always 0 | 3 tests fail |
| Asks close | Left open asks alone | 3 tests fail |

- One alarm per plan holds, also with two timers. The health check's count, the alert on a warning and the 5-minute retry are right.
- Asks are closed on every path that ends or re-opens a group plan: re-open, cancel, expiry, happened, last member gone. Older plans and parties cannot have asks (by reading).
- The 17 merge conflicts are settled as `.review/pf20-c2.md` says, with its finding 3 in the same commit. No conflict marker is left.
- Commits have the right author and no AI credit.

## Tests

| What | Result |
| --- | --- |
| API: worker, asks, cancel and re-open, plan rules | `Test Files 4 passed (4)`, `Tests 95 passed (95)` |
| API: restore, hand-over, happened, timers, move, screen claims, card | `Test Files 7 passed (7)`, `Tests 115 passed (115)` |
| API: plans, lifecycle, I decide, coming, slots, seats | `Test Files 6 passed (6)`, `Tests 101 passed (101)` |
| API: scenarios, alone, guests, vote keys, other jobs | `Test Files 12 passed (12)`, `Tests 82 passed, 10 expected fail (92)` |
| API: the other 102 files, in two parts | `Tests 1 failed, 597 passed (598)` and `Tests 1 failed, 587 passed (588)` |
| API Ask, database | `Tests 1 failed, 117 passed (118)` |
| API WhatsApp, database | `Tests 1 failed, 72 passed (73)` |
| Contracts | `Test Files 25 passed (25)`, `Tests 347 passed (347)` |
| Web: plan views | `Test Files 16 passed (16)`, `Tests 513 passed (513)` |
| Web: night, guest, consumer | `Test Files 100 passed (100)`, `Tests 1428 passed (1428)` |
| Phone: night and plan | `Test Files 21 passed (21)`, `Tests 354 passed, 2 skipped (356)` |
| notify, no database | `Tests 1 failed, 275 passed (276)` |
| notify, database | `Test Files 7 passed (7)`, `Tests 105 passed (105)` |
| WhatsApp service | `Tests 1 failed, 867 passed (868)` |
| `infra/monitoring/test.sh` | `Result: 89 passed, 0 failed` |
| Browser journeys, as they stand | 13 failed, 3 passed; the same 13 fail on main, all at the "Create account" step |
| Browser journeys, with that one test step corrected in my copy | `16 passed (1.6m)` |
| Typecheck | clean: api, web, mobile, contracts, notify, whatsapp |
| Lint | clean: api, contracts, and the web and phone folders the branch touched |

**Failing on main too**, run on a clean copy of main at `3892a151`:
- Cost map, 4 tests: `apps/api/src/lib/limits.ts` is not a listed adapter. The API, notify and WhatsApp suites each fail once because of it.
- Ask: "with every free host at its limit, the Ask is answered by the rules".
- Standing approvals: "a table time outside the window asks the organiser". The hand-over does not list it.
- WhatsApp webhook: "stores each event once, sealed". The hand-over reports this suite as passing; here it fails on both.
- Browser journeys, 13 of 16: `tests/journey/support/steps.ts:11` looks for a box called `account-ask`, which the signed-out Plans page no longer has. The product is right and the test is old. Fix: `page.getByRole("main").getByRole("link", { name: "Create account" })`. The hand-over says the journeys were not run.
- WhatsApp: "keeps the delivery and cost rows of what it sent" comes and goes. It failed once on this branch and once on main, and passed on this branch with a fresh database.

Not run: pgTAP (this branch changes no database file), the full web and phone suites, the API's smaller module suites, a real phone, GitHub Actions.

## For landing

- pf20 first. Its own two majors are still open in its last check (`.review/pf20-c2.md` on `claude/pf20-c2-review-y8nc9c`) and are not fixed here.
- pf20's two migrations (`20261222200000` and `20261222200100`) are older than main's latest, now `20261223170000`.
- The new health check and the new worker must go live together, as the hand-over says.

Verdict: not ready to land. Fix finding 1, and finding 2 with it, because that one line also closes the bug on main. Findings 3 to 6 are a few lines each. Then a short check of findings 1 and 2 is enough.
