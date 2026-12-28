# pxrows: small open rows of the last reviews

Status: finished

Model and effort: as set in the brief. The name is left out because this repository is public.

Started from `origin/main` at `59f903ab8`. One commit per row, except the three rows of `pfp5 check 4`, which share one fix and one commit.

## What changed

| Row | Change | Test |
|---|---|---|
| pfp5 check 4, #1 to #3 | A yes the server never took is not called saved. A second quick yes that is refused is told. A refusal is told as "wasn't saved" even when the plan cannot be read. | 3 tests, red first |
| pfp5 check 3, #2 | A read that set out before a saved answer no longer replaces it. | 1 test, red first |
| pfp5 check 3, #3 | A page covered by another leaves the reason for the page on top. | 1 test, red first |
| pfp5 check 3, #4 | The page's own "We couldn't check" turns into "wasn't saved" once the plan is read. Time answer and time confirm. | 1 test, red first |
| pfgapm check, #1 | No "0 of 3 voted" to somebody who gets no counts. | 1 test, red first |
| pxshaky | The screen test lets a found row start listening before it is pressed, in the three places that press at once. | the file, 20 times |
| pxwaminor round 2, #1 | JOIN on a plan that is called off or over says so before anybody is counted in. | message service and API, red first |
| pxwaminor round 2, #2 | "Joined" goes to the booking agent only for somebody with a seat. | message service and API, red first |
| pxblock round 3, #1 | Web: the "Ask in the plan" line is left out for somebody who can't make it. | 1 test, red first |
| pxtermt | Both side database scripts keep the record of steps. | the terms records test, red first |

All ten lines are taken out of `docs/OPEN-ITEMS.md`. No row was left open. WhatsApp stays off. No database step was added.

Web plan page, first screen: 299.3 KB before, 299.3 KB after (67 screens measured, 0 over 300.0 KB).

## Tests

Final run, on the finished branch. No GitHub Actions. The API tests used a local database.

    mobile features/plan        Test Files  23 passed (23)             Tests  374 passed | 2 skipped (376)
    mobile features/night       Test Files  9 passed (9)               Tests  235 passed (235)
    web night pages             Test Files  9 passed (9)               Tests  143 passed (143)
    services/whatsapp           Test Files  30 passed (30)             Tests  912 passed (912)
    services/agents cost map    Test Files  2 passed (2)               Tests  61 passed (61)
    API WhatsApp, database      Test Files  12 passed (12)             Tests  123 passed (123)
    API WhatsApp, offline       Test Files  5 passed | 1 skipped (6)   Tests  43 passed | 10 skipped (53)

Types: mobile (and its node config), web, message service, API: no errors. Lint of the changed code files: no errors. Both changed shell scripts parse.

Night screen file, 20 runs while other work ran: 20 times `Tests  113 passed (113)`.

Terms records test in the side databases:

    before, both    ok 22  not ok 0  errors 1   (no record of steps)
    after, both     ok 28  not ok 0  errors 0

## Done when

- Every row closed with its test: yes. `pxshaky` has no red-first run (see below).
- Counts in this file: yes.
- Pushed: yes.
- No test running: yes. The local database is stopped.

## Known limits

- `pxshaky`: the old failure was not made to happen before the fix, so 20 green runs do not prove it is gone.
- Nothing was tried on a real phone. The covered page was tested with a stand-in for the navigator.
- The same answer tapped again with no reply from the server now says "couldn't check". That is true, and the review expected it.
- The page's own line keeps the first reason ("can't reach") after it turns into "wasn't saved", as the kept line does.
- The slow-read guard covers reads and saved changes. It does not cover a vote shown before the server answers.
- The side scripts record each step as one entry, not split into statements as the usual command does.
- Warehouse side database, all files: two other files each failed once in separate runs (guest pitches, phone redaction). Both were green in four more runs. Cause not looked into.
- Web Square up still shows the line on a called-off plan, where the message box is also gone. The phone already leaves it out. Not part of this row.

## What is left

Nothing from this task.
