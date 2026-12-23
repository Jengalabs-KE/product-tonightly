# pwfix-nightfacts

Status: finished, with one check red that was red before this work: the web first-screen check, on `/me` (see below).

Ran as: the model and effort on the brief's model line. No helpers.
Start: `origin/oracle/stack-1224a` (9f6e3dfc7f), which already holds current `origin/main`.
Fixes M2 and M5 of `.review/pwalk4-r1.md`, on web and phone.

## What changed

**M2: the place confirms another time.**
- Once a table is confirmed, its time is the plan's time for everyone: plan page, night page, guest link page, "I decide" page, WhatsApp messages and the start of the night. One rule does this: `apps/api/src/modules/plans/booked-time.ts`.
- The plan's own time is kept, not overwritten. Cancel the table and the old time comes back.
- If the table's time differs from the plan's by a minute or more, everyone Going or Maybe gets the existing "New time" message. The organiser who saved it does not. A table at the plan's own time still sends nothing.
- The night page says "Booked for" with that time. On the web it also links to the booking.
- On the phone, the server's booked time now wins over an older booking kept on that phone.

**M5: the place closes after the decision.**
- The API sends the place's status with each suggestion (`target.placeStatus`, optional, so older apps still work).
- The plan, "It's on" and night pages say "We have X as closed for good. Check with Asha before you go." The organiser is told to check with the place, then tell friends. The words are in `packages/contracts/src/place-status.ts`.
- "It's on" becomes "This place is closed for good" (or "closed for now", "not open yet").
- For a shut place there is no "Book the table", ride links, trip time or "leave now". A table booked by hand can still be saved.
- After the night the warning goes away.

## Tests run

Only the changed files and their neighbours. The full suite was not run.

The new tests, run on the old code first:
- API: `Tests  7 failed | 15 passed (22)`
- Web: `Tests  8 failed | 50 passed (58)`
- Phone, "walk 4" screen tests: `Tests  5 failed | 130 skipped (135)`
- Phone, booked time over a kept booking: `Tests  1 failed | 36 passed (37)`

Two new tests are not fail-first. "A table that is cancelled gives the plan its own time back" passed on the old code too: it guards against a later break. `packages/contracts/test/place-status.test.ts` was written after its module.

On the new code:
- API (bookings, closed place, guests, I decide, night, move, approvals, change alerts, WhatsApp): `Test Files  19 passed (19)`, `Tests  291 passed (291)`
- Web (`src/consumer/plan`, `night`, `(guest)`): `Test Files  66 passed (66)`, `Tests  1196 passed (1196)`
- Phone (`features/night`, `features/plan`): `Test Files  21 passed (21)`, `Tests  390 passed | 2 skipped (392)`
- Contracts, before the new file: `Test Files  26 passed (26)`, `Tests  359 passed (359)`; the new file: `Tests  3 passed (3)`

Type checks: clean in contracts, API, web and phone (both phone configs).
Lint: clean. All of contracts; the changed files in the API; the changed folders in web and phone.

Web first-screen check: **fails**.
- With this work: `First screens: 63 measured, 1 over 300.0 KB; biggest /me at 300.1 KB.`
- With this work taken out: `/me` is also 300.1 KB, with the same file names. So this work did not cause it.
- It was not fixed here, because `/me` is outside this task.

## Done when

- M2 fixed on web and phone: yes.
- M5 fixed on web and phone: yes.
- Each fix has a test that failed first: yes.
- Tests of the changed files and neighbours: run, all pass.
- Type checks: run, clean.
- Web first-screen check: run, **fails on `/me` by 0.1 KB, already so at the start**.
- This hand-over: written.

## Known limits

- Checked by tests only. Nobody has clicked through it in a browser or on a phone.
- If a table is confirmed for another day, the plan's date and its place in the plans list do not move. The web form only offers a time, not a day.
- Guests with no account get no message. Their page shows the new time.
- Nobody is sent a message when a place closes. The pages say so when opened, and reminders still go out.
- There is no new way to pick another place after one closes.
- Tables booked by the booking agent keep their "Booking changed" message.
- Adding a plan to a calendar from WhatsApp still uses the plan's own end time.

## What is left

- Bring `/me` back under 300 KB, or the merge session's first-screen check stays red.
- The assigned branch name breaks the repository's naming rule (decision 146). Rename it when it lands.
- `pwfix-cantcome` and `pwfix-squareup` may touch the same plan pages (`PlanHome`, `Decided`). Expect small merge conflicts.
- `STATUS.md` was not touched, to avoid clashes with the sessions running beside this one.
