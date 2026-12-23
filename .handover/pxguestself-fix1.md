# PXGUESTSELF: first fix

Status: finished
Branch: `claude/pxguestself-fix1-140wyb`, from `origin/claude/pxguestself-join-bug-e79ume` with `origin/main` at `2331776c4` merged in.
Model and effort: opus, medium effort as briefed. The session's set-up does not show the effort setting, so it is not confirmed.
Review answered: `.review/pxguestself-r1.md` (copied in). All 5 majors have a fix. The phone one (major 2) is a step the person takes, not an automatic one: see "Choices for Nilay".

## What changed, by finding

1. **Shared browser (major): fixed.** Nothing moves until the person says the place is theirs. The API itself asks: a join that finds a guest place answers with a question and changes nothing. It moves the place only when the join says `guestPlace: "mine"`, so no page can skip it. On "No, I'm someone else" the person joins as new and the guest keeps their place, votes and token. Same for the link and the code.
2. **Phone counts twice (major): the person can now put it right; it is not automatic.** The join sheet in the app says: sign in to Plansy in that browser, open the link again and tap "That's me". That moves the guest place into the account, and they are counted once.
3. **Signed in but still a guest (major): fixed.** The page says "This browser is already on the plan as Amani" with "That's me, move it to my account" and "That's not me". "Counts as you" shows only when it is true. After "That's not me", Amani's answers are put away and the taps are the signed-in person's own. Moving keeps what the guest said: a "can't" stays a "can't", and on an "I decide" plan an old yes stays old.
4. **"I decide" suggestions (major): fixed.** Nobody signed in is added as a nameless guest. The page says they can't suggest from an account yet and to say yes or no. This also holds when they sign in from another tab with the form open.
5. **A No sent as a request (major): fixed.** A No from someone not on the plan asks for nothing and says "there is nothing to cancel". A No from someone who is waiting takes the request back. A vote on such a plan says it was not saved.
6. **Pass or Maybe brought someone back (minor): fixed.** Only In does.
7. **A No on a full "I decide" plan (minor): fixed.** A No needs no room and no longer asks about leaving a first plan.
11. **Missing page tests (minor): added** for the guest page, the "I decide" page and Plans.

Not done: minors 8, 9 and 10. They are outside these lines (approval, telling the organiser about a bill, account deletion).

Main files: `apps/api/src/modules/plans/routes.ts` (joinPlan), `plans/guest-place.ts`; web `_components/guest/SignedInHere.tsx` (new), `AsSelf.tsx`, `GuestApp.tsx`, `IDecideGuest.tsx`, `_lib/guest/asSelf.ts`, `signedIn.ts`, `guest-api/join/route.ts`, `src/consumer/plan/PlansList.tsx`; mobile `plan/screens/Plans.tsx`; `packages/contracts/src/plans.ts` (optional fields only). No migration.

## Choices for Nilay

The most private safe behaviour was taken in each.

- **Phone.** The app never guesses that a guest is the same person, and it hands no proof between browser and app. The cost: until the person does the step above, they are counted twice. A one-tap hand-over from the browser to the app would be a new feature.
- **The review's phone wording was not used.** It said to ask the organiser to remove the guest. No screen on the web or the phone lets an organiser do that, only the API.
- **Suggesting from an account.** Signed-in people cannot suggest another time or place on an "I decide" plan for now. The API has no route for it. Adding one is a small feature.
- **A Yes where the organiser lets people in** is kept in the request and counts once they are let in, so the page says that instead of "not saved".

## Tests run

Only the changed files' tests and those beside them. Made-up data. API tests ran on a local database built from all 133 migrations.

Failed first, with the new tests on the reviewed code:
- API: `Tests  13 failed | 14 skipped (27)`
- Web: `Tests  17 failed | 12 passed (29)`
- Mobile: `Tests  1 failed | 26 passed (27)`
- The full-plan No (minor 7) was tested only with the fix.

With the fix:
- API, `guest-place.test.ts`, last run with the full-plan test added: `Test Files  1 passed (1)`, `Tests  28 passed (28)`
- API, guests folder and plan flow (before that one test was added): `Test Files  7 passed (7)`, `Tests  101 passed (101)`
- API, plans, fork, seats, "I decide", gone pitches, no-leak: `Test Files  25 passed (25)`, `Tests  438 passed (438)`
- Web, guest pages, plan views, pf27: `Test Files  48 passed (48)`, `Tests  894 passed (894)`
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`
- Mobile, `screens.test.tsx`: `Test Files  1 passed (1)`, `Tests  27 passed (27)`
- Type checks of API, web, contracts and mobile, and lint of the changed folders: clean.
- First-screen check: pass. `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.`

Not run: the full suites, a walk in a real browser, a real phone.

## Done when

- First review copied into the branch: yes.
- Current `main` merged first: yes, `2331776c4`.
- Every major fixed, each with a test that failed first: yes for 1, 3, 4 and 5. For 2, the way to be counted once works and its tests failed first (API and app), but the person has to take that step.
- Never two people's places joined without proof they are one person: yes. It takes the browser's token and the person's own yes.
- Ask before a guest place becomes an account's: yes, in the API and on every page that joins.
- Product choices stated: yes, above.

## Known limits

- The yes is the person's word. Someone on a shared browser who says "that's me" about another person's place gets it, and it cannot be undone. The page says so before the tap.
- Someone signed in who has not yet answered the question still sees that guest's page, as anyone using that browser does, and can still pitch a place or take a seat as that guest.
- "That's not me" is remembered only while the page is open.
- Joining by code a plan made from one you are in still says "Asked to join" when the API is asking about the first plan. This was so before.

## For the landing

- API first or together with the web. The older API refuses the new fields.
- Shared file: `packages/contracts/src/plans.ts`.
- Line for `STATUS.md`: "pxguestself: a signed-in person joins from the plan link as themself; a guest place moves to an account only after the person says it is theirs. First fix done, second review next."

## What is left

- A second review, then landing.
- Minors 8, 9 and 10.
