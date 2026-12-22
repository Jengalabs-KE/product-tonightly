# pf37a-c1: account deletion completeness, check of the fix (round 2)

Status: finished
Model: opus, effort: high

Result: 0 blockers, 0 majors, 6 minors. The major from round 1 is closed. Ready to land. The report is `.review/pf37a-c1.md`.

## What changed

Only two files are new: the report and this hand-over. No product code was changed. The merge was local and was not pushed.

## Tests run

On `origin/claude/pf37a-fix1-square-cancel-iumjfu` (`ab2c8af9b`) merged with `origin/main`. The API, web, typecheck and first-screen checks ran on main at `c50e0578c`. The database, contracts and phone tests ran on `37f86d51f`; the newer main changes none of their files.

- Database, all: `Files=64, Tests=5371` `Result: PASS`
- API: `Test Files  8 passed (8)` `Tests  89 passed (89)`
- API, plans: `Test Files  6 passed (6)` `Tests  122 passed (122)`
- API takes: `Test Files  10 passed (10)` `Tests  131 passed (131)`
- Contracts: `Test Files  23 passed (23)` `Tests  328 passed (328)`
- Web: `Test Files  46 passed (46)` `Tests  897 passed (897)`
- Phone: `Test Files  9 passed (9)` `Tests  169 passed (169)`
- Typecheck: contracts, api, web and mobile exit 0. Lint on the changed files: clean.
- First screen: `60 measured, 0 over 300.0 KB`

## Done when

- Is the major closed: yes, for members and for guests by link who have a part. Guests by link cannot start a new bill themselves, as before; any member can.
- Is each minor closed as said: 2, 3, 5 and 6 yes. 4 for new cases only, as the hand-over says. 7 was left, as briefed.
- Did the fix break anything near it: no blocker or major found. Six minors are listed.
- Database, API, contracts, web and phone tests, typecheck and first screen: run, all pass.
- Merge conflicts: none with main. The migration number `20261223100000` is unique.
- Report written, nothing fixed: yes.

## Known limits

- Not run: the rest of the API, web and phone suites, a real browser or phone, and real file storage.
- On web, the tap from the closed bill to the new-bill form was read in the code, not run.

## What is left

- Landing, by the orchestrator: this fix branch only, and the database change before the API.
- Nice to do before landing: minors 1 and 5, because they touch the migration. If they are done, the database tests run again.
- The other minors can go in a later round.
