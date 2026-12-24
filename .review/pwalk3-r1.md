# pwalk3, round 1: web, plan to decision, organiser and friend

Walked: `7debf0ce3f0a9b51eb15a460d718582e29dbda85` (`oracle/stack-1224d`)

Blockers: 0, Majors: 4, Minors: 21

Rows walked: 9 of 9

To walk again: 7

Local only, made-up Nairobi and made-up people, 24 Dec 02:16 to 02:33 Nairobi time. 393 px first, then 1440 px, then dark. Slow connection on `/plans` and `/plans/[planId]`. No security or privacy fault found.

## Rows

None of Table B's tasks (pxcalledoff, pxclosevote, pxvoterules, pxrules, pxanyage, pxvenueage, pxneworg) are in this commit. Those rows were walked in full and marked AGAIN. The result in brackets is what the page is today.

### Table A

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| `/plans/[planId]` join by code | second friend | minor | m1 | |
| `/plans/[planId]` chat | organiser, friend | major | M1, m2 to m5 | m1 |

### Table B

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| `/plans` | organiser, friend | AGAIN after pxcalledoff (major) | M3, m1, m6 to m8 | m3 |
| `/plans/new` | organiser | AGAIN after pxclosevote (major) | M2, m9 to m11 | m2 |
| `/plans/[planId]` gathering | organiser, friend | AGAIN after pxvoterules (minor) | m12 to m15 | |
| `/plans/[planId]` voting | organiser, friend | AGAIN after pxrules, pxvoterules, pxanyage, pxvenueage (major) | M4, m15 to m18 | m4 |
| `/plans/[planId]` closed or shut place | organiser | AGAIN after pxvoterules (minor) | m19 | |
| `/plans/[planId]` lock | organiser, friend | AGAIN after pxclosevote, pxvoterules (minor) | m18, m20 | |
| `/plans/[planId]` leave and call off | friend, organiser | AGAIN after pxcalledoff, pxneworg (minor) | m21 | |

## Majors

Each was repeated twice.

### M1. A chat message goes out twice when the answer is lost on the way back

- **Do:** send a message on a poor connection, so that it reaches Plansy but the answer does not come back. Tap "Send" again, as the page asks.
- **See:** "We can't reach Plansy right now. Check your connection and try again." The words stay in the box. After the second tap the message is in the chat twice, for everybody.
- **Should see:** the message once. The second try should be known as the same message.
- **Where:** `apps/web/src/consumer/plan/Chat.tsx:36` sends no id of its own, and `postMessage` in `apps/api/src/modules/chat/routes.ts:33` adds a new line each time.
- **How it was made:** the request went through to the server and its answer was cut in the browser.
- **Why major:** the page says it was not sent, and it was. The harm is small, but the row asks for "not sent twice".
- **Picture:** `pwalk3/m1-chat-twice.png`

### M2. A plan is made twice when the answer is lost on the way back

- **Do:** on `/plans/new`, tap "Start the plan" on a poor connection, as in M1. Tap it again, as the page asks.
- **See:** "We can't reach Plansy right now." After the second tap, `/plans` has two plans with the same name, each with its own link and code.
- **Should see:** one plan.
- **Where:** `createPlan` in `apps/web/src/consumer/plan/NewPlan.tsx`. Same cause as M1: nothing marks the second try as the same one.
- **Why major:** the organiser has two live plans and did not make a second one. Each also counts towards the limit of 10 plans an hour.
- **Picture:** `pwalk3/m2-plan-twice.png`

### M3. `/plans` says "our side" when the person is offline

- **Do:** open Activity, lose the connection, tap Plans.
- **See:** "Something went wrong. That didn't work on our side. Try again in a moment." With the server stopped and the person online, the words are the same.
- **Should see:** "Check your connection" when offline. The plan page already tells the two apart.
- **Where:** `apps/web/src/consumer/plan/PlansList.tsx:89` always uses `kind="broke"`. `PlanHome.tsx:103` shows how to choose. The pxcalledoff branch does not change this line.
- **Limits:** with a list already read, the page keeps it and says "These may be out of date", which is right.
- **Picture:** `pwalk3/m3-offline-our-fault.png`

### M4. Time is up and nothing can win: the page promises a lock that never comes

- **Do:** everybody taps Pass on every place. Let the voting time and the 15 minutes after it run out.
- **See:** the plan stays open. The organiser still reads "Lock it now on the leading place... If you don't, it locks on its own after the voting time ends." Activity says "Lock the pick? Confirm the pick and tell everyone", twice, and there is no pick. The friend sees "Closed" and no word on why nothing happened.
- **Should see:** for both, "No place can win yet", why, and what to do. The organiser gets exactly that line, but only after tapping "Lock it now".
- **Where:** `apps/web/src/consumer/plan/Decided.tsx:85`. `apps/api/src/modules/plans/loop.ts:742` sends the same notice with no pick in it.
- **May be planned already:** pxvoterules may cover this. Its brief and branch are not in the repository, so I could not check. If it does, drop M4.
- **How it was made:** the closing time was moved with SQL.
- **Picture:** `pwalk3/m4-nothing-can-win.png`

## Minors

