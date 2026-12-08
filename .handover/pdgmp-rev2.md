# Hand-over: pdgmp rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/pdgmp-rev2-a1-3plupd (from origin/oracle/pdgmp at 46a2644)
Report: `.review/pdgmp-r2.md`: 3 findings (0 blocker, 1 major, 1 minor, 1 low). Tests: pass. Verdict: fix needed.
Read: `git diff 3b51fb21..origin/oracle/pdgmp`, `.review/pdgmp-r1.md`, `.handover/pdgmp-fix1.md`.

## Round 1 finding 1: FIXED

Evidence: `load_rows` (services/gmaps/tonightly_gmaps/load.py:32) builds only place_ratings_external,
place_sources and place_external_ids rows; `FIELDS` and the field-value loop are gone. `PgStore.write`
has no place_field_values insert and no `recompute_place_fields` call. My probe over both clearing
fixture pages gives the tables {place_external_ids, place_ratings_external, place_sources} only. Tests
`test_no_place_field_values_row_is_ever_loaded` and `test_pgstore_write_runs_no_field_value_insert_and_no_recompute` pass.

The new major (report finding 1) is a different path, present since round 1 and not made by the fix:
the public place API (`getPlace`, contract `access: "public"`) returns every place_sources row as
`credits`, so the job's place_sources row shows "Sources: Google Maps" on our own place pages and
exposes the licence text "Google Maps public page (terms not cleared)".

## Look for, point by point

1. Other ways to public places or a public read: finding 1 (getPlace credits from place_sources, shown
   on the web place page and night card) and finding 2 (concierge catalog source label). Holds for:
   raw_facts (read only by the 24-month retention sweep; no trigger or function copies it); places.source_ids
   (not written by this job; the b08_03 trigger syncs places -> external ids only); place_external_ids and
   place_ratings_external (restrictive policies unchanged; B25 rating average is round 1 minor 2, left on
   purpose, not made worse). The purge's "hide listings with no source left" counts a google_maps_web
   place_sources row as a source, but losing name, category or location already hides the place in
   recompute, so no wrong result found.
2. Scan change: holds. Probe results: an email or a person's name in the phone field becomes `None`
   (`normalise_business_phone` returns `+digits` or nothing); "call jane 0722 000 111" becomes
   "+254722000111" with the text dropped; a nested `phone` key (raw_facts.hours.phone) is still caught
   (place_sources is not in discovery's PHONE_ALLOWED and the skip is top level only). A forged top-level
   `phone` with a non-phone value is skipped, but only code that bypasses `shape()` can make one; the job
   always shapes first (job.py), so not raised. Business phone policy itself is unchanged from round 1
   and now sits staff-only in raw_facts instead of a public field.
3. Gate, takedown, purge, kill switch, dry run: holds. clearance.py, takedown.py, cli.py and the migration
   are untouched. The place_sources and ratings source-switch triggers still refuse a paused source; the
   takedown function and purge_source still delete place_sources, ratings and external ids. Dry run
   prints the new "facts stay in place_sources only" line. No dead code (`Jsonb` and `date` still used).
   One README line is now false: finding 3.
4. Changed tests, none weakened: test_load_rows_carry_provenance (dropped field-value asserts that no
   longer apply; phone now asserted present in raw_facts, matching the new rule); test_scan_catches_...
   (email planted in raw_facts.name, still a real catch); test_cli_dry_run_... (two added asserts);
   four new tests added. Checked each in the diff.
5. Round 1 attacks re-run: the shipped record STOPs before any request (output below). Fixtures reader
   with a real database: NOT RUN (no database in this session, as the brief says).

## Tests run (services/gmaps)

- `timeout 900 uv run pytest -q`: `51 passed in 0.42s`
- `uvx ruff check .`: `All checks passed!`
- `uv run python -m tonightly_gmaps run --targets tests/fixtures/targets.txt --dry-run --fixtures tests/fixtures/pages`:
  `STOP: Google Maps pages are not allowed (robots: allows, terms: forbids, checked 2026-12-08).` then
  `No request was made, no browser was started, nothing was written.` (exit 0)
- Probe script (scratch only, not committed): scan attacks above.

Owed, not run (server gate): `supabase/tests/pdgmp_google_maps_web_test.sql`; the fixtures reader
against a real database; an API contract test for finding 1 once fixed.

No Google Maps page was opened.

## Founder said

(nothing in this session)
