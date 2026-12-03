Round: 2
Findings: 4
Blockers: 0
Majors: 0
1. [minor] supabase/tests/015_b09_api_test.sql:45 The new `trending_hourly` schedule row turns this B08 check red. It counts schedule rows not named `notify_%` and expects 5; with this branch there are 6 (auth_cleanup, overdue_promises, queue_cleanup, retention_sweep, storage_deletions, trending_hourly). I ran the file on a fresh database with every migration: `not ok 24 - five recurring jobs are scheduled`, have 6, want 5 (34 of 35 pass). main still expects 5. Fix: expect 6 and call it "six recurring jobs", or add `and name <> 'trending_hourly'` to the filter. It is a test file, not a migration, so it may be edited. Do it before this branch reaches main.
2. [minor] supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql:112 The people count adds outside voices row by row. `ranking.buzz_observations` keeps one row per voice per day (unique on kind, item, source, channel, day, voice_key), so one outside account that mentions a place on three days counts as three people and alone meets `min_people` 3. Attack run: one voice_key, one mention a day on days 1 to 3, gives `people = 3`, `minPeople = 3`. With one Plansy account adding a second signal (a save and one day of link-outs: total 5, two signals, people 4), one person with a social account and an app account still puts an item on the list and in the queue, which is what finding 7 was meant to stop. The human queue still stands in the way while auto publish is off. Fix: for mentions count distinct `(source_id, voice_key)` once over the window; for posters (`voice_key = '*'`) take the largest daily `voices`, not the sum. Add a test: one voice on three days gives 1, not 3.
3. [low] supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql:25 A very large `min_people` in app_config (over 2147483647, for example 3e9) overflows the `::int` cast before `least(..., 1000)` caps it. Attack run: `ERROR: integer out of range` in `ranking.trending_inputs`, so every hourly run would fail until the value is fixed. Only staff can set it, and `window_hours` already has the same pattern. Fix: cap as numeric first: `least(greatest((cfg ->> 'min_people')::numeric, 1), 1000)::int`.
4. [low] oracle/pltrend@48654d92 (merge commit message) The merge of the fix is titled "Merge claude/pltrend-fix1a-a1-pgmkia into oracle/pltrend", which names the AI vendor in a commit on the branch (repo CLAUDE.md rule 8, decision 146). The orchestrator made this merge, not the fix. No code, comment or other commit in the diff names the vendor. Fix: when this branch goes to main, squash or reword so the vendor's name does not reach main's history, and name cloud branches `cloud/...`.
Tests: pass
Verdict: minors only

Base: `oracle/pltrend` is still at 48654d92 (local and `origin/oracle/pltrend`); it has not moved past the reviewed head. I read only the fix diff `git diff 404339e9 48654d92` (25 files) and the code around it.

## Findings 1, 2 and 3 of round 1

**Finding 1 (blocker, hourly job never ran): fixed.**
- Migration `20261206160000_pltrend_02_trending_schedule.sql` adds the row `trending_hourly`, kind `ranking.trending_hourly`, every 1 hour, first run five past the next hour, `on conflict do nothing`. The kind passes the `job_schedules` kind check. `apps/api/src/worker/handlers.ts` spreads `trendingJobHandlers`, keyed by the same constant `TRENDING_JOB`.
- Interval and first run: the worker sets `next_run_at = now() + every` when it queues the job, in the same transaction, so a run happens every hour. The job scores the hour that has started (`hourOf(new Date())`), as the "Run now" path does.
- Repeat in the same hour: `ranking.store_trending` pins the run to the hour and the open-entry unique index stops a second queue row. `pltrend_001` checks 26 to 28 and the API test "the same hour twice queues nothing twice" pass.
- A failing run: `Worker.runJob` catches the error and retries with backoff (at most 3 tries, `dedupeKey schedule:trending_hourly`). The schedule was already moved on when the job was queued, and the other jobs in the tick still run. A retry gives way to the next hour's fresh job.
- Evidence: `pltrend_002_schedule_test.sql` 8 of 8; `apps/api/test/worker/trending-job.test.ts` 8 of 8, where `new Worker(env.deps).tick()` turns the due schedule row into a job, the job is `done`, a run is stored and a place waits in the queue.

