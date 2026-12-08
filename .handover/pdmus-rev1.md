# Hand-over: pdmus rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5 (opus), high

## What I did

- Started from `origin/oracle/pdmus` (6ee2e114) and checked every item under Needs. All are present: the branch, the build hand-over, `charts.py`, `test_charts.py`, the migration, the database test, and Python 3.13 with uv.
- Checked that round 1 was earned. It was: the build hand-over has a "Done when" with a test per edge case, pasted test output, a self-check and known limits.
- Reviewed `git diff 9c124f40...origin/oracle/pdmus` (11 files) against the build brief, the build's own rules, DECISIONS #46 and repo rule 1. I also read the parts of b08_03 (`sources`), b08_09 (`private.purge_source`), b26_01 (writer role, grants and policies), `db.py` (`set role`) and `001_coverage_test.sql` that the change relies on.
- Wrote `.review/pdmus-r1.md` with 12 findings: 1 blocker, 0 major, 9 minor, 2 low. Verdict: **fix needed**. It also answers every point under "Look for".

## The blocker, in short

The migration turns row-level security on for the three chart tables but adds no policy for `tonightly_discovery`. The job always runs as that role. So in Postgres the job reads nothing back and every insert is refused. The database test misses this because it checks grants only and inserts as the table owner. The fix is one policy per table, as in b26_01, plus a test that writes as the writer role.

## Tests run

- `timeout 900 uv run pytest tests/test_charts.py tests/test_cli.py tests/test_adapters.py` (in services/discovery): **54 passed in 0.55s**. Python 3.13, no network. The first run printed 120 old DeprecationWarnings from `pages.py`.
- Not run: `supabase/tests/pdmus_music_charts_test.sql`, because there is no database here (by design). I read it instead: it would pass as written, but it does not catch the blocker. I also read `001_coverage_test.sql`, which should still pass with the new tables.

## Known limits

- The `--config-dir` bypass (finding 2) and the race findings (5 and 6) were found by reading the code. I did not run them: running the `--config-dir` bypass would read the live Apple feed, which this review may not do.
- Whether Apple's Kenya feed has 50 or more entries cannot be checked without reading the live feed. If it has fewer, the job fails safe: it rejects the feed, writes nothing and alerts.
- I did not re-read the Apple and Spotify terms pages. I checked that the verdicts are dated, linked and consistent with the quoted clauses.

## What is left or risky

- A fix round must add the writer RLS policies and a database test that writes as `tonightly_discovery`. Then run the pdmus and 001 database tests at the server gate.
- The minors (verdict gate edge cases, feed-state guard, purge not depending on the config, at-most-daily check, chart-date sanity check) can go in the same fix round.

## Founder said

nothing
