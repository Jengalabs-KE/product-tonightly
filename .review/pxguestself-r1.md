Round: 1
Findings: 11
Blockers: 0
Majors: 5
Minors: 6
Tests: pass

Reviewed: `origin/claude/pxguestself-join-bug-e79ume` at `03886410d`, merged locally with `origin/main` at `d826d8c9c` (clean merge, not pushed). `main` moved to `2331776c4` during the review. It still merges cleanly and touches none of the same files.
Reviewer: a fresh session that did not build this.

**Not ready to land.** The takeover rule in the API is careful and holds. What is around it does not yet meet the three musts.

## The musts

| Must | Result |
|---|---|
| The join fault is closed on the web | **Not met.** A first tap, and joining by code, now work. Two ways to stay a nameless guest are left (findings 3 and 4). |
| The join fault is closed on the phone | **Not met.** The phone app is unchanged and still counts the person twice (finding 2). |
| A guest sees and changes only what belongs to them | **Met.** Only a guest's own token opens or moves a place. A guest's id, another plan's token and an old token after a link reset do nothing. A used token stops working. Tokens never reach the page. |
| No one can take another person's place in a plan | **Not met on a shared browser** (finding 1). Met everywhere else that was tried. |

## Findings

1. [major] `apps/web/app/(guest)/guest-api/join/route.ts:29`, `apps/web/app/(guest)/_components/guest/GuestApp.tsx:96,317`, `apps/web/src/consumer/plan/PlansList.tsx`. **On a shared browser, one person's place becomes another's, with no question asked.** The site treats every guest place the browser holds as belonging to whoever is signed in. The first person has no account, so they have no sign-out; their place stays in the browser for up to 30 days. Tried on the API: "Amani" was a guest, a different account then joined, and Amani was gone from the plan. The count stayed at 2 when it should have gone to 3. Votes, photos and their part of the bill go the same way. Food needs and allergies go too when the account has said yes to keeping its own, although Amani never agreed to that. On `main`, joining by code left Amani's place alone. The builder lists this as a known limit, but it is one of the musts. It cannot be undone, and neither person is told. Fix: ask before anything moves: "This browser is already on the plan as Amani. Is that you?" Move the place only on a yes. On a no, join as a new person and leave the guest place as it is. The API should move a place only when the request says the person confirmed it, so that no page can skip the question. Do it for the link and for the code. Test yes, no and no answer.
2. [major] `apps/mobile/src/features/plan/screens/Plans.tsx:80`. **The phone app still counts the person twice.** Someone who says "I'm in" from the link in a browser, then types the code in the app, is on the plan as a guest and as a member. Nothing in the app changed, and the app has no proof of the browser's place. The builder says this openly. The brief asks for web and phone. Fix: this needs a decision first. One safe way: after joining in the app, the person opens the link once from the app, and the page hands over that browser's place after the same question as in finding 1, using a short-lived, single-use proof. Matching by name is not safe. If Nilay accepts the limit for now, write that down and have the app say "Already said you're in from the link? Ask the organiser to remove the guest."
3. [major] `apps/web/app/(guest)/_components/guest/GuestApp.tsx:210`, `Parts.tsx:81,116`, `IDecideGuest.tsx:96-99`. **Someone who joined as a guest, then signed in, stays a guest on the link page, and the page says they do not.** It reads "You're signed in as Zuri, so your answer counts as you", but their answer still belongs to the guest. Pressing their own answer again does nothing, because a chosen answer ignores the tap. The only ways out are to change the answer or to type the code on Plans, and the page mentions neither. Tried on the mounted page: the pick was pressed again and no call was made. The plan is also missing from their account. Fix: when someone is signed in and this browser holds a guest place, show "You're on this plan as Amani" with a button "That's me, move it to my account". It can be the same question as in finding 1. Show "counts as you" only when it is true.
4. [major] `apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:223,234-236`. **On an "I decide" plan, a signed-in person who suggests a time or a place is still added as a nameless guest.** Only Yes and No check for a sign-in. Finding and suggesting do not. Tried on the mounted page: with someone signed in, "Suggest this time" sent the guest join and then the guest suggestion. The organiser sees "Guest", the guest takes a place on the plan, and the same page says the answer counts as them. A Yes or No afterwards puts it right; without one it stays. Fix: join them as themself first, then save the suggestion as theirs. The API has no way for a member to suggest, so add one, or send signed-in people to a Yes or No first and say so.
5. [major] `apps/web/app/(guest)/_lib/guest/asSelf.ts:29`. **On a plan where the organiser lets people in, "I can't make it" is sent as a request to join, and then counts as coming.** The join goes in as "in", and the code stops at "Asked to join" without saving the No. Tried with the page's own code and a real database: the person tapped "I can't make it", the organiser approved the request, and the person was counted as going. The page does say "Asked to join", but not that their No was lost. A vote is dropped the same way. On `main` this tap was refused with "Ask the organiser to add you", and nothing was recorded. Fix: a No from someone who is not on the plan must never create a request. Say "You're not on this plan yet, so there is nothing to cancel." For a Yes or a vote, say that the answer was not saved.
6. [minor] `apps/web/app/(guest)/_lib/guest/asSelf.ts:38`. A member who had said they can't come, then taps Pass or Maybe on a place, is marked as coming. Tried: the count went from 1 to 2 for both. A guest in the same spot is refused with "You said you can't make it. Tap I'm in to vote." Fix: only In brings them back; otherwise show those words.
7. [minor] `apps/api/src/modules/plans/routes.ts:420`. On a full "I decide" plan a guest's No is heard, but a signed-in person's No is refused with "This Plan is full". Tried. In the same way, "I can't make it" on a plan made from another one first asks the person to leave that other plan (read, not tried). Fix: treat a No as a No, not as a join.
8. [minor] `apps/api/src/modules/plans/routes.ts:396`. Someone waiting to be let in, whose browser also holds their own guest place, is not matched to it. Tried: the guest stayed. When the organiser lets them in they are on the plan twice, until they tap again. Fix: match the place when they are let in, or let them in as line 424 already does for a new join.
9. [minor] `apps/api/src/modules/plans/guest-place.ts:88-98`. If the bill already has a part for the member and a part for their guest place, the guest's part stays owed with nobody behind it. Tried: one person, two parts of 1,000 each, and no page left to open the second. The code does this on purpose, so that no money disappears, but nobody is told. Fix: tell the organiser that the bill has a part to settle or split again.
10. [minor] `apps/api/src/modules/plans/guest-place.ts:67`. On an "I decide" plan, a moved suggestion now stores the person's account id inside the plan's settings. Deleting the account does not remove it. Tried: the id was still there after deletion. It shows nowhere and leads to no name, but before this change only guest ids were kept there. Fix: remove the person's suggestions in the account deletion step.
11. [minor] `apps/web/app/(guest)/_tests/guest-as-self.test.ts`. No test mounts the guest page or the "I decide" page with someone signed in, so findings 3 and 4 passed unseen. None covers approval with a No, or a second person on the same browser. Fix: add them with the fixes.

