# pxnightm-c2: round 2 check of the night safety fix

Status: finished

Ran as: the model the brief named, effort high. The name is left out because the repository keeps AI names out.

## Result

Blockers 0, majors 0, minors 4. Tests: pass. Ready to land. The report is `.review/pxnightm-c2.md`.

## What changed

Two files only: the report and this hand-over. No code was changed. The local merges were not pushed.

## Tests run

On the fix (`48cb7065b`) merged with `origin/main` at `ce05c6e89`, all of `apps/mobile` in parts:

- `night`, `settings`: `Tests  218 passed (218)`
- `me`, `onboarding`: `Tests  263 passed (263)`
- `plan`, `seen`, `takes`: `Tests  232 passed | 2 skipped (234)`
- `shell`: first run `Tests  1 failed | 278 passed (279)`; second run `Tests  128 passed (128)`, `Tests  54 passed (54)`, `Tests  97 passed (97)`
- `explore`, `search`, `activity`, `alerts`: `Tests  295 passed (295)`
- `ask`, `tonight`, `event`, `party`: `Tests  471 passed (471)`
- `place`, `plus`, `thing`: `Tests  68 passed (68)`
- `suggest`, `u1`, `ui`: `Tests  135 passed (135)`
- store pictures: `Tests  33 passed (33)`
- Type check: exit code 0. ESLint on the changed files: clean.

On the merge with the newer `main` (`ff1ab6e55`): `Tests  285 passed (285)`, `Tests  158 passed | 2 skipped (160)`, type check exit code 0.

## Done when

- Are both majors closed: yes, both.
- Can a safety message still be lost silently: rarely, yes. Minors 1, 2 and 3 say when.
- Can one be sent as another person: no case found, in 160 random runs with two made-up people.
- Does the mobile type check pass: yes.
- Diff tests and type checks run: yes.
- No steps to abuse anything: yes.
- Report only, with the counts and "Tests" at the top: yes.

## Known limits

- The one shell failure (`afterSaveMount.test.tsx`) came while four test groups ran together. It passed alone and in the second run. The cause looks like load; it was not proven.
- The tests against a real API and database were not run: no database here.
- Nothing was tried on a real phone.

## Left

- The 4 minors in the report. Number 1 is the one to do first.
- Round 1 minors 4, 6 and 7. Number 7 must be settled before push is switched on.

## For the orchestrator

- The assigned branch names start with a vendor name, which `CLAUDE.md` does not allow. Rename them when landing.
