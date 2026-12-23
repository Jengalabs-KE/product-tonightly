# pwalk4, round 1: web, after the decision (table, the night, the bill)

Walked commit: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (from `oracle/stack-1224a`)

Blockers: 0, Majors: 5, Minors: 20

Rows walked: 7 of 7

To walk again: 3

Real browser, made-up people, 393 px first, then 1440 px. Every page once in dark theme. `/night/[planId]` and `/night/[planId]/square-up` also on a slow connection. Report only: nothing was fixed.

## Every row

The result is the worst fault on the page. The numbers point to the faults below. A fault seen on two pages is counted once.

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| A1 `/night/[planId]/square-up` | person who paid, member, guest | major | M3, 1, 2, 3, 18, 19 | `pwalk4/m3-custom-stuck.jpg` |
| A2 `/plans/[planId]/square-up` | person who paid, member | major | M1, 4 | `pwalk4/m1-notice-wrong-payee.jpg` |
| A3 `/takes/did-you-go` | friend | minor | 5, 6 | none |
| A4 any plan page with a wrong id | friend not in the plan, signed out | minor | 7 | none |
| B5 `/plans/[planId]/booking` | organiser, friend | major, AGAIN after pt4 and pxagent2 | M2, 8, 9, 10, 11, 12 | `pwalk4/m2-booked-830-shown-7pm.jpg` |
| B6 `/plans/[planId]` decided | organiser, friend | major, AGAIN after pt4 | M2, M4, M5, 13 | `pwalk4/m4-booked-no-way-out.jpg`, `pwalk4/m5-closed-place.jpg` |
| B7 `/night/[planId]` | organiser, friend | major, AGAIN after pt4 | M2, M5, 14, 15, 16, 17, 18, 19, 20 | `pwalk4/m2-booked-830-shown-7pm.jpg` |

pt4 and pxagent2 are not on `origin/main` or in the walked commit. pt4's hand-over says it stops the friends' test from reaching a real venue. That would not fix M2, M4 or M5, so they are reported here. No hand-over for pxagent2 was found, so what it fixes is not known.

## Majors

Each was seen on two different plans or by two different people.

### M1. "Your share is ready" opens a blank calculator that gives the wrong sum and can name the wrong person to pay

- **Does:** a friend opens Activity and taps "Your share for Kahawa Kitchen is ready. Pay now or later." They type the bill and tap "Work it out".
- **Sees:** `/plans/<id>/square-up`. Nothing about the split that was already shared. A 10% tip is already chosen.
  - Bill KSh 10,003, four people, no tip. The real part is KSh 2,501. This page says KSh 2,751.
  - On another plan Chebet, a member, paid the bill. The real part was KSh 333, to Chebet. This page said KSh 275 and "Pay Baraka", the organiser, who had paid nothing.
  - After a member deleted their account, this page split the bill by three (KSh 3,335 each). `/night` rightly kept four parts, with "Someone who left".
- **Should see:** their own part, who to pay, and "I've paid": the same as `/night/<id>/square-up`.
- **Where:** `apps/web/src/consumer/activity/model.ts:13` sends the notice here. `apps/web/src/consumer/plan/SquareUp.tsx` never reads the shared split: tip at line 29, "Everyone pays" the organiser at lines 86 and 132.
- **Picture:** `pwalk4/m1-notice-wrong-payee.jpg`

### M2. The place gives another time, and every other page still shows the old one

- **Does:** a plan is for 7pm. The organiser asks for the table, taps "Another time", types 8:30pm and taps "Confirm this time".
- **Sees:** the booking page says 8:30 pm, "Confirmed by you". The plan page says "7pm – 10pm", the night page says "From 7pm" and counts down to 7pm, and the guest's page says 7pm. The friend's Activity has only "It's on: Tomorrow, 7pm". Nobody is told about 8:30pm. The night page also still says "To book from here, message or call the venue yourself", though the table is booked.
- **Should see:** the booked time on every page, and the friends told that it moved.
- **Where:** the answer is saved on the booking only (`apps/api/src/modules/bookings/self/routes.ts:318-334`). The pages read the plan's own time (`night/_night/card.ts:96`, `apps/web/src/consumer/plan/words.ts:39`). The booking words are fixed text at `NightView.tsx:99`.
- **Picture:** `pwalk4/m2-booked-830-shown-7pm.jpg` (booking page, friend's plan page, friend's night page)

