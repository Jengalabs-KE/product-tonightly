# pxL2-chk3: check round 3 of 4 of the words of deleted accounts

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Report: `.review/pxL2-r3.md`. Reviewed commit: `b226b6a02`. May it land: **no**. 0 blockers, 3 majors, 2 minors.

## What changed

Only this file and the report. No code. The trial fix was made in a throw-away copy and is not in any branch.

## Tests run

| What | Count |
| --- | --- |
| All SQL tests | `Files=85 ok=6217 not_ok=0` |
| API, `pxl2-deleted-accounts.test.ts` | `Tests 15 passed (15)` |
| API, ten more files | `228 passed, 0 failed` |
| `role-rights.test.mjs` | `tests 4, pass 4, fail 0` |
| `concurrency-check.sh` | `All concurrency checks passed.` |
| Own cases through the API, also on `main` | 23 cases, and 50 for the 25 states |
| Own many accounts | 504 accounts, 336 deleted |
| New tests without the change | SQL `25 ok, 16 not ok`; API `3 failed / 12 passed` and `3 failed / 3 passed` |

No GitHub Actions run was started. Nothing was deployed. No real data was touched.

## Done when

1. The report is pushed: done.
2. No test runs any more: done. The local databases are removed.

## Known limits

- How many older bookings the server has is not known here. All three majors need one.
- The trial fix was not run against the SQL tests.

## What is left

- The owner gets the detail of findings 1 to 3 from the closing message of this session.
- A repair, then round 4.
- The branch has the name this session was given. Decision 146 asks for another one when it lands.
