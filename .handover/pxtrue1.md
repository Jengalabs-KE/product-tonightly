# pxtrue1: two places that say what is not so

Status: finished

Ran as: opus, effort medium. No helper sessions. Start: origin/main 08a821019.
Branch: the one this session was given. Its name begins with a vendor's name (repo rule 8); it was not mine to change. Rename it when it lands.

## In short

1. **Phone, a booking request that never went out.** The row was still true. A request that was drafted and never sent is now no booking on the phone, with the switch on or off. The form is there again, and nothing says it went.
2. **Website, contacts.** The row was already closed on main: the page says "Finding friends from contacts opens soon.", asks nothing, and an earlier yes can be taken back. No page code changed. Two new tests hold it. No other page of the website asks for contacts.

The booking switch is off and was not touched.

## Also found with the switch on, and repaired

These came out of the table below. Nobody could see them, as the switch is off.

- **The whole booking page was empty after a restart, and for every friend.** Tilly's request was not matched to the plan's place, so the page said "There's nothing to book yet". Now it is matched.
- A request waiting to go out was shown as "Request sent on WhatsApp".
- After "Take 9:00pm" the page said "The request was cancelled." until the venue got the yes.
- A request that failed, ran out of time or was refused by a stop from the venue was shown as "can't take you" or "didn't reply".
- After "no reply" the runner-up had a Book button, which the server refuses while the first request is open. Now "Cancel request" comes first.

## Every state, and what the phone says and offers

"Page" is the plan's booking page, for the organiser. A friend reads the same line and gets no booking button. "Result" is the line on "It's on". "Night" is the night's card. "Re-plan buttons" are: Book the runner-up, Quick re-vote, Contact them myself.

### Tilly's request (only with the switch on)

| On the server | Page says | Page offers | Result | Night |
|---|---|---|---|---|
| draft (never sent) | The form. No line about a request | The form's own buttons | No line, and the book buttons | "No booking saved on this phone." |
| approved (waits to go out) | "The request hasn't gone out yet" | Cancel request | "Booking in progress." | **"Booking request sent." Not so, see "What is left"** |
| sending | "Sending the request to X" | Cancel request | "Booking in progress." | **The same, not so** |
| sent, delivered | "Request sent on WhatsApp", "Waiting for their reply" | Cancel request | "Booking in progress." | "Booking request sent. Waiting for the venue." |
| read, waiting | The same, and "Seen by X" done | Cancel request | the same | the same |
| followed_up | "I sent one reminder." | Cancel request | the same | the same |
| clarifying | "Checking their answer" | Cancel request | the same | the same, loosely so |
| needs_info | "They asked something only you can answer" | Call them (if we have a number), Cancel request | the same | **The venue has answered. Not so** |
| deposit_info | "They asked for a deposit of KES 2,000", pay them yourself | Call them (if we have a number), Cancel request | the same | **The same, not so** |
| counter_offered, open | "They can do 9:00pm. Take it?", with the seats if they differ | Take 9:00pm, No find another way | the same | **The same, not so** |
| counter_offered, taken | "Their other time was taken", not booked yet | Cancel request | the same | the same |
| human_review, or the desk has it | "Our desk has it" | Cancel request, when the server allows it | the same | the same |
| the plan changed after the request | The server's note, "Nothing is booked" | Cancel request | the same | the same |
| held | "They're holding the table", not booked yet | No button. "Call X to cancel it." | the same | the same |
| confirmed | "You're booked.", with the deposit if they asked for one | Cancel booking | "You're booked." | The code |
| completed | "You're booked." | No Cancel: the server refuses it | "You're booked." | "Booked by Tilly on WhatsApp", with the code while we have it |
| declined | "X can't take you at 7:30pm." | Re-plan buttons | "The venue couldn't take it. Let's re-plan." | "No booking saved on this phone." |
| no_reply | "X gave no yes in time." "They may still answer." | Cancel request, Quick re-vote, Contact them myself. Book the runner-up comes after the cancel | "There's no table yet. Let's re-plan." | the same |
| expired (too old) | "Time ran out. There's no table at X." | Re-plan buttons | "There's no table yet. Let's re-plan." | the same |
| send_failed | "Your request didn't reach X." | Re-plan buttons | "There's no table yet. Let's re-plan." | the same |
| venue_opted_out | "X takes no messages from Plansy." | Re-plan buttons | "The venue couldn't take it. Let's re-plan." | the same |
| cancelled_by_venue | "X cancelled the table." | Re-plan buttons | "The venue couldn't take it. Let's re-plan." | the same |
| withdrawn, cancelled_by_user | "The request was cancelled.", then the server's words on whether the venue knows | Re-plan buttons | No line, and the book buttons | the same |
| released | "The table at X was let go." | Re-plan buttons | "There's no table yet. Let's re-plan." | the same |
| no_show | "X says nobody came." | None | No line | the same |
| unknown to this app | The answer is refused whole, so it counts as not read | None, if the plan is booked or booking: "We can't show it right now." | The plan's own line | the saved copy |

