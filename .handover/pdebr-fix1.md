Status: finished
Model and effort I ran as: opus, medium (Mac seat mac-plansy-b; the brief asked for sonnet)
What I did: Fixed the three majors of .review/pdebr-r1.md. `enabled = false` now holds the Eventbrite API host, so
neither re-check caller makes a call. A refusal or rate stop ends every later Eventbrite re-check in the run, with a
cap of 60 calls. A merged event is re-checked on its other source's page whenever Eventbrite is skipped or errors.
Files changed:
- services/discovery/src/discovery/adapters/eventbrite.py (RecheckRun, RECHECK_MAX_CALLS, other_source_url, held check, stops)
- services/discovery/src/discovery/freshness.py (one RecheckRun per run; fall-back to the other source)
- services/discovery/src/discovery/config.py (held_hosts adds eventbriteapi.com while no eventbrite source is enabled)
- services/discovery/README.md (re-check bullets and the tests line)
- services/discovery/tests/test_eventbrite_rechecks.py (new)
- .handover/pdebr-fix1.md
Wiring files touched: services/discovery/src/discovery/freshness.py and services/discovery/src/discovery/config.py
(both listed). No change to fetch.py, cli.py or schedule.py: both callers already pass `city.held_hosts()` into their
fetcher (cli.py `_setup`, schedule.py constructor), and BudgetedFetcher forwards `is_held`.

Tests run and result (Mac, uv, every command under the heavy lock):
- `uv run pytest tests/test_eventbrite.py tests/test_eventbrite_rechecks.py tests/test_store_freshness_takedown.py tests/test_schedule.py tests/test_cli.py tests/test_adapters.py`: pass. `83 passed, 40 skipped in 1.23s`
- config.py changed, so also `uv run pytest` (the full suite): pass. `639 passed, 104 skipped in 10.55s`
- The new test file fails to import on the old code (no RecheckRun), so each new case is new behaviour.
- The skipped tests are the Postgres variants of make_store (no DATABASE_URL here).

Database tests owed (server gate): the Postgres variants of tests/test_eventbrite_rechecks.py and
tests/test_eventbrite.py: `cd services/discovery && DISCOVERY_TEST_DATABASE_URL=<db> uv run pytest tests/test_eventbrite.py tests/test_eventbrite_rechecks.py`
(DISCOVERY_TEST_DATABASE_URL is the variable tests/conftest.py reads). The "source paused" skip is read from `public.sources` on Postgres only. It goes
through the same skip branch as "no token" and "disabled", which are tested on SQLite, so the fall-back is the same.

Self-check against "Done when":
- Disabled source, token set, stored due event: no API call from either caller. Tested by
  test_a_disabled_source_makes_no_recheck_call_from_the_cli_fetcher (PoliteFetcher with held_hosts=city.held_hosts(),
  transport fails if called) and ..._from_the_scheduled_tick (BudgetedFetcher over a fetcher given city.held_hosts(),
  as schedule.py builds it).
- Two due events and a 401, 403 or 429: exactly one call. Tested by
  test_a_refusal_stops_later_eventbrite_rechecks_in_the_run (real PoliteFetcher, parametrised), and by
  test_the_run_flag_stops_on_a_refusal_even_when_the_fetcher_does_not (a plain fetcher, so the run's own flag is what
  stops it).
- A good reply with Retry-After or a rate header at 0 stops later calls, and that reply is still read: tested by
  test_a_good_reply_with_a_rate_stop_is_read_and_stops_later_calls.
- Calls per run never pass the cap: test_eventbrite_recheck_calls_never_pass_the_cap (cap set to 2, four due events,
  two calls, two skipped).
- A merged event whose Eventbrite re-check is skipped or errors is still checked on its other source, a cancellation
  there is noticed, and no eventbrite page is asked. Tested by
  test_a_merged_event_is_checked_on_its_other_source_when_eventbrite_is_skipped (no token; disabled) and
  ..._when_eventbrite_errors (API 500); test_a_merged_event_with_a_normal_other_page_stays_scheduled is a control.
- An event whose only source is Eventbrite is skipped, not crawled: test_an_eventbrite_only_event_is_skipped_not_crawled,
  plus the existing test_recheck_without_a_token_or_when_purged_asks_nothing.
- README.md matches: the re-check bullets now say all of the above. The old line saying re-checks ignore the city
  config is gone, and "Off again: any one of them stops all reads" is now true.
- The hand-over says Status: finished and is pushed: this file on mac/pdebr-fix1-a1.

Known limits:
- The fall-back uses a web page of the other source only, never a calendar or RSS feed file. One feed holds many
  events, so a "cancelled" anywhere in it must not cancel this one. A merged event whose only other source is a feed
  is still skipped while Eventbrite is skipped.
- The cap (60) is a module constant, not read from the city config's max_calls_per_run (re-checks do not get the city
  config). Pass it in if per-city caps are wanted.
- After a stop, the remaining Eventbrite-only events are skipped and tried tomorrow (next_check_at + 1 day), as before.

What is left or risky:
- Findings 4 to 9 of .review/pdebr-r1.md are not fixed (out of scope for this round):
  4 the migration's `on conflict do nothing` if the writer creates the row first;
  5 `approved_by` free text could hold a person's name;
  6 `discovery recheck --min-interval` has no 5 s floor for the API host;
  7 venue name and address kept for a possible private home;
  8 `takedown --organiser` misses withheld organiser names;
  9 the unused `complete` / `lists_partial` state.

## Founder said
nothing
