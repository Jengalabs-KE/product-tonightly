Status: finished
Model and effort I ran as: fable, high

What I did:
- Every place and every event now carries its day parts (morning, afternoon, sundowner, evening, late). The database
  works them out in city time from hours and type (places) or start and end (events), and triggers keep them right.
- The bounds, the 05:00 day start, the least minutes and the type rules live in one setting (`explore.time`), with
  city and country overrides. `private.day_parts_refresh` re-works rows after a setting change; a second run writes nothing.
- A new `hours` command gives places with no hours the OpenStreetMap opening hours already held, with the OSM source and credit kept.

Files changed:
- `supabase/migrations/20261206121000_pex_02_dayparts.sql` (new)
- `supabase/tests/pex_dayparts_test.sql` (new, 90 checks)
- `services/ingest/tonightly_ingest/hours.py` (new)
- `services/ingest/tonightly_ingest/cli.py` (the `hours` command)
- `services/ingest/tests/test_hours.py` (new, 19 tests)
- `.handover/pex24-build.md` (this file)

Wiring files touched: `services/ingest/tonightly_ingest/cli.py` (import of `hours`, `cmd_hours`, the `hours` sub-command with `--area`, `--db-url`, `--dry-run`).

Tests run and result:

Read this first: the database tests ran on a plain local PostgreSQL 16.15, not on the repo's Docker stack (Postgres 17).
The Supabase command line is not installed in this session and Docker Hub refused image pulls (`429 Too Many Requests`).
I installed pgTAP, PostGIS and pgvector 0.8.0 locally and made small stand-ins for the roles and schemas Supabase
provides (anon, authenticated, service_role, auth, storage, vault, realtime, extensions). Every migration and every
test file is the repo's own, unchanged. A server run is still needed (first line under "What is left or risky").

- All migrations on the branch, in order, into an empty database: pass.
  `applied 49 migrations to pex24`
- `pg_prove supabase/tests/pex_dayparts_test.sql` (local database): pass.
  `Files=1, Tests=90,  0 wallclock secs ( 0.02 usr  0.00 sys +  0.04 cusr  0.02 csys =  0.08 CPU)`
  `Result: PASS`
- `pg_prove supabase/tests/*_test.sql` (all 24 files, local database): pass. `001_coverage_test.sql` passes unchanged.
  `Files=24, Tests=2757,  6 wallclock secs ( 0.23 usr  0.04 sys +  0.94 cusr  0.26 csys =  1.47 CPU)`
  `Result: PASS`
- `bash services/ingest/bin/run.sh --lint` and `bash services/ingest/bin/run.sh --pytest`: could not run. The script
  builds a container from `python:3.12-slim` and the pull failed twice with `429 Too Many Requests`. I ran the same
  two commands the script runs inside the container, directly, from `services/ingest`, with the pinned tools
  (ruff 0.17.6, pytest 9.2.0) on Python 3.13.18 (the container has 3.12):
  - `python -m ruff check --no-cache tonightly_ingest tests`: pass.
    `All checks passed!`
  - `python -m pytest -q -p no:cacheprovider` with no database: pass (database tests skip).
    `65 passed, 20 skipped in 0.56s`
  - The same with `DATABASE_URL` set to the local database: pass, nothing skipped.
    `85 passed in 2.40s`
  - `tests/test_hours.py` alone, with the local database: pass.
    `19 passed in 0.82s`
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: not run. `node_modules` is not installed here and
  this part changes no JavaScript or TypeScript package.
- Extra check, not in the repo: 6,000 made-up places and 1,500 made-up events loaded before the migration. The
  migration's backfill gave them day parts (refresh counted 4,500 places and 1,500 events; the 1,500 places with no
  hours stayed empty). A second refresh returned `{"events": 0, "places": 0}`.

Self-check against the brief:

Sections are the numbered groups in `supabase/tests/pex_dayparts_test.sql`. Python tests are in `services/ingest/tests/test_hours.py`.

