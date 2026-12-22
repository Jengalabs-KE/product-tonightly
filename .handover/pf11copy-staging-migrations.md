# Main's new migrations on a copy of staging (pf11copy p1, 22 Dec 2026)

**Result: all 48 missing migrations ran on the copy. None failed and no rows were lost.** Staging was only read.

- Code tried: origin/main `94c1f241`.
- Staging: container `supabase_db_tonightly`, database `tonightly_staging`, Postgres 17.12 (image `supabase/postgres:17.12.0.002`), 345 MB, 77 migrations applied (newest `20261212090000_pp46_01_text_hold.sql`).
- Extensions: pg_trgm 1.6, pgcrypto 1.3, plpgsql 1.0, postgis 3.3.7, supabase_vault 0.3.2, unaccent 1.1, uuid-ossp 1.1, vector 0.8.2.
- Disk: 56 GB free before the dump.
- Copy: container `pf11copy-p1-a1-db`, volume `pf11copy-p1-a1-data`, `127.0.0.1:55499`, same image and extensions. It restored with no errors and every table had the same row count as staging.
- Method: as `deploy.sh` does it. User `postgres`, one transaction per file, each recorded in `staging_ops.applied`, file name order.

## Order to use on staging

Plain file name order, the order of the table below. No file needs to be skipped, moved or edited.

A person runs it (agents never run `deploy.sh --apply`):

1. Bring the staging checkout up to `94c1f241` or later. It was at `3d4154c7` (9 Dec), so it does not hold these files yet.
2. `bash infra/staging/deploy.sh deploy` (dry run), then add `--apply`. It builds, backs up, migrates, then restarts.

If main has moved past `94c1f241`, any newer migration has not been tried.

## Migrations

"Rows" is what the migration changed. All changes are new rows. "Locked" lists existing tables that took an exclusive lock. Times are on an idle copy and include starting `psql`. The total was about 6.6 s; the slowest was 0.29 s.

| # | Migration (`.sql`) | Result | Time (s) | Rows | Locked (`public.` unless shown) |
|---|---|---|---|---|---|
| 1 | 20261212091000_ps25_freshness | ok | 0.10 | 0 | - |
| 2 | 20261212100000_ps204_place_photos | ok | 0.13 | storage.buckets +1 | place_photos, take_media, upload_links |
| 3 | 20261212100100_ps204_quality_photo_counts | ok | 0.10 | 0 | - |
| 4 | 20261212110000_pdytb_youtube_counts | ok | 0.13 | 0 | - |
| 5 | 20261212120000_ps2010_02_venue_hours | ok | 0.10 | 0 | - |
| 6 | 20261212130000_ps29_editorial | ok | 0.12 | 0 | - |
| 7 | 20261212140000_ps30_advisory | ok | 0.15 | 0 | - |
| 8 | 20261212160000_ps212_refresh_dirty_schedule | ok | 0.11 | job_schedules +1 | - |
| 9 | 20261212160100_ps212_discovery_takedown_title_location | ok | 0.29 | 0 | - |
| 10 | 20261212170000_pt26_vibe_tags | ok | 0.12 | 0 | - |
| 11 | 20261212190000_store_01_ai_assistant_consent | ok | 0.15 | 0 | consents |
| 12 | 20261212190100_store_02_tracking_plan | ok | 0.15 | 0 | - |
| 13 | 20261212220000_pdgtr_01_search_trends | ok | 0.12 | 0 | discovery_optouts |
| 14 | 20261212240000_ps34_plan_rejects | ok | 0.12 | 0 | - |
| 15 | 20261212240100_ps34_flow_messages | ok | 0.12 | 0 | plans |
| 16 | 20261212240200_ps34_squareup_cash_guests | ok | 0.11 | 0 | square_up_shares |
| 17 | 20261212260000_pdebr_eventbrite_source | ok | 0.12 | sources +1 | - |
| 18 | 20261212270000_pdwpv_wikipedia_views | ok | 0.15 | 0 | - |
| 19 | 20261212290000_pdmeta_hashtag_buzz | ok | 0.14 | 0 | - |
| 20 | 20261212370000_pdven_venue_site_source | ok | 0.13 | sources +1 | - |
| 21 | 20261212380000_pdven_hours_publish | ok | 0.11 | 0 | - |
| 22 | 20261212390000_crewlink_01_invite_link | ok | 0.11 | 0 | - |
| 23 | 20261212400000_crewlink_02_join_source | ok | 0.14 | 0 | crew_members |
| 24 | 20261212410000_pt42_01_night_asks | ok | 0.11 | 0 | - |
| 25 | 20261212420000_ps22_01_trend_signals | ok | 0.10 | 0 | - |
| 26 | 20261212430000_ps201_open_place_sources | ok | 0.17 | sources +1 | - |
| 27 | 20261212450000_ps11_01_guest_pitches | ok | 0.17 | 0 | pitches |
| 28 | 20261212470000_pdrdt_01_reddit_counts | ok | 0.15 | 0 | - |
| 29 | 20261212480000_ps202_one_record | ok | 0.14 | 0 | - |
| 30 | 20261212490000_pex13_series_writer | ok | 0.19 | 0 | event_series, event_sessions |
| 31 | 20261212510000_pbp63_activity_pitches | ok | 0.17 | 0 | pitches |
| 32 | 20261212700000_pdgmp_google_maps_web | ok | 0.16 | sources +1 | place_external_ids, place_ratings_external |
| 33 | 20261212800000_ps209_01_own_types | ok | 0.25 | 0 | activity_field_values, place_field_values, sources, vendor_import_runs |
| 34 | 20261212800001_ps209_02_own_sources | ok | 0.24 | 0 | - |
| 35 | 20261212800002_ps209_03_own_blocked | ok | 0.10 | 0 | - |
| 36 | 20261212800003_ps209_04_own_switches | ok | 0.15 | app_config +1 | place_ratings_external, place_review_excerpts |
| 37 | 20261212800004_ps209_05_own_trends_google | ok | 0.14 | 0 | ranking.buzz_observations |
| 38 | 20261212800005_ps209_06_own_takedown | ok | 0.09 | 0 | - |
| 39 | 20261212800006_ps209_07_own_admin | ok | 0.09 | 0 | - |
| 40 | 20261213120000_pt38_limits | ok | 0.11 | 0 | plan_private_needs, user_sensitive |
| 41 | 20261213130000_pt27_save_source_link | ok, 2 warnings | 0.12 | 0 | saves (read from the file, see below) |
| 42 | 20261213140000_pt36_pt39_seats_and_hidden_votes | ok | 0.13 | 0 | plan_slot_answers, plans, votes |
| 43 | 20261213150000_pt28_01_freed_alerts | ok | 0.15 | 0 | - |
| 44 | 20261214100000_pb5_demo_booking_agent | ok | 0.12 | 0 | bookings, job_timers |
| 45 | 20261214110000_pr1d_takedown_gaps | ok | 0.11 | 0 | - |
| 46 | 20261214120000_pt35b_01_guest_still_coming | ok | 0.10 | 0 | - |
| 47 | 20261214130000_pt31_01_take_dishes | ok | 0.12 | 0 | takes |
| 48 | 20261215900000_pb2b_01_plus_open_requests | ok | 0.17 | 0 | - |

