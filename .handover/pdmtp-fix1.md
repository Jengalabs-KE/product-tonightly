Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed the three majors of review round 1: Meetup opens for the job alone through a new `Site.job` field (major 1), `purge-source` before the first run now stops the job (major 2), and group and organiser takedowns now hide stored events (major 3). Each has tests. README switch-on, take-down and Known limits updated.
Files changed:
- services/scrapers/meetup/src/scrape_meetup/gate.py, adapter.py, job.py
- services/scrapers/meetup/tests/conftest.py, test_gate.py, test_records.py
- services/scrapers/meetup/README.md
- services/discovery/src/discovery/sites.py, fetch.py, store.py
- services/discovery/tests/test_site_job_and_url_prefix.py (new)
- .handover/pdmtp-fix1.md
Wiring files touched: sites.py (`Site.job`, `no_parser_site(url, job=None)`, `check_source(..., job=None)`; the Meetup entry itself unchanged, `job` empty), fetch.py (`PoliteFetcher.job`, passed at `_get_one`), store.py (`_under_url`, used by `takedown(url=)` and `_forget_pages`).
Tests run and result:
- services/scrapers/meetup `uv sync`, `uv run pytest`: pass, `69 passed in 4.21s`. `uv.lock` unchanged.
- services/discovery `uv run pytest -W ignore tests/test_site_job_and_url_prefix.py tests/test_basics.py tests/test_store_freshness_takedown.py tests/test_cli.py tests/test_b26lite.py tests/test_plb26b_parsers.py tests/test_review_round1.py tests/test_review_regressions.py tests/test_cheap.py`: pass, `195 passed, 58 skipped in 2.56s` (the skips are database tests).
- `uv run python -m scrape_meetup run --dry-run`: stops. It says "STOPPED before any event-page request", Meetup "is never read", the job is switched off, and the terms are "not checked" with an empty permission record. "robots.txt read: no; event-page requests: 0".
- `uv run python -m scrape_meetup run --dry-run --fixtures tests/fixtures`: "page requests: 5 (4 event pages) from fixtures, no network; events found: 2; publish 0, queue 2, reject 0", with 2 events not kept (online, outside Nairobi).
Database tests owed (server gate): the build's list (unchanged: the Postgres runs of the discovery store, takedown and purge tests, and the job's Postgres run), plus these on Postgres:
- purge-source before the first run: gate stops the job, zero requests, nothing stored (`discovery_takedowns` query in `gate.stop_reasons`).
- group URL takedown (`--url https://www.meetup.com/<group>/`) hides the stored events, and a group with the same first letters is not hidden.
- organiser takedown, then a non-dry run, hides the stored event it reads again (`store.takedown(url=<event page>)`, `payload like`).
- Also the existing Postgres takedown tests, since `Store.takedown(url=)` now matches links under the target.
Self-check against the brief:
- Entry opened for the job: the job's fetcher may read meetup.com. A plain `PoliteFetcher`, a fetcher with another job name, `check_source` for any discovery source and a `ticketing` source naming meetup are refused. Tests: `test_opened_for_the_job_only`, `test_a_discovery_source_cannot_use_the_job_opening` and discovery's `test_site_job_and_url_prefix.py`.
- As committed, no request, not even robots.txt: `test_committed_job_makes_no_request_at_all` passes. Dry-run output above shows 0 requests.
- Purge before the first run: `test_purge_source_before_the_first_run_stops_it` uses discovery's own `purge-source` on an empty file store. The run stops with the kill-switch reason, zero requests and nothing stored.
- Group takedown: `test_group_takedown_hides_stored_events_at_once_and_they_stay_hidden` and `test_group_takedown_does_not_hide_a_group_with_the_same_first_letters`.
- Organiser takedown: `test_organiser_takedown_stops_new_events_and_hides_the_stored_one_when_read_again`, `test_organiser_on_the_opt_out_list_means_no_new_event_is_stored` and `test_organiser_dry_run_changes_nothing`. The name appears in no table the job wrote (the opt-out list and takedown record are excluded by design) and in no report line.
- README: "Switch on" step 1 and the gate list (condition 1 and 4) now describe `job="scrape:meetup"`; "Kill and take down" has the group route, the organiser behaviour, the `[crawl] pages` note and the purge-before-first-run note; a new "Known limits" section lists case-sensitive takedown URLs (finding 8).
- Major 1: fixed with the `job` field; the `said_yes` fixture in `tests/conftest.py` now sets `job="scrape:meetup"` on the real entry and runs the real check. Major 2: fixed in `gate.stop_reasons` with a `discovery_takedowns` query. Major 3 a, b, c, d: done as listed above.
Known limits:
- The URL prefix rule applies to every source's `takedown --url`, not only meetup.com links. No existing discovery test depended on exact matching, so I did not limit it.
- An organiser takedown hides a stored event only when the job next reads that page (the job stores no organiser name). A group URL takedown hides at once.
- `_hide_blocked` finds a stored record by `payload like %<event url>%`. This is fine for SQLite and Postgres but a text match.
- Takedown URLs are case-sensitive in the path (finding 8, left as is).
- The 7 minors and 1 low are not fixed.
What is left or risky: Switching on still needs Nilay's yes and the `job="scrape:meetup"` edit to the Meetup entry in sites.py. The Postgres tests above are owed.

## Founder said
nothing
