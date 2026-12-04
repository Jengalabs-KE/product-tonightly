# Review: plscen, round 1

Reviewed: `oracle/plscen` at 763c09ad (code commit f425ce33, base 041f2282).
Reviewer: a fresh session (Opus family, effort high). Report only; nothing fixed.

Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] apps/api/test/scenarios/sc-05.test.ts:87 The one walk that ends in `expired` never finishes as a walk. It jumps the clock 48 hours past the table with `advanceTo` and a bare `worker.tick()`, so the walk never fires K13 or K22, never takes T17, and never runs `check()` or `walk.end()`. G10's pass line ("no timer left pending") is not checked for the expiry end, and the newly passing `it` (line 114) checks only the status. Suggested fix: `await w.fire("K13")` (from `locked` this is the real walk-in offer: expect `offered` and one `plan_walk_in`), then `await w.fire("K22"); await w.step("T17"); expect(w.walk.end().state).toBe("expired"); expect([...(await w.timers()).keys()]).toEqual([])`. A probe of exactly this walk (not committed) passes on the product as it is: K13 returns `offered` with one `plan_walk_in`, K22 expires the plan, nothing is left pending. So only the check is missing; the product is right.
2. [minor] apps/api/test/scenarios/driver.ts:328 `armNight` always expects K13 at table - 2h. The product sets K13 at the lock when the lock is later than that (`timers.ts:71`, `ktable.ts:268`, plan/12 K13 "at the lock"). A walk that locks late would fail rather than check K13 = the lock, and no walk covers that case. `LOCKING` also lists only the first lock (T2 to T5): the API re-sets K13 and K22 on T20 and T21 (`loop.ts:255`), on a settle (`loop.ts:211`, so T13 moves them and T10 clears them), and on T1 for shape D. No walk takes those steps today and `check()` would fail loudly, so nothing passes falsely. Suggested fix: expect K13 at max(table - 2h, lock time); after T10, T13, T20, T21 or T23, re-arm K13 and K22 from the database or make the driver refuse those steps with a clear message.
3. [minor] apps/api/test/scenarios/driver.ts:390 After "We're here" the API leaves K22 pending in the database for about 48 hours (`bookings/self/routes.ts:380` changes only the status). The walk meets G10's "no timer left pending" only by moving the clock to K22's due time and showing it does nothing. That firing is fair: `fire` moves the virtual clock to due + 1 s, so the job runs at its real due time, and `expirePlan` returns `not_applicable` from the status before it reads the time. But the oracle walk (`tests/scenarios/sc-21-30.test.ts:48`) cancels K22 at T11, so the two walks read G10 differently, and a `happened` plan holds a pending timer when its scenario ends (a probe right after T11 reads pending `["K22"]`, status `happened`). The outcome is right (no state change, no message). Suggested fix: Nilay decides. Either stop K13 and K22 in the check-in route (product; the walk then cancels K22 at T11, as the oracle does), or write in plan/12 G10 that a timer which will do nothing when due counts as cleared.
4. [low] apps/api/test/scenarios/driver.ts:374 `weAreHere` now requires `booked`. T11 is also allowed from `locked` and `booking`, and the check-in route takes an unanswered self booking (`bookings/self/routes.ts:364`). There K13 would really offer walk-ins, so the new asserts would fail. The only caller is `bookAndGo` (always `booked`), so nothing is wrong today. Suggested fix: branch on the state (from `locked` or `booking` expect `offered` and one `plan_walk_in`), or say in the doc comment that it is for `booked` only.
Tests: pass
Verdict: minors only

## Round 1 earned (decision 144 (6))

- "Done when" is in the brief, with a check per edge case: yes.
- Builder's test and lint output pasted in its hand-over: yes (scenario folder 27 passed, 15 expected fail; typecheck and lint 4 of 4). Running only `test/scenarios` is enough here: the change touches only `test/scenarios/driver.ts` and `sc-05.test.ts`, and nothing outside that folder imports the driver.
- Self-check against "Done when", with known limits: yes.