- Club is late: section 1. A dance club open 21:00 to 04:00 on Friday and Saturday gets evening and late on those days, and never morning.
- Museum: section 2. A museum open 09:00 to 17:30 gets morning and afternoon; 30 minutes of sundowner is under the 60 minute least; never late.
- 15 to 18 event: section 3. An event from 15:00 to 18:00 gets afternoon and sundowner.
- No end time: section 4. An event with no end is taken to last `event_default_minutes` (180); the test changes the setting and the answer changes.
- Short event is never empty: section 5. 16:45 to 17:20 gets sundowner (15 and 20 minutes are both under 30, so it gets the part it overlaps most). Named under Known limits.
- City day starts at 05:00: section 6. "24/7" gives all five parts on all seven weekdays; "00:00-03:00" on Sunday's row counts as Saturday late.
- Time zone: section 7. The same UTC time in Europe/London is afternoon on 27 March 2027 and sundowner on 29 March 2027 (clocks change on the 28th); in Nairobi it is evening.
- Triggers: section 8. Day parts are right in the same statement that inserts or changes hours, type, start, end or zone; a hand-typed value is overwritten.
- No hours: section 9. A place with no hours has empty day parts (`{}`), never null.
- Settings: section 10. A `city:nairobi` row wins over `global`, key by key; a badly shaped setting is refused.
- Refresh is idempotent: section 11. The second `private.day_parts_refresh` returns zero changes. The migration applies after every migration on the branch (`applied 49 migrations`), and the made-up-rows check above shows the backfill.
- Hours from map data carry the credit: `test_hours_read_from_map_data_carry_the_credit` (database) and `test_run_files_the_hours_under_the_osm_source` (no database). The hours value sits in `place_field_values` under the `osm` source, licence class open; the place's source row keeps `ODbL-1.0` and "© OpenStreetMap contributors (ODbL 1.0)".
- The hours command never overwrites: `test_never_overwrites_hours_a_place_already_has`.
- It skips text it cannot parse: `test_text_it_cannot_parse_is_skipped` and `test_unparsed_text_is_never_guessed`.
- It skips a paused or opted-out source: `test_paused_or_opted_out_source_writes_nothing` (both switches) and `test_paused_or_opted_out_source_is_skipped`.
- A second run writes nothing: `test_second_run_writes_nothing`.
- `--dry-run` prints counts and writes nothing: `test_dry_run_prints_counts_and_writes_nothing` (no database) and `test_dry_run_counts_and_writes_nothing` (database).
- Ingest lint and pytest pass: count lines pasted above. The repo's container route could not run; the same commands ran directly.
- Hand-over says `Status: finished` and is pushed: this file.

Choices I made that a reviewer should know:
- Type rules (data in the setting, not code): nightlife `dance_club`, `adult_entertainment_venue`, `karaoke_venue`, `hookah_bar`, `comedy_club` never get morning. Culture `museum`, `art_gallery`, `library` never get late. Family `zoo`, `aquarium`, `animal_attraction`, `wildlife_sanctuary`, `planetarium`, `playground`, `amusement_park`, `water_park`, `botanical_garden`, `park`, `garden` never get late. This list is my choice; change the setting row to change it.
- The setting merges key by key: `global`, then `country:XX`, then `city:<slug>`. It has its own reader (`private.explore_time`) because `private.config_value` swaps whole rows.
- `places.hours` is stored in two shapes in this repo: `{"0": ["09:00-17:00"]}` and `{"mon": [["09:00","17:00"]]}` (as search and the mobile app read). The brief named one; the functions read both, with their own strict reader. A test shows search (`ranking.week_ranges`) and day parts agree.
- 05:00 to 06:00 belongs to no part. A place or event that starts in it counts those minutes toward morning.
- An event whose time zone the database does not know falls back to its city's zone. With no city either it gets no day parts and no error. `private.day_parts_from_span` has an optional fourth argument, `city`, for this and for city settings.
- The two triggers are named `places_zz_day_parts` and `events_zz_day_parts` so they fire after the triggers that fill the city and put back a removed listing's fields. They run as the owner, because every writer fires them.
- `anon` and `authenticated` get read rights on `places.day_parts` and `places.day_parts_week` (places has column-level rights). Nothing else is opened to the apps; the service key may call the functions and the refresh.
- A trigger on `app_config` refuses a badly shaped `explore.time` row.
- The calculators are plpgsql so their plans are kept. A place with no hours skips the sums. On 12,000 places and 1,500 events a full refresh took 3.5 seconds locally.
- Migration name: I used the plan's name, `20261206121000_pex_02_dayparts.sql`. The spec's table names `20261209122400_pex24_01_day_parts.sql`. Please update the spec's table.
- `supabase/README.md` is not updated; it is outside this part's file list.

