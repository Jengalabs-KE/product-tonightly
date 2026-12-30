# pxL2-chk4: the words of deleted accounts, check round 4 of 4

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Reviewed commit: `bb6f59f97`, against `b226b6a02` and `origin/main` (`14a90f3ab`).
Report only. No code was changed. Made-up data only, on local throw-away databases. No real database was touched.

## The result

May it land: **no**. Blockers 0, majors 4, minors 1. The report is `.review/pxL2-r4.md`.

- For bookings made after the step nothing was found.
- The three majors of round 3 are closed as they were reported.
- All four majors are on bookings made before the step. Two are new, two are on `main` too.
- One small addition to the step closed all four in a copy.

## What changed

Two files on this branch: `.review/pxL2-r4.md` and this one.

## Tests run

| What | Count |
| --- | --- |
| All SQL tests, a copy each | `Files=85 ok=6241 not_ok=0 err=0` |
| API, `pxl2-deleted-accounts.test.ts`, single cases in the day | `Tests  22 passed, 1 skipped (23)` |
| The same file, many accounts | `Tests  1 passed, 22 skipped (23)` |
| The same file as committed, in the evening | `Tests  4 failed, 19 passed (23)`: the hour only, finding 5 |
| The same file without the change (round 3's code and deletion) | `Tests  10 failed, 13 passed (23)`, as it should |
| The line's rule without its first part; without its second | `Tests  1 failed, 3 passed, 19 skipped (23)` each, as it should |
| SQL without the change | 27 not ok of the first 39; 5 not ok of 33, as it should |
| `role-rights.test.mjs` | `tests 4  pass 4  fail 0` |
| `concurrency-check.sh` | `All concurrency checks passed.` |
| Types of the API | no errors |
| My own many accounts | `accounts 432, deleted 295`; the rest of the line is in the report |

No GitHub Actions run was started.

## Done when

1. The three majors of round 3 and near forms, through the API: done.
2. The one-time look at older bookings, each rule: done. One doubt under rule 3 is from reading alone.
3. At least 400 made-up accounts: done, 432.
4. The step on an empty and a full database and on one of `main`, twice; rights, owners, times: done.
5. The new tests are red without their change: done. Two are green without it: one API case, as the builder says, and the approvals file, which did not change.
6. The report is pushed: done.
7. No test runs any more: done.

## Known limits

- How many older bookings the server has, and of which kind, is not known here. If there are none, the four majors cannot happen.
- With the tried fix one check of the branch's own SQL tests gives another answer (`ok=147 not_ok=1`). Whoever builds it must decide which is right.
- One sighting with the tried fix was not traced.
- Not run: the rest of the API tests, WhatsApp, web, website, phone and console tests, lint, the full restore script.

## What is left

- The orchestrator: a repair of findings 1 to 4, or a count on the server that shows there are no such bookings. This was the last round of four.
- The owner has the detail of the open faults. It is not in this repository.
- This branch has the name the session was given. Decision 146 asks for another one when it lands.
