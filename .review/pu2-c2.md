Check: 2
Fixed: 2
Still open: 0
Tests: pass

Scope: only the fix2 diff `e338723..456a4d3` on `oracle/pu2`, against round 2's two majors (`.review/pu2-r2.md`).
"Tests: pass" covers only what could run here (the admin unit tests). Every database test was NOT run: they are
listed below as owed to the server gate.

## Major 1 (Tilly's event reads skip the source switch): fixed

All four service-key event reads now call `private.event_is_live(e.id)` instead of only `e.listing_status = 'live'`:
- find by title: `apps/api/src/modules/ask/catalog.ts:339`
- events at a venue: `catalog.ts:349`
- event cards (`eventsByIds`): `catalog.ts:381`
- the last check before an answer is sent (`stillShowable`): `apps/api/src/modules/ask/stream.ts:87`

City event search (`catalog.ts:355-367`) and find by title both end in `eventsByIds`, so a paused source's event is
dropped there too. No other event read in those two files shows an event. The only other one in the Ask module,
`ask/routes.ts:43`, checks whether a reported card exists and shows nothing.

The service role can run it. The API uses `set local role service_role` (`apps/api/src/lib/db.ts:25`).
`service_role` has usage on `private` (`20261130100000_b08_01_foundation.sql:16`) and execute on `event_is_live`
(`20261130101300_b08_14_rights.sql:12-16`). `create or replace` keeps that grant. `event_is_live` is security definer,
so its inner call to `event_source_live` runs as the owner. The new grant of `event_source_live` to service_role
(`20261209130500_pu2_01_source_quality.sql:177`) is not needed for this path, but does no harm. The rights test checks
only `admin_%` functions (`apps/admin/test/db/rights.test.ts:84-90`), so the grant does not break it.

Test: `apps/api/src/modules/ask/test/event-source-switch.test.ts` has one case per path (find by title, venue, city
search, `stillShowable`), the keep cases (live source, a paused and a live source together, no source row) and the
case where the source comes back on. It would fail without the fix: the paused and opted-out events are `live`
listings, so the old filter returned them. It could not run here: its global setup needs the local Supabase database
("Container supabase_db_tonightly is not running").

## Major 2 (plans keep a switched-off place for good, everywhere): fixed

`private.plan_kept_place` (`supabase/migrations/20261209130500_pu2_01_source_quality.sql:265-288`), line by line:
- Plan state, `:274`: `happened`, `cancelled` and `expired` are excluded. That matches `plans_status_check`
  (`20261130100400_b08_05_crews_plans.sql:53`). `markHappened` (`plans/happened.ts:70`) and the K22 expiry 48 hours
  after the table (`plans/timers.ts:189`) move running plans into these states.
- Time, `:275-277`: the end of the agreed window, else the proposed window, else the day after `plan_date`, plus
  12 hours, must be later than now. `upper()` of an unbounded or empty range is null and falls through to the next
  value. A plan with neither a window nor a date has no time limit. But every create path requires both
  (`packages/contracts/src/plans.ts:217-218`, `:312-313`; `parties.ts:45`), so that case needs a legacy row.
- Member, `:278-280`: an approved member (`is_plan_member`) who has not said "out". `plan_members.state` allows
  `out` (`b08_05:82`). A signed-out visitor gets null from `auth.uid()` and fails `is_plan_member`.
- Pitch, `:281-283`: the pitch must be `active` and be the winner (`decided_pitch_id`), or no winner exists yet. Both
  locks write `decided_pitch_id` (`plans/lock.ts:110`, `plans/loop.ts:298`). A re-pick clears it (`plans/close.ts:142`,
  `votes/routes.ts:228`). No code changes the winning pitch's status at lock, so it stays `active`.
- Booking, `:284-287`: ten end states are excluded. `released` is missing (see the new minor below).

A case that still shows a switched-off place for good: I found none that normal use can reach. Search and nearby now
filter `p.listing_status = 'live'` (`apps/api/src/modules/places/routes.ts:80`); both use the same handler. Trending
place cards filter the same way (`apps/api/src/modules/places/trending.ts:53`). The place page (`routes.ts:103`) still
lets a member of a running plan open the place, which is the intended keep.

A case where a running plan wrongly loses its place: none in normal use. The cut-off is 12 hours after the end of the
window. The table time sits inside that window, or near it. The 12-hour grace is fix2's own choice; the brief left
the time open.

Tests: the new cases in `apps/admin/test/db/sourcequality.test.ts:274-357` cover the winner, an open pitch before any
winner, a losing active pitch, each of happened, cancelled and expired, more than 12 hours past the night, each of the
ten booking end states, a confirmed booking, and a member who said "out". Each would fail under the old rule, which
kept the place for any active pitch or any booking. `apps/api/test/contract/places-switched-off-search.test.ts` checks
that search by name and nearby leave the place out for a plan member, who can still open it, and that a stranger and a
signed-out visitor get 404. Neither file could run here: both need the database.

## New findings

- [minor] `supabase/migrations/20261209130500_pu2_01_source_quality.sql:285-286`. The booking end-state list leaves
  out `released`. That state ends a hold (`20261204130100_g2_02_holds_approvals.sql:47-51`; `FINAL_STATES` in
  `apps/api/src/modules/bookings/self/routes.ts:30-31`). Case: an organiser lets a hold at a switched-off place go,
  and the plan moves on. Members can still open that place until the plan ends or 12 hours after its night. The leak
  ends with the plan and the place stays out of search, so this is minor. Fix: add `released` to the list, and add it
  to the loop over end states in `sourcequality.test.ts:333`.
- No other new breakage. The migration parses with the real PostgreSQL parser (pglast 7): 33 statements (round 2's 32
  plus the new grant). All 8 function and DO bodies parse. This checks syntax only; nothing was applied to a database.
  `apps/admin/scripts/db-unapply.sh:28-39` still undoes fix2: the function signatures did not change, the policies are
  restored before the functions are dropped, and the service_role grant goes with the function.
  `supabase/tests/001_coverage_test.sql:94` already lists both functions.
- Rules: no secrets, personal data or hard-coded paths in the diff. The test data is made up (`Made-up ...`,
  `example.test`). No change to `main`, and no workflow files touched.

## Tests run here (cloud session, no Docker or Supabase)

- `timeout 900 pnpm --filter @tonightly/admin test`: pass, "Test Files 5 passed (5) / Tests 86 passed (86)".
- `timeout 900 npx vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/event-source-switch.test.ts`
  (in `apps/api`): could not run. Global setup stopped with "Container supabase_db_tonightly is not running".

## Owed to the server gate (database tests not run)

- `apps/api`: `npx vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/event-source-switch.test.ts`
- `apps/api/test/contract/places-switched-off-search.test.ts`
- `pnpm --filter @tonightly/admin test:db -- test/db/sourcequality.test.ts test/db/quality.test.ts test/db/rights.test.ts`
- pgTAP `supabase/tests/001_coverage_test.sql`
- `apps/admin/scripts/b08-suite.sh`
