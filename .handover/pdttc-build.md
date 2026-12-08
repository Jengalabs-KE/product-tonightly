Status: finished
Model and effort I ran as: opus (claude-opus-5-5), medium

What I did: Checked robots.txt, TikTok's terms and the logged-out Creative Center trends page (8 Dec 2026): verdict `forbidden`, public data `no`, so `run` makes no request and says why. Built the job anyway, behind that verdict: careful client, strict hashtag matcher, its own table with source switch, opt-out guard, takedown and purge, plus `run`, `takedown` and `status` commands. Wrote unit tests (pass) and database tests (owed).

Files changed:
- services/ingest/TIKTOK_TRENDS.md (new)
- services/ingest/tonightly_ingest/tiktok_trends.py (new: verdict constants, run_job, CLI)
- services/ingest/tonightly_ingest/tiktok_trends_client.py (new: transport, robots, back-off, stops, "no public route" parser)
- services/ingest/tonightly_ingest/tiktok_trends_match.py (new: pure matching and row shaping)
- services/ingest/tonightly_ingest/tiktok_trends_db.py (new: source row, targets, writes, takedown, status)
- services/ingest/tests/test_tiktok_trends.py (new)
- services/ingest/tests/test_tiktok_trends_db.py (new, needs a database)
- supabase/tests/pdttc_tiktok_trend_counts_test.sql (new, pgTAP)
- .handover/pdttc-build.md

Wiring files touched: supabase/migrations/20261209116000_pdttc_tiktok_trend_counts.sql (new)

Tests run and result:
- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- in services/ingest: `python3 -m pytest -q tests/test_tiktok_trends.py tests/test_tiktok_trends_db.py`: pass
  `43 passed, 7 skipped in 0.09s` (the 7 skipped are the database tests; no DATABASE_URL here)
- in services/ingest: `ruff check tonightly_ingest tests`: pass, `All checks passed!`
- No Postgres, Supabase, Docker or GitHub Actions run.

Database tests owed (server gate):
- `cd services/ingest && DATABASE_URL=<local db> python3 -m pytest -q tests/test_tiktok_trends_db.py` (7 tests: source created paused and stays paused; paused source makes no request and refuses writes with 55000; rows carry source, page URL, country, fetch time and a rerun adds none; takedown of place and hashtag deletes and never re-adds; buzz opt-out honoured; purge deletes the rows; anon and authenticated have no rights)
- `supabase test db` (or `pg_prove`) for `supabase/tests/pdttc_tiktok_trend_counts_test.sql`
- Untested guesses to watch: the made-up place inserts assume `places` takes (id, name, category, location, listing_status) as in 005_purge_drill_test.sql; the event insert assumes `place_id` plus `city_id` is enough for a live event.

Waiting on Nilay:
1. DECISIONS #46 against this part's stop rule. #46 names "TikTok Creative Center public trend pages" and records "I take the terms-of-service risk". This part's brief says "if robots.txt or the terms forbid it, the job stops". The terms forbid it, so the job stops. I did not resolve this; it is Nilay's call.
2. Even with a "go" on point 1, there is no public route: the logged-out page holds no trend data in its HTML. The data comes from internal endpoints that the brief and rule 1 forbid us to call with forged or replayed signatures or tokens. So a "go" alone does not make this job fetch anything.
3. The kill switch: source `tiktok_creative_center` is created paused on first run. Only Nilay unpauses it (`update public.sources set paused = false where key = 'tiktok_creative_center';`). Even unpaused, nothing is fetched until the verdict constants change in a reviewed commit after a fresh check, and a real parser is written.