### M3. In a custom split, one amount that is too high removes every amount box, so it cannot be put right

- **Does:** on `/night/<id>/square-up`, types a bill of KSh 1,000, picks "Custom" and types 1200 for a friend. Again with KSh 10,003 and 20000.
- **Sees:** "The fixed amounts add up to more than the bill." All the amount boxes are gone and "Share the split" is off. Going to "Even" and back to "Custom" does not bring them back. One extra digit is enough.
- **Should see:** the same message, with the boxes still there.
- **Way out today:** reload and type it all again, or type a bigger bill first.
- **Where:** `night/_night/SquareUpView.tsx:198`. The boxes are drawn only when the sums are right.
- **Picture:** `pwalk4/m3-custom-stuck.jpg`

### M4. Once a table is asked for or booked, a friend cannot say they can't come

- **Does:** a friend who said "I'm in" opens the plan after the organiser has saved the booking.
- **Sees:** no "I'm in / Maybe / Can't make it" and no "Leave this plan". The only button is "Send" in the chat. The organiser loses "Call the plan off" and "Leave this plan" too. A guest with the link still has "I can't make it".
- **Should see:** "Can't make it", as `docs/product/03-feature-catalogue.md` D7 says: "Available at every stage."
- **Why it matters:** the friend still counts as coming, so the table and the bill are for too many.
- **Where:** `apps/web/src/consumer/plan/PlanHeader.tsx:74` and `PlanHome.tsx:201` show them only up to "locked". The API took "out" on a booked plan (tried once, answer 200), so only the page is in the way.
- **Picture:** `pwalk4/m4-booked-no-way-out.jpg`

### M5. The place closes after the decision, and neither the plan nor the night page says so

- **Does:** a plan is decided. The place is then marked closed (done by SQL). Organiser and friend open the plan and the night page.
- **Sees:** "It's on", with a green tick, directions and "Uber to Kahawa Kitchen". Nothing says it is closed. Tried with "closed for now" and "closed for good", on two places. For the organiser, one button changes to "Booked it? Save it here", with no reason. Only the booking page says "We have Olive Pop-up as closed".
- **Should see:** a clear warning on both pages, as there already is for an event that is called off.
- **Where:** `apps/web/src/consumer/plan/Decided.tsx:165` knows the place is shut and uses it only for that button. `night/_night/card.ts` does not carry the place's state.
- **Picture:** `pwalk4/m5-closed-place.jpg`

## Minors

Faults 1, 7 and 8 were the closest to major.

