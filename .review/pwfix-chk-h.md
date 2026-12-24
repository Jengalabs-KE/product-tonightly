# pwfix-chk-h: one check of six phone-app fixes

| Fix | Blockers | Majors | Minors | Verdict |
| --- | --- | --- | --- | --- |
| pwfix-deletion (`33f6ccb`) | 0 | 0 | 1 | Ready to land |
| pwfix-placescreen (`0aa13fd`) | 0 | 0 | 1 | Ready to land |
| pwfix-phoneoffline (`c2f8706`) | 0 | 0 | 1 | Ready to land |
| pwfix-phonedays (`5172786`) | 0 | 0 | 1 | Ready to land |
| pwfix-phoneplan (`2190d9e`) | 0 | 0 | 1 | Ready to land |
| pwfix-phonebooking (`6d41f43`) | 0 | 1 | 7 | Can land while Tilly's live booking stays off, as it is today. Fix the major before it is switched on. |

Tests: pass

All six close the majors they were given. Nothing was fixed here. Not walked in a browser or on a real phone.

## The merge

All six were merged, in the order above, with `origin/oracle/stack-1224d-land` at `232fbb6`. The merge is on this branch at `e173810`.

**Clashes: none.** Git joined every file by itself. Three files were changed on two sides, so they were read by hand, and all three are right:
- `plan/screens/Result.tsx` (phoneplan and phonebooking): a called-off plan shows "Called off" and no booking button. The booking changes sit below it.
- `plan/booking/Sheet.tsx` (phonedays and phonebooking): both changes are there.
- `me/__tests__/screens.test.tsx` (the stack and deletion): both sets of tests are there.

## pwfix-deletion

Blockers: 0, Majors: 0, Minors: 1

**pwalk8 C, the first open after asking to delete showed a broken Today: closed.** The phone now keeps the date, so the next open goes to "Keep my account". Keeping the account clears the date again.

1. `settings/Data.tsx:93`. If the server takes the request but its answer is lost on the way, the next open can still show the broken Today once. Fix: ask the server for the date at start, when Today is refused.

## pwfix-placescreen

Blockers: 0, Majors: 0, Minors: 1

**pwalk9 M6, the Events tab did not name the venue: closed.** It names the venue and the organiser. The real API sends the organiser (database test).
**pwalk9 M7, a promise nothing keeps: closed.** "Closed for now" and "Not open yet" promise no alert. The promise stays only where an opening date is known.

1. `place/PlaceScreen.tsx:363`. The promise still shows when the opening date is today or has passed. That alert goes out the day before, so it never comes. Fix: show the line only for a later date.

## pwfix-phoneoffline

Blockers: 0, Majors: 0, Minors: 1

**pwalk9 M1 to M4: closed.** Offline words show only when the phone is offline, with no line about a vote. A search that did not run says so, with "Try again". The link and the picked place are still there after sign-in, for a returning person, a new account, and a person whose saves were moved in. The Plans tab never says "Nothing on" when plans could not load. The kept link is cleared at sign-out.

1. `onboarding/screens/Code.tsx:82`, `onboarding/finish.ts:22`. Someone who leaves sign-in and signs in from another page within 30 minutes still lands on Save from a link. Fix: drop the kept link when they leave sign-in.

## pwfix-phonedays

Blockers: 0, Majors: 0, Minors: 1

**pwalk9 M5, "Tonight" meant two different days: closed.** One rule is used by Today, Explore, New plan, New party, the booking sheet, Ask, posters, table alerts and the night page. A search for these words in the phone app found no other page that works them out by itself.

1. `plan/screens/NewPlan.tsx:25`. At 2am, "Tonight" is offered for a dinner, and picking it always ends in "That starts too soon". The page starts on the right day, so few people meet it. Fix: leave the chip out when no time is left.

Not counted: the web's New plan day chips still use the calendar day (known, needs its own row).

## pwfix-phoneplan

Blockers: 0, Majors: 0, Minors: 1

**pwalk10 M1, private needs were wiped: closed.** The form is built from what the server holds each time it opens, and a save keeps the rest. A failed read shows no empty form.
**pwalk10 M5, a called-off plan said "No winner yet": closed.** It says "Called off" and who did it. No button there can fail.
**pwalk10 M9, no answer was shown as "not free": closed.** The two are counted apart.

1. `plan/screens/Result.tsx`. **Old, not from this fix.** The result page of an expired plan still offers "Open the plan again", which the server refuses. Fix: treat it as the called-off plan is treated.

## pwfix-phonebooking

Blockers: 0, Majors: 1, Minors: 7

### Are the majors closed?

**pwalk10 M2, M3 and M4: closed.** The fix's own tests use a made-up server. For this check the phone's real booking code was also run against the real API and a local database, with made-up people. All five checks passed:

