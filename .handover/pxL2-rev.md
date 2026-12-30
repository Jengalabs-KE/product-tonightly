# pxL2-rev: check of pxL2, round 1 of 4

Status: finished
Model and effort: as the brief names them; not repeated here, because this repository is public and names no tool.
Reviewed: `5f386aea9` against `origin/main` `16cf127c3`. Report only; no product file was changed.

## What changed

- `.review/pxL2-r1.md`: the report. 0 blockers, 3 majors (all on `main` too), 1 minor. May it land: no, not before finding 1 is settled.
- This file.

## Tests run

- 426 made-up accounts, 1,278 approvals, with a backup and a restore in the middle: 0 left, 0 too early.
- All SQL tests: `Files=83 ok=6143 not_ok=0`. The new one: `1..50`, 50 ok. Rules broken one at a time: 11 of 11 red.
- API `privacy.test.ts`: `Tests 14 passed (14)`; without the step `Tests 1 failed | 13 passed (14)`.
- API, WhatsApp, two files: `Tests 20 passed (20)`.
- Web, two page tests: `Tests 24 passed (24)`; with the old pages 10 failed. Website: `tests 30, pass 30, fail 0`; with the old pages 1 failed.
- `role-rights.test.mjs`: `tests 4, pass 4, fail 0`. `concurrency-check.sh`: `All concurrency checks passed.`

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The databases, the scratch copies and the database service are stopped and removed.

## Known limits

- The restore ran with one stop taken out in a scratch copy: the comparison of default rights, which this machine's database image does not pass.
- The fixes for findings 1 to 3 were tried in database copies only. They are not in the repository.
- The local database listened on all addresses of this closed machine, not only on 127.0.0.1 as the repository's start script asks. It held made-up data and is gone.

## Left

- The owner's choice on finding 1. The detail of findings 1 to 3 is in the closing message, not here.
