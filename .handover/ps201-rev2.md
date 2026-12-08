# Hand-over: ps201 review, round 2

Status: finished
Model and effort: opus (Opus 5.5), effort high
Branch: claude/ps201-rev2-a1-g5naya, started from origin/oracle/ps201 (1c6df47)
Reviewed: `git diff 13ec0645 1c6df47` (part fix1), against round 1's report `.review/ps201-r1.md`

## Result

Report: `.review/ps201-r2.md`. Findings 6: blockers 1, majors 2, minors 3. Tests: fail. Verdict: fix needed.

Round 1 majors: 1 fixed, 2 fixed, 3 fixed, 4 not fixed.

1. Blocker: the Foursquare load crashes (UUID not JSON serializable) on any file with an unsure pair of new records, such as two numbered branches 100 m apart. Found by running the owed database test; the fix is one line (`RETURNING id::text` or `str(...)`).
2. Major: a twin of a record on the review list is matched alone on the next run and can become a second place (proved on a database).
3. Major: a weak twin of a removed place's record goes to review with no place and `removed_or_held: false`, so the person is not warned (proved on a database).

Minors: same-name branches 120 m apart grouped as one; Google removals roll back with any later error; two data folders give two caps.

## Tests

- No database: targeted pytest `183 passed, 25 skipped`; `ruff check` clean.
- Database: throwaway local Postgres 16.16 + PostGIS + pgvector 0.8.7 (from the PostgreSQL apt pool, copied in by hand), stub Supabase schemas and roles, all 67 migrations applied. Targeted pytest plus test_osm_load.py and test_refresh_db.py: `2 failed, 229 passed`. One failure is finding 1; the other is a stub artifact (no `supabase_migrations` table), checked by hand.
- Throwaway probes (not committed) in the session scratchpad: plan_matches, google_ids with fake transports, and three database probes. No call to Google or any outside data service, no key.
- The server gate should still run the database tests on the real Supabase stack after the fix.

## Notes

- The throwaway database ran on port 5188 under /var/tmp/ps201-pg; I stopped it at the end.
- No code was changed (report only).

## Founder said

(nothing)
