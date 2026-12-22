# pf37b-c1: sign-in attempt limits, check of the fix (round 2)

Status: finished
Ran as: Opus, high effort asked for in the brief (the session cannot read back its own effort setting).

## What changed

Report only. `.review/pf37b-c1.md` is new. No code was changed.

Result: 0 blockers, 0 majors, 2 minors. Both majors from round 1 are closed. Verdict: ready to land.

## Tests run

On a local merge of `origin/claude/signin-rate-limit-fix-srltr0` (ac13ca4f3) and `origin/main` (426e6c277), with databases built from all 129 migrations.

- `test/auth`: `Test Files  4 passed (4)`, `Tests  74 passed (74)`
- `test/guests`: `Test Files  6 passed (6)`, `Tests  74 passed (74)`
- Limit tests: `Test Files  3 passed (3)`, `Tests  16 passed (16)`
- Web: `Test Files  35 passed (35)`, `Tests  405 passed (405)`
- Phone app: `Test Files  23 passed (23)`, `Tests  311 passed (311)`
- Typecheck of the API, web and phone apps: `Tasks:    9 successful, 9 total`

Main moved during the check, from d77526244 to 426e6c277. The tests above were run again on the newer main. The nine extra checks written for this review, the timings and `eslint` ran on the earlier one; the sign-in and limit files are the same in both.

## Done when

- Both majors closed: yes.
- Codes not guessable more often than intended (tries together, many addresses, new codes): yes.
- Counting in the transaction risks no lock or lost count: none found.
- Each minor closed as said: yes, all three.
- The change to a related limit holds: yes for asking for a code. The reserved test-number range keeps its sizes but counts differently: finding 1.
- Tests and typecheck run: yes, all pass.
- `.review/pf37b-c1.md` written: yes.

## Known limits

- The web pages were not checked in a browser.
- The extra checks are not committed, because the repository is public.

## What is left

- Land the fix branch.
- Fix the two minors. Finding 1 is one line and one test, best done before store review starts.
