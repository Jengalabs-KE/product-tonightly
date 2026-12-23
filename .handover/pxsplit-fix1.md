# pxsplit-fix1: the notice about guests gives the right advice to the person reading it

Status: finished
Model and effort: the model this brief set, effort medium
Branch: claude/pxsplit-fix1-t1nh4k, from origin/claude/pxsplit-guest-validation-znh13y with origin/main at 0b845c7 merged in (no conflicts)

## What changed
Fixes finding 1 (major) of `.review/pxsplit-r1.md`, on the web night page and the phone. The review is copied into this branch.

A member who is not the organiser can't put guests in a split. The notice now depends on who is picked under "Who paid the bill?":

| Who paid | What the member reads after "Guests Akinyi and Baraka aren't in this split." |
| --- | --- |
| "I did" (how the page opens) | Take their part off the bill first, or everyone else pays too much. Then ask them for it directly. |
| The organiser | Only Wanjiru can add them: ask Wanjiru to share the split. |
| Another member | Take their part off the bill to see your right share. Otieno needs to do the same, and ask them for it directly. |

The member who paid is no longer told to have someone else share the split. The organiser still sees no notice, because they can add guests.

Files: both `card.ts` (`guestsLeftOut`), `SquareUpView.tsx` (web), `SquareUp.tsx` (phone), and tests. No API, contract or database change.

Minors fixed, because they are in the same lines:
- Finding 4: it no longer says "joined by the link" about a plus-one added by name.
- Finding 5: if the organiser is gone, nobody is sent to them.

## Tests
Only the changed files' tests and those beside them.

Failed first, with the old notice:
- Web: `Tests  5 failed | 10 passed (15)`
- Phone: `Tests  1 failed | 3 passed | 92 skipped (96)`

After the fix:
- Web, `night/_tests` and the calculator's guest test: `Test Files  7 passed (7)`, `Tests  119 passed (119)`
- Phone, `features/night`: `Test Files  9 passed (9)`, `Tests  207 passed (207)`
- Typecheck of web and phone: exit 0. Lint of both night folders: exit 0.

Not run: the full suites, the API and database tests (no change there), the web build and its first-screen size check, a real browser and a real phone.

## Done when
- Start from the pxsplit branch and merge main: done.
- Read the review and copy it in: done.
- Fix the major on web and phone, the member who paid included: done.
- A test that failed first: done, on both.
- Minors only where small and in the same lines: findings 4 and 5 done; 2 and 3 not.

## Known limits
- The member who paid has to work out the guests' part and take it off by hand. The app does not do it for them.
- Finding 3 is open. The notice covers only guests named to the member. A member who said maybe sees no guest names, so gets no notice. A hidden plus-one is not mentioned. If that member paid, the shares can still be too high with no warning.
- Finding 2 is open: the web calculator does not say when more people are coming than it lists.
- If the organiser picks a member as the payer, the organiser's page still says that member shares the split. It does not say the member can't add the guests. The member's own page does.

## Left for the orchestrator
- Nilay's decision, from the review: may a member who paid add guests? That is the full fix. It also decides which hidden plus-one names they see.
- `STATUS.md` was not changed on this branch.