## What holds

- The plan row is locked first, then the guest's. Two people sending the same proof at once: one gets the place, the other joins as new.
- A refused join moves nothing.
- A seat stays with the person while their place moves, and the line keeps its order.
- This site's join route needs a sign-in, refuses other sites, and forgets only the place that was used.
- A person who signs out, or whose sign-in ends, no longer has those guest places in the browser.
- The new test does fail on `main`'s join code: `Tests  11 failed | 3 passed (14)`.

## Tests

All on the local merge, with made-up data. The database was the project's own local Supabase Postgres 17 with every migration.

- API, guest folder: `Test Files  7 passed (7)`, `Tests  88 passed (88)`.
- API, plans, votes and guest-gone: `Test Files  26 passed (26)`, `Tests  416 passed (416)`.
- API, privacy, whole flows, album, night and sign-in security: `Test Files  17 passed (17)`, `Tests  237 passed (237)`.
- Web, guest pages, plan views and pf27: `Test Files  48 passed (48)`, `Tests  882 passed (882)`.
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`.
- Type checks: API, web, contracts and mobile pass. Lint of the changed folders passes.
- First-screen check: pass. `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.` There is no room left on that page.
- "Tried" above means throwaway checks against the real API code and database, or the mounted page with stand-in replies. They are not in the repo.
- Not run: the full suites, mobile tests (no mobile file changed), a walk in a real browser, a real phone.
