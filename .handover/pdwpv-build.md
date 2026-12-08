Status: finished
Model and effort I ran as: opus, medium

What I did: Built the Wikipedia pageviews job (`python -m tonightly_ingest.wikiviews link|run|takedown|status`), its own tables (links, views, opt-outs, runs) with switch, opt-out and purge triggers, and tests. Read the API docs, policies and robots.txt files and wrote them up in WIKIVIEWS.md. Finding articles (geosearch) is forbidden by en/sw Wikipedia robots.txt today, so the code refuses it; fetching views (wikimedia.org) is allowed.

Files changed:
- services/ingest/tonightly_ingest/wikiviews.py (commands, gate, Postgres store)
- services/ingest/tonightly_ingest/wikiviews_client.py (transport, robots.txt, pause, cap, back-off, stops)
- services/ingest/tonightly_ingest/wikiviews_link.py (pure linking rules, reconcile, tiles)
- services/ingest/tonightly_ingest/wikiviews_views.py (windows, row shaping)
- services/ingest/WIKIVIEWS.md
- services/ingest/tests/test_wikiviews.py
- services/ingest/tests/test_wikiviews_db.py
- supabase/tests/pdwpv_wikipedia_views_test.sql
- .handover/pdwpv-build.md

Wiring files touched: supabase/migrations/20261209115000_pdwpv_wikipedia_views.sql (new)

Tests run and result:
- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- in services/ingest, `python3 -m pytest -q tests/test_wikiviews.py tests/test_wikiviews_db.py`: pass
  `64 passed, 7 skipped in 0.18s` (the 7 skipped are the database tests: no DATABASE_URL)
- in services/ingest, `ruff check tonightly_ingest tests`: pass
  `All checks passed!`
- No other test file was changed. Postgres, Supabase and Docker were not started.

