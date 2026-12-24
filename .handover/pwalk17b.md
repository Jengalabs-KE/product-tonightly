# pwalk17b: the closing walk of Plansy

Status: finished

**The finish line, "no blocker or serious fault", is NOT met on `1c6f4ed8b` (`origin/main`, 24 December 2026).**

1. **The friends' test: no open blocker, one open major.** Web, `/me/privacy`, Contacts: "Find my friends" takes a yes and does nothing. `docs/OPEN-ITEMS.md` already lists it, but no branch fixes it. It is pwfix1 below, about an hour.
2. **Before the public: pwalk15 B3 (blocker) and M4 (major) are open**, as decided. Their fix, `pwfix-staffadd`, is built and its check says "ready to land". The rest of that list is in `docs/quality/WALK-2026-12.md`.
3. **Eight privacy faults could not be checked**, because their details were held back. See "A private way, please".

Ran as: the model and effort the brief set (effort high). The name is left out, because this file goes into the repository.

Written: `docs/quality/WALK-2026-12.md`, `docs/quality/WALK-FOR-FOUNDER-2026-12.md`, this file. No code was changed.

## Blockers and majors: is the fix on main, and does it work?

| Walk | On main | Walked again today |
| --- | --- | --- |
| 1, 2, 3, 4, 5 | yes | all right |
| 6 | yes | A to I right. J held back |
| 7 | no: parties are off on purpose | closed on web and phone |
| 8 | yes | B, C right. A held back |
| 9, 10, 11 | yes | all right |
| 12 | yes | A to E right. F held back |
| 13 | M1, M2, M4 yes. M3 waits for the owner; its door is shut | M1, M3, M4 right. M2 not walked: nobody can finish a claim |
| 14 | yes | B1, B2, M1 to M5, M7 to M9 right. M6 held back |
| 15 | B1, B2, M1, M2, M3, M5 yes. **B3, M4 no** | B1, M1, M2, M3, M5 right. B3, M4 still there. B2 held back |
| 16 | yes | M1 right. M2, M3 held back |

`docs/OPEN-ITEMS.md` still lists pwalk15 M2 as open. It is fixed: that row can go. The table of fixes comes from the first attempt (`.handover/pwalk17.md` on its own branch), checked again here.

## Tasks named behind "again after"

- **On main (14):** pf20m, pfw5m, pt3, pt4, pvlink, pxanyage, pxcalledoff, pxclosevote, pxneworg, pxnight2, pxrefresh, pxrep2, pxrules, pxterms2.
- **Built, not on main:** pxagent2, pxanyage2, pxvenueage, idecide-app, pkswipe, pktilly.
- **No branch with this name found:** pf20l, pfgapm, pfp5, pfsrcm, pftakem, pm6, pvsrcm, pxdel, pxidec, pxvenue2, pxvoterules.

When one of the missing tasks lands, walk its pages again: Ask on the phone (pktilly), voting on the phone (pkswipe), places and events for people under 18 (pxvenueage, pxanyage2), and "I decide" (idecide-app).

## A private way, please

This repository is public, so these faults carry no details. **Nilay, or the orchestrator: please give a private way to pass on the walkers' notes.** Then one short session can check all eight. pwalk13 N1 has no task yet for the same reason.

| Page | Walk | Severity | |
| --- | --- | --- | --- |
| `/takes/new` | pwalk6 J | major | privacy fault, details held back |
| phone, `needs` | pwalk8 A | major | privacy fault, details held back |
| phone, Settings, delete my account | pwalk12 F | major | privacy fault, details held back |
| `/venues/claim/[id]` | pwalk13 N1 | minor | privacy fault, details held back |
| staff console, `claims` | pwalk14 M6 | major | privacy fault, details held back |
| staff console, `takedowns` | pwalk15 B2 | blocker | privacy fault, details held back |
| website, `/privacy` | pwalk16 M2 | major | privacy fault, details held back |
| website, `/privacy/app` | pwalk16 M3 | major | privacy fault, details held back |

## Tasks for builders

49 tasks, pwfix1 to pwfix49. No task or branch had these ids. Each is meant to be about an hour; the ones with eight or more faults may take longer. No two tasks change the same file, tests included. Where a line says "After", wait for that task.

How the faults were checked: each was looked for in the code on `1c6f4ed8b`. Line numbers are from there. The tests are proposals: nobody has written or run them. "new" means the test file does not exist yet. For any task marked "before the friends' test", if time is short, do the fault its note names first.

### pwfix1: Web, privacy page: contacts open soon

When: before the friends' test. Kind: fix. The one open major a friend can meet. Do this first.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| Nd and p6m8 | Privacy page, major: "Find my friends" turns on, nothing happens | "Opens soon", no yes asked; an earlier yes can still be taken back | apps/web/app/(consumer)/me/privacy/_parts/PrivacyConsents.tsx:73, apps/web/app/(consumer)/me/privacy/_parts/PrivacyConsents.tsx:165 | apps/web/app/(consumer)/me/privacy/_parts/privacy-screen.test.tsx: tap Contacts when off, no question, nothing recorded; when on, turn-off works |
| p6m9 | Privacy page: saved and error notes show at the top, off screen | The note next to the switch | apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx:126 | apps/web/app/(consumer)/me/privacy/_parts/privacy-again.test.tsx: a failed save shows its note inside that card |

### pwfix2: Tilly's words: allergy warning, budget, offers she can't keep

When: before the friends' test. Kind: fix. p2m11 first: it is food safety.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p2m11 | /ask, nut allergy: the warning is cut at the card's edge on a phone and says 'tree_nut'. Food safety: do first | The whole sentence, 'tree nuts' | apps/web/app/(consumer)/ask/AskCard.tsx:17, services/agents/src/finder/router.ts:1153, packages/ui-web/src/styles/kit.css:158 | services/agents/test/finder.test.ts: the warning says tree nuts, no underscore; new apps/web/app/(consumer)/ask/ask-card.test.tsx: the warning may wrap |
| p2m12 and p9m18 | /ask, nothing found: 'Want me to tell you if one shows up?' with no way to say yes | Drop the offer until it exists | services/agents/src/finder/router.ts:1511+1526, services/agents/src/finder/level1.ts:140 | services/agents/test/finder.test.ts: a no-results message has no offer to tell you later |
| p2m14 | /ask, visitor with a typed budget: 'don't fit your needs' | 'over your budget'; needs only when some are saved or typed | services/agents/src/finder/router.ts:456+780 | services/agents/test/finder.test.ts: with only a budget, the left-out line names the budget |
| p9m17 | ask: after an answer, "something cheaper" forgets the area and kind; only the exact word "Cheaper" keeps them | the same search, cheaper | services/agents/src/finder/router.ts:1418-1428 | services/agents/test/finder.test.ts: "something cheaper" after an answer keeps area and kind and lowers the budget |

### pwfix3: Web, Takes: "Glad you went" when nothing was saved

When: before the friends' test. Kind: fix. p4m5 first: the page says something happened that did not.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p4m5 | Did you go: offline "Yes, I went" says "Glad you went", nothing saved | The same "couldn't save" message as No | apps/web/app/(consumer)/takes/_components/DidYouGo.tsx:68 | apps/web/app/(consumer)/takes/_tests/takes.test.tsx: nightWent fails on Yes, error shows and not "Glad you went" |
| p6m10 | Takes: failed reaction's message is at the end of the list | The message on that Take | apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:145 | apps/web/app/(consumer)/takes/_tests/feed.test.tsx: failed reaction, message is inside that row |
| p6m11 | New Take: stars show no keyboard focus | A clear ring on the star | apps/web/app/(consumer)/takes/_components/Composer.tsx:437 | apps/web/app/(consumer)/takes/_tests/compose.test.tsx: star buttons are not see-through and carry the focus class |
| p6m12 | New Take: a file that is not a photo says only "Some photos didn't upload" | "That file isn't a photo." | apps/web/app/(consumer)/takes/_components/Composer.tsx:132, apps/web/app/(consumer)/takes/_components/Composer.tsx:375 | apps/web/app/(consumer)/takes/_tests/compose.test.tsx: pick a text file, those words show |
| Nh | /takes/[id]: "Juma wrote a Take on 24 Dec" and stars, but not which place | the place's name, with a link to its page | apps/web/app/(consumer)/takes/_components/TakeArticle.tsx:17 | apps/web/app/(consumer)/takes/_tests/feed.test.tsx: the Take page names its place |

### pwfix4: Guest page 1: words after the vote and after the night

When: before the friends' test. Kind: fix. Nb first. After pwfix5.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| Nb (page half) | Guest page, time is up and no winner: "Your votes save as you go", "Picks close" in the past | "Voting time is up, no place can win yet" | apps/web/app/(guest)/_components/guest/GuestApp.tsx:280, apps/web/app/(guest)/_lib/guest/present.ts:37 | apps/web/app/(guest)/_tests/flow.test.ts: past the closing time there is no "Picks close" |
| p5m9 | After the night: "Who's coming" and "Message … if your plans change" | "Who came", no line about changes | apps/web/app/(guest)/_components/guest/GuestApp.tsx:402, apps/web/app/(guest)/_components/guest/Parts.tsx:197 | apps/web/app/(guest)/_tests/flow.test.ts: a happened card has neither text |
| p5m11 | Full vote: "Your vote didn't save" is below all places | The message next to that place | apps/web/app/(guest)/_components/guest/GuestApp.tsx:314, apps/web/app/(guest)/_components/guest/Parts.tsx:104 | apps/web/app/(guest)/_tests/guest-taps.test.ts: failed vote's message is inside that place's row |
| p5m3 | Guest page: a friend already on the plan is asked "Are you coming?" | "You're on this plan", with a link to it | apps/web/app/(guest)/_components/guest/GuestApp.tsx:220 | apps/web/app/(guest)/_tests/guest-signed-in-page.test.tsx: signed in and on the plan shows the link, not the question |
| p5m6 | Guest page: bill is last; boxes and buttons touch | Bill higher up, with gaps | apps/web/app/(guest)/_components/guest/GuestApp.tsx:416, apps/web/app/(guest)/_components/guest/SquareUp.tsx:88 | apps/web/app/(guest)/_tests/guest-square-up.test.ts: the bill comes before the extras |
| p5m5 | Guest Square up: no copy buttons | Copy number and Copy amount, as members have | apps/web/app/(guest)/_components/guest/SquareUp.tsx:79 | apps/web/app/(guest)/_tests/guest-square-up.test.ts: owed share draws both buttons |
| p5m15 | Guest page: "Get the app" opens the web home; no app yet | "Plan your own night" until an app link is set | apps/web/app/(guest)/_components/guest/Parts.tsx:217 | apps/web/app/(guest)/_tests/screen-claims.test.ts: no app link set, no "Get the app" |

### pwfix5: Guest page 2: plan name, address, slow line

When: before the friends' test. Kind: fix. Has the server half of Nb. Land it before pwfix4.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| Nb (server half) | Guest page, time is up and no winner: "Your votes save as you go", "Picks close" in the past | "Voting time is up, no place can win yet" | apps/api/src/modules/guests/routes.ts:318 | apps/api/test/guests/guest-routes.test.ts: a plan past its closing time with no winner tells the guest page so |
| p5m1 | Guest page: "Dinner, Friday 7pm", not the plan's name | The plan's own name | apps/api/src/modules/guests/routes.ts:204, apps/api/src/modules/guests/routes.ts:313 | apps/api/test/guests/guest-routes.test.ts: card title is the plan's title when set |
| p5m14 | Guest, "I decide" that is on: no address or directions | Address and directions for a guest who said yes | apps/api/src/modules/guests/routes.ts:322, apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:84 | apps/web/app/(guest)/_tests/i-decide.test.tsx: phase on and state in shows both; not for others |
| p5m13 | Slow line: buttons show early, taps are lost until the page is ready | Buttons look not ready, or the tap is kept | apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:107 | apps/web/app/(guest)/_tests/guest-loading.test.ts: the first server page marks the buttons not ready |

### pwfix6: Guest page 3: wrong links, album, narrow phones

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p5m2 | Guest page signed in: "Is that you?" buttons are wider than a phone | Buttons under each other, all on screen | apps/web/app/(guest)/_styles/guest-v2.css:163, apps/web/app/(guest)/_components/guest/AsSelf.tsx:82 | new tests/journey/guest-width.journey.ts: at 360 px the page does not scroll sideways |
| p5m7 | Album: Tab skips "Add a photo" | Reachable by Tab, with a focus ring | apps/web/app/(guest)/_components/guest/Album.tsx:98 | apps/web/app/(guest)/_tests/album.test.ts: file input is hidden from view, not display none |
| p5m8 | Album: after a reload "Report this photo" is back | It remembers the report | apps/web/app/(guest)/_components/guest/Album.tsx:128 | apps/web/app/(guest)/_tests/album.test.ts: a reported photo stays reported after a new load |
| p5m12 | Wrong or switched-off code: "This link has expired." | "This link doesn't work. Check it, or ask for a new one", the same for all codes | apps/web/app/(guest)/_components/guest/Message.tsx:12, apps/web/app/(guest)/_components/LinkGone.tsx:19 | apps/web/app/(guest)/_tests/expired-link-page.test.ts: new words, equal for unknown and ended codes |

### pwfix7: Square up, web and phone: "It hasn't arrived" says why

