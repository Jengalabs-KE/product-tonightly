# pxparty1-rev: check of pxparty1, round 1

Status: finished
Ran as: opus, effort high. Report only; no product file changed.

Reviewed `0e393073e` against `origin/main` `00cdd2d45`. The report is `.review/pxparty1-r1.md`.

**May it land: no. Blockers 0, majors 2, minors 7.** Both majors are words on the host's phone page that promise a notice some guests do not get. No address and no private answer reached anybody who should not have it.

## What changed

- `.review/pxparty1-r1.md`: the report, with ready rows for `docs/OPEN-ITEMS.md`.
- `.handover/pxparty1-rev.md`: this file.

## Tests run

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files 195 passed (195)` · `Tests 3106 passed \| 2 skipped (3108)` |
| API: parties, plan-close files, guests/called-off; fresh database | `Test Files 12 passed (12)` · `Tests 208 passed (208)` |
| services/notify, database tests; fresh database | `Test Files 11 passed (11)` · `Tests 142 passed (142)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 324 passed (324)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |

Also: 16 rules broken on purpose, 16 red; and the checker's own trials on the API, the notice service and the phone page. Those were not kept.

A first start of the phone app's tests did not count, because the shared packages were not built yet.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local databases are gone.

## Known limits

- No real phone, no real push, no screen reader. The web part was read, not run.
- The brief of pxparty1 is not in the repository, so its list of named files could not be compared.

## What is left

Fix the two majors (three phone files and their tests), then a short second round on those words.
