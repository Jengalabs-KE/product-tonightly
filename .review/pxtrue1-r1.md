# pxtrue1: two places that say what is not so, check round 1 of 2

Reviewed commit: `3007f0d4a`, against `origin/main` `08a821019`. It sits straight on `main` (looked up again at the end).
Blockers: 0
Majors: 4 (0 from this work; `main` has all four)
Minors: 7 (4 from this work, 3 that `main` has too)
Tests: pass
Verdict: may it land: **yes**, if the rows at the end go into `docs/OPEN-ITEMS.md` with it.

The checker did not write the code. Made-up data only, in the test set-up, not on a real phone and not on the real server.

**Why yes.** Both rows it closes are really closed. Nothing it adds shows a booking as sent, booked or cancelled when it is not. The four majors were there before; three of them need the booking switch, or show in full only with it. **The switch must stay off until majors 1 to 3 are closed.** This work takes out the row that said so, so the new rows must go in together with it.

## 1. The table of booking states

I printed what the phone says for all 27 states on the server's list: as the organiser and as a friend, with the switch on and off, on the booking page, the result and the night's card. That is 108 runs.

| Question | Answer |
| --- | --- |
| Is the table whole? | 26 of 27. "Handed off" is missing for Tilly's own requests (minor 1) |
| Is each line true on the booking page and the result? | Yes, but for the wording in minors 2 and 5 |
| Is each line true on the night's card? | No. The hand-over says so itself (major 1) |
| Any other place that shows a booking? | Yes, one that the hand-over does not name: the progress line on the plan's own page (major 4). The plan list and Tonight follow the plan's own status, and are right |
| Do the buttons do what they say? | Yes, but for one (major 2). Each button that was taken away is one the server refuses; I read that in the server's code |
| Are friends given a booking button? | No, in no state |
| Does the page follow an answer that comes while it is open? | Yes: not sent, sent, a question, no reply, booked, cancelled by the venue, one after the other. Not while the form for another try is open (minor 6) |
| Can an older state be drawn over a newer one? | Yes, in two ways (major 3) |

**With the switch off.** No new part of Tilly's can be started from the phone. The live port is not made, and a drafted request shows as no booking. If the server already holds one of Tilly's requests, its state still shows, as on `main` (minor 3). The hand-over names four things that people can notice on their own bookings. I found no fifth. All four are true.

## 2. The contacts question on the website

- **Gone everywhere:** yes. It was gone on `main` already; this work adds tests only. No page asks, and the switch of somebody who never said yes can't be tapped.
- **An earlier yes:** kept as it is, shown as on, and can be taken back. After that it is not asked for again. Opening the page records nothing.
- **Anything else on the privacy page changed:** no. The only website files in the change are two test files.
- **Size:** `/me/privacy` is 294.9 KB of 300.0 KB. No page code changed, so `main` has the same.

## 3. Findings

### Majors (all four are on `main` too)

**1. Major, before the booking switch goes on. The night's card calls a request sent when it has not gone out.**
`apps/mobile/src/features/night/screens/Night.tsx:286`; `night/logic/card.ts` (the card does not carry the exact state).
When: a request of Tilly's that waits to go out, or is on its way. For a question, a deposit, another time, a hold or the desk, the same line says "waiting for the venue", though the venue has answered. The builder found this and left it, as the file was not theirs.
Smallest fix, tried: carry the exact state in the card and choose the line by it. All 27 states then read right, and the 235 night tests stay green.

**2. Major, before the switch. A yes to the venue's other time can go to a time that was not on the button.**
`apps/mobile/src/features/plan/data/tillyBookings.ts:198`.
When: the venue changes its offer after the page was drawn. The tap is recorded with the newest offer, not with the one the person read. The server can't see the difference.
Smallest fix, tried: hand the time on the button to the port, and refuse with a line when the offer is another one now. The tap then sent nothing, and the page said why.
On `main` the code is the same. There the page was mostly empty with the switch on, so it was harder to reach.

**3. Major. An older answer can be drawn over a newer one.** One kind of fault, in two places:
- `apps/mobile/src/features/plan/data/serverBookings.ts:179` and `:184`: after a cancel, or a yes to another time, on Tilly's live port. A read that set out before the tap can bring the old state back for about five seconds. Only with the switch on.
- `apps/mobile/src/features/plan/data/bookingPort.tsx:66`: the first read of a page has no guard. If it comes in after a later read, its older state is drawn and **stays** until the booking changes again or the page is opened again. **This one is there with the switch off too**, for the organiser's own booking. It takes a very slow first read and a change in that time, so it is rare.