When: before the friends' test. Kind: fix. p4m1 and p11m4 first: a friend may pay twice.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p4m1 | Square up: after "It hasn't arrived" the payer only sees "You pay …" again | A line: it hasn't arrived, check M-Pesa before sending again | apps/web/app/(consumer)/night/_night/SquareUpView.tsx:490, apps/api/src/modules/squareup/routes.ts:309 | apps/web/app/(consumer)/night/_tests/squareup.test.tsx: payer view of a refused share says so |
| p11m4 | Square up: after "It hasn't arrived" the friend sees "You pay …" again, no reason | "<name> says it hasn't arrived. Check your M-Pesa message" | apps/mobile/src/features/night/screens/SquareUp.tsx:687, apps/api/src/modules/squareup/routes.ts:309 | new apps/mobile/src/features/night/__tests__/squareUpWords.test.tsx: the payer sees the reason after "It hasn't arrived" |
| p4m2 | Square up: "Start over" vanishes once someone paid | A line saying why, and what to do | apps/web/app/(consumer)/night/_night/SquareUpView.tsx:386 | apps/web/app/(consumer)/night/_tests/squareup.test.tsx: with one share paid, the reason shows |
| p4m3 | Square up: "Let Someone who left off KSh…?"; waiting text stays when settled | Clear words for a person who left; no waiting text when settled | apps/web/app/(consumer)/night/_night/SquareUpView.tsx:373, apps/web/app/(consumer)/night/_night/SquareUpView.tsx:342 | apps/web/app/(consumer)/night/_tests/squareup.test.tsx: settled view has no ticks-note; new question words |
| p5m10 | Payer's Square up after a guest deleted their data: "split evenly by 3", shares don't add up | A line that a part is missing | apps/web/app/(consumer)/night/_night/SquareUpView.tsx:312 | apps/web/app/(consumer)/night/_tests/square-up-left-out.test.tsx: shares below the bill show the missing sum |
| p4m18 (Square up part) | Called-off plan: night says "Place to be confirmed"; Square up "opens once the plan is on" (booking help is gone) | Only that it was called off | apps/web/app/(consumer)/night/_night/SquareUpPage.tsx:77 | apps/web/app/(consumer)/night/_tests/squareup.test.tsx: a called-off plan does not say "opens once the plan is on" |
| p11m5 | Square up, all settled: still "Tap their name once the money is in" | line gone when settled | apps/mobile/src/features/night/screens/SquareUp.tsx:525 | new apps/mobile/src/features/night/__tests__/squareUpWords.test.tsx: a settled bill has no waiting line |

### pwfix8: Web, the night page

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| Na | Night page: "Starts in 2 days" for tomorrow evening (39 hours rounds up) | "Starts tomorrow", counted by calendar day | apps/web/app/(consumer)/night/_night/card.ts:220 | apps/web/app/(consumer)/night/_tests/night.test.tsx: 39 hours ahead, next day, says tomorrow |
| p4m14 | Night page: "Share my plan" leaves out guests ("with 2 friends", 4 going) | The same count as the page | apps/web/app/(consumer)/night/_night/links.ts:114 | apps/web/app/(consumer)/night/_tests/night.test.tsx: message counts guests in card.coming |
| p4m15 | Night page: venue message says "tonight" on any day | The plan's day and time | apps/web/app/(consumer)/night/_night/NightView.tsx:131 | apps/web/app/(consumer)/night/_tests/night.test.tsx: plan three days ahead, link text has the day, not "tonight" |
| p4m16 | Night page: "Everyone pays <organiser>" when someone else paid | "Everyone pays whoever paid the bill" | apps/web/app/(consumer)/night/_night/NightView.tsx:234 | apps/web/app/(consumer)/night/_tests/night.test.tsx: the line names no organiser |
| p4m17 | Night page at 393 px: words run past "Message the venue" and "Send on WhatsApp" | Whole words inside the button | apps/web/app/(consumer)/night/_night/night.css:10 | tests/journey/groups.journey.ts: at 393 px no button in .nt-actions is wider inside than out |
| p4m18 (night page part) | Called-off plan: night says "Place to be confirmed"; Square up "opens once the plan is on" (booking help is gone) | Only that it was called off | apps/web/app/(consumer)/night/_night/NightView.tsx:95 | apps/web/app/(consumer)/night/_tests/night.test.tsx: a called-off plan does not say "Place to be confirmed" |
| p4m19 | Night and Square up: the back link is as wide as the page | A small link at the left | apps/web/app/(consumer)/night/_night/night.css:3 | tests/journey/groups.journey.ts: back link is under 200 px wide on a laptop |

### pwfix9: Web, booking page: what a friend sees, and after a no

When: before the friends' test. Kind: fix. p4m9 first: a friend reads "Confirmed by you", and they confirmed nothing.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p4m7 | Booking page, not in the plan: "Something went wrong", Try again (Square up is right now) | "We can't find that plan" | apps/web/src/consumer/plan/SelfBooking.tsx:171 | apps/web/src/consumer/plan/_tests/self-booking-taps.test.tsx: getPlan answers 404, those words show, no Try again |
| p4m8 | Booking page: a friend sees the organiser's message and buttons | A page to read, no buttons | apps/web/src/consumer/plan/SelfBooking.tsx:282 | apps/web/src/consumer/plan/_tests/self-booking.test.tsx: myRole member draws no buttons or message |
| p4m9 | Booking page: a friend reads "Confirmed by you" | "Confirmed by <organiser>" | apps/api/src/modules/bookings/self/routes.ts:73, apps/web/src/consumer/plan/SelfBooking.tsx:342 | apps/api/test/contract/bookings-self.test.ts: the label a member gets is not "by you" |
| p4m10 | Booking page: after No it starts again with no word | "They said no", with another time or place | apps/web/src/consumer/plan/SelfBooking.tsx:282 | apps/web/src/consumer/plan/_tests/self-booking.test.tsx: last booking declined, the page says they said no |
| p4m12 | Booking page: "You already hold 2 tables… Free one first", no way to free one (the server has a cancel route) | A button to cancel a saved table | apps/web/src/consumer/plan/SelfBooking.tsx:286, apps/web/src/consumer/plan/selfBookingCalls.ts:9 | apps/web/src/consumer/plan/_tests/self-booking-taps.test.tsx: a saved booking has Cancel and it calls the route |

### pwfix10: Web, plan page: steps, closing and the winner

When: before the public. Kind: fix. Look whether pxvoterules is still planned: it may change p3m12 and p3m18.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p3m12 | Plan, answering: 'Time' is ticked once a place is added, beside '0 of 2 answered the time' | Ticked only when the time is agreed | apps/web/src/consumer/plan/PlanHeader.tsx:17 | apps/web/src/consumer/plan/_tests/coming.test.tsx: a plan with a place and no agreed time does not say Done: Time |
| p3m14 | Plan: the organiser reads 'Everyone gets 6'; friends get 1 | 'You can add up to 6' | apps/web/src/consumer/plan/kit.tsx:295, apps/web/src/consumer/plan/Pitches.tsx:148 | apps/web/src/consumer/plan/_tests/simple-pick.test.tsx: the counter never says Everyone gets |
| p3m16 | Plan, voting: when a vote on a low row fails, the reason is off screen at the top | The reason by that row | apps/web/src/consumer/plan/Pitches.tsx:155 | apps/web/src/consumer/plan/_tests/going-back.test.tsx: a failed vote draws its reason inside the row voted on |
| p3m18 | Plan past its closing time, not locked: the top says closed, yet votes still count | 'Deciding now. You can still change your vote' | apps/web/src/consumer/plan/PlanHeader.tsx:59, apps/web/src/consumer/plan/Decided.tsx:101 | apps/web/src/consumer/plan/_tests/nothing-can-win.test.tsx: past the deadline and open, the header says votes still count |
| p3m19 | 'It's on' for a place with unknown hours: no word there | 'Opening hours not confirmed: call first' | apps/web/src/consumer/plan/Decided.tsx:197 | apps/web/src/consumer/plan/_tests/closed-place.test.tsx: a winner flagged with unknown hours shows that line at the top |
| p3m20 | Two tabs lock at once: the second keeps 'Lock it now' for up to 15 s | 'It's on' straight away | apps/web/src/consumer/plan/Decided.tsx:78 | new apps/web/src/consumer/plan/_tests/lock-twice.test.tsx: a "closed" answer to the lock reads the plan again |
| p3m21 | Called-off plan: steps still say 'Now: Vote', top still says '1 coming' | No steps, no coming count | apps/web/src/consumer/plan/PlanHeader.tsx:30+66 | apps/web/src/consumer/plan/_tests/coming.test.tsx: a cancelled plan draws no steps and no coming count |
| p4m13 | Decided page: no "Add to calendar"; night link only on the night | "Add to calendar" and a night link | apps/web/src/consumer/plan/Decided.tsx:231 | apps/web/src/consumer/plan/_tests/night-links.test.ts: a plan two days ahead shows both links |

### pwfix11: Web, plan chat, private needs and old counts

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p3m2 | Plan chat: a paste over 2,000 letters is cut without a word | A count or a note | apps/web/src/consumer/plan/Chat.tsx:69 | apps/web/src/consumer/plan/_tests/chat.test.tsx (new): 2,000 letters in the box shows 'Messages can be 2,000 letters' |
| p3m3 | Plan chat can't load: 'No messages yet. Say hi' | 'The chat didn't load. Try again' | apps/web/src/consumer/plan/Chat.tsx:28 | apps/web/src/consumer/plan/_tests/chat.test.tsx (new): a failed listMessages shows the failed line, not No messages yet |
| p3m4 | Plan chat: only the newest 50 messages, no way back | 'Show earlier' | apps/web/src/consumer/plan/Chat.tsx:28 | apps/web/src/consumer/plan/_tests/chat.test.tsx (new): 50 messages draws Show earlier, and it asks for the ones before |
| p3m5 | Plan chat: times have no day, so yesterday looks like today | The day when it changes | apps/web/src/consumer/plan/Chat.tsx:61 | apps/web/src/consumer/plan/_tests/chat.test.tsx (new): messages on two days draw a day line between them |
| p3m13 | Plan, private needs: changed but not saved, 'Saved. Only you can see it.' stays | 'Not saved yet' | apps/web/src/consumer/plan/PlanSections.tsx:259 | apps/web/src/consumer/plan/_tests/private-needs.test.tsx (new): an edit after saving hides Saved and shows Not saved yet |
| p3m17 | Open plan page, offline: nothing says the counts are old | The line /plans has: 'These may be out of date' | apps/web/src/consumer/plan/PlanHome.tsx:93 | apps/web/src/consumer/plan/_tests/screen-claims.test.tsx: a plan loaded with a later error shows the out-of-date line |

### pwfix12: Web, the plans list, with its server counts

When: before the public. Kind: fix. p10m1 on the phone closes with p3m6.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p3m1 | /plans: a plan joined from its link, or by code, also stays under 'Opened from a link' | Once (AsSelf.tsx:39 already does this on one path) | apps/web/app/(guest)/_components/plan/PlanApp.tsx:54, apps/web/src/consumer/plan/PlansList.tsx:47 | apps/web/src/consumer/test/pf27.test.tsx: joining from the link drops that code from this browser's list |
| p3m6 and p10m1 | /plans: '4 people' for a plan whose page says '5 coming'; guests are left out | One number, guests counted | apps/api/src/modules/plans/routes.ts:241, apps/web/src/consumer/plan/PlansList.tsx:72 | apps/api/test/contract/plans-coming.test.ts: listPlans counts the guests who are in |
| p3m7 | /plans, On now: the furthest plan first, tonight's last | Nearest first; past plans stay newest first | apps/api/src/modules/plans/routes.ts:246, apps/web/src/consumer/plan/PlansList.tsx:61 | apps/web/src/consumer/plan/plansList.test.tsx: live plans given furthest first are drawn nearest first |
| p3m8 | /plans, 393 px: two tags squeeze the text into a thin column | Tags under the text | apps/web/src/consumer/plan/plan.css:188 | apps/web/src/consumer/plan/plansList.test.tsx: a phone-width rule in plan.css puts .plw-tags on its own full row |
| p2m19 | /plans, no account: a named plan kept here does not show its place | The place's name in the row | apps/web/src/consumer/plan/KeptPlans.tsx:91 | apps/web/src/consumer/test/pf27.test.tsx: a kept plan with a title and targetName shows both |
| Nc | Plans: our server can't be reached but the person is online: "You're offline" | "We can't reach Plansy right now"; offline only when the browser says so | apps/web/src/consumer/plan/PlansList.tsx:39 | apps/web/src/consumer/plan/plansList.test.tsx: network error with navigator.onLine true |

### pwfix13: Web, new plan: dates and lost work

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p3m9 | /plans/new and /plans: 12:15am start says Fri 25; the plan and the shared message say Sat 26 | One date on all | apps/web/src/consumer/plan/NewPlan.tsx:213, apps/web/src/consumer/plan/words.ts:38 | new apps/web/src/consumer/plan/_tests/new-plan.test.tsx: a 12:15am start names one day in the form and in the plan |
| p3m10 | /plans/new: left half-way, then Back: the form is empty | What was typed is still there | apps/web/src/consumer/plan/NewPlan.tsx:44 | new apps/web/src/consumer/plan/_tests/new-plan.test.tsx: a half-filled form comes back |
| p3m11 | /plans/new left open past its start still makes a plan that has begun | 'That start time has passed' | apps/web/src/consumer/plan/NewPlan.tsx:41 | apps/web/src/consumer/plan/_tests/near-start.test.tsx: the check at submit uses the time now, not when the page opened |

