# pf21-chk: check of the pf21 fix, round 2

Status: finished

Model: opus. Effort: high (as the brief set).

Result: 0 blockers, 0 majors, 3 minors. Both round 1 majors are closed. Ready to land. The report is `.review/pf21-c1.md`.

## What changed

Only two files, both new: `.review/pf21-c1.md` and this hand-over. No product code. The merges with main were local and are not pushed.

## Tests run

On the merge with main at `8f6c21c1`:
- contracts: `Test Files  20 passed (20)` / `Tests  300 passed (300)`
- web: `Test Files  98 passed (98)` / `Tests  1722 passed (1722)`
- phone: `Test Files  113 passed (113)` / `Tests  1812 passed | 2 skipped (1814)`
- API with a local database, 3 files: `Test Files  3 passed (3)` / `Tests  27 passed (27)`
- First-screen check: `First screens: 58 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000/booking at 299.3 KB.`
- Typecheck: clean for contracts, web, phone and API.

Main moved during the check, so part was run again at `8b1ecd66`:
- contracts: `Test Files  21 passed (21)` / `Tests  304 passed (304)`
- web: `Test Files  100 passed (100)` / `Tests  1750 passed (1750)`
- phone (`u1`, `tonight`, `explore`): `Test Files  25 passed (25)` / `Tests  397 passed (397)`
- Typecheck clean, and the same first-screen line.

## Done when

- Both majors closed: yes, checked in code, tests and builds.
- Each other finding closed as said: yes. Three of them (4, 6, 7) leave a smaller case beside them, listed as the 3 minors.
- Did the fix break anything near it: no. Checked the lazy `require`, "Try again", the stale and quiet states and the saved-time words.
- Tests of the changed files and those beside them, typecheck, first-screen check: done, all pass.
- `.review/pf21-c1.md` written: yes.

## Known limits

- No native build and no real phone. The made-up fixture was searched for in web builds and one Android bundle.
- The full API suite was not run; one line of API code changed, and its tests ran.
- The task runner (`pnpm turbo`) does not start scripts in this container ("Exec format error"), so each package was run directly.

## Left to do

- Landing: keep both new sections at the top of `STATUS.md`, the only conflict.
- The 3 minors, when someone is next in those files.