Smallest fix, tried: put both taps through the same guard that the other changes use, and drop the first read once a newer one was drawn. Both cases were then right.

**4. Major by the brief's own measure, small in effect. After a night with no table, the plan's page still ticks "Booked".**
`apps/mobile/src/features/plan/logic/rules.ts:123`.
When: a plan that took place without a booking. The progress line shows "Booked" as done, on screen and to a screen reader. People can see this today.
Smallest fix, not tried: tick it only for a plan with a table, and leave it out, or open, once the night is over without one.

### Minors

**1. "Handed off" is missing from the table, and no test goes through the server's list.** From this work.
`apps/mobile/src/features/plan/booking/words.ts:28`. The phone says "Our desk has it" for that state; the server's own words for it are a question to the organiser. No server code gives it to one of Tilly's requests today. Fix: add the row, and one test that takes the states from the contract, so that a new state can't slip by.

**2. A request that waits to go out, on a plan that has changed, says two things.** In part from this work.
`booking/words.ts:37`. The server's note says "We asked X"; the step below says it has not gone out, "It goes to X as soon as it can". The server will take it back in place of sending it. The server's note is on `main` too (`apps/api/src/modules/bookings/agent/plan-moved.ts`, `movedLine`). Fix: leave the promise out when there is a note, and give the note its own words for a request that never went. Needs the switch. Not tried.

**3. With the switch off, a request the server already holds gets advice that does not fit.** From this work.
`screens/Booking.tsx:169`; `words.ts:33`. "Call X to cancel it" also shows for a request X never got. "Call them, or cancel the request" shows beside "can't be cancelled from your phone". After "no reply" the runner-up can be tapped though the first request is still open. Nobody can make such a request today. Fix: choose these lines by whether it went out, and by whether it can be cancelled. Not tried.

**4. Three repairs have no test that goes red without them.** From this work.
The place found again right after a tap (`serverBookings.ts:91`), the sent time left out in later states (`tillyBookings.ts:130`), and the answer buttons gone on an own booking when the plan is over (`screens/Booking.tsx:294`). The last one is visible with the switch off, so it needs its test most.

**5. Four lines are loose.** `main` too, in part.
- `words.ts:64`: a table that was booked and then cancelled reads "The request was cancelled."
- `words.ts:54`: a friend reads "Your request didn't reach X."
- `screens/Booking.tsx:396`: "They may still answer" also shows after we told the venue that the table is not needed. A yes then books nothing.
- `tillyBookings.ts:130`: a request that waited for the morning shows the time of the tap as the time it was sent, on the phone that sent it.

**6. The form for another try stays when the venue's yes comes in.** `main` too.
`screens/Booking.tsx:135`. The person does not see that they are booked until they leave the form; the server refuses a second table. Fix, tried: show the form only while the booking is one that ended.

**7. A test-mode build offers a Cancel that fails.** `main` too. The hand-over says so. Never a store build.

### Seen, not counted

The WhatsApp service's own build stops on a fresh copy of the code (`services/whatsapp/src/people/cli.ts:2` reaches outside its folder). `main` has it. The two apps do not need it.

## 4. Tests

| What | Count |
| --- | --- |
| Whole phone app, once, with nothing beside it | `Test Files  195 passed (195)`, `Tests  3121 passed \| 2 skipped (3123)`, 486 s |
| Whole web app, once | `Test Files  233 passed (233)`, `Tests  3116 passed (3116)` |
| Web page size | `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/<id> at 299.8 KB` |
| The two files that failed once each for the builder, with the new one, 3 times | `Tests  105 passed (105)`, each time |
| Types: phone and web, whole. Lint: the plan folder and the privacy page | no errors |

- **The builder had no fully green phone run. This one is fully green.** That fits their guess of a slow machine.
- One earlier start of the phone tests does not count: the shared packages were not built yet, so 134 files could not load. One start of the web tests stopped at once, as the command was called the wrong way. Both were the checker's set-up.

