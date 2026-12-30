# pxL2-chk2: check, round 2 of 4, of the words of deleted accounts

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Reviewed: `a53253126` against `5f386aea9` and `origin/main` (`14a90f3ab`).

## What changed

Only two files: `.review/pxL2-r2.md` (the report) and this one. No code was changed.

## Result

May it land: **no**. 0 blockers, 2 majors, 2 minors. Both majors are about bookings made before the step is put in, and both are in the one database function it changes. A fix for both was tried in a copy and closed them. Three more rows are on `main` too, in places this work does not touch. The detail of open privacy faults is in the closing message to the owner, not here.

## Tests run

| What | Count |
| --- | --- |
| All SQL tests | `Files=84 ok=6176 not_ok=0 incomplete=0` |
| API, the new file | `8 passed` and `1 passed` (9) |
| API, 13 more files | `48 passed (48)`, `128 passed (128)`, `113 passed (113)` |
| WhatsApp, two files | `Tests 20 passed (20)` |
| Web, two page tests | `Tests 29 passed (29)` |
| Website, all | `tests 63, pass 63, fail 0` |
| Phone, three files | `Tests 62 passed (62)` |
| `role-rights.test.mjs` | `tests 4, pass 4, fail 0` |
| `concurrency-check.sh` | `All concurrency checks passed.` |
| My own 338 accounts in every order, with a restore | `Tests 1 passed (1)` |
| New tests without their change | red: see the report, part 5 |

No GitHub Actions run was started.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local databases are removed.

## Known limits

- See "Not checked" in the report. The number of older bookings on the server is not known here.
- My own test files are not in the repository: the brief says report only, and they show how to repeat open faults.

## What is left

- Findings 1 and 2 before it lands, then round 3.
- `docs/OPEN-ITEMS.md` clashes with today's `main`: join it by hand.
