# pwfix-chk-b: one check of two fixes, pwfix-nightfacts and pwfix-cantcome

Round: 1

| | pwfix-nightfacts | pwfix-cantcome |
| --- | --- | --- |
| Blockers | 0 | 0 |
| Majors | **1** | 0 |
| Minors | 3 | 3 |
| Closes its majors? | M2 yes. **M5 not on the guest's page** | M4 yes |
| Ready to land? | After the major is fixed | Yes |

Tests: pass

Reviewed: nightfacts at `201fffdc1` and cantcome at `dee282181`, both merged locally with `origin/main` at `d08d1609e`. No conflicts. The merge was not pushed. Report only: nothing was fixed.
Reviewer: a session that wrote neither fix. Made-up people and places only.

How it was checked: tests and type checks, plus a walk of the merged web app in a real browser with a local database, at 393 px and 1440 px: organiser, two friends and a guest with the link. The phone app was checked by its tests and by reading the code. It was not run on a phone.

## pwfix-nightfacts

### Major

1. `apps/web/app/(guest)/_components/guest/GuestApp.tsx:361-369` and `apps/api/src/modules/guests/routes.ts:297`. **A guest who opens the plan link still reads "It's on." when the place is closed.**
   - Steps: a guest is in, the plan is booked, the place is then marked closed for good (by SQL). The guest opens `/p/<code>`.
   - Sees: a green tick, "It's on.", "Gitau's plan is decided.", the place and the time. Nothing says it is closed. The same at 393 and 1440 px.
   - At the same moment the organiser and the friend read "This place is closed for good" and who to check with.
   - Why: the fix went into `(guest)/_components/plan/ItsOn.tsx`. That is the older page, used only when the API has no guest routes. The page guests really get is `GuestApp.tsx`, and the API does not send it the place's status.
   - Why major: guests have no account and get no message, so this page is all they have. They could travel to a closed place. The hand-over does not list it as a limit.
   - Smallest fix, tried in my copy and taken out again: 4 files, 9 lines. Send `placeStatus` with the guest card's winner (`guests/routes.ts`, `packages/contracts/src/guests.ts`, `(guest)/_lib/guest/contract.ts`), and use `placeShutHeadline` and `placeShutNotice` in `GuestApp.tsx` as is done for an event. The guest then reads "This place is closed for good. Check with Gitau before you go." Guest tests pass with it (web `393 passed`, API `19 passed`) and API and web types are clean. It needs its own test, and the first-screen check run again.

### Minors

1. `apps/api/src/modules/plans/routes.ts:376`. **The picture under a WhatsApp link still shows the old time.** With the table at 8:30pm, the link's title says "Dinner, Friday 8:30pm" and its picture says "7 to 10pm". The preview reads only the first proposed time. It did so before this work. The page itself is right. Smallest fix: `toldWindow` there too (not tried).
2. `apps/api/src/modules/plans/routes.ts:603`. **On an "I decide" plan, a member can be refused "I can't make it" before a late table.** Proved with the plan's own time over and the table 20 minutes away: the page still says it is on, the member gets "This plan is over. Answers are closed.", and a guest's answer is saved. Rare: the table must be in the plan's last hour or later. Lines 452, 642 and 669 and `votes/routes.ts:41` use the same old end time.
3. `apps/web/src/consumer/plan/Decided.tsx`. "THIS PLACE IS CLOSED FOR GOOD" is in the green used for good news.

### What was right

- **M2.** Table asked for at 7pm, venue gives 8:30pm. The plan page (organiser and friend), the night page, the booking page, the guest's page and the words for the venue all say 8:30pm. Tests show friends are told once, the organiser is not, and the old time comes back if the table is cancelled.
- **M5, plan and night pages.** Both warn the organiser and the friend. The night page drops the ride links and the trip time.
- **Phone.** Plan, "It's on" and night screens: the same two facts, covered by tests that pass.

## pwfix-cantcome

### Majors

None.

### Minors

1. `apps/mobile/src/features/plan/ui/parts.tsx:169`. On the phone, "Can't make it?" on a booked plan still says "Your pitches and votes stop counting. You can rejoin any time while the plan is open." The web words were put right.
2. `apps/web/src/consumer/plan/PlanHome.tsx`. At 393 px, after "Call it off" the page stays scrolled down. "Undo", which lasts a few seconds, and the start of the words for the venue are above the screen.
3. `apps/api/src/modules/plans/close.ts:102`. A table made by the booking assistant still can't be called off with this button. The web now shows the button there, and the answer is to use "the booking sheet", which I did not find on the web. The hand-over lists the refusal as a limit. Read in the code, not walked.

### What was right

- **A friend, web.** On a booked plan "Can't make it" and "Leave this plan" are both there and both work. The same buttons are covered by tests for "asked for" and "booked", and go once the night has happened.
- **A friend, phone.** "Can't make it" shows at every stage until the plan is over. The phone has never had "Leave this plan". D7 in the catalogue asks only for "Can't make it", so this is not counted.
- **The organiser.** "Call the plan off" works on a booked plan and gives the words for the venue, with the booked time in them. The friend, the night page and the guest's page then all say it was called off.
- **Counts.** From 4 coming: one can't come, so 3; one leaves, so 2. The plan and booking pages follow, and the organiser is offered a table for 3, then 2. The booking page says "2 people are coming now, and the table is for 4. Tell them."
- **Bill.** Not walked. The bill split tests pass.

## The two together

They touch the same plan pages on web and phone. Git merged them cleanly, and nothing in one undoes the other.

## Tests

All on the merged code. Changed files and their neighbours only, not the full suite.

| Part | Count lines |
| --- | --- |
| API: told time, closed place, leaving, own bookings, approvals, fork, hand-over | `Test Files  8 passed (8)`, `Tests  125 passed (125)` |
| API: guests | `Test Files  10 passed (10)`, `Tests  153 passed (153)` |
| API: plan guests, night, change alerts, booking hand-offs, restore, cancel | `Test Files  7 passed (7)`, `Tests  111 passed (111)` |
| API: "I decide", move | `Test Files  2 passed (2)`, `Tests  53 passed (53)` |
| API: happened, counts, card, seats, group flow, messages, bill split, trust | `Test Files  10 passed (10)`, `Tests  128 passed (128)` |
| API: WhatsApp | `Test Files  10 passed (10)`, `Tests  82 passed (82)` |
| Web: plan, night, guest | `Test Files  67 passed (67)`, `Tests  1204 passed (1204)` |
| Phone: plan, night | `Test Files  21 passed (21)`, `Tests  395 passed \| 2 skipped (397)` |
| Contracts, all | `Test Files  27 passed (27)`, `Tests  362 passed (362)` |

Two of the API groups first ran past my 2-minute limit and were stopped. They were run again in smaller groups on fresh databases, and those are the lines above.

Type checks: clean in contracts, API, web and phone. Lint was not run: the brief did not ask for it.

Web first-screen check: **pass**. `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.3 KB.`

`/me`, named apart: it was 0.1 KB over on the branch both fixes started from. `main` has since fixed it (`91a1692cc`), so it is not over on the merged code. Neither fix caused it.

## Not covered

- A real phone, real WhatsApp, maps or rides.
- The message friends get about a new time, as they would read it. Only that it is queued was checked, by the tests.
- "Asked for" but not yet booked was checked by tests, not walked.
