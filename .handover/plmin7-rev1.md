# Hand-over: plmin7 rev1 (review round 1)

Status: finished
Model: opus, effort: high

Reviewed: `oracle/plmin7` at 87d1bec9 against `origin/main` (fork point 801de84d).
Report: `.review/plmin7-r1.md`. 4 findings: 0 blockers, 0 majors, 3 minors, 1 low. Verdict: minors only.

## What ran
- `timeout 900 python3 -m unittest ops.tools.tests.test_opscheck`: Ran 28 tests, OK.
- `timeout 900 python3 ops/tools/opscheck.py validate`: OK: 9 data files checked, 0 problem(s).
- Counts of `ops/sources/event-feeds.csv` read with a one-line Python check (69 rows, 2 iCal, 57 RSS, 10 markup, 21 events, 48 press leads, no repeats).
- Not run: pnpm typecheck or lint (no package changed), database tests (none apply). Nothing fetched from the web.

## Main points for the merge seat
- The new README rule "a no to reading puts the site on the opt-out list" would hide every event linking to that ticketer, not just stop our reads (optout.py:136-160). Settle before any draft is sent.
- The click-totals owner line lapses on 1 Feb, before any totals exist on 1 March, and "only when a partner asks" contradicts the drafts.
- The list of extra facts the reader keeps misses end time, free and online flags, and every place fact for draft 05.

## Founder said

Nothing.
