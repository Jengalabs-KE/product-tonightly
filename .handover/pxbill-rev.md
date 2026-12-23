# pxbill-rev

Status: finished
Model and effort: opus, high.

First review of the pxbill build at `ba6dd5b57`, merged locally with `origin/main` at `bb73ac4fc`. The merge was not pushed.

## Result

0 blockers, 0 majors, 4 minors. Tests: pass. Ready to land once the migration number is settled (finding 4 of the report).

## What changed

- `.review/pxbill-r1.md` (new): the report.
- `.handover/pxbill-rev.md`: this file.
- No code was changed.

## Tests run

- Database, all files: `Files=66, Tests=5432` `Result: PASS`
- API, four groups: `Tests  39 passed (39)`, `Tests  46 passed (46)`, `Tests  101 passed (101)`, `Tests  56 passed (56)`
- Contracts: `Tests  346 passed (346)`
- Web: `Tests  1003 passed (1003)`
- Phone: `Tests  381 passed (381)`
- Typecheck: contracts, api, web and mobile exit 0. Lint: clean on the changed files.
- First screen: `61 measured, 0 over 300.0 KB`

## Done when

- Findings 1 to 6 of `.review/pf37a-c1.md` each checked, closed with a test: yes, all six.
- Both lock orders tried together: yes, each side first, and 72 runs all at once.
- No amount owed or pay-to number lost or shown to the wrong person: yes, none found.
- Diff tests with the database, and type checks: yes, pass.
- Report only, with counts and the tests line at the top: yes.

## Known limits

- My own lock and migration checks were temporary and are not in the repository. The report says what they did.
- Not run: the rest of the API, web and phone suites, a real browser or phone, and real file storage.

## What is left

- At landing: give the migration its own number. Two other pushed branches use `20261223130000` too.
- Minors 1 to 3 can wait. Minor 1 matters most: with the organiser's account deleted, guests by link are told to ask an organiser who is not there.
