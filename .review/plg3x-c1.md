Check: 1
Fixed: 2
Still open: 1
1. [fixed] major, loop.ts K8: with a live hold and the table moved an hour later, the `plan.lock_confirm` job at the capped K2 now locks the plan (`default_pick`). With the 5 new lines in `loadLoop` switched off, the same plan stays `voting`. I checked this with a throwaway debug test, not the shipped one (see 3).
2. [fixed] major, walk-in places: `loop.walkIn` is on the plan view after a member's door tap and after `markTableLost` with `by: null`, `lostBookingId` is null when no booking was confirmed, and the list goes once the plan leaves `locked` or a newer booking row exists. All 4 walk-in tests ran and pass.
3. [still open] major (new, from fix1b), K8 tests: 2 of the 4 new K8 tests fail, "lock job: ... K2 at the capped time locks the plan" and "custom deadline set before the hold". `movedPlan` moves the plan into a new city but leaves its 3 places in the old one, so every place breaks a limit, the engine returns `nothing_passes`, and the engine never locks in that case. So the test the round 1 report asked for (the lock job at the capped K2 leaves the plan `locked`) does not pass as written.
Tests: fail (76 of 78 pass; the 2 failures are item 3, a test-setup fault, not the code)

## Evidence

Base: the newest review is `.review/plg3x-r1.md` (commit 7bfec43). There is no newer `plg3x-r*` file. Diff read: `git diff 539c131a 778f6994` (code commit b2aea99).

### Test runs

All runs were on a stand-in database built here (details in `.handover/plg3x-chk.md`), with `TEST_DB_REUSE=1` and `TEST_DATABASE_URL` set on the command line.

- `timeout 900 npx vitest run test/contract/plans-booking-side.test.ts test/contract/plans-lifecycle.test.ts test/contract/bookings-self.test.ts test/contract/plans.test.ts` (in `apps/api`): `Test Files  1 failed | 3 passed (4)`, `Tests  2 failed | 76 passed (78)`. `plans-booking-side.test.ts` is 29 tests with 2 failed. The 2 failures:
  - `plans-booking-side.test.ts:327`: expected `'voting'` to be `'locked'` (the lock job test).
  - `plans-booking-side.test.ts:346`: expected `'voting'` to be `'locked'` (the custom deadline test).
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass.

### Why the 2 K8 tests fail

A throwaway debug test copied `movedPlan(20)`. It was deleted afterwards and never committed. It printed what `loadLoop`, `decideLoop` and `v2.lockStep` produced:
- With the fix: `cutoffOverride` = now minus 20 minutes (the capped cutoff, as intended), `holdConfirmBy` = now. The decision was `nothing_passes` (`no_picks_default`), because `decideSimple`'s step 1 left no place. `lockStep` gave `prompt: cutoff`, and the job result was `{ locked: false, action: "open" }`.
- With the places also moved into the test city (`update public.places set city_id = <test city>`, as `bookedPlan` already does): the decision was `decided`, `lockStep` gave `lock` with reason `default_pick`, and after the job the plan was `locked` (state_version 2).
- The same setup with the fix switched off (the `plan.cutoffOverride = capped` line skipped): `cutoffOverride` null, `lockStep` gave `prompt`, and the plan stayed `voting`.

So the code change closes K8 in the engine's lock decision. The test file needs one line in `movedPlan` to move the 3 seeded places into the new city. Without it, the two lock tests cannot pass.

### Other things checked

- **The in-memory override is never stored.** `plan.cutoffOverride` lives only on the `v2.Plan` built in `loadLoop`. `settleLoop` writes `deadline` only when `custom_deadline` is not set, and the value is the same capped one as before the fix (`loopTimes` already capped it). The custom-deadline test's "stored deadline stays as set" check ran before the failing line, and it held.
- **The engine reads `cutoffOverride` only in `cutoffOf`.** `holdOffer` returns `has_hold` before it reads `cutoffOf`, so the override cannot change the hold offer. Shape D: `cutoffOf` returns undefined, so nothing is set. No hold, or a released one: nothing is set, and the "no hold, or a released one" test passes.
- **Who sees `walkIn`.** `loopView` runs under `deps.db.service` (`read.ts`), so the `notifications_own_read` policy does not hide the offer row. Every member of the plan sees `walkIn`. It holds only public place ids and a booking id, which members can already see as plan state. I found no rule it breaks.
- **"Newer booking attempt".** It means any `bookings` row whose `created_at` is later than the offer row's. `loseTable` writes the offer in the same transaction as its other writes, so `now()` gives them the same time and they do not count as newer. That works as intended.

### Minors (not counted)

- The "deadline job" K8 test (d = 5) would also pass on the old code. The organiser is the only person and has voted, so the old code sends an `everyone_voted` lock prompt, and the test only asserts that some `plan_lock_prompt` row exists. A sharper test would assert `prompt: "cutoff"` in the payload.
- A custom deadline set before the hold: while the plan is open, the top-level `plan.deadline` in the view (`read.ts`, `effectiveDeadline`) still shows the uncapped custom time, while `loop.cutoff` shows the capped time. The two disagree on the same screen. Clients should read `loop.cutoff` for group-loop plans.