No existing row was reported updated or deleted by a top-level statement. Changes made inside `DO` blocks or functions are not reported by `psql`; row counts show no loss, but an in-place update there would not be seen.

## Row counts before and after (copy)

| Table | Before | After |
|---|---|---|
| public.app_config | 73 | 74 |
| public.job_schedules | 12 | 13 |
| public.sources | 11 | 15 |
| storage.buckets | 5 | 6 |
| staging_ops.applied | 77 | 125 |

Every other table that existed before has the same count, including public.places (57,837), public.place_field_values (533,007), public.users (7), public.plans (4) and public.votes (19). The new tables are all empty.

After the run the copy had no invalid index. Its one unvalidated constraint (`realtime.messages.messages_payload_exclusive`) is on staging today too.

## Failures and fixes

No failures. Things to know:

- **pt27 has its own `begin;` and `commit;`** (hence the two warnings). Under `deploy.sh`, its `commit` ends the outer transaction early, so the "applied" record is written separately. It worked. If that record ever failed to write, a rerun would stop on "column already exists"; the fix then is to insert the record by hand. Removing the two lines from the file would close the gap (not done here).
- **Locks with the app running.** `deploy.sh` migrates while the old API and worker are still up. Only pt27 sets `lock_timeout`, so another file could wait behind a long query and hold others up. This was not tested on the idle copy. The data is small, so the risk is low.

## Not tested

- The API, worker or web app against the new schema, old or new images.
- `deploy.sh rollback --restore-db` after these migrations. Its backup covers only the app schemas, so the new `storage.buckets` row would stay. It may also not remove tables added after the backup.

## Staging unchanged, copy removed

- Applied list re-read at the end: the same 77 names and times.
- Row counts re-read: the same except `public.jobs` 15426 to 15430 and `public.rate_limits` 2923 to 2926, which is the running app. This part sent staging only reads (queries and `pg_dump`).
- Removed: container `pf11copy-p1-a1-db`, volume `pf11copy-p1-a1-data`, folder `~/Work/run/pf11copy-p1-a1/pf11copy-dump` (dump and roles), the throw-away `copy.env` and the per-migration logs. `docker ps -a` and `docker volume ls` show nothing named `pf11copy`.
- Left in the run folder (removed with the part): counts, table names and the runner script.
