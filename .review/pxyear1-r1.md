# Review pxyear1, round 1 of 1: tests that depend on the calendar year

Reviewed commit: b7451a8be (`origin/claude/year-boundary-clock-fixes-f32kzi`) against 5b926ee8f (`origin/oracle/pxL2-land`)
Blockers: 0
Majors: 0
Minors: 2 (both were there before this change; neither is in the reviewed lines)

## What was checked

1. **Only a test and a note changed.** Two files: `.handover/pxyear1.md` (new) and
   `apps/web/app/(consumer)/_lib/test/consumer.test.ts` (+10, -2). No app code.
   - **Not looser.** The old expectation ("checked 12 Nov") is kept word for word, now on a held day in 2026. A second
     expectation is added for 2027 ("checked 12 Nov 2026"). Two trial changes to a scratch copy of the app code
     ("never say the year", "always say the year") each turned the file red, so both sides of the rule are held.
   - **The clock is put back.** It is in a `finally`. A trial check after each of the 204 tests found the real clock every
     time, with today's date and with July 2027. With the put-back line removed, that check went red in 6 tests.
   - No other test in the file holds a clock.
2. **The changed file is green on all three dates, and the old version is red today.** Counts below. The old version fails
   in one test only, the one that was changed, and is green in December 2026.
3. **Own search for other tests.** No other test was found that is red because of the date. See below.

## Findings

- **Minor, there before**, `supabase/tests/b32_warehouse_test.sql:33-39`. Trigger: any run after 7 December 2026. The test
  "a retry with the same ID and time is stored once" uses the fixed time 2026-11-30 and, once that is over 7 days old,
  expects 0 duplicates in place of 1. It stays green but no longer proves that a retry is stored once. Read, not run.
  Smallest fix: give both events one shared time of `now() - interval '1 hour'` and always expect 1.
- **Minor, there before**, `packages/ranking/test/db/setup.ts:8` with inserts such as `feeds.test.ts:154`, `:188`, `:348` and
  `chips.test.ts:53`. Trigger: a run after 5 February 2027, 16:00 UTC. The tests read the feeds at that fixed time, but these
  rows take their "created" or "first seen" time from the database clock, so they will then be newer than the time of
  reading. Some feed queries look at those times. Possible, not proven: it needs the database.
  Smallest fix: run this suite once with the database clock after that date; if it is red, write those times from `AT`.

## Point 3: tests that set a fixed date against today's clock

- **Red today because of the date:** only the one this change repairs.
- **Green, but proves less since 7 December 2026:** `supabase/tests/b32_warehouse_test.sql:33-39` (above).
- **May turn on a later date, needs the database:** `packages/ranking/test/db` (5 February 2027, above), and the
  `services/notify/test/db` files the hand-over lists (February and March 2027). The notify code was read: it is given its
  "now" by the tests, so these look safe.
- **Looked at and judged safe by reading:**
  - `supabase/tests/pdig_trends_test.sql:95` (a fixed run time of 9 December 2026, already past; its comment allows for it)
  - `apps/api/test/contract/screen-claims.test.ts:128` and `linkouts-db.test.ts:94,110`
  - `apps/api/src/modules/takes/test/takes.test.ts:419,421`
  - `apps/admin/test/db/pwfix-history.test.ts:75-105`, `queue.test.ts:154`, `actions.test.ts:69`
  - `services/vendor-import/tests/test_switches_db.py:120-140` and `test_refresh_db.py:82`
  - `supabase/tests/pf18_removed_listing_questions_test.sql`, `pxdrill_takedown_followups_test.sql`
- **App rule next to the repaired test:** `apps/web/app/(consumer)/_lib/takes.ts:106` is the only place found in the web app
  that drops the year when it is the current one by the UTC year. The same kind of rule in
  `apps/mobile/src/features/thing/words.ts:40` has tests that pass with July 2027.

Tests: pass

How the clock was moved: a small preload kept outside the repository shifts the date of the test process. "Today" is
1 January 2027.

    consumer.test.ts, new, today              Test Files  1 passed (1)   Tests  204 passed (204)
    consumer.test.ts, new, 15 December 2026   Test Files  1 passed (1)   Tests  204 passed (204)
    consumer.test.ts, new, 15 July 2027       Test Files  1 passed (1)   Tests  204 passed (204)
    consumer.test.ts, old, today              Test Files  1 failed (1)   Tests  1 failed | 203 passed (204)
    consumer.test.ts, old, 15 December 2026   Test Files  1 passed (1)   Tests  204 passed (204)
    consumer.test.ts, old, 15 July 2027       Test Files  1 failed (1)   Tests  1 failed | 203 passed (204)

For point 3, whole suites, with or without a year in the file. Same counts today and on 15 July 2027, unless marked:

    apps/web            256 files   3376 passed
    apps/mobile         210 files   3521 passed, 2 skipped (15 July 2027 only)
    apps/api, no db      30 files    492 passed
    apps/api modules     13 files    139 passed, 10 skipped (advisory, consents, editorial, freshness, whatsapp offline)
    apps/admin           32 files    371 passed, 346 skipped; 14 files need the database
    apps/admin claims, collections    92 passed, 66 skipped; 3 files need the database
    apps/site                         63 passed
    packages: analytics 125, contracts 379, core 6, fixtures 38, geo 122, huddle-engine 275, ranking 386 + 20,
              tokens 22, ui-native 1442 + 20, ui-web 1408 + 21; all passed
    services: agents 2913, notify 325, payments 191, trust 69, whatsapp 917; all passed
    tests/               25 files    405 passed, 2 failed (not the date, see below)
    Python: ingest 1010 passed, 156 skipped; gmaps 273 passed; vendor-import 49 passed, 52 skipped;
            own-import 64 passed, 3 skipped; warehouse 49 passed, 13 skipped, 2 failed
    Python, same results on both dates: discovery (4 failed), venue-crawl (1 failed), venue-events (1 failed),
            allevents, meetup, nairobi_listings, ops/tools and brand/social (none failed);
            infra/jobs/drill 3 skipped
    scripts/test: coverage-hours-ratings 2 passed, hours-and-ratings-page 3 passed

The failures above are the same on both dates, so the date is not their cause:

- `tests/unit/visible-name.test.ts` and `tests/unit/store-age-rating.test.ts` are also red at 5b926ee8f, before this change.
- The eight Python failures were not traced. This machine ran all Python suites in one shared set-up without the usual
  containers, which may explain them.

Not checked:

- Database, browser and device suites: there is no database stack here. The database tests were read, not run.
- The `ask`, `seen` and `takes` module suites of apps/api, which need the database.
- apps/mobile with today's clock: that run was stopped at its time limit before it gave counts.
- Dates after 15 July 2027. The hand-over reports a pass for 30 December 2027; it was not repeated.
- Tests that stay green but prove less as a fixed date passes were looked for by reading only. There may be more than one.

Verdict: may it land: yes

Ready rows:

| Row | What | Size | Needs |
|---|---|---|---|
| 1 | `b32_warehouse_test.sql:33-39`: use a recent shared time, always expect 1 duplicate | small | database |
| 2 | Run `packages/ranking` and `services/notify` database suites with the database clock after 5 February and after 31 March 2027; fix what turns red | small | database |
| 3 | `tests/unit/visible-name.test.ts` and `store-age-rating.test.ts` are red on the base: bring the texts and the watched list up to date | small | none |