Terms and robots verdict: forbidden; public data: no.
- https://ads.tiktok.com/robots.txt (read 8 Dec 2026): `User-agent: *` / `Allow: /`. Allows it.
- https://www.tiktok.com/legal/page/row/terms-of-service/en (read 8 Dec 2026, "Last updated: 1 December 2025"), section 5: "You may not: ... use automated scripts to collect information from or otherwise interact with the Services". Forbids it.
- https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en (read 8 Dec 2026): 301 to /creative/creativeCenter/trends, a script shell titled "TikTok One Creative Suite" with a "Log in" button; no hashtags, counts or country list in the HTML. Kenya listed: not checked (not visible without running the page's scripts).
- Creative Center's own terms: not checked (no terms page or link found; the TikTok One terms are for account holders).
- https://www.tiktok.com/robots.txt (read 8 Dec 2026): blocks named AI and data crawlers entirely; for `*` disallows `/discover/trending/detail/` and `/search?`. Not the trends host.

Self-check against the brief:
- Robots, terms and public-page findings written with links, dates and both verdicts: done, TIKTOK_TRENDS.md table rows 1 to 7 and "Verdict".
- Paused or opted-out source, or a verdict that does not allow it, makes no request and writes nothing: done, tested with a transport that fails on any call (`test_verdict_not_allowed_makes_no_request` x5, `test_switched_off_source_makes_no_request` x3 incl. Kenya market switch off, `test_env_cannot_override_verdict`, `test_main_run_without_database_makes_no_request`).
- Disallowing robots.txt, 401, 403, login redirect, CAPTCHA page stop the run; 429 backs off; page cap holds; no cookie or signed header: done (`test_robots_disallow_stops_before_page`, `test_robots_403_means_disallow_all`, `test_site_refusals_stop_the_run` x6, `test_login_redirect_is_named`, `test_429_backs_off_then_succeeds`, `test_429_forever_gives_up`, `test_page_cap_holds`, `test_run_never_asks_for_more_than_max_pages`, `test_no_cookie_or_signed_header_is_sent`).
- Only clear matches kept; no creator, handle or unmatched hashtag reaches a row or log: done (`test_only_clear_matches_are_kept_and_nothing_personal_leaks` checks rows and every log line; plus ambiguous, blocked, not live, person name, short name, taken down and other-country tests).
- Every row has source, page URL, country and fetched time; rerun adds no duplicate: done without a database (`test_rows_carry_provenance_and_rerun_adds_no_duplicate`, `test_shape_rows_refuses_bad_provenance`, `test_two_pages_listing_one_hashtag_make_one_row`); the table has NOT NULL and checks on all four and a unique key; database tests owed.
- Taken-down item or hashtag removed and never re-added; paused source refuses writes; purge deletes rows: written as database tests (pytest and pgTAP), owed.
- Hand-over lists the database tests owed, says finished, is pushed: yes.

Known limits:
- No real parser: never saw the page's real format, so the parser returns "no public route" (by design of the brief). Tests use made-up parsed items.
- `TREND_PAGES` holds the checked page URL with Kenya and 7-day query values that I did not confirm the page honours; it is only used if the verdict ever changes.
- Matching is strict on purpose: a hashtag must equal a venue's or event's full name (optionally + nairobi/nbo/kenya/ke), at least 6 characters. Recurring events with two upcoming rows of the same title are dropped as ambiguous. Two- or three-word venue names with no venue word (e.g. "Mama ...") are dropped as possibly a person's name.
- Login and block detection is by URL and body markers; a new block page wording could be missed (the page would then still need a real parser to produce rows).
- The pre-run source row insert (`ensure_source`) is a write to `public.sources`; it never writes a trend row while paused.
- `ranking.tiktok_trend_optouts` is this job's own list; a hashtag takedown is not mirrored into `public.source_optouts` (whose scopes are domain, handle, venue, url). Venue opt-outs in `public.source_optouts` (scope venue, pattern = place id) and `ranking.buzz_optouts` are honoured.

What is left or risky:
- Schedule line for ps212 (infra/jobs/, not touched): `tiktok_trends: hourly at :17, python -m tonightly_ingest.tiktok_trends run (in services/ingest, DATABASE_URL set), 3 retries with back-off, alert on exit code 1 or 2`. Exit 0 = done or stopped on purpose (today: always, at once, no request).
- How ps208 would read the table: `select kind, item_id, day, sum(posts) as posts, min(rank) as best_rank from ranking.tiktok_trend_counts t join public.sources s on s.id = t.source_id and not s.paused and not s.opted_out where day >= current_date - 7 group by 1, 2, 3`. Read it as a weak signal (one source, one platform). It is not wired into ranking.buzz_observations or any public label; that is ps208's choice.
- `cli.py` and `README.md` (owned by other parts) do not mention this job; if wanted, add a line to services/ingest/README.md: "TikTok trend counts: see TIKTOK_TRENDS.md (`python -m tonightly_ingest.tiktok_trends`)." No other file outside this part needs a change.
- `.handover/pdttc-build.md` is outside the part's file list but the brief requires it.

## Founder said
nothing
