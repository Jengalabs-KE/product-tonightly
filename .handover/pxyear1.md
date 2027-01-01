# pxyear1: tests that depend on the calendar year

Status: finished

Model and effort: the model the task brief set (not named in repository files), effort medium.
Started from `origin/oracle/pxL2-land` at 5b926ee8f. Tests only; no app code changed.

## What changed
- `apps/web/app/(consumer)/_lib/test/consumer.test.ts`, the outside-row test: it holds the clock on
  1 December 2026 for the old expectation (unchanged), adds one line that on 1 January 2027 the same row
  reads "checked 12 Nov 2026", and gives the clock back afterwards.
- Nothing else. No other certain case was found.

## Tests run (changed file)
How the clock was moved: a small preload kept outside the repository that shifts `Date` for the test
process. On the old file it turned the test red in July 2027 and green in December 2026, as expected.

    today                Test Files  1 passed (1)   Tests  204 passed (204)
    15 December 2026     Test Files  1 passed (1)   Tests  204 passed (204)
    15 July 2027         Test Files  1 passed (1)   Tests  204 passed (204)
    old file, today      Test Files  1 failed (1)   Tests  1 failed | 203 passed (204)

## How point 2 was looked through
Test files that contain "2026" or "2027", database suites left out, were run with the clock moved to
25 January 2027, 15 July 2027 and 30 December 2027. This is wider than the changed file, but not the
whole suite. At 15 July and 30 December 2027 (the first pass for 25 January was cut short by database
suites; apps/web, apps/mobile, apps/api and packages/ranking were run again, the rest had finished):

    apps/admin               Test Files  26 passed (26)    Tests  323 passed (323)
    apps/api (test/, no db)  Test Files  21 passed (21)    Tests  399 passed (399)
    apps/mobile              Test Files  68 passed (68)    Tests  1442 passed | 2 skipped (1444)
    apps/site                # pass 50  # fail 0
    apps/web                 Test Files  101 passed (101)  Tests  1579 passed (1579)
    apps/web shoot-i-decide  Test Files  1 passed (1)      Tests  6 passed (6)          (today and July)
    packages/analytics       Test Files  5 passed (5)      Tests  125 passed (125)
    packages/contracts       Test Files  17 passed (17)    Tests  275 passed (275)
    packages/fixtures        Test Files  2 passed (2)      Tests  38 passed (38)
    packages/geo             Test Files  3 passed (3)      Tests  44 passed (44)
    packages/huddle-engine   Test Files  1 passed (1)      Tests  9 passed (9)
    packages/ranking         Test Files  15 passed (15)    Tests  318 passed (318)
    packages/tokens          Test Files  1 passed (1)      Tests  11 passed (11)
    packages/ui-native       Test Files  1 passed (1)      Tests  18 passed (18)
    packages/ui-web          Test Files  1 passed (1)      Tests  19 passed (19)
    services/agents          Test Files  38 passed (38)    Tests  2061 passed (2061)
    services/notify          Test Files  13 passed (13)    Tests  281 passed (281)
    services/payments        Test Files  4 passed (4)      Tests  153 passed (153)
    services/trust           Test Files  2 passed (2)      Tests  55 passed (55)
    services/whatsapp        Test Files  18 passed (18)    Tests  715 passed (715)

Module configs under apps/api/src/modules and packages/ranking/src/ratings, at 25 January and
30 December 2027, same counts both times:

    advisory 39 passed · consents 31 · editorial 6 · freshness 20 · ratings 20
    whatsapp/test-offline  43 passed | 10 skipped
    ask                    3 failed | 22 passed | 177 skipped   (same with today's clock: no database here)
    seen, 30 December      some database tests fail             (today: 15 failed | 5 passed, no database here)

Python, today and at all three dates, same counts each time:

    services/ingest     1010 passed, 156 skipped
    services/warehouse  2 failed, 49 passed, 13 skipped   (same with today's clock: needs an export first)

## Doubtful, not changed (database suites, read only, not run)
These hold fixed dates in 2027. They inject their own "now" in what was read, so they are probably safe,
but if a query uses the database clock they would change once the date has passed.
- `services/notify/test/db/producers.test.ts:21`, `al-producers.test.ts:14`, `delivery.test.ts:9`,
  `parties.test.ts:10`, `blocks.test.ts:11`, `plan-cap.test.ts:13`, `under-18-send.test.ts:11`,
  `dry-run-api.test.ts:24`, `contract.test.ts:21`, `advisory-pushes.test.ts:34` (February and March 2027).
- `packages/ranking/test/db/setup.ts:8` (5 February 2027).
- `apps/admin/test/db/pwfix-history.test.ts:78` (22 and 23 January 2027): no refusal of a past start was
  seen in the edit it calls.
- `apps/admin/test/db/queue.test.ts:154` (31 January 2027) and `actions.test.ts:69` (March 2027): no check
  against today was seen.

## Done when
- Point 1 done: yes.
- Point 2 done: yes, with the limits below.
- Counts in this file: yes.
- Pushed: yes.
- No test still running: yes.

## Known limits
- Database, browser and device integration suites were not run: no database stack in this session.
- Test files with no "2026" or "2027" of their own were not run, even if they use dated fixtures from elsewhere.
- The moved clock does not move a database's clock, and only three later dates were tried.

## What is left
- The doubtful list above, on a machine with the database.
