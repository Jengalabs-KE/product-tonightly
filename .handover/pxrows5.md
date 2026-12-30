# pxrows5: tests red at some hours or on a busy machine

Status: finished
Model and effort: the model named in the brief, medium.
Started from `origin/claude/pxrows4-fix-jy93lt` `41bb42746`. Not merged, no pull request. No app code changed.

## Causes

**1. The two WhatsApp tests: a fault of the tests, not of the app.**
They pinned the sending clock to one instant (midday in Nairobi) and the Plan to one window (19:30 to 22:00 in Nairobi). Moving only the city's clock in the test database, as the earlier session did, moved both.

- `notify-outbox` ("sends It's on once"): the pinned midday fell in the city's quiet hours. The app rightly held the message for 09:00, and the test expected it to go at once.
- `plan-flow` ("a whole Plan on WhatsApp"): the pinned window fell before the places open. The app rightly locked the Plan with no winner.

Reproduced with the city's clock at 17:00 (both red) and 23:00 (the first red). With the whole machine's clock moved to 17:00 and 23:00, and the city left on Nairobi, both passed. No message was lost, sent twice or sent in quiet hours in what these tests cover.

Mend: the hours are now set on the city's own clock. New cases: at 23:00 and at 01:00 It's on waits for 09:00 and goes once; a Plan for 08:30 locks with no winner and nothing says It's on.

**2. "Yours: the … menu": the card is drawn before the place's name is read**, so the menu button did not yet have the name the test asks for. Shown with React's after-drawing work run late (30, 60 and 120 ms): it and three like it (one in `pb7takes`, two in `feedPages`) were red, all green after. They now wait for the button by its whole name, then `wired()`, then tap.

**3. "Visited": the test read the page before the card's closing was drawn.** Red at 120 ms, green with `wired()` before the read, at 120 and 200 ms. The same in `didYouGo` ("Yes keeps the answer"), mended the same way.

No expectation was changed, taken out or made weaker. No wait was made longer. No test skipped.

## Tests run

WhatsApp set (now 130), whole machine's clock moved, fresh database each hour:

    00:30          Tests  1 failed | 129 passed (130)
    06:00          Tests  2 failed | 128 passed (130)
    12:00          Tests  2 failed | 128 passed (130)
    17:00          Tests  2 failed | 128 passed (130)
    18:30          Tests  2 failed | 128 passed (130)
    21:30          Tests  2 failed | 128 passed (130)
    23:00          Tests  2 failed | 128 passed (130)

Every failure above is one of the two deadlock tests in `consent-race`. Under the faked clock the local database does not handle deadlocks as it should: a plain two-session deadlock, with no app code, was never detected. With the real clock it was. So those two are not judged by the table above; they pass in the runs below.

    real clock, whole set                         Tests  130 passed (130)
    city's clock at 17:00 (17:42), whole set      Tests  130 passed (130)
    city's clock at 23:00 (23:42), whole set      Tests  130 passed (130)
    the two repaired files, city's clock at every
    whole-hour offset (24 runs)                   Tests  7 passed (7) each time
    consent-race alone, clock not moved           Tests  20 passed (20)

Phone, at the end:

    whole phone app, once      Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)
    types: phone, API          exit 0
    lint: phone, API           exit 0

With the delay (temporary files, not committed), `features/takes` and `me/screens`:

    30 ms      Tests  1 failed | 154 passed (155)
    60 ms      Tests  2 failed | 153 passed (155)
    120 ms     Tests  5 failed | 150 passed (155)

The ones left are the two new rows in `docs/OPEN-ITEMS.md`.

The database was a local throw-away PostgreSQL 16 with small stand-ins for the hosted parts, kept outside the repository. A pretend WhatsApp host only; WhatsApp stays off. No GitHub workflow.

Not run: web, the rest of the API tests, agents, contracts, database (pgTAP) tests.

## Done when

- Point 1, WhatsApp by the hour: closed, cause shown; its row is out of `docs/OPEN-ITEMS.md`.
- Point 2, the menu test: closed, cause shown.
- Point 3, "Visited": closed, cause shown.
- The same in the other takes tests: mended where a tap or a read came too early; three tests that read after a fixed pause are a row.
- Counts here, pushed, no test runs any more: yes.

## Known limits

- The seven exact hours could not give a clean 130 with the whole clock moved, for the reason above.
- The city's clock can only be moved by whole hours, so 00:30, 18:30 and 21:30 were run with the whole clock moved only.
- Three `feedPages` tests are still red with a 120 ms delay, and two `me/screens` tests with 30 to 60 ms (rows).

## What is left

- Landing.
- The two new rows, both test repairs.