| No. | Page | What a person sees | What they should see | Where |
| --- | --- | --- | --- | --- |
| m1 | join, `/plans` | After a guest makes an account and joins, the same plan is on `/plans` twice: "Friday supper", and "Opened from a link: Dinner, Friday 7pm" | Once | `KeptPlans.tsx:59` |
| m2 | chat | A pasted message over 2,000 letters is cut without a word. The box is one line, so the cut is not seen | A note, or a count | `Chat.tsx:64` |
| m3 | chat | When the chat cannot load: "No messages yet. Say hi to the crew." | That it could not load | `Chat.tsx:26` |
| m4 | chat | Only the newest 50 messages, with no way to older ones | "Show earlier" | `Chat.tsx:26` |
| m5 | chat | Times have no day: yesterday's 2:43am looks like today's | The day when it changes | `Chat.tsx:56` |
| m6 | `/plans` | "4 people" for a plan whose page says "5 coming". Guests are left out | One number | `apps/api/src/modules/plans/routes.ts:221` |
| m7 | `/plans` | "On now" starts with the plan furthest away. Tonight's is last | The nearest first | `apps/api/src/modules/plans/routes.ts:225` |
| m8 | `/plans`, 393 px | Two tags squeeze the text into a narrow column: "Thu 24 Dec · 1 / person · / You're / organising" | Tags under the text | `plan.css:186` |
| m9 | `/plans/new`, `/plans` | Start at 12:15am with "Tomorrow": the form and the list say "Fri 25 Dec". The plan and the shared message say "Sat 26 Dec · 12:15am". The time is right Nairobi time | One date, or "Friday night, 12:15am" | `NewPlan.tsx:207`, `PlansList.tsx` (row) |
| m10 | `/plans/new` | Left half-way, then Back: the form is empty, with no warning | What was typed | `NewPlan.tsx` |
| m11 | `/plans/new` | A page left open past its start time still makes a plan that began an hour ago. The check uses the time the page was opened, and the server refuses only when the end has passed | "That start time has passed" | `NewPlan.tsx:40`, `routes.ts:51` |
| m12 | gathering | "Time" is ticked as done once a place is added, while the page says "0 of 2 answered the time". May be for pxvoterules | Done when agreed | `PlanHeader.tsx:13` |
| m13 | gathering | Private needs changed but not saved: "Saved. Only you can see it." stays | "Not saved yet" | `PlanSections.tsx`, PrivateNeeds |
| m14 | gathering | The organiser reads "Everyone gets 6". Friends get 1 | "You can add up to 6" | `kit.tsx:295` |
| m15 | gathering, voting | A budget saved after a place was added puts no note on that place. Newer places over the same budget say "doesn't fit everyone's needs". Friends vote for places that cannot win | The same note on all | the note is kept from when the place was added: `apps/api/src/modules/pitches/routes.ts:234` |
| m16 | voting | A vote on a lower row fails: the mark goes back, and the reason is at the top of the card, off the screen | The reason by the row | `Pitches.tsx:154` |
| m17 | voting, lock | Offline on an open plan page: after 17 seconds nothing says that the counts are old | A line, as on `/plans` | `PlanHome.tsx:93` hides the error once the plan has loaded |
| m18 | voting, lock | Between closing and locking the top says "Closed", yet votes are still taken and count. Nothing says how long | "Locks at 7:15pm. You can still change your vote" | `PlanHeader.tsx`, `Decided.tsx` |
| m19 | closed place | A place with unknown hours wins: "It's on" has no word on it. The note is only in the list further down | "Opening hours not confirmed: call first" | `Decided.tsx` |
| m20 | lock | Two tabs lock at once: the second says "This Plan is decided or closed" and keeps "Lock it now" for up to 15 seconds | "It's on" straight away | `Decided.tsx`, `lock()` does not read the plan again on this answer |
| m21 | called off | The steps still say "Now: Vote", and the top "4 coming". The pxcalledoff branch changes the words only, not the steps | No steps | `PlanHeader.tsx:66` |

## What was right

- **Join by code:** a wrong code gets "That code doesn't match an open Plan." Small letters work. Joining again opens the plan and adds nobody. A guest who makes an account is asked "Is that you?". "Yes" keeps their votes and counts them once. "No" adds a second person and keeps the first. With approval on, the friend is told they have asked.
- **Chat:** the other side saw a message within 13 seconds. A double tap and Enter twice sent one. Offline, the words stay in the box and send later. Long words wrap.
- **Gathering:** a private budget and "not tonight" were in nothing the organiser's browser could read. The same place twice: "Someone already pitched that. Vote for it instead." At the limit the button is off and says so.
- **Voting:** a vote made offline was never shown as saved, in the list or in swipe, and was gone after a reload.
- **Closed places:** each says "closed at the plan's time" or "closed for part of the time". The lock names them and why. With the list full it says to take one back first. Moving the time made the place able to win.
- **Lock:** two taps at once gave one winner and one notice. A tie gave one winner and a reason. The timer locked by itself. With the start 12 minutes away it locked as voting closed. The friend saw "It's on" without a reload.
- **Call off:** Undo and "Bring it back" are there. The friend is told both times. A friend who leaves can come back by the code. When the organiser leaves, the plan passes on.
- **All pages:** no sideways scroll at 393 or 1440 px. Dark theme is readable. The keyboard reached every control on the two plan pages tried. No script errors in the console, only the refused requests made on purpose.
- **Slow connection:** a grey outline shows first. `/plans` and a plan were ready after about 13 seconds at 400 kbit/s with an empty cache.

## Not faults, or not proven

- When the organiser leaves, the next one gets no notice. That is pxneworg's to fix, so it is not counted.
- "That code doesn't match an open Plan" for a called-off plan is pxcalledoff's to fix, so it is not counted.
- In Activity, "Someone wants in" stays under "Needs you" after the person was let in. Activity is not one of these pages.
- States made with SQL: closing times moved, one place's hours removed, 60 old chat messages added. One start time in the past was put into the request, to stand for a page left open.
