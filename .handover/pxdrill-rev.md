# pxdrill-rev: hand-over

Status: finished
Ran as: the model the brief sets, effort high. No helpers.
Branch: `claude/pxdrill-rev-review-a7eg3t`.

## Result

`.review/pxdrill-r1.md`: 0 blockers, 4 majors, 9 minors. Tests: fail. Not ready to land.

- All four majors are in part 6, the change to events at a removed venue.
- Parts 1 to 5 have no blocker and no major, and can land without part 6.

## For Nilay

One question: does a removed venue's name stay on its events, with a tag that tells people? His words of 22 Dec 2026 say yes ("Keep it on events"). The branch takes the name off.

## What changed

Two files: this one and `.review/pxdrill-r1.md`. No code. The local merge was not pushed and is deleted.

## Tests

    database tests, all 67 files:   5493 ok, 1 not ok
    takedown drill:                 162 passed in 4.72s
    discovery, 4 files:             97 passed, 0 failed
    api, 6 files:                   Tests 79 passed (79)
    console, database:              Tests 152 passed (152)
    console, unit:                  Tests 111 passed (111)
    agents, 5 files:                Tests 180 passed (180)
    web, 3 files:                   Tests 63 passed (63)
    phone, 17 files:                Tests 251 passed | 2 skipped (253)
    typecheck and lint, 5 packages: no errors

The failing test passes on main.

## Done when, line by line

- Read the hand-over and the task it names: yes. The builder's brief is not in the repository; its hand-over was used.
- Review the branch merged locally with main, merge not pushed: yes.
- Deletion and personal data tested hardest: yes. Removal, hold, reject, restore and source purge were run against main and the branch.
- A drill can never harm a real database: yes. Nine unsafe targets were refused.
- Diff tests and type checks: yes, above.
- No steps to abuse anything: yes.
- Report only, with the counts and "Tests:" at the top: yes.

## Known limits

- Findings 10, 11 and 12 are by reading, not run.
- Not run: the other API, web, phone and discovery tests, the warehouse step, staging, a real browser and a real phone.

## What is left

- Nilay's answer.
- One small conflict with the newer main (d826d8c9c), in `apps/web/app/(consumer)/plans/page.tsx`. The review shows the line to use.
- A fix round for findings 2, 3 and 4 if part 6 goes ahead.
- A new number for this migration or for the one on `claude/pxrep-fix1-6tljpl`.
