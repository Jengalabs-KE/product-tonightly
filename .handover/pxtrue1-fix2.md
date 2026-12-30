# pxtrue1-fix2

Status: finished
Model and effort: sonnet, medium
Start: `a7d190229` (the end of pxtrue1-fix1). Repair of `.review/pxtrue1-r2.md`. The booking switch is off and was not touched.

## Start point, for whoever lands this

The assigned branch stood at `31dbdfcc9` (`main`) in this session's copy, four commits past where fix1 began. So `31dbdfcc9` is merged on top of `a7d190229` (`f4fec3573`). One conflict, in `docs/OPEN-ITEMS.md`: both sides' rows were kept. The counts below are on the merged code. The first push reported the branch as new on the remote, so a plain start from `a7d190229` may also have been possible.

The first step was missed: the "started" hand-over is in `f4fec3573`, but its push did not run. Nothing reached the remote before the final work.

The assigned branch's name does not follow the repository's own naming rule. It was given to the session, so it was used as it is.

## What changed

Paths are under `apps/mobile/src/features/` unless they start with `apps/`.

| Point | Fix | Test |
| --- | --- | --- |
| Major 1, an offer that changes under the finger | `plan/screens/Booking.tsx`: "Take …" and "No, find another way" have a `key` made of the button's time, day and seats | `bookingStates.test.tsx`, 2 |
| Major 2, "Let's re-plan" while the desk has it | `plan/screens/Result.tsx`: `send_failed` is left out of that line while the desk has it | `bookingStates.test.tsx`, 2 |
| Major 3, "request sent" for an own booking | `plan/booking/words.ts` (`ownWaiting`) | `bookingStates.test.tsx`, 3 and one control; the older test in `bookingWords.test.tsx` |
| Minor 1, a saved card forgets a wait for the OK | `night/logic/card.ts`: a saved `needs_ok` stands while the plan is locked | `night/__tests__/logic.test.ts` |
| Minor 2, older state after a refused re-vote | New `stillAsRead` on the port (`plan/data/booking.ts`, `serverBookings.ts`) draws the booking it just read | `bookingStates.test.tsx` |
| Minor 3, friends read "ask you" | `plan/booking/words.ts` (`waitWords`) | `bookingStates.test.tsx`, 2 |
| Minor 4, told to withdraw when they can't | `apps/api/.../bookings/agent/plan-moved.ts` (a friend's own line), passed on by `handoff.ts` and `agent/store.ts`; the phone leaves the sentence out when it can't withdraw (`Booking.tsx`) | API `pxagent-plan-moved.test.ts`, 3; phone, 2 |
| Minor 5, "Deposit: None" when not known | `Booking.tsx`: no row then | `bookingStates.test.tsx` |
| Minor 6, why a cancel failed is behind the sheet | `Booking.tsx`: drawn in the sheet while it is open | `bookingStates.test.tsx` |
| Minor 7, "The booking was cancelled" with no table ever | `plan/booking/words.ts` (`endWords`) | `bookingStates.test.tsx` |

All seven minors are closed. None stayed a row.

## Other buttons given the same (major 1)

| Button | What can change under the finger |
| --- | --- |
| `plan/ui/Flow.tsx` "Confirm {place}" | the place in its words |
| `plan/ui/Flow.tsx` "Go with this", "Not this one" | the suggestion they are about |
| `plan/ui/Seats.tsx` "Raise the limit to N" | the number |
| `plan/ui/parts.tsx` "Can't make it" / "I can come after all" | words and action |
| `plan/screens/Vote.tsx` round vote buttons | the place they name to a screen reader, and vote for |
| `plan/screens/Result.tsx` "See the event and tickets" / "See the booking" | words and where it goes |

Their test is `plan/__tests__/buttonsUnderFinger.test.tsx` (new, 6).

`Flow.tsx`, `Seats.tsx` and `Vote.tsx` were not among fix1's own files. They are changed because the task asks for every such button in `features/plan`.

Looked at and left as they are:

- Same action whatever the words say: the plan page's "See the booking" / "See what won", "Done for now" / "Done. Votes saved", "Set the limit" / "Change the limit", "Pin a note" / "Change the note".
- Words change only by the person's own tap: "Adding…", "Sending…", "Add N".
- Cannot change while it can be pressed: "Remove" / "Say no" (kept from the moment it was opened); "Book" for the runner-up and "Contact {venue} myself" (another place draws the loading state first).
- The booking sheet's lower buttons (`plan/booking/Sheet.tsx`): they change route only just after the person's own "Send request", when the 2-hour line has passed.

## Changed words

- The night's card, own booking with no answer, switch on: "Not booked yet. The venue hasn't said yes." Before: "Booking request sent. Waiting for the venue."
- The result, failed request that the desk has: "Booking in progress." Before: "There's no table yet. Let's re-plan."
- A friend, waiting request: "…then ask the organiser." and "I'll ask the organiser before doing anything else."
- The server's note on a changed plan, to a friend: "The request has not gone out", "The request to X …", and no "If you don't need the table, withdraw the request" (with or without "and we tell them").
- The same last sentence is left out on a phone that has no way to withdraw.
- Own booking that never had a table, cancelled, switch off: "The request was cancelled." Before: "The booking was cancelled."
- No "Deposit" row where the phone was not told.
- A saved night card keeps "Not booked yet. It waits for the organiser's OK." instead of "No booking saved on this phone."
- Why a cancel failed now shows inside the "Cancel the booking?" sheet.

One older test changed: the old words in `bookingWords.test.tsx`, for major 3. No other older test changed.

## Tests

| What | Count |
| --- | --- |
| Whole phone app, once, with nothing beside it | `Test Files  198 passed (198)`, `Tests  3358 passed \| 2 skipped (3360)`, `Duration  485.49s` |
| The API's booking tests, 10 files, on a fresh database (170 migrations) | `Test Files  10 passed (10)`, `Tests  211 passed (211)`, `Duration  153.48s` |
| Types: phone (both settings) and API | no errors |
| Lint: phone and API, whole | no errors (one unused import in the new test file was removed, then the phone's lint and types were run again) |

That unused import was removed before the whole phone run. No code changed after the runs.

Not run: the web tests (no web file changed) and the rest of the API's.

### New tests red without their change

- Phone, four files on the source before this work: `Tests  21 failed | 313 passed (334)`. 20 new tests and the one changed older test.
- The two tests for major 2 were green in that run, as they read the plan's own line. They were corrected and then tried with only that fix taken out: `Tests  2 failed | 244 skipped (246)`.
- One new test is green both ways on purpose: the own booking with the switch off, as a control.
- API, `pxagent-plan-moved` with the three source files as before: `Tests  3 failed | 52 passed (55)`.

## Done when

- Major 1: closed, with tests; the other buttons above.
- Major 2: closed, with tests.
- Major 3: closed, with tests.
- Minor 1: closed, with a test.
- Minors 2 to 7: closed, each with a test.
- Counts: above.
- Changed words: listed above.
- Pushed, and no test runs any more: yes.

## Known limits

- Made-up servers and data. Not on a real phone, with a real screen reader or on the real server.
- That a new button ends a press was checked by the old button leaving the page, not by holding a finger on a phone.
- The request's answer, OK and cancel buttons have fixed words, so they were left. It is a row in `docs/OPEN-ITEMS.md`.
- On the phone the sentence of minor 4 is found by its exact English words. If the server's words change, the phone shows them in full.

## What is left

The one new row in `docs/OPEN-ITEMS.md`, and the rows already there.
