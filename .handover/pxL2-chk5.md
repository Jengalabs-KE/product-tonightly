# pxL2-chk5: the last check of the change for deleted accounts

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Kind: review, report only. No code was changed. Made-up data only, on local throw-away databases. No GitHub Actions run was started.

## Outcome

Reviewed: `027a7fe26`, against `bb6f59f97` and `origin/main` (`14a90f3ab`). Report: `.review/pxL2-r5.md`.

- Blockers 0, majors 2, minors 2. May it land: **yes**.
- The four majors of round 4 are closed, with every near form tried.
- The two majors are on `main` too, only for bookings made before the step, and very unlikely with demo venues only.
- Best before the step is put in on the server: the small tried fix of finding 1, and one line that keeps the step fast (finding 4).

## What changed

Two files: `.review/pxL2-r5.md` and this one.

## Tests run

| What | Count |
| --- | --- |
| All SQL tests | `files 85 ok 6262 not_ok 0 err 0` |
| The three SQL files of pxL2 with round 4's step | `files 3 ok 153 not_ok 16` |
| `pxl2-deleted-accounts.test.ts` at 21:30, 09:00, 20:00 and 02:00 Nairobi time | `Tests  29 passed (29)`, each of the four |
| The same file with round 4's step | `Tests  7 failed \| 22 passed (29)` |
| `role-rights.test.mjs` | `tests 4  pass 4  fail 0` |
| `concurrency-check.sh` | `All concurrency checks passed.` |
| My own cases through the API | 42 cases, each with four orders of deletion, on this branch and on `main` |
| My own many accounts | five runs of 570 accounts, a restore between, the step twice |

## Done when

1. Each of the four majors through the API, with near forms: done, part 1 of the report.
2. At least 400 accounts, half of the bookings from before the step, a restore, the step twice: done, part 2.
3. The step on an empty and a full database and on one of `main`, and its time on 100,000: done, part 3. The time is not as the hand-over says; it depends on the data.
4. New tests red without their change, and the file at 09:00, 20:00 and 02:00: done, part 4.
5. The report is pushed and no test runs any more: done.

## Known limits

- My generator makes rare orders often. Its counts are not shares to expect.
- That the apps can not bring finding 3 about was read in the code, not tried on a phone.
- Not checked: see "Not checked" in the report.

## What is left

- Nilay or the orchestrator: decide if finding 1 and the one line go in before the step is put in on the server.
- The four ready rows of the report go to `docs/OPEN-ITEMS.md`.
- The branch has the name this session was given. Decision 146 asks for another one when it lands.
