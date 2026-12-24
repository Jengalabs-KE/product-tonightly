# pwalk10, round 1: phone app, plan to decision

Walked commit: `7debf0ce3f` (from `oracle/stack-1224d`)

Blockers: 0, Majors: 10, Minors: 24

Rows walked: 8 of 8

To walk again: 8

The phone app's web build, in a real browser at 393 x 852 with touch. Made-up people only. Every page was seen once in dark theme. Plans and the vote were also seen on a slow connection. Report only: nothing was fixed.

## Every row

The result is the worst fault on the page. The codes point to the faults below. A fault seen on two pages is counted once.

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| 1 `(tabs)/plans` | organiser, friend, signed out | major, AGAIN after pfp5, pxcalledoff | M10, 1, 2 | `pwalk10/m10-no-crew-to-make.jpg` |
| 2 `crew/[crewId]/new-plan` | organiser | major, AGAIN after pfp5, pxclosevote, idecide-app | M6, M7, M8, M10, 3, 4, 5, 6 | `pwalk10/m6-closing-time-past.jpg` |
| 3 `plan/[planId]/index` | organiser, friend, signed out, stranger | major, AGAIN after pfp5, pxanyage, pxvoterules | M1, M3, M9, 2, 7, 8, 9 | `pwalk10/m1-private-needs-lost.jpg`, `pwalk10/m9-not-free-then.jpg` |
| 4 `plan/[planId]/members` | organiser, friend | major, AGAIN after pfp5, pxneworg | M7, 10, 11 | `pwalk10/m7-add-people-refused.jpg` |
| 5 `plan/[planId]/pitch` | organiser, friend | major, AGAIN after pfp5, pxanyage | M8, 12 | `pwalk10/m8-tilly-picks-never.jpg` |
| 6 `plan/[planId]/vote` | organiser, friend | minor, AGAIN after pfp5, pkswipe, pfgapm, pxvoterules | 13, 14, 15, 16, 17, 18 | none |
| 7 `plan/[planId]/result` | organiser, friend | major, AGAIN after pfp5 | M2, M4, M5, 19, 20, 21, 22 | `pwalk10/m4-runner-up-not-shown.jpg`, `pwalk10/m5-called-off-result.jpg` |
| 8 `plan/[planId]/booking` | organiser, friend | major, AGAIN after pfp5, pxagent2 | M2, M3, M4, 23, 24 | `pwalk10/m2-web-booking-not-shown.jpg`, `pwalk10/m3-yes-forgotten.jpg` |

pt4 is in the walked commit. The other tasks named are not. No hand-over was found for pfp5, pxagent2, pxvoterules, pxneworg, pfgapm or idecide-app, so what they fix is not known. If one of them already fixes a fault below, drop it.

Two parts of the main paths could not be done by hand, because the phone has no control for them: remove a person, and hand the plan over (row 4). A plan from a crew (row 2) needed a crew made through the API (M10).

## Majors

Each was seen twice: on two plans, or by two people. Files are under `apps/mobile/src/features/plan/` unless a full path is given.

### M1. Private needs are wiped when the person opens them a second time

- **Does:** opens "Your private needs", picks a budget and "No alcohol tonight", taps Save. Opens it again on the same visit.
- **Sees:** a blank form with "No cap". They add "No rooftops" and tap Save. The budget and "No alcohol tonight" are now gone from the server too. For a second person, a budget of KSh 4,000 went back to the older KSh 2,500.
- **Should see:** what they saved. Adding one thing should keep the rest. These needs decide which places are shown.
- **Way out today:** close and open the app before changing anything.
- **Where:** `screens/PlanHome.tsx:307-316`. The form copies the old answer when it opens and never takes the fresh one.
- **Picture:** `pwalk10/m1-private-needs-lost.jpg`

### M2. A table booked on the web is not shown on the phone, and the phone asks to book it again

