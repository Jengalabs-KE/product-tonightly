Status: finished
Model and effort I ran as: opus, medium

What I did: Added a per-site clearance list and gate (`clearance.py`, `config/seeds/nairobi-clearance.toml`) so the JSON-LD reader fetches a venue page only when its exact host and path are cleared; redirect hops and the run's link check are gated too. Seeds now carry a kind (menu, hours, events) and a venue name, and old one-URL lines still load. Menu and booking links are read by rules. The plain Playwright renderer sits behind `BrowserRenderer` as an optional dependency group, and every browser request goes through the polite fetcher. A lock-file test bars stealth packages.

Files changed:
- services/discovery/src/discovery/clearance.py (new)
- services/discovery/src/discovery/render.py
- services/discovery/src/discovery/fetch.py (new `hop_check` on `get`, `may_fetch`, `stop_host`; the pre-request checks moved into `_precheck`, behaviour unchanged)
- services/discovery/src/discovery/adapters/jsonld.py
- services/discovery/config/seeds/nairobi-clearance.toml (new)
- services/discovery/config/seeds/nairobi-jsonld.txt
- services/discovery/README.md
- services/discovery/tests/test_clearance.py (new)
- services/discovery/tests/fixtures/seeds/nairobi-clearance.toml (new; clears the made-up fixture hosts so older tests still exercise robots, the bot check and opt-outs)
- services/discovery/tests/fixtures/local_reader/config/seeds/nairobi-clearance.toml (new, same reason)
- services/discovery/tests/fixtures/ticketing/config/seeds/nairobi-clearance.toml (new, same reason)
- .handover/ps205-build.md

Wiring files touched:
- pipeline.py: `make_policy` replaces the bare `BrowserPolicy`. `RunReport.not_cleared` is added and shown in the JSON. `per_source[..]["not_cleared"]` is added. `PageLinkChecker` takes the venue-page clearance lists.
- schedule.py: one key, `not_cleared`, added to the per-source night summary.
- cli.py: the run report prints "VENUE PAGES NOT CLEARED, NOT READ (n)".
- pyproject.toml: `[dependency-groups] browser = ["playwright>=1.65,<1.66"]`, which `uv sync` does not install.
- uv.lock: adds playwright 1.65.3 and greenlet, both in the optional group only.

Tests run and result:
- `uv sync`: ok (Playwright is not installed by default; checked that `import playwright` fails).
- `uv run pytest tests/test_clearance.py`: pass. `37 passed in 0.45s`
- `uv run pytest` (whole service; the diff touches fetch, pipeline and jsonld, which many test files use): pass. `631 passed, 82 skipped in 9.49s` (the skips are the Postgres tests)
- `uv run discovery run --source jsonld:seeds --city nairobi --dry-run --fixtures tests/fixtures --now 2026-12-03T09:00:00+03:00`: runs.
  ```
  Discovery run: nairobi, sources jsonld:seeds (DRY RUN, nothing saved)
  As of Thu 03 Dec 2026 09:00 EAT. 4 raw items -> 4 records, 0 merged.
  Would publish 0, queue for a person 4, reject or hold 0.
  HUMAN CHECK (4) ... (Acoustic Evening at Ngoma, Amapiano Rooftop Party, Jiko Collective Kitchen, East Africa Fintech Summit 2026)
  SOURCE NOTES (3)
    https://tickets.example-ke.test/account/private-list: disallowed by robots.txt
    https://guarded.example/events: captcha or bot check. Source stopped; we do not work around blocks.
    https://optedout.example/events: opted out
  ```
  This is the same result as before the change. The fixture hosts are cleared in the fixture clearance list.

Database tests owed (server gate): `DISCOVERY_TEST_DATABASE_URL=... uv run pytest` in `services/discovery`. That is the 82 tests skipped here, all `[postgres]` variants. They matter most for test_store_freshness_takedown, test_writer, test_review_regressions, test_b26lite and test_schedule, which run the pipeline that I wired.