**Finding 2 (blocker, no staff screen): fixed.**
- `apps/admin/app/(console)/trending/page.tsx` exists, and SCREENS has `trending` for curator, ops and founder.
- Enforced on the server, not only in the menu. The page calls `requireStaff("trending")`, which answers not found for any other role. `listTrending` and `decideTrending` check the role again on the server, and the API routes carry `staffRoles: ["curator","ops","founder"]` in `packages/contracts/src/routes.ts:271-276`. The database functions check the role a third time (`pltrend_001` checks 34 and 35, admin `test/db/trending.test.ts`).
- "Run now" for ops and founder only: `refreshTrending` checks `canRunTrendingNow` on the server, and the API route has `staffRoles: ["ops","founder"]` (`routes.ts:277`). The button is shown only to those roles.
- Without `ADMIN_API_URL`: "Run now" answers "Run now needs the API (ADMIN_API_URL). The worker still runs the job every hour." The queue is read from the local database on a developer machine. With neither the API nor a local database set, the page shows "No API is set (ADMIN_API_URL)." in an alert.
- Evidence: admin unit `test/unit/trending.test.tsx` 16 of 16; admin `test/db/trending.test.ts` with `rights.test.ts` 42 of 42.

**Finding 3 (major, link-out taps carried no ID): fixed in this task's code. The intake route is still missing, and that belongs to B09.**
- `EventScreen.tsx` passes `{ eventId }` on both `ticket_link_tapped` and `outbound_link_tapped`. `PlaceScreen.tsx` (directions) and `sheets.tsx` (website, call) pass `{ placeId }`. `track()` merges refs into `event_id` / `place_id` (`packages/analytics/src/client.ts:99-100`).
- Mobile `screens.test.tsx` checks the IDs on each of the three taps. These checks would fail without the fix.
- The builder's claim is confirmed: there is no `POST /v1/events` in the API. No route in `apps/api/src` or `packages/contracts/src/routes.ts` calls `private.track_events`. Only `packages/analytics` names `TRACK_PATH = "/v1/events"`. So in real use the app's batches never reach `events_raw`, and link-outs add nothing to Trending yet. Saves, Takes, RSVPs, buzz and new sources do count.
- This is already tracked as B09's job (`STATUS.md:1508` and `:2446`). Building a public write route with privacy weight is outside this task's list. So I count finding 3 as fixed within this task. Link-outs start counting when B09 adds the route, with no change here.
- The finding 3 tests send `track()` output straight to `private.track_events` with the service key. That proves the client to database contract: refs, the pseudonym, `trending_inputs` counting a link-out. It does not prove the HTTP path, because that path does not exist yet.

## Minors 4, 7, 9 and 10 (claimed fixed)
- 4 (RSVP kind and ID): fixed. Kind and ID now use the same order, event first. `pitches_one_target` already stops a pitch naming both; `pltrend_003` checks 1 to 6 pass.
- 7 (minimum number of people): fixed for Plansy accounts. Each account counts once over the window, however many signals it sends (attack in `pltrend_003` checks 8 to 11; ranking `test/db/trending.test.ts`). Outside voices can still be counted once a day: see finding 2 above.
- 9 (Tonight strip): fixed. See the strip checks below.
- 10 (web test not in the run): fixed. `apps/web/vitest.config.ts` includes `app/[(]consumer[)]/**/*.test.tsx` with automatic JSX. The only file it adds is `app/(consumer)/explore/trending.test.tsx`: 10 of 10.

Minors 5, 6, 8 and lows 11 to 13 were left on purpose. The fix did not make any of them worse.

