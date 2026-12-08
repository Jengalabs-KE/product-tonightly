Status: started
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: running the ten database test gates, one branch at a time.

## Results

In every branch `pnpm install --frozen-lockfile` exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not
approved). All packages are installed and the later commands run, so it is not counted as a branch failure.

| branch | SHA | command | pass/fail | counts |
| --- | --- | --- | --- | --- |
| oracle/ps212 | 71710005 | test-db.sh (fresh database) | pass | 66 migrations |
| oracle/ps212 | 71710005 | turbo lint, typecheck (scope: @tonightly/api) | pass | - |
| oracle/ps212 | 71710005 | turbo test @tonightly/api | **FAIL** | files 3 failed, 58 passed; tests 14 failed, 691 passed, 11 expected fail, 2 skipped (718); 2 suites failed in set-up |
| oracle/ps212 | 71710005 | pgTAP | pass | 31 files, 3946 ok, 0 not ok, 0 errors |
| oracle/ps212 | 71710005 | infra/jobs/test.sh | pass | 59 passed, 0 failed |
| oracle/ps212 | 71710005 | infra/monitoring/test.sh | pass | 50 passed, 0 failed; part 2 skipped (no Postgres binaries on the server), part 3 ran instead |
| oracle/ps212 | 71710005 | takedown-drill.sh (pdbgate14_drill) | pass | 38 passed |
| oracle/ps14 | | | | |
| oracle/ps11 | | | | |
| oracle/ps15 | | | | |
| oracle/ps115 | | | | |
| oracle/ps16 | | | | |
| oracle/ps114 | | | | |
| oracle/ps19 | | | | |
| oracle/ps17 | | | | |
| oracle/ps18 | | | | |

## Failures

### oracle/ps212 (run 8 Dec 23:50 to 9 Dec 00:00 Nairobi time)

**All 14 failures, the 2 failed suite set-ups and the 2 skips also happen on main (9c124f40), with the same errors**
(base run of these three files 9 Dec 01:15: 14 failed, 32 passed, 2 expected fail, 2 skipped of 50). Not caused by ps212.

- `test/contract/buzz.test.ts` > a labelled place and a labelled event return buzz and a sheet > place: the detail reply
  carries buzz, and the buzz route carries buzz and the sheet. `AssertionError: expected [ { family: 'press', …(3) } ]
  to deeply equal [ … ]` ("when" is "" instead of "5 hours ago").
- `test/contract/plans-cancel.test.ts` > cancel (T12) > a checked-in plan and the end states refuse; only the organiser
  can cancel or re-open. `POST …/check-in: expected 200, got 409 "Check-in opens an hour before the table time."`
- `test/contract/plans-cancel.test.ts` > re-open the vote (T10) > refuses on shape D, which has one place and no vote.
  `expected [ 'plan_expire', 'plan_rsvp_by', …(1) ] to deeply equal [ 'plan_rsvp_by' ]`
- `test/scenarios/shapes-bc.test.ts`, 11 tests, all `AssertionError: K13 is 2 hours before the table: expected <n> to be
  less than 1000`:
  - shape C: row 1 > row 1: 3 of 5 In on one place and a slot; the organiser's Yes is an early lock; all told; booked
  - shape B: rows 5 and 6 > row 5: nobody answers; K1 asks the organiser only; K2 locks as default_pick; all told; booked
  - shape B: rows 5 and 6 > row 5: a friend who only answered a time slot has replied, so K2's reason is deadline
  - shape B: rows 5 and 6 > row 6: only the organiser answers; K2 locks as default_pick, all told, booked
  - shape B: rows 5 and 6 > row 6: the organiser's Just pick locks now, before K1, and books
  - shape C: rows 5 and 6 > row 5: nobody answers; K1 asks the organiser only; K2 locks as default_pick; all told; booked
  - shape C: rows 5 and 6 > row 5: a friend who only answered a time slot has replied, so K2's reason is deadline
  - shape C: rows 5 and 6 > row 6: only the organiser answers; K2 locks as default_pick, all told, booked
  - shape C: rows 5 and 6 > row 6: the organiser's Just pick locks now, before K1, and books
  - shape C: row 4, a tie on the place and on the slot > 2 In each: fewer Pass wins the place (step 3); K2 locks as
    deadline; all told; booked
  - shape B: row 4, a tie on the slot > a tie of 2 each locks at K2 as deadline (the answers are replies); booked
- Skipped (not passed): `shape B finding: the winning slot is never applied` and `shape C finding: …` >
  a slot tie goes to the earlier slot: the table time is that slot. Their suite set-up failed with the same K13 error.

## Founder said
nothing
