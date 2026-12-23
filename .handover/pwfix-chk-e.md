# Hand-over: pwfix-chk-e

Status: finished

Ran as: the model and effort set in the brief (effort high). Model names are kept out of the repository.
Branch: the one this session was given.

## Result

All three fixes can land: 0 blockers, 0 majors. Minors: pages 2, map 5, areas 1.
The report is `.review/pwfix-chk-e.md`.

## What changed

Only the report and this file. No product code. The three branches were merged locally with `main` (d08d1609e), and that merge was not pushed.

## Tests run, on the merged tree

- Web: `Test Files  60 passed (60)`, `Tests  910 passed (910)`
- API: `Test Files  14 passed (14)`, `Tests  114 passed (114)`
- Ranking, event spot on the database: `Tests  1 passed (1)`
- Ranking, package tests: `Test Files  18 passed (18)`, `Tests  353 passed (353)`
- Ranking, SQL: `total 299 checks, 2 failed, 1 files with problems` (the same two fail without the fixes)
- Type checks (web, API, ranking) and lint on the changed files: passed
- `First screens: 63 measured, 0 over 300.0 KB`

## Done when

- The three hand-overs read: yes.
- All three merged locally with `origin/main`, not pushed: yes, no conflicts.
- "Try again" works: yes, on a place, an event and a thing to do, in a browser.
- A called-off event's preview says so: yes, cancelled and postponed, words and picture.
- The late-evening map is not empty and events are on it: yes. Late in the evening the map itself shows with a note and a way to all places. Events show when asked for or in an area; "See all places" shows places only.
- Today's area buttons include where the places are: yes, the nine launch areas come first.
- Breaks nothing: nothing found.
- Only the tests of changed files and neighbours, type checks, first-screen check: yes.
- One report with counts for each fix and "Tests: pass/fail": yes.

## Known limits

- The phone app, desktop width and dark theme were not walked.
- The venue claim page's "Try again" was read in the code, not walked.
- The walk used made-up data, at about 01:40 Nairobi time.

## What is left

- Land the three fixes, then apply the new database step (`20261224030000_pwfix_01_event_spot.sql`) where the database runs.
- The 8 minors. The first to take: one far-away event zooms the events map out (map, 1), and "Try again" on the venue claim page (pages, 1).
