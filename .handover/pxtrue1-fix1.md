# pxtrue1-fix1

Status: finished
Model and effort: opus, medium
Start: `3007f0d4a` (`origin/claude/terms-conditions-ui-tx4ohd`). Repair of `.review/pxtrue1-r1.md`. The booking switch is off and was not touched.

## What a person notices

- The night's card says where a booking request really is. "Sent" shows only when it went out.
- A tap counts only for what was on the page. If the offer, the table or the request is another one now, nothing is sent, a line says why, and the page shows the newest.
- An older answer no longer comes back over a newer one.
- After a night without a table, the plan's page no longer says "Booked".

## The places, and what each does now

Paths are under `apps/mobile/src/features/`. "Mended" means this work changed it.

### 1. Places that show a booking or a plan's progress

| Place | What it does |
| --- | --- |
| `night/screens/Night.tsx:286` | Mended (major 1). Tilly's request: `nightWords` by the exact state. The organiser's own: `ownWaiting` |
| `night/logic/card.ts:144, 159, 162` | Mended. The card carries the exact state, the desk, the changed plan and the taken offer. A request for a place the plan left does not move the night there |
| `night/logic/card.ts:212` | Mended. A saved request or table goes once the plan, read just now, has none |
| `night/screens/Night.tsx:98, 255`; `night/logic/calendar.ts:43`; `night/logic/homeSafe.ts:93` | Right. "Booked", "Table for", the calendar entry and the home-safe message only with a confirmed table |
| `plan/screens/PlanHome.tsx:61, 146`; `plan/logic/rules.ts:116` | Mended (major 4). The step "Booked" after the night only when the booking says there was a table |
| `plan/ui/parts.tsx:103` | Mended. A screen reader heard "Booked: now" while a table was only asked for. It hears "Booked: not yet, in progress" |
| `plan/screens/PlanHome.tsx:130, 175` | Right. The button and "It's back on" follow the plan's own status and the server's answer |
| `plan/screens/Booking.tsx:81, 88` | Mended (minor 6). The form shows only while the booking has ended |
| `plan/screens/Booking.tsx:249-253` (booked), `:307` (own, waiting), `:358` (steps) | Booked and own were right. The steps are mended (minors 1 to 3) |
| `plan/screens/Booking.tsx:384` (other time) | Mended. The button names the seats when they differ, and the day when it is another day |
| `plan/screens/Booking.tsx:407-417` (ended, or no reply) | Mended (minors 3 and 5) |
| `plan/screens/Booking.tsx:457` (who has it now) | Mended. A later note was hidden once an earlier one was told |
| `plan/screens/Result.tsx:171` | Mended. A request the plan moved on from is not "in progress" |
| `plan/screens/Plans.tsx:29`; `tonight/TonightScreen.tsx:122` | Right. They follow the plan's own status |
| `activity/index.tsx`, notices | Right. The server's own words |
| Spoken lines: `Booking.tsx:113, 202`; `booking/useBookingForm.ts:130`; `booking/PlanForm.tsx:188`; `booking/Sheet.tsx:238` | Right. "You're booked." only after the server says so. The others say what the tap is doing. "Taking 9:00pm" now has the day when it is another day |

### 2. Reads that can come in late

| Read | What it does |
| --- | --- |
| `plan/data/bookingPort.tsx:72` | Mended (major 3). The first read is dropped once a newer one was drawn, also when it failed |
| `plan/data/serverBookings.ts:202, 203` | Mended (major 3). Both taps go through `change` (`:113`), so a read from before the tap is dropped |
| `plan/data/serverBookings.ts:228`; `plan/data/tillyBookings.ts:230` | Mended. Reads are numbered: an older one that lands later is dropped |
| `plan/data/serverBookings.ts:130` | Mended. When the tap went through and the read after it failed, the page said that the tap failed |
| `plan/screens/Booking.tsx:93` | Mended. A late answer about the place before left the page empty |
| `plan/booking/useBookingForm.ts:74` | Mended. The same for whether Tilly may ask a place |
| `plan/screens/Result.tsx` (`tapped`) | Mended. The answer to a tap stayed over every later change |
| `plan/screens/Plans.tsx:84, 156` | Mended. Reads of the list are numbered |
| `plan/data/usePlan.ts:192`; `night/data/useNight.ts:52, 88, 111`; the marks of the night | Right. Numbered or guarded already |
| `plan/screens/PlanHome.tsx` (messages) | No guard. It holds messages, not a booking. Not changed |

### 3. Taps that sent something other than what was read

All go through `mustBeRead` (`plan/data/booking.ts:88`).

