# pxlooks-c2

Status: finished
Model: opus, effort: high
Report: `.review/pxlooks-c2.md`

## Result

- Blockers: 0. Majors: 1. Minors: 3. Tests: fail.
- The round 1 major (untrue offline words on the web) is closed. Round 1 minors 3 and 4 are closed.
- New major, made by the fix: one stored picture of the plan page still has the old offline words, so `apps/web/src/consumer/plan/_tests/views.test.tsx` fails every time. One line to update.

## What changed

Only the report and this hand-over. No product code. The local merge was not pushed.

## Tests run

On the fix branch merged with `origin/main` (`ce05c6e89`):

- apps/web, all, two runs: `Tests  2 failed | 2235 passed (2237)`, then `Tests  1 failed | 2236 passed (2237)`. On main: `Tests  2236 passed (2236)`.
- packages/ui-web, all: `Tests  1359 passed (1359)`
- apps/mobile, all, in two parts: `Tests  94 passed (94)` and `Tests  1864 passed | 2 skipped (1866)`
- Type checks clean in ui-web, web and mobile. `eslint` clean on the changed TypeScript files.
- `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 297.9 KB.`

## Done when

The brief has no "Done when" list, so these are its asks:

- Is the major closed: yes, seen in the built app.
- Are minors 3 and 4 closed: yes. Minor 3 seen in the built app, minor 4 read.
- Did the fix break anything: yes, one web test (finding 1).
- Diff tests, type checks and first-screen check run: done.
- Report only, counts and tests line at the top: done.

## Known limits

- The phone app was not run on a device or simulator.
- Finding 3 (guest page says "offline" for server errors) was read in the code, not run.
- One other web test (`pf27fix.test.tsx`) failed once in three full runs of the merge. The branch does not touch it. The cause was not looked for.
- This branch's name does not follow the branch-name rule in the project instructions. It is the one assigned.

## What is left

- One small fix: update the one stored picture, then run all web tests.
- Nilay's choice: match percentage or reason only, before this branch or pf20m lands.
