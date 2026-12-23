# pwalk11, round 1: phone app, the night, the bill, Takes and Activity

Commit walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (branch `oracle/stack-1224a`, not on main yet).

**Blockers: 0, Majors: 3, Minors: 7**
**Rows walked: 7 of 7**
**To walk again: 3**

Walked on 24 Dec 2026 (Nairobi) in the app's web build at 393 x 852 with touch. Four made-up people each had their own browser profile, and one guest came by link.

## Rows

| Page | Person | Result | Picture | Only a real phone can prove |
| --- | --- | --- | --- | --- |
| `plan/[planId]/directions` | Juma, Fatuma, Nia | minor (1, 2, 3) | none | maps, ride and call apps opening; the calendar file; the share sheet |
| `plan/[planId]/square-up` | Nia (paid), Juma, Fatuma, Kip, guest Lulu | **major** (A, B), minor (4, 5) | `pwalk11/1-custom-boxes-gone.png`, `pwalk11/2-leavers-unnamed.png` | copy, WhatsApp opening, the M-Pesa step itself |
| `(tabs)/activity` | Juma, Fatuma, Nia | minor (6) | none | push, opening from the lock screen, haptics |
| `seen (user, people, crews)` | Juma | right | none | haptics; contacts are never read here |
| `plan/[planId]/home-safe` | Juma, Fatuma | minor (7). AGAIN after pxnight2 | none | the two alerts on the lock screen, the app killed by the phone, calls to 999 and 112 |
| `plan/[planId]/take` | Juma, Fatuma, Kip | **major** (C). AGAIN after pftakem | `pwalk11/3-undo-then-refused.png` | microphone, camera and photos, the location check |
| `seen (feed, take, write, takes)` | Kip, Fatuma, Juma | **major** (C, the same fault, counted once). AGAIN after pftakem | same as above | the same as the row above |

## Majors

### A. Square up, Custom: the amount boxes vanish, so a wrong amount can't be corrected

- **Do:** open Square up, type a bill of 4000, pick Custom, type 4500 for Juma.
- **See:** "The fixed amounts add up to more than the bill." Every amount box is gone. Going to Even and back does not help. Taking Juma out brings the others' boxes back; putting Juma in again hides them all.
- **Way out:** raise the bill to a false total, correct the amount, then put the bill right. Reloading starts from nothing.
- **Should see:** the message with the boxes still there.
- **Where:** `apps/mobile/src/features/night/screens/SquareUp.tsx`, "Who pays what": the boxes are drawn only when `answer.ok`.
- **Repeated:** by Nia and by Kip, on two plans.

### B. Square up: someone who leaves the plan while owing becomes "Friend"

- **Do:** Nia shares a bill of KSh 1,003 between five. Kip leaves the plan, then Fatuma does. Nia opens Square up.
- **See:** "Friend, Not paid yet, KSh 201" and "Friend, Not paid yet, KSh 200". Nia can't tell who owes what, and Juma sees the same. "Share on WhatsApp" says "Friend KSh 201, Friend KSh 200". "Send a reminder" opens WhatsApp with "Hi , a reminder to send your KSh 200". A reminder is also queued for Kip, who now gets "This plan isn't open to you" on that page.
- **Should see:** their first names, and no in-app reminder to someone who can't open the bill.
- **Where:** same file, the `?? "Friend"` fallbacks. Names come only from the plan's present members (`logic/card.ts`).
- **Repeated:** with Kip, then with Fatuma.
- **How they left:** through the API. The phone app only offers "Can't make it", which keeps the name. The web app does offer leaving (`apps/web/src/consumer/plan/PlanHome.tsx`, `removeMember`).

### C. Takes: after Undo, the same Take can't be posted for 30 days

- **Do:** write a Take, tap Post, tap Undo within 10 seconds, then tap Post again.
- **See:** "You already have a Take here. Edit that one, or post a new one from 2027-01-22." There is nothing to edit: the Take was deleted and "Yours" is empty.
- **Should see:** the Take posted. Undo keeps the words in the form for that purpose.
- **Where:** `apps/api/src/modules/takes/takes.ts`, about line 292: the 30-day check also counts deleted Takes. By the code, Delete followed by a new Take meets the same check; that was not walked.
- **Repeated:** three times at three places, by Juma and Kip.
- **Note:** the undone Take did leave public view. This is a server rule, so check that pftakem covers it.

## Minors

1. **Directions:** after "No, I didn't go" the app says "we won't ask about this one again". The night card still asks "How was Ndizi Grill?". (`Night.tsx`, `take-prompt`)
2. **Directions:** a plan that was called off still asks "How long does it take you to get there?". The plan was set to called off by SQL.
3. **Directions:** with the API cut off, a plan never opened on this phone says "That didn't work on our side", not that there is no connection. Seen once.
4. **Square up:** when the payer says "It hasn't arrived", the friend's page goes back to "You pay Nia KSh 201" with no word why. They may think their tap was lost.
5. **Square up:** once all is settled, the page still says "Tap their name once the money is in your M-Pesa".
6. **Activity:** opened offline, then "Try again" once online: the list comes back, but the moderation notice stays missing and its error stays on screen. (`activity/index.tsx`: the button reloads the list only)
7. **Home safe:** switched on after the night has ended, it says "First check at 10pm", a time already gone.

## What was right

- **Directions:** the address is shown as text, online and offline. The page never asks for location, so there is nothing to refuse. Google Maps, Apple Maps, Uber, Bolt and Little each opened a link.
- **Square up:** even, tip, custom and by item all add up to the bill, also for 1,003 by five. Paid offline says so and can be tried again. Cash, "not received", let off, a guest, all settled and "the person who paid has left" read correctly. The list reads itself again every 15 seconds (from the code).
- **Activity:** each item opened its screen. A plan that is gone says "This plan isn't open to you". The notice is readable, and the appeal keeps its text offline and then says it was sent.
- **People:** follow, unfollow, followers and crews work. A private person's Takes are not shown.
- **Blocking (known):** the person is asked "Block Zawadi?" with the promise that they won't see each other. After Block they read "Blocking opens soon. You can report this person now." Nothing is blocked, and "Following" stays.
- **Home safe:** an "I'm home" tapped offline said the crew had not been told, was still there after a reload, and was sent on the next opening. One tapped just before closing arrived. Nothing was lost without a word.
- **Feed:** the empty feed, offline, react, comment, edit, delete, comments off and report work. "Takes near you open soon" is said plainly.

## Seen, but left to pftakem and not counted

- Text is lost without a word on the phone's Back and on a restart. The X on the page does ask first.
- The night card says "One tap to rate", but the star is not carried into the Take.
- Voice asks for the microphone and records. Only then does it say "Voice notes open soon".

## Not covered

- **Dark theme:** not looked at for the profile, people and crews views, or for one Take.
- **Keyboard:** tabbed through on directions only; all its controls were reached.
- **Slow connection:** Square up and the Takes feed. Both show a loading state first.
- **Laptop width:** not for the phone app.
- **Browser console:** no crash of a page. A warning about two missing web addresses comes from the local build.