### The organiser's own booking (people have this today)

| On the server | Page says | Page offers |
|---|---|---|
| draft, waits for the OK | "This one is outside your limits and waits for your OK." | OK go ahead, Cancel this request |
| handed_off (asked) | "You asked X. Did they say yes?" | They said yes, They said no, Cancel this request |
| counter_offered, waits for the OK | As the draft | As the draft |
| confirmed | "You're booked." | Cancel booking |
| completed | "You're booked." | **Changed:** no Cancel, which the server refused |
| declined, cancelled, withdrawn, expired | As Tilly's lines above, or "The booking was cancelled." | Re-plan buttons |

On a plan that is called off or over, the buttons that the server refuses are gone: the answers, the OK, and the re-plan buttons. With no booking the page says "This plan is called off or over, so there's no table to ask for."

**With the switch off people can notice four things only:** no Cancel on a used table, no dead buttons on a plan that is over, the "called off or over" line, and "Time ran out. There's no table at X." in place of "didn't reply in time" for an own request that was never answered before the plan ended. All are for the organiser's own booking. If "nobody sees any of it" was meant to cover these too, say so and they go behind the switch.

## Changed words, for the owner

All in `apps/mobile/src/features/plan`. Only with the switch on, unless marked.

| Was | Is |
|---|---|
| Request sent on WhatsApp (before it went) | The request hasn't gone out yet. It goes to X as soon as it can. Nothing is booked. |
| Request sent on WhatsApp (while sending) | Sending the request to X |
| Usually 20 min. If they don't reply, I'll ask you before doing anything else. | Usually 20 min. If they don't reply, I send one reminder, then ask you. |
| Waiting for their reply (after the reminder) | The same, with: I sent one reminder. If they don't reply, I'll ask you before doing anything else. |
| Waiting for their reply (unclear answer) | Checking their answer. It wasn't clear, so I asked them to confirm. |
| Waiting for their reply (a question) | They asked something only you can answer. Call them, or cancel the request. For a friend: They asked the organiser something |
| Waiting for their reply (a deposit) | They asked for a deposit of KES 2,000. Plansy never takes the money. Pay them yourself, and only if you want the table. |
| Waiting for their reply (a hold) | They're holding the table. It isn't booked yet. |
| Waiting for their reply (the plan changed) | Nothing is booked. See the note above. |
| The request was cancelled. (other time taken) | Their other time was taken. Waiting for X to get the yes. It isn't booked yet. |
| They can do 9:00pm. Take it? | They can do 9:00pm for 2. Take it? (only when the seats differ) |
| Deposit: None (when they asked for one) | They asked for a deposit of KES 2,000. Pay them yourself. |
| I'll tell X the table isn't needed, and tell your crew. No deposit was paid. | I'll tell X the table isn't needed, or ask you to call them if I can't. Your crew sees it's off. |
| X didn't reply in time. | X gave no yes in time. They may still answer. Cancel the request before you ask another place. |
| X can't take you at 7:30pm. (failed, stopped, cancelled by them, let go, nobody came) | Your request didn't reach X. / X takes no messages from Plansy. / X cancelled the table. / The table at X was let go. / X says nobody came. |
| X didn't reply in time. (too old; also with the switch off) | Time ran out. There's no table at X. |
| The venue couldn't take it. Let's re-plan. (no reply, failed, too old, let go) | There's no table yet. Let's re-plan. |
| (new) | This one can't be cancelled from your phone. Call X to cancel it. |
| (new, also with the switch off) | This plan is called off or over, so there's no table to ask for. |

