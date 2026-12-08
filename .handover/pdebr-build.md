Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium

Source verdict:
- Read logged out on 8 Dec 2026; quotes and links are in services/discovery/README.md, "Eventbrite".
- API Terms of Use: NOT CHECKED. help article 833731 redirects to a sign-in page, and the support page
  (support.eventbrite.com/hc/en-us/articles/34860283116434-API-Terms-of-Use) answered 403.
- So nothing was read on storing, showing, credit, commercial use or deletion. Because of that, the
  code is built but ships OFF, and Nilay must read the terms before switching it on.
- robots.txt on www.eventbriteapi.com: HTTP 404, so there is no file.
- API reference and API Blueprint (read):
  - base https://www.eventbriteapi.com/v3, token as "Authorization: Bearer";
  - search shut on 12 Dec 2019;
  - default 2,000 calls an hour per token;
  - status values draft, live, started, ended, completed, canceled;
  - pages via has_more_items and continuation;
  - endpoints for organisation, venue and event by ID.
- The docs pages for rate limits, authentication and events are empty without JavaScript (not checked).
- Whether a personal token can read ANOTHER organisation's public events is not confirmed.

What I did:
- New adapter `eventbrite` reads only listed organisation, venue or event IDs through the official API.
- Wiring: the API host in fetch.py (token calls only), re-checks through the API in freshness.py, an
  entry in nairobi.toml (enabled = false, connections = []), and the public.sources row created paused.
- Added the README section and 27 offline tests with made-up recorded replies.

Files changed:
- services/discovery/src/discovery/adapters/eventbrite.py (new)
- services/discovery/src/discovery/adapters/__init__.py
- services/discovery/src/discovery/fetch.py
- services/discovery/src/discovery/freshness.py
- services/discovery/config/cities/nairobi.toml
- services/discovery/README.md
- services/discovery/tests/test_eventbrite.py (new)
- services/discovery/tests/fixtures/eventbrite/{org_page1,org_page2,event_cancelled}.json (new)
- supabase/migrations/20261209123000_pdebr_eventbrite_source.sql (new)
- supabase/tests/pdebr_eventbrite_source_test.sql (new)

Wiring files touched:
- adapters/__init__.py: REGISTRY entry and export.
- fetch.py:
  - `www.eventbriteapi.com` added to API_HOSTS;
  - two rate header names added to KEEP_HEADERS;
  - an API host asked WITHOUT a token is now refused instead of crawled as a public page. This is
    stricter for open.tiktokapis.com too, which only its adapter calls, with a token.
- freshness.py: run_rechecks asks adapters/eventbrite.recheck_event first. Eventbrite events go to the
  API, never to their page; every other item goes down the same path as before, only indented.
- nairobi.toml: a new [[sources]] block for eventbrite:nairobi, off.
- supabase migration 20261209123000_pdebr_eventbrite_source.sql: the public.sources row, paused.
- config.py: not touched.

Tests run and result (in services/discovery, on jenga-cloud):
- uv is not on the PATH. I used the uv 0.9.5 binary at ~/Work/scratch/2026-12-08-pdnls-uv2/bin/uv:
  `uv sync --python /usr/bin/python3` once, through the heavy gate.
- `uv run pytest tests/test_eventbrite.py tests/test_adapters.py tests/test_plb26b_parsers.py
  tests/test_store_freshness_takedown.py tests/test_social_ig.py tests/test_social_fbtt.py
  tests/test_social_fix1.py`:
    164 passed, 21 skipped in 2.48s
  (the skips are the Postgres variants)
- The whole offline suite, because fetch.py, freshness.py and nairobi.toml are shared by almost every
  test: `uv run pytest`:
    621 passed, 93 skipped in 14.23s
- `uv run discovery run --source all --city nairobi --dry-run --fixtures tests/fixtures
  --now 2026-12-03T09:00:00+03:00` (exit 0):
    Discovery run: nairobi, sources luma:nairobi, ical:venues, rss:organisers, jsonld:seeds, vendor:apify, poster:inbox, submissions:form, poster:whatsapp (DRY RUN, nothing saved)
    As of Thu 03 Dec 2026 09:00 EAT. 27 raw items -> 24 records, 2 merged.
    Would publish 2, queue for a person 17, reject or hold 5.
- `discovery sources --city nairobi` lists:
    eventbrite:nairobi eventbrite ticketing risk medium off, first 20 to a person
- No test was red on the starting commit among those I ran.

