Status: finished
Model and effort I ran as: opus, medium

What I did: Built `discovery reddit-counts`, its own hourly job that counts mentions of known places and live events in r/Nairobi and r/Kenya through the official Reddit Data API (application-only token, oauth.reddit.com). It ships switched off (`enabled = false`) behind a closed terms gate (`terms_approved = false`) that blocks every call even with keys set. It stores counts only: no usernames, ids, links or text. It comes with a SQLite table, one Postgres table (`public.reddit_mention_counts`), purge, opt-out and takedown hooks, a deploy script with a `--print` cron line, a README section, offline tests and pgTAP tests.

Terms verdict: **not checked; gate closed.** On 8 Dec 2026 I tried four pages:
- https://redditinc.com/policies/data-api-terms: refused automated reading
- https://redditinc.com/policies/developer-terms: refused automated reading
- https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki: HTTP 403
- https://github.com/reddit-archive/reddit/wiki/API and /wiki/OAuth2: read, but archived 2015-16 pages, not current terms. What they say:
  - "Clients connecting via OAuth2 may make up to 60 requests per minute."
  - The rate-limit headers are `X-Ratelimit-Used`, `X-Ratelimit-Remaining` and `X-Ratelimit-Reset`.
  - The user agent should read "`<platform>:<app ID>:<version string> (by /u/<reddit username>)`", and "NEVER lie about your user-agent."
  - Tokens come from POST `https://www.reddit.com/api/v1/access_token`.
  - `client_credentials` is for "Confidential clients (web apps / scripts) not acting on behalf of one or more logged out users."

As far as is known, and unverified here, commercial use needs Reddit's written approval. What Nilay would have to ask Reddit for: written approval for a commercial consumer app to read r/Nairobi and r/Kenya through the Data API with an application-only token, at about 30 requests an hour. We store only daily counts of mentions of venues and events we already know: no usernames, post ids, text or links. Nothing is used for model training, and data is deleted on request. He should also confirm the current rate limit and user-agent rule, and whether a "script" or "web app" client type is the right one.

Files changed:
- services/discovery/src/discovery/reddit_counts.py (new): the job, gates, matching, recomputed-window counting
- services/discovery/src/discovery/adapters/reddit_guard.py (new): a registered guard adapter that never fetches
- services/discovery/src/discovery/adapters/__init__.py: registers the guard
- services/discovery/src/discovery/fetch.py: adds `oauth.reddit.com` as an API host, the one token address, the form-encoded token POST and Reddit's rate-limit headers
- services/discovery/src/discovery/sites.py: reddit.com and redd.it are never-read sites, so no page or `.json` address is fetched
- services/discovery/src/discovery/config.py: `select()` leaves `reddit_counts` out of event runs
- services/discovery/src/discovery/schedule.py: `NOT_CRAWLED` includes `reddit_counts`
- services/discovery/src/discovery/writer.py: `SOURCE_KIND` maps `reddit_counts` to partner/partner
- services/discovery/src/discovery/store.py: SQLite table; takedown and purge remove counts
- services/discovery/src/discovery/cli.py: the `reddit-counts` command, in its own block
- services/discovery/config/cities/nairobi.toml: the `reddit:nairobi` block at the end
- services/discovery/deploy/reddit-counts.sh (new)
- services/discovery/README.md: a new section at the end
- services/discovery/tests/test_reddit_counts.py (new)
- services/discovery/tests/fixtures/reddit/answers.json (new, made up)
- supabase/migrations/20261208141000_pdrdt_01_reddit_counts.sql (new)
- supabase/tests/pdrdt_reddit_counts_test.sql (new)
- supabase/tests/001_coverage_test.sql: `reddit_mention_counts` added to the service-only list
- .handover/pdrdt-build.md

Wiring files touched:
- services/discovery/config/cities/nairobi.toml
- services/discovery/deploy/reddit-counts.sh
- supabase/migrations/20261208141000_pdrdt_01_reddit_counts.sql

Tests run and result:
- `cd services/discovery && uv run pytest tests/test_reddit_counts.py`: pass (27 passed, 1 skipped; the skip is the Postgres test).
- The changed core modules (fetch, store, config, cli, schedule, writer, adapters) are imported by almost every test file, so I ran the whole offline suite: `uv run pytest -p no:warnings tests/`: pass. Last line: `622 passed, 83 skipped in 8.35s`. The 83 skips are the Postgres-marked tests; there is no database here.
- No live call in any test (the conftest network guard is on). GitHub Actions were not run.

