# pl2-pu2-onechk: the one check of the last pu2 fix (switching off a place source)

Status: finished

Model: opus, the one the brief named. Effort: the brief asked for high; this session could not read its own effort setting.

## Result

**No blockers, no majors, three minors.** The report is `.review/pl2-pu2-onechk.md`.

- The major is closed. After a purge, a plan's members no longer get the place at the middle of the city. It comes back with a real map point.
- `admin_report_decide` keeps every idecide-phone line. It differs from main's by the one pu2 line.
- Every database test passes.
- One API test fails, and it fails on main alone too. One more failed once from its own timing and then passed.

## Founder said

Nothing typed in this session.

## What changed

Only two files on this branch: the report and this hand-over. No code changed. The merge with main stayed on the local machine.

## Tests run

- `supabase test db`, every file: `Files=70, Tests=5670`, `Result: PASS`
- `idecide_phone_redaction_test.sql`: `Files=1, Tests=39`, `Result: PASS`
- Admin: `Tests  240 passed (240)` (database), `Tests  159 passed (159)` (unit)
- API main suite, in three parts: `Tests  593 passed | 1 expected fail (594)`, `Tests  2 failed | 635 passed | 9 expected fail (646)`, `Tests  670 passed (670)`
- API Ask `Tests  124 passed (124)`, WhatsApp `Tests  82 passed (82)`, takes `Tests  143 passed (143)`, advisory `Tests  39 passed (39)`,
  consents `Tests  31 passed (31)`, seen `Tests  20 passed (20)`, freshness `Tests  20 passed (20)`, editorial `Tests  6 passed (6)`
- Discovery with its database: `1813 passed, 1 skipped`. Vendor import: `84 passed`. Own import: `41 passed, 3 skipped`
- Web plan pages on the newest main: `Tests  619 passed (619)`
- Type checks and lint of `apps/api` and `apps/admin`: clean

## Done when

The brief has no "done when" list. Its points, line by line:

| Line | Result |
| --- | --- |
| Fix branch merged locally with main, not pushed | Done, main at `40d5c1d1a`; merged again at `909259897` when main moved (web files only) |
| The major is closed | Yes, run through the real API in six ways |
| `admin_report_decide` keeps the idecide-phone lines | Yes |
| Database tests pass | Yes, all of them |
| Report only, with counts and "Tests" at the top | Done |
| No steps to abuse anything | Done |

## Known limits

- The screens were read, not opened in a browser.
- The database, API and discovery tests ran before main's last move, which changed web pages and `STATUS.md` only.
- Not run: browser tests, `services/notify`, `services/ingest`, `services/warehouse`, `b08-suite.sh`.

## What is left

- Orchestrator: land it as one new commit. The report's "For landing" has the order for running `pxrep_01` again.
- Three minors, none urgent.
- On main, not from this work: `plans-late-close.test.ts` has one test that always fails here and one that depends on timing.
- This session's branch name does not follow the repository's naming rule. It is the one that was assigned.
