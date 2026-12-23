# pxclosed-rev: first review of pxclosed

Status: finished
Branch: `claude/pxclosed-rev-4ns865` (the branch this session was given)
Model and effort: opus, high

## What changed

- The report, `.review/pxclosed-r1.md`, and this hand-over. No product code.
- Verdict: not ready to land. 0 blockers, 2 majors, 6 minors. Tests: fail.
- Major 1: the merge breaks one agents test that passes on main, and an event with a date but no time loses its date.
- Major 2: the new words for a plan with no place break one existing API test. The words are fine; the test needs changing.

## Tests run

- huddle-engine: Tests 272 passed (272)
- contracts: Tests 347 passed (347)
- API, in three parts: Tests 552 passed | 1 expected fail (553); 571 passed | 9 expected fail (580); 1 failed | 637 passed (638)
- web: Tests 2291 passed (2291)
- phone: Tests 1979 passed | 2 skipped (1981)
- agents: Tests 1 failed | 2221 passed (2222)
- notify: Tests 277 passed (277)
- whatsapp: Tests 868 passed (868)
- `tests/`: Tests 1 failed | 393 passed | 4 expected fail | 48 todo (446); the same test fails on main
- browser journey: 16 passed (2.0m)
- first screens: 63 measured, 0 over 300.0 KB

The report has the module tests and which failures main has too.

## Done when

- Only pxclosed and its merge reviewed, against pf20-fix3 and main: done.
- Merge checked so that nothing from either side is lost: done, line by line. One rule is lost (major 1).
- All tests of each changed package, types and the first-screen check: done.
- Report with counts and "Tests: pass/fail" at the top: done.
- No steps to abuse anything: done.

## Known limits

- The task text for pxclosed was not in the repository. I used its hand-over.
- I did not look at the new pages by eye, and did not use a real phone.
- The SQL tests of the database were not run. pxclosed adds no migration.

## What is left

- Fix the two majors, then check those two changes.
- pf20m merged main into pf20 separately and conflicts with this branch in 14 files. Decide which lands first.
