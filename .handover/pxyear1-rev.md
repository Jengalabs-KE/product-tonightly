# pxyear1-rev: check of pxyear1 (tests that depend on the calendar year)

Status: finished

Model and effort: the model the brief set (not named in repository files), effort high.
Reviewed b7451a8be against 5b926ee8f. Report: `.review/pxyear1-r1.md`. Verdict: may land, yes.

## What changed
- `.review/pxyear1-r1.md` and this file. Nothing else: report only.

## Tests run
The reviewed file, `apps/web/app/(consumer)/_lib/test/consumer.test.ts`:

    new, today              Test Files  1 passed (1)   Tests  204 passed (204)
    new, 15 December 2026   Test Files  1 passed (1)   Tests  204 passed (204)
    new, 15 July 2027       Test Files  1 passed (1)   Tests  204 passed (204)
    old, today              Test Files  1 failed (1)   Tests  1 failed | 203 passed (204)
    old, 15 December 2026   Test Files  1 passed (1)   Tests  204 passed (204)
    old, 15 July 2027       Test Files  1 failed (1)   Tests  1 failed | 203 passed (204)

For the search in point 3, the suites that need no database were run with today's clock and with 15 July 2027
(apps/mobile with July only). The counts per suite are in the report. No failure was caused by the date. Two tests in
`tests/unit` are red on both dates and also on the base; eight Python tests are red on both dates and were not traced.

## Done when
- Point 1, only tests and notes changed, nothing looser, clock put back: yes.
- Point 2, green on the three dates and the old version red today: yes.
- Point 3, own search, tests named: yes, in the report. One more test proves less since 7 December 2026; one suite may
  turn red after 5 February 2027.
- Report pushed: yes, with this file.
- No test still running: yes.

## Known limits
- No database stack here: database, browser and device suites were read or left out, not run.
- apps/mobile was not completed with today's clock; the run reached its time limit.
- The branch is the one this session was assigned. Its name differs from the naming rule in CLAUDE.md.

## What is left
- The three ready rows at the end of the report.
