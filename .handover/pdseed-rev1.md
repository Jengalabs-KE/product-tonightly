# pdseed-rev1: review of the feed finder and trend-name work, round 1

Status: finished
Model: Opus 5.6, effort high
Branch: oracle/pdseed-rev1-a1 (commit only, nothing pushed)

## Result

The report is `.review/pdseed-r1.md`. Verdict: **minors only**. 0 blockers, 0 majors, 2 minor, 6 low. The work is safe to land, and it merges cleanly with `origin/main` at 936f6ee3e.

The two minors:

1. The seed finder command still exits 0 when every site fails (the open half of A4). The job said so; the order did not let it change that line.
2. New with this work: a missing page can be logged as "robots.txt could not be read" when the site's robots.txt redirects to another host's sub-folder. The site is skipped either way.

I tried the fixes for both, and for low finding 3, on a scratch copy. Each did what the report says, and `test_seedprobe.py` and `test_cli.py` still passed (104).

## Checked

- Branch: 209 passed, 10 skipped. Postgres: 104 passed. Merged with main (at 01bb0f4c5): 251 passed, 10 skipped.
- The new tests on the old code: 19 fail, at least one for each fault fixed here.
- No code changed, no source switched on, no real site asked. The throwaway database is dropped.

`fastsetup db create` was not used: the job found that it refuses this repository. The database was built with `apps/api/scripts/test-db.sh` as `tonightly_pdseed_rev1`.

## Founder said

Nothing in this session.
