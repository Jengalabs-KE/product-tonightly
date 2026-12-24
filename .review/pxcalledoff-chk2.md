Round: 2 (check after a fix, on the joined result)
Blockers: 0
Majors: 0
Minors: 2 (1 old on `main`, 1 a comment)
Tests: pass
Verdict: ready to land.

Checked: `oracle/pxcalledoff-fix1-a1` at `64aa567e0`, merged into `d81b4a092`. That commit was the 1224e stack at the start and became `main` during the check, so the merge (`c29436fe3`) sits directly on today's `main`.
Reviewer: a fresh session that did not write the code. Made-up data only.

## The seven findings

| # | Finding | On the joined result | How it was checked |
|---|---|---|---|
| 1 | The merge loses the name | **Closed** | Test. It fails when the name is taken off the emptier card |
| 2 | New test file fails about half the time | **Closed** | 5 of 5 runs clean: `Tests 13 passed (13)` each, no errors |
| 3 | Waiting friend told they are still waiting | **Closed** | Test. It fails with the old rule put back |
| 4 | New organiser reads "You called this plan off" | **Closed on the web. Still there in the phone app** (minor 1) | Web test; phone read from the code |
| 5 | "I decide" plan says "This plan is over" | **Closed** | Test. It fails with the old order put back |
| 6 | No way on from the called-off page | **Closed** | Seen in a browser: "See what's on in Nairobi" |
| 7 | "Everyone's in." on a called-off picture | **Closed** | The picture was drawn and looked at: the line is gone |

## The clashes

Six files had marked clashes, not the three expected. Both sides are kept in each.

| File | The two sides | Settled as |
|---|---|---|
| `apps/api/src/modules/guests/routes.ts`, `loadPlan` | Stack: a wrong code counts as a wrong guess, an ended link does not. Branch: its own two-day rule for a called-off plan | The stack's split of wrong and ended links. The two days come from the branch's rule, which gives the same answer where both apply |
| `apps/api/src/modules/plans/routes.ts`, `joinPlan` | Stack: the time check uses the booked table's time. Branch: called off is said before any time check | The stack's time check, skipped for a called-off plan |
| `apps/web/app/(guest)/_components/guest/Message.tsx` | Stack: a "what we keep about you" link for someone on the plan. Branch: who called it off | Both |
| `apps/web/app/(guest)/_components/guest/GuestApp.tsx` | The same two | Both |
| `apps/web/app/(guest)/p/[code]/page.tsx` | The same two | Both |
| `apps/web/app/(guest)/_og/card.tsx` | Each side added its own switch to leave out "Everyone's in." | One switch, the stack's `noFooter`. The plan picture and two tests now use it |

**One clash had no mark.** The stack stops showing an organiser's name once they ask to delete their account. The branch reads the name in a new place, `plans/called-off.ts`, which did not know that rule, so the plain merge would have shown it. The merge now follows the stack's rule there, with a new test that fails without it. This is the only new behaviour in the merge, so it is worth a look when landing.

## The phone snapshot "Ask (answer)"

**Not red on the joined result, and never a fault a friend would see.**

- Joined result: the whole file passes, `Tests 20 passed (20)`.
- The branch alone at `64aa567e0`: red. The only difference is a "Book" button on the third answer, Lantern Mixing Room.
- That button is meant to be there. "Book on every bookable Tilly answer" added it (`b02aa08bb`), and the saved snapshot was not updated then. Other tests check that Book shows only on places that can be booked, and that it opens the booking sheet.
- The stack already holds the updated snapshot (`81cec8830`).

## Minors

1. **The phone app still tells a new organiser "You called this plan off" when someone else did.** `apps/mobile/src/features/plan/screens/PlanHome.tsx:129` and `Result.tsx:182`
   - It happens when the organiser leaves after calling it off and the role passes on. It is old and is on `main` too. The fix says it left this.
   - Fix: "This plan was called off." for the organiser, as on the web.

2. **A comment about the album is wrong.** `packages/contracts/src/album.ts:8`
   - It says a guest's link to a called-off plan's album answers 409. Reading the album of a called-off vote plan answers 404, and `album.test.ts` checks that. 409 is right for a change, and for an "I decide" plan.
   - Comment only. Nobody using the app is affected.

## Seen in a browser

The built web app at phone width, with made-up answers from a stand-in server:

- Visitor: "This plan was called off. Kipenzi called it off. There's nothing left to answer." and the button.
- Name not allowed: the same without the name.
- Someone on the plan: the same as the visitor, and "See or delete what we keep about you" under the button.
- Link text: "This plan was called off."

## Tests

All on the merge, with a local database and all 155 migrations.

API, all 166 files:
- Changed files and closest neighbours: `Tests 52 passed (52)`, `Tests 95 passed (95)`, `Tests 77 passed (77)`
- Everything else that touches plans, guests or cancelling:
  - `Test Files 34 passed (34)`, `Tests 529 passed | 4 expected fail (533)`
  - `Test Files 35 passed (35)`, `Tests 672 passed | 4 expected fail (676)`
  - `Test Files 34 passed (34)`, `Tests 398 passed | 1 expected fail (399)`
- The rest: `Test Files 51 passed (51)`, `Tests 476 passed (476)`

API modules, each with its own settings:
- ask `129 passed (129)`, takes `150 passed (150)`, seen `20 passed (20)`, whatsapp `95 passed (95)`
- whatsapp offline `29 passed | 9 skipped (38)` (the 9 need a scratch Postgres address)
- advisory `39 passed (39)`, consents `31 passed (31)`, editorial `6 passed (6)`, freshness `20 passed (20)`

Others:
- Web `Test Files 194 passed (194)`, `Tests 2709 passed (2709)`
- Web first-screen check: `66 measured, 0 over 300.0 KB; biggest /plans/<id> at 298.2 KB`
- Phone, in two halves: `Tests 1108 passed (1108)` and `Tests 1265 passed | 2 skipped (1267)`
- Contracts `Test Files 29 passed (29)`, `Tests 376 passed (376)`
- Type checks of API, web, phone and contracts: clean
- Lint of the changed files, secret scan and commit message check: clean

"Expected fail" marks tests that are written to fail for now. None are in the changed files.

The late-close test that was unsteady in both earlier rounds passed. The stack holds its fix.

## Not checked

- The browser look used a stand-in server. The real server's answers were checked by the API tests, not in the browser.
- A real phone, or the live server.
- The repository's own browser tests, and lint of files this work did not change.
