Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium
What I did: Finished the plan/10 section 12 follow-ups in services/discovery. Every money cap is now zero by default, each source has a monthly cap, the three ticket sites are off in config, and no browser host is allowed. Added a weekly re-check of the 300 most-viewed places that goes through the change checks, counted unchanged pages in the night report, and made the Ticketsasa parser read prices from the page text. Tests cover each "Done when" line.

Files changed:
- services/discovery/config/cities/nairobi.toml: ticket sites `enabled = false`; caps of $0 per night and per month; `[spend] zero_spend = true`; `[render] browser_allow = []`; `[schedule.top_recheck]` with a limit of 300, weekly.
- services/discovery/src/discovery/budget.py: zero defaults; `monthly_cap_usd`; `month_spend` (from `discovery_runs`); a zero company cap allows nothing, urgent work included, and raises no alert while nothing is spent.
- services/discovery/src/discovery/config.py: reads `zero_spend` and `browser_allow`.
- services/discovery/src/discovery/schedule.py: zero spend drops any model provider; each source's room is its nightly budget or its monthly cap, whichever is smaller; a source at its cap stops before its first page; the night report has `pages_unchanged`, the page counts per source and the top-300 line; the top-300 step runs once the night's sources are done.
- services/discovery/src/discovery/extract.py: `provider_from_env` (no key: none; zero spend: none; no paid provider is built yet); the per-source cap applies both when a text is queued and when a batch is sent (`held_by_source_cap`).
- services/discovery/src/discovery/pages.py: `PageStates.check`, the re-check's own change check (ETag/Last-Modified, then the main-text hash), kept under its own key (`recheck:` + URL) so it never makes an adapter replay stale items.
- services/discovery/src/discovery/store.py: a takedown also forgets the re-check's page memory.
- services/discovery/src/discovery/toprecheck.py (new): views from `mart_place_momentum` → `select_top` (at most 300) → `run_top_recheck` (unchanged pages stop at the check; a closure goes to a person; a venue is never closed automatically).
- services/discovery/src/discovery/render.py (new) and adapters/base.py, adapters/jsonld.py, pipeline.py: the Playwright allow-list. It is empty and no browser is installed.
- services/discovery/src/discovery/adapters/ticketing.py: Ticketsasa price comes from the visible page text (scripts, head, nav and footer are skipped); parser version 6.
- services/discovery/sql/002_top_recheck_views.sql (new): the discovery role may read 3 columns of `mart_place_momentum` (place_id, week, views), plus its own row-level-security read policy.
- services/discovery/tests/test_b26lite.py (new, 23 tests); tests/fixtures/ticketing_b26lite/ (new synthetic pages, fictional venues); tests/test_schedule.py (the 70% company-budget test now runs the paid path explicitly); tests/test_cheap.py (Ticketsasa Sunset now has price 1500, taken from the page's "Tickets KES 1,500").
- services/discovery/README.md.

Tests run and result (all through the heavy gate, in services/discovery, with uv 0.9.5 from ~/Work/scratch/2026-11-30-b26-tools/uvbin because the server has no uv on PATH):
- `uv run pytest` (offline, SQLite): pass. `166 passed, 76 skipped in 4.05s` (base before my change: `148 passed, 71 skipped`).
- `DISCOVERY_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b26lite uv run pytest` (my own test database, built by `TEST_DB_NAME=tonightly_b26lite bash apps/api/scripts/test-db.sh` from the 40 migrations): pass. `242 passed in 42.81s` (base: `219 passed`).
- No base failures.
- Lint: services/discovery has no Python linter set up (none in pyproject or the README), so I ran none. I checked my new files' imports by hand.
- Not run: the repo's pnpm turbo checks. My change touches no JS or TS package.

Self-check against the brief:
- An unchanged page is skipped and logged unchanged: `test_an_unchanged_page_is_skipped_by_etag_and_logged_unchanged` (304 by ETag: not parsed again, items replayed, `not_modified` counted), `test_the_same_main_text_in_new_markup_is_unchanged` (hash), `test_the_night_report_logs_unchanged_pages` ("11 pages unchanged" in the report), and the top-300 test (304 and same-text both "unchanged"). Sitemap `lastmod` skipping was already built and is counted as unchanged too.
- Each of the three parsers reads its fixture pages into events with date, time, venue and price: `test_ticketsasa_event_page_gives_date_time_venue_and_price_from_the_page_text`, `test_mookh_event_page_from_the_sitemap_gives_date_time_venue_and_price`, `test_quicket_listing_block_gives_date_time_venue_and_price`. No live site was fetched.
- Ticket sites are off in the default config: `test_default_config_has_every_ticket_site_off_and_zero_spend` loads the real `config/cities/nairobi.toml`. All three are `enabled = false`, and `select("all")` and `select("ticketing")` return none of them. The same test checks there is no Instagram or Facebook adapter.
- A source stops when its cap is reached, and the default cap is zero: `test_source_caps_default_to_zero_and_free_work_still_runs` and `test_a_source_stops_when_its_monthly_cap_is_reached` (unit tests), plus `test_the_night_stops_a_source_at_its_monthly_cap_and_never_calls_a_model` (Postgres). In that last test the real schedule stops luma with "monthly cap of $1.00 reached" after 0 fetches, and the other sources still run at zero caps.
- No model call happens without a key, and the batch interface is stubbed: `test_no_provider_without_a_key_or_while_zero_spend_is_on`, `test_the_batch_interface_sends_nothing_without_a_provider_or_with_no_room` (StubProvider.seen stays empty at zero caps), and the Postgres night test (a stub provider was plugged in, zero spend dropped it, `stub.seen == []`).
- The top-300 re-check job selects at most 300 places and uses the change checks: `test_top_recheck_selects_at_most_300_places_most_viewed_first` (320 ranked, 300 picked, most viewed first) and `test_top_recheck_uses_the_change_checks_and_skips_unchanged_pages` (every second-round request is conditional; 304 → unchanged, same text → unchanged, closure → queued). Both run on SQLite and Postgres. `test_top_recheck_reads_views_from_the_mart_with_the_narrow_grant` shows the role cannot read the mart without sql/002, and with it reads only those 3 columns.
- The hand-over says `Status: finished` and is committed (server session: committed, not pushed, as the brief says).

Known limits:
- sql/002 still has to be merged into supabase/migrations on the Mac. Until then the top-300 job finds no views and does nothing; the reason is in its output ("views not readable").
- The top-300 job runs only from the nightly schedule (Postgres). There is no separate `discovery top-recheck` command for the local SQLite store.
- The browser allow-list is a policy and a hook only (JSON-LD pages). No Playwright is installed and no renderer is plugged in.
- The Ticketsasa page-text price takes every "KES n" amount on the event page, from 50 to 300,000. A page that also names a table minimum spend would widen the range shown.
- Zero spend overrides `budget.company_day_usd` in app_config while it is on. Switching paid work on needs Nilay to set `[spend] zero_spend = false` and caps above zero, and someone to build a real provider.
- Readability: no new library. trafilatura 2.4.0 (free, Apache-2.0) was already in pyproject.
- One final count check (`uv run pytest`, offline, about 4 s) ran outside the heavy gate by mistake. Every other test run went through the gate.

What is left or risky:
- I left my own test database `tonightly_b26lite` on the shared local Postgres so review can re-run the tests. Drop it with `docker exec supabase_db_tonightly psql -U supabase_admin -d postgres -c "drop database tonightly_b26lite with (force)"`.
- Nilay's yes per ticket site (terms due Thu 3 Dec) flips `enabled` for that site only.

## Founder said
nothing
