# pxagreed-chk

Status: finished
Ran as: opus, medium effort (as asked in the brief).

## Result
0 blockers, 1 major, 6 minors. Full list: `.review/pxagreed-chk.md`.

The major: on today's main (`f2e09489a`) the merged result fails one phone test, `onePersonStores.test.ts`, because `terms.ts: sending` is not on its list. Main alone passes.

## What changed
Only `.review/pxagreed-chk.md` and this file. No code was changed and no merge was pushed.

## Tests run
- Database, 8 files, 0 not ok: 1937, 71, 70, 51, 18, 35, 23, 23 ok.
- API: `Test Files  12 passed (12)`, `Tests  196 passed (196)`.
- Contracts: `Test Files  1 passed (1)`, `Tests  10 passed (10)`.
- Phone onboarding: `Test Files  14 passed (14)`, `Tests  177 passed (177)`.
- Phone shell: `Test Files  1 failed | 30 passed (31)`, `Tests  1 failed | 487 passed (488)`.
- Web: `Test Files  55 passed (55)`, `Tests  528 passed (528)`.
- Type checks and lint clean. Page size 299.3 KB of 300.

## Done when
The brief has no "Done when" lines. Its asks:
- Row rules, who can write or read, server time, repeats: checked, sound.
- The database step run twice: checked, nothing changes.
- The release order: checked, right (database, API, web, phone).
- Tests of the changed parts, database tests, type checks: run.
- Fix nothing; blockers, majors, minors written: yes.

## For the landing
- Fix the major first.
- This task's hand-over must end up as `.handover/pxagreed.md`, with main's older `.handover/pxterms.md` unchanged. The pointer in `STATUS.md` changes with it.
- `STATUS.md` clashes with main: keep both entries.

## Known limits
- Main moved during the check. Phone, web, their type checks and the page size were run again on the new main; the database and API tests were not.
- The screens were not looked at by eye, and no old phone build was run.

## What is left
The fix for the major, then a second check. Four questions for Nilay are in the builder's hand-over.
