# PXGUESTSELF: second fix

Status: finished
Branch: `claude/pxguestself-fix2-5rppf0`, from `origin/claude/pxguestself-fix1-140wyb` with `origin/main` at `55b1cafbd` merged in (clean).
Model and effort: opus, medium effort as briefed. The session's set-up does not show the effort setting, so it is not confirmed.
Review answered: `.review/pxguestself-c2.md` (copied in). The one major is fixed, and three small minors in the same lines.

## What changed

**The major (finding 1): a name the organiser added no longer moves into an account.**

- **No answer from the link takes it off.** The name stays on the plan and stays counted, whether the person says yes, no, or only "move my place". The move itself refuses such a name.
- **The organiser can undo it.** The name keeps its place on their list, so the undo works as before.
- **The organiser is told.** When someone says "that's me" for an added name and answers from their account, the organiser gets one line in Activity: "Someone using a name you added to dinner has answered as themself. The name still counts too." It is told once per person, in the app only, with no push and no name in it.
- **The person joins as anyone new does.** If the organiser lets people in one by one, they wait too.
- **They are told the truth before they answer.** The question now says "The organiser added this name, so it stays on the plan either way."
- If a browser holds both an added name and a place the person made, only their own place moves.

**Minors done**

- Finding 2: on a plan with a table asked for or booked, a No over the person's own guest place offers the organiser the smaller table again.
- Finding 4: someone the organiser had also invited in the app keeps the "can't" they gave from the link when they move the place.
- Finding 8: the question now names all that moves: votes, answers, photos and any part of the bill.

Minors not done: 3, 5, 6, 7 and 9. They are not in these lines.

Main files: `apps/api/src/modules/plans/guest-place.ts`, `plans/routes.ts` (joinPlan); `packages/contracts/src/plans.ts` and `notify.ts` (optional fields and one new notification type); `services/notify/src/catalogue.ts`, `templates.ts`; web `signedIn.ts`, `asSelf.ts`, `AsSelf.tsx`, `PlansList.tsx`. No migration.

## Tests run

Only the changed files' tests and those beside them. Made-up data. The database was the repo's local Postgres 17 set-up in Docker, built from all 138 migrations.

Failed first, with the new API tests on the old code: `Tests  11 failed | 29 passed (40)`. Nine of these are the major, one is finding 2 and one is finding 4.
The web tests were written after the web change, so they were not seen to fail first.

With the fix:
- API, `guest-place.test.ts` alone: `Test Files  1 passed (1)`, `Tests  40 passed (40)`
- API, whole `test/guests` folder (includes that file): `Test Files  8 passed (8)`, `Tests  143 passed (143)`
- API, `plans-guests`, `plans-fork`, `plans-i-decide`: `Test Files  3 passed (3)`, `Tests  62 passed (62)`
- API, `ps34-messages`, `pt37-change-alerts`: `Test Files  2 passed (2)`, `Tests  13 passed (13)`
- Notify, catalogue, plan cap, templates, API-written types: `Test Files  4 passed (4)`, `Tests  89 passed (89)`
- Web, `guest-as-self`, `guest-signed-in-page`, `pf27`: `Test Files  3 passed (3)`, `Tests  52 passed (52)`
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`
- Type checks of API, web, contracts, notify and mobile: clean. Lint of the changed API and web folders: clean.
- First-screen check on a fresh web build: pass. `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 297.7 KB.`

Not run: the full suites, the other plan tests, a walk in a real browser, a real phone.

## Done when

- Started from the first fix, current `main` merged: yes.
- Second check copied into the branch: yes.
- The major fixed, with a test that failed first: yes.
- An added name cannot be turned into a no from the link without the organiser: yes, tested for yes, no and "move only", for new people and members.
- The organiser can undo it: yes, tested after a yes and after a no.
- The organiser is told: yes, tested, and only once per person.
- Minors only where small and in the same lines: yes, 2, 4 and 8.

## Known limits

- **Such a person counts twice** (the name and their account) until the organiser takes the name off. Votes given under the name count too, until the organiser undoes the join. This is the cost of leaving the name to the organiser.
- **No screen lets an organiser undo or remove a name yet.** Only the API does. No screen lets someone join with an added name either.
- The organiser is told when that person answers from an account. Being told at the moment someone first joins with the name is still the open note in `guests/routes.ts` (`plg3n2`); the organiser's list does show it.
- The panel at the top of the guest page still offers "move it to my account" before the page knows the name was added. Tapping it moves nothing and says why.

## For the landing

- API, notify and web together. Shared files: `packages/contracts/src/plans.ts` and `packages/contracts/src/notify.ts`.
- Line for `STATUS.md`: "pxguestself: a name the organiser added stays theirs when someone answers from an account, and they are told. Second fix done, check next."

## What is left

- A check of this fix, then landing.
- Nilay's yes to the phone step (round 1 major 2), as the second check says.
- Minors 3, 5, 6, 7 and 9.