**New tests red without their change.** On `main`, the new phone file: `Tests  35 failed | 1 passed (36)`, as the hand-over says. As most of these fail for one reason, I also took out one repair at a time:

| Taken out | Red |
| --- | --- |
| A draft is no booking / not sent yet / sending | 4 / 1 / 1 |
| No Cancel on a used table / no runner-up while open / Cancel after no reply | 2 / 1 / 1 |
| Other time taken / other time with the switch off | 1 / 1 |
| No buttons on a plan that is over / no form there | 1 / 1 |
| No Cancel that the server refuses / the venue-was-told words / a failed one with the desk | 2 / 1 / 1 |
| Result line: failed / no reply | 1 / 1 |
| The place found on a read | 29 |
| The place found after a tap / the sent time / the answer buttons when over | **0 / 0 / 0** (minor 4) |
| Website: the question is back / an earlier yes can't be taken back / another page asks | 2 / 2 / 1 |

**Older tests: none weaker.** None was changed or taken out. `privacy-soon.test.tsx` only got one more.

**The fixes marked "tried"** were made in a throw-away copy, not on any branch. With those of majors 2 and 3 and minor 6 in, the plan and night tests gave `Tests  660 passed | 2 skipped (662)`. The one for major 1 was run with the night tests: `Tests  235 passed (235)`.

## Not checked

- A real phone, a screen reader, the real API or a database. The server's rules were read, not run: nothing there changed.
- The new words for tone. They are the owner's.
- The website's own booking page, and messages and emails about a booking.
- Whether the timing fault of the first read has ever happened to a person.

## Rows ready for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxtrue1 check 1, major 1 | `.review/pxtrue1-r1.md`; apps/mobile/src/features/night/screens/Night.tsx:286 | BEFORE THE BOOKING SWITCH GOES ON: the night's card says "Booking request sent. Waiting for the venue." for a request that has not gone out, and for one the venue has answered. Fix (tried): carry the exact state in the card and choose the line by it. | major; before the switch |
| pxtrue1 check 1, major 2 | `.review/pxtrue1-r1.md`; apps/mobile/src/features/plan/data/tillyBookings.ts:198 | BEFORE THE BOOKING SWITCH GOES ON: a yes to the venue's other time is recorded with the newest offer, which may not be the time on the button. Fix (tried): hand over the time that was shown, and refuse when it is another one now. | major; before the switch |
| pxtrue1 check 1, major 3 | `.review/pxtrue1-r1.md`; apps/mobile/src/features/plan/data/serverBookings.ts:179, :184; data/bookingPort.tsx:66 | An older read can be drawn over a newer state of a booking: for some seconds after a tap (only with the switch on), and until the next change when the first read is very slow (also with the switch off; rare). Fix (tried): the guard the other changes use, and drop a first read that comes in late. | major; before the switch |
| pxtrue1 check 1, major 4 | `.review/pxtrue1-r1.md`; apps/mobile/src/features/plan/logic/rules.ts:123 | A plan that took place without a table shows "Booked" as done in its progress line. People can see it today. Fix: tick it only when there was a table. | major by the brief; small in effect |
| pxtrue1 check 1, minors 1 to 3, 5 and 6 | `.review/pxtrue1-r1.md`; apps/mobile/src/features/plan/booking/words.ts; screens/Booking.tsx; apps/api/src/modules/bookings/agent/plan-moved.ts | With the booking switch on, or a request the server already holds: one state is not in the table, a waiting request on a changed plan says two things, some advice does not fit, four lines are loose, and the form stays open when a yes comes in. | minor; before the switch |
| pxtrue1 check 1, minor 4 | `.review/pxtrue1-r1.md`; apps/mobile/src/features/plan/__tests__/bookingStates.test.tsx | Three repairs have no test that goes red without them: the place after a tap, the sent time, and the answer buttons on a plan that is over. | minor |
| pxtrue1 check 1, minor 7 | `.review/pxtrue1-r1.md`; apps/mobile/src/features/plan/screens/Booking.tsx | A test-mode build shows "Cancel booking" for a table Tilly made on the server, and that tap fails. Never a store build. | minor |
| pxtrue1 check 1, seen | `.review/pxtrue1-r1.md`; services/whatsapp/src/people/cli.ts:2 | The WhatsApp service's own build stops on a fresh copy of the code, as one file reaches outside its folder. | minor |
