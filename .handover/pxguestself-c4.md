# PXGUESTSELF, check 4 (last check)

Status: finished
Model and effort: opus, high effort as briefed. The session's set-up does not show the effort setting, so it is not confirmed.
Branch checked: `pxguestself-fix3-8aa0ap` at `4171c9125`, merged locally with `origin/main` at `11a3e8cd5`. The merge was not pushed.

## Result

**Ready to land. 0 blockers, 0 majors, 6 minors, all old and known.** The report is `.review/pxguestself-c4.md`.

## What changed

- Only two files, both new: the report and this hand-over. No code was changed.

## Tests run

Made-up data. The database was the repo's local Postgres 17, built from all 139 migrations.

- Web, whole suite: `Test Files  149 passed (149)`, `Tests  2293 passed (2293)`
- Web type check: pass. Production build: pass, `Compiled successfully`.
- First-screen check: pass. `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.1 KB.`
- API, whole suite in three parts: `Tests  564 passed | 1 expected fail (565)`, `Tests  547 passed | 9 expected fail (556)`, `Tests  667 passed (667)`
- Contracts: `Tests  346 passed (346)`. Notify: `Tests  270 passed (270)`, with the database `Tests  95 passed (95)`
- Mobile, plan screens and app shell: `Tests  437 passed | 2 skipped (439)`
- Real browser on the production build: throwaway link page walk `5 passed`, the repo's `f04` walk `7 passed`
- Type checks of all five packages and lint of the changed files: pass.

Two failures on the way were not from this work. The report explains both.

## Done when

- Fix merged locally with `main`, not pushed: yes, `11a3e8cd5`.
- Blocker closed (whole web tests, type check, production build, first screen): yes, all four pass.
- Earlier majors still closed: yes. The phone one still rests on a step the person takes.
- Did the fix break anything: nothing found.
- Report with counts and "Tests: pass/fail" at the top: yes.

## Known limits

- The whole mobile suite and a real phone were not run.
- API parts 2 and 3 ran on the merge with `b6934a8d4`. The newer `main` changes no API, contracts or notify code.

## What is left

- Landing, API and web together.
- Nilay's yes to the phone step (round 1 major 2).
- The six minors, for a later task.
- Outside this task: `pf27fix.test.tsx` can fail when the computer is busy. `scripts/db-start.sh` stops on a computer that has never run the stack with this version of Docker (29); creating the network by hand first gets past it.