### pwfix14: Web, Activity, Me and Seen

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p6m1 | Activity, server stopped: same error twice | Once | apps/web/src/consumer/activity/Activity.tsx:154 | new apps/web/src/consumer/activity/activity.test.tsx: both reads fail, one error shows |
| p4m6 | Activity: "Rate it in one tap" opens the plan page, nothing to rate | It opens Did you go | apps/web/src/consumer/activity/model.ts:19 | new apps/web/src/consumer/activity/activity.test.tsx: the link of plan/<id>/take is /takes/did-you-go |
| p6m2 | Activity: "Tap to say you're home safe" opens the plan, no such button | The night page, at that button | apps/web/src/consumer/activity/model.ts:19 | new apps/web/src/consumer/activity/activity.test.tsx: the link of plan/<id>/home-safe is the night page at that button |
| p6m3 | Activity: "Repeat the last plan in one tap" opens an empty new plan | Words that match: "Start a new plan" | services/notify/src/templates.ts:252, apps/web/src/consumer/activity/model.ts:20 | services/notify/test/templates.test.ts: the text has no "one tap" |
| p6m4 | Seen: a visit shows "2026-12-24" and "restaurant" | "Today" or "24 Dec", and "Restaurant" | apps/web/app/(consumer)/seen/_components/SeenPages.tsx:91 | apps/web/app/(consumer)/seen/_lib/seen.test.ts: the visit line has no raw date or kind |
| p6m5 | Find friends, empty: "Start a plan or a crew", no link; no crews on the web | "Start a plan" as a link, no word on crews | apps/web/app/(consumer)/seen/_components/SeenPages.tsx:259 | apps/web/app/(consumer)/seen/_tests/follow.test.tsx: empty list links to /plans/new |
| p6m7 | Wrong invite link: "Try again" never works, no way on | "This link doesn't work", with a way to Today | apps/web/app/(consumer)/seen/_components/SeenPages.tsx:344 | apps/web/app/(consumer)/seen/_tests/follow.test.tsx: a 404 shows no Try again |
| p6m14 | Me, server stopped: "Signed in on" is empty | "We couldn't load this", with Try again | apps/web/src/consumer/me/Me.tsx:69 | apps/web/app/(consumer)/me/me-profile.test.tsx: listSessions fails, words and button show |

### pwfix15: Web, search and Explore

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p1m2 | /search: a very long word pushes the phone page sideways (1,227 px at 393) | The word breaks inside the title | apps/web/app/(consumer)/search/SearchView.tsx:34 | apps/web/app/(consumer)/search/search.test.tsx: the results title carries the class or style that breaks long words |
| p1m3 | /search: free events say 'From KSh 0' | Free entry | apps/web/app/(consumer)/search/model.ts:331 | apps/web/app/(consumer)/search/search.test.tsx: toCard with price_from_minor 0 says Free entry, never KSh 0 |
| p1m4 | /search, /map, /explore: the list stops at 48, no way on | A 'Show more' link | apps/web/app/(consumer)/search/SearchView.tsx:111, apps/web/app/(consumer)/search/load.ts:21, apps/web/app/(consumer)/explore/places-explore.tsx:76 | apps/web/app/(consumer)/search/search.test.tsx: hasMore true draws a Show more link to the next page |
| p1m5 | /search: '1 results'; the filter says KES, cards say KSh | '1 result'; KSh everywhere | apps/web/app/(consumer)/search/SearchView.tsx:111+184 | apps/web/app/(consumer)/search/search.test.tsx: one card reads '1 result' and the price filter has no KES |
| p1m12 | /explore: '47 places' when a closed one is dropped from a full 48 | '47+ places': judge 'more' before the drop | apps/web/app/(consumer)/explore/places-explore.tsx:82+115 | apps/web/app/(consumer)/explore/places-explore.test.tsx: 48 rows with one closed for good still shows the + |
| p1m14 | /explore: 'Within 2 km' counts from the city centre and does not say so | 'Within 2 km of the centre', or of the picked area | apps/web/app/(consumer)/explore/chips.ts:13 | apps/web/app/(consumer)/explore/chips.test.tsx: the near chip's label names the centre or the picked area |

### pwfix16: Web, event page: called off, postponed, several days

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p1m15 | Event, called off: 'Cancelled' comes after picture and price; buying words and an empty 'Go with friends' stay | Cancelled first; none of those | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx:86+98+125+133 | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/called-off-preview.test.tsx: a cancelled event puts the notice before the title, no buying words |
| p1m16 | Event, called off: 'Suggest to plan' still shows and then fails | No button | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx:108 | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/called-off-preview.test.tsx: a cancelled event draws no Suggest to plan |
| p1m17 | Event: postponed keeps Plan this, Ask the group, Get tickets; one over several days shows no end date | No plan or tickets on a dead date; the end date | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx:85+106+107+138 | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/called-off-preview.test.tsx: postponed draws none of the three; a 3-day event names both days |
| p1m18 (event part) | Place, event, activity with the server down: tab says 'not found' or 'Not listed' | A plain title, not 'gone' | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx:32 | apps/web/app/(consumer)/events/[eventId]/[[...slug]]/called-off-preview.test.tsx: with the server down the title is not "Event not found" |

### pwfix17: Web, place and activity pages

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p1m8 | Place page: an unreadable photo shows a broken picture and its credit | The drawn tile, no credit | apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:161 | apps/web/app/(consumer)/places/_lib/photo.test.tsx: the photo part, told the picture failed, draws the tile and no credit |
| p1m19 | Place closed for good: still 'call ahead', Call, 'Books by phone' | None of these | apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:93+101+129+246 | apps/web/app/(consumer)/places/made-up-venue.test.tsx: a closed_permanently place has no Call, call ahead or booking line |
| p1m20 | Activity never checked: the page says nothing; search says 'Not checked yet' | 'Not checked yet' | apps/web/app/(consumer)/activities/[activityId]/page.tsx:67 | apps/web/app/(consumer)/activities/activities.test.tsx: checkedAt null draws Not checked yet |
| p1m18 (place and activity part) | Place, event, activity with the server down: tab says 'not found' or 'Not listed' | A plain title, not 'gone' | apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:39, apps/web/app/(consumer)/activities/[activityId]/page.tsx:26 | apps/web/app/(consumer)/activities/activities.test.tsx: when the read throws, the title is not Not listed |

### pwfix18: Web, Today, collections, link pictures

When: before the public. Kind: fix. p1m11 needs a new database step.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p1m6 | /collections/[id]: 'All collections' lands at the top of Today | Lands at the collections | apps/web/src/consumer/components/Section.tsx:10 | apps/web/app/(consumer)/today.test.tsx: the page has an element with id=collections, not only collections-h |
| p1m7 | /cards/...: a very long name is cut after two lines with room below | Third line or smaller letters | apps/web/app/(guest)/_og/card.tsx:91 | apps/web/app/(guest)/_tests/share-card.test.ts (new): an 80-letter title gets the smaller size or three lines |
| p1m9 | /api/places: with no settings, answers 500 and names two settings; no page uses it | Remove the address and the unused part | apps/web/app/api/places/route.ts:11, apps/web/components/PlacesExplorer.tsx | apps/web/test/places.test.ts: app/api/places/route.ts does not exist (the refresh address below it stays) |
| p1m10 | / and /events: from midnight to 5am 'Tomorrow' is two different days | One meaning: the city day that starts at 5am | apps/api/src/modules/places/today.ts:131, apps/web/src/consumer/lib/windows.ts:68 | apps/api/test/today.test.ts: at 00:30 Thursday, tomorrow asks for Thursday, as windows.ts does |
| p1m11 | /: area names 'Dandora Area Ii', 'Iii', 'Iv' | II, III, IV | supabase/migrations/20261130101200_b08_13_b11_areas.sql:28 (new migration) | supabase/tests (new area names test): no area name ends in Ii, Iii or Iv |
| p14n31 | /collections/:id public page: no promise line, no "checked" dates; the preview shows both | The same as the preview | apps/web/app/(consumer)/collections/[id]/page.tsx:36, apps/web/src/consumer/components/CollectionRows.tsx:11 | apps/web/src/consumer/test/lib.test.ts: published collection carries promise and checked date |
| p15n14 | /advisories: the message does not name its area; a Westlands message shows on the Kileleshwa view | Area name put before the message | apps/web/src/consumer/components/TodayRows.tsx | apps/web/app/(consumer)/today.test.tsx: an advisory starts with the name of its area |

### pwfix19: Web, sign-in, save a link, header, privacy list

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p2m1 | Every laptop page: 'Get the app' opens a page saying there is no app yet | 'About the app' | apps/web/src/consumer/components/Nav.tsx:43 | apps/web/src/consumer/test/nav.test.ts: the top link to /get-the-app does not say Get the app |
| p2m2 | /save-link, server down: 'No match. Try the name of the place.' | 'The search didn't work. Try again.' (the phone app has this) | apps/web/app/(consumer)/save-link/SaveLink.tsx:76 | apps/web/app/(consumer)/save-link/save-link.test.tsx: a failed searchPlaces shows the failed line, not No match |
| p2m3 | /save-link: places show 'street-food' and no area | A plain kind and the area | apps/web/app/(consumer)/save-link/SaveLink.tsx:131 | apps/web/app/(consumer)/save-link/save-link.test.tsx: a result row reads Street food and names its area |
| p2m15 | /sign-in, dark: only the 'p' of the logo above the form shows | The whole logo (light and dark pair, as in Logo.tsx) | apps/web/src/consumer/session/SignIn.tsx:284 | apps/web/app/(consumer)/sign-in/sign-in.test.tsx: the form draws the dark wordmark for the dark theme |
| p2m17 | /sign-in: a second 'Send code' within 30 s says 'Too many tries ... 1 min' after one try | 'You can ask for a new code in 30 seconds' | apps/api/src/lib/errors.ts:31, apps/web/src/consumer/session/SessionProvider.tsx:323 | apps/api/test/auth/sign-in.test.ts: the resend wait has its own words, with seconds |
| p2m18 | /sign-in, last step: 'Go to Today' goes back to where they came from | 'Done' when it is not Today | apps/web/src/consumer/session/SignIn.tsx:419 | apps/web/app/(consumer)/sign-in/sign-in.test.tsx: with next=/plans the last button does not say Today |
| p2m20 | /privacy: 'What we collect' leaves out the food needs and likes sign-up asks for | Both listed, with why | apps/web/app/(consumer)/privacy/page.tsx:14 | apps/web/app/(consumer)/privacy/page.test.tsx (new): the list names food needs and likes |
| p6m13 | Signed out elsewhere: "Welcome back", no word why | "You were signed out. Sign in again." | apps/web/src/consumer/session/SignIn.tsx:288 | apps/web/app/(consumer)/sign-in/sign-in.test.tsx: sign-in ended by itself, the line shows |

### pwfix20: Web, Plus and the daily limit

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p2m5 | /plus/upgrade: one stretched 'Example' bar, away from the prices, no reason | The line /plus has, by the prices | apps/web/src/consumer/plus/Plus.tsx:82 | apps/web/app/(consumer)/plus/plus.test.tsx: upgrade shows 'Prices and limits are examples, not decided yet' |
| p2m6 | /plus/not-open, visitor: 'You can tell us you're interested' but no button or sign-in | A sign-in link that comes back here | apps/web/src/consumer/plus/Plus.tsx:131+133 | apps/web/app/(consumer)/plus/plus.test.tsx: signed out, the page has a sign-in link with next=/plus/not-open |
| p2m7 | /plus/not-open, already asked: 'I'm interested' still shows | 'We've noted your interest' | apps/web/src/consumer/plus/Plus.tsx:133 | apps/web/app/(consumer)/plus/plus.test.tsx: with notifyWhenOpenAt set, the note shows and the button does not |
| p2m8 | /me/plan signed out: 'Plan this with friends?' | 'Sign in to see your plan and today's asks' | apps/web/app/(consumer)/me/plan/page.tsx:8 | apps/web/src/consumer/test/signed-out.test.tsx: /me/plan's account ask has its own title |
| p2m9 | /me/plan left open: the old ask count stays until a reload | The new count on return to the tab | apps/web/src/consumer/plus/Plus.tsx:185 | apps/web/app/(consumer)/plus/plus.test.tsx: coming back to the tab calls getMyPlan again |
| p2m13 | /ask at the limit: said twice, then 'Nothing matches'; a visitor gets 'Back to my plan' | The limit once, no matches line, no plan link for visitors | apps/web/app/(consumer)/ask/AskAnswer.tsx:78+122, apps/web/src/consumer/plus/Plus.tsx:209 | apps/web/test/ask-page.test.ts: a rate_limited answer says it once and draws no empty state |

