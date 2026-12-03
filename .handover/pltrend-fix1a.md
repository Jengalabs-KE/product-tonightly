Status: finished
Model and effort I ran as: fable, medium

## What I did
- Trending now refreshes every hour: a schedule row and a worker handler under the same kind name. Staff have a `/trending` screen with one-tap Publish and a "Run now" button.
- Ticket, menu, booking and directions taps on event and place screens now carry the item's ID, so they count as signals. The web Trending test runs in the normal web test script.
- Minors 4, 7 and 9 are fixed with tests. Started from `oracle/pltrend` at 404339e.

## Findings

| Finding | Severity | Change | Test |
| --- | --- | --- | --- |
| 1 | blocker | New migration adds the `trending_hourly` schedule row (kind `ranking.trending_hourly`, every hour, first run at five past the next hour). The API worker has a handler under the same kind that runs `runTrendingHourly`. | `packages/ranking/sql-tests/pltrend_002_schedule_test.sql` (8 checks). `apps/api/test/worker/trending-job.test.ts`: "the schedule row and the handler use the same kind name", "a due schedule runs the job: a run is stored and a waiting item is queued with reasons", "cold start…", "the same hour twice queues nothing twice". |
| 2 | blocker | New page `apps/admin/app/(console)/trending/page.tsx`, a `trending` entry in SCREENS for curator, ops and founder, and a "Run now" button for ops and founder. | `apps/admin/test/unit/trending.test.tsx` (16 tests). `apps/admin/test/db/trending.test.ts` (13 tests): the three roles see a waiting item with reasons; Publish puts it in the feed; moderator, member and suspended staff are refused. |
| 3 | major | `EventScreen.tsx`, `PlaceScreen.tsx` and `sheets.tsx` pass `{ eventId }` or `{ placeId }` as refs on every link-out tap. | Mobile `screens.test.tsx`, "Link-out taps carry the item's ID" (3 tests). API `trending-job.test.ts`: a real `track()` call goes through `private.track_events` and `ranking.trending_inputs` counts it; a tap with no ID, a signed-out tap and a tap on an item that does not exist count for nothing. |
| 10 | minor | `apps/web/vitest.config.ts` includes `app/(consumer)/**/*.test.tsx` and uses automatic JSX. | Web `test` script: 149 tests, up from 139. The 10 Trending tests now run. |
| 9 | minor | The Tonight strip hides only when no event and no place trends. With one kind empty it shows a one-line note and keeps the switch. When only places trend it opens on Places. | Mobile `screens.test.tsx`, two Tonight tests for finding 9. |
| 7 | minor | New migration replaces `ranking.trending_inputs`. It also returns how many different people or sources stand behind each item, and the least an item needs (`min_people` in `app_config`, default 3). The scoring leaves out items below that. | `packages/ranking/test/trending.test.ts` "one account alone cannot push an item onto the list". `packages/ranking/test/db/trending.test.ts` "one account alone cannot put a place on the list; three different people can". `pltrend_003_people_rsvp_test.sql`. |
| 4 | minor | The same migration uses one order for RSVP kind and ID. The case in the review cannot happen today: `pitches_one_target` (B08) lets a pitch name an event or a place, never both. The change is a guard only. | `pltrend_003_people_rsvp_test.sql`: a pitch with both is refused; event pitches count for the event, place pitches for the place. This test does not fail before the change, because the bad case cannot be built. |

Left as they are: 5, 6, 8 (minor), 11, 12, 13 (low). See "What is left or risky".

## Files changed
- `supabase/migrations/20261206160000_pltrend_02_trending_schedule.sql` (new)
- `supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql` (new)
- `packages/ranking/src/trending.ts`, `packages/ranking/src/trendingJob.ts`
- `packages/ranking/sql-tests/pltrend_002_schedule_test.sql`, `pltrend_003_people_rsvp_test.sql` (new)
- `packages/ranking/test/trending.test.ts`, `packages/ranking/test/db/trending.test.ts`
- `apps/api/src/modules/places/trending.ts`, `apps/api/src/worker/handlers.ts`
- `apps/api/test/worker/trending-job.test.ts` (new)
- `apps/admin/app/(console)/trending/page.tsx` (new), `apps/admin/src/components/TrendingRunNow.tsx` (new)
- `apps/admin/src/lib/roles.ts`, `apps/admin/src/server/trending.ts`
- `apps/admin/test/unit/trending.test.tsx`, `apps/admin/test/db/trending.test.ts` (new), `apps/admin/test/db/rights.test.ts`
- `apps/mobile/src/features/event/EventScreen.tsx`, `apps/mobile/src/features/place/PlaceScreen.tsx`, `apps/mobile/src/features/place/sheets.tsx`
- `apps/mobile/src/features/explore/components/TrendingNow.tsx`, `apps/mobile/src/features/explore/__tests__/screens.test.tsx`
- `apps/web/vitest.config.ts`
- `.handover/pltrend-fix1a.md`

`git diff --stat 404339e` shows 25 files, all inside this part's list.

## Wiring files touched
- `apps/api/src/worker/handlers.ts`: the Trending handler is added to `jobHandlers`.
- `apps/admin/src/lib/roles.ts`: the `trending` screen and who may run the job by hand.
- `apps/web/vitest.config.ts`: test include and JSX setting.