No word on the website changed.

## Tests

New: `apps/mobile/src/features/plan/__tests__/bookingStates.test.tsx` (36), `contacts-asked.test.ts` (1) and one more in `privacy-soon.test.tsx`, both in the website's privacy parts. No older test was changed.

| What | Count lines |
|---|---|
| Whole website | Test Files 233 passed (233), Tests 3116 passed (3116) |
| Size check | First screens: 67 measured, 0 over 300.0 KB; biggest /plans/<id> at 299.8 KB |
| Whole phone app, first run | Test Files 1 failed, 194 passed (195), Tests 1 failed, 3120 passed, 2 skipped (3123) |
| Whole phone app, second run | Test Files 1 failed, 194 passed (195), Tests 1 failed, 3120 passed, 2 skipped (3123) |
| The file that failed in the first run, alone, 6 times | Tests 62 passed (62), each time |
| The file that failed in the second run, alone, 6 times | Tests 7 passed (7), each time |
| New phone tests | Tests 36 passed (36) |
| Types and lint, phone and website, whole | no errors |

**The phone app had no fully green run.** Each full run had one failure, a different one each time:

- First run: `explore/__tests__/screens.test.tsx`, "keeps the pitch warning private to the pitcher". The website build for the size check ran beside it.
- Second run: `search/__tests__/premium.test.tsx`, "a search that fails drops the old results and says so". Nothing ran beside it.

Each passed in the other full run and 6 times of 6 alone. Both gave up after the usual one-second wait, so it looks like timing on a slow machine, not this change. That was not proven by a full run of the old code. No test was changed for it.

**Red without the change**

- Phone, new tests on the old code: 35 failed, 1 passed. Most fail for one reason there, the empty page. So they ran again on the old code with only that repaired: 31 failed, 5 passed.
- The 5: sent, delivered, waiting and declined were right once the page showed, and are red on the old code as it is. The fifth, "one that waits for the organiser's OK still shows", is green on the old code. It guards the repair from hiding too much.
- Website: with the "opens soon" rule taken out and one more asking file put in, 3 failed, 3 passed.

## Done when

- **Both rows closed with tests:** yes. Both are out of `docs/OPEN-ITEMS.md`.
- **The table is here:** yes. "Each line true" holds for the booking page and the result. It does not hold yet for four lines of the night's card, below.
- **The counts are here:** yes.
- **The page's first load does not grow:** yes, no page code of the website changed, and no page is over the limit. The check prints only the biggest page, so there is no new number for the privacy page.
- **Pushed, no test running:** yes.

## What is left

1. **The night's card, before the booking switch goes on.** `apps/mobile/src/features/night/screens/Night.tsx`, the line in `not-booked`: for any open request of Tilly's it says "Booking request sent. Waiting for the venue." That is not so for approved, sending, needs_info, deposit_info and an open other time. The file is not one of this task's own files, so it was not touched. Fix: use a line from `booking/words.ts` by `booking.on`, and carry `on` in the card. No row was added to OPEN-ITEMS, as only these two rows were mine: please add one (major, before the switch).
2. A test-mode build (never a store build) still shows "Cancel booking" for a table Tilly made on the server, and that tap fails. An older test asks for that button.

## Known limits

- Tried in tests with a made-up server, not on a real phone or the real API. No API or database test ran: nothing there changed.
- The night's card can keep a saved "request sent" from before a withdrawal if the next request is then only drafted. The booking port can't tell "none" from "could not be read".
