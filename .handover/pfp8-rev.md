# pfp8-rev: first review of PFP8

Status: finished

Ran as: effort high, model as the brief set for this row (the name is given in the session reply, not kept in the repo). No helpers were started.

- Reviewed: `pf8-build-wytz70` at `c0d989c33`, its own commits only (`0b5d3b393..c0d989c33`). It is built on pf20, so `main` was not merged in.
- Report: `.review/pfp8-r1.md`

## Result

Blockers 0, majors 0, minors 5. Tests: pass. Ready to land once pf20 is on `main`.

- Worth fixing first, one line: a typed question shows as "Voice note" for a moment when the AI question comes up (finding 1).
- The rest: later cards do not fade in, the skeleton still moves 34 when the tags arrive, four test gaps, and one commit message that holds the full branch name (land it squashed).

## Database steps

None of its own. It carries pf20's two: `20261222200000_pf20_01_place_verified_at.sql` and `20261222200100_pf20_02_privacy_promises.sql`.

## What changed

Two files on this branch: the report and this hand-over. No code. `STATUS.md` is left to the orchestrator.

## Tests run

- `apps/mobile`, half 1: `Tests  878 passed (878)`
- `apps/mobile`, half 2: `Tests  1 failed | 1153 passed | 2 skipped (1156)`. The failure is a known timing flake. Run again in two parts: `Tests  593 passed (593)` and `Tests  561 passed | 2 skipped (563)`
- Type check, all packages: `26 successful, 27 total`. The `tests` package has the same 5 errors on the base.
- ESLint on `apps/mobile`: exit 0
- `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.`

## Done when

The brief has no "Done when" list. Its asks, line by line:

- Read the pfp8 hand-over and the task it names: yes. The pfp8 brief is not in the repository, so I used the five work-list rows it names.
- Review its own commits only, no merge of `main`: yes.
- All tests of each package it changes: **partly.** The whole `apps/mobile` suite ran. Its two test files against the real API did not: the database image could not be downloaded here.
- Type checks: yes.
- Web first-screen check: yes.
- New database steps noted: yes, none of its own.
- Report only, with counts and "Tests" at the top: yes.

## Known limits

- Movement was measured in a browser build of the phone app, not on a phone.
- `main` moved to `01bb0f4c5` during the review. A dry merge conflicts in `STATUS.md` only. That merge was not tested.

## Left

- Run `pnpm --filter @tonightly/mobile test:api` on the server before landing.
- Fix or log the five minors.

## Founder said

Nothing.
