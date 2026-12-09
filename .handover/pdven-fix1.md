Status: finished
Model and effort I ran as: sonnet, medium
What I did:
- Finding 1: hours are written once only by an `hours` page; a menu or prices page never replaces a stored venue_site value; a page with fewer days than the stored value is held (outcome `hours_held`) and queued once for a person (`venue_site_hours` candidate). Menu items still load.
- Finding 2: `hours_from_line` rewritten: each day group takes the time ranges after it, "closed" gives none, two-letter days only with `schema=True` (schema.org strings), "every day"/"daily" read, times never read from longer digit runs, "11 - 3pm" read only as a sane range, any line that does not read cleanly gives nothing.
- Finding 3: before every run with a database the job reads `discovery_optouts` and `source_optouts` (domain, url, venue) into the fetcher's list; unreadable means exit 3, no request, no write. `takedown --host` calls `private.admin_add_optout` as well as writing the local file. Venue opt-outs are also honoured per page.
- Finding 4: page hash kept only for `written` and `unchanged`; popped for every other outcome and for a load error; `takedown --all` clears the page memory.
Files changed: services/venue-crawl/src/venue_crawl/{facts,load,job,cli}.py, README.md, tests/{test_facts,test_load,test_cli,test_db}.py, .handover/pdven-fix1.md
Wiring files touched: none
Tests run and result:
- `uv run pytest -q` (services/venue-crawl): pass, last lines `........ [100%]`, 9 skipped (test_db.py, no database; 6 earlier + 3 new)
- `uv run ruff check .`: pass, "All checks passed!"
Database tests owed (server gate): `VENUE_CRAWL_TEST_DATABASE_URL=<db built from supabase/migrations> uv run pytest -q tests/test_db.py` — new: test_db_a_recorded_host_opt_out_is_read_back, test_db_the_admin_consoles_url_and_venue_opt_outs_are_read, test_db_fewer_days_never_replace_the_stored_week
Self-check against the brief:
- Menu page with fewer days does not replace fuller hours: test_load `test_a_menu_page_with_fewer_days_never_replaces_the_full_week` (real Jiko menu page) and the hours-page case that goes to review.
- Five probed lines: one case each in test_facts `test_hours_lines`; "closed" days get none.
- Two-letter schema strings still parse: `test_schema_org_opening_hours_strings_keep_two_letter_days` and a JSON-LD page test.
- DB-only opt-out host/URL not fetched with empty `--data`: test_cli `test_a_host_opted_out_only_in_the_database_is_not_fetched` (fake connection, fake web records asks); scope names mapped in `test_source_optouts_scope_names_map_to_kinds`.
- `takedown --host` records in DB: test_cli (asserts the `admin_add_optout` call).
- Unreadable DB opt-outs: `test_a_live_run_stops_when_the_database_optouts_cannot_be_read` (exit 3, no write).
- Dry run on fixtures with no database: existing `test_dry_run_on_fixtures` still passes.
- Page memory per outcome: `test_a_page_is_skipped_next_run_only_after_written_or_unchanged` (8 outcomes) and `test_a_load_error_keeps_no_page_hash`.
- `takedown --all` clears memory: `test_takedown_all_clears_the_page_memory`.
Known limits:
- "Mon-Fri 9-5" with no am/pm is left out (a stretch over 18 h is not read); "Closed Mon, Tue-Sun 10-6" (closed before the day) is left out whole.
- A venue_site hours value a person approved with fewer days is then the stored value and later pages compare to it.
- Findings 3 and 4 are in one commit (shared test file edits). I wrote `facts.py` edit and the test_db append with a script instead of the Edit tool; the content is in git as normal.
What is left or risky: the SQL in the new db tests and `private.admin_add_optout(..., NULL)` run as the job's database role are not run here (server gate). The job's role needs execute on `private.admin_add_optout` for `takedown --host`.

## Founder said
nothing
