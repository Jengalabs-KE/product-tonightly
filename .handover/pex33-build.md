Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Pure rules (`context.ts`): rain in an item's hour lowers an outdoor item, after dark lowers daytime-only outdoor items, by a factor that never goes under 0.3; off by default. Sunrise and sunset are worked out in code.
The weather job (`weather.ts`): fetch, clock and store are injected; off unless `WEATHER_ENABLED=on`, no call without `WEATHER_USER_AGENT`; at most one call per city per hour; obeys `Expires`; sends `If-Modified-Since`; a 304 keeps the stored hours; a 429, 5xx or network error is not retried and logs the status only. Registered in `handlers.ts`.
Migration `city_context` (safe to run twice, RLS: service role writes, anon and signed-in read), an off setting row `ranking.context`, and an hourly schedule row; pgTAP test written, not run.
Files changed:
- packages/ranking/src/context.ts (new)
- packages/ranking/src/index.ts (export lines)
- packages/ranking/test/context.test.ts (new)
- apps/api/src/worker/weather.ts (new)
- apps/api/src/worker/handlers.ts (one import, one spread line and a comment)
- apps/api/src/worker/test/weather.test.ts (new)
- apps/api/src/worker/test/vitest.config.ts (new)
- supabase/migrations/20261208120000_pex_33_city_context.sql (new)
- supabase/tests/pex_city_context_test.sql (new, not run)
- .handover/pex33-build.md
Wiring files touched: packages/ranking/src/index.ts (exports only), apps/api/src/worker/handlers.ts (import and spread only)
Tests run and result:
- `pnpm --filter @tonightly/ranking exec vitest run test/context.test.ts`: pass. "Test Files 1 passed (1), Tests 35 passed (35)"
- whole ranking unit run (`pnpm --filter @tonightly/ranking exec vitest run`): pass. "Test Files 12 passed (12), Tests 261 passed (261)"
- `cd apps/api && timeout 900 pnpm exec vitest run --config src/worker/test/vitest.config.ts`: pass. "Test Files 1 passed (1), Tests 21 passed (21)"
- `pnpm --filter @tonightly/ranking typecheck` and `pnpm --filter @tonightly/api typecheck`: pass (no output after `tsc --noEmit`). First run failed on missing built sibling packages (`@tonightly/geo`, `huddle-engine`, `fixtures`, `contracts`, no `dist` in a fresh clone), nothing to do with my files. I ran `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine --filter @tonightly/fixtures --filter @tonightly/contracts build` (output is git-ignored) and both typechecks were then clean.
- `pnpm --filter @tonightly/ranking lint` and `pnpm --filter @tonightly/api lint`: pass (no output after `eslint .`)
- NOT RUN (need a database): `supabase/tests/pex_city_context_test.sql`, the api's db tests, and the SQL in `dbWeatherStore` (the four queries in `weather.ts`). turbo was not needed; no CI, no `gh workflow`.
- `git diff e5260c0 HEAD -U0 | grep -nE "@[a-z0-9-]+\.(com|co|ke)"`: no matches.
Self-check against the brief:
- Rain at 15:00 lowers an outdoor item, indoor unchanged: `context.test.ts`, "rain at 15:00 lowers an outdoor item" (factor 0.7) and "an indoor item is unchanged in the same rain" (1). Fixed clock, Nairobi, 2026-12-05.
- Switch off, no call: `weather.test.ts` "with the switch off, no call is made": fake fetch called 0 times and the store is not even asked.
- Empty User-Agent, no call: "an empty or missing User-Agent means no call" (null, "" and spaces), result `{ skipped: "no_user_agent" }`.
- At most one call per city per hour, `Expires` obeyed: "two runs inside the hour give one call", "each city is its own call, once an hour", "no call before Expires, even when the stored forecast is over an hour old", and the one-hour floor when `Expires` is missing. A failed city is also held to one call an hour (503 test).
- No forecast means unchanged, no card dropped: "no forecast: unchanged", "a forecast for another hour: unchanged", `applyContext` keeps every row in the same order, and "the worst case never reaches zero" (floor 0.3).
- After sunset: "a daytime-only outdoor item is lowered after sunset" (factor 0.5), also before sunrise; not in daylight; indoor unchanged.
- Sunrise and sunset check: Nairobi (-1.29, 36.82) on 2026-12-05 is within 5 minutes of 03:17:25Z and 15:29:08Z. **These reference values are COMPUTED, not SOURCED**: I worked them out with a different method (NOAA Julian-day equations) in a throwaway script; they are not from an almanac or a website. The test comment says the same.
- Migration safe to run twice: read by eye. `create table if not exists`, `create index if not exists`, `drop policy if exists` then `create policy` (my own policy), both inserts `on conflict do nothing`. It changes no existing row. The pgTAP file re-runs the real migration file with `\ir` and checks nothing changed. Written, NOT RUN.
- No email, contact or key in any file: the diff grep shows none. The only User-Agent in tests is "TestAgent/0.0 (test run only)".
- Lint and typecheck pass (see above). This hand-over is pushed.
Known limits:
- The parser for the MET Norway `compact` body was written from the documented shape and tested only against a made-up body. I did not call the real API (no network call, by design). Nobody has checked that `probability_of_precipitation` appears in the `compact` format; if it does not, rain chance stays empty and the rain rule uses the 1 mm threshold only.
- The "asked in the last hour" guard for failed calls lives in the worker process's memory. A worker restart forgets it, so a restart right after a failure can cost one extra call.
- `dbWeatherStore` (the SQL) has no test here; the later server part must run it against a database. It does one insert per hour row (up to 48 per city per run).
- `ExploreCandidate` in `explore.ts` has no `setting` or `daytimeOnly` field (only `ExploreFilters.setting` exists). `contextFactor` and `applyContext` take their own `ContextItem` type, which `ExploreCandidate` will fit once it carries those fields.
- The factor is not yet used in Explore: `explore.ts` and the API are off limits for this part.
- Sunrise and sunset are good to a few minutes between 60 degrees north and south.
- The weather job reads `WEATHER_ENABLED` and `WEATHER_USER_AGENT` straight from `process.env` in `weather.ts`, because `config.ts` and `.env.example` are off limits for this part.
- One process slip: I changed `supabase/tests/pex_city_context_test.sql` once with a short Python script instead of the Edit tool. The file content is as intended.
What is left or risky:
- `apps/api/src/config.ts`: add `weather: { enabled: boolean; userAgent: string | null }` to `Config`, read from `WEATHER_ENABLED` (on only when exactly `on`) and `WEATHER_USER_AGENT`, and let `weatherJobHandlers` read them from `deps.config` instead of `process.env`.
- `apps/api/.env.example`: add two lines, `WEATHER_ENABLED=` (empty means off) and `WEATHER_USER_AGENT=` (empty means no call, no default). Do not put a real contact in the file.
- `packages/ranking/src/explore.ts`: add `setting?: "indoor" | "outdoor" | null` and `daytimeOnly?: boolean | null` to `ExploreCandidate`.
- Wiring: where Explore's candidates are scored (the API's explore route or `client.ts`), read `app_config` `ranking.context` with `parseContextSettings`, read this city's `city_context` rows for the window, and call `applyContext(candidates, { forecasts, daylightOn, timeZone, atOf, settings })` before `applyExploreRules`. Tilly and Ask use the same call. Show the `credit` line wherever weather is shown.
- Run `supabase/tests/pex_city_context_test.sql` and the `dbWeatherStore` queries on the server where Docker is. The migration number `20261208120000` must still sort after the latest migration on main.
For Nilay:
- MET Norway's terms (https://api.met.no/doc/TermsOfService and https://api.met.no/doc/License) must be read and accepted by you before the switch is turned on. The source note says the terms must be read, understood and accepted by a person in authority before any use. Nothing in this part says you have done that.
- You also choose the company contact for the User-Agent. It must name us and carry a company contact (an address or a web page with contact details); fake names are not allowed. It goes in `WEATHER_USER_AGENT` on the worker, never in git.
- Until both are done, the job stays off: no `WEATHER_ENABLED=on`, no call, nothing stored. The ranking setting `ranking.context` also ships off. Credit and licence link (NLOD 2.0, CC BY 4.0) must be shown wherever weather is used. Cost: none (free, open data, no key, no account).
Blocked on (only if blocked): nothing

## Founder said
nothing
