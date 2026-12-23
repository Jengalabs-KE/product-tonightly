# pxdrill-c2: hand-over

Status: finished
Ran as: model opus, effort high (as the brief sets). No helpers.
Branch: `claude/pxdrill-c2-review-f7yxbj`.

## Result

`.review/pxdrill-c2.md`: 0 blockers, 0 majors, 6 minors. Tests: pass. Ready to land, once the migration has a new number.

- All four majors of round 1 are closed.
- The database tests that pass on main pass on the merge.
- A drill cannot harm real data.
- Nothing was found that the fix broke.

## At landing

- Rename `20261223190000_pxdrill_01_takedown_followups.sql` to a number later than the newest on main. Main has `20261223210000` now, and another pushed branch uses `20261223230000`. Applied last, it was tested and works.
- Deploy the migration first, then the console.

## For Nilay

One question: should people who use the app also see a tag on an event whose venue was taken down? Today only staff see it. It does not hold up the landing.

## What changed

Two files: this one and `.review/pxdrill-c2.md`. No code. The local merges were not pushed and are deleted.

## Tests

    database tests, all 68 files:   5543 ok, 0 not ok
    takedown drill:                 162 passed in 6.16s
    older drill script:             passed: 175 and 72, PASS
    discovery, all tests:           1699 passed, 1 skipped
    console, database and unit:     Test Files 23 passed (23); Tests 272 passed (272)
    api, 4 files:                   Test Files 4 passed (4); Tests 27 passed (27)
    agents, 5 files:                Test Files 5 passed (5); Tests 180 passed (180)
    web, 2 files:                   Test Files 2 passed (2); Tests 72 passed (72)
    phone, 20 files:                Test Files 20 passed (20); Tests 272 passed | 2 skipped (274)
    web page sizes:                 63 measured, 0 over 300.0 KB
    typecheck and lint, 5 packages: no errors

Two of main's own tests, one web and one phone, failed now and then while the machine was busy, and passed on their own. The review has the counts.

Main moved twice during the work. The database tests, the drill, web, page sizes, typecheck and lint ran on the newest merge (main at 8ff0ca1cf). The older drill script ran on the first merge, and the rest on the one in between. The review says which.

## Done when, line by line

- Checked the fix merged locally with main, merge not pushed: yes.
- All four majors closed: yes.
- The database tests that pass on main pass again: yes, all 68 files.
- A drill never harms real data: yes. Nine unsafe targets were refused, and the test database was the same before and after.
- The fix broke nothing: nothing found.
- Migration number unused elsewhere: yes, but it is now older than main's newest. See "At landing".
- Diff tests with the database, and type checks: yes, above.
- No steps to abuse anything: yes.
- Report only, with the counts and "Tests:" at the top: yes.

## Known limits

- Minor 4 (console before the migration) is by reading, not run.
- Not run: the other API, web and phone tests, the warehouse step, a real browser, a real phone and staging.

## What is left

- The new number and the landing.
- Minor 3: a plan removed on the phone can come back in a very short window.
- Nilay's answer on the tag.
