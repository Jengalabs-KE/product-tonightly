# Hand-over: pdgmp rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/pdgmp-rev1-a1-shpay4, started from origin/oracle/pdgmp at 0112fa17 (base 9c124f40)
Report: .review/pdgmp-r1.md (8 findings: 0 blockers, 1 major, 6 minor, 1 low; Tests: pass; Verdict: fix needed)

## Round 1 earned (decision 144 (6))

- "Done when" with a test per case: the build brief is not in the repo, but `.handover/pdgmp-build.md` has a self-check that maps each requirement to named tests (gate cases, kill switch, provenance, planted personal data, takedown, README quotes, dry runs). Present.
- Pasted output of touched tests and lint: present (`46 passed`, `All checks passed!`, both dry-run outputs).
- Self-check and known limits: present (PgStore untested against a database, new-ID name match, takedown can hide a Google-only place, shared code by path).
- Building on the server without a push is not a finding (brief). Round 1 was earned.

## Rules judged

1. Does it do what the goal says, and nothing extra: mostly. Job frame only, no live reader, no selectors, no Google page opened. Exception: the loader would put Google values into public `places` (finding 1).
2. Clearance gate first; missing, unreadable, not checked, expired, future date, "no", wrong source, not an object: holds; each case has a test with an exploding reader and store. Editing `allowed` alone does not open it (tested). A full "yes" record still stops (no reader). Way past the 30-day expiry: `run --today` (finding 3, minor).
3. Ways past the gate: env (only DATABASE_URL; no bypass flag): holds. `--fixtures` with a real database: refused unless `--dry-run`, and a dry run never writes: holds. Record path `--clearance` to a forged file: still no reader: holds.
4. Record only the listed facts; no review text, reviewer names, photos, posts, Q&A: holds (no field exists for them; fixture AAA1 plants them; test passes). Phone and website under discovery's privacy rules: holds. Personal-data scan on every text value: holds (name refuses, other fields drop, scan_rows over every row).
5. Provenance (source, external ID, URL, licence class, credit, fetch time, extract version): holds in place_sources.raw_facts and the record; field values carry source, licence class and fetch time.
6. Values never replace venue, ours, Overture or OSM: holds by licence_rank. But they fill empty fields and beat vendor values in public `places`: finding 1 (major).
7. Migration source row paused; paused or opted out = skipped, no request, no write: holds (job test; database: B08-17 triggers refuse with 55000 on field values, place_sources and ratings).
8. New triggers on place_field_values, place_ratings_external, place_sources, place_external_ids leave other sources' results unchanged: holds (they return early when the row is not this source's). Cost: a per-row plpgsql call on every other source's bulk writes (finding 6, minor).
9. Restrictive select policies: other sources' reads unchanged (source_id and system are NOT NULL, so `<>` never hides a null row): holds. Derived public reads still use this source's rating (search quality score) and name source label (finding 2, minor). Staff are hidden too (policies cover all authenticated); not a finding.
10. private.gmaps_web_takedown: security definer, search_path '', every name schema-qualified, execute revoked from public/anon/authenticated and granted to service_role only: holds. Takedown list has RLS on, staff-only read, no anon grant: holds. Place-only takedown plus a later place delete fails (finding 7, minor).
11. Removed or taken-down place never updated, re-linked or re-created: holds for the same place_id and Google ID (trigger, tests); find_place skips hidden and removed places; job never creates places. Renamed place under a new Google ID: passes the Python check, still stopped by the database when it maps to the same place, not when it maps to an unmerged twin (finding 5, minor).
12. One command removes this source's values everywhere within 24 hours: holds (`purge` calls private.purge_source; `takedown` for one place).
13. PgStore SQL vs supabase/migrations and the vendor importer: columns, conflict targets (place_ratings_external (place_id, source_id), place_sources (source, source_id), place_external_ids (system, external_id)), recompute_place_fields(uuid, text[], boolean) signature, field names in place_field_columns, and uncast parameters (as the vendor importer does) all match. No defect found; it is still untested against a database.
14. Slow rates with back-off, no proxies, no CAPTCHA solving, no stealth package, no login: holds (10 s floor, 50-page ceiling, 600 s back-off, stop on pushback; no browser at all). Page cap counts only successful reads (finding 4, minor).
15. Source tag, credit, kill switch: holds. Licences: psycopg not recorded (finding 8, low). AGPL: no AGPL tool used.
16. Tests: run, pass, and test the change with fakes; fixtures made up (same placeholder numbers as discovery's tests); no secrets; no `main` change (diff adds files only).

## Tests run (in services/gmaps, this container)

```
$ timeout 900 uv run pytest -q
..............................................                           [100%]
46 passed in 0.09s

$ uvx ruff check .
All checks passed!

$ uv run python -m tonightly_gmaps run --targets tests/fixtures/targets.txt --dry-run --fixtures tests/fixtures/pages
STOP: Google Maps pages are not allowed (robots: allows, terms: forbids, checked 2026-12-08).
  - terms: forbids
  - the record says allowed: no
No request was made, no browser was started, nothing was written.
```

Not run (owed, server with Docker): `supabase/tests/pdgmp_google_maps_web_test.sql` and `supabase/tests/001_coverage_test.sql`. I read the pgTAP SQL: it matches the migration and would pass on reading; it also asserts the behaviour in finding 1 ("a google_maps_web value fills a field no better source has"), so it must change with that fix. No database, Docker, browser or GitHub Actions used. No Google Maps page opened.

## For the builder (round 2)

Fix finding 1 (the only major): keep this source's facts out of public `places` (no place_field_values rows, or a class recompute never promotes), and change the pgTAP line that asserts the opposite. The minors can ride along.

## Founder said

(nothing)
