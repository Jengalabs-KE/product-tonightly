Round: 2
Findings: 9
Blockers: 0
Majors: 1
Minors: 8
Tests: pass (one API test fails on this branch and on `main` alike; see Tests)

Checked: `origin/claude/pxguestself-fix1-140wyb` at `aca2d2308`, merged locally with `origin/main` at `8ff0ca1cf` (clean merge, not pushed).
`main` moved to `55b1cafbd` at the end. That is booking work only. The fix still merges cleanly with it; the tests were not run again on it.
Reviewer: a fresh session that wrote neither the code nor the first review. Made-up data only.

**Not ready to land: one major is left.** The five majors of round 1 are answered. The one left is in the round 1 code too, and round 1 missed it. The fix is small.

## The questions asked

| Question | Answer |
|---|---|
| Are the five majors closed? | Four are closed (1, 3, 4, 5). Major 2, the phone, is answered with a step the person takes. It is closed only if Nilay accepts that. |
| Can one person's place become another's without being asked? | For someone who joined from the link: **no**. The API asks and moves nothing until the request says yes. For a **name the organiser added: yes** (finding 1). |
| Did the fix break anything? | One thing: the organiser is no longer told that the table is too big in one case (finding 2). A No on a full plan also opened a small gap (finding 3). |

## Round 1 majors, one by one

1. **Shared browser: closed.** With no answer, by link and by code, nothing changed in the database. On a no, the person joined as new and the guest kept their place, pick and token. On a yes, the place moved. A page cannot skip the question.
2. **Phone counts twice: answered, not automatic.** The join sheet tells the person to sign in in that browser, open the link again and tap "That's me". Tried on the API: counted twice after the app join, once after the tap. It does not work while they still wait to be let in (finding 5). Round 1 allowed this if Nilay accepts the limit.
3. **Signed in but still a guest: closed.** The page says whose place it is, and offers to move it or not. "Counts as you" shows only when it is true.
4. **"I decide" suggestions: closed.** Nobody signed in is added as a nameless guest. They are told they cannot suggest from an account yet.
5. **A No sent as a request: closed.** A No creates no request, and takes back one that waits. A lost vote is said to be lost.

Minors 6, 7 and 11 of round 1 are closed. Minors 8, 9 and 10 are open, as the hand-over says (findings 5, 6 and 7 here).

## Findings

1. [major] `apps/api/src/modules/plans/guest-place.ts:32,90`. **A name the organiser added can move into an account for good, and nobody asks the organiser.** The organiser can add a friend by name, and whoever joins with that name is taken at their word. Two rules protect the friend today: that name can never be marked "can't come" from the link, and the organiser can undo a wrong join. Moving the place skips both. Tried on the API: the name left the organiser's list, a No was taken for it (the count went from 2 to 1), the undo answered "No such guest on this Plan", and the organiser got no notice. `main` now also says, in the new guest deletion work, that such a name is never removed from the guest's side.
   - No web or phone screen lets someone join with an added name today, so only a direct call reaches this. It is rated major because it is one of the three musts and cannot be undone.
   - Smallest fix: move only places people made themselves (`g.kind = 'light'`), and leave added names to the organiser. Test yes, no and "can't come" on an added name.
