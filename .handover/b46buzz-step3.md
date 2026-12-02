Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium

What I did: Steps 1 and 2 were already on `main` (squash 8ea00e6), identical to `cloud/tonightly-buzz`, so there was nothing to bring in. Step 3 adds four things: the hourly job (`wh_export.refresh_buzz_hourly` plus the warehouse command `buzz-hourly`); the discovery writer for ticket, press and poster signals (`writeDiscoverySignals`); the card label, detail line and "Where this buzz comes from" sheet in both UI kits (`ranking.buzzSheet` decides the sheet's words); and docs/product/19 updated to say what is built.

Files changed:
- supabase/migrations/20261203123000_b46_02_buzz_hourly.sql (new: `ranking.buzz_runs`, `wh_export.refresh_buzz_hourly`)
- packages/ranking: src/buzzSignals.ts, src/buzzSheet.ts (new); src/index.ts (exports); README.md; sql-tests/b46_002_buzz_hourly_test.sql; test/buzz-signals.test.ts, test/buzz-sheet.test.ts, test/db/buzz-signals.test.ts
- services/warehouse: tonightly_warehouse/buzz_hourly.py (new), tonightly_warehouse/__main__.py (`buzz-hourly` command), tests/test_buzz_hourly.py, README.md
- packages/ui-web/src/buzz/ and packages/ui-native/src/buzz/: Buzz.tsx, types.ts, states.ts, stories.tsx, index.ts, buzz.test.tsx, vitest.config.ts
- docs/product: 19-social-buzz.md, 05, 16, 18, 03, 00-INDEX
- .handover/b46buzz-step3.md

Tests run and result:
- `pnpm install --frozen-lockfile`: pass. Before the ranking tests I ran `pnpm --filter @tonightly/geo --filter @tonightly/fixtures build`. In a fresh checkout `buzz.test.ts` and `client.test.ts` cannot resolve `@tonightly/geo` until it is built; turbo normally builds it first. This is a base set-up issue, not a test failure.
- `pnpm --filter ./packages/ranking test`: pass
  ` Test Files  8 passed (8)` / `      Tests  85 passed (85)`
- ranking, ui-web, ui-native `typecheck` and `lint`: all pass (tsc --noEmit and eslint print nothing, exit 0)
- `pnpm --filter ./packages/ui-web test` (unchanged suite): ` Test Files  5 passed (5)` / `      Tests  294 passed (294)`
- `pnpm --filter ./packages/ui-native test` (unchanged suite): ` Test Files  6 passed (6)` / `      Tests  348 passed (348)`
- ui-web buzz: `vitest run --config src/buzz/vitest.config.ts`: `      Tests  9 passed (9)`
- ui-native buzz: `vitest run --config src/buzz/vitest.config.ts`: `      Tests  8 passed (8)`
- services/warehouse pytest, unit (`-m "not integration"`; Python 3.13 venv, pinned requirements-dev): `49 passed, 14 deselected in 2.40s` (base was 43 passed)
- services/warehouse `ruff check tonightly_warehouse fixtures tests`: `All checks passed!`
- Database checks, on a local Postgres 16 in this container (unix socket only, rolled back, made-up data). Every migration applied except the four b25 search files and the b26 and later migrations that need them: apt pgvector has no `sparsevec`, and building pgvector from source was refused here. The B46 migrations need none of them.
  - pgTAP `b46_001_buzz_test.sql` (steps 1 and 2): `42 ok, 0 not ok`
  - pgTAP `b46_002_buzz_hourly_test.sql` (new): `19 ok, 0 not ok` (1..19)
  - `test/db/buzz-signals.test.ts` (the writer against the database): `      Tests  2 passed (2)`
  - warehouse `tests/test_buzz.py tests/test_buzz_hourly.py` with the integration test against that database: `11 passed in 0.23s`
- Not run: the full B25 database suite and warehouse integration suite on the fixture world (they need Docker and the full stack, which this container lacks). Run them on jenga-cloud before merge.

Self-check against the brief:
- Steps 1 and 2 are on the branch and their tests pass. They have been on `main` since 8ea00e6. `git diff HEAD origin/cloud/tonightly-buzz -- <the 18 paths>` is empty. ranking `buzz.test.ts` passes (in the 85 above); warehouse `test_buzz.py` passes (in the 49 and the 11); pgTAP b46_001 gives 42 ok.
- The hourly job recomputes buzz and is idempotent. pgTAP b46_002 checks it: the same hour twice gives identical `ranking.buzz` rows and counts, with runs going 1 then 2; a late older hour is skipped and rolls nothing back; a future hour is refused. The warehouse test `test_the_job_rebuilds_buzz_from_observations_and_repeats_safely` runs the real job as `tonightly_warehouse` and checks the same, and the unit tests cover the hour pinning and the host lock.
- Ticket, press and poster signals land in buzz_observations with their source. `test/db/buzz-signals.test.ts` writes all three through `writeDiscoverySignals` and reads them back joined to `public.sources`. It checks that a paused source is skipped, a repeat run is identical, and a ticket signal becomes Selling fast with the seller's name. The unit tests cover the shapes, fingerprints and refusals.
- The card label and the sheet render for no buzz, rising and hot. One story per state in `src/buzz/stories.tsx` of both kits, and `buzz.test.tsx` in both kits tests none, held, hot, rising, Selling fast and Saved on Plansy. ranking `buzz-sheet.test.ts` pins the same sentences to `ranking.buzzText` and `ranking.buzzSheet`.
- No Instagram, Facebook or TikTok fetching code exists. `git grep -n -i -E "(graph\.facebook|graph\.instagram|instagram\.com|facebook\.com|tiktok\.com|open\.tiktokapis)" -- "*.ts" "*.tsx" "*.py" "*.sql" "*.js" "*.mjs"` finds in my files only the writer's block-list (`packages/ranking/src/buzzSignals.ts:95`) and the tests that prove it refuses those sites. The other repo hits are not fetching: block-lists in services/discovery and services/agents, outbound "Instagram" links a person taps on apps/web and apps/mobile place pages, and the WhatsApp Cloud API's `graph.facebook.com` address in services/whatsapp and apps/api. `git grep -E "(fetch\(|axios|httpx|requests\.|urlopen|https?\.get)"` over every file I added finds nothing (exit 1).
- The hand-over says `Status: finished` and is pushed: this file, in the last commit on `claude/b46buzz-step3-a1-4pqw9z`.

Known limits:
- The buzz components are not yet exported from each kit's `src/index.ts` or added to the gallery, because those files are outside this part's list. The integrator adds `export * from "./buzz";` and `...buzzStories` (docs/product/19, step 3).
- The kits' vitest configs only include `test/**`, so the buzz tests run with their own config (`--config src/buzz/vitest.config.ts`). They are not in `pnpm test` until the integrator adds `src/buzz/**/*.test.tsx` to the include.
- `ui-web`'s build emits `buzz.test.js` and `vitest.config.js` into `dist/buzz`. It needs an exclude in `tsconfig.build.json`, outside this part's files. The build itself passes.
- The UI kits do not depend on `@tonightly/ranking`, so `types.ts` repeats the `BuzzText` and `BuzzSheet` shapes, and `states.ts` repeats the sentences. A ranking test pins those sentences so drift is caught on the ranking side only.
- The flame icon is Phosphor `Fire`, imported straight in `src/buzz`, because the kit's Icon set has no flame and Icon.tsx is outside this part's files.
- The writer is TypeScript. `services/discovery` is Python and outside this part's files, so calling the writer from discovery (or porting it) is left to B26.
- The hourly job pins `as_of` to the start of the hour. Signals from the first minutes of an hour count at the next run.
- No scheduler entry was added. The warehouse README tells B09 and the server to run `bin/run.sh buzz-hourly` hourly with a plain cron line (free).

What is left or risky:
- Run the B25 database suite (`test:db`, `test:sql`) and the warehouse integration suite on jenga-cloud with the full stack before merge. Locally I could not apply the b25 search migrations (no `sparsevec`).
- The integrator's three small wiring lines (kit exports, gallery stories, ui-web build exclude) and a cron line for `buzz-hourly`.

## Founder said
nothing
