# pwalk6, round 1: web, a member's own pages

Commit walked: `7debf0ce3f0a9b51eb15a460d718582e29dbda85` (branch `oracle/stack-1224d`).

**Blockers: 1, Majors: 9, Minors: 15**
**Rows walked: 12 of 12**
**To walk again: 8**

Walked on 24 Dec 2026 in a real browser at 393 x 852 with touch, then each page once at 1440 x 900, then once in the dark theme. Four made-up people (Wanjiru, Juma, Fatuma, Kip) each had their own browser profile. A signed-out visitor had another. No page scrolls sideways, and the dark theme is readable on every page.

None of the tasks named in Table B is in this commit. So all 8 rows of Table B were walked and are marked AGAIN.

## Rows

A letter is a blocker or major below. A number is a minor below. Each fault is counted once, even when it shows on two rows.

| Page | Person | Result | Picture |
| --- | --- | --- | --- |
| **Table A** | | | |
| `/activity` | Juma, Fatuma, Wanjiru, visitor | **major** (B, C), minor (1, 2, 3) | `pwalk6/m1-show-more.jpg`, `pwalk6/m2-walk-in-dead.jpg` |
| The photo of a Take | Wanjiru, Juma, Kip, visitor | right (see H for the page around it) | none |
| `/seen` | Juma, Wanjiru, Kip, visitor | **major** (I), minor (4) | none: the page is simply empty |
| `/seen/find` | Juma, Fatuma, Wanjiru, visitor | **major** (D), minor (5) | `pwalk6/m3-no-unfollow.jpg` |
| **Table B** | | | |
| `/me` | Juma, Fatuma, Wanjiru, visitor | **major** (E, G), minor (14, 15). AGAIN after pxanyage | `pwalk6/m4-saved-not-saved.jpg`, `pwalk6/m6-want-to-go.jpg` |
| `/me/privacy` | Wanjiru, Fatuma, Juma, visitor | **blocker** (A), **major** (F), minor (8, 9). AGAIN after pxdel | `pwalk6/b1-food-needs-lost.jpg`, `pwalk6/m5-switches-read-off.jpg` |
| `/me/privacy`, delete my account | Fatuma | right. AGAIN after pxdel, pxneworg, pfgapm | none |
| `/takes` | Juma, Fatuma, Kip, visitor | minor (10). AGAIN after pftakem | none |
| `/takes/new` | Juma, Fatuma, Wanjiru, visitor | **major** (J), minor (11, 12). AGAIN after pftakem | none, held back |
| `/takes/[takeId]` | Juma, Fatuma, Kip, visitor | **major** (H). AGAIN after pftakem | `pwalk6/m7-own-take-not-found.jpg` |
| Invite link to follow a friend | Kip, Juma, visitor | **major** (I, counted once), minor (6, 7). AGAIN after pvlink | none |
| Sign out, sign out everywhere, coming back later | Fatuma, Juma | minor (13). AGAIN after pxrefresh | none |

## Blocker

### A. `/me/privacy`, Food needs: adding one need deletes the others, a nut allergy included

- **Do:** with "Nut allergy" saved, open Privacy and your data. Tap "Food needs. Add or change what you saved". Tick Halal, tick the yes, Save.
- **See:** nothing is ticked when the card opens, so the saved allergy looks as if it was never there. After Save the page says "Saved, with your yes." The nut allergy is gone from the server. Only Halal is left.
- **Also:** Save with nothing ticked says "Saved, with your yes." and changes nothing.
- **Should see:** what is saved, already ticked. Adding one keeps the rest.
- **Why a blocker:** the person believes places are filtered for nuts, and they are not. The plan page has a like fault, which pwalk10 rated major. The orchestrator may want one rating for both.
- **Where:** `apps/web/app/(consumer)/me/privacy/_parts/PrivacyConsents.tsx:132` (`openFood` starts from an empty list). The server replaces the lists it is sent: `apps/api/src/modules/users/routes.ts:114-134`.
- **Tried twice:** Wanjiru, Fatuma. Picture: `pwalk6/b1-food-needs-lost.jpg`.

## Majors

### B. `/activity`: "Show more" always fails

- **Do:** have more than 30 items. Go to the end and tap Show more.
- **See:** "Check the query." Nothing loads, however often it is tapped. Older items can't be reached.
- **Should see:** the next items.
- **Where:** `packages/contracts/src/notify.ts:90` allows 80 characters for the place in the list. The one the server makes (`services/notify/src/api.ts`, `listActivity`) is about 90. The phone app uses the same contract; it was not tried here.
- **Tried twice.** Picture: `pwalk6/m1-show-more.jpg`.

