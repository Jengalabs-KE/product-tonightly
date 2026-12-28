# pxneeds-rev: check of food needs and the terms at sign-up, round 1

Status: finished
Ran as: the model the brief set, high effort (the name is left out, repo rule 8).
Reviewed: the branch `pxneeds-fix-wjn1fi` at `3abad479c`, against `e15619795`, and joined in private with main at `37d60549e`, which landed during the check.

Result: 0 blockers, 1 major (main has it too), 6 minors. May it land: **yes**. Report: `.review/pxneeds-r1.md`.

The major: the terms step can be left without an answer, and nobody asks again until the next sign-in. The brief asks that nobody can get past it, so that point is **not met**. On main it is the same, or nobody was asked at all. It needs another round, or the owner's word that it may stay.

## What changed
Only `.review/pxneeds-r1.md` and this file. No code. My own tests and trial fixes were local and are gone. They are described in the report.

## Tests run (on the join, final counts)
- Whole phone app, alone: `Test Files  187 passed (187)`, `Tests  2917 passed | 2 skipped (2919)`
- Web consumer, guest and Me: `Test Files  92 passed (92)`, `Tests  1036 passed (1036)`
- API with a fresh database: `Test Files  22 passed (22)`, `Tests  307 passed (307)`
- Cost map: agents `61 passed (61)`; notify, whatsapp, payments, trust `1 passed (1)` each
- Types and lint: clean (mobile lint: the changed files)
- Largest web page: 299.3 KB of 300
- New tests with main's code put back: phone 7 red, web 8 red, API 2 red

The first phone run does not count: the shared packages were not built, so 125 files could not load. It was run again.

## Done when
- The report is pushed: yes, with this commit.
- No test runs any more: yes. The database and Docker started here are stopped.

## Known limits
- No real phone, no browser walk, not the whole web or API suites.
- The older phone build was tried with its real pages on a stand-in for the API, not on the real API.
- Which version the test site runs was not looked up. Finding 3 depends on it.

## Left
- Land the branch: `STATUS.md` and `docs/OPEN-ITEMS.md` clash with main, and the report says which side to keep. Add the ready rows.
- Order: API, web, then a new phone build.
- Finding 1: the next round, or the owner accepts it.