Database tests owed (server gate):
- supabase/tests/pdebr_eventbrite_source_test.sql (pgTAP, 4 checks: the row exists, paused, not opted
  out, its handle and licence class), after the migration is applied.
- The Postgres variants of the store tests in tests/test_eventbrite.py
  (DISCOVERY_TEST_DATABASE_URL=... uv run pytest tests/test_eventbrite.py):
  - paused and purged: no write;
  - planted values;
  - partial reply;
  - re-check cancelled;
  - re-check without a token or when purged;
  - takedown by url, organiser and venue;
  - purge-source.
- tests/test_store_freshness_takedown.py on Postgres, because the freshness.py branch moved.

Self-check against the brief:
- Off, no token, empty list, paused or opted out: no request and no write.
  test_off / no_token / empty_list / paused / opted_out_or_purged all use a NoCalls fetcher that fails
  the test if anything is asked. The paused and purged cases also check that discovery_items is empty.
- A recorded reply becomes Nairobi events with every provenance field and the source tag.
  test_recorded_reply_becomes_nairobi_events_with_provenance:
  - the online-only and Mombasa events are dropped;
  - the source tag, event ID, link, licence, credit and fetch time are in the raw fields and in the
    clean record (evidence and SourceLink);
  - 5 s pass between calls.
- Planted values are never kept and the token never appears.
  - test_planted_people_descriptions_images_and_token_never_kept: no description, image, attendee,
    order, email, phone or person's name in the stored rows, clean records or kept fields. The token
    is in no note, error or fetcher log line.
  - test_token_is_cut_from_errors: a transport error that carries the token comes back as ***.
- 401, 403, 429 and a partial reply.
  - test_401_403_429_stop_the_run: one call, then stop; the second connection is never asked.
  - test_429_rests_the_host_by_retry_after.
  - test_retry_after_or_rate_header_on_a_good_reply_stops_after_it.
  - test_call_cap_and_page_limit.
  - test_partial_reply_does_not_mark_missing_events_gone: page 2 answers 500 and the stored rows
    stay unchanged.
- Only the API host with a token is allowed; eventbrite web pages stay refused.
  - test_fetcher_allows_only_the_api_host_with_a_token: no token, http, eventbrite.com, .co.ke and
    api.eventbrite.com are all refused, even with a token.
  - test_api_redirect_is_never_followed.
  - test_plb26b_parsers.py passes; sites.py is unchanged.
- A re-check uses the API, and a cancelled event is noticed.
  - test_recheck_uses_the_api_and_notices_a_cancelled_event: the only host asked is
    www.eventbriteapi.com, and the action is "cancelled".
  - Moved time and sold out are also covered.
  - With no token, or when purged, nothing is asked.
- Takedown and purge hide these events and a later run does not revive them.
  - test_takedown_hides_and_a_later_run_does_not_revive covers url, organiser and venue.
  - test_purge_source_hides_everything_and_stops_later_runs: no calls after the purge.
  - These run on SQLite. The Postgres runs are owed to the server gate (above).
- The hand-over says finished and is committed. This session does not push (orchestrator brief).

Known limits:
- No public city search exists: only IDs that organisers connected or approved can be read.
- Not confirmed: whether a personal token can list another organisation's events. Test it with one
  ID first.
- The venue-events `status` filter value "live,started,canceled" comes from the organisation
  endpoint's documentation and is not confirmed for venues.
- Eventbrite's rate-limit header names were not documented in anything we could read. The adapter
  honours Retry-After and two common names.
- "Postponed" is not an Eventbrite status, so it is not detected. A moved start time is detected and
  goes to a person.
- A re-check cannot see the city config's `enabled` switch. Pausing the row, purging, or unsetting the
  token stops re-checks.
- The writer maps an unknown adapter to sources.type 'site'. The migration's row (licence 'partner',
  paused) is found by key first, so the writer keeps it. writer.py was not touched; to give
  `eventbrite` its own entry in writer.SOURCE_KIND, add `"eventbrite": ("site", "partner")` there
  (another part owns writer.py).

What is left or risky (Nilay):
1. Read the Eventbrite API Terms of Use while signed in. If they forbid storing or showing these
   facts, leave the source off.
2. Make your own token and set PLANSY_EVENTBRITE_TOKEN on the server.
3. List approved organisation, venue or event IDs with who approved each and the date.
4. Set enabled = true AND unpause public.sources 'eventbrite:nairobi'.
5. Dry run first.

## Founder said
nothing