### C. `/activity`: "Walk-in places" goes nowhere when tapped

- **Do:** organise a plan with no table. Two hours before, Activity says "No table yet for dinner. These places take walk-ins." under Needs you. Tap it.
- **See:** no page opens. The item is marked read and drops to Earlier. No places are shown.
- **Should see:** the places, or at least the plan.
- **Where:** `apps/web/src/consumer/activity/model.ts:14-24`, the list of links the web knows, has no `/walk-in`. By the code, `/help-book`, `/here` and party links are missing too. The notice is sent from `apps/api/src/modules/plans/timers.ts`, about line 206.
- **Tried twice:** Juma, Fatuma. Picture: `pwalk6/m2-walk-in-dead.jpg`.

### D. `/seen/find`: a follow can't be undone

- **Do:** tap Follow next to a person by mistake, or change your mind later.
- **See:** the button turns into the plain word "Following". There is no Unfollow there, on Seen, on Me or anywhere else on the web.
- **Should see:** a way to unfollow. The server already has one (`packages/contracts/src/routes.ts:346`).
- **Where:** `apps/web/app/(consumer)/seen/_components/SeenPages.tsx:242`.
- **Tried twice:** Juma, Fatuma. Picture: `pwalk6/m3-no-unfollow.jpg`.

### E. `/me`: clearing the name or the handle says "Saved." and saves nothing

- **Do:** empty the Handle (or First name) and tap Save.
- **See:** a green "Saved." with the field empty. Reload, and the old one is back. Someone who takes their handle off believes it is off.
- **Should see:** the handle removed, or words that say it can't be empty.
- **Where:** `apps/web/src/consumer/me/Me.tsx`, `save()`, about lines 86-101. It sends only filled-in fields, then always says "Saved."
- **Tried twice:** Juma (both fields), Wanjiru (handle). Picture: `pwalk6/m4-saved-not-saved.jpg`.

### F. `/me/privacy`: when the answers can't be loaded, switches that are on show as off

- **Do:** say yes to Notifications and WhatsApp reminders. Open the page while the server can't be reached.
- **See:** "We couldn't load your consents. Reload the page to try again." Below it, "What else you allow" shows those switches as off, and they look usable. "Who sees what" is missing with no word about it. There is no Try again button.
- **Should see:** no switches until the real answers are known, and a Try again button. A consent page must not show an answer the person did not give.
- **Where:** `apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx:73-83`, where both failures are dropped.
- **Tried twice.** The right answers come back once the server does. Picture: `pwalk6/m5-switches-read-off.jpg`.

### G. `/me`: a member can't see the places they saved

- **Do:** save a place. Open Me. Tap "Want to go 1".
- **See:** nothing happens. The number is all there is. No page on the web lists a member's saved places. A signed-out visitor does get the list on `/me`, so signing in takes it away.
- **Should see:** the list. The Groups row is dead in the same way.
- **Where:** `apps/web/src/consumer/me/Me.tsx:125`.
- **Tried twice:** Juma, Fatuma. Picture: `pwalk6/m6-want-to-go.jpg`.

### H. `/takes/[takeId]`: a Take for friends can't be opened by the writer or by the friend

- **Do:** set Takes to Friends or Only me. Post one. Tap "See your Take". Or, as a friend, tap Open on it in Takes.
- **See:** "We can't find that page. It may have moved or closed." The writer sees this about a Take they posted seconds ago.
- **Should see:** the Take, for those who may see it.
- **Where:** `apps/web/app/(consumer)/takes/[takeId]/page.tsx` loads the Take without the person's sign-in, through `loadTake` in `apps/web/app/(consumer)/takes/_lib/takes.ts:58`. Its photo goes the same way (line 147). The server itself answers the friend correctly.
- **Tried twice:** Kip and Juma as writers, Fatuma as the friend. Drop this if pftakem covers it. Picture: `pwalk6/m7-own-take-not-found.jpg`.

### I. `/seen` and the invite page: friends' nights out are promised and never appear

- **Do:** two people follow each other and go out on a plan. One taps "We're here". The other opens Seen.
- **See:** nothing about it. The page says "Where your people have been", Me says "Where friends went", and the invite says "Their Takes and nights out show in Seen."
- **Should see:** the visit, if the person agreed to share it, or no promise of it.
- **Where:** `apps/api/src/modules/plans/happened.ts:83` stores the visit as not shared. I found nothing on the server, the web or the phone that ever marks a visit as shared, and Seen shows only shared ones (`apps/api/src/modules/seen/feed.ts`).
- **Also:** visits go to people who follow each other by default. Someone who follows by an invite link is followed by nobody back, so for them the invite's promise fails even once sharing works.
- **Tried twice:** Juma and Wanjiru each tapped "We're here". No picture: the page is just empty.
- **For the fixer:** a visit shows where a person was. Sharing must stay their choice. Do not fix this by sharing all visits.

