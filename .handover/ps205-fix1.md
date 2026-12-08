Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the four majors, one commit each with tests. The redirect gate now rides through BudgetedFetcher and fails closed; both re-check jobs obey the clearance list (new VenueGate); Westgate is held (cleared = "no", seed commented out); the browser closes every WebSocket and uses a closed-port proxy.
Files changed:
- services/discovery/src/discovery/clearance.py (GatedFetcher fails closed; new VenueGate, venue_gate)
- services/discovery/src/discovery/budget.py (hop_check through BudgetedFetcher.get)
- services/discovery/src/discovery/freshness.py (run_rechecks takes gate)
- services/discovery/src/discovery/toprecheck.py (run_top_recheck takes gate)
- services/discovery/src/discovery/render.py (route_web_socket, CLOSED_PORT_PROXY)
- services/discovery/src/discovery/schedule.py, cli.py (wiring)
- services/discovery/config/seeds/nairobi-clearance.toml, nairobi-jsonld.txt, services/discovery/README.md
- services/discovery/tests/test_clearance.py (updated and new cases), tests/test_clearance_rechecks.py (new)
Wiring files touched: schedule.py (nightly re-check and top-300 get the gate), cli.py (recheck command gets the gate). pipeline.py and fetch.py: not touched.
Tests run and result: `uv run pytest tests/test_clearance.py tests/test_clearance_rechecks.py tests/test_store_freshness_takedown.py tests/test_schedule.py tests/test_cheap.py tests/test_adapters.py tests/test_b26lite.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_cli.py`: pass. Last line: `190 passed, 72 skipped in 3.23s` (skips are the Postgres cases).
Database tests owed (server gate): the Postgres variants (make_store param "postgres") of tests/test_clearance_rechecks.py and the existing store, schedule and b26lite tests, on the server with Docker (scripts/test-db.sh).
Self-check against the brief:
- Budgeted wrapper, redirect to another host makes no request, robots.txt included: test_a_redirect_through_the_budgeted_wrapper_makes_no_request_to_the_other_host (asserts no "elsewhere.example" in asked).
- Fetcher that cannot take hop_check is never used: GatedFetcher now raises NotCleared before any request; test_a_fetcher_that_cannot_check_hops_is_never_used.
- Un-cleared site, run_rechecks makes no request for stored events, ticket links, names the skip: test_an_uncleared_site_is_not_re_read_for_its_stored_events_and_ticket_links (also a redirect case, and a missing/broken-list case). A skipped item is pushed to tomorrow (top-300: a week), so it is not due on every tick.
- Top-300 does the same: test_the_top_300_job_skips_an_uncleared_venue_site_and_names_it, and the redirect case.
- Item another non venue-page source vouches for is still re-checked: test_an_item_another_source_vouches_for_is_still_re_checked (and the top-300 place with a luma source).
- Westgate not cleared, seed not read: test_the_nairobi_lists_kicc_stays_listed_and_is_not_read (nothing cleared, only the KICC seed, barred-path checks on a fixture list that clears the row). Nilay's yes is what switches it back on: record his word and date in the row's reason, set cleared = "yes", uncomment the seed line.
- Browser closes WebSockets and uses the proxy: test_the_browser_is_a_plain_launch... (fake launcher checks route_web_socket("**/*") closes, and launch_kw has proxy 127.0.0.1:9).
Known limits:
- The browser is not run for real (no browser in the cloud); the WebSocket route and proxy are checked with the fake launcher only. Whether Chromium honours a closed-port proxy for every unrouted connection is unverified; also the proxy also needs a real run to confirm route.fulfill pages still load.
- An item is gated only when every one of its sources is a venue-page (jsonld) source; a venue-page source with no list counts as a broken list (nothing re-read). The venue-page test is the source key starting "jsonld".
- Skipped re-check items write last_checked as "now" only if they never had one (same as the held-host path).
- The venue gate is built from the city's jsonld sources and data folder; the dry-run `recheck` CLI uses the same.
Known limits also: minors and the low from round 1 were left alone as asked.
What is left or risky: nothing blocking. Nilay's decision on Westgate (cinema film times) is still open.

## Founder said
nothing
