Status: finished
Model and effort I ran as: opus, medium
Source verdict: robots: allows (/maps/place/ under User-agent: *), terms: forbids (Google Maps Additional Terms, Prohibited Conduct: "mass download or create bulk feeds", "create or augment any other mapping-related dataset (including ... business listings database)"), job allowed: no. Checked 8 Dec 2026, logged out; only robots.txt and the two terms pages were requested, no place or search page.

What I did: services/gmaps is the job frame: clearance gate (clearance.json, read first, 30-day expiry), PlaceReader interface with no live reader (none written: the terms forbid it), record shape, provenance, load rows, kill switch, takedown and purge commands, README with the quoted lines.
The migration adds google_maps_web to public.sources (paused), a takedown list plus a trigger that refuses this source's rows for a listed place (55000), private.gmaps_web_takedown(), and restrictive read rules so visitors never read its ratings or outside IDs.
With the shipped record the command stops before any request, browser or database, and says why.

Files changed:
- services/gmaps/README.md, clearance.json, pyproject.toml, uv.lock
- services/gmaps/tonightly_gmaps/{__init__,__main__,_reuse,clearance,cli,job,load,reader,record,takedown}.py
- services/gmaps/tests/{conftest,test_gate,test_job,test_record}.py, tests/fixtures/targets.txt, tests/fixtures/pages/ChIJTestPlace{AAA1,BBB2,CCC3,STOP}.json (made-up venues)
- supabase/migrations/20261209121000_pdgmp_google_maps_web.sql
- supabase/tests/pdgmp_google_maps_web_test.sql
- .handover/pdgmp-build.md

Wiring files touched: supabase/migrations/20261209121000_pdgmp_google_maps_web.sql (new; source row, takedown table, trigger on place_field_values / place_ratings_external / place_sources / place_external_ids, takedown function, two restrictive select policies).

Tests run and result:
- in services/gmaps: `uv run pytest -q` (uv from ~/Work/scratch/2026-12-08-pdnls-uv2/bin, through the heavy gate): pass
  `46 passed in 0.13s`
- the same suite in the tonightly-ingest:dev image (python -m pytest -q): pass, `46 passed in 0.26s`
- in services/gmaps: `uvx ruff check .` (ruff 0.17.6): pass, `All checks passed!`
- dry run on the fixture, shipped record (`python -m tonightly_gmaps run --targets tests/fixtures/targets.txt --dry-run --fixtures tests/fixtures/pages`):
  ```
  STOP: Google Maps pages are not allowed (robots: allows, terms: forbids, checked 2026-12-08).
    - terms: forbids
    - the record says allowed: no
  No request was made, no browser was started, nothing was written.
  ```
- the same dry run with a test record that clears everything (test_cli_dry_run_with_a_clearing_record_says_what_it_would_do, -s):
  ```
  Clearance: allowed (robots: allows, terms: allows, checked 2026-12-08). Reader: fixtures. Pages: at most 40, one every 15 s.
  Dry run without a database: kill switch and takedown list not read; no place is matched, so rows are shown for an example place.
  would write ChIJTestPlaceAAA1 -> <our place>: 1 place_external_ids, 9 place_field_values, 1 place_ratings_external, 1 place_sources
  would write ChIJTestPlaceBBB2 -> <our place>: 1 place_external_ids, 4 place_field_values, 1 place_ratings_external, 1 place_sources
  skip ChIJTestPlaceCCC3: ChIJTestPlaceCCC3: the name carries a phone number or email address
  Done: fields_dropped_for_privacy 1, pages_read 3, refused 1, would_write 2.
  ```

Database tests owed (server gate):
- supabase/tests/pdgmp_google_maps_web_test.sql: on an empty, reset database with this branch's migrations, `supabase test db` (Supabase CLI at ~/Work/state/wt/tonightly-skeleton/node_modules/.bin/supabase, run from this worktree), or that file alone with pg_prove. It checks: source row paused; paused refuses writes (55000); our value beats a google_maps_web value; visitors and app users read no google_maps_web rating or outside ID; purge_source removes only this source and leaves it paused; takedown deletes only this source's values, keeps the place live, refuses new values / re-link under a new Google ID / the old ID on another place / new ratings; recompute still runs on a listed place; only the service runs a takedown.
- Also re-run supabase/tests/001_coverage_test.sql: the new table gmaps_web_takedowns has RLS on, a staff-only read policy, no anon grant.
- Not run by me: no database used in this part (brief).

Self-check against the brief:
- Missing, "not checked", expired or forbidding verdict means no request, no browser, no write: test_gate.py, one test per case (missing, unreadable, robots not checked, terms not checked, terms forbid, robots forbid, expired, future date, allowed false, allowed flag edited alone, wrong source, non-object), each with a reader and a store factory that raise if called. Plus a clearing record with no live reader still stops.
- Paused or opted-out source makes no request and no write: test_job.py test_paused_* and test_opted_out_* (FakeStore, ExplodingReader). The database side is in the pgTAP file.
- A fake reader's record gets every provenance field and the source tag: test_record.py test_every_provenance_field_and_the_source_tag and test_load_rows_carry_provenance.
- Planted reviewer names, review text, photos and emails are never kept: test_planted_reviews_names_photos_and_emails_are_never_kept (fixture AAA1 carries them), plus the email-in-address and phone-in-name tests and the personal-data scan over every row.
- A taken-down place is never updated or revived, and the purge removes only this source: test_takedown_rule, test_taken_down_place_is_not_read_or_written, test_taken_down_place_under_a_new_google_id_is_not_revived, the job never creates a place (test_run_writes_only_places_we_have); database side in the pgTAP file (owed).
- README quotes robots.txt and terms lines with date, and the verdict matches the clearance file: test_readme_quotes_match_the_record and test_shipped_record_says_no_and_the_gate_agrees.
- The command runs and says what it would do or why it stops: dry-run outputs above (test_cli_dry_run_*).
- Hand-over says Status: finished and is committed: this file (the orchestrator brief says commit, never push).

Known limits:
- PgStore (the real database writer) has no test against a database; its SQL follows the vendor importer's and is covered only by review. The database rules it relies on are in the owed pgTAP file.
- The new-ID takedown check in Python compares the exact normalised name within 150 m; a renamed place under a new Google ID would pass that check. It still cannot be created (the job never creates places) and cannot attach to the listed place (the database trigger checks our place id).
- A takedown hides the place if Google was its only source for name, category or location (the same rule as purge_source). The job only touches places that already have another source, so this should not happen in practice.
- The shared code (discovery's privacy and robots, the vendor importer's hours, price and categories) is imported from sibling folders by path (_reuse.py), not as installed packages.

What is left or risky:
- For Nilay: DECISIONS #46 accepts the terms risk, but this part's order was stricter: run only where robots.txt AND the terms allow it. The Google Maps terms forbid it, so the job stops before any request. Going further is your call. If you say go, the next step is a Playwright reader (plain launch, honest user agent, run-time robots.txt check), a new clearance record, and unpausing the source.
- plan/18 (Google content never on a non-Google map): field values from this source rank below venue, ours, open data and partner, but they could still fill an empty field or beat a vendor value in public.places, which is public and shown on our own map. Ratings and outside IDs are hidden from visitors by the migration. Before any live run, decide: the simplest safe option is to stop writing place_field_values and keep facts in place_sources only.
- services/discovery/src/discovery/sites.py still says "Google Maps terms forbid scraping" for site `google`; left as it is (brief).
- No scheduler wiring (ps212 owns infra/jobs/); the one command is `python -m tonightly_gmaps run --targets <file>`.

## Founder said
nothing
