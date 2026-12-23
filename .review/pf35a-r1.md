Round: 1
Findings: 9
Blockers: 0
Majors: 0
Tests: pass
Verdict: ready to land. Land pf35a first, then settle pf20 on top of it as set out below. pf20 must save some page weight before it lands (finding 3).

# pf35a: one count of who is coming

Reviewed by someone who did not write it. Branch `origin/claude/tonightly-guest-count-details-7n8hqh` at f2f153319, merged locally on `origin/main` (not pushed). `main` moved during the review, when pf27 landed. The merge is clean on both, and the main checks were run again on the new `main` (f086470a8).

## Does it do what it must?

Yes, for the files it was given. With 1 account holder and 2 browser guests:

| Place | Says | Checked by |
| --- | --- | --- |
| Server field `coming` | 3 | API tests, and my own made-up plan |
| Web plan header | "3 coming" | page test and the browser journey |
| Web night page | "3 going, with Akinyi and Baraka" | page test and the browser journey |
| Phone: Plan home, Who's coming, It's on, booking form, night card | 3 | phone tests, not a real phone |

A maybe, a guest who left and a guest not yet approved are left out. A plus-one is counted, and named only once "they know" is ticked. A count set by hand wins, which is the rule in `plan/12` 1.4. Guest names follow the database's own rule (`plan_guest_names`), except for one small case (finding 9). Square up still lists each guest once. In the 30 changed page snapshots, only the "coming" words and labels changed.

**Fault F3 is still open on the web.** `Decided.tsx` and `SelfBooking.tsx` still ask for a table for 1 when 3 are coming. That fault was on `main` before, the build was told not to touch those files, and its hand-over says so. I do not count it against this branch. pf20 fixes both files.

## Findings

1. [minor] `apps/web/src/consumer/plan/PlanHeader.tsx:61` and `Decided.tsx:144`. **One page now shows two counts.** On a decided plan with 2 browser guests, the header says "3 coming" and the card below says "1 coming" and "a table for 1". With a maybe it can be "2 coming · 1 maybe" above "3 coming". The hand-over says so.
   - Smallest fix: land pf20, settled as below, soon after this. Do not leave the gap open.

2. [minor] `packages/contracts/src/coming.ts:1`. **The night page is 32.5 KB heavier.** It goes from 225.8 to 258.3 KB, and its Square up page from 232.4 to 264.9 KB. The small helpers share a file with a `zod` check, so the page now loads all of `zod`. It is within the limit, but this page is opened outdoors on mobile data.
   - Smallest fix: move `comingOf`, `comingGuests`, `comingText` and `tableSizeOf` to their own file with a type-only import, and export it from `index.ts`. I tried it: the night page drops to 226.1 KB and Square up to 232.7 KB.

3. [minor] `/plans/[id]`. **0.2 KB is left under the 300 KB limit.** On `main` with pf27 it is 299.4 KB, and with pf35a 299.8 KB, so the check passes. With pf20 added it is **300.2 KB, and the check fails**. The fix for finding 2 does not help this page.
   - Smallest fix: whoever lands pf20 first loads one part of the plan page only when it is needed. Aim for at least 2 KB, so the next change fits too.

4. [minor] `.handover/pf35a.md`, "For the session that does Decided.tsx and SelfBooking.tsx". **The advice for `SelfBooking.tsx` breaks a test.** It says to import `tableSizeOf` from `@tonightly/contracts`. `self-booking.test.tsx:92` forbids that import, because it makes the booking page heavier: 239.7 KB becomes 272.0 KB.
   - Smallest fix: in that file read `p.plan.coming?.count` directly, fall back to the members who are in, and keep it between 1 and 40. I tried it: the test passes and the page stays at 239.7 KB. The advice for `Decided.tsx` is fine.

5. [minor] `PlanHeader.tsx:61`, both night `card.ts` files, `Members.tsx:219`, phone `PlanHome.tsx:55`. **A count set by hand is not marked as one.** With 8 set by hand and 1 person in, the header says "8 coming". The server's own line says "8 going (set by hand): 1 joined here". No screen reads `setByHand`. No screen can set the number today either, only the API can.
   - Smallest fix: add "(set by hand)" in `comingText` and `whoLine` when `setByHand` is true.

6. [minor] `apps/api/src/modules/plans/routes.ts:411`, not changed here. **Someone who joins in the browser and later with an account counts twice.** The guest page offers "Get the app", so this can happen. The server's card line and seat limit already counted this way. The new part is that the phone's table size now follows it. The hand-over lists it as a known limit.
   - Smallest fix, as its own task: when an account joins from a browser that holds a guest place on that plan, take over that place.