- **Does:** the organiser books on the web. Then the organiser and a friend open the plan on the phone. (The booking was made through the API, with the call the web uses.)
- **Sees:** the result says "You're booked. See the booking". The organiser taps it and gets a new, empty booking form with "Message them on WhatsApp". It suggests another time: 8:00pm for a 7:30pm table, 9:30pm for a 9:15pm table. A friend who opens the booking page sees "The organiser books the table. You'll see it here as soon as it's sent."
- **Should see:** the place, the booked time, the head count and who booked it. A second message can mean two tables.
- **Where:** `screens/Booking.tsx:46-47` reads only a list kept on this phone (`data/bookingPort.tsx:21`). It never asks the server (`packages/contracts/src/bookings.ts:239`), which the web does.
- **Picture:** `pwalk10/m2-web-booking-not-shown.jpg` (two plans)

### M3. "They said yes" on the phone is forgotten when the app closes

- **Does:** the organiser messages the place, taps "They said yes", then closes and opens the app. Seen on three plans.
- **Sees:** "Book it myself" again, as if nothing was booked. The plan never becomes "Booked". Friends never see the table. The page does say "only on this phone, until you close the app", but the plan needs it on the night.
- **Also:** the call-off question says "A table you saved is cancelled, and we give you the words for the venue." For a table saved on the phone, no words appear. The place still expects the group. For a table saved on the web, the words did appear.
- **Should see:** the yes kept on the server and shown to everyone, as on the web.
- **Where:** `data/booking.ts:100`, `data/bookingPort.tsx:21`. The promise is at `screens/PlanHome.tsx:199`.
- **Picture:** `pwalk10/m3-yes-forgotten.jpg`

### M4. The first place says no, the runner-up is booked, and the plan still names the first place

- **Does:** the organiser taps "They said no", picks the runner-up, messages it and taps "They said yes". Seen on two plans.
- **Sees:** the booking page names the new place. The result page still says "It's on." with the place that refused, and "You're booked." under it. Friends see the place that refused, with no word of a change.
- **Should see:** the new place for everyone, and friends told. As it is, friends go to the wrong place.
- **Where:** `screens/Booking.tsx` books another place but never changes the plan's winner. `screens/Result.tsx:105` always shows the old one.
- **Picture:** `pwalk10/m4-runner-up-not-shown.jpg`

### M5. The result page of a called-off plan says "No winner yet" and offers to open it again

- **Does:** opens the result page of a plan that was called off. A friend already had it open on one plan. A friend and the organiser opened it on two others.
- **Sees:** "The Huddle closed. No winner yet. Nothing could win this time. The organiser can open the plan again." The organiser gets the button "Open the plan again". It fails with "Only a decided Plan can be opened again."
- **Should see:** "Called off", as the plan's own page says it, and no button that cannot work.
- **Where:** `screens/Result.tsx:58-59` and `:219`. There is no case for a called-off plan. pxcalledoff changes only a phone test, not this page.
- **Picture:** `pwalk10/m5-called-off-result.jpg`

### M6. For tonight, the suggested closing time is already past from about 5:20pm

