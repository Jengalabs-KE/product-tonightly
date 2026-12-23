Round: 2 (check of the first fix)
Findings: 3
Blockers: 0
Majors: 0
Minors: 3
Tests: pass
1. [minor] apps/web/app/(consumer)/night/_night/card.ts:243, apps/mobile/src/features/night/logic/card.ts:342. Round 1 finding 3, still open. The notice knows only the guests this member can see by name. Tried on the database, with Brian as the member who paid:
   - Brian said maybe, 2 or more guests are coming: no notice.
   - The only guest is a plus-one whose name is hidden, which is how every plus-one starts: no notice.
   - Two named guests and one hidden: "Guests Akinyi and Known aren't in this split. Take their part off the bill first". Brian does that and the others still pay too much. On a bill of 6,000 for six, the three members pay about 1,333 each, not 1,000 (worked out by hand).
   Fix: use the count that is already in the card, for example "and 1 more person".
2. [minor] apps/web/src/consumer/plan/squareup-people.ts:34. Round 1 finding 2, still open. When the organiser set the head count by hand, a member's calculator leaves people out and does not say so.
3. [minor] Same two functions as finding 1, the line for "the organiser paid". New in this round. It says to ask the organiser to share the split, but not that the amount on the page is too high. On a bill of 4,000 for three members and one guest, the page tells Brian to pay Wanjiru about KSh 1,333. The right share is 1,000 (worked out by hand). Nothing is saved, but Brian could send it. The line for "another member paid" does say how to see the right share. Fix: add "Your share here is too high until then."
Verdict: ready to land. The major is closed on web and phone. The minors can wait.

## What was checked

The pxsplit-fix1 branch at `beca205ea`, on a local merge with `origin/main` at `ce05c6e89` (not pushed). No conflicts. Main has changed none of the files the fix changes.

## Is the major closed for every reader?

Yes. Nobody who paid is told to have someone else share the split. Each line was read from real plan views in the database. The phone gave the same words as the web in all 11 cases.

| Reader | Who paid | What they read about the guests |
| --- | --- | --- |
| Organiser | anyone | No notice. Right: the guests are in their split. |
| Member who is in | "I did" (how the page opens) | Take their part off the bill first, then ask them for it directly. |
| Member who is in | the organiser | Only Wanjiru can add them: ask Wanjiru to share the split. Right: Wanjiru gets paid back. |
| Member who is in | another member | Take their part off to see your share. Otieno needs to do the same. |
| Member, organiser's account deleted | themself, or another member | As above. Nobody is sent to an organiser who is gone. |
| Member who said maybe or is out | themself | No notice (finding 1). No wrong advice. |

A guest on the plan link does not see this page.

## Do amounts still add up?

Yes.
- Brian paid 4,000 for four and did what the notice says, on the database. Brian is the one paid back, and the two others owe 1,000 each. With the guest's 1,000 that is 4,000. Nobody pays twice.
- Wanjiru paid and shared with the guest in it: four shares of 1,000, paid back to Wanjiru.
- 20,000 made-up even splits, all four tips: take the guests' part off, then split. Every split added up to its total, with each member in it once. Each share was within 1 shilling of the share with the guests in. Web and phone gave the same shares.
- The calculator and the sums are the same files as in round 1.

## Did the fix break anything?

Nothing found. The "with Akinyi and Baraka" line on the night page still reads as before. Round 1 findings 4 and 5 are fixed too.

The new tests do catch the fault. With the old notice put back: web `Tests  5 failed | 1 passed (6)`, phone `Tests  1 failed | 3 passed | 92 skipped (96)`.

## Tests

All on the merge, after building the shared packages.

- Web (`consumer/plan`, `night`, `(guest)`): `Test Files  55 passed (55)` `Tests  970 passed (970)`
- Web, every test that uses a changed file: `Test Files  20 passed (20)` `Tests  538 passed (538)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  207 passed (207)`
- Phone, every test that uses a changed file: `Test Files  7 passed (7)` `Tests  189 passed (189)`
- API with the database, one file per run, each on its own copy of the test database: `ps34-bill-split` `Tests  9 passed (9)`, `pxbill-square-up` `Tests  4 passed (4)`, `plans-coming` `Tests  8 passed (8)`, `plans-guests` `Tests  17 passed (17)`, `wiring2` `Tests  26 passed (26)`
- Payments, all: `Test Files  7 passed (7)` `Tests  191 passed (191)`
- Contracts, all: `Test Files  25 passed (25)` `Tests  346 passed (346)`
- Own checks (removed again): database `Tests  3 passed (3)`, phone against web `Tests  1 passed (1)`, 20,000 splits `Tests  1 passed (1)`
- Typecheck, web and mobile: exit 0
- Lint of the changed folders, web and mobile: exit 0
- Web build and first screens: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.`

The first web test run and web typecheck failed because `@tonightly/payments` was not built yet. The counts above are from after the build.

Not run: the rest of the API, web and phone suites, the SQL test files (this work has no database change), a real browser and a real phone.

## For the orchestrator

- Still Nilay's decision, from round 1: may a member who paid add guests to the split? That is the full fix, and it would close most of finding 1.
- Not from this work: `scripts/db-start.sh` stops on a machine that has no `supabase_network_tonightly` network yet. It takes the missing network for one with the wrong setting and tries to remove it. Making the network by hand first gets past it.
- Not from this work: the `services/whatsapp` build fails (`TS6059`, `evals/people-cases.ts` is outside `rootDir`). The fix changes nothing there.
