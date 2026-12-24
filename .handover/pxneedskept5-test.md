# pxneedskept5-test

Status: finished (the run is complete; 4 phone tests fail)

Model: sonnet. Effort: medium.

## What changed
Only this file and `.review/pxneedskept5-test.md`. No code, test or snapshot.
Tested `mac/food-needs-kept` at 528b78ab9 in a separate work tree.

## Tests run (count lines)
- needsAnyOrder alone: `Tests  12 passed (12)`
- Phone, onboarding + settings + me: `Test Files  2 failed | 22 passed (24)`, `Tests  4 failed | 395 passed (399)`
- Phone, all: `Test Files  2 failed | 165 passed (167)`, `Tests  4 failed | 2556 passed | 2 skipped (2562)`
- Load runs 1, 5, 10: `Tests  3 failed | 95 passed (98)`
- Load runs 2, 3, 4, 6, 7, 8, 9: `Tests  3 failed | 83 passed (86)`
- The two failing files on base 845407c87: `Tests  73 passed (73)`
- Web, five named files: `Test Files  5 passed (5)`, `Tests  85 passed (85)`
- Web, all unit tests: `Test Files  223 passed (223)`, `Tests  2925 passed (2925)`
- API, eight files: `Test Files  8 passed (8)`, `Tests  86 passed (86)`
- Contracts: `Test Files  30 passed (30)`, `Tests  378 passed (378)`
- Type check: contracts, api, web, mobile: exit 0
- Lint, 22 changed code files: exit 0

## Done when, line by line
1. Phone folders, then all phone tests once: done, 4 failures.
2. Four files together 10 times under load, needsAnyOrder in 3: done, same 3 failures each time.
3. Web named pages, then all web unit tests: done, all pass.
4. API on a throw-away local database: done, all pass.
5. Contracts tests, type checks, lint: done, all pass.
- needsAnyOrder alone first, with time per test: done, in the report.

## Known limits
- The web first-screen check (needs a build) was not run; the brief asked for unit tests.
- The causes of the 4 failures were not investigated.
- The database start script needed its network created by hand (see the report).
- The assigned branch name does not follow the branch naming rule in the repository's instructions. It was used as assigned.

## What is left
Someone to decide, for each of the 4 failures, whether the app or the test should change.
