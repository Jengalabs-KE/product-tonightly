# pxtrue1-fix2

Status: finished
Model and effort: sonnet, medium (as the brief set)
Start: `a7d190229`. Repair of `.review/pxtrue1-r2.md` (copied in). The booking switch is off and was not touched.

The branch head already held `main` (`31dbdfcc9`), so it is merged in and the push is a plain fast forward. One conflict, in `docs/OPEN-ITEMS.md`: both sides' rows are kept. The branch name given to this session does not follow the repository's naming rule.

## Founder said

Nothing was typed in this session.

## What changed

Paths are under `apps/mobile/src/features/`.

| Point | Change |
| --- | --- |
| Major 1 | `plan/screens/Booking.tsx`: both offer buttons have a `key` of time and seats |
| Major 2 | `plan/screens/Result.tsx`: `send_failed` is left out of the line while the desk has it |
| Major 3 | `plan/booking/words.ts` (`ownWaiting`): always "Not booked yet. The venue hasn't said yes." |
| Minor 1 | `night/logic/card.ts`: a saved request that waits for an OK stands while the plan is `locked` |
| Minor 2 | `plan/data/serverBookings.ts` (`checkOver`): a refused re-vote draws the booking just read |
| Minor 3 | `plan/booking/words.ts`: a friend reads "ask the organiser" |
| Minor 4 | `plan/screens/Booking.tsx` (`noteFor`): the phone leaves out the note's last sentence for a friend and where it can't withdraw |
| Minor 5 | `plan/screens/Booking.tsx`: no "Deposit" row when the server did not say |
| Minor 6 | `plan/screens/Booking.tsx`: why a cancel failed is drawn in the open sheet |
| Minor 7 | `plan/booking/words.ts` (`endWords`): a server's booking that never was a table reads "The request was cancelled." |

### Other buttons of features/plan whose words change under the finger

Each now has a `key`, so a held press ends:

- "Contact X myself" (`plan/screens/Booking.tsx`), by place.
- "Confirm X" (`plan/ui/Flow.tsx`), by the winner.
- "Raise the limit to N" (`plan/ui/Seats.tsx`), by the number.
- "See the event and tickets" turning into "See the booking" (`plan/screens/Result.tsx`).

Left as they were: words that change only by the person's own tap, and ones that do the same thing either way ("Done. Votes saved", "See what won" / "See the booking" on the plan's page, "Pin a note" / "Change the note", "Set" / "Change the limit").

## Changed words, for the owner

- Night's card, own booking with no answer, switch on: "Not booked yet. The venue hasn't said yes." Before: "Booking request sent. Waiting for the venue."
- Result, failed request the desk has: "Booking in progress." Before: "There's no table yet. Let's re-plan."
- Friend, request waiting: "…I'll ask the organiser before doing anything else." and "…then ask the organiser."
- The server's note on the phone: without "If you don't need the table, withdraw the request." (also "…and we tell them.") for a friend and where there is no button. A friend reads "The request to X" for "Your request to X".
- "The request was cancelled." for an own request that never got a yes, switch off.
- A table of Tilly's, switch off: the "Deposit: None" row is gone.

## Tests

| What | Count |
| --- | --- |
| Whole phone app, once, with nothing beside it (the local database containers paused) | `Test Files  198 passed (198)`, `Tests  3360 passed \| 2 skipped (3362)`, 391.79 s |
| The API's booking tests, the same 10 files as fix1, on a fresh database from all 170 migrations | `Test Files  10 passed (10)`, `Tests  208 passed (208)`, 107.05 s |
| Types: phone (both settings) and API | no errors |
| Lint: phone and API, whole | no errors |

No code changed after these runs. Not run: the web tests and the rest of the API's (no web or API file changed).

### Red without the change

One change taken out at a time, three test files run (`heldPress`, `bookingStates`, night `logic`, 295 tests):

| Taken out | Red |
| --- | --- |
| Major 1, the two keys | 2 |
| Major 2 / major 3 | 4 / 3 |
| Minor 1 / 2 / 3 | 1 / 1 / 2 |
| Minor 4, the sentence / "The request" | 3 / 1 |
| Minor 5 / 6 / 7 | 1 / 1 / 2 |
| Keys: contact / confirm / raise / see | 1 / 1 / 1 / 1 |

### Older tests

One changed: `bookingWords.test.tsx:283`, the new words of major 3. No other.

## Done when

- Majors 1 to 3: closed, with tests.
- Minor 1: closed, with a test.
- Minors 2 to 7: closed, each with a test. None is left as a row of its own; two smaller things found on the way are rows.
- Counts: above.
- Changed words: above.
- Pushed, and no test runs any more: yes. The local database and Docker were stopped.

## Known limits

- Made-up servers and data. Not on a real phone or the real server. A held press is tested as "the button under the finger is gone", not with a real finger.
- Minor 4 is done on the phone by matching the server's sentence. If the server's words change, the phone shows the note whole.

## What is left

Two new rows in `docs/OPEN-ITEMS.md`: the website's note, and buttons whose own words do not change.