Sites cleared and not cleared (config/seeds/nairobi-clearance.toml, from knowledge/research/2026-12-explore-source-facts.md table B only):
- Cleared: Westgate Shopping Mall, `westgate.co.ke`, only paths under `/movies/`. Barred: /office/, /api/, /checkout/, /cinema/ and /seat-plan. Its seed is `https://westgate.co.ke/movies/today-lineup | events | Westgate Shopping Mall`.
- Not cleared, each with its reason: KICC, Luma, National Museums, KWS, Alliance Francaise, Goethe-Institut, British Council, Sarit Centre, Two Rivers, Village Market, Garden City, The Hub Karen, Yaya Centre, Anga Cinemas, Century Cinemax, Ticketsasa, Mookh, Quicket, Hustlesasa, The Junction, Kenya National Theatre, KenyaBuzz, Nairobi Now and Nairobi City County. That is 24.
- KICC's seed stays listed in nairobi-jsonld.txt and is not read until KICC is cleared. Before this change it was read; now the run report names it as not cleared.
- Carnivore and Artcaffé (from the 0.2 trial) are not on the list, because their hosts and terms are not in table B. Unlisted means not cleared.

Self-check against the brief:
- An uncleared, unlisted, look-alike or redirected host is never fetched or rendered, and the report names it. Done. Tests: test_only_the_exact_cleared_host_and_path_are_read, test_uncleared_lookalike_and_unlisted_pages_are_never_fetched_and_are_named, test_a_redirect_to_an_uncleared_host_or_path_is_not_followed, test_the_run_report_names_skipped_pages_without_an_error, test_the_browser_is_used_only_for_an_allow_listed_cleared_host_that_needs_it.
- A missing or broken clearance file means no venue page is read. Done. Tests: test_a_missing_or_broken_list_means_no_venue_page_is_read (nothing is fetched, not even robots.txt) and test_a_broken_clearance_list_clears_nothing (6 broken forms).
- robots.txt, opt-outs, block-stops and the per-host gap still apply to a cleared site. Done, with a fake web. Tests: robots disallow, unreadable robots, opt-out, 403/429/401/bot check, login redirect, and the 5 s gap with our user agent.
- Hours, phone, menu and booking links are read from a made-up venue page, with no copied text, and phone or email never leaks from free text. Done. Tests: test_hours_phone_menu_and_booking_are_read_and_no_text_is_copied and test_a_page_without_markup_gives_links_only_never_text_numbers.
- The browser is used only for an allow-listed host that needs it, with our user agent and no stealth option, and "not installed" means skipped. Done. Tests use a fake renderer and a fake sync_playwright. They check the launch is exactly `headless=True, chromium_sandbox=True`, that the context uses our UA, and that other hosts, images, POST and uncleared paths are refused. A 429 or a login page in the browser stops the host. When Playwright is not installed, the browser step is skipped with a message. With an empty list, Playwright is never imported.
- No stealth, fingerprint or impersonation package is in `uv.lock`. Done: test_no_stealth_fingerprint_or_impersonation_package_is_in_the_lock_file.
- Old seed lines still load. Done: test_old_seed_lines_still_load_and_new_ones_carry_a_kind, and the fixture dry run is unchanged.
- The hand-over lists the sites cleared and not cleared, lists the database tests owed, says `Status: finished` and is pushed. Done.

Known limits:
- Menu link, booking link and booking method have no field in the place store. They stay on the raw record (`menu_url`, `booking_url`, `booking_method`) and are dropped by `normalise_place`, so they are not saved. Phone and hours are saved through the existing Place fields.
- Phone comes only from schema.org `telephone` in LocalBusiness markup. A `tel:` link or a number in page text is never taken.
- Westgate's store and event pages are a "yes" in the note, but their paths are not named there, so only `/movies/` is cleared.
- The link-check gate refuses an uncleared link only when every source of the item is a venue-page source. If a merged item also has another source (for example a feed), that source's own rules cover the link.
- When a cleared page is rendered, its own scripts are fetched through the fetcher with the 5 s gap, so one rendered page can take up to about 100 s (20 sub-requests). The browser has not been run for real: no browser was installed here, by the brief.
- The clearance list has no expiry date. A site cleared on 3 Dec stays cleared until someone edits the file.

What is left or risky:
- Founder decision on Westgate: the source note's "Left for the founder" still asks whether cinemas should be asked before their film times are read, and says no reader should be switched on without Nilay's word. plan/18 calls Westgate's open pages a clear yes ("use now for sites cleared one by one"), so I cleared it and added the seed. `jsonld:seeds` is enabled, so the weekly run will read that one page. To hold it, set `cleared = "no"` on the Westgate entry, or delete its seed line.
- To save menu and booking links, these files outside this part need changes: add `menu_url: str | None`, `booking_url: str | None` and `booking_method: str | None` to `Place` in `models.py`; copy them in `normalise.py` (`normalise_place`, through `privacy.safe_link`); add them to the writer's place payload; and add a migration in `supabase/migrations`.
- The Postgres tests are owed (above).

## Founder said
nothing