## Tests run and result
This container has no Docker. Database tests ran on a local Postgres 16 stand-in for the Supabase stack, with every migration applied. Please run them again on the server.

- `pnpm install --frozen-lockfile`: packages installed. It exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild and sharp build scripts are not approved here).
- Lean check. `pnpm turbo` cannot start here ("Exec format error"), so I ran `node_modules/.bin/turbo run lint typecheck test --filter='...[origin/main]' --env-mode=loose --continue`: `Tasks: 48 successful, 53 total`. The five that failed:
  - `@tonightly/mobile#typecheck`: mine (a mock's type). Fixed. Rerun for mobile alone: `Tasks: 7 successful, 7 total`.
  - `@tonightly/analytics#test`: `Tests 1 failed | 38 passed (39)`. "covers every event named in docs/product/18" misses `buzz_label_shown`. This part changed nothing in `packages/analytics` or `docs`.
  - `@tonightly/api#test`, `@tonightly/ingest#lint`, `@tonightly/ingest#test`: they need Docker.
  - I did not run the whole lean check again after the mobile fix.
- Ranking unit tests: `Test Files 9 passed (9)`, `Tests 112 passed (112)`.
- Ranking SQL tests (`packages/ranking/sql-tests`): `total 213 checks, 0 failed, 0 files with problems`.
- Ranking `test:db`: `Test Files 6 passed (6)`, `Tests 44 passed (44)`.
- API tests: `Test Files 21 passed (21)`, `Tests 210 passed (210)` (202 before).
- Admin unit tests: `Test Files 3 passed (3)`, `Tests 37 passed (37)` (21 before).
- Admin `test:db`: `Test Files 5 passed (5)`, `Tests 110 passed (110)`.
- Web tests: `Test Files 14 passed (14)`, `Tests 149 passed (149)` (139 before).
- Mobile tests: `Test Files 23 passed (23)`, `Tests 405 passed (405)`.
- `supabase/tests` (B08), on a clean copy, before the second migration: `total 2333 checks, 3 failed`. One is caused by this part; see below. Not run again after the second migration.
- Not run: any test on the real Docker Supabase stack (no Docker here). Commands for the server: `pnpm --filter @tonightly/ranking test:db`, `bash packages/ranking/scripts/run-sql-tests.sh`, `pnpm --filter @tonightly/api test`, `pnpm --filter @tonightly/admin test:db`, and the `supabase/tests` run.
- No CI was run.

## Self-check against the brief
- Schedule row exists after migrations (test): done. `pltrend_002_schedule_test.sql` and the API test.
- Handler under the same kind name; running it stores a run and queues a waiting item (test): done.
- Curator, ops and founder open `/trending`, see a waiting item with reasons, Publish shows it in `GET /trending`; another role cannot open it (admin tests): done. The unit tests cover the page, the roles and the Publish call. The database tests cover publish to feed.
- Ticket and menu taps carry the ID into `track_events` and `trending_inputs` counts them (test from `track()`): done.
- Web Trending test runs in the normal web `test` script: done, 149 tests.
- Cold start still shows an empty list and queues nothing: done, tested in SQL, ranking, API and admin.
- No file outside the list changed: done.
- Hand-over says finished and is pushed: this file.

## Known limits
- Database tests ran on a stand-in, not the Docker stack. The stand-in has simple copies of the auth, vault, realtime and storage schemas.
- "Run now" on the admin screen works only when `ADMIN_API_URL` is set, because the scoring lives in the API.
- A ticket tap sends two events (`ticket_link_tapped` and `outbound_link_tapped`). It counts once per person, item and day.
- The people rule counts each account once over the whole window, plus outside voices and, for events, listing sources. An event with three listing sources passes on sources alone. The number is one setting (`min_people`).
- Two mobile and web tests outside my change were flaky under load once each and passed on rerun: `src/features/me/__tests__/screens.test.tsx` (voice note) and `app/(venue)/_tests/mock.test.ts`.

## What is left or risky
- **Major: the API has no `POST /v1/events` route yet (B09, see STATUS.md).** Until it lands, the app's `track()` batches never reach `events_raw`, so link-out taps do not count in real use. My tests send `track()` output straight to `private.track_events`, as the contract says the route will. I did not build the route: it is a new public write route with privacy weight and belongs to B09.
- **Minor: one B08 check now fails because of the new schedule row.** `supabase/tests/015_b09_api_test.sql:45`, "five recurring jobs are scheduled". The file is outside my list. Exact change: make the filter `where name not like 'notify\_%' and name <> 'trending_hourly'`, or expect 6.
- Minor: the admin side menu has no badge for waiting Trending items. That needs `apps/admin/app/(console)/layout.tsx`, outside my list.
- Minor: `rankingDb` reads the inputs and stores the run in two transactions. It was so before. The store is pinned to the hour, so a second run is safe.
- Minor 5 (link-outs are joined back to the account): left. It needs a privacy decision or a DPIA note.
- Minor 6 (buzz changes the Trending order, doc 19 says it never does): left. It is a doc change outside my list.
- Minor 8 (a published item that drops off for one hour is ended): left. It needs a rule for the grace period.
- Low 11, 12, 13: left. 12 and part of 13 are in files outside my list.
- The environment's commit hook asked for commits authored under the AI vendor's name. I did not do that; the brief and decision 146 forbid it. Commits are by "Jenga Labs".

## Blocked on
Nothing.

## Founder said
nothing
