# pxguestself: a signed-in person joins a shared plan as themself

Status: finished
Branch: `claude/pxguestself-join-bug-e79ume`, from `main` at c12aff4cd
Model and effort: opus, medium effort as briefed. The session's set-up does not show the effort setting, so it is not confirmed.

## The fault, checked on main first

The guest page always joined a tap as a nameless guest, even with someone signed in. Joining by code then added a member beside that guest. The new database test on main's join code: 11 of 14 failed. The 3 that passed check that nobody else's place moves, which was already so.

## What changed

- **From the link.** With someone signed in, the page says "You're signed in as Asha, so your answer counts as you." Their tap (I'm in, a vote, I can't make it, or yes/no on an "I decide" plan) joins them as themself and opens the plan in their account.
- **By code, on the web.** Joining takes over the guest place this browser holds on that plan. Counted once, one set of votes.
- **Only theirs.** The proof is the guest token, which only that browser has. A name, a guest's id, another plan's token or a token from before a link reset moves nothing. A refused join moves nothing.
- **What moves:** votes, time answers, "Still coming?", a suggested place, a suggestion on an "I decide" plan, album photos, their part of a bill, the seat or the place in line, max spend and areas. If they had already voted as a member, those votes stay and the guest's go.
- **Food needs and allergies** move only if the account has said yes to keeping them. If not, the page tells the person to add them again.
- **Approval:** a guest already on the plan does not wait to be let in again if approval was turned on later.

Main files: `apps/api/src/modules/plans/guest-place.ts` (the rule), `plans/routes.ts` (joinPlan), web `guest-api/join/route.ts`, `_components/guest/AsSelf.tsx`, `src/consumer/plan/joinPlan.ts`. No migration.

## Tests run

Only the changed files' tests and those beside them.

- New `apps/api/test/guests/guest-place.test.ts`, with main's join code: `Tests  11 failed | 3 passed (14)`. With the fix: `Tests  14 passed (14)`.
- API, on a real local database (guests folder, plans, guests, fork, seats, "I decide", guest-gone pitches): `Test Files  13 passed (13)`, `Tests  181 passed (181)`.
- Web (guest pages, plan views, pf27; includes the new `guest-as-self.test.ts`): `Test Files  47 passed (47)`, `Tests  878 passed (878)`.
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`.
- Lint on the changed API and web folders, and type check of API, web and mobile: clean.
- Browser walk with the built site, the API and the database: `Tests  2 passed (2)`. A signed-in tap on the link: 2 members, 0 guests, 1 vote. A guest who then signs in and joins by code: 2 members, 0 guests, 1 vote. It was a throwaway script and is not in the repo. After it, the "signed in as" line moved from above the poster to below it; that move was not looked at in a browser.

Not run: the full suites, mobile tests (no mobile file changed), a real phone.

## Done when

- A signed-in person who says they are coming from the link joins as themself: yes (web tests and the browser walk).
- Joining by code takes over their own guest place: yes on the web (database tests and the browser walk). Not in the phone app, see the first limit.
- Never someone else's: yes (five database tests).
- A test that failed first: yes.

## Known limits

- **Phone app:** if someone joined as a guest in a browser while signed out and then types the code in the app, they are still counted twice. The app has no proof of the browser's guest place. The organiser can remove the guest.
- **Shared browser:** if one person joins as a guest and another signs in on the same browser without the first being forgotten, the guest place counts as the signed-in person's. Signing out already forgets guest places.
- A member who opens the link again sees the question again. A tap adds nobody and opens their plan.
- **Size check:** the plan page `/plans/<id>` is over its 300 KB limit on main already (300.014 KB). Here it is 300.016 KB, with identical scripts and styles. The guest page is at 276 KB.
- Seen, not changed: on Plans, joining by code a plan made from one you are already in says "Asked to join" when the API is really asking whether to leave the first plan.

## For the landing

- API and web can go out in either order, but the takeover works only once both are out.
- Shared file: `packages/contracts/src/plans.ts` (one optional field on the join answer) and a comment in `guests.ts`.
- `PlansList.tsx` and `GuestApp.tsx` are touched by other tasks. Keep `joinPlan` from `./joinPlan` in the first and the `signedInAs()` check at the top of `choose` in the second.
- Line for `STATUS.md`: "pxguestself: a signed-in person joins from the plan link as themself, and joining by code on the web takes over their own guest place. Not reviewed yet."

## What is left

- Review, then landing. The fix for the phone app's case needs a decision on how a browser's guest place can be proven in the app.