7. [minor] `apps/api/src/modules/plans/card.ts:95`. **On an "I decide" plan, old answers still count on the night page.** When the organiser changes the time or place, the plan page keeps apart people who said yes before the change. `coming` counts them all, so the night page can say "3 going" when 1 has said yes to the new time. Account holders were already counted this way; browser guests now are too. Found by reading, not run.
   - Smallest fix: for these plans, use the count from `i-decide-state.ts`.

8. [minor] `apps/api/src/modules/plans/card.ts:118`. **The check on typed names is narrower than the hand-over says.** Some forms of web address and phone number typed as a first name are still shown to people in the plan, as plain text.
   - Smallest fix: apply one stricter rule where the name is saved (`GuestFirstName` in `packages/contracts/src/guests.ts:163`), so every screen gets it.

9. [minor] `apps/api/src/modules/plans/card.ts:129`. **A co-organiser who is not in gets the count but no names.** The database view treats a co-organiser like the organiser.
   - Smallest fix: also allow the plan's co-organiser.

## pf20 (`claude/pf20-fix3-4oxzai` at 5a970c9ce): do the counts agree?

**Yes, except when the count is set by hand.** Both add account holders and guests who are in and approved, and both keep maybes apart. I read the same made-up plan with both:

| The plan | pf35a `coming.count` | pf20 `going` |
| --- | --- | --- |
| 2 account holders, 1 guest, 1 plus-one in; 1 guest out; 1 not approved | 4 | 4 |
| The same, one account holder now maybe | 3 | 3 |
| Then 8 set by hand | 8 | 3 |
| Then 1 set by hand | 1 | 3 |

pf35a is right on the last two: `plan/12` 1.4 says the count can be set by hand and the booking uses it.

pf20 already conflicts with `main` in 5 files. Once pf35a lands it is 14. The 9 new ones are `plans/read.ts`, `contracts/src/plans.ts`, both night `card.ts` files, `PlanHeader.tsx`, `selectors.test.tsx`, and the phone's `PlanForm.tsx`, `PlanHome.tsx` and `Result.tsx`.

**How to settle it: keep one field, `coming`, and drop pf20's `going`.** Keeping both would put two different counts on one plan.

- Take pf35a's side for the count in all 9 files.
- Keep everything else from pf20: event called off or sold out, `offTag`, `eventStatus`, and "N invited" in the web header, which pf35a does not show.
- These use `going` and do not all conflict, so change them by hand:
  - `Decided.tsx`: `comingOf(plan).count`, and `tableSizeOf(plan)` for the table.
  - `SelfBooking.tsx`: as in finding 4.
  - `(guest)/_components/plan/ItsOn.tsx`: `comingOf(plan).count`.
  - `bookings/agent/routes.ts`: `(await headCountOf(tx, plan)).total`, not `goingCount`.
- With `going` gone, the type check fails on any of these that is missed.
- Six pf20 test files set or read `going`: change them to `coming`. Then update the plan snapshots.
- Then remove the two F3 `test.fail` lines and the F3 workaround in `tests/journey/`.

I tried this locally and did not push it. Types are clean for API, web and phone. Tests: API 46 passed, web 623 passed (8 snapshots updated), phone 324 passed and 2 skipped. Only the page weight in finding 3 is left to solve. I did not run the browser journey on this trial.

## Tests

On pf35a merged with the new `main` (f086470a8):

```
packages/contracts   Test Files  25 passed (25)   Tests  346 passed (346)
apps/api             Test Files  6 passed (6)     Tests  102 passed (102)
apps/web             Test Files  20 passed (20)   Tests  602 passed (602)
apps/mobile          Test Files  19 passed (19)   Tests  313 passed | 2 skipped (315)
```

API files: plans-coming, plans-card, plans-guests, plans-lifecycle, plans-i-decide, plans-seats-hidden-votes. Web and phone: the plan and night folders.

- Type check: clean for contracts, API, web, phone and tests.
- First screens: `61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.8 KB.`

On pf35a merged with the earlier `main` (0f6436e4c):

- Lint on the changed files: clean.
- Browser journey, `faults.journey.ts`: `10 passed (52.0s)`. The fixed F3 case passes. The other 9 are known faults that fail as expected, two of them F3 on `Decided.tsx` and `SelfBooking.tsx`.
- `groups.journey.ts` was not run: this branch does not change it.

The full test suites were not run.
