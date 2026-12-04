Round: 2
Findings: 5
Blockers: 0
Majors: 2

Scope: only the fix diff `git diff 4e98557f..76d801bf`, plus a short re-run of round 1's attacks. Base: oracle/pex33 at 76d801bf.

## Round 1 blockers and majors

- Major 1 (compact endpoint, rain chance always null): **still open in effect.** The URL is now `/complete` (weather.ts:25), and a test checks it. But MET Norway's data model page (docs.api.met.no/doc/locationforecast/datamodel) shows that `probability_of_precipitation` exists only in the "Nordic region forecast". Its "Global forecast" chart lists only `next_1_hours precipitation_amount`, with no rain chance in any period. Nairobi is outside the Nordic area, so it gets the global forecast. So `rain_chance_pct` will still be null in Nairobi, and the round 1 case still fails: 80% chance of 0.6 mm at 15:00 does not lower an outdoor park. The new test at weather.test.ts:287 passes only because its body is made up and includes a chance that the global forecast does not send. See finding 1.
- Major 2 (forecast of any age used): **fixed.** `HourForecast.fetchedAt` is required (context.ts:29). `isFresh` (context.ts:139) refuses a forecast older than `maxAgeHours` (default 6, also in the migration row), one with no readable time, and any call with no `now`. `contextFactor` applies the rain rule only when the forecast is fresh (context.ts:206). `ApplyContextInput.now` is required, and `parseForecast` stamps every hour with the run time (weather.ts:150). A 304 still moves `fetched_at` for all of the city's rows (`touch`), so unchanged data stays fresh. Re-run attack: the job stops, or MET returns 403. No row is touched, so after 6 hours the rain rule does nothing. Tests: "a forecast 7 hours old changes nothing" and "applyContext: a stale forecast changes no score" pass.
- Major 3 (nothing that touches the database has run): **still open.** `apps/api/test/worker/weather-store.test.ts` now covers the asked checks: save twice, `meta` newest, `touch` moves two columns only, the 24-hour delete, and `cities`. Reading it, the queries and expectations look right: the column names are camel-cased by `connect` (db.ts:68), `numeric` is compared through `Number`, and the city insert fills every not-null column. But it has never run, and neither has `supabase/tests/pex_city_context_test.sql`. This session has no Docker daemon either. See finding 2.

## Findings

1. [major] apps/api/src/worker/weather.ts:147 and packages/ranking/src/context.ts:124 (`isRain`). The rain chance rule still cannot fire in Nairobi. MET Norway gives `probability_of_precipitation` only for Nordic locations. Its global forecast has only `precipitation_amount` in `next_1_hours`. So the shipped `rain_chance_pct: 60` is dead for the launch city, and only `rain_mm >= 1` can lower an item. Light rain with a high chance (80% of 0.6 mm) changes nothing. Caveat: the data model charts are dated 2020, and this was read from the docs, not from a real answer. Suggested fix: take round 1's other option, a lower `rain_mm` threshold (say 0.2 to 0.5), and keep the chance rule as a bonus where the source gives it. Before the switch goes on, record one real `complete` answer for Nairobi and add it as a test body.
2. [major] apps/api/test/worker/weather-store.test.ts:1 and supabase/tests/pex_city_context_test.sql. The database tests have still never run (round 1 major 3; decision 144 (6) wants the count lines). Suggested fix: on jenga-cloud run `pnpm db:start`, then `bash apps/api/scripts/test-db.sh`, then `pnpm --dir apps/api exec vitest run test/worker/weather-store.test.ts`, then the pgTAP file. Paste each count line.
3. [minor] apps/api/src/worker/weather.ts:27 (`MIN_INTERVAL_MS`, round 1 code, not in this diff). MET's documentation page says the global forecast is updated every 6 hours. It also says: "Identical requests should not be repeated more often than every 30 mins for the Nordic region, or every 3rd hour for the rest of the world." The job waits for `Expires`, but when `Expires` is missing or earlier it asks Nairobi every hour, which breaks that rule. Suggested fix: use a 3-hour floor for locations outside the Nordic area, still within "at most one call per city per hour". That stays inside the 6-hour freshness limit, because a 304 refreshes `fetched_at`.
4. [low] packages/ranking/src/context.ts:139 (`isFresh`). A `fetchedAt` any distance in the future counts as fresh, so a row stamped by a wrong clock would never go stale. Suggested fix: also refuse a `fetchedAt` more than an hour ahead of `now`.
5. [low] packages/ranking/src/context.ts:226. Nothing reads `city_context` yet. The 6-hour rule works only if the future Explore reader maps each row's `fetched_at` into `HourForecast.fetchedAt` and passes the request time as `now`. Suggested fix: when that reader is built, add a test from a stored row to the score.

## Tests run in this session

- `pnpm --filter @tonightly/ranking exec vitest run test/context.test.ts`: `Test Files  1 passed (1)`, `Tests  43 passed (43)`.
- `pnpm --dir apps/api exec vitest run --config src/worker/test/vitest.config.ts`: `Test Files  1 passed (1)`, `Tests  23 passed (23)`.
- `pnpm --filter @tonightly/ranking typecheck`: pass (no errors after `tsc --noEmit`). The workspace packages geo, fixtures and huddle-engine were built first.
- `pnpm --filter @tonightly/api typecheck`: pass (no errors after `tsc --noEmit`).
- NOT RUN (no Docker daemon, so no database): `apps/api/test/worker/weather-store.test.ts` and `supabase/tests/pex_city_context_test.sql`. Not counted as passed.

Checks on the diff: the tests were not weakened (the existing cases now pass `NOW` with a fresh `fetchedAt`). The migration was edited in place, but it is not on `main` yet. No secrets, personal data or hard-coded paths. No workflow changes.

Tests: pass (the database tests were not run)
Verdict: fix needed
