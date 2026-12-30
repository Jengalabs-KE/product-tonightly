# pxread1-rev: check of pxread1, round 1 of 2

Status: finished
Model and effort: the model the brief names, effort high.
Reviewed: dcf734c35 against origin/main 08a821019. The report is `.review/pxread1-r1.md`.

## Result

May it land: **no**. No blockers, 5 majors, 6 minors, 4 low.

- **New, mend before landing:** the nightly run gives its own older facts the date of another job's read, so old facts are shown as new. The fix is small and tried.
- **Partly new:** two readers (the listings job and the venue crawl) do not share the hourly limit that letters 05 and 06 promise.
- **On main too:** a feed's descriptions are stored; no screen shows "via" the partner; a server error at a re-check counts as checked.
- The hourly limit holds in every connected way that I tried.
- No letter may be sent before majors 2, 3 and 4 are closed.

## What changed

Only this file and `.review/pxread1-r1.md`. No code. The fixes were tried in a scratch copy outside the repository.

## Tests run

- discovery, SQLite: 1401 passed, 85 skipped; 1102 passed, 80 skipped
- discovery, Postgres with the missing right added in throwaway databases: 1486 passed; 1181 passed, 1 skipped
- discovery, Postgres as main builds it: 1 failed, 1445 passed, 40 errors; 2 failed, 1148 passed, 1 skipped, 31 errors
- main on that same database: 1 failed, 1377 passed, 40 errors; 2 failed, 1099 passed, 1 skipped, 31 errors
- services/agents: Test Files 62 passed (62), Tests 2960 passed (2960)
- API Ask module: Tests 139 passed (139); Tests 56 passed (56)
- listings 69 passed; venue events 50 passed; meetup 77 passed, 1 skipped; venue crawl 172 passed, 13 skipped
- discovery, SQLite, with the fixes for majors 1, 3 and 5: 1401 passed, 85 skipped; 1102 passed, 80 skipped
- listings with the fix for major 2: 67 passed, 2 failed (they run twice in one second and need a later clock)
- types and lint of agents, lint of the Ask module: clean

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local database and its server are stopped.

## Known limits

The list is in the report under "Not checked". The fixes were tried on SQLite only. Minors 5 and 6 were found by reading.

## Left

Round 2, after the builder has mended major 1. Ready rows for `docs/OPEN-ITEMS.md` are in the report.