### pwfix21: Shared web cards: half stars, distance, hidden words

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p1m13 | /explore, 1440 px: the end of the card line (distance, price date) is cut | The distance always shows | packages/ui-web/src/components/Cards.tsx:43 | packages/ui-web/test/behaviour.test.tsx: the distance is its own part, outside the cut line |
| p2m10 | /ask: hidden words 'opens in a new tab' print over the source line | Only 'Open source' (use the tn-sr class; sr has no style here) | packages/ui-web/src/explore/ExploreParts.tsx:138 | packages/ui-web/test/explore.test.tsx: the hidden words in ExploreSourceLine use tn-sr |
| p13n16 | Take cards: 3.5 is drawn as four full stars | Three and a half stars | packages/ui-web/src/components/Cards.tsx:102 | packages/ui-web/test/behaviour.test.tsx: Stars 3.5 draws 3 full, 1 half, 1 empty |

### pwfix22: Phone, sign-up pages

When: before the friends' test. Kind: fix. p8m8 first: the page says all was moved when one save was not.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p8m1 | food-consent: Save is solid blue, Skip is pale grey | both the same weight, as docs/legal/07 says | apps/mobile/src/features/onboarding/screens/FoodConsent.tsx:86-87 | apps/mobile/src/features/onboarding/__tests__/screens.test.tsx: consent-save and consent-skip have the same look |
| p8m6 | needs, big text: "Under 1,000" runs over the edge of the spend control (text enlarged by script) | amounts fit or wrap | packages/ui-native/src/v2/controls.tsx:135, apps/mobile/src/features/onboarding/screens/Needs.tsx:175 | packages/ui-native/test/controls.test.tsx: Segmented label shrinks to fit or wraps at large text |
| p8m7 | moved: a 33-letter first name is cut at both edges | the name breaks or shrinks to fit | apps/mobile/src/features/onboarding/screens/Moved.tsx:55 | apps/mobile/src/features/onboarding/__tests__/screens.test.tsx: a long name title is set to shrink or break |
| p8m8 | moved: one of two saves was refused, the page says all moved and is silent on the other | "1 save didn't move. It is still on this phone."; a delisted one is named too | apps/mobile/src/features/onboarding/screens/Moved.tsx:38-39, apps/mobile/src/features/onboarding/phoneKept.ts:76-80 | apps/mobile/src/features/onboarding/__tests__/save.test.ts: movePhoneSaves also returns what stayed and what was dropped |
| p8m10 | code: after five wrong tries the right code gets "isn't right or has run out"; the person thinks they mistyped (the server gives one answer on purpose) | the phone counts five refusals and says "Ask for a new code" | apps/mobile/src/features/onboarding/screens/Code.tsx:81 | apps/mobile/src/features/onboarding/__tests__/screens.test.tsx: after five refusals the page asks for a new code |

### pwfix23: Phone, start, tabs and signing in

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p8m2 | welcome and moved: the big headline shows in a stand-in font; the display font Figtree is never loaded | the brand font, or the phone's own font on purpose | apps/mobile/src/shell/AppTheme.tsx:14-20, apps/mobile/src/shell/RootLayout.tsx:55 | apps/mobile/src/shell/__tests__/appTheme.test.tsx: the display font named by the theme is one the app loads |
| p8m5 | closing on "Three quick taps" or "You're set" opens the app at taste again | it opens at the step that was left | apps/mobile/src/shell/Gate.tsx:25, apps/mobile/src/shell/prefs.ts:36 | apps/mobile/src/shell/__tests__/session.test.ts: with taste done, decideStart gives /needs |
| p8m9 | phone: ask for a code, go back, ask again in 30 seconds: "Too many tries" after one try | "We just sent a code. You can ask again in 16 seconds." | apps/mobile/src/shell/api.ts:69, apps/mobile/src/features/onboarding/screens/Phone.tsx | apps/mobile/src/shell/__tests__/session.test.ts: second startPhone says a code was just sent |
| p9m1 | tabs: tapping the open tab far down does nothing; no page listens | the page goes back to the top | apps/mobile/src/shell/TabsLayout.tsx:39-40 | apps/mobile/src/shell/__tests__/tabsLayout.test.tsx: a tabPress on the open tab scrolls its page to 0 |
| Ne | signed in, plans and activity say "Sign in first." for a moment when a refresh is refused (409): the call goes out with no token | wait and try the refresh once more, else "Try again in a moment" | apps/mobile/src/shell/session.ts:177-182,220-227, apps/mobile/src/shell/oneAccount.ts:15 | apps/mobile/src/shell/__tests__/session.test.ts: after a 409, a signed-in call is never sent without a token |

### pwfix24: Phone, search

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p9m3 (phone part) | search: only an emoji typed gives 20+ unrelated results as if they matched | "Your words didn't match", as other searches say | apps/mobile/src/features/search/SearchScreen.tsx:93+165+237 | apps/mobile/src/features/search/__tests__/screen.test.tsx: rows that did not match the words show "Your words didn't match" |
| p9m4 | search has no Back button | a Back button | apps/mobile/src/features/search/SearchScreen.tsx:179 | apps/mobile/src/features/search/__tests__/screen.test.tsx: Back is there and goes back |
| p9m5 | search: no quick way to clear the words | a clear button in the box | apps/mobile/src/features/search/SearchScreen.tsx:180 | apps/mobile/src/features/search/__tests__/screen.test.tsx: tap Clear words, the box is empty and focused |
| p9m6 | search, filters: price and rating rows both start with "Any"; the titles are only spoken | a title you can see over each row | apps/mobile/src/features/search/SearchScreen.tsx:351,355,371,375 | apps/mobile/src/features/search/__tests__/screen.test.tsx: "Price up to" and "Plansy rating" are visible text |
| p9m7 | search: result cards sit further in than the controls; in a browser the box has a second outline | one edge, one outline | apps/mobile/src/features/search/SearchScreen.tsx:159,265, packages/ui-native/src/components/Field.tsx:55 | apps/mobile/src/features/search/__tests__/premium.test.tsx: a result row has no side margin of its own |
| p9m15 | explore: "Search with filters" floats over row titles, "See all" and the map card | nothing covered: put it in the header or give the page room | apps/mobile/src/features/search/SearchEntry.tsx:10 | apps/mobile/src/features/search/__tests__/route.test.tsx: the entry is not placed over the page |

### pwfix25: Phone, save a link and Plus

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p9m8 | save-link: the bare address of Instagram, no post, is accepted | "Paste the link of a post" | packages/contracts/src/shareLink.ts:71 | packages/contracts/test/shareLink.test.ts: an address with no path is refused with those words |
| p9m9 | save-link: after saving, "Saved to Want to go." with no place name | "Acacia Oven is in Want to go." | apps/mobile/src/features/explore/saveLink/model.ts:17, apps/mobile/src/features/explore/saveLink/SaveLinkScreen.tsx:111 | apps/mobile/src/features/explore/saveLink/__tests__/saveLink.test.tsx: the saved line names the place picked |
| p9m10 | save-link: places to pick show a raw kind ("wine-bar", "street-food") and no area | "Wine bar · Westlands" | apps/mobile/src/features/explore/saveLink/SaveLinkScreen.tsx:161 | apps/mobile/src/features/explore/saveLink/__tests__/saveLink.test.tsx: each row shows a plain kind and the area |
| p9m11 | save-link has no Back button | a Back button, to Today when opened from a share | apps/mobile/src/features/explore/saveLink/SaveLinkScreen.tsx:110,118, apps/mobile/src/shell/Screen.tsx:82 | apps/mobile/src/features/explore/saveLink/__tests__/saveLink.test.tsx: Back is there and calls back |
| p9m12 | me-plus, signed out: "Sign in first." with only Try again | a Sign in button | apps/mobile/src/features/plus/index.tsx:180 | apps/mobile/src/features/plus/__tests__/plus.test.tsx: signed out shows Sign in, going to welcome |
| p9m13 | plus: prices say "KES 299", every other page says KSh; nothing says who Group is for (the note that prices are examples is there now) | KSh, and one line about Group | packages/contracts/src/tiers.ts:59, apps/mobile/src/features/plus/index.tsx:51,61 | packages/contracts/test/tiers.test.ts: formatKes gives KSh |

### pwfix26: Phone, place, event and thing pages

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p9m22 | place closed for good still shows usual hours, "Call ahead" and "Walk-in only" | none of these on a place closed for good | apps/mobile/src/features/place/PlaceScreen.tsx:415-445 | apps/mobile/src/features/place/__tests__/walkFixes.test.tsx: closed_permanently shows no hours, booking or call words |
| p9m23 | place, event, thing no longer listed: only Back | a next step too: "Search for something else" | apps/mobile/src/features/place/PlaceScreen.tsx:95, apps/mobile/src/features/event/EventScreen.tsx:82, apps/mobile/src/features/thing/ThingScreen.tsx:32 | apps/mobile/src/features/place/__tests__/walkFixes.test.tsx: a 404 shows a button to search (same for event and thing) |
| p9m24 | place, event, thing with a broken address: "Check the params." | "We can't find that page." | apps/mobile/src/features/explore/components/Parts.tsx:75, apps/mobile/src/features/place/PlaceScreen.tsx:91, apps/mobile/src/features/event/EventScreen.tsx:78, apps/mobile/src/features/thing/ThingScreen.tsx:28 | apps/mobile/src/features/place/__tests__/walkFixes.test.tsx: a 400 on the page's own id shows the not-listed words |
| p9m26 | place: "Write a Take" only says it comes soon | no button until it works | apps/mobile/src/features/place/PlaceScreen.tsx:310 | apps/mobile/src/features/place/__tests__/walkFixes.test.tsx: the page has no Write a Take button |
| p9m27 | postponed event shows the old date as if it stands and Get tickets works | "New date to come", tickets off | apps/mobile/src/features/event/EventScreen.tsx:148,300 | new apps/mobile/src/features/event/__tests__/status.test.tsx: postponed has no working Get tickets and says the date is not set |
| p9m28 | moved event says only "Moved"; not what moved, nor if the date shown still stands | the shared words "Moved to another venue", and that the date shown stands | apps/mobile/src/features/event/EventScreen.tsx:45, packages/contracts/src/event-status.ts:10 | new apps/mobile/src/features/event/__tests__/status.test.tsx: moved shows the shared words |
| p9m29 | thing never checked says nothing; search says "Not checked yet" | "Not checked yet" | apps/mobile/src/features/thing/ThingScreen.tsx:65,96 | apps/mobile/src/features/thing/__tests__/thing.test.tsx: checkedAt null shows "Not checked yet" |
| p9m16 | explore: a long date tag on a photo card runs under the heart | the tag stops before the heart | apps/mobile/src/features/explore/components/ItemCard.tsx:239,254 | apps/mobile/src/features/explore/__tests__/cardPhoto.test.tsx: the tag box leaves the heart's width free |

### pwfix27: Phone, Ask, and words shared by search and Today