| Question | Answer |
| --- | --- |
| Is a yes kept, and does a friend see it? | Yes: place, time and head count. The plan becomes "Booked". |
| Can a table be saved twice? | No. Two phones saving at the same moment made one table. A phone with an old page could not book again, or move a booked plan. |
| Can someone book for another person's plan? | No. A friend in the plan and a person outside it were both refused for saving, moving the place and cancelling. Nothing changed. |
| Does anyone see what they should not? | No. A person outside the plan is told there is no such plan. The words for the venue go to the organiser only. |
| Does the runner-up's yes move the plan? | Yes, for everyone, and both friends got the notice. When both places say no, the plan stays where it was. |

### Major

**1. A request that never went out is shown as sent, and cannot be cancelled.** Only with Tilly's live booking switched on (`EXPO_PUBLIC_TILLY_BOOKING=1`). No build in the repository switches it on today.
- **Does:** the organiser taps "Send request", and the connection drops after the draft is saved but before it is sent.
- **Sees:** "Request sent on WhatsApp", with a wait for the venue's reply. Friends see it too. Nothing was sent, so no reply can come. "Cancel request" fails with "No booking for this plan yet." The form does not come back.
- **Should see:** the form, ready to send. Before this fix it did.
- **Where:** `plan/data/serverBookings.ts:78`. The live port rightly answers "no booking" for a draft, and this line then draws the draft anyway.
- **Fix:** treat a draft that was never sent as no booking, in every build. A draft that waits for the organiser's OK must still show.
- **Repeats:** every time, in a test of the two ports together. The old port gave no booking; the new one gives "sending".

### Minors

1. `plan/data/serverBookings.ts:103` and `:155`. "They said yes", "They said no", "OK" and "Cancel" act on the plan's newest booking, not the one on the screen. If the organiser changed the booking on another device in the last 15 seconds, the tap lands on the wrong one. Fix: send the id of the booking on the screen.
2. `plan/data/bookingPort.tsx:55`. A booking that could not be read counts as "no booking". The page guards this when the plan says "booking" or "booked". It does not when a table waits for the organiser's OK, or when the phone's copy of the plan is old: then the form is offered, and the venue could be asked twice. The server still refuses a second table. No app can set those limits today. Fix: keep "could not read" apart from "none".
3. `plan/data/serverBookings.ts:149`. The connection drops halfway through saving the runner-up's no, and the organiser later taps yes on it. The table is saved, but the plan stays on the first place. The hand-over names this one. Fix: on a yes, move the plan first when the table is at another place.
4. `plan/screens/Booking.tsx:298`. The runner-up says yes and the table is later cancelled. The page then offers the first place again, "Was 2nd in your Huddle", though it said no. Fix: leave out places that said no.
5. `plan/screens/Booking.tsx:124`. After the plan is handed over, "Booked by" names the new organiser. The hand-over names this one. Fix: the API sends who saved the table.
6. `plan/screens/Booking.tsx`. **Old, not from this fix.** The booking page of a called-off plan, if it is still open, offers "Quick re-vote" and "Contact ... myself". Fix: say "Called off" there too.
7. `plan/booking/useBookingForm.ts`. **Old, not from this fix.** An organiser who may not hold another table is told only after the venue has said yes. The web warns before they ask. Fix: ask `bookingTrust` when the form opens.

Not counted: with the live route on, asking the runner-up through Tilly moves the plan before the venue answers, because the server takes requests only for the plan's own place. The hand-over says that asking moves nothing. That is true only when the organiser asks from their own phone.

## Tests

On the merged code. Only changed files and their neighbours; the full suite was not run.

| What | Result |
| --- | --- |
| Phone: plan, night, party, alerts, place | `Test Files  36 passed (36)`, `Tests  504 passed \| 2 skipped (506)` |
| Phone: explore, ask, onboarding, me, settings, search, tonight, shell | `Test Files  92 passed (92)`, `Tests  1424 passed (1424)` |
| Contracts | `Test Files  27 passed (27)`, `Tests  362 passed (362)` |
| API on a local database: bookings (6 files) | `Test Files  6 passed (6)`, `Tests  112 passed (112)` |
| API on a local database: places, re-pick, closed place, approvals (4 files) | `Test Files  4 passed (4)`, `Tests  69 passed (69)` |
| The phone's booking code on the real API (made for this check, not kept) | `Test Files  1 passed (1)`, `Tests  5 passed (5)` |
| Type checks: phone, API, contracts, web | no errors |
| Lint: the changed phone, API and contract folders | no messages |

**One test failed once.** `night/__tests__/album.test.tsx`, "keeps the links already on screen", failed in the first run, while the database was starting on the same machine. It then passed twice alone and once in the full group. None of the six fixes touch the album. It looks like a test that is sensitive to a busy machine.

Seven small tests were written to try the booking faults above. Each one failed as described. They were not kept.
