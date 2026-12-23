No product fault found: no group gets a rule other than the written one (plan/12, K1). The failures were the tests. One product question for Nilay is under "Known limits".

# pxtworeds

Status: finished

Model and effort: the model named in the brief, effort medium.

## What changed

1. `apps/api/test/contract/plans-late-close.test.ts` (test only, no product code)
   - Cause: "a dinner 8 hours from now" falls on the next day when the test runs from about 16:00 Nairobi. A next-day plan closes its vote by another K1 rule, so the test's timings no longer fitted.
   - The "no place could win" cases, with "a vote that lands before the worker's lock look", now make the plan in a made-up city where it is 9 something in the morning.
   - New case: planned at 19 something for dinner tomorrow evening. The vote closes at 12:00 on the day, the lock is at 12:15.
   - Second time fault, found while running the hours: "voting is asked to close at the start" could fail when a millisecond passed between two clock readings ("The deadline must be before the time starts"). It now reads the clock once.
   - No case removed, no expectation loosened.
2. Phone snapshot "Ask (answer)", light and dark: adds the Book button and nothing else. The button is meant to be there (commit b02aa08bb, "Book on every bookable Tilly answer on the Ask screen").
3. `docs/OPEN-ITEMS.md`: removed the line about plans-late-close failing in the evening. There was no line for the snapshot.

## The plans file at each hour (Nairobi, hh:05)

The machine clock was set for each run, so Node and the database agreed, then put back.

| Hour | Before (33 cases) | Lock-look case before | After (34 cases) |
|---|---|---|---|
| 02 | 33 passed | passed | 34 passed |
| 05 | 33 passed | passed | 34 passed |
| 09 | 33 passed | passed | 34 passed |
| 13 | 33 passed | passed | 34 passed |
| 16 | 10 failed, 23 passed | failed | 34 passed |
| 18 | 9 failed, 24 passed | passed | 34 passed |
| 20 | 10 failed, 23 passed | failed | 34 passed |
| 22 | 1 failed, 32 passed | failed | 34 passed |
| 23 | 1 failed, 32 passed | failed | 34 passed |

## Tests run

- Plans file, on a local database: `Tests  34 passed (34)` at each hour above.
- Phone tests, all of them, after the snapshot update: `Test Files  135 passed (135)`, `Tests  2111 passed | 2 skipped (2113)`.
- Type checks: `apps/api` and `apps/mobile` `typecheck`, no errors. Lint on the changed test file, no output.
- The full suite was not run.

## Done when

- Lock-look test passes at every hour: yes, at the nine hours asked for.
- Clock set in the test and shown at several hours: yes, table above.
- A case that plans for tomorrow in the evening on purpose: yes.
- Snapshot checked and only that one updated: yes.
- Whole plans file, phone tests and type checks run: yes.
- Closed OPEN-ITEMS lines removed: yes.

## Known limits

- Question for Nilay: a plan made at night for early tomorrow (made 22:05, table 06:05) closes its vote 20 minutes later and locks at 35 minutes. This follows K1 ("20:00 the evening before", never under 20 minutes after creation). Is that long enough for friends to vote?
- The new case moves time in whole hours and turns the made-up city's clock with it, because this rule reads the local time of day.
- The hours were checked at minute 05, not at every minute.

## Left

- Nothing in this task. For the landing: the assigned branch's name does not follow the naming rule in CLAUDE.md.