| Tap | Before | Now |
| --- | --- | --- |
| Take the other time (`Booking.tsx:208`) | took the newest offer (major 2) | time, seats and day must be those on the button |
| No to the other time, and Cancel request (`:206`) | also refused a newer offer, or cancelled a table confirmed meanwhile | nothing is sent |
| They said yes / no, OK go ahead (`:209, 210`) | counted for whatever booking was the newest | the same booking, time, seats and state |
| Quick re-vote (`:213`) | could end a table that came in meanwhile | only while the booking has ended |
| I've told them (`:472`) | could tick off words nobody had read | only the words that were shown |
| Send request (`tillyBookings.ts:186`) | with two places of one name, the first | refused |
| They said yes / no in the form (`useBookingForm.ts:134, 150`) | sends what the form shows | right, not changed |

## The table of states

The test takes the 27 states from the contract. It runs each as organiser and friend, with the switch on and off (108 runs on the night's card), and as organiser and friend on the booking page (54 runs).

| State | Booking page | Night's card |
| --- | --- | --- |
| draft | the form, no booking | No booking saved on this phone. |
| approved | The request hasn't gone out yet | The booking request hasn't gone out yet. Nothing is booked. |
| sending | Sending the request to X | Sending the booking request. Nothing is booked yet. |
| sent, delivered, read, waiting, followed_up | Request sent on WhatsApp; Waiting for their reply | Booking request sent. Waiting for the venue. |
| clarifying | Checking their answer | The venue's answer wasn't clear, so we asked again. It isn't booked yet. |
| needs_info | They asked something only you can answer (friend: They asked the organiser something) | The venue asked something only you can answer. It isn't booked yet. (friend: The venue asked the organiser something. …) |
| counter_offered | They can do 9:00pm. Take it? | The venue offered another time. It isn't booked yet. |
| counter_offered, taken | Their other time was taken | Their other time was taken. Waiting for the venue to get the yes. It isn't booked yet. |
| deposit_info | They asked for a deposit of … | The venue asked for a deposit. It isn't booked yet. |
| human_review | Our desk has it | Our desk is checking the venue's answer. It isn't booked yet. |
| held | They're holding the table | The venue is holding the table. It isn't booked yet. |
| handed_off (Tilly's) | It isn't booked yet. Plansy doesn't know if they said yes. (friend: The organiser hasn't said if they said yes.) | Not booked yet. |
| handed_off (own) | You asked X. Did they say yes? | Not booked yet. The venue hasn't said yes. (switch on: as before) |
| no_reply | X gave no yes in time. | The venue gave no yes in time. There's no table yet. |
| confirmed, completed | You're booked. | the table and its code |
| declined | X can't take you at 7:30pm. | No booking saved on this phone. |
| expired | Time ran out. There's no table at X. | the same |
| send_failed | Your request didn't reach X. (friend: The request …) | the same |
| withdrawn | The request was cancelled. | the same |
| cancelled_by_user | The booking was cancelled. | the same |
| cancelled_by_venue | X cancelled the table. | the same |
| venue_opted_out | X takes no messages from Plansy. | the same |
| no_show | X says nobody came. | the same |
| released | The table at X was let go. | the same |
| any open one, the plan changed | the server's note, then "Nothing is booked. See the note above." | Nothing is booked. An earlier request is still open. |
| any one with the desk | Our desk has it | Our desk has the booking request. It isn't booked yet. |

## Changed words, for the owner

- The night's card: every line in the last column above, but for "Booking request sent. Waiting for the venue.", "No booking saved on this phone." and the own-booking lines, which are as they were. With the switch on, an own booking that waits for an OK now says "Not booked yet. It waits for the organiser's OK."
- A tap that did nothing:
  - "There's a newer booking on this plan now. Nothing was sent. Read it, then tap again."
  - "This table is booked now. Nothing was cancelled. Read it, then tap again."
  - "Their offer isn't the one you tapped any more. Nothing was sent. Read what they say now, then tap again."
  - "This booking changed while you were reading. Nothing was sent. Read it, then tap again."
- A tap that went through and can't be shown: "That went through, but we can't show it yet. It shows here when we reach Plansy again."
- Handed off: "It isn't booked yet", "Plansy doesn't know if they said yes.", for a friend "The organiser hasn't said if they said yes."
- Can't be cancelled here: "This one can't be cancelled from your phone.", then "Call X to cancel it." only when X has it, or "X hasn't got it yet." when it never went.
- A question from the venue: "Call them." when it can't be cancelled here. Before: "Call them, or cancel the request."
- No reply: "Cancel the request before you ask another place." only with the button. "They may still answer." not beside the server's note.
- With the server's note: no "It goes to X as soon as it can", and no "Your crew sees 'Booking in progress'".
- "The booking was cancelled." for a table that was booked. Before, for Tilly's: "The request was cancelled."
- A friend reads "The request didn't reach X."
- The other time: "Take 9:00pm for 2" when the seats differ. "Take Sat 9 Jan, 12:30am" when the day differs.
- The result, plan changed: "Nothing is booked. An earlier request is still open." Before: "Booking in progress."
- A screen reader on the plan's page: "Booked: not yet, in progress". Before: "Booked: now". After a night without a table the step is gone.
- The server's note (`plan-moved.ts`), words only:
  - never went: "Your request has not gone out". "Your request to X has not gone out, and [your plan's place or time has changed since]. Nothing is booked. If you don't need the table, withdraw the request."
  - on its way: "Your plan changed". "Your request to X may have gone out, but […]. A yes from them books nothing now. If you don't need the table, withdraw the request."

## The website

`apps/web/src/consumer/plan/PlanHeader.tsx:12` draws the same line and also ticks "Booked" for every plan whose night is over. By reading. It is a part of the website's plan page, which is not ours here, so it is a row in `docs/OPEN-ITEMS.md`.

## Tests

| What | Count |
| --- | --- |
| Whole phone app, once, with nothing beside it | `Test Files  197 passed (197)`, `Tests  3335 passed \| 2 skipped (3337)`, 392.69 s |
| The API's booking tests, 10 files, on a throw-away database (`bookings-self`, `bookings-self-checkin`, `bookings-told-time`, `freed-alerts`, `pb5-tilly-booking`, `pf24load-made-up-venues`, `pf25-booking-handoffs`, `ps34-booking-trust`, `pwfix-pause-booking`, `pxagent-plan-moved`) | `Test Files  10 passed (10)`, `Tests  208 passed (208)`, 111.77 s |
| Types: phone (both settings) and API | no errors |
| Lint: phone and API, whole | no errors |

No code changed after these runs. Not run: the web tests (no web file changed) and the rest of the API's.

### New tests red without their change

The new and changed test files on the start code:

- Phone, six files: `Tests  88 failed | 235 passed (323)`. The green ones are older tests, and rows of the state tables that were right before.
- API, one file: `Tests  2 failed | 50 passed (52)`.

One change taken out at a time, only its own tests run:

| Taken out | Red |
| --- | --- |
| The two taps' guard (major 3) | 2 |
| First read dropped / reads in order | 2 / 1 |
| Offer compared (major 2) / no to a newer offer | 2 / 2 |
| Cancel on a table confirmed meanwhile | 1 |
| Yes, no and OK on a changed booking / the words told / re-vote | 3 / 1 / 1 |
| Minor 4: the place after a tap / the sent time / the answer buttons when over | 2 / 1 / 1 |

### Older tests

None is weaker. Taps in `data.test.ts` and `tillyBookings.test.ts` now hand over the booking that was read. Two tests in `bookingWords.test.tsx` used the state of a cancelled table for a request that was taken back. They now use the state of a request taken back, with the same words. The older tests of `bookingStates.test.tsx` stand as they were.

## Done when

- Major 1: closed. The card carries the exact state; 108 runs.
- Major 2: closed. Time, seats and day of the button go to the port. Another offer: nothing is sent, and a line says why.
- Major 3: closed. Both taps go through the guard and a late first read is dropped. Seven more reads mended.
- Major 4: closed. On screen and for a screen reader.
- Minor 1: closed. "Handed off" is in the table, and the tests take the states from the contract.
- Minor 2: closed. No promise beside the note; the note has its own words.
- Minor 3: closed.
- Minor 4: closed. Three tests.
- Minor 5: closed. Four lines.
- Minor 6: closed.
- Minor 7: a row in `docs/OPEN-ITEMS.md`.
- List of places, table, counts and changed words: above.
- Pushed, and no test runs any more: yes.

## Known limits

- Made-up servers and data. Not on a real phone, with a real screen reader or on the real server.
- The check of an offer is on the phone. An offer that changes in the moment between that check and the tap's own call is not seen; only the server could close that.
- On a night that is over, the "Booked" step comes a moment after the page, when the booking was read. If it can't be read, the step stays out.
- With the switch off, the server gives no time for when Tilly's request went, so none is shown.
- "N people are coming now, and the table is for M" also shows while a table is only asked for. As before.
- `STATUS.md` was not changed: it is not one of this piece's files.

## What is left

Rows in `docs/OPEN-ITEMS.md`: minor 7, the WhatsApp service's own build, the website's steps, and the booking sheet that stays open over the result.
