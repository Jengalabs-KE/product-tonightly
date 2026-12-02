Status: finished
Model and effort I ran as: opus, medium

What I did: Ticketsasa, Mookh and Quicket parsers, change checks, zero caps and the top-300 re-check were already on main (B26b-lite). I added `sites.py`, a site list that rules out sites with no parser at config load and in the fetcher. Listing pages now go through the change checks too, with their event links remembered. Tests now run with the network shut. New tests per site; terms note in plan/10 section 6.

Files changed:
- services/discovery/src/discovery/sites.py (new: parser sites and never-read sites, with robots.txt and terms notes)
- services/discovery/src/discovery/config.py (load_city refuses a source that names or points at a site with no parser)
- services/discovery/src/discovery/fetch.py (the fetcher refuses any URL or redirect into a never-read site, before robots.txt)
- services/discovery/src/discovery/pages.py (`links_key`, `remember_links`, `links`: a listing's event links kept under their own key)
- services/discovery/src/discovery/adapters/ticketing.py (`read_listing`: listing pages through the change checks; parser_version 7)
- services/discovery/src/discovery/store.py (a domain takedown also forgets a listing's kept links)
- services/discovery/tests/conftest.py (autouse `no_network`: name lookups and connections other than to localhost fail)
- services/discovery/tests/test_plb26b_parsers.py (new, 33 tests)
- services/discovery/tests/test_cheap.py (one count: the listing is now change-checked too)
- services/discovery/README.md, plan/10-cheap-discovery-plan.md (section 6: what the terms pages said)

Tests run and result:
- `cd services/discovery && uv run pytest -p no:warnings`: pass. `214 passed, 80 skipped in 3.41s`. The 80 skips are the Postgres tests: there is no DISCOVERY_TEST_DATABASE_URL in this cloud container (no Docker).
- `services/ingest`: `python -m pytest`: pass. `26 passed, 4 skipped in 0.28s` (the 4 skips are the database tests).
- Lint, ingest (`ruff check tonightly_ingest tests`, its own config): `All checks passed!`
- Lint, discovery: it has no lint config and no lint script. On ruff's default rules (`--isolated`) it already had about 237 findings before this part. My new files (sites.py, test_plb26b_parsers.py) are clean on those rules. The pyflakes errors (`--select F,E9`) were 35 before and 35 after, none in a file I touched.
- I did not change `services/ingest/tonightly_ingest/events*.py`. No such file exists, and this part did not need one.

Self-check against the brief:
- Each parser turns its saved fixture page into events that match the schema: `test_each_parser_turns_its_saved_page_into_events_that_match_the_schema[ticketsasa|mookh|quicket]` runs `normalise_event` and checks the `Event` fields (title, tz-aware start, venue, KES, price order, ticket link on the site, source link, serialisable). `test_every_parser_site_has_a_saved_page_test` checks that the parser list equals the sites tested. The exact values per site are in the existing `test_b26lite.py::test_ticketsasa_…`, `test_mookh_…` and `test_quicket_…`.
- An unchanged page is skipped on the second run: `test_an_unchanged_site_is_skipped_on_the_second_run[ticketsasa|mookh|quicket]` (no page or listing parsed again, same events). Also `test_an_unchanged_listing_still_leads_to_its_event_pages`, `test_a_changed_listing_is_parsed_again_and_its_new_links_kept`, and the existing `test_an_unchanged_page_is_skipped_by_etag_and_logged_unchanged`.
- Every site switch is off by default and robots.txt is honoured:
  - Off by default: `test_every_parser_site_is_switched_off_by_default_in_the_real_config`.
  - robots.txt: `test_robots_txt_that_disallows_the_site_is_obeyed[each site]` (only robots.txt is asked for) and `test_robots_txt_that_disallows_only_event_pages_keeps_them_unread`.
  - Sites with no parser: `test_a_ticket_source_naming_a_site_with_no_parser_is_refused_at_load[7 sites]`, `test_any_source_pointing_at_a_never_read_site_is_refused_at_load[6 URLs]`, `test_the_fetcher_never_asks_a_never_read_site_for_anything`, `test_a_redirect_into_a_never_read_site_is_not_followed`.
- The top-300 re-check list is built from the places table: existing `test_b26lite.py::test_top_recheck_selects_at_most_300_places_most_viewed_first` (at most 300, most viewed first, from stored live places) and `test_top_recheck_reads_views_from_the_mart_with_the_narrow_grant`. The second is a Postgres test, skipped here. Unchanged pages are skipped: `test_top_recheck_uses_the_change_checks_and_skips_unchanged_pages`. I did not change this part.
- No network call in tests: the autouse `no_network` fixture in conftest covers every test. `test_no_network_call_can_happen_in_a_test` proves it: the real urllib transport and a raw socket both fail. The whole suite passes with the guard on.
- Zero cost caps and batch reading: these were already built and tested (`test_source_caps_default_to_zero_and_free_work_still_runs`, `test_the_batch_interface_sends_nothing_without_a_provider_or_with_no_room`). I did not change them.
- The nightly schedule stays off: I did not touch the deploy files.
- Hand-over says finished and is pushed: this file.

Sites with no parser, and why. A sub-agent read the terms pages logged out on 2 Dec 2026; the full notes are in `sites.py` and plan/10 section 6.
- Hustlesasa (also hustle.events): its robots.txt URL returns an app page, so by the B02 rule we fetch nothing until there is a partner deal.
- Eventbrite: its terms could not be read logged out (redirect to a sign-in), public search closed in 2019, and it has few Nairobi events. We use organisers' own feeds instead.
- Meetup: its terms page gave 403. The API needs a paid plan.
- Facebook, Instagram, TikTok, Google Maps: their robots.txt or terms forbid us, or our rules do (P3).

Known limits:
- The terms pages of Ticketsasa and Quicket could not be read (404 or 403). Mookh's terms section 13 says "personal, non-commercial purposes" and bars copying without consent. All three stay off until Nilay's terms check (plan/14, due 3 Dec). No new site was added: none in plan/10 passed both robots.txt and the terms test.
- The Postgres tests (80) were not run here: there is no database in this container. They need a run on jenga-cloud before merge (`DISCOVERY_TEST_DATABASE_URL=... uv run pytest`).
- An unchanged listing replays the links kept from its last read. Event pages that the `max_pages` limit left unread are still in that list, so they are read on later nights.
- The parser_version bump (6 to 7) makes every ticket page be re-parsed once after merge. The cost is zero (rules only).

What is left or risky: the Postgres run on the server. Nilay's yes per site after the terms check.

## Founder said
nothing
