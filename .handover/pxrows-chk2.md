# pxrows-chk2: short check of the repair, round 2 of 2

Status: finished

Model and effort: as set in the brief (effort high). The name is left out because this repository is public.

Verdict: the repair may land. No blocker, no major, six minors (four on main too). The report is `.review/pxrows-r2.md`, with seven rows ready for `docs/OPEN-ITEMS.md`.

## What changed

Only two files: this one and `.review/pxrows-r2.md`. No code, no test and no `docs/OPEN-ITEMS.md` was changed: report only.

## Tests

No GitHub Actions. The database was a throw-away local one with stand-ins for the hosted parts.

    whole phone app                Test Files  187 passed (187)            Tests  2907 passed | 2 skipped (2909)
    web, consumer pages            Test Files  138 passed (138)            Tests  2139 passed (2139)
    services/whatsapp              Test Files  30 passed (30)              Tests  917 passed (917)
    API WhatsApp, fresh database   Test Files  12 passed (12)              Tests  127 passed (127)
    API WhatsApp, offline          Test Files  5 passed | 1 skipped (6)    Tests  43 passed | 10 skipped (53)
    cost map                       Test Files  2 passed (2)                Tests  61 passed (61)

Types and lint of the changed code: no errors. The counts for main, the used database, the tests without their change and the tried fix are in the report.

A first start of the whole phone app was stopped: the shared packages were not built yet, so no file could load. The count above is the one full run after that.

## Done when

- The report is pushed: yes, with this file.
- No test runs any more: yes. The local database is stopped and the two working copies are removed.

By point:
1. Plan page: 16 new cases, on the branch and on main. Findings 1 to 4 and 6.
2. JOIN: 11 cases with a database. Finding 5. WhatsApp stays off.
3. The other minors: closed. The redaction test goes red in all seven kinds of place tried.
4. The failures on a used database: on main too.
5. Tests red without their change: yes, all sampled. All suites run once, counts above.

## Known limits

- Nothing was tried on a real phone, the real server or the real database stack.
- The fix in the report was tried on the plan folder only.
- The branch name given to this session does not follow the repository's rule for branch names. Rename it when landing.

## What is left

- Land the repair, and add the seven rows.
- One choice before WhatsApp goes on: whether JOIN and the app close a plan at the same moment (finding 5).
