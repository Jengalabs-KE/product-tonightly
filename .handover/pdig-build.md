Status: finished
Model and effort I ran as: opus, medium

What I did: Built the P2 Instagram trends job in `services/discovery/src/discovery/trends/` behind a small client
interface (one guard on every HTTP request the library makes; Instaloader's own retries, sleeps and logins off), its CLI
(`discovery trends run|status|resume|kill|takedown`, `--dry-run`), config (ships off, venues empty), migration
`pdig_01` with a pgTAP test, deploy scripts (cron not installed), README section, and 58 offline tests on a fake Instagram.

Files changed:
- New: services/discovery/src/discovery/trends/{__init__,schema,config,state,guard,client,store,job,cli}.py
- New: services/discovery/config/trends/nairobi.toml
- New: services/discovery/deploy/trends-tick.sh, services/discovery/deploy/trends-cron.sh
- New: services/discovery/tests/test_trends.py, test_trends_library.py, trends_fakes.py
- New: supabase/migrations/20261208140000_pdig_01_trends.sql, supabase/tests/pdig_trends_test.sql
- Changed: services/discovery/src/discovery/cli.py, store.py, pii.py, pyproject.toml, uv.lock, README.md;
  supabase/tests/001_coverage_test.sql
- New: .handover/pdig-build.md

Wiring files touched:
- services/discovery/src/discovery/cli.py: registers `discovery trends ...`; `discovery takedown --venue` also clears
  the trends rows of that venue.
- services/discovery/src/discovery/store.py: SQLite store creates the trends tables; `purge_source` deletes the
  source's trends rows on SQLite (Postgres: trigger).
- services/discovery/src/discovery/pii.py: `discovery pii-scan` also scans the six trends tables.
- services/discovery/pyproject.toml + uv.lock: `instaloader==4.16.1` in its own optional group `trends` and in `dev`.
- services/discovery/deploy/: two new scripts (nothing existing changed).
- supabase/migrations/: one new migration `20261208140000_pdig_01_trends.sql`.
- Not touched: fetch.py, sites.py, optout.py, .gitignore (var/ was already ignored).

Tests run and result (Python 3.12, `uv sync --all-groups`, offline, SQLite):
- `uv run pytest tests/test_trends*.py`: pass
  `56 passed, 2 skipped in 1.16s` (the 2 skips are the `postgres`-marked round trip, no database here)
- `uv run pytest` (whole discovery suite): pass
  `650 passed, 84 skipped in 9.86s` (all skips are `postgres`-marked tests)
- No GitHub Actions, no database, no Docker, no request to instagram.com (conftest refuses every socket; tests use a
  fake transport).

Self-check against the brief ("Done when"):
- No session file / unreadable / empty / not a session / logged out / no user name: exit 2, one plain line naming
  the file and saying Nilay runs `instaloader --login <user>` on the server, no traceback, zero requests, no pace file.
  test_missing_session_file[5 cases], test_missing_session_no_user_name (through `discovery trends run`).
- Nothing logs in, saves the session or asks for a password; the session folder is byte-, mtime- and mode-identical
  after two runs. test_session_is_only_read (login, 2FA, interactive login, save/load-from-file, test_login, getpass
  and input all made to fail). The file is read with an unpickler that refuses every object (cookies dict only).
- Each challenge kind (challenge, checkpoint, please wait, feedback_required, 400, 401, 403, 429, login redirect,
  login_required, require_login, challenge field, 5xx, unknown body, unreadable JSON, unexpected shape): exactly one
  request then none, halt file, one critical alert, alert file; next run refuses. test_challenge_stops_no_retry[16].
- Instaloader's own retry and 429 sleep are off, with the real classes and a fake transport:
  test_library_never_retries (max_connection_attempts=1, sleep off, RateController.sleep/handle_429 raise, time.sleep
  never called; 500/429/broken JSON each asked once even with our classification off),
  test_library_never_retries_location_and_account, test_guard_refuses_other_hosts_and_paths (no download host, no
  other API path; refused unsent).
- Halt persists (a week later still halted, zero requests); only `discovery trends resume --reviewer` clears it and
  logs who. test_halt_persists.
- Broken webhook, broken alert command and an unwritable alert file leave the halt in place; the command is run as an
  argument list (shell=False) with the alert text last, which has no user name or link. test_alert_failure_keeps_halt.
- Daily cap holds across two runs and a restart, resets on the next Nairobi day; every library request counts (one
  account read = 4 requests, all counted); config cannot pass 500 or wait under 30 s; waits random in range on a fake
  clock. test_daily_cap, test_daily_cap_counts_every_library_request, test_config_cannot_raise_cap_or_shorten_waits,
  test_waits_bounded.
- Two runs cannot overlap (flock on run.lock). test_single_run_lock.
- Kill file, disabled config, paused, opted-out, purged: stop before the first request; a kill file made mid-run, or
  `enabled = false` written mid-run, stops before the next request. test_kill_switch_file, _disabled_config,
  _source_stopped_by_staff[paused, opted out], _purged, _mid_run, _config_switched_off_mid_run.
- Shipped config is `enabled = false`, empty venue list, no `[[sources]]`. test_shipped_config_is_off. Dry run makes
  no request and writes nothing: test_dry_run_makes_no_request.
- After a run over fake posts full of names, handles, ids, captions, comments, shortcodes, URLs, tagged users and
  coordinates, and then a challenge whose body names a person, none of those strings is in any table, state file,
  log, alert, stdout/stderr or other file; no file is downloaded; pii-scan is clean. test_no_personal_data_anywhere.
- Counts per hashtag, venue (posts and different posters), area and day are right across Nairobi midnight; a re-read
  (same posts, then fewer) neither doubles nor lowers. test_counts_by_day, test_reread_is_idempotent.
- A venue account that is not business or creator is skipped after the profile query (no timeline request); only
  "skipped" is recorded. test_personal_account_skipped.
- Takedown of a hashtag, a handle, a venue (and via `discovery takedown --venue`) deletes its rows at once, adds it to
  `config/optout.json`, logs it in `discovery_takedowns`, and it is never read again; purge-source removes every row
  (store and CLI). test_takedown_hashtag, _handle, _venue, _venue_through_discovery_takedown, test_purge_source,
  test_purge_source_cli.
- Every stored row carries source tag and provenance (source_id, read_target, run_id, licence, tool+version,
  fetched_at). test_provenance.
- Migration and pgTAP test written and listed below for the server gate.
- Hand-over says `Status: finished` and is pushed.

Counts into trending (checked in the SQL, as asked): `pltrend_01`/`pltrend_03` read only channels `mention` and
`poster`, so the job's `hashtag` (location posts) and `own_post` rows never reach the trending score. In
`refresh_buzz` (b46_03) `hashtag` rows give 0.3 x ln(1 + posts) points, `own_post` rows give points only for engagement
(sent as 0), neither counts as a mention or a voice, families are capped per day and week, and `talked_about` needs
20 mentions from 3 voices in 2 families. So one busy account cannot make a place trend or earn a label; I send them.
The writer's role gets no `ranking.record_buzz`; it gets `private.trends_record_buzz`, which forces family
`instagram`, channel `hashtag`/`own_post`, voice `*`, no link, source = `ig:trends`.

Known limits:
- Nothing was proved against live Instagram (no account, by design). The answer shapes in the fakes follow the
  installed Instaloader 4.16.1 source; real answers may differ. If they do, the job halts (safe side) rather than
  reading wrongly.
- Web pages (start page, profile page) are judged by URL and a few challenge values, not bare words, because the web
  app's bundles name every error type. A challenge served as a normal-looking page could slip past the classifier
  until the library fails to read it, which then also halts. Unproven without a live account.
- Instaloader 4.16 reads hashtags only through the iPhone API host (`i.instagram.com/api/v1/tags/web_info/`); that
  one path is allowed, every other iPhone API call is refused unsent (`iphone_support=False` too).
- A 404 skips that target (no follow-up: the library's search fallback is cut off); it does not halt.
- Counts are a floor: posts deeper than `max_posts_per_target` (50) or older than `count_days` (2) are not counted.
- Business vs creator is read from the profile query (`is_business_account`, `account_type`,
  `is_professional_account`); if Instagram stops sending those, every account is skipped, never read.
- The process-wide patch of `requests.Session.send` is safe because the job runs as its own process; it is removed
  after each read (test_requests_patch_is_removed_after_use).

What is left or risky:
- Server gate (database tests, not run here):
  - `bash apps/api/scripts/test-db.sh` (or `supabase db reset`), then pgTAP:
    `supabase test db` (runs every file in supabase/tests, including `pdig_trends_test.sql` and the updated
    `001_coverage_test.sql`), or one by one with pg_prove against the test database:
    `pg_prove -d <test db> supabase/tests/pdig_trends_test.sql supabase/tests/001_coverage_test.sql supabase/tests/005_purge_drill_test.sql supabase/tests/010_purge_guard_test.sql`
  - Python on Postgres: `cd services/discovery && DISCOVERY_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/<test db> uv run pytest -m postgres tests/test_trends.py`
    (test_trends_postgres_roundtrip; it inserts a test place, runs the job over the fake Instagram, sends buzz, purges).
  - Risk in the pgTAP file: written blind; `throws_ok` codes (P0001) and the `refresh_buzz` expectations may need a
    small fix on first run.
- The alert command still has to be set on the server: `PLANSY_TRENDS_ALERT_CMD` in `~/.config/plansy/trends-nairobi.env`,
  pointing at whatever reaches the Mac orchestrator. Until then a halt alerts only by `alert.json`, the log, the
  alerts table and `DISCOVERY_ALERT_WEBHOOK` if set.
- Nilay's login: `instaloader --login <Plansy account>` on the server as the job's user, then
  `PLANSY_TRENDS_IG_USER` in the env file. The job never logs in.
- First live run: `uv sync --extra trends`, `discovery trends run --dry-run`, set `enabled = true`, run once by hand
  and read `discovery trends status` before the cron line.
- Cron not installed: `bash services/discovery/deploy/trends-cron.sh nairobi --install` (hourly at :17) is Nilay's /
  the operator's step.
- Venue list is empty: ops fills it from checked data (place uuid, location page id, business handle, area).
- Licence: Instaloader 4.16.1 is MIT (read in `instaloader-4.16.1.dist-info/licenses/LICENSE`); noted in the README.
- The brief said Python 3.12; uv first made a 3.13 venv, so I re-synced with `--python 3.12`; tests ran on 3.12.3.

## Founder said
nothing
