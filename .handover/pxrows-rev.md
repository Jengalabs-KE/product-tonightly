# pxrows-rev: check of the ten small rows

Status: finished

Model and effort: as set in the brief (effort high). The name is left out because this repository is public.

Result: `.review/pxrows-r1.md`. It may not land yet: 0 blockers, 2 majors, 7 minors.

## What changed

Only two files: this one and `.review/pxrows-r1.md`. No code was changed. The private join and the tried fix were not pushed.

- Major 1: an answer saved after its page was left is not shown on the page opened again, until the next read. New with this work.
- Major 2: a test of the phone app is red, because two new things kept in memory are not on its list. New with this work.
- One small fix for both, and for two of the minors, is in the review. It was tried on a copy.
- Phone redaction: a false alarm of the test, on main too. The protection works. Guest pitches: cause not found.

## Tests run

On the private join with main e15619795. No GitHub Actions. The database was local.

    whole phone app            Test Files  2 failed | 185 passed (187)     Tests  2 failed | 2898 passed | 2 skipped (2902)
    web, consumer pages        Test Files  138 passed (138)                Tests  2137 passed (2137)
    services/whatsapp          Test Files  30 passed (30)                  Tests  912 passed (912)
    API WhatsApp, database     Test Files  12 passed (12)                  Tests  123 passed (123)
    API WhatsApp, offline      Test Files  5 passed | 1 skipped (6)        Tests  43 passed | 10 skipped (53)
    cost map                   Test Files  2 passed (2)                    Tests  61 passed (61)
    tried fix, plan and night folders and the list test
                               Test Files  33 passed (33)                  Tests  627 passed | 2 skipped (629)

Types and lint of what changed: no errors. All 79 database files, once in each side database: green. The new tests on the old code: all red (counts in the review).

## Done when

- Report pushed: yes.
- No test runs any more: yes. The local database and its server are stopped, and the copies are removed.

## Known limits

- Nothing was tried on a real phone.
- The whole phone app was not run again with the tried fix, only the plan and night folders and the list test.
- The old failure of the shaky night test was not made to happen.

## What is left

- Majors 1 and 2, then a short second round on `usePlan.ts` with the whole phone run.
- The rows in the review go into `docs/OPEN-ITEMS.md` when the work lands.