Database tests owed (server gate):
- `cd services/ingest && DATABASE_URL=<local db> python3 -m pytest -q tests/test_wikiviews_db.py` (7 tests: source created paused and nothing written; link, run, rerun adds nothing, takedown and no re-add; article takedown records URL opt-out; paused source refuses writes; purge deletes links; held place's link is blocked and not fetched; items query marks buzz opt-out)
- pgTAP: `supabase/tests/pdwpv_wikipedia_views_test.sql` (rights and RLS; one row per link and day; bot-count URL refused; one article one item; paused and opted-out source refuse writes (55000); place, article, buzz and URL opt-outs refuse links; takedown removes views and blocks re-adding; purge deletes links and views and leaves the source paused)
- The migration itself has not been applied to any database yet.

Waiting on Nilay:
- D11: the contact detail for the User-Agent (`INGEST_CONTACT`). Until set, the job prints that it waits on D11 and exits 0.
- The switch: source `wikipedia_pageviews` is created paused; only Nilay unpauses it.
- The robots.txt decision for finding articles (below).

Terms and robots verdict:
- Pageviews API (`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/...`): **allowed**. `wikimedia.org/robots.txt` redirects to `www.wikimedia.org/robots.txt`, which is 404 (no file, so allowed under RFC 9309). Access policy: "The API requires an HTTP User-Agent header for all requests."; "wait for each request to finish before sending another request."; "Data provided by the API is available under the CC0 1.0 license".
- Geosearch on `en.wikipedia.org` and `sw.wikipedia.org` (`/w/api.php`): **forbidden**. robots.txt, both hosts:
  ```
  # Friendly, low-speed bots are welcome viewing article pages, but not
  # dynamically-generated pages please.
  User-agent: *
  Allow: /w/api.php?action=mobileview&
  Allow: /w/load.php?
  Allow: /api/rest_v1/?doc
  Allow: /w/rest.php/site/v1/sitemap
  Disallow: /w/
  Disallow: /api/
  ```
  The operator's API rules point the other way for API clients, but do not exempt them: the Robot policy (https://wikitech.wikimedia.org/wiki/Robot_policy, last edited 16 Mar 2026) lists, among rules that "apply to any bot that connects to our environment": "Honor Robots.txt. Honor every directive in our robots.txt file." The same page gives Action API rates ("keep the concurrency of your requests to 1 at a time, and below 5 requests per second overall"), and API:Etiquette describes automated use of api.php ("If your task is not interactive ... you should use the maxlag parameter"). So the operator documents API use by bots, but its own robot policy says to obey robots.txt, which disallows `/w/`.
  The code reads robots.txt at run time and refuses: `link` stops after the robots.txt request, exit 3, nothing dropped or written. No way round it was built. Choices for Nilay: (a) ask Wikimedia (or read their answer) whether API clients are exempt; (b) take article links from the Wikidata importer (pdwkd) instead, if its source is allowed; (c) leave it off.
- Terms of Use section 4 (read word for word): no "automated uses ... that are abusive or disruptive", no "undue burden on an API". Sections 10 to 15 read in summary only.

Self-check against the brief:
- Terms, etiquette and robots findings with links, dates and a verdict: done, WIKIVIEWS.md "What I read" table and quotes. Two pages marked "not checked" (the page-views reference body, which loads by script; the rate-limits FAQ).
- Paused, opted out or no INGEST_CONTACT: no request, nothing written: done, tests `test_no_contact_means_no_request_and_no_write`, `test_paused_or_opted_out_means_no_request_and_no_write`, `test_domain_opt_out_means_no_request` (transport fails on any call).
- Disallowing robots.txt, 401, 403, block page stop; 429 backs off; cap holds: done, `test_robots_disallow_stops_before_the_api_is_called`, `test_401_and_403_stop_the_run`, `test_block_page_stops_the_run`, `test_429_backs_off_with_retry_after_then_succeeds`, `test_429_forever_gives_up`, `test_request_cap_holds`, `test_link_stops_on_robots_and_writes_no_link_it_did_not_see`.
- Person, area, far or differently named article not linked; removed, held, opted-out never looked up: done, the link cases in test_wikiviews.py; removed places are not read at all, held/opted-out ones are dropped before tiles are built (`test_tiles_only_around_eligible_items_so_blocked_ones_are_never_looked_up`).
- Every row has source, article, API URL and fetched time; rerun adds no duplicate; bot traffic not counted: done without a database (`test_rows_carry_source_article_url_and_time_and_skip_bots`, `test_run_fetches_views_and_a_rerun_adds_nothing_twice`, `test_pageviews_url_asks_for_people_only_and_daily`); database side owed (primary key (link, day), URL check needs `/all-access/user/`).
- Taken-down item or article removed and never re-added; paused source refuses writes; purge deletes rows: written as database tests, owed.
- Hand-over lists the owed tests, says finished, pushed: this file.

Known limits:
- Today no article can be linked (robots.txt), so `run` has nothing to fetch until Nilay decides.
- The exact `agent` values list was not confirmed on a readable page; `user` is from memory plus the concepts page (spider, automated). The database refuses any stored URL without `/all-access/user/`.
- Renamed or deleted articles are only noticed by `link` (geosearch), not by `run`; while geosearch is forbidden, a stale link keeps being asked for (a 404 just gives no rows).
- Linking rules are heuristics: person and area detection reads title qualifiers, coordinate types and word lists. A venue whose name ends in an area or road word (e.g. "... Village", "... Way") is skipped, which errs on the safe side.
- A geosearch circle can hit the 500-result cap in the city centre; this is counted (`full_tiles`) but not split further.
- Coverage is counted per `link` run (items checked, linked, doubtful pairs skipped by reason, not eligible) and shown by `status`; it is not tracked over time.

What is left or risky:
- Schedule line for ps212 (`infra/jobs/`): views daily at 03:30 Africa/Nairobi `python -m tonightly_ingest.wikiviews run --area nairobi`; links weekly Monday 04:10 Africa/Nairobi `python -m tonightly_ingest.wikiviews link --area nairobi`. Alert on exit code 3. Needs `DATABASE_URL` and `INGEST_CONTACT` in the job's environment.
- How ps208 (trending score) would read it: `ranking.wikipedia_views v join ranking.wikipedia_article_links l on l.id = v.link_id join public.sources s on s.id = v.source_id where not l.blocked and not s.paused and not s.opted_out`, summing `views` per (l.kind, l.item_id, v.day) across languages, comparing recent days with the 30-day baseline. A missing day means zero. It is a trend signal only; it must not change ratings.
- Reuse of pdwkd's Wikidata links later: Wikidata sitelinks (enwiki/swwiki titles) for items pdwkd has matched would give article titles without geosearch. A `how = 'wikidata'` value would need adding to the check on `ranking.wikipedia_article_links.how`, and pdwkd's own source must be allowed. Not done here (do not import another part's unmerged code).
- `services/ingest/README.md` (owned by another part) could list the new entry point; exact change: add a line "Wikipedia page views: see WIKIVIEWS.md (`python -m tonightly_ingest.wikiviews`)".
- The takedown of an article calls `private.admin_add_optout(url, 'url', request)` from b21, so it also lands in `discovery_optouts`, as the admin console does.

## Founder said
nothing
