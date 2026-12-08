Status: finished
Model and effort I ran as: opus, high (Mac seat mac-plansy-b; the server part build had blocked only because uv is
missing on jenga-cloud)

Sites cleared and not cleared: 25 sites in `services/venue-crawl/config/sites.toml`, filled only from
knowledge/research/2026-12-explore-source-facts.md table B (same rows and reasons as ps205's clearance list).
- Cleared (1): Westgate Shopping Mall (westgate.co.ke), allowed path /movies/ only; barred /office/, /api/,
  /checkout/, /cinema/, /seat-plan. The note names no hours, menu or price page, so no page is listed: a run reads
  nothing from Westgate until a person adds a store page path and a `[[site.page]]` entry.
- Not cleared (24): every other row (terms unknown or not read, no robots.txt, not checked from our network, a bot
  check in front (The Junction), or terms bar it (Luma, Mookh)). Each row carries its reason.
No live site was fetched in this part.

What I did: a new uv project `services/venue-crawl`: site list and gate; discovery's PoliteFetcher with every request,
redirect hop and robots.txt gated by the list; weekly change check by page hash; Crawl4AI (offline, saved HTML only) to
text; facts by rules (schema.org first); a loader with provenance; the source switch, takedown and chain review; a
command with --dry-run and --fixtures; a migration for the paused `venue_site` source row; 114 tests; a README.

Files changed:
- services/venue-crawl/{pyproject.toml, uv.lock, .gitignore, README.md}
- services/venue-crawl/config/sites.toml
- services/venue-crawl/src/venue_crawl/{__init__, __main__, cli, sites, fetching, text, facts, load, job}.py
- services/venue-crawl/tests/{conftest, test_gate, test_facts, test_crawl4ai_offline, test_lockfile, test_load, test_cli, test_db}.py
- services/venue-crawl/tests/fixtures/{sites.toml, web/index.json, web/*.html} (made-up venues only)
- supabase/migrations/20261209122000_pdven_venue_site_source.sql (new)
- .handover/pdven-mbuild.md

Wiring files touched: supabase/migrations/20261209122000_pdven_venue_site_source.sql (the `venue_site` source row:
type site, licence class public_page, paused). Discovery is a path dependency; no discovery file changed.

Tests run and result (Mac, uv 0.13.13, CPython 3.13; every test command under the heavy lock):
- `uv sync`: ok. `uv.lock` has 85 packages and none of patchright, playwright-stealth, unclecode-litellm, litellm
  (overridden off with `sys_platform == 'never'`; uv `environments` limited to CPython on Linux and macOS).
- `uv run pytest -q` without a database: `108 passed, 6 skipped` (the 6 are the database tests).
- With `VENUE_CRAWL_TEST_DATABASE_URL` on the Mac's local Plansy database (supabase_db_tonightly; every test rolls
  back, and the fixture applies this part's migration inside that transaction): `114 passed`.
- `uv run ruff check .`: `All checks passed!`
- Dry run on fixtures, `uv run venue-crawl run --dry-run --fixtures tests/fixtures --sites tests/fixtures/sites.toml`:
  Jiko menu read (hours for 2 days, 2 menu items, 2 left out); Jiko hours read (7 days); Rooftop drinks read
  (3 items, 3 left out); Guarded blocked (captcha or bot check; host stopped, no workaround); unknown.example
  listed under NOT CLEARED, NOT READ.
- Dry run on the shipped list: no page read; `NOT CLEARED, NOT READ (24)`.

Database tests owed (server gate): `cd services/venue-crawl && VENUE_CRAWL_TEST_DATABASE_URL=<db built from
supabase/migrations> uv run pytest -q tests/test_db.py` (6 tests). They passed on the Mac's local database.

Self-check against "Done when":
- Uncleared, look-alike or redirected host and a broken list mean no fetch: tests/test_gate.py.
- robots.txt refusal, 429, 403, bot check, login redirect stop that host only: tests/test_gate.py.
- Crawl4AI on saved HTML with sockets disabled: tests/test_crawl4ai_offline.py.
- Hours, menu items and prices from made-up pages; unclear prices left out; no personal data kept: tests/test_facts.py.
- Provenance and source tag on every record; paused source makes no request and no write; empty read wipes nothing;
  taken-down place never updated; venue's own menu never replaced; takedown removes menus, values and rows:
  tests/test_load.py and tests/test_db.py.
- No stealth or impersonation package in the lock: tests/test_lockfile.py.
- Dry run works: tests/test_cli.py and the output above.

Known limits:
- Westgate is cleared but no page is listed, so the job loads nothing live yet.
- Text rules handle clear cases only (day words plus a time range; table rows with name and priced cell). PDF or image
  menus are not read. `priceRange` is kept only as `$` symbols (band 1-4); a KES range is left out.
- Matching needs the place's website host to equal the page host (www. ignored).
- `fake-useragent` and plain `playwright` are installed because Crawl4AI imports them at load; neither is called and
  no browser is downloaded.
- Crawl4AI makes empty cache folders on import; they go to the data folder (`CRAWL4_AI_BASE_DIRECTORY`).

What is left or risky:
- The Crawl4AI credit line in the app's About or Credits screen (not this part's file): text is in the README
  "Credit" section; the command's help already prints it.
- One site list with ps205's `services/discovery/config/seeds/nairobi-clearance.toml` (same `[[site]]` shape; the
  25 rows agree today). Keep one file once both land.
- Scheduler: ps212 needs a weekly `cd services/venue-crawl && uv run venue-crawl run` (exit 3 = alert).
- The server needs uv to run this job.

## Founder said
nothing
