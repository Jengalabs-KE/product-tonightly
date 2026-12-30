# pxtrue1-fix2: short check of the one extra repair (round 3)

Reviewed commit: `43f0e24c5`, against `a7d190229` and `origin/main` `d9959bbac`
Blockers: 0
Majors: 0
Minors: 2, both small and both from this change. One more is "main too".
Tests: pass
Verdict: may it land: **yes**, with the rows at the end.

The checker did not write the code. Made-up data only, in the test set-up. Not on a real phone and not on the real server. The booking switch is off and is not in the change.

Only two questions were asked. The whole piece was not walked again.

## 1. Is each point of round 2 closed by its own trigger?

Yes, all ten. "Before" is the code just before this repair (`f4fec3573`), tried with the same steps.

| Point | Trigger, tried | Before | Now |
| --- | --- | --- | --- |
| Major 1, an offer that changes under the finger | Press "Take" and hold; the time, the seats or the day changes; let go | A yes set out, 3 of 3 | Nothing set out, 3 of 3 |
| The same, "No, find another way" | The time or the seats changes | The no was sent | Nothing sent. An offer that stays is still answered by a long press |
| Major 2, "Let's re-plan" while the desk has it | Failed request with the desk; organiser and friend, switch on and off | "There's no table yet. Let's re-plan." | "Booking in progress.", 4 of 4. Without the desk the old line stays, rightly |
| Major 3, "request sent" for an own booking | Message, call, walk-in; organiser and friend; switch on | "Booking request sent. Waiting for the venue." | "Not booked yet. The venue hasn't said yes.", 6 of 6 |
| Minor 1, the saved night card | Card read with a wait for the OK; then only the booking can't be read | "No booking saved on this phone." and "Book it" | "Not booked yet. It waits for the organiser's OK." and "See the booking" |
| Minor 2, older state after a refused re-vote | A table came in, then "Quick re-vote" | 5 seconds with the switch on, longer with it off | About 0.05 seconds, both ways. The vote is not opened. One that is still over opens the vote as before |
| Minor 3, friends read "ask you" | Every open state, as a friend | "ask you" in five states | "ask the organiser" |
| Minor 4, told to withdraw when they can't | Changed plan; server for a friend, phone for all who can't withdraw | Told to | Not told. The organiser who can withdraw still reads it |
| Minor 5, "Deposit: None" | Tilly's table, switch off | "None" | No row. With the switch on the row is there |
| Minor 6, why a cancel failed | Line drops in the sheet; also a cancel that went through and could not be read after | Behind the sheet | In the sheet. After closing it is on the page; it is gone when the sheet opens again; a second try works |
| Minor 7, "The booking was cancelled" with no table ever | Own request cancelled, switch off | "The booking was cancelled." | "The request was cancelled." One that had a table still reads "The booking was cancelled." |

## 2. Did the change break or open anything?

