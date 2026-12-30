# pxvia1-chk3: short check of the extra repair of pxvia1

Status: finished
Model and effort: opus, high. Kind: review, report only.

## What changed

`.review/pxvia1-r3.md` (the report) and this file. No code changed. The work under check, 3780fec87, was not touched.

**Verdict: it may land, as one commit with its own message.** Blockers 0, majors 0, minors 3 (one minor, two low). Rows for `docs/OPEN-ITEMS.md` are ready in the report.

## Tests run

Local database, every part with its own fresh copy.

| What | Count |
| --- | --- |
| The orders file alone | Test Files 1 passed (1), Tests 47 passed (47): the 43 and four more |
| Whole API, part 1 of 4 | Test Files 46 passed (46), Tests 663 passed (663) |
| Part 2 of 4 | Test Files 46 passed (46), Tests 626 passed, 5 expected fail (631) |
| Part 3 of 4 | Test Files 46 passed (46), Tests 773 passed, 4 expected fail (777) |
| Part 4 of 4 | Test Files 45 passed (45), Tests 629 passed (629) |
| My own tries, not pushed | Test Files 1 passed (1), Tests 17 passed (17) |
| Contracts, whole | Test Files 30 passed (30), Tests 379 passed (379) |
| Website events pages, on a trial merge with the newest main | Test Files 4 passed (4), Tests 25 passed (25) |
| Phone event tests, on the same trial merge | Test Files 1 passed (1), Tests 6 passed (6) |
| Without the change: four API test files | Tests 21 failed, 129 passed (150), as it should be |
| Without the change: one contracts test file | Tests 1 failed, 11 passed (12), as it should be |

Types are clean for API and contracts. Lint is clean for contracts and for the changed API files.

## Done when

- The report is pushed: yes, `.review/pxvia1-r3.md`.
- No test runs any more: yes. The local database and Docker are stopped.

## Known limits

- No phone, browser or page-size check: no screen changed.
- The API suite did not run on the trial merge. The newest commit on main changes the web app only.

## Left

- Land the repair as one commit.
- Put the three rows in `docs/OPEN-ITEMS.md`, or fix the first one (one install step in the API job of the full check) with the landing.
