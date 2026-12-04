# Review: plg3i, round 2

Reviewer: a fresh session (Opus 5.5, effort high) that did not write this code and did not do round 1.
Reviewed: only the fix diff `git diff 29d4ccf..70a755a` on `oracle/plg3i`, with `.review/plg3i-r1.md` and
`.handover/plg3i-fix1.md`. Other files were opened only to follow a call.

Round: 2
Findings: 4
Blockers: 0
Majors: 1
1. [major] .handover/plg3i-fix1.md:13-21 Round 1 major 1 is still open. None of the database test files this part adds or changes has run, by the builder, the fixer or either review. That includes the fix's own new guard cases in `apps/api/test/guests/guest-routes.test.ts`, so the 409 refusal, "changes nothing" and "open from 2 hours before" are shown only by reading the code. Fix: run each file listed in the fix hand-over on jenga-cloud, one at a time, and paste the output in a hand-over.
2. [minor] apps/api/test/guests/guest-routes.test.ts:91-104 The "guest who is not in" and "not approved" cases now pass for the wrong reason. After `decide()` their table time is still tomorrow, so the new night guard refuses them too. The guard returns the same `409 conflict`, so the test can no longer tell which rule refused. If the in/approved check were deleted, these cases would still pass. Fix: call `tableAt(plan.id, "1 hour")` for `out` and `held` before tapping, or give the night refusal its own error code.
3. [minor] apps/api/src/modules/plans/night-window.ts:43-48 On "when?" plans (shapes B and C) the table time is the start of the proposed window, not the winning slot. The engine's own type says the table time on B and C is the winning slot (`packages/huddle-engine/src/v2/types.ts:112`). `setSlots` and `checkSetup` never check that a slot lies inside the window. So a slot before the window start makes the guard refuse a tap on the real night. A slot late in an 18-hour window lets a tap in up to about 18 hours early (same day, not days early). This follows the rest of the API (`plans/loop.ts:42`, `timers.ts:43`) and plan/12 says the slots are the same day at MVP, so it is an edge case. Fix: when the API stores the winning slot, use it as the table time, or check that slots lie inside the window.
4. [low] apps/api/src/modules/plans/night-window.ts:27-48 The plan-date fallback and the "no table time, let the guest through" branch cannot be reached from a shared link. Every plan `loadPlan` accepts (`kind = 'plan'`, `settings.loop = 'v2'`) is made by `createPlan`, the v2 create path or `fork.ts`, and each one sets `proposed_window`. `TimeRange` requires end after start, so the range is never empty. No code sets it to null, and `loop` is not a settable setting. The fallback also has two small quirks: on a day whose midnight does not exist (America/Santiago, 2026-09-06) it gives 23:00 the day before, and a bad zone name in `cities.time_zone` throws (a 500). Fix: none needed; or drop the fallback and refuse when there is no table time.

## Round 1 majors

- Major 1 (database tests not run): **not fixed, still open** (finding 1). No database here either (see Tests).
- Major 2 (`hereGuestPlan` had no time guard): **fixed.** The guest route now calls `nightHasOpened` after `loadPlan(..., true)`, so the check runs under the plan row lock and before `markHappened`. A refusal throws inside `db.service`, so the transaction rolls back and nothing changes.

## Attacks on major 2

- A tap days early, or 1 second before the window opens: refused. The rule is `now >= table time - 2 h` (`night-window.ts:57-60`). The pure test covers 3 days early and 1 second early for all four time sources and the plan-date fallback. I ran it: pass.
- Just inside the window, the night itself, after midnight: let in. There is no closing limit, so a tap at 1 am or the next morning works while the plan is still `locked`/`booking`/`booked`.
- A walk-in with no booking: the table time falls back to the agreed window, then the proposed window. Let in from 2 hours before.
- A booking in a final state: ignored (`declined`, `no_reply`, `cancelled_*`, `completed`, `no_show` and the rest). `confirmed` counts. With no live booking, the windows decide.
- Several bookings: the live one updated most recently wins. Only the organiser can record a booking (`recordSelfBooking` uses `organiserPlan`), and there is one live attempt per plan. A guest cannot move the table time.
- No windows and a null `plan_date` (the guest is let through): not reachable from a real shared-link plan (finding 4). `createPlan` also requires `planDate`.
- Time zone and plan-date fallback: correct for Nairobi, New York either side of DST, Kathmandu (+5:45), Kiritimati (+14) and Pago Pago (-11). It is wrong only for a zone whose midnight is skipped, and that path is unreachable (finding 4).
- A decided plan moved to a new date: a decided plan's window cannot change (`requireOpen`). After "re-open the vote", a new window is read fresh at the next tap. An old `agreed_window` left in place would still win over a new `proposed_window`, but the whole API uses that same order (guest card, loop table time), so this is not new in the fix.
- A second tap on a `happened` plan: `nightHasOpened` returns true for `happened`. `markHappened` changes nothing and the card answers `happened`, as before.
- Clock: the guard uses the server clock (`new Date()`), as the self-booking routes do. The tests set times with the database `now()`, and the 5-minute margin in the "2 hours 5 minutes" case covers any skew.

## Does the guard refuse anything that should work?

Only finding 3: a "when?" plan whose winning slot is before its window start. The night itself, after midnight and a walk-in are all let in.

## Nothing beyond the fix

The diff touches only the files named in the fix hand-over: `night-window.ts` (new), `happened.ts` (one new read-only function), one line in `guests/routes.ts`, a comment in `contracts/src/guests.ts`, and the two test files. `markHappened`, the member routes and booking check-in are unchanged (round 1 minors 3-6 are not reopened). The new query is read-only and uses the same live-booking filter as `plans/close.ts`. No secrets, no real people's data, no hard-coded paths, no AI vendor name in code or comments, no change to `main` and no workflow change. Fix commits are authored as Jenga Labs.

## Tests

Run here at 70a755a, each under `timeout 900`, only the files this task changed:

- `apps/api/test/night-window.test.ts` (`TEST_DB_REUSE=1`, so the global setup skips the database start; the file is pure): pass. `Test Files 1 passed (1)`, `Tests 7 passed (7)`.
- `packages/contracts/test/guests.test.ts`: pass. `Test Files 1 passed (1)`, `Tests 8 passed (8)`.
- Database files: **not run.** This container has no Docker daemon (`/var/run/docker.sock` is missing), and `apps/api/scripts/test-db.sh` needs the `supabase_db_tonightly` container. Without `TEST_DB_REUSE=1`, the run stops with "Container supabase_db_tonightly is not running". Not run: `apps/api/test/guests/guest-routes.test.ts`, `test/contract/plans-happened.test.ts`, `test/contract/bookings-self.test.ts`, `test/contract/bookings-self-checkin.test.ts`, `test/contract/wiring2.test.ts`, `test/contract/night-homesafe.test.ts`, `test/contract/plans-lifecycle.test.ts`, `test/scenarios/shipped-app.test.ts`, and the scenario files sc-01, sc-04, sc-05, sc-06, sc-19 and shapes-bc.
- Also checked: a scratch script (not committed) ran `startOfDayIn` across the zones above.
- Not run, by the brief's rule: the full suite, lint, typecheck, GitHub Actions.

`Tests: fail` below means "not shown to pass": the two files that could run passed, and the database files did not run.

Tests: fail
Verdict: fix needed