When: before the public. Kind: fix. Compare with pktilly, which is built and not landed.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p9m19 | ask: "No live web searches left today" for a fresh person when web search is off (a day's number is 0) | no line about web searches | apps/mobile/src/features/ask/components/TurnView.tsx:67 | apps/mobile/src/features/ask/__tests__/screen.test.tsx: livePerDay 0 shows no quota line |
| p9m20 | ask, browser build only: every ask fails, as the browser's fetch is called off its window; phones are fine | an answer | apps/mobile/src/features/ask/model/useTilly.ts:34, apps/mobile/src/features/ask/model/liveTilly.ts:118 | apps/mobile/src/features/ask/__tests__/liveAsk.test.tsx: a fetch that throws when called with another "this" still works |
| p9m21 | ask: "Verified" on a place checked over 40 days ago; the date is only amber, no words | "Hours may have changed", as search says | apps/mobile/src/features/ask/components/OptionCard.tsx:72,115,153 | apps/mobile/src/features/ask/__tests__/optionProof.test.tsx: a place checked 40 days ago carries the warning |
| p9m14 | tonight: one card says "6:30pm" and "starts 18:30" | "starts 6:30pm" | packages/ranking/src/engine/suggest.ts:100-102,314 | packages/ranking/test/engine.test.ts: the reason line has 6:30pm, no 18:30 |
| p1m1 | /search: an emoji, !!! or an Arabic word gives 48+ results, no note | 'Your words didn't match' note | packages/ranking/src/client.ts:185 | packages/ranking/test/client.test.ts: words with nothing searchable in them flag every row words_not_matched |

### pwfix28: Phone, new plan and choosing a time

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p10m3 | New plan: X drops everything filled in, no question | ask first when something was changed; no question when nothing was | apps/mobile/src/features/plan/screens/NewPlan.tsx:279 | apps/mobile/src/features/plan/__tests__/pwfixNewPlan.test.tsx: change the day, tap X, a question shows and Keep stays |
| p10m4 | New plan open for hours keeps the old days and times, then is refused | days and times move on when the page is shown again | apps/mobile/src/features/plan/screens/NewPlan.tsx:92 | apps/mobile/src/features/plan/__tests__/pwfixNewPlan.test.tsx: clock moves past the time, page offers a time still to come |
| p10m6 | New plan: time handles take no keyboard; crew of one says "1 people" | Tab reaches each handle, arrows move it one step; "1 person" | packages/ui-native/src/components/TimeRangeSlider.tsx:84, apps/mobile/src/features/plan/screens/NewPlan.tsx:287 | packages/ui-native/test/touch.test.tsx: arrow key on a handle changes the time |
| p10m15 (new plan part) | Vote: all voted, friends aren't told the organiser must confirm; New plan says it decides by itself | "Everyone has voted. <name> confirms."; New plan says you confirm | apps/mobile/src/features/plan/screens/NewPlan.tsx:361 | apps/mobile/src/features/plan/__tests__/pwfixNewPlan.test.tsx: the page says the organiser confirms |
| p7m13 | party/new time slider: a screen reader says "Earliest start" and "Latest start" | "Starts" and "Ends" for a party | packages/ui-native/src/components/TimeRangeSlider.tsx:87 | packages/ui-native/test/touch.test.tsx: labels passed in are the ones spoken |
| p9m25 | place, booking: offers 5:00pm at a club that opens at 9pm, and days it is closed, no warning | times inside the hours, or "Usually closed then" | apps/mobile/src/features/plan/booking/Sheet.tsx:31,89 | apps/mobile/src/features/plan/__tests__/sheet.test.tsx: a place open from 9pm offers no 5:00pm |

### pwfix29: Phone, plan page and members

When: before the friends' test. Kind: fix. p10m7 first: it says a vote is saved when nobody voted.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p10m7 | Plan never opened, offline: "Your vote is saved"; back online an error for up to 15 s | no word of a vote unless one waits; load at once when back online | packages/ui-native/src/lib/copy.ts:12, apps/mobile/src/features/plan/ui/parts.tsx:213, apps/mobile/src/features/plan/data/usePlan.ts:157 | apps/mobile/src/features/plan/__tests__/screens.test.tsx: offline, no saved plan: no "vote is saved"; online reads at once |
| p10m8 | Plan page, malformed address: "Something went wrong" (a well-formed unknown one is right) | "This plan isn't open to you" | apps/mobile/src/features/plan/data/usePlan.ts:130 | apps/mobile/src/features/plan/__tests__/screens.test.tsx: a plan id that is not an id shows "isn't open to you" |
| p10m9 | Plan page: faces under Who's coming include a person who is out | only people in or maybe, and guests who are in | apps/mobile/src/features/plan/screens/PlanHome.tsx:174 | apps/mobile/src/features/plan/__tests__/coming.test.tsx: a member who is out has no face in the row |
| p10m10 | Members: "They tap Plan, then Join with a code" | "They tap Plans, then Join with a code" | apps/mobile/src/features/plan/screens/Members.tsx:184 | apps/mobile/src/features/plan/__tests__/screens.test.tsx: the code line says Plans |
| p10m11 | Members: organiser can only let a waiting person in; nobody can be removed. The API already has removeMember | Remove, and Say no for a waiting person, each with a question first | apps/mobile/src/features/plan/screens/Members.tsx:194 | apps/mobile/src/features/plan/__tests__/screens.test.tsx: organiser removes one, removeMember is called; a member sees no button |

### pwfix30: Phone, voting

When: before the public. Kind: fix. Compare with pkswipe, which is built and not landed.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p10m12 | Pitch and vote: "closed at the plan's time" only | also "so it can't win", when added and on the vote card | apps/mobile/src/features/plan/screens/Pitch.tsx:189, apps/mobile/src/features/plan/screens/Vote.tsx:197 | apps/mobile/src/features/plan/__tests__/flow.test.tsx: a place with the closed flag says it can't win |
| p10m13 | Vote: after voting, still "You see the totals once you've voted" | after your vote, only the small-plan line | apps/mobile/src/features/plan/screens/Vote.tsx:127, packages/contracts/src/vote-totals.ts:12 | apps/mobile/src/features/plan/__tests__/flow.test.tsx: with my vote cast the first sentence is gone |
| p10m14 | Vote: "Waiting for the rest" before my own vote, and up to 15 s after the last | before: your vote is needed; after a vote the plan is read again at once | apps/mobile/src/features/plan/logic/flow.ts:44, apps/mobile/src/features/plan/ui/Flow.tsx:50, apps/mobile/src/features/plan/screens/Vote.tsx | apps/mobile/src/features/plan/__tests__/flow.test.tsx: no own vote, no "the rest"; after a vote getPlan is called |
| p10m15 (vote part) | Vote: all voted, friends aren't told the organiser must confirm; New plan says it decides by itself | "Everyone has voted. <name> confirms."; New plan says you confirm | apps/mobile/src/features/plan/ui/Flow.tsx:50 | apps/mobile/src/features/plan/__tests__/flow.test.tsx: a friend reads who confirms |
| p10m16 | Vote, all Pass: silent until Lock it now, then names a "Pitch a spot" button that isn't there | say no place can win, with a Pitch a spot button | apps/api/src/modules/plans/loop.ts:565, apps/api/src/modules/plans/loop.ts:590, apps/mobile/src/features/plan/screens/Vote.tsx:206 | apps/mobile/src/features/plan/__tests__/flow.test.tsx: all voted, no winner: the line and the button show |
| p10m17 | Simply decide: Maybe and Pass shown, then refused in red | only In ("Works for me"), in list and swipe | apps/mobile/src/features/plan/screens/Vote.tsx:197, packages/ui-native/src/components/Huddle.tsx:57 | apps/mobile/src/features/plan/__tests__/flow.test.tsx: simple mode has no Maybe or Pass button |
| p10m18 | Simply decide: Not this one also drops your own pick, unsaid; no word that a suggestion will come | say both in a line | apps/mobile/src/features/plan/ui/Flow.tsx:42, apps/mobile/src/features/plan/ui/Flow.tsx:62 | apps/mobile/src/features/plan/__tests__/flow.test.tsx: simple, not ready: says a suggestion comes; Not this one has its line |
| p10m20 | Result: a shut place with as many votes loses and nothing says why | "<place> was closed at the plan's time" | apps/api/src/modules/plans/loop.ts:632 | apps/api/test/contract/plans-closed-place.test.ts: the reason names the closed place |

### pwfix31: Phone, result and booking

When: before the friends' test. Kind: fix. p10m22 first: it says voting is open again when it never closed. Then p10m24.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p10m24 | Booking: a place that has closed still gets the ready message, no warning | the result page's warning, and no message or call; saving a booking already made stays | apps/mobile/src/features/plan/screens/Booking.tsx:93, apps/mobile/src/features/plan/booking/PlanForm.tsx | apps/mobile/src/features/plan/__tests__/bookingServer.test.tsx: a closed place shows the warning and no message button |
| p10m19 | Result: "Opening hours not confirmed" shown at the vote is gone; new plans have no scores to carry it | the winner's own warning is shown | apps/mobile/src/features/plan/screens/Result.tsx:228 | apps/mobile/src/features/plan/__tests__/walkFaults.test.tsx: a winner with that flag shows it |
| p10m21 | Result: name, time and price only | address, Directions and a link to the place, as on the web | apps/mobile/src/features/plan/screens/Result.tsx:210 | apps/mobile/src/features/plan/__tests__/walkFaults.test.tsx: the result shows the address and opens the place page |
| p10m22 | Result opened during the first vote: "Voting is open again" | "Still voting" with the closing time; "again" only after a reopen | apps/mobile/src/features/plan/screens/Result.tsx:117, apps/mobile/src/features/plan/screens/Result.tsx:233 | apps/mobile/src/features/plan/__tests__/walkFaults.test.tsx: open plan never decided has no "again" |

### pwfix32: Phone, the night, Activity and reports

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p11m1 | Directions: after "No, I didn't go" still "How was <place>?" | no question once they said no | apps/mobile/src/features/night/screens/Night.tsx:236, apps/mobile/src/features/takes/DidYouGo.tsx | apps/mobile/src/features/night/__tests__/screens.test.tsx: answer no, take-prompt is gone |
| p11m2 | Directions of a called-off plan: "How long does it take you to get there?" (seen again) | not asked | apps/mobile/src/features/night/screens/Night.tsx:314 | apps/mobile/src/features/night/__tests__/screens.test.tsx: called-off plan has no travel block |
| p11m3 | Directions, API cut off, plan never opened: "didn't work on our side" | "We can't reach Plansy. Check your connection" | apps/mobile/src/features/night/ui/parts.tsx:66 | apps/mobile/src/features/night/__tests__/screens.test.tsx: a network error with the phone online says so |
| p11m7 | Home safe switched on after the end: "First check at 10pm", already gone | no past time: just the question now, or the next check | apps/mobile/src/features/night/screens/HomeSafe.tsx:279 | apps/mobile/src/features/night/__tests__/screens.test.tsx: switched on after the end shows no past time |
| p9m2 | activity: with no answer from the server the same error shows twice | one message | apps/mobile/src/features/activity/index.tsx:174,203 | apps/mobile/src/features/activity/__tests__/pb7.test.tsx: both calls fail, one error on screen |
| p11m6 | Activity: Try again reloads the list only; notice missing, its error stays | Try again reads both and clears old errors | apps/mobile/src/features/activity/index.tsx:174 | apps/mobile/src/features/activity/__tests__/pb7.test.tsx: both fail, Try again brings back both |
| p16m17 | /child-safety says choose "Something illegal" on a person; that list does not have it | Add it to the person list | apps/mobile/src/features/takes/Report.tsx:28 | apps/mobile/src/features/takes/Report.test.tsx (new): Something illegal is offered on Take, comment and person |

### pwfix33: Phone, first page of Settings and Me

When: before the public. Kind: fix. p12m2 first: a store reviewer may look for these links.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p12m2 | Settings: no link to the privacy notice or terms, signed in or out | both links (addresses are in shell/config.ts; say so if a build has none) | apps/mobile/src/features/settings/Home.tsx:70, apps/mobile/src/features/settings/Home.tsx:83 | new apps/mobile/src/features/settings/__tests__/settingsHome.test.tsx: both links are there, signed in and out |
| p12m1 | Signed out, the row promises appearance and privacy; the page has low data only | theme choice and the privacy notice too | apps/mobile/src/features/settings/Home.tsx:83, apps/mobile/src/features/onboarding/NoAccountMe.tsx:69 | new apps/mobile/src/features/settings/__tests__/settingsHome.test.tsx: signed out there is a theme choice |
| p12m3 | Settings list has no Appearance; low data has 3 explanations | an Appearance row; one line used in all places | apps/mobile/src/features/settings/Home.tsx:51, apps/mobile/src/features/me/Profile.tsx:128, apps/mobile/src/features/settings/AppearancePage.tsx:21 | new apps/mobile/src/features/settings/__tests__/settingsHome.test.tsx: the Appearance row opens; one low-data line everywhere |
| p8m4 | taste says "Change it any time in Me", but Me, "Taste and food needs" opens food needs only; taste picks are in Settings, Interests | a Me row that opens Interests | apps/mobile/src/features/me/Profile.tsx:129, apps/mobile/src/features/onboarding/screens/Taste.tsx:64 | apps/mobile/src/features/me/__tests__/screens.test.tsx: Me has a taste row that goes to interests |

### pwfix34: Phone, Settings: errors, consents, signed-in phones

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p12m4 | Notifications, Permissions: a switch springs back and the error is far below | the error beside the switch, or in view and read out | apps/mobile/src/features/settings/Notifications.tsx:178, apps/mobile/src/features/settings/Privacy.tsx:167 | apps/mobile/src/features/settings/__tests__/phoneSettings.test.tsx: a failed switch shows its error in its own row |
| p12m5 | Bar's "saved at" words are fixed; still: error twice on consents and food, food form gone while Save stays | error once; form stays with its choices | apps/mobile/src/features/settings/Privacy.tsx:254, apps/mobile/src/features/settings/ConsentsPage.tsx:133 | apps/mobile/src/features/settings/__tests__/phoneSettings.test.tsx: save fails offline: form still there, error once |
| p12m6 | Notifications: "It's on", "The next best is up", "Notes and changes" beside "Note changed" | clear names, a short line where needed | services/notify/src/catalogue.ts:92, apps/mobile/src/features/settings/Notifications.tsx | services/notify/test/config-catalogue.test.ts: no two labels alike, hard ones have a line |
| p12m12 | Signed-in phones: old error stays after a sign-out that worked | cleared when tapped again | apps/mobile/src/features/settings/Privacy.tsx:358 | apps/mobile/src/features/settings/__tests__/phoneSettings.test.tsx: fails, then works: error gone |
| p12m13 | Signed-in phones: two browsers look the same | add the sign-in date and time (createdAt is already sent) | apps/mobile/src/features/settings/Privacy.tsx:378 | apps/mobile/src/features/settings/__tests__/phoneSettings.test.tsx: two web sessions show different sign-in times |

### pwfix35: Phone, Settings: profile, interests, data, delete

When: before the friends' test. Kind: fix. p12m10 first: it says saved when nothing was kept.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p12m8 | Name and profile, Interests: Back drops changes silently | ask first when something changed | apps/mobile/src/features/settings/Account.tsx:80, apps/mobile/src/features/settings/Account.tsx:153 | apps/mobile/src/features/settings/__tests__/phoneData.test.tsx: change, Back, a question shows; none when unchanged |
| p12m9 | Interests: a sixth area does nothing when tapped | "You can pick up to 5. Take one off first." | apps/mobile/src/features/settings/Account.tsx:164 | apps/mobile/src/features/settings/__tests__/phoneData.test.tsx: sixth tap shows the line |
| p12m10 | Interests: "Saved. Your picks shape your suggestions" though the server kept nothing | say tastes weren't kept because popular picks is on, and where to change it | apps/mobile/src/features/settings/Account.tsx:141, apps/mobile/src/features/settings/Account.tsx:170 | apps/mobile/src/features/settings/__tests__/phoneData.test.tsx: saved false does not say plain Saved |
| p12m11 | Language: "Selected" is a button that does nothing | plain text or a tick, not a button | apps/mobile/src/features/settings/Account.tsx:185 | apps/mobile/src/features/settings/__tests__/phoneData.test.tsx: Language has no button named Selected |
| p12m14 | Download my data: no word on how long or how often | "Up to 3 times an hour and 10 a day", and that it can take a moment | apps/mobile/src/features/settings/Data.tsx:55 | apps/mobile/src/features/settings/__tests__/phoneData.test.tsx: the download page says the limit |
| p12m15 | Delete: after Keep my account the delete page is back, no word | "Your account is kept. Nothing will be deleted." | apps/mobile/src/features/settings/Data.tsx:138 | apps/mobile/src/features/settings/__tests__/phoneData.test.tsx: after Keep, the line shows |

### pwfix36: Venue pages: search, claim, first page

When: before the public. Kind: fix. Nf first. After pxvenwords, if that task is still planned.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| Nf | /venues after sign-in: "No such endpoint." with Try again when the API runs without the WhatsApp switch | Venues load, or "Claims open soon" with no retry | apps/api/src/server-main.ts:29, apps/api/src/modules/whatsapp/contract.ts:194, apps/web/app/(venue)/_components/VenueHome.tsx:72 | apps/api/src/modules/whatsapp/test/runtime.test.ts: the claim list answers with the switch off |
| p13n2 | /venues/:id/menu and /help: "allergens opens soon", "requests opens soon", and only claim and WhatsApp are said to work | "open soon"; hours, contact and Takes named as working too | apps/web/app/(venue)/_components/ui.tsx:53, apps/web/app/(venue)/_lib/errors.ts:7 | apps/web/app/(venue)/_tests/screen-claims.test.ts: plural verb, and the list of what works |
| p13n3 | /venues/:id/bookings: Upcoming and Past can be pressed while the list is not open; nothing changes | No switch until the list opens | apps/web/app/(venue)/_components/bookings/BookingsPage.tsx:72 | apps/web/app/(venue)/_tests/bookings.test.tsx (new): list not open, no switch drawn |
| p13n4 | /venues search: a one-letter search shows its error with the old answer still under it | The error alone | apps/web/app/(venue)/_components/VenueHome.tsx:132 | apps/web/app/(venue)/_tests/search.test.tsx (new): old results go when the error shows |
| p13n5 | /venues sign-in: out and straight back in says "Too many tries" after one try | "You can ask for a new code in N seconds" | apps/web/app/(venue)/_lib/errors.ts:32, apps/api/src/modules/auth/otp.ts:57 | apps/web/app/(venue)/_tests/lib.test.ts: a first wait of 30 seconds or less uses the new words |
| p13n6 | /venues/claim/:id: beside "is yours" the card still says "Not claimed" until a reload | "Claimed" at once | apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:71 | apps/web/app/(venue)/_tests/claim.tsx is a helper; new apps/web/app/(venue)/_tests/claim-done.test.tsx: card says Claimed after done |
| p13n7 | /venues/claim/:id by keyboard: focus goes to the top after each step; Enter in the name box does nothing | Focus on the new step's heading; Enter goes on | apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:186 | apps/web/app/(venue)/_tests/keyboard.test.tsx: focus after each step, Enter in the name box |
| p13n17 | /venues/:id with no such venue: asks for sign-in, then "Check the params." and Try again, or "Claim this venue" to a missing page | "We can't find that venue", link to Your venues | apps/api/src/modules/venue/index.ts:56, apps/web/app/(venue)/_components/VenueArea.tsx:100 | apps/web/app/(venue)/_tests/session.test.tsx: bad ID and unknown ID both show that page |

### pwfix37: Venue pages: hours, booking requests, replies

When: before the public. Kind: fix. After pxbookterms lands: it changes BookingCard.tsx.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p13n8 | /venues/:id hours: Friday until 2:00am and Saturday from 1:00am both save | "Friday runs into Saturday" and no save | apps/web/app/(venue)/_lib/hours.ts:43 | new apps/web/app/(venue)/_tests/hours-overlap.test.ts: Friday until 2am and Saturday from 1am is refused |
| p13n9 | /venues/:id hours: green "Saved. It's live" stays under a red error | Only the red error | apps/web/app/(venue)/_components/listing/HoursCard.tsx:27, apps/web/app/(venue)/_components/listing/HoursCard.tsx:101 | apps/web/app/(venue)/_tests/hours-card.test.tsx (new): a refused save clears the green line |
| p13n10 | /venues/:id hours: "Not set" above a full week of times when no source is held | "From another source: check and save" | apps/web/app/(venue)/_components/listing/HoursCard.tsx:33 | apps/web/app/(venue)/_tests/hours-card.test.tsx (new): hours without a source are not called "Not set" |
| p13n11 | /venues/:id WhatsApp card: "Almost there: send the code below" stays after it turns On | "Booking requests are on." | apps/web/app/(venue)/_components/listing/BookingCard.tsx:105 | apps/web/app/(venue)/_tests/whatsapp-card.test.tsx (new): pending to on changes the line. After pxbookterms lands (same file) |
| p13n12 | /venues/:id: "Walk-in only" saves while booking requests stay On, with no word | A line saying the two disagree, with a way to turn requests off | apps/web/app/(venue)/_components/listing/BookingCard.tsx:49 | apps/web/app/(venue)/_tests/whatsapp-card.test.tsx (new): walk-in plus On shows the line |
| p13n14 | /venues/:id/takes: after 48 hours a removed reply gets its box back on reload, then the reply is refused | "The time to reply has passed", no box | apps/web/app/(venue)/_components/takes/TakesPage.tsx:91, apps/api/src/modules/takes/views.ts:186 | apps/api/src/modules/takes/test/social.test.ts: the Take list says if a reply can still be posted |
| p13n15 | Taking a reply down and posting again tells the guest twice | One notice per Take | apps/api/src/modules/takes/social.ts:217 | apps/api/src/modules/takes/test/social.test.ts: post, delete, post gives one take_reply notice |

### pwfix38: Staff console: menu, phone width, contrast

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p14n5 | Every console page: about 15 Tab presses to reach the page | "Skip to content" link first | apps/admin/app/(console)/layout.tsx:23, apps/admin/app/globals.css:57 | apps/admin/test/unit/layout.test.tsx (new): first link goes to #main |
| p14n8 | /queue/:id: key hints inside coloured buttons can hardly be read | Contrast of 4.5 or more, light and dark | apps/admin/app/globals.css:129 | apps/admin/test/unit/contrast.test.ts (new): kbd inside primary and danger buttons |
| p14n35 | Every console page at 390 wide: 424 to 1013 wide, buttons off the screen | Menu folds, wide tables slide in their box | apps/admin/app/globals.css:57, :87 | apps/admin/e2e/specs/4-phone.spec.ts (new): no page wider than 390 |
| p14n36 | Every console page: nothing shows after a click on a slow line | "Loading" at once | apps/admin/app/(console)/loading.tsx (new) | apps/admin/test/unit/layout.test.tsx (new): the file exists and says Loading with a status role |
| p14n37 | Console menu: "X2" to "X11" | No codes; only the count | apps/admin/src/components/Nav.tsx:30 | apps/admin/test/unit/layout.test.tsx (new): no X-number in the menu |
| p15n35 | Light theme, green and red badges: contrast 4.35 and 4.15 (worked out again) | 4.5 or more | apps/admin/app/globals.css:14, :18, packages/tokens/src/tokens.css:54, :60 | apps/admin/test/unit/contrast.test.ts (new): ok, warn and bad on their backgrounds, light and dark |

### pwfix39: Staff console: sign-in and the queue

When: before the public. Kind: fix. After pwfix-staffadd lands.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p14n1 | /sign-in: after asking for a code there is no way to change the email or ask again | "Use another email" and "Send again" | apps/admin/app/sign-in/SignInForm.tsx:29 | apps/admin/test/unit/signin-form.test.tsx (new): both buttons on the code step |
| p14n2 | /sign-in/two-factor: no way out | "Sign out" button | apps/admin/app/sign-in/two-factor/page.tsx:18 | apps/admin/test/unit/signin-form.test.tsx (new): the second step has a sign-out form |
| p14n3 | Second step: the founder reads "Ask the founder to enrol one." | What to do, in words that fit the founder too | apps/admin/src/server/actions.ts:89 | apps/admin/test/unit/signin-outage.test.ts: no "Ask the founder" when the account is the founder's |
| p14n4 | /queue: a filter with no match says "The queue is clear." while items wait | "Nothing matches this filter." and a clear link | apps/admin/app/(console)/queue/page.tsx:91 | apps/admin/test/unit/queue-page.test.tsx (new): filter set and empty list |
| p14n6 | /queue/:id does not say who has taken the item | "Taken by (first name)" at the top | apps/admin/src/components/QueueBench.tsx:373, apps/admin/app/(console)/queue/[id]/page.tsx:42 | apps/admin/test/unit/queue-notes.test.tsx: another person's item shows the name. After pwfix-staffadd (names) |
| p14n7 | /queue/:id: after "e", typing goes nowhere | First box has the focus | apps/admin/src/components/QueueBench.tsx:162 | apps/admin/test/unit/queue-edit.test.tsx: focus on the first box after e and after the Edit button |
| p14n9 | /queue/:id: "price_from_minor", "starts_at", "risk tier", "Score parts" | "Price from", "Starts", plain words | apps/admin/src/components/QueueBench.tsx:235, :291, :311, :343 | apps/admin/test/unit/queue-edit.test.tsx: no label holds an underscore |

### pwfix40: Staff console: what the server refuses, in plain words

When: before the public. Kind: fix. After pwfix-staffadd lands. p14n13 first: a wrong phone number reaches the public page. New database steps.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p14n13 | /places/:id: phone "abc" and website "notaurl" save as "Done."; the public page has a dead Call link | "That is not a phone number / web address" | supabase/migrations/20261202170000_b21_01_admin_actions.sql:279 | apps/admin/test/db/actions.test.ts: place.edit refuses both. New migration replaces admin_write_place_values |
| p14n12 | Place, event, series: "violates check constraint" for a wrong value | Which box is wrong and what fits | apps/admin/src/contract/admin.ts:337, apps/admin/src/server/api/local.ts:67, apps/api/src/modules/admin/console.ts | apps/admin/test/db/actions.test.ts: a wrong status, price band and month 13 give words with no table or rule names |
| p14n15 | /places/:id and /events/:id: saving with nothing typed says "Required" | "Change something first." | apps/admin/src/server/api/index.ts:42 | apps/admin/test/unit/contract.test.ts: place.edit and event.edit without changes give those words |
| p14n16 | /places/:id history: one edit gives two lines | One line | supabase/migrations/20261202170000_b21_01_admin_actions.sql:290 | apps/admin/test/db/pwfix-history.test.ts: one place.edit adds one places_history row |
| p15n9 | /agents: the same agent can be paused twice; lift one and it is still paused with no word | "Already paused by (name)" | supabase/migrations/20261202170000_b21_01_admin_actions.sql:1292 | apps/admin/test/db/actions.test.ts: a second pause on the same target is refused. New migration |
| p14n19 (server part) | /events/:id: calling off asks for no reason and no yes; the public page says "Cancelled by the organiser." | A reason and "Are you sure?" for Cancelled | apps/admin/src/contract/admin.ts (event.edit) | apps/admin/test/db/actions.test.ts: calling an event off without a reason is refused |
| p15n6 (server part) | /takedowns/:id: Corrected takes no reason, so the record shows a dash (Remove is fixed) | "What was corrected" needed | apps/admin/src/contract/admin.ts:157 | apps/admin/test/db/actions.test.ts: Corrected without a reason is refused |
| p15n17 | /cost: "capMicroUsd must be an amount in dollars.", "less than or equal to 1000000000" | "Type an amount in dollars, up to $1,000." | apps/admin/src/components/ActionForm.tsx:98, :107, :113, :119, :125, apps/admin/src/contract/admin.ts:212 | apps/admin/test/unit/contract.test.ts: the words for a wrong amount never hold a field name |
| p14n22 | /events/series: only the dates can be changed; a wrong title, organiser, month or rule stays | Edit all fields, and remove | apps/admin/app/(console)/events/series/page.tsx:44, supabase/migrations/20261202170000_b21_01_admin_actions.sql | apps/admin/test/db/actions.test.ts: series.save changes the title; a new series.remove. Needs a new contract action |

### pwfix41: Staff console: places, events and claims pages

When: before the public. Kind: fix. After pwfix40.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p14n10 | /places: a listing filter with no name and no match shows nothing | "No place matches." | apps/admin/app/(console)/places/page.tsx:59 | apps/admin/test/unit/places-page.test.tsx (new): listing filter only, empty list |
| p14n11 | /places: the list stops at 50 with no word | "First 50 shown. Type more of the name." | apps/admin/app/(console)/places/page.tsx:58 | apps/admin/test/unit/places-page.test.tsx (new): 50 rows show the line |
| p14n14 | /places/:id: status and booking typed as code words, hours as code, a merge needs a raw ID | Lists, an hours editor and a search box | apps/admin/app/(console)/places/[id]/page.tsx:20, :24, :27, :170 | apps/admin/test/unit/place-form.test.tsx (new): selects for both, no "JSON", merge by name |
| p14n17 | ID boxes: the browser rejects the pattern, so nothing is checked | A working check | apps/admin/app/(console)/places/[id]/page.tsx:171, apps/admin/app/(console)/events/[id]/page.tsx:147, apps/admin/app/(console)/claims/DecisionForm.tsx:47 | apps/admin/test/unit/lib.test.ts: every pattern compiles with the "v" flag |
| p14n19 (page part) | /events/:id: calling off asks for no reason and no yes; the public page says "Cancelled by the organiser." | A reason and "Are you sure?" for Cancelled | apps/admin/app/(console)/events/[id]/page.tsx:113 | new apps/admin/test/unit/event-page.test.tsx: Cancelled asks for a reason and a yes |
| p14n20 | /events/:id: a free event reads "from KSh 0" | "Free" | apps/admin/app/(console)/events/[id]/page.tsx:37 | apps/admin/test/unit/event-page.test.tsx (new): price 0 shows Free, no "from" |
| p14n21 | /events/:id: history says only "update, status was"; "performers []" and raw names | What changed, old and new, in plain words | apps/admin/app/(console)/events/[id]/page.tsx:80, :100 | apps/admin/test/unit/event-page.test.tsx (new): a moved start is named; no underscore, no [] |
| p14n23 | /events/:id: a series shows as a raw ID, and nothing on this date or all dates | Series name with a link; "this date only" said by the form | apps/admin/app/(console)/events/[id]/page.tsx:80, :166 | apps/admin/test/unit/event-page.test.tsx (new): the series name shows, not the ID |
| p14n26 | /claims/:id trail: "admin.claim.reject" | "Rejected" / "Approved" | apps/admin/app/(console)/claims/[id]/page.tsx:114 | apps/admin/test/claims/claims.test.tsx: trail has no "admin." |

### pwfix42: Staff console: categories, editorial, collections

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p14n27 | /categories: two people at once, the second choice replaces the first and nobody is told | "Already sorted by (name) as Cafe" | supabase/migrations/20261209140300_ps203_place_kinds.sql:283 | apps/admin/test/db/categories.test.ts: a second set on a row no longer waiting is refused. New migration |
| p14n28 | /categories: the row just goes after a choice | "Saved: (place) is a Cafe" above the list | apps/admin/app/(console)/categories/page.tsx:78 | apps/admin/test/unit/categories.test.ts: a line above the table after a choice |
| p14n29 | /editorial: picks cannot be put in another order | Move up and Move down | apps/admin/app/(console)/editorial/page.tsx:158, apps/admin/src/editorial/contract.ts | apps/admin/test/unit/editorial-contract.test.ts: a new editorial.move action; order kept in the database |
| p14n30 | /editorial: a closed pick in a live month shows only in its row | A warning at the top naming it | apps/admin/src/editorial/rules.ts:148 | apps/admin/test/unit/editorial-rules.test.ts: live month with a closed pick gives a warning |
| p14n33 | /collections/:id: adding without the ticks is refused in raw rule text | "Tick this first: (rule)" beside the missing tick | supabase/migrations/20261208171000_ps14_collections.sql:301, :527 | apps/admin/test/collections/pages.unit.test.tsx: the missing tick is named by its box |
| p14n34 | /collections/:id rules: "trading_status = open", "doc 16" | "It is open for business" | ops/collections/collections.toml:188 | apps/admin/test/collections/collections.unit.test.ts: no rule text has an underscore, "=" or "doc". Founder loads the rules again after |

### pwfix43: Staff console: takedowns and advisories

When: before the public. Kind: fix. After pwfix40.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p15n1 | /takedowns: "remove_listing", "via venue_page", "stop_reading", "received" | "Remove a listing, from the venue page", "New" | apps/admin/app/(console)/takedowns/page.tsx:48, :50, :65, apps/admin/src/lib/countdown.ts:32 | apps/admin/test/unit/takedowns.test.tsx: no underscore in type, channel or state |
| p15n2 | /takedowns: "Recently closed" with nothing under it | "Nothing closed yet." | apps/admin/app/(console)/takedowns/page.tsx:57 | apps/admin/test/unit/takedowns.test.tsx: empty closed list says so |
| p15n3 | /takedowns/:id: tick, forget to save, act: "set the listings this request covers first" | "Press Save the listings first" | supabase/migrations/20261207121100_pex_01_activities.sql:903, apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:59 | apps/admin/test/unit/takedowns.test.tsx: unsaved ticks show that line |
| p15n4 | /takedowns/:id: a search with no match says nothing | "Nothing found for (words)" | apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:45, apps/admin/app/(console)/takedowns/[id]/page.tsx:81 | apps/admin/test/unit/takedowns.test.tsx: search words and no result |
| p15n5 | /takedowns/:id: "from a other", "not built yet (B09 and B24)", "Do it" | "from someone else", no codes, a button named after the choice | apps/admin/app/(console)/takedowns/[id]/page.tsx:54, :70, apps/admin/app/(console)/takedowns/[id]/TakedownActForm.tsx:16 | apps/admin/test/unit/takedowns.test.tsx: none of these words |
| p15n6 (page part) | /takedowns/:id: Corrected takes no reason, so the record shows a dash (Remove is fixed) | "What was corrected" needed | apps/admin/app/(console)/takedowns/[id]/TakedownActForm.tsx:6 | apps/admin/test/unit/takedowns.test.tsx: Corrected asks what was corrected |
| p15n7 | /takedowns/:id: a long event name drops below its tick box | Name beside the box, wrapping there | apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:47 | apps/admin/test/unit/takedowns.test.tsx: the pick row does not use the wrapping row class |
| p15n15 | /advisories: warn and hide for one area and day are both taken; people see both | "This area already has an advisory for those days" | supabase/migrations/20261212140000_ps30_advisory.sql:67 | apps/admin/test/db/advisory.test.ts: an overlapping one is refused. New migration |
| p15n16 | /advisories: the list does not say who raised it | "raised by (first name)" | apps/admin/app/(console)/advisories/page.tsx:38 | apps/admin/test/unit/advisory.test.ts: the name shows (raised_by is already read) |
| p15n36 | A hidden area's places stay on /explore; the console page does not say so | The console says Explore keeps them | apps/admin/app/(console)/advisories/page.tsx:63 | apps/admin/test/unit/advisory.test.ts: the page names Explore |

### pwfix44: Staff console: agents and the activity log

When: before the public. Kind: fix. After pwfix-staffadd lands.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p15n8 | /agents: failed runs are only a number | Which run, when and why | apps/admin/app/(console)/agents/page.tsx:47, apps/admin/src/server/data.ts | apps/admin/test/unit/agents-page.test.tsx (new): a failed run lists its time and reason |
| p15n10 | /agents: pausing Everything asks nothing first | "Pause everything? Tilly stops for everyone." | apps/admin/app/(console)/agents/page.tsx:102 | apps/admin/test/unit/agents-page.test.tsx (new): confirmWhen on scope all |
| p15n11 | /agents: ops sees Lift for Everything and is refused | "Only the founder can lift this" instead of the button | apps/admin/app/(console)/agents/page.tsx:88 | apps/admin/test/unit/agents-page.test.tsx (new): ops has no Lift on scope all |
| p15n12 | /agents: a venue is typed and shown as a raw ID; ended pauses do not say who ended them | Pick by name; name shown; "ended by (name)" | apps/admin/app/(console)/agents/page.tsx:78, :113, :179 | apps/admin/test/unit/agents-page.test.tsx (new): venue name shown, ended by shown |
| p15n21 | /activity: a name in Staff ID is ignored; the full list comes back | A list of staff names | apps/admin/app/(console)/activity/page.tsx:15, :30 | apps/admin/test/unit/activity-page.test.tsx (new): a wrong value never gives the full list. After pwfix-staffadd (names) |
| p15n22 | /activity: no match gives an empty table | "Nothing matches." | apps/admin/app/(console)/activity/page.tsx:51 | apps/admin/test/unit/activity-page.test.tsx (new): empty list shows the line |
| p15n23 | /activity: needs the exact start "admin." and the full ID | A list of plain action names; part of an ID works | apps/admin/app/(console)/activity/page.tsx:26, :34, apps/admin/src/server/data.ts:626 | apps/admin/test/unit/activity-page.test.tsx (new): "queue" finds admin.queue rows |
| p15n24 | /activity: advisory and booking rows do not say which area or what was decided; role changes do not name the person | Area, decision, why and the person's name | apps/admin/app/(console)/activity/page.tsx:8 | apps/admin/test/unit/activity-page.test.tsx (new): one row of each kind |
| p15n25 | /activity: stops at 200 rows with no word | "Newest 200 shown" and Older | apps/admin/src/server/data.ts:625, apps/admin/app/(console)/activity/page.tsx:70 | apps/admin/test/unit/activity-page.test.tsx (new): 200 rows show the line |

### pwfix45: Staff console: cost, weekly, moderation, bookings, quality

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p15n18 | /cost: "warn_70", "model_large" | "70% used", "Large model" | apps/admin/app/(console)/cost/page.tsx:49, :53, :115, :116 | apps/admin/test/unit/console-facts.test.tsx: no underscore on the page |
| p15n19 | /weekly: an empty week shows "0" once and "held back" everywhere else | "No plans this week." once, no tables | apps/api/src/modules/weekly/summary.ts:72, apps/admin/app/(console)/weekly/page.tsx:53 | apps/api/test/weekly/rules.test.ts: a week with 0 plans says so; small weeks stay held back |
| p15n20 | /weekly: a week in the future opens and says "not ended yet" | "That week has not started." | apps/api/src/modules/weekly/summary.ts:237 | apps/api/test/weekly/rules.test.ts: weekOf refuses a future week |
| p15n28 | /moderation appeals: only the decision shows, not the first reason | "Removed because: (reason)" | apps/admin/app/(console)/moderation/page.tsx:194 | apps/admin/test/unit/moderation.test.tsx: an appeal row shows the first reason |
| p15n29 | /bookings: an ordinary booking has no Take over button and nothing says why | One line: "Only example bookings can be taken over for now" | apps/admin/app/(console)/bookings/page.tsx:99 | apps/admin/test/unit/bookings-desk.test.tsx: a normal booking shows the line |
| p15n30 | /bookings: "Someone else on the desk has this booking" | "(First name) has this booking" | apps/admin/app/(console)/bookings/page.tsx:69 | apps/admin/test/unit/bookings-desk.test.tsx: the holder's name shows |
| p15n31 | /bookings: "human_review", "no_reply" | "Needs a person", "No answer" | apps/admin/app/(console)/bookings/page.tsx:65, :94 | apps/admin/test/unit/bookings-desk.test.tsx: no underscore in state or history |
| p15n32 | /quality: a curator can answer the founder's rows and they count as "Founder's share: 3 of 3 pass" | Only the founder's own answers count | apps/admin/app/(console)/quality/page.tsx:96, apps/admin/src/lib/handcheck.ts:84 | apps/admin/test/unit/quality.test.tsx: a founder row checked by a curator does not count (checked_by is read) |
| p15n33 | /quality: when every area is short it says "their share goes to the other areas" | "Every area is short." | apps/admin/app/(console)/quality/page.tsx:290, :320 | apps/admin/test/unit/quality.test.tsx: all areas short |
| p15n34 | /quality/sources: "never: nothing stored yet" beside 18 stored rows | "18 rows stored, no date kept" | apps/admin/src/lib/sourcequality.ts:96, apps/admin/app/(console)/quality/sources/page.tsx:64 | apps/admin/test/unit/sourcequality.test.tsx: rows stored with no date is not "never" |

### pwfix46: Website: forms

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p16m1 | Forms without scripts: "not a phone" is taken as sent | The browser refuses it (a pattern on the contact box) | apps/site/src/components/forms/FormShell.astro:18, apps/site/src/components/forms/Field.astro | apps/site/tests/forms.test.ts: the contact box has a pattern that takes phone or email only |
| p16m2 | /thanks/ opened directly: "Sent. Thanks, we've got it." when nothing was sent | "If you sent a form, we have it"; README says what a normal build does | apps/site/src/pages/thanks/index.astro:7, apps/site/README.md:78 | apps/site/tests/screen-claims.test.ts: /thanks does not claim a send |
| p16m11 | Waitlist: joining twice gives a second code; "already on the list" never shows | Words that are true each time: "Joined before? Your first code counts." | apps/site/src/components/sections/Waitlist.astro:39, apps/site/src/scripts/forms.ts:66 | apps/site/tests/forms.test.ts: the normal-build path shows that line |
| p16m13 | /takedown: if the send fails there is no other way to reach us, though it promises 24 hours | The support email on the page and in the error | apps/site/src/pages/takedown/index.astro:30, apps/site/src/scripts/forms.ts:19 | apps/site/tests/screen-claims.test.ts: /takedown holds the support address |
| p16m14 | /takedown: leaving the waitlist still needs a listing and a connection | Both optional for "Remove my waitlist details" | apps/site/src/pages/takedown/index.astro:36, :39, apps/site/src/lib/forms/schema.ts | apps/site/tests/forms.test.ts: that type passes without them |

### pwfix47: Website: phone menu, tables, button names, delete steps

When: before the public. Kind: fix.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p16m10 | Site on a phone: the header has no links to Venues, Organisers, How it works or FAQ | A menu button that works without scripts | apps/site/src/components/Header.astro:20 | apps/site/tests/e2e/a11y.e2e.mjs: at 390 wide the four links can be reached from the header |
| p16m15 | /privacy and /privacy/app on a phone: the Why column is off the screen with no sign | Rows stack on a phone, or a line says it slides | apps/site/src/pages/privacy/app.astro:313, apps/site/src/pages/privacy/index.astro:128 | apps/site/tests/e2e/a11y.e2e.mjs: at 390 wide no table is wider than its box |
| p16m12 | Site and web name "This is wrong" and "Remove or correct this" | "Report a problem", as in the app | apps/site/src/components/sections/Faq.astro:34, apps/site/src/pages/terms/index.astro:89, apps/site/src/pages/takedown-policy/index.astro:34, apps/web/app/(consumer)/takedown-policy/page.tsx:33 | new apps/site/tests/steps.test.ts: button names match the app |
| p16m18 | /delete-account: steps fit only the phone app; both "sign in again" and "email us" to stop it (the bill line is fixed) | Web steps too; one way to stop it | apps/site/src/pages/delete-account/index.astro, apps/web/app/(consumer)/delete-account/page.tsx:25 | new apps/site/tests/steps.test.ts: web steps are named, and one way to stop it |

### pwfix48: Example pages and "View as"

When: before the public. Kind: fix. Staging only: these pages are closed in the store build.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p16m3 | Example pages /trending and /sources: 404 with the switch on if built without it | Read on each visit, like the others | apps/web/app/(consumer)/trending/page.tsx:20, apps/web/app/(consumer)/sources/page.tsx:18, apps/web/app/(consumer)/trending/[placeId]/page.tsx:15 | apps/web/app/(consumer)/trending/u1.test.tsx: each page exports dynamic = "force-dynamic" |
| p16m4 | Example trending: Stage Nine Bar, Sauti Lounge and Chai na Chapo say "This place didn't load" | Each opens | packages/contracts/src/u1-fixture.ts:33, :35, :37, :58 | packages/contracts/test/data-rules.test.ts: every trending place has a place page |
| p16m5 | /u1/places/:id and /photos: every example photo is broken | Our own drawings from this site | packages/contracts/src/u1-fixture.ts:56, apps/web/next.config.ts:30 | packages/contracts/test/data-rules.test.ts: example photo addresses are on our own site |
| p16m6 | Example pages say "Updated today 6am" at 2am; Back touches the yellow line | A time that has passed; space above Back | packages/contracts/src/u1-fixture.ts:109, :178, apps/web/app/(consumer)/u1/PlaceDataView.tsx:41 | packages/contracts/test/data-rules.test.ts: no example time is after now |
| p16m7 | A closed page's tab says "View as (staging)" or "Trending in Nairobi" (seen again) | The page-not-found title | apps/web/app/(consumer)/view-as/page.tsx:11, apps/web/app/(consumer)/trending/page.tsx:13, apps/web/app/(consumer)/sources/page.tsx:12 | apps/web/app/(consumer)/view-as/view-as.test.tsx, apps/web/app/(consumer)/trending/u1.test.tsx: closed, so no own title |
| p16m8 | /view-as: text and cards touch the screen edge | Normal side margins (add c-wrap) | apps/web/app/(consumer)/view-as/page.tsx:25 | apps/web/app/(consumer)/view-as/view-as.test.tsx: the outer box has c-wrap |
| p16m9 | /view-as/guest/x!: one raw line, "That is not a plan link." | Goes to the normal page for a wrong link | apps/web/app/(consumer)/view-as/guest/[code]/route.ts:11 | apps/web/src/consumer/test/viewas.test.ts: a wrong code sends to the plan-link page |

### pwfix49: Parties: small faults

When: before parties are switched on. Kind: fix. Only with the parties work (pwalk7 B1, M1 to M6). May take two hours: split web from phone if so.

| Fault | Page, and what is seen | What should be seen | Where | Test that must fail first |
| --- | --- | --- | --- | --- |
| p7m1 | party/new has no area; the invite says only "Location" | an area to pick; the invite names it | apps/web/app/(guest)/party/_components/NewParty.tsx:126, apps/mobile/src/features/party/screens/NewParty.tsx:84, apps/web/app/(guest)/party/_components/GuestParty.tsx:116 | apps/web/app/(guest)/party/_tests/pages.test.ts: form sends areaId, invite shows the area |
| p7m2 | party/new: a question typed but not Added is dropped on Create | it is sent with the party | apps/web/app/(guest)/party/_components/NewParty.tsx:91, apps/mobile/src/features/party/screens/NewParty.tsx:30 | apps/mobile/src/features/party/__tests__/screens.test.tsx: type a question, tap Create, body holds it |
| p7m3 | phone party/new: closing half-way drops everything typed | ask before closing, or keep the draft | apps/mobile/src/features/party/screens/NewParty.tsx:21 | apps/mobile/src/features/party/__tests__/screens.test.tsx: type a title, close, the app asks first |
| p7m4 | open party page keeps the old address and answers; the web page checks only while waiting | fresh when the page is opened or looked at again | apps/mobile/src/features/party/screens/Party.tsx:41, apps/web/app/(guest)/party/_components/GuestParty.tsx:67 | apps/mobile/src/features/party/__tests__/screens.test.tsx: change the address, come back, new address shows |
| p7m5 | web "Open the guest page" asks the host for a number and an RSVP | "You're the host" | apps/web/app/(guest)/party/_components/GuestParty.tsx:60, apps/web/app/(guest)/party/_components/NewParty.tsx:84 | apps/web/app/(guest)/party/_tests/pages.test.ts: signed-in host sees the host card, no RSVP form |
| p7m6 | phone party: a refused guest reads "Maybe" in bold, then "The host said no this time." | the host's no first, not the old answer | apps/mobile/src/features/party/screens/Party.tsx:116-120 | apps/mobile/src/features/party/__tests__/screens.test.tsx: declined guest sees no "Maybe" or "Going" title |
| p7m7 | phone party: a guest cannot change their answer | a Change button while RSVPs are open | apps/mobile/src/features/party/screens/Party.tsx:111-122 | apps/mobile/src/features/party/__tests__/screens.test.tsx: guest taps Change, picks Can't go, it is sent |
| p7m8 | web invite says "Plus-one welcome" when two or more are allowed | "Bring up to 2" | apps/web/app/(guest)/party/_components/GuestParty.tsx:108 | apps/web/app/(guest)/party/_tests/pages.test.ts: two allowed shows the number |
| p7m9 | phone WhatsApp invite gives only "Saturday", no date | "Saturday 9 January" | apps/mobile/src/features/party/logic/party.ts:109 | apps/mobile/src/features/party/__tests__/logic.test.ts: partyInvite holds day and month |
| p7m10 | phone parties, signed out: "Something went wrong" | "Sign in to see your parties" with a button | apps/mobile/src/features/party/screens/Parties.tsx:31,43 | apps/mobile/src/features/party/__tests__/screens.test.tsx: signed out shows Sign in, no error |
| p7m11 | web party link, signed out: an off or over party says "This link has expired" (same page on purpose for all dead links) | words true for all of them: "This link doesn't work any more. Ask the host." | apps/api/src/modules/parties/routes.ts:185-186 | apps/api/test/parties/parties.test.ts: off, over and unknown links give the same new words |
| p7m12 | party/new has no reply-by date and no guest limit | both, optional (the API has a reply date already) | apps/web/app/(guest)/party/_components/NewParty.tsx:128, apps/mobile/src/features/party/screens/NewParty.tsx:91 | apps/mobile/src/features/party/__tests__/screens.test.tsx: reply date picked is sent as rsvpDeadline |

## Faults a named task already covers

- p15n26 and p15n27 (`/staff`): pwfix-staffadd.
- pwalk15 B3 and M4: pwfix-staffadd.
- The promises on the venue home and on the website (menu, photos, bookings list): pxvenwords, named in `docs/OPEN-ITEMS.md`.
- Blocking a person on the phone: pxblock, named in `docs/OPEN-ITEMS.md`.
- Home page promises on the website (U57 to U60, U87, U88): pm6.

No branch was found for pxvenwords, pxblock or pm6. The orchestrator should check that they are still planned.

## Found fixed

- p2m16: /sign-in: the terms and privacy links now open a new tab, so the number and tick stay
- p2m21: Every page foot: Terms link now beside Privacy
- p4m4: Old page gone; it now leads to the night's Square up, where shares follow each change
- p4m11: Booking page: "3 people are coming now, and the table is for 4. Tell them."
- p8m3: needs: "Saved, with your yes" showed before a second need was saved
- p10m2: read in code only: the plan's address is kept and opened after sign-in (pvlink)
- p10m23: the form now starts at the plan's own start (seen: 7:00pm for a 7pm plan)
- p14n18: Corrections took up to 10 minutes to show
- p14n24: The typed reason was lost after an error
- p14n32: A hidden venue stayed on the public collection for a while
- p15n13: A new advisory took over 5 minutes to reach Today

## Questions for Nilay

1. (p2m4) **Plus page.** Group has a price (KES 799), but nothing says who it is for. Say who, or hide the column until it is decided? My advice: hide it.
2. (p3m15) **Budget after a place was added.** A friend saves a low budget late, and the place gets no note. The code does this on purpose, so nobody can guess whose budget it is. Keep it, or show one general line: "Some places may not fit everyone"? My advice: the general line.
3. (p4m20) **Website with no internet.** The night page shows the browser's own error. Should the website keep a copy for offline use? My advice: not now; the phone app does this.
4. (p5m4) **Guest and the bill.** A guest who must pay reads "Someone in the plan". May they see the first name of the person who paid? The same page already lists the names under "Who's coming". My advice: yes.
5. (p5m16) **Guest who answers twice.** A guest who clears the browser is counted twice. Is a hint enough ("Already answered? Ask the organiser to take the old one off"), or should the page ask? My advice: the hint.
6. (p6m6) **Follow invites.** When someone accepts, the inviter is not told, and a link cannot be cancelled. Add a notice? Add "Cancel this link"? My advice: both, after the friends' test.
7. (p6m15) **Tastes on the web.** Tastes picked at sign-up can be changed only in the phone app. Add them to Me on the web now, or later? My advice: later.
8. (p10m5) **Closing time at night.** A plan made at 2:30am suggests that voting closes about 5:30am. May a suggested time fall at night? My advice: never between 11pm and 9am, if the plan is later.
9. (p12m7) **Two names for one thing.** In Me, "Want to go" opens "Saved places", and "Groups" opens "Crews". Which words? My advice: "Want to go" and "Crews", on both the row and the page.
10. (p13n13) **Venue staff.** The draft venue terms say "You can add staff". No page does that. Build it, or take the line out? My advice: take it out for now.
11. (p14n25) **Claims from the app.** Staff see only "Signed-in app user". May they see the claimant's first name? My advice: yes, first name only.
12. (p16m16) **Privacy notice for the web app.** The full notice on the website speaks of phones and plan links only. The web app shows a short summary with no company and no contact. May the full notice cover the web app too? This needs the lawyer.

One more, for whoever runs the server: is `WA_WITH_API` on there? If it is off, every venue page fails after sign-in (fault Nf, pwfix36).

## Line for STATUS.md

24 Dec 2026: the closing walk (pwalk17b) is done on `1c6f4ed8b`. Finish line not met. Friends' test: no blocker, one major (contacts on the web, pwfix1). Before the public: pwalk15 B3 and M4, fix ready in pwfix-staffadd. 297 small faults are in 48 tasks, 12 questions wait for Nilay, and 8 held-back privacy faults need a private way. Next: pwfix1, then land pwfix-staffadd, then Nilay's walk on a real phone (PF39).

## Done when

- **Every open minor is in a task, in the questions, or named as covered: done**, except pwalk13 N1, which is held back.
- **Every page on main is in the table for each person who can reach it: done.** 149 rows; pages that work as one are joined in one row. Eight page addresses are new since the first walks: `/child-safety`, `/community-rules`, `/delete-account`, `/takedown-policy`, `/me/want-to-go` and `/api/places/[id]/refresh` on the web app, and `/community-rules` and `/takedown-policy` on the website. They were walked here.
- **The first line says whether the finish line is met, and on which sha: done.** It is not met.

## Known limits

- Not covered by any part: a real phone, a real venue, joining by WhatsApp message.
- The phone app was walked as its web build. Pages with only small faults were opened, not walked step by step.
- Most small faults were checked by reading the code, not on a screen.
- The phone app said "Sign in first" a few times when it was reloaded every two seconds. It did not happen again at a normal pace (fault Ne, pwfix23).
- **The code day for a venue claim** (pwalk13 M2). Nobody can finish a claim while the terms are a draft. The fix is on main.
- **The message after a website form is sent.** Only the pages were opened.
- **The second step of staff sign-in.** It needs an authenticator app set up.
- **The photo address of a place.** The made-up data has no place photo today.
- **Tilly's answers** came from the built-in rules, not from a live model.

## What is left

1. Land pwfix-staffadd, then walk `/staff` and `/activity` once.
2. Build pwfix1 and check it. Then the friends' test has no open blocker or major that this walk knows of, apart from the held-back ones.
3. Check the eight held-back faults, privately.
4. Nilay's walk on a real phone: `docs/quality/WALK-FOR-FOUNDER-2026-12.md`.

## Founder said

Nothing beyond the brief.