## "Look for" 5, item by item
- `POST /v1/events` missing: confirmed. Finding 3 is fixed within this task; the route is B09's and already in STATUS. No new finding.
- `015_b09_api_test.sql:45` turned red: confirmed by a run. Finding 1 of this round.
- Schedule kind and handler key, interval, first run, repeat in the same hour, failing run: checked, no finding (see finding 1 above).
- Admin rights: curator, ops and founder only, on the server for the page and the actions; "Run now" for ops and founder on the server; behaviour without `ADMIN_API_URL`: checked, no finding (see finding 2 above).
- Migration `20261206160100` against the version it replaces (`20261204130000:112-218`). The trust filter (`trust_score >= min_trust`), active status, the time window, the buzz filters (self, paid, suspect, opted-out or paused source) and the `trending_live` gate are all kept. It is still `security definer` with `set search_path = ''`. `create or replace` keeps the grants (service key only; `pltrend_003` check 19). It only adds `people` and `minPeople` keys, and the only caller (`runTrendingHourly`) reads them as optional. Both stamps (20261206160000, 20261206160100) sort after every earlier migration on this branch and on `origin/main` (latest there: 20261205130000). Checked, no finding.
- `min_people` rule: one account with many signals counts as one (checked). Outside voices are counted once per day each: finding 2. An event's listing sources count as people, but sources alone cannot list an event (`minSignals` 2 needs a second kind of signal). Three outside listings plus one account's taps can list it. That is real outside evidence, and the builder documented it, so no finding. A missing value gives 3, a non-number gives 3, 0 or less gives 1 (`pltrend_003` checks 16 to 18). A very large value stops the job: finding 3.
- Tap refs. A ticket tap sends two events, but both map to the signal `link_out` and `own_one` keeps one per person, item, signal and day, so it counts once. A signed-out tap has no `pseudo_user_id`, so the join to `pseudo.pseudonym_keys` drops it. A tap on an unknown ID fails `trending_live`. The API test covers all three. Checked, no finding.
- Finding 3 tests skip the HTTP route: they prove the contract, not the real path, because the route does not exist (above). No separate finding.
- Tonight strip. Both kinds empty: the strip is hidden. Only places: it opens on Places, the switch stays, and Events shows "No events are trending yet. Places are." Only events: Places shows the matching note and the switch stays. Switching back and forth: the person's pick wins. Data arriving late: while one kind is empty and the other is still loading, it shows "Loading" rather than an empty note, then picks the kind with items. If the other kind fails to load, the note for the empty kind shows. On Explore (not compact) only the chosen kind loads, as before. Checked, no finding. Two new mobile tests cover the one-kind cases.
- Rules. No personal data (made-up cities, people and `example.test` emails). No secrets or hard-coded paths. No workflow or `.github` change. No `main` change. Both migrations are new files. No vendor name in code or comments. The only vendor mention is in the orchestrator's merge commit: finding 4.
- Extra work beyond the findings: the `rights.test.ts` change lets the two Trending database functions pass the rights check, which they need. Nothing else extra.

## Tests run (server jenga-cloud, real Supabase image, my own databases built with `apps/api/scripts/test-db.sh`, 46 migrations)
- `packages/ranking/sql-tests/pltrend_002_schedule_test.sql`: 8 ok, 0 not ok.
- `packages/ranking/sql-tests/pltrend_003_people_rsvp_test.sql`: 19 ok, 0 not ok.
- `packages/ranking/sql-tests/pltrend_001_trending_test.sql`: 56 ok, 0 not ok.
- ranking `vitest run test/trending.test.ts`: `Test Files 1 passed (1)`, `Tests 27 passed (27)`.
- ranking `vitest run --config vitest.db.config.ts test/db/trending.test.ts` (fixtures loaded): `Tests 5 passed (5)`.
- api `vitest run test/worker/trending-job.test.ts`: `Test Files 1 passed (1)`, `Tests 8 passed (8)`.
- admin `--project db test/db/trending.test.ts test/db/rights.test.ts`: `Test Files 2 passed (2)`, `Tests 42 passed (42)`.
- admin `--project unit test/unit/trending.test.tsx`: `Tests 16 passed (16)`.
- mobile `vitest run src/features/explore/__tests__/screens.test.tsx`: `Test Files 1 passed (1)`, `Tests 36 passed (36)`.
- web `vitest run "app/(consumer)/explore/trending.test.tsx"`: `Tests 10 passed (10)`.
- Extra, to check a claim: `supabase/tests/015_b09_api_test.sql` alone: 34 of 35, check 24 fails (finding 1).
- Attack probe (scratch SQL, rolled back): one outside voice on three days gives `people` 3; `min_people` 3e9 gives `integer out of range`.
- Not run: the full suites (the brief forbids it); `supabase test db` as a whole; lint and typecheck. None was needed for the targeted set.
