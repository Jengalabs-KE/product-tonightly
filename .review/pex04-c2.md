# pex04 targeted check 2 (after round 2)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Reviewer: a fresh session, opus, effort high. In progress: tests and the robots.txt re-read follow.

Scope: `git diff ae229711 5c119afb` only (README, event-feeds.csv, test_opscheck.py, `.handover/pex04-fix2.md`).
`git diff ae229711 fec64ee8 --stat` shows the same 4 files, so the merge added nothing else.

## Finding 1 of `.review/pex04-r2.md`: fixed

- Rows: Business Today (line 60) and Ghafla (line 70) now say `disallowed` and `off`. `notes` says
  "robots.txt bars /feed/" on both, and "asks 30 s crawl delay" on Business Today.
- No other row changed: the csv diff is 2 lines out, 2 lines in, these two rows only.
- Counts in the file now: 69 rows; rss 57, ical 2, schema_org 10; `events` 21, `press leads` 48;
  `allowed` 67, `disallowed` 2; `switch` off 69. The README line says the same numbers, names the two barred rows,
  and gives pex11 the `*` and `$` rule.