- **Does:** after about 5:20pm, opens New plan for tonight. (The browser's clock was moved to 18:00, 18:10, 18:45, 19:30, 20:30, 21:45 and 23:00.) At 18:10 the time is 7:30pm.
- **Sees:** "Huddle closes 5:30pm", marked "Suggested". "Next: invite" is grey. The reason, "That's too soon for votes", is half hidden under the bottom bar.
- **Should see:** a closing time that is still to come. "What are we doing tonight?" is asked in the evening, so this is the usual case.
- **Way out today:** scroll, then pick "In 1 hour" or "1 hour before".
- **Where:** `logic/rules.ts:53-57` takes two hours before the start, with no check that this is still ahead. Used at `screens/NewPlan.tsx:189`.
- **Picture:** `pwalk10/m6-closing-time-past.jpg`

### M7. The app offers people from recent plans, then always refuses them

- **Does (members page):** "Add from crews and recent plans", picks a person marked "A recent plan", taps "Add 1". Two organisers, two plans.
- **Sees:** nothing seems to happen. The reason, "You can invite only people you know on Plansy.", is drawn on the page behind the sheet.
- **Does (New plan):** picks the same person under "Recent people".
- **Sees:** the page still says "Just you for now". "Next: invite" is then refused with the same words, and no plan is made.
- **Should see:** the person added. If the rule is right, they should not be offered.
- **Where:** `data/people.ts:19` offers people who shared a plan. The server takes only people who share a crew or follow each other (`apps/api/src/modules/plans/routes.ts:106`). The hidden error: `screens/Members.tsx:129` and `:236`.
- **Picture:** `pwalk10/m7-add-people-refused.jpg`

### M8. Tilly's picks are promised and never come

- **Does:** starts a plan with "Tilly adds picks. Up to 3, from your crew's taste", which is on by default. The group agrees the time. Two plans. The second was left for 35 seconds with the job worker running.
- **Sees:** "Tilly adds up to 3 picks that fit everyone, once the time is set." It stays there after the time is set. No pick comes.
- **Should see:** the picks, or no promise. The web turns this off.
- **Where:** `screens/NewPlan.tsx:380`, `screens/Pitch.tsx:164`. The server route `tillyPicks` (`apps/api/src/modules/ask/routes.ts:115`) is called by no app and no job.
- **Picture:** `pwalk10/m8-tilly-picks-never.jpg`

### M9. People who have not answered are shown as "not free then"

- **Does:** the organiser opens a plan where one of three, then two of three, have answered about the time.
- **Sees:** "Most of you are free 7:30 – 10pm. 1 free · 2 not free then", and later "2 free · 1 not free then". Nobody had said no. With one answer of three, "most of you" is wrong too.
- **Should see:** "1 free · 2 haven't answered". The organiser may move the time, or go on without a friend, for no reason.
- **Where:** `screens/PlanHome.tsx:274`. `logic/availability.ts:27` counts everyone who has not answered as missing.
- **Picture:** `pwalk10/m9-not-free-then.jpg`

### M10. The app says to save a group as a crew, and there is no way to do it

- **Does:** opens the Crews tab, or "Change" on New plan.
- **Sees:** "Start a plan with a few friends and save them as a crew later." and "You can save this group as a crew later." No page of the phone or the web makes a crew, and nothing appears after a plan. Two people looked.
- **Should see:** a way to save the group, or no promise. As it is, nobody can start a plan from a crew.
- **Where:** `screens/Plans.tsx:184`, `screens/NewPlan.tsx:398`. The server has `POST /crews`; no app calls it.
- **Picture:** `pwalk10/m10-no-crew-to-make.jpg`

## Minors

| # | Page | What a person sees, and what they should see |
| --- | --- | --- |
| 1 | Plans | The people count leaves out guests: "2 people" where the plan says 3 in. `screens/Plans.tsx:36` |
| 2 | Plans, plan link | Signed out, open a plan link, sign in: they land on Today, not on the plan. |
| 3 | New plan | Closing it half-way drops everything with no question. |
| 4 | New plan | Left open for hours, it keeps the old days and says "The time window is already over." until it is opened again. |
| 5 | New plan | A plan made in the night suggests that voting closes at about 5:30am, when friends are asleep. |
| 6 | New plan | The time slider cannot be reached with the keyboard, so the time cannot be changed that way. Also, a crew of one says "1 people". `packages/ui-native/src/components/TimeRangeSlider.tsx:84` |
| 7 | Plan page | Offline, a plan never opened before says "Your vote is saved and will send when you're back online", though no vote was made. Back online it says "Something went wrong" for up to 15 seconds, then recovers. |
| 8 | Plan page | A wrong address says "Something went wrong. Try again". It should say the plan isn't open to them. |
| 9 | Plan page | The faces under "Who's coming" include a person who is out. |
| 10 | Members | "They tap Plan, then Join with a code." The tab is called "Plans". `screens/Members.tsx:213` |
| 11 | Members | The organiser cannot remove a person, or say no to someone who is waiting. The only button for a person waiting lets them in. |
| 12 | Pitch | A place shut at that time says "closed at the plan's time" but not that it cannot win. It can still be added, and people vote for it. |
| 13 | Vote | After voting it still says "You see the totals once you've voted." |
| 14 | Vote | "Waiting for the rest to vote" is shown to a person who has not voted. After the last vote it stays for up to 15 seconds. |
| 15 | Vote | When all have voted, friends are not told that the organiser must now confirm. New plan told the organiser "It decides when all have voted". |
| 16 | Vote | All pass: nothing says so until "Lock it now" is tapped. That button's question said the votes would decide. Then it says to add a place with "Pitch a spot", and there is no such button on the page. |
| 17 | Vote, "Simply decide" | Maybe and Pass are shown, then refused in red: "In Simple mode you pick the place that works for you." |
| 18 | Vote, "Simply decide" | "Not this one" also clears the votes for that place. Until all have voted, the page does not say that a suggestion will come. |
| 19 | Result | "Opening hours not confirmed" was shown at the vote. It is gone from the winner. |
| 20 | Result | A shut place with as many votes does not win, and nothing says why. |
| 21 | Result | No address, no directions and no link to the place. The web has them. |
| 22 | Result | Opened while the first vote is still running, it says "Voting is open again. The crew is voting again." It was never closed. |
| 23 | Booking | The first time offered is 8:00pm for a plan that starts at 7:30pm. |
| 24 | Booking | For a place that has since closed, the result page warns. The booking page still offers the message, with no warning. |

Seen but not counted, because a missing task covers the page:

- An organiser who taps "Can't make it" stays the organiser. Nobody is told who runs the plan now (pxneworg).
- On the swipe cards the buttons are below the fold, and their labels do not line up (pkswipe).

## What was right

- **Plans:** each plan once, with the right stage. The empty page, a wrong code, joining by code, and offline all read well. A plan made signed out was kept on the phone, and moved into the new account ("Moved · 1 plan").
- **New plan:** the main path. A start too soon is refused in plain words. From a crew, the other member was in the plan at once.
- **Plan page:** answers, confirming a time, chat both ways, call off, Undo, bring back. Offline, a chat message keeps its text. Private needs never showed to anyone else. A stranger and a signed-out person saw nothing of the plan.
- **Members:** guests are counted and named "guest, no app". Contacts refused: "Your phone didn't allow contacts. You can still share the link on WhatsApp."
- **Pitch:** search, nothing found, the limit, and the same place ("Pitched"). "Doesn't fit everyone's needs" names nobody.
- **Vote:** changing a vote and taking it back. Two votes made offline were kept and sent once each. A tie is settled with a reason. A shut place with the most votes did not win. No "0 In" while loading, also with every answer 4 seconds late.
- **Result:** winner, reason, runners-up. Friends' open pages moved to it without a reload. A re-vote says "Back to the Huddle". A place that closed later is flagged.
- **Booking:** the head count includes guests. "They said no" gives clear next steps. If a guest joins later, it warns that the table is too small.
- **Dark theme:** all eight pages were readable.
- **Slow connection:** a spinner, then the page. No wrong numbers.

## Only a real phone can prove

| Page | What |
| --- | --- |
| 1 Plans | a push opening the right plan; the plan kept after the app is killed |
| 2 New plan | dragging the time slider with a finger; haptics; the keyboard over the fields |
| 3 Plan page | a plan link opening the app; push for chat, call-off and time changes |
| 4 Members | the contacts question and a real match; "Matching friends from contacts opens soon" (seen only in the code, `screens/Members.tsx:265`); the share sheet; WhatsApp |
| 5 Pitch | places near the person, by location; the keyboard over the results |
| 6 Vote | swiping by finger; haptics; votes kept in flight mode after the app is killed |
| 7 Result | the push "It's on"; the animation; the share sheet |
| 8 Booking | WhatsApp and the call opening; coming back to "Did they say yes?" |

## Limits of this walk

- Not walked: the "Another time" answer from a place. The phone has only yes and no.
- Not walked: the seat limit, "Hide votes until the vote closes", and "Join and add places first" for an hour. The time was spent on the listed paths.
- Offline, a page not opened before crashed in the browser. That comes from the web build loading pages in pieces. It is not counted as a phone fault.
- Pages refreshed every 15 seconds. The live channel was not running.
- Not done: setting pt4's friends' test switch. So its words for a real venue were not seen on the phone.
- API or database used only for these: a second sign-in, some plans and votes, the web booking, a crew, and closing a place.