## Checks

1. Harness faithful to the product. K13 and K22 are set at every first lock (`lockLoop`, `loop.ts:255`) and on every settle (`loop.ts:211`). `nightTimes` gives K13 = max(table - 2h, lock), K22 = max(table + 48h, now). The driver checks both on T2 to T5 at table - 2h and table + 48h within 1 s. Gaps: finding 2.
2. Cancel against row cleared: finding 3. K13 in `weAreHere`: K13 is always due before check-in opens (2 h against 1 h before the table), so firing it first is the real order, and `walkInOffer` returns `not_applicable` for `booked` by status.
3. Nothing weakened: `git diff 041f2282 -- apps/api/test tests` shows only additions to the driver and the one sc-05 `it.fails` to `it`. `check()` still compares the full sorted list with `toEqual`, the 1 s time check is unchanged, and no test was removed or skipped. Walks that end other than by `bookAndGo`: the sc-05 expiry walk does not account for its timers (finding 1). The other non-`bookAndGo` walks (sc-04, sc-06, shapes-bc findings, sc-19) stop at `locked` or `open` to feed a finding and never claim an end state.
4. The new asserts test something. `jobResult` reads the newest job of that kind for the plan (`jobs.id` is an identity column). Replaced timers are marked fired without a job, so the K13 and K22 jobs are the only ones of their kind for the plan. A job not yet run has a null result and the assert fails, so it cannot pass by accident. `notes` reads `payload ->> 'planId'` and type `plan_walk_in`, the key and type `walkInOffer` writes (`timers.ts:157`).
5. Counts: 6 expected fail + 10 skipped = 16 before; 15 expected fail + 1 new pass = 16 after; 42 tests in all (sc-01 6, sc-04 5, sc-05 5, sc-06 3, sc-19 4, shapes-bc 16, shipped-app 3). The nine newly running expected fails: sc-04 shorter trip, sc-05 option order and silent friend, sc-06 decided line, shapes-bc slot tie (B and C), shipped-app three. sc-05 K22 to `it` is right: the API now sets K22 at the lock and `expirePlan` expires a `locked` plan. I ran temporary copies with `it.fails` turned into `it` (not committed) to read why each fails. Each fails for the reason its comment gives: sc-04 the winner is not Baobab Terrace; sc-05 the order differs and the silent friend is not told; sc-06 the line is "Baobab Terrace won. 1 of 5 picked it."; shapes-bc B and C the stored table time is the window start, not the 18:15 slot (slots are not moved by the clock, so a fix that copies the slot would match and flip the test); shipped-app 404 on booking, `locked` after "We're here", 0 visits rows. None fails because of the harness change.
6. Rules: no workflow change, no secrets, no real people (all names made up). Commit messages name no AI vendor. The builder's hand-over names its model ("Sonnet 5.5"), as its part brief asked; no vendor name; not counted as a finding.

## Tests

`TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test TEST_DB_REUSE=1 timeout 900 npx vitest run test/scenarios` in `apps/api`, on `oracle/plscen` 763c09ad: pass.
```
 Test Files  7 passed (7)
      Tests  27 passed | 15 expected fail (42)
```
Database: a local Postgres 16 outside the repo (port 54422), PostGIS 3.4 from apt, pgvector 0.8.0 built from source (the migrations need `sparsevec`), stand-ins for the `auth`, `realtime`, `storage` and `vault` schemas and the Supabase roles, all 58 files in `supabase/migrations` applied in order. Packages built with `pnpm --filter "./packages/*" -r build` after `pnpm install --frozen-lockfile --prefer-offline` (it ended with ERR_PNPM_IGNORED_BUILDS for esbuild and sharp; nothing approved). The full `apps/api` suite, typecheck and lint were not run (the brief asked for the scenario folder only). The server I started was stopped.

Main moved to 3e2236e0 (time-of-day fix in `test/contract/wiring.test.ts` and a mobile fake). It does not touch `test/scenarios` or the code they call, so it does not affect these walks.