I printed 432 cases in three places (booking page, result, night's card) on both codes and compared the 1,296 pages line by line. They are the 27 states of the contract, with no note, with the desk and with a changed plan, and own bookings by three routes; organiser and friend; switch on and off. **The only words that changed are the ones the hand-over lists.** The other differences were a clock time, and lines that were still loading when I printed. Those went both ways.

Two small things are worse than before. Both are minors:

### Minors

**1. After each vote in the swipe view, the focus is lost.** From this change. Main too: no.
`apps/mobile/src/features/plan/screens/Vote.tsx:230`; the same at `ui/parts.tsx:167`.
Trigger: "Swipe through", put the keyboard on "In", press it. Before, the focus stayed on "In" for the next place. Now the button is a new one and the focus falls back to the page, after every vote. "I can come after all" does the same. A vote still goes to the right place. Tried in the web version of the page. With a screen reader on a phone it is likely, not tried.
Smallest fix, not tried: after the person's own vote, put the focus on the same button of the next place.

**2. An own table that was booked and then taken back reads "The request was cancelled."** From this change with the switch off; with the switch on it was so before.
`apps/mobile/src/features/plan/data/serverBookings.ts:86` (`hadTable`), read at `booking/words.ts:104`.
Trigger: an own booking that ended as `withdrawn` after a yes. Before, with the switch off: "The booking was cancelled." No screen offers this today. Only the server's own "undo" route and the clean-up of made-up venues end a booked table so. That is why it is a minor.
Smallest fix, not tried: count `withdrawn` with a confirmed time as `hadTable` for an own booking.

### Main too, not touched by this change

**3. The answer, OK and cancel buttons with fixed words still act on a booking that changed under the finger.** Main too: yes.
`apps/mobile/src/features/plan/screens/Booking.tsx:323`, `:325`, `:326`, `:329`.
Trigger, tried: own booking for 7:30pm, hold "They said yes", "OK, go ahead" or "Cancel this request"; the page reads 9:00pm; let go. The tap goes out for 9:00pm, 3 of 3. It needs the organiser to change the same booking on a second device in those seconds. The hand-over has it as a row, "by reading" and "before the booking switch goes on". It also happens **with the switch off**, so the row below takes its place.
Smallest fix, not tried: the same `key`, made of the booking, its day, its time and its seats.

## 3. Tests

Tests: pass

| What | Count |
| --- | --- |
| Whole phone app, once | `Test Files  1 failed \| 197 passed (198)`, `Tests  1 failed \| 3357 passed \| 2 skipped (3360)`, `Duration  542.17s` |
| The one red, `night/__tests__/album.test.tsx` ("the consent tick answers a touch"), by itself, three times | `Tests  14 passed (14)`, three times. On the code before: the same |
| The API's booking tests, the 10 files of the hand-over, fresh database (170 migrations) | `Test Files  10 passed (10)`, `Tests  211 passed (211)`, `Duration  152.38s` |

The one red is a five-second wait for a small movement on the photo album. The change does not touch the album. I ran other checks beside the phone run, and that load is the likely cause. The hand-over's own run, with nothing beside it, had no red.

An earlier start of the phone run does not count: the shared packages were not built yet in my copy, so 137 files could not load.

**New tests red without their change.**

- Phone, the four files on the code before: `Tests  23 failed | 311 passed (334)`. These are the 20 new ones, the two for major 2 as corrected, and the one changed older test. The new test that stays green is the control the hand-over names.
- API: `Tests  3 failed | 52 passed (55)`, as the hand-over says.

**Older tests: none weaker.** One line changed, the old words of major 3. Nothing was taken out.

**Landing.** The commit goes together with `main` at `d9959bbac` without a conflict. That one newer commit on `main` changes no phone and no booking file.

## Not checked

- A real phone, a real screen reader, the real server, WhatsApp.
- A finger was played by the test set-up: down on one button, up on what is there later.
- Types and lint (the hand-over says no errors), the web tests, the rest of the API's tests.
- The rest of the piece, which rounds 1 and 2 walked.
- The tone of the new words. They are the owner's.

## Rows ready for docs/OPEN-ITEMS.md

The third row takes the place of "pxtrue1-fix2, buttons with fixed words".

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxtrue1 check 3, minor 1 | `.review/pxtrue1-r3.md`; apps/mobile/src/features/plan/screens/Vote.tsx:230; apps/mobile/src/features/plan/ui/parts.tsx:167 | After each vote in the swipe view the focus falls back to the page, as the buttons are new ones for the next place. "I can come after all" does the same. Tried with a keyboard; likely with a screen reader. Fix: after the person's own vote, put the focus on the same button of the next place. | minor |
| pxtrue1 check 3, minor 2 | `.review/pxtrue1-r3.md`; apps/mobile/src/features/plan/data/serverBookings.ts:86 | An own table that was booked and then taken back (`withdrawn`) reads "The request was cancelled." No screen offers this today. Fix: count it as a table that was there when it has a confirmed time. | minor |
| pxtrue1 check 3, buttons with fixed words (main too) | `.review/pxtrue1-r3.md`; apps/mobile/src/features/plan/screens/Booking.tsx:323, :325, :326, :329 | "They said yes", "They said no", "OK, go ahead" and "Cancel this request" act on the booking as it is when the finger goes up, also when its time changed while the finger was down. Tried on three of the four, with the booking switch off. It needs the same organiser on a second device. Fix: a key made of the booking, its day, time and seats. | minor |
