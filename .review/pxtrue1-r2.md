# pxtrue1-fix1: check of the repair, round 2 of 2 (the last)

Reviewed commit: `a7d190229`, against `3007f0d4a` and `origin/main` `08a821019`. It sits straight on `main` (looked up again at the end).
Blockers: 0
Majors: 3 (1 from this work, 2 that `main` has too; all three need the booking switch, or a request of Tilly's that the server already holds)
Minors: 7 (4 from this work, 3 that `main` has too, in whole or in part)
Tests: pass
Verdict: may it land: **yes**, if the rows at the end go into `docs/OPEN-ITEMS.md` with it. **The booking switch must stay off until the three majors are closed.**

The checker did not write the code. Made-up data only, in the test set-up. Not on a real phone and not on the real server.

**Why yes.** Majors 1 to 4 and minors 1 to 6 of round 1 are closed. With the switch off, as in every build today, I found no line that says "sent", "booked" or "cancelled" when it is not so. The repair is better than `main` in every place I tried, but for two: major 2 (hidden today) and minor 1 (small, and it goes away at the next good read).

## 1. The points of round 1

| Point | Now | How I looked |
| --- | --- | --- |
| Major 1, the night's card says "sent" too early | Closed | Printed for all 27 states |
| Major 2, a yes goes to a time that was not on the button | Closed for an offer the page has not drawn yet. One way is left: major 1 below | Offer changed before the tap: nothing is sent, a line says why, the new offer shows |
| Major 3, an older answer over a newer one | Closed, in both places | Late first read, reads in the wrong order, reads during a tap |
| Major 4, "Booked" ticked after a night with no table | Closed on the phone. The website still does it; that row is in the change | Printed, with the screen reader's words |
| Minor 1, "handed off" missing | Closed | The tests now take the states from the contract |
| Minor 2, two things said about a request on a changed plan | Closed | Printed; the server's two new lines run on a database |
| Minor 3, advice that does not fit, switch off | Closed | Printed |
| Minor 4, three repairs without a test | Closed. Each has a test that goes red | Taken out one at a time |
| Minor 5, four loose lines | Closed | Printed |
| Minor 6, the form stays when a yes comes in | Closed | Tried |
| Minor 7, a test build's Cancel that fails | Left, with its row | Read |

## 2. What the phone says

I printed 352 cases, each in four places: the booking page, the result, the night's card and the progress line. Organiser and friend, switch on and off. They cover the 27 states of the contract, an offer already taken, the desk, a plan that changed, a plan that is over, and own bookings by message, by call and as a walk-in. I read what a person sees and what a screen reader is given.

| Place | Is each line so? |
| --- | --- |
| Booking page | Yes, but for minors 3, 4 and 5 |
| Result | Yes, but for major 2 |
| Night's card | Yes, but for major 3 |
| Progress line | Yes. For the screen reader: "Booked: done", "Booked: not yet, in progress" or "Booked: not yet". After a night with no table the step is left out |
| Buttons | They do what they say. A friend gets no booking button in any state |

## 3. Reads, taps, offers, a lost line

| Question | Answer |
| --- | --- |
| Is an older state drawn over a newer one? | No, not in any order I tried |
| Can an older state stay? | For a short time, in one place (minor 2) |
| Is anything sent that the person did not read? | Yes, in one way: the offer changes while the finger is on the button (major 1) |
| The offer changes between the phone's check and the tap's own call | The server refuses it. It compares the place, time, seats and name of the yes with its own. The hand-over lists this as an open limit; it is not one. By reading |
| Two quick taps on Cancel | One request goes out |
| No line, at the tap or after it | Nothing is sent, the page stays, and a line says so |
| The tap went through, the read after it failed | The page says that it went through. True |

## 4. Findings

### Majors

**1. Major, before the booking switch goes on. An offer that changes under the finger is taken. `main` has it too.**
`apps/mobile/src/features/plan/screens/Booking.tsx:384` and `:385`.
Trigger: press "Take 9:00pm for 2" and hold. A read comes in with 10:00pm. Let go. The phone sends a yes to 10:00pm. "No, find another way" does the same for an offer that was not read. The new guard does not see it, as the page itself has the new offer by then.
Smallest fix, tried: give both buttons a `key` made of the time and the seats. The button is then a new one, and the press ends. Nothing was sent in either case. The time window is short: the page reads every five seconds.

**2. Major by the brief's measure, before the switch. The result says "There's no table yet. Let's re-plan." while our desk has the request. From this work.**
`apps/mobile/src/features/plan/screens/Result.tsx:172`.
Trigger: a request that failed to send and that the desk then took. The booking page says "Our desk has it" and 'Your crew sees "Booking in progress"'. The crew does not see that. Organiser and friend alike, switch on or off. `main` says "Booking in progress." here, which is right. The line came with the first round of this work (`2c0a4747c`), and round 1 did not see it.
Smallest fix, tried: leave `send_failed` out of that line while `booking.handoff?.withDesk`. Both then read "Booking in progress."

**3. Major by the brief's measure, before the switch. The night's card says "Booking request sent. Waiting for the venue." for a table the organiser asks for themselves. `main` has it too.**
`apps/mobile/src/features/plan/booking/words.ts:156` (`ownWaiting`), drawn at `night/screens/Night.tsx:286`.
Trigger: switch on, an own booking by call, by message or as a walk-in, no answer yet. Plansy sent nothing and does not know if anybody did. The booking page says so rightly. With the switch off the card is right.
Smallest fix, tried: always say "Not booked yet. The venue hasn't said yes." One older test has the old words in it (`bookingWords.test.tsx:283`) and changes with it.

### Minors

**1. A saved night card forgets a request that waits for the organiser's OK. From this work. People can see it today.**
`apps/mobile/src/features/night/logic/card.ts:212`.
Trigger: an own booking that needs an OK; the plan is read, the booking is not. The card says "No booking saved on this phone." and offers "Book it". Before, it kept "Not booked yet. It waits for the organiser's OK." The next good read puts it right. It is a minor, as the card says nothing of the venue and the server decides on a second booking.
Smallest fix, tried: let a saved `needs_ok` stand while the plan is `locked`.

**2. After a refused quick re-vote the older state stays for a moment. From this work.**
`screens/Booking.tsx:214`.
Trigger: a table came in, the page has not read it, tap "Quick re-vote". The line says "Read it, then tap again", but the page still shows the old state: 5 seconds with the switch on, 15 with it off. Nothing false is sent. On `main` the vote was opened over the table, which was worse.
Smallest fix, not tried: draw the booking that this check has just read.

**3. Friends read Tilly's words to the organiser. From this work.**
`booking/words.ts:42` and `:50`.
Trigger: a request that waits for the venue. A friend reads "then ask you" and "I'll ask you before doing anything else". Tilly asks the organiser only.
Smallest fix, not tried: "ask the organiser" for a friend.

**4. The server's note tells people to do what they can't. In part from this work; the older note does it too.**
`apps/api/src/modules/bookings/agent/plan-moved.ts:97`, `:99`; passed on at `bookings/handoff.ts:102`.
Trigger: the plan changed while a request is open. A friend reads "Your request to X" and "withdraw the request". With the switch off the organiser reads the same, next to "This one can't be cancelled from your phone."
Smallest fix, not tried: a line without the last sentence for a friend, and for a phone that can't withdraw.

**5. "Deposit: None" for a table of Tilly's, with the switch off. `main` too.**
`screens/Booking.tsx:261`. The phone does not know if there was a deposit. Smallest fix, not tried: leave the row out when the server did not say.

**6. Why a cancel failed is drawn behind the open sheet. `main` too.**
`screens/Booking.tsx:273`.
Trigger: "Cancel booking", then the line drops or the booking changed. The sheet stays open and looks as if nothing happened. The words are on the page behind it, the new ones of this work as well. People can meet it today with an own booking.
Smallest fix, not tried: draw the line in the sheet while it is open.

**7. "The booking was cancelled." for an own request that never got a yes, with the switch off. `main` too.**
`booking/words.ts:151` (`ownCancelled`). With the switch on it says "The request was cancelled." Smallest fix, not tried: choose by `hadTable`.

### Seen, not counted

- `tillyBookings.ts` also puts its reads in order. No test goes red without it, because the live port is always read through `serverBookings.ts`, which has its own order and its own test. No effect on people.
- A plan that is called off: the server takes the open request back in the same step, so the phone does not show "It goes to X as soon as it can" for it.

## 5. The switch

Untouched. No build, app or server setting is in the change. With it off, no part of Tilly's can be started from the phone.

What people can notice with it off:

| What | True? |
| --- | --- |
| After a night with no table the "Booked" step is gone. With a table it comes a moment later | Yes |
| A screen reader says "Booked: not yet, in progress" while a table is asked for | Yes |
| Yes, no, OK or cancel on an own booking does nothing if the booking changed since it was read, and a line says so | Yes |
| A slow or late answer no longer brings back an older booking, plan list, place or result | Yes |
| "That went through, but we can't show it yet." after a tap whose read failed | Yes |
| The form for another try closes when a yes comes in | Yes |
| A quick re-vote is refused when a table came in meanwhile | Yes, but the page is late (minor 2) |
| A saved night card goes once the plan says it has no table | Yes, but not for a request that waits for an OK (minor 1) |
| A table that was booked and then cancelled reads "The booking was cancelled." | Yes. Loose for one that was never booked (minor 7) |
| A request of Tilly's that the server already holds shows its real state, with advice that fits this phone | Yes, but for major 2 and minors 3, 4 and 5 |

## 6. Tests

Tests: pass

| What | Count |
| --- | --- |
| Whole phone app, once, with nothing beside it | `Test Files  197 passed (197)`, `Tests  3335 passed \| 2 skipped (3337)`, `Duration 500.00s` |
| API, on a throw-away database: `pxagent-plan-moved`, `pf25-booking-handoffs` | `Test Files  2 passed (2)`, `Tests  90 passed (90)` |

**New tests red without their change.**

- Phone, the six new and changed files on the start code: `Tests  91 failed | 233 passed (324)`, twice the same. The hand-over says 88 of 323; the difference does not matter.
- API, on the start code: `Tests  2 failed | 50 passed (52)`, as the hand-over says.

One change taken out at a time, all six files run:

| Taken out | Red |
| --- | --- |
| The check that a tap is for what was read, whole | 8 |
| Offer compared / no to a newer offer | 2 / 2 |
| Cancel on a table booked meanwhile / yes, no and OK on a changed booking | 1 / 3 |
| The words told to the venue / the quick re-vote | 1 / 1 |
| Late first read dropped / reads in order | 2 / 1 |
| The place after a tap / a slow answer about another place | 2 / 1 |
| The sent time / the answer buttons when the plan is over | 1 / 1 |
| The saved night card / the result's line on a changed plan | 1 / 1 |
| The "Booked" step / the form that goes when a yes comes in | 4 / 1 |
| The order of reads inside Tilly's own port | 0 (see "Seen, not counted") |

**Older tests: none weaker.** None was taken out. Taps now hand over the booking that was read. Two tests used the state of a cancelled table for a request that was taken back; they now use the right state, with the same words.

**The fixes marked "tried"** were made in a throw-away copy, not on any branch. With all four in, the plan and night tests gave `Tests  1 failed | 873 passed | 2 skipped (876)`. The one red is the older test named in major 3.

## Not checked

- A real phone or a real screen reader. A held press was tried in the web version of the page only.
- The real server and WhatsApp. The rest of the API's tests, and the web tests (no web file changed).
- Types and lint: the hand-over says no errors; not run again.
- The tone of the new words. They are the owner's.
- The website's own booking page, and messages and emails about a booking.

## Rows ready for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxtrue1 check 2, major 1 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/plan/screens/Booking.tsx:384, :385 | BEFORE THE BOOKING SWITCH GOES ON: when the venue's offer changes while the finger is on "Take 9:00pm" or "No", the tap goes to the new offer. Fix (tried): give both buttons a key made of the time and the seats. | major |
| pxtrue1 check 2, major 2 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/plan/screens/Result.tsx:172 | BEFORE THE BOOKING SWITCH GOES ON: the result says "There's no table yet. Let's re-plan." for a failed request that our desk has taken, while the booking page says that the crew sees "Booking in progress". Fix (tried): not while the desk has it. | major |
| pxtrue1 check 2, major 3 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/plan/booking/words.ts:156 | BEFORE THE BOOKING SWITCH GOES ON: the night's card says "Booking request sent. Waiting for the venue." for a table the organiser asks for themselves. Fix (tried): "Not booked yet. The venue hasn't said yes.", and the older test at bookingWords.test.tsx:283 with it. | major |
| pxtrue1 check 2, minor 1 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/night/logic/card.ts:212 | When only the booking can't be read, the saved night card forgets a request that waits for the organiser's OK and says "No booking saved on this phone." Seen with the switch off. Fix (tried): let it stand while the plan is locked. | minor |
| pxtrue1 check 2, minor 2 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/plan/screens/Booking.tsx:214 | After a refused quick re-vote the page shows the older state for 5 to 15 seconds beside "Read it, then tap again". Fix: draw the booking just read. | minor |
| pxtrue1 check 2, minors 3 and 4 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/plan/booking/words.ts:42, :50; apps/api/src/modules/bookings/agent/plan-moved.ts:97, :99 | Friends read words meant for the organiser: "then ask you", "Your request", "withdraw the request". With the switch off the organiser is told to withdraw too, and can't. | minor |
| pxtrue1 check 2, minors 5 and 7 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/plan/screens/Booking.tsx:261; booking/words.ts:151 | Switch off: "Deposit: None" for a table of Tilly's when the phone does not know, and "The booking was cancelled." for an own request that never got a yes. | minor |
| pxtrue1 check 2, minor 6 | `.review/pxtrue1-r2.md`; apps/mobile/src/features/plan/screens/Booking.tsx:273 | Why a cancel failed is drawn behind the open "Cancel the booking?" sheet. Seen with the switch off. Fix: draw it in the sheet. | minor |
