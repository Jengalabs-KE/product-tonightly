# Hand-over: pdgeo, review round 1

Status: finished
Model: opus 5.5, effort: high
Branch: claude/pdgeo-rev1-a1-8f2q40 (from origin/oracle/pdgeo at 108128a4)
Report: `.review/pdgeo-r1.md`. It has 9 findings: 0 blockers, 2 majors, 4 minors and 3 lows. Tests: pass. Verdict: fix needed.

## Round 1 earned? (decision 144 (6))

1. Build brief "Done when" with a test per case: the build brief is not in the repo, so I could not read its "Done when"
   list. The builder's self-check in `.handover/pdgeo-build.md` names at least one test for each case. I checked that
   those tests exist in `tests/test_geonames.py`, `tests/test_geonames_db.py` and `supabase/tests/pdgeo_area_names_test.sql`.
   Present.
2. Pasted output of the touched tests and lint: present (`221 passed, 44 skipped`, `40 passed`, `All checks passed!`).
3. Self-check and known limits: both present.
Round 1 was earned.

## Rules judged

- Does what the goal says, nothing extra: holds. It adds its own module, table, takedown table, CLI commands and
  README section. Nothing becomes a place card. `public.areas` is only read (unit fake database and pgTAP checksum).
- robots.txt, readme and licence read first; source shipped off: holds. The README records all three. The source row
  is `paused = true`, and the job refuses at run time while robots.txt refuses. Redirects are a gap (finding 4).
- At most weekly, If-Modified-Since, plain User-Agent, back-off on 429 and 5xx: holds. `--force` overrides the week by
  design.
- Broken or short file loads nothing; zip members read by exact name: holds (CRC, column count, final newline, Content-Length, minimum rows).
- Inside the Nairobi polygon, allowed feature codes, the listed fields: holds (latitude is column 4, longitude column 5;
  the ray cast ignores holes and repeated closing points correctly). Alternate names flagged historic are kept (finding 9).
- Own table with source_id, external ID, URL, licence, credit, extract version and fetch time: holds. Unchanged rows keep
  their first `fetched_at` (the upsert skips rows with the same hash). That reads as "fetched when last changed" and is acceptable.
- RLS on, reads hide a stopped source and taken-down rows, no app-user writes: holds. Foundation default privileges revoke
  all table and function rights, so only the written grants apply. The repo's coverage test is not updated (finding 1).
- Migration: `geonames` row, source-switch trigger on insert and update, history tables with staff-only read policies,
  private functions security definer with `search_path = ''`: holds. The takedown function is granted to
  `authenticated` (finding 1).
- Stopped = skipped, nothing fetched or written: holds. The switch is read before any request; a network run cannot
  start without a database; the load reads it again, and the trigger refuses as well.
- Takedown the next refresh cannot undo, hidden at once: holds (read policy at query time; loader skips covered rows).
  The SQL and Python name keys differ (finding 3).
- Purge and takedown within 24 hours (plan 19 item 2.13): does not hold for a source purge (finding 2).
- Gone names marked, not deleted; 5% drift stop; weekly; `cli.py geonames --dry-run --input`, counts per launch area:
  holds. The `--input` run without `--alternates` is a gap (finding 6).
- Exit codes match the scheduler contract: partly (finding 5).
- `refresh.py` and `cli.py`: existing place refresh behaves as before. `freshness()` now looks up `SCHEDULE[source]`
  before checking for "never run". The only callers pass known sources, so behaviour is the same. `geonames` records
  share `runs.jsonl` but every reader filters by source.
- Tests run and test the change: yes (fake HTTP server and fake database; real launch-area label points checked).
- No secrets or personal data, made-up fixtures: holds (invented names on test shapes). `main` is not changed by the branch.
- Decision 146 (no AI mention): holds in the diff.
- Paths that download while refused or paused: none, except a redirect after robots.txt allowed the pull (finding 4).
  `--dry-run` without `--input` needs the database and reads the switch. `--input` reads no network.

## Tests run (services/ingest, Python 3.12 venv, requirements-dev.txt)

```
$ timeout 900 python -m pytest -q tests/test_geonames.py tests/test_geonames_db.py
40 passed, 9 skipped in 0.17s

$ timeout 900 python -m pytest -q tests/test_geonames.py tests/test_geonames_db.py tests/test_refresh.py tests/test_refresh_db.py tests/test_osm_cli.py tests/test_city.py tests/test_hours.py
156 passed, 24 skipped in 1.08s

$ ruff check tonightly_ingest tests
All checks passed!
```

Not run (no database or Docker here). The builder still owes these on the server:
- `bash services/ingest/bin/run.sh --pytest tests/test_geonames_db.py` (9 tests). I read their SQL, and they look right.
- `supabase/tests/pdgeo_area_names_test.sql` (pgTAP). I read it, and its counts and error codes are consistent with
  the migration and the fixtures (`mo` is a moderator, so `is_staff()` is true; `kilimani` is seeded).
- `supabase/tests/001_coverage_test.sql`. From reading it, I expect it to fail on this branch (finding 1).
- The `test_refresh_db.py` database tests (they skip here).

## Founder said

Nothing.