| No. | Page | What a person sees | What they should see |
| --- | --- | --- | --- |
| 1 | A1 | Someone says they paid. The person who paid the bill taps "It hasn't arrived". The payer's page goes back to "You pay Wanjiru" and "Not paid yet", with no reason and no notice. They may pay twice. | "Wanjiru says it hasn't arrived. Check your M-Pesa messages before you send it again." |
| 2 | A1 | Once someone has paid, "Start over" is gone without a word. A wrong bill can then not be put right. | A line that says why, and what to do. |
| 3 | A1 | "Let Someone who left off KSh 2,501?" is hard to read. When all is settled it still says "When someone taps 'I've paid', it shows here." | Plain words for a person who left; no waiting text once done. |
| 4 | A2 | Work out a split, then type a new bill or pick another tip. The old shares stay until "Work it out" is tapped again. | The old shares go, or are worked out again. |
| 5 | A3 | With no connection, "Yes, I went" shows "Glad you went" but nothing is saved. "No" does say it failed. (`DidYouGo.tsx:68`) | The same message for both answers. |
| 6 | A3 | Nothing links to this page. The next-day notice "Rate it in one tap" opens the plan page, which has nothing to rate. The notice was made by SQL with the real words and link. | The notice opens "Did you go?" or the review. |
| 7 | A4 | Someone not in the plan opens `/plans/<id>/booking` or `/plans/<id>/square-up`: "Something went wrong. That didn't work on our side. Try again." It never works. | "We can't find that plan", as on the other three pages. |
| 8 | B5 | A friend who opens the booking page sees the organiser's page: "You ask, from your own phone", with the message and all the buttons. They can message the place, then read "Only the organiser can do that." | A page to read, with no buttons. |
| 9 | B5 | The friend reads "Confirmed by you". They confirmed nothing. | "Confirmed by Gitau". |
| 10 | B5 | After "No", the page starts again as if nobody had asked. The same place is offered, with no word that it said no. | "They said no", with another time or another place. |
| 11 | B5 | A table is booked for 2 and one drops out (done through the API, see M4). The booking page still says 2 people, with no hint. | "1 coming, table for 2: tell them". |
| 12 | B5 | "You already hold 2 tables on other plans. Free one first." The web has no button to free one. | A way to cancel a saved table. |
| 13 | B6 | "Add to calendar" is not on the decided page, only on the night page. Before the night the plan page has no link there; the way is through "Square up". | "Add to calendar" on the decided page. |
| 14 | B7 | "Share my plan" says "with 1 friend" when one friend and one guest are coming. The page itself says 3 going. (`links.ts:114`) | The same count as the page. |
| 15 | B7 | "Message the venue" says "we have a plan with you tonight" when the plan is on another day. (`NightView.tsx:115`) | The real day and time. |
| 16 | B7 | "Everyone pays Baraka", the organiser, also when Chebet paid the bill. (`NightView.tsx:218`) | The person who paid, or "whoever paid the bill". |
| 17 | B7 | At 393 px the words on "Message the venue" and "Send on WhatsApp" run past the edge of the button. | The whole label inside the button. |
| 18 | B7, A1 | A called-off plan: the night page says "Place to be confirmed" and how to book. Square up says it "opens once the plan is on". | Only that the plan was called off. |
| 19 | A1, B7 | The back link ("The night", "The plan") is a button as wide as the page, 1,100 px on a laptop. | A small link, as on the plan pages. |
| 20 | B7 | With no connection at all, opening the night page again gives the browser's own error page. | The saved copy, which does show if the site loads but Plansy's server cannot be reached. |

## What was right

- **A1:** KSh 10,003 by four, one a guest: 2,501 + 2,501 + 2,501 + 2,500. The parts matched the bill for the person who paid, a member and the guest. By item with a service charge and a 10% tip also added up. KSh 1,000.50 becomes 1,001, and the page says it rounds up. The guest could pay in cash and be confirmed. "I've paid" reached the other screen without a reload. A double tap on "Got" did no harm. "Start over" at the moment someone paid was refused in plain words.
- **A1, account deleted:** the part stays in the bill as "Someone who left", and the name is gone from the split and the chat. When the person who paid deletes their account, the page says so and offers a new split.
- **A3:** it asks once. The second visit and a second tab say "Nothing to ask right now." Opening the page counts as asked, so a reload before answering loses the question. The code says this is on purpose, so it is not counted.
- **A4:** 5 pages, 3 kinds of id, signed in as a stranger and signed out. No plan name, place, person, sum or number was in the page or its title. An id of the wrong shape gives a plain "We can't find that page".
- **B5:** the message counts the guest. When the guest dropped out, the page said "Your message said 3, and the table is for 2 now." It says "The organiser asked them. Plansy has not messaged them." Nothing claims that Plansy booked it.
- **B6:** before booking, the count was the same everywhere on the page and on the night page, also after "Can't make it" and "Maybe".
- **B7:** "We're here" is not offered before the night. It reached the other person without a reload. With the page open and the connection gone, address and time stay, and a tap says why it failed. Directions, rides and calendar links carry the right place. The album says "Photos are not switched on here yet."
- **All pages:** no sideways scroll at 393 or 1440 px. Dark theme is readable. On a slow connection a grey outline shows, then "Opening…". No script errors. The Tab key reached the controls on the three pages tried: plan, night and the `/plans` Square up.

## Made by SQL or the API, not by hand

- The night was moved to now, soon, or last night by SQL.
- A place was closed, the album state set and the rating notice made, all by SQL.
- Account deletion was asked for through the API, because the web has no button yet and says so. The 14-day wait was skipped by SQL.
- Losing the connection was done in the browser.

## Not covered

- Real photos in the album: they are switched off here.
- A real phone, and real WhatsApp, maps, rides or calendar. The links were read, not followed.
- The booking agent and the staff desk. Only booking by the organiser was walked.
- A plan for an event, "I decide" plans, and parties.