### J. `/takes/new`: privacy fault, details held back

- **Severity:** major. Drop it if pftakem covers it. The hand-over asks for a private way to pass on the rest.

## Minors

1. `/activity`, server stopped: the same error shows twice.
2. `/activity`, "Tap to say you're home safe" opens the plan, which has no such button. It is one more tap away, under "Open the night", and far down.
3. `/activity`, "Repeat the last plan in one tap" opens an empty new plan.
4. `/seen`: a visit (marked shared by hand, see I) shows its date as "2026-12-24" and its kind as "restaurant", as stored.
5. `/seen/find`, empty: "Start a plan or a crew" has no link, and a crew can't be made on the web.
6. Invite: when someone accepts, the inviter is not told and has no way to follow back. The link can't be cancelled.
7. Invite, wrong link: an error with "Try again", which can never work. No other way on.
8. `/me/privacy`, Contacts on the web: "Find my friends" turns the switch on and then nothing happens. It speaks of "your phone".
9. `/me/privacy`: "Saved" and error notes show at the top, off screen for anyone using a lower switch. When a save fails, the switch goes back with no visible reason.
10. `/takes`: a reaction that fails goes back, but the message is at the very end of the list, far off screen.
11. `/takes/new`: with a keyboard the stars can be reached, but nothing shows which one is chosen by the focus (`Composer.tsx:420-421`).
12. `/takes/new`: a file that is not a picture gives "Some photos didn't upload" with no reason.
13. Sign out everywhere: the other browser lands on "Welcome back" with no word on why.
14. `/me`, server stopped: the "Signed in on" card is empty, with no words.
15. `/me`: tastes picked at sign-up can't be changed on the web.

Seen, already written down elsewhere, still there: "How was it? Rate it in one tap" opens a plan with nothing to rate (pwalk4, minor 6). Posting again after undo or delete is refused for 30 days (pwalk11, C).

## What the second walk should look at

These are not counted. The tasks may already cover them.

- **pxanyage:** `/me` still has the "I'm 18 or older" switch. It saves, and it goes back when offline.
- **pftakem:** text typed in a Take is lost without a word on leaving by the menu or Back (Close does ask). The Take page has no edit, comment or report.
- **pxdel, pxneworg, pfgapm:** while a deletion waits, the group is not told and the plan says "Someone is organising". The bill says "You pay Friend". After "Keep my account" the switches need a reload. Once the account is gone the plan has no organiser and nobody is told.
- **pvlink:** the invite link, after the sign-in it asks for, did come back and work.
- **pxrefresh:** when the answer to a renewal is lost, Me looks half signed in, then the person is signed out.

## What was right

- **All pages:** empty, signed-out and server-stopped states each say something, and signed-out ones give a next step. `/activity` and `/takes` on a slow line show that they are loading (ready in 12 and 9 seconds with nothing stored).
- **Activity:** the other items open the right page. A plan that is gone says so and leads to Your plans. Mark all read holds after a reload. An appeal typed offline is kept and then sends.
- **Photo of a Take:** public ones open. Private, missing, deleted, or belonging to another Take: not found.
- **Takes:** a double tap posts once. A 32 MB photo is made smaller and accepted. Delete asks first, and the friend sees it gone. More Takes loads, and the place in the list is kept after Open and back.
- **Find friends and invite:** no phone number is shown. Signed out, the invite leads to sign-in and back. Your own link and a cut link say so.
- **Me and privacy:** a taken or short handle is refused. An offline save says so. Yes and no survive a reload. Turning health facts off deletes them. The data download holds only the person's own data.
- **Delete my account:** clear words, DELETE typed, the date shown, other devices signed out. Keep my account brings everything back. After the date the account is gone, and Takes stay without a name when that was chosen.
- **Sessions:** sign out clears the browser. Coming back after 20 minutes, and two tabs at once, both stay signed in.

## How it was made to happen

- Times of plans, the deletion date and one shared visit were moved by hand in the test database. So were 45 made-up Takes, some notices and one moderation notice.
- "Server stopped" and "answer lost" were made in the browser by refusing or dropping the calls.
- `/seen/find` has no search, so "nobody found" could not be tried.
- Not tried: an invite past its 30 days, a real phone, a screen reader, blocked people, the slow line on the other pages.