2. [minor, new with this fix] `apps/api/src/modules/plans/routes.ts:459-471`. **On a booked plan, a No over the person's own guest place no longer tells the organiser to make the table smaller.** The No is now saved in the join, so the later step sees no change and stays quiet. Tried with a table for 5: a guest's own No sent the offer, the earlier order (join, then No) sent it, and the new order sent none. Fix: call `offerResizeAfterOut` for the guest before the place moves, when the guest was going.
3. [minor] `apps/api/src/modules/plans/routes.ts:430`. **On a full "I decide" plan, a No and then a Yes goes over the limit.** Tried with room for 2: the Yes was refused, the No was taken, the next Yes was taken, and 3 were going. A guest doing the same is refused. Also, each No still uses up room: with room for 3 and 2 going, a new Yes was refused after two Nos. Before this fix a No was refused on a full plan, so fewer people could reach this. Fix: count only people who have not said no, and check for room when a member goes from No to Yes, as `requireRoom` does for guests.
4. [minor] `apps/api/src/modules/plans/routes.ts:406-411`. **A guest's "can't" is lost when the organiser had also invited them in the app.** Tried: they said they can't come from the link, then moved the place, and now read as "invited". The hand-over says a "can't" stays a "can't"; that is true only for someone not yet on the plan. Fix: when the member has not answered, take over the guest's No as well as their Yes.
5. [minor, round 1 minor 8] `apps/api/src/modules/plans/routes.ts:396`. **"That's me" does nothing while the person waits to be let in.** Tried: the page would say "Asked to join", the guest place stayed, and they were counted twice after being let in. A second tap put it right. This is also the step the phone app tells people to take. Fix: match the place when they are let in, or let them in on the yes.
6. [minor, round 1 minor 9] `apps/api/src/modules/plans/guest-place.ts:101`. If the bill has a part for the member and one for their guest place, the guest's part stays owed and nobody is told. Read again, unchanged.
7. [minor, round 1 minor 10] `apps/api/src/modules/plans/guest-place.ts:73`. A moved "I decide" suggestion keeps the account's id in the plan's settings after the account is deleted. `main` now clears this for guests who delete their data, but not for accounts. Read again, unchanged.
8. [minor] `apps/web/app/(guest)/_lib/guest/signedIn.ts:22`. **The question does not name all that moves.** It says "the votes and answers". Photos, the part of the bill, the spending limit and, with the account's own yes, food needs and allergies move too. It cannot be undone, so say so. Fix: "votes, answers, photos and any part of the bill".
9. [minor] `apps/web/app/(guest)/_components/guest/GuestApp.tsx`. **Before answering the question, a signed-in person can still act as that guest:** suggest a place, take or leave a seat, change the name. The place itself does not move. The hand-over lists most of this. Read, not tried. Fix: hold those controls until they say whose place it is.

## Product choices the hand-over made

For Nilay. The first one needs his yes before major 2 counts as closed.

1. **Phone:** the app never links the two places by itself. The person is counted twice until they sign in in the browser and tap "That's me". A one-tap hand-over would be a new feature.
2. **The app's words** do not say "ask the organiser to remove the guest", because no screen lets an organiser do that.
3. **Signed-in people cannot suggest** another time or place on an "I decide" plan for now.
4. **A Yes where the organiser lets people in** waits in the request and counts once they are let in. A vote is not kept. Pass or Maybe also asks to join, and then counts as coming; the page says so.
5. **"That's me" is one tap,** on the person's word, and cannot be undone.
6. **"That's not me" is forgotten** when the page closes, so it is asked again.
7. **Food needs** move only if the account has already said yes to keeping them.

## What holds

- Only the browser's own token for that plan opens the question. A name, an id or another plan's token does nothing.
- A refused join moves nothing. Two people sending the same proof at once: one gets the place, the other joins as new.
- After "That's not me", nothing of that guest's shows on the page and nothing is sent as them.
- Every table with a guest's own rows was checked against the database's own list. All are moved or removed, or cannot be written by a guest.
- The new tests catch the old faults. With the round 1 code put back: web `Tests  17 failed | 12 passed (29)`.

## Tests

On the merge with `8ff0ca1cf`. The database was a local Postgres built from every migration.

- API, every file that touches plans, guests, joining, bills or sign-in, in three parts: `Tests  408 passed (408)`, `Tests  407 passed | 2 expected fail (409)`, `Tests  1 failed | 464 passed (465)`.
  - The one failure is `approvals-standing.test.ts`, "a table time outside the window asks the organiser". It fails the same way on `main` without this work. The test builds its window from the current hour, so it fails at some times of day (this run was about 05:10 UTC). Not caused here, but worth a fix.
- API, `guest-place.test.ts` alone, on the merge with `028f64882`: `Tests  28 passed (28)`.
- Web, guest pages, plan views, Plans and sign-in: `Test Files  54 passed (54)`, `Tests  991 passed (991)`.
  - On an earlier run with the computer busy, one test in `pf27fix.test.tsx` failed once. It passed four times alone and in both later full runs. The test and the code it covers are the same as on `main`.
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`.
- Mobile, plan screens: `Test Files  12 passed (12)`, `Tests  157 passed | 2 skipped (159)`.
- Type checks of API, web, contracts and mobile pass. Lint of the changed folders passes (run on the merge with `028f64882`).
- First-screen check: pass. The plan page is 295,327 of 300,000 bytes; `main` alone is 295,213.
  - **Land it on `8ff0ca1cf` or later.** Merged with the `main` just before that, the plan page was 300.1 KB and the check failed.
- "Tried" means throwaway checks against the real API code and database. They are not in the repo.
- Not run: the full suites, a walk in a real browser, a real phone.
