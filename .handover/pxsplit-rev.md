# pxsplit-rev: first review of the bill split with guests

Status: finished
Model and effort: opus, effort high, as the brief set
Branch: claude/pxsplit-rev-qw7lg3

## Result
0 blockers, 1 major, 4 minors. Tests: pass. Not ready to land until the major is fixed. The report is `.review/pxsplit-r1.md`.

The major: on the night page and the phone, a member who paid the bill is told to ask the organiser to share the split. If they do, that member is charged again and everyone is told to pay the organiser.

## What changed
Only `.review/pxsplit-r1.md` and this file. No product code. The merge with main was local and not pushed.

## Tests run
- API with the database, five files: `Test Files  5 passed (5)` `Tests  64 passed (64)`
- Web: `Test Files  50 passed (50)` `Tests  936 passed (936)`
- Phone: `Test Files  9 passed (9)` `Tests  207 passed (207)`
- Payments: `Test Files  7 passed (7)` `Tests  191 passed (191)`
- Contracts: `Test Files  25 passed (25)` `Tests  346 passed (346)`
- Typecheck and lint, web and mobile: exit 0. Web build: exit 0. First screens: `63 measured, 0 over 300.0 KB`

## Done when
- Read the hand-over and the task it names: hand-over read. It names no separate task file.
- Review the branch merged locally with main, merge not pushed: done.
- Amounts, charged twice or left out, a guest's own share, pay-to number: each checked, in the report.
- Diff tests with the database and type checks: done.
- Report only, with counts and "Tests:" at the top: done.

## Known limits
- Not run: the full suites, the SQL test files, a real browser and a real phone.
- The phone side of the major was read from the code. Finding 5 was read, not run.

## What is left
- Fix finding 1 on web and phone, then a second review.
- For Nilay: may a member who paid add guests who came by the link?