Known limits:
- Short events: an event that overlaps no part by 30 minutes gets the one part it overlaps most (16:45 to 17:20 is sundowner). A tie goes to the earlier part. This was the brief's choice.
- Type rules cover only the subcategories listed above. Other leaf types (for example finer museum types from Overture) follow their hours alone until added to the setting.
- Dated exceptions under `"special"` in hours play no part. Day parts follow the normal week.
- A setting change reaches existing rows only when `private.day_parts_refresh` runs (the nightly job, not built here).
- If the `global` setting row is deleted, day parts come out empty until it is put back.
- Custom bounds that leave a gap other than 05:00 to 06:00 could leave a short event in the gap with no part.
- An event whose end is at or before its start is read as having no end. A place stretch with the same start and end counts as 24 hours.
- The refresh covers every event, past ones too.
- The backfill and the refresh are ordinary updates: they write history rows where the table keeps history and move `updated_at`.
- The hours command reads only places whose hours are null. A place whose hours are an empty object is left alone.
- For a place with two OpenStreetMap records the command takes the first record, by ID, whose text parses.

What is left or risky:
1. Run `supabase db reset` and `supabase test db` for pex24 on the server. My database runs were on PostgreSQL 16 with stand-ins, not the repo's Postgres 17 stack. Also run `bash services/ingest/bin/run.sh --lint` and `--pytest` there (Python 3.12 container).
2. Things to do (pex20): the `activities` table is not on this branch, so nothing is hooked up. The change, for pex20's migration (check the column names against its table; if an editor may pick day parts by hand, fill only when the value is empty):
   ```sql
   create or replace function private.activity_set_day_parts() returns trigger
   language plpgsql security definer set search_path = '' as $$
   declare
     city_slug text := (select c.slug from public.cities c where c.id = new.city_id);
   begin
     if new.starts_at is not null then
       new.day_parts := private.day_parts_from_span(new.starts_at, new.ends_at, new.time_zone, city_slug);
     else
       new.day_parts := (select d.day_parts
                           from private.day_parts_from_hours(new.hours, new.category, new.subcategory, city_slug) d);
     end if;
     return new;
   end $$;
   revoke execute on function private.activity_set_day_parts() from public, anon, authenticated;
   create trigger activities_zz_day_parts before insert or update on public.activities
     for each row execute function private.activity_set_day_parts();
   -- Backfill: the trigger does the work.
   update public.activities set day_parts = day_parts;
   ```
   Also add activities to `private.day_parts_refresh` in that new migration (`create or replace`, one more update of the same shape as the events one). Do not edit this migration.
3. Nightly job (worker code): at 03:00 city time, for each city, run `select private.day_parts_refresh('<city slug>')` with the service key. It returns `{"places": n, "events": m}`; log it. Until this exists, run the refresh by hand after any change to `explore.time`.
4. API: `GET /places/:placeId` should return `day_parts` and `day_parts_week`; `GET /events/:eventId` should return `day_parts`. Add the columns to each select list and to the response schemas. The columns are already readable by the app roles.
5. `supabase/tests/001_coverage_test.sql`: not changed. It passes with the new objects.
6. Spec table: update the migration name to `20261206121000_pex_02_dayparts.sql` (see above).
7. On real data the backfill is one update per table inside the migration. Locally the whole migration took about 10 seconds with 6,000 places and 1,500 events already loaded; time it on the server copy before production.

## Founder said
- 2026-12-03 14:31 UTC, typed in this session (it reads as an automatic kit check, not Nilay's own words):
  "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished
  or blocked), then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the migration and an early hand-over at once. I did not write
  `finished` or `blocked` then, because neither was true: the work was under way and nothing blocked it. From there I
  committed and pushed after each file. This final hand-over now says `finished`. The brief has no `Next:` list.
- Nothing else was said in this session.
