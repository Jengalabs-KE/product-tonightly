Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 1: Tilly's four event reads (find by title, events at a venue, event cards, `stillShowable`) now use `private.event_is_live(e.id)`; the service key gets execute on `event_source_live`. Major 2: `private.plan_kept_place` now counts only running plans (not happened, cancelled, expired, or more than 12 h past their night), the winning pitch (`plans.decided_pitch_id`) or an active pitch before any winner, live booking states, and members who are not "out". Search and nearby (`searchPlaces`) and trending place cards now filter to live places.
Files changed: apps/api/src/modules/ask/catalog.ts, apps/api/src/modules/ask/stream.ts, apps/api/src/modules/places/routes.ts, apps/api/src/modules/places/trending.ts, supabase/migrations/20261209130500_pu2_01_source_quality.sql, apps/admin/test/db/sourcequality.test.ts, apps/api/src/modules/ask/test/event-source-switch.test.ts (new), apps/api/test/contract/places-switched-off-search.test.ts (new), .handover/pu2-fix2.md
Wiring files touched: none. The function signatures did not change, so `db-unapply.sh` and `b08-suite.sh` already drop `plan_kept_place` and `event_source_live`. The new service_role grant goes with the function when it is dropped. The pgTAP coverage test checks the `authenticated` role only, so it stays right.
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass. 5 files, 86 tests.
- `pnpm --filter @tonightly/admin typecheck`: pass.
- `pnpm --filter @tonightly/api lint`: pass (no output after `eslint .`).
- `pnpm --filter @tonightly/api typecheck`: FAILS, 153 errors, the same 153 with my changes stashed. Cause: `@tonightly/huddle-engine` and similar workspace packages do not resolve in this cloud session, so implicit-any errors follow. None come from lines I changed.
- No Postgres server in this session (only the psql client), so the new SQL and every database test were NOT run.
- Owed to the server gate: `npx vitest run --config src/modules/ask/vitest.config.ts` (new file `event-source-switch.test.ts`); `apps/api/test/contract/places-switched-off-search.test.ts`; `pnpm --filter @tonightly/admin test:db -- test/db/sourcequality.test.ts test/db/quality.test.ts test/db/rights.test.ts`; pgTAP `supabase/tests/001_coverage_test.sql`; `apps/admin/scripts/b08-suite.sh`.
Self-check against the brief (none of the database-backed lines has been run):
- Find by title, events at a venue, event search (through `eventsByIds`) and `stillShowable` drop a paused or opted-out source's event: the four queries now call `private.event_is_live`. Tests: `event-source-switch.test.ts`, one case per path, plus a case that the event returns when the source is switched on again.
- An event with a live source, a mix of paused and live sources, or no source row still shows: same file.
- A switched-off place is not in search by name or nearby, even for a plan member: `searchPlaces` has `listing_status = 'live'`; test in `places-switched-off-search.test.ts`. The member can still open it with `getPlace`; a signed-out visitor and a stranger get 404.
- Winning pitch, or an active pitch before any winner, keeps it: `sourcequality.test.ts` case.
- Happened, cancelled and expired each end it, as does more than 12 h past the night: one case each.
- A losing active pitch does not keep it, and the winner does. Each of the ten terminal booking states does not keep it; a confirmed booking does. One case each.
- A member who is "out" does not read it. A stranger, a signed-out visitor and a member of another plan do not (existing case kept).
- Staff-hidden and takedown-held cases are kept as they were. I added a case for a place merged away.
Known limits: The 12-hour grace is my choice; the brief left the time to me. A plan with no window and no date has no time limit. A plan locked and then re-picked has `decided_pitch_id` cleared, so active pitches count again (that is the intended "still open" case). `stillShowable` and the Ask reads call `event_is_live`, which the service key already had execute on (B08 grants it to all private functions), and I granted `event_source_live` to service_role in the migration; both untested here. `searchPlaces` now hides hidden places from staff searching too. I did not run the SQL anywhere.
What is left or risky: Findings 3 to 7 untouched, as the brief says. Please run the owed database tests on the server before trusting the SQL; the grant to service_role and the window arithmetic are the parts most worth checking.

## Founder said
nothing
