# Hand-over: pbp01, review round 2

Status: finished
Model: opus, effort: high
Branch: the one this session was assigned (pbp01 rev2, attempt 1)
Reviewed: `git diff 8f528008..d30a66eb` on `oracle/pbp01` (fix round 1)
Report: `.review/pbp01-r2.md`

## Result

- Findings: 7. Blockers: 0. Majors: 1. Minors: 4. Low: 2.
- Tests: pass (all three brief commands; output in the report).
- Verdict: fix needed.

## Round 1 majors

1. "Ask Nilay" on 25 unknown rows: fixed. 25 rows now "Unknown [U]", all off; an Unknown row switched on fails.
2. Non-Clear rows could be on: fixed for every row except Luma. Paused, Ask Nilay, Feed terms [U], Unknown, No and Never rows switched on all fail; case and spacing variants all caught.
3. Live own-data and Overture rows off: fixed. Compared row by row with `ops/sources/sources.csv`; nothing on that is not Clear, except Luma.

## The new major

The Luma exception (src-027) skips the status check. Luma marked No or Never with switch "on" passes the check. Before the fix it failed, so this is a regression of the Done-when line "no source marked No or Never has switch on". Fix: allow the exception only while Luma's status is "Ask Nilay".

## Checks that ran

- `python3 -m unittest discover -s ops/tools/tests -p test_register_check.py -v`: 27 tests, OK.
- `python3 ops/sources/register_check.py`: OK, 125 sources, 0 problems.
- `python3 ops/tools/opscheck.py validate`: OK, 10 data files, 0 problems.
- A probe script outside the repo (planted rows, case and spacing variants, the Luma exception by id and status). Results in the report.
- No database test applies (not run).

## What I did not do

- Fixed nothing (report only). Touched only `.review/pbp01-r2.md` and this file.
- Did not merge any branch, run CI or push `main`.

## Founder said

Nothing was said in this session.
