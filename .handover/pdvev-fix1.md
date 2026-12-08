Status: finished
Model and effort I ran as: opus, medium (Mac seat mac-plansy-b)
What I did: Fixed both majors of .review/pdvev-r1.md. Hosts of seed lines that are not cleared are now held by every
fetcher, from the city config, so no link check, re-check or redirect ever asks them. venue_events requests now stay
on the seed's host: an off-host redirect, a robots.txt redirect or a cached off-host answer is refused before
anything is asked of the other host. Tests were written first; 13 of the 15 new tests fail on the old code. The 2 that
pass are the controls.
Files changed:
- services/discovery/src/discovery/adapters/venue_events.py (read_seed_lines, classify_seeds with "stricter line wins",
  denied_seed_hosts, only_host; seeds() uses them; the seed and event-page reads run inside only_host)
- services/discovery/src/discovery/fetch.py (PoliteFetcher.only_host and _off_host; get refuses an off-host hop and an
  off-host cached answer; the robots.txt redirect loop refuses an off-host hop; _bare helper)
- services/discovery/src/discovery/config.py (held_hosts(data_dir=None, today=None) adds denied venue seed hosts)
- services/discovery/src/discovery/cli.py, pipeline.py, schedule.py (pass data_dir, and in the pipeline the run's date,
  to held_hosts)
- services/discovery/README.md (pdvev section: held hosts, redirects)
- services/discovery/tests/test_venue_events_hosts.py (new, 15 tests)
- .handover/pdvev-fix1.md
Wiring files touched: none outside services/discovery/src/discovery/** (all in the list). The seed file, city file,
pyproject.toml and uv.lock are unchanged.

Tests run and result (Mac, uv, every command under the heavy lock):
- `uv run pytest -p no:warnings -o addopts="" tests/test_venue_events.py tests/test_venue_events_hosts.py tests/test_adapters.py tests/test_basics.py tests/test_schedule.py tests/test_cli.py tests/test_store_freshness_takedown.py tests/test_seedprobe.py`:
  pass. `164 passed, 18 skipped in 82.14s` (the listed files, plus the new file and test_seedprobe because fetch.py changed)
- The full discovery suite, because fetch.py and config.py are shared: `643 passed, 82 skipped in 89.34s`
- New tests on the old src: `13 failed, 2 passed` (the two that pass are the controls: a same-host redirect is followed,
  and other sources still follow cross-host redirects).
- Before the change, the listed files plus test_seedprobe gave `149 passed, 18 skipped`.

Findings:
1 (major) Fixed. `CityConfig.held_hosts(data_dir, today)` reads each venue_events source's seed lines (enabled or not,
  because stored events are re-checked) and holds the host of every line that `seeds()` would skip for its verdict or
  date: refused, ask-founder, stale, undated, future. PoliteFetcher refuses a held host before robots.txt, on every
  redirect hop too. Callers that already applied held_hosts now pass data_dir: pipeline.run (with the run's date),
  Scheduler.__init__ and cli._setup / _scheduler (PACKAGE_ROOT). A line with a broken URL is skipped, not a crash. A
  host with an allowed line and a line that is not cleared is not fetched, and the adapter's seeds() drops it too.
  Tests: test_a_ticket_link_to_an_uncleared_venue_is_never_asked_by_the_link_check (refused, ask-founder, stale,
  undated; pipeline with link_check on, and asserts the stored event really has that ticket link),
  test_a_refused_line_wins_over_an_allowed_line_for_the_same_host, test_a_broken_seed_line_does_not_crash_the_held_hosts,
  test_rechecks_in_a_new_process_never_ask_an_uncleared_venue (new fetcher, BudgetedFetcher as the tick builds it),
  test_the_scheduler_holds_uncleared_venue_hosts, test_the_top_recheck_never_asks_an_uncleared_venue.
2 (major) Fixed. `with fetcher.only_host(host):` (reached through BudgetedFetcher's attribute forwarding; a test
  double without it is used as is). Inside it, get() refuses a first URL off the host, a redirect hop off the host
  (before asking it), and a cached answer whose final URL is off the host. The robots.txt redirect loop refuses an
  off-host hop, so that robots.txt counts as unreadable and nothing is fetched from the venue. www. and the bare host
  are one host. The adapter wraps the seed read and the event-page read (self.read, so pages.py too). Other sources
  are unchanged. Tests: test_a_seed_page_that_redirects_off_host_asks_nothing_of_the_other_host,
  test_an_event_page_that_redirects_off_host_asks_nothing_and_the_venue_keeps_going (the other host answers 403;
  a second venue page is still read and the venue host is not stopped), test_a_redirect_that_stays_on_the_seed_host_is_followed,
  test_a_robots_txt_redirect_off_host_is_not_followed_for_this_source, test_other_sources_still_follow_redirects_across_hosts,
  test_a_cached_off_host_answer_is_not_handed_to_this_source.
Findings 3 to 12: not part of this round; left as they are.

Self-check against "Done when":
- A ticket link on a refused or ask-founder venue's host, linked from an allowed venue, causes no request to that host
  with the link check on, robots.txt included: the link-check test, refused and ask-founder cases.
- The same for a stale or undated line: the same test, stale and undated cases.
- The same in the scheduled run's re-checks and the top re-check, with no adapter in that process: the recheck,
  scheduler and top re-check tests.
- A seed page that redirects to another host makes no request there: the seed redirect test.
- An event page that redirects to another host makes no request there: the event-page redirect test.
- A 403 behind such a redirect cannot stop the venue's host: both redirect tests (403 behind them, venue not stopped,
  second page read).
- A redirect that stays on the seed's host (with or without www.) is followed: the same-host test.
- The earlier venue_events tests and the other listed files pass: the counts above.
- The hand-over says Status: finished and is pushed: this file on mac/pdvev-fix1-a1.

Known limits:
- A held venue host is held for every source, not only venue_events. If a ticketing or other source were cleared for
  a host that a venue seed line refuses, that source would not fetch it either. This is the stricter rule; today no
  such overlap exists.
- held_hosts() reads the seed file when a fetcher is built. A seed line edited during a long-running scheduler
  process takes effect at the next restart.
- The scheduler test builds Scheduler on the SQLite store, where its writer refuses after held_hosts is set. The
  test asserts that order. The Postgres scheduler tests skip here.
- Off-host ticket links on hosts that have no seed line at all (a ticket platform) are still link-checked by the
  pipeline, under the fetcher's usual rules. The rule is about hosts with a line that is not cleared.

What is left or risky:
- Database tests: none added. The 18 skipped in the listed set are the existing Postgres variants
  (`DISCOVERY_TEST_DATABASE_URL=<db> uv run pytest tests/test_schedule.py tests/test_store_freshness_takedown.py`).

## Founder said
nothing
