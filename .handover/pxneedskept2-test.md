# pxneedskept2-test

Status: finished

Run as: effort medium. The model is the one the brief sets; it is not named here because of the repository's naming rule.

## What changed
Only this file and `.review/pxneedskept2-test.md`. No code, test or snapshot.

## Tests run (on 17c384f37)
- Phone, onboarding, settings, me: Tests 2 failed | 373 passed (375)
- Phone, all: Test Files 1 failed | 164 passed (165); Tests 2 failed | 2534 passed | 2 skipped (2538)
- Three phone files, 10 runs under load: Tests 68 passed (68), every run
- Web, five named files: Tests 82 passed (82)
- Web, all unit tests: Test Files 222 passed (222); Tests 2910 passed (2910)
- API, four files: Tests 43 passed (43)
- Contracts: Tests 378 passed (378)

## Done when
1. Phone tests: run. 2 fail in twoPeople.test.tsx (they pass on origin/main).
2. 10 runs under load: all passed.
3. Web tests: all passed.
4. API tests: database started, all passed.
5. Contracts tests and four type checks passed. Lint: 2 errors in two web test files.
6. Old page code: skipped, the test does not compile there.

## Known limits
- The two failing tests stop early, so what they check after the tap is untested.
- Web first-screen check not run.
- This session's assigned branch name does not follow the repository's `cloud/tonightly-<task>` pattern. The assigned branch was used.

## What is left
- On mac/food-needs-kept: the 2 tests in twoPeople.test.tsx and the 2 lint errors. Then run those files again.