Self-check against the brief:
- **Disabled source, closed terms gate or missing key: no call, and the reason is shown.** `test_closed_gate_makes_no_call_and_says_why` covers switched off, terms false, terms "yes", no keys and one key. `test_purged_or_paused_source_makes_no_call` and `test_cli_with_shipped_config_makes_no_call` cover the rest. Each asserts zero GETs, zero POSTs and an empty fetch log.
- **No username, author id, post id, link or text in the store or the logs.** `test_no_personal_data_in_store_logs_or_output` uses a fixture that has all of them. It dumps every table, the fetch log, stdout, the captured logs and every state file, and asserts that none appear. It also checks the counts table's columns.
- **Secrets and tokens never in a URL, log line or error.** `test_secrets_never_in_url_log_or_error`: the token request is a form body with a Basic header, and the API calls carry the token in the header only. A leaky error that contains the token, the secret and the query string is cleaned before it reaches the report or the state file. `test_refused_token_stops_cleanly` covers a refused token.
- **Only known places and events are counted; nothing new is created.** `test_counts_only_known_live_items_and_nothing_new`: an unknown name, a taken-down place, a past event, a person-like name and a common-word name are not counted. The discovery_items and queue counts are unchanged. In Postgres, a foreign key to discovery_items refuses unknown items (pgTAP).
- **Every record carries source id, endpoint, licence class, day and fetched_at.** `test_every_record_carries_provenance`, plus NOT NULL columns and checks in the migration.
- **A second run over the same posts does not double a count.** `test_rerun_over_same_posts_does_not_double` (3 runs give the same counts) and `test_partial_day_is_left_for_the_next_run`.
- **A 429 or a rate-limit header stops the run without retrying.** `test_429_stops_without_retry` (exactly 1 GET) and `test_ratelimit_header_stops_the_run`.
- **Purge-source and takedown remove the counts, and they do not come back.** `test_purge_source_removes_counts_and_they_do_not_come_back`, `test_cli_purge_source_removes_counts`, `test_venue_takedown_removes_counts_and_keeps_it_out` and `test_opted_out_venue_name_is_not_counted`, plus pgTAP sections 4, 6 and 7.
- **Hand-over finished and pushed, with the terms verdict:** this file.

How double counting is avoided (the brief asked me to explain the choice): a recomputed window. Each run recounts every post from the start of yesterday (city time) and replaces the stored count of each day it read completely. Running again over the same posts gives the same numbers. No post id is stored anywhere, not even hashed. A day read only in part (a rate-limit stop or the call cap) is not written; the next run recomputes it. I chose this over a high-water mark because a mark needs saved state, and losing that state would double the counts.

Known limits:
- Days older than the window (2 days by default) are final. A post deleted on Reddit after that still counts; within the window it drops out on the next recount.
- One `/new` listing is read up to 10 pages of 100 per run. A very busy day (r/Kenya comments in particular) may never be read completely, so its comment counts are not written. Comments are off by default for this reason.
- Matching is by exact name only: no fuzzy match and no aliases. One-word names need an exact, case-sensitive match. Names of two or three Title Case words with no venue or event word are treated as people's names and skipped, so some real venues are missed on purpose.
- The user agent carries `(by /u/<name>)` only when `PLANSY_REDDIT_USERNAME` is set. Reddit asks for it.
- The `--dry-run` flag still makes the calls when every gate is open; it only saves nothing.
- On Postgres the job registers its `public.sources` row through the live writer. In a dry run with no row yet it makes no write; a real run creates the row first.
- The counts feed nothing yet: buzz and the trending score were not touched (plan 2.8 is a separate task).

What is left or risky:
- Nilay's steps before it can run: get Reddit's written approval (the request above), create the Reddit app, put the two keys in the server env file, set `terms_approved = true` and `enabled = true`, dry-run it, then add the cron line from `bash deploy/reddit-counts.sh nairobi --print` by hand.
- Merge risk: the sibling parts also add blocks at the end of `cli.py` (before `build_parser`), `nairobi.toml` and `README.md`. Each of my edits is a separate, marked block, so any conflicts should be easy to resolve by hand.
- Two files the sibling parts may also change: `fetch.py` (two small appended lines and the `post`/`_api_call` form-body branch) and `sites.py` (one new `Site` entry).
- **For the batched server gate** (none of these were run here):
  - `psql "$TEST_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pdrdt_reddit_counts_test.sql` (pgTAP: rights, text checks, paused source, takedown, opt-out, purge)
  - `psql "$TEST_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/001_coverage_test.sql` (now lists `reddit_mention_counts` as service-only)
  - `cd services/discovery && DISCOVERY_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/<test db> uv run pytest -m postgres tests/test_reddit_counts.py tests/test_store_freshness_takedown.py` (re-run and purge on Postgres, and the store's takedown and purge with the new delete)
  - Run them on a database built from `supabase/migrations` including `20261208141000_pdrdt_01_reddit_counts.sql`. Risk: the pgTAP file was written without a database to run it on, so a fixture detail may need fixing there.

## Founder said
nothing
