# pxwalk9-fix1: repair of round 1 (phone, finding places and events)

Status: finished

Ran as: model sonnet, effort medium.
Base: the piece at 2eb9cc501 with main (e3e7d0d6f) merged in. Review: `.review/pxwalk9-r1.md`.

## What changed

| Point | Change |
| --- | --- |
| M1 | Search keeps the phone's top inset: the Back button starts 67 down with an inset of 59, and 8 down with none. The other pages of the piece were looked at by reading: Save from a link, Explore and the place page (loaded, loading and dead) already keep it. |
| M2 | "Write a Take" is back on the place page and opens the composer (`nav.write` for the place), signed in and signed out. Not on a place that is gone or was never found. Row m26 is put right. |
| n1 | On the phone, words with no a to z or 0 to 9 (once accents are off) count as not matched. `packages/ranking` is unchanged and has a row. |
| n2 | "Search with filters" is at the right again. |
| n3 | On Explore's home list and its search results the button is the first row and scrolls with the page. Under the map, a feed's page, Tomorrow and the v3 screens it keeps a row below, as there is no one list to join. |
| n5 | The held-search tests wait until the search was asked before letting it go. |
| n6 | The note in `shell/TabsLayout.tsx` is corrected. |
| n4 | Not changed; it has a row. |

## The server and a Take without a plan or a visit (M2)

The server accepts both: `planId` is optional, and with no proof of a visit the Take is saved without a Visited mark. So the button says nothing extra, and the words in `features/takes/PlanTake.tsx` are unchanged (they are true again).

The button shows on every place the page can load, closed or opening soon too, as the server takes a Take for any listed place. The server can still refuse for other reasons, which the composer shows when posting: the person's own venue or a close competitor of it, a recent Take already there, the daily limit.

## Every changed word, for the owner

| Page | Before (first round) | Now |
| --- | --- | --- |
| Place page | no button | "Write a Take" (the words main already had; its "comes soon" line stays gone) |
| Search, words of another alphabet alone | unrelated results | the existing "Nothing matches yet" |
| Search, such words with a chip on | unrelated results, no line | the existing "Your words didn't match any place or event, so these fit your chips and filters." |

No new sentence was written.

## Files

- `features/search`: `SearchScreen.tsx`, `SearchEntry.tsx`, `__tests__/premium.test.tsx`, `__tests__/walkRepair.test.tsx` (new).
- `features/place`: `PlaceScreen.tsx`, `__tests__/walkFixes.test.tsx`, `__tests__/writeTake.test.tsx` (new).
- `features/explore`: `ExploreScreen.tsx`, `__tests__/searchEntry.test.tsx` (new).
- `shell/TabsLayout.tsx` (the note only).
- Outside the listed folders, for n3: `apps/mobile/app/(tabs)/explore.tsx`, which now hands the button to the Explore screen.
- `ui/__tests__/__snapshots__/screens.test.tsx.snap`: back to main's copy, as the button is back.
- `docs/OPEN-ITEMS.md` (three rows), `.handover/pxwalk9.md` (row m26 and its word row).

One older test changed what it expects: m26 in `walkFixes.test.tsx` said there is no button; it now says the button opens the composer. The two dead-page tests also check that there is none.

## Tests run

Shared packages were built first (`pnpm --filter '@tonightly/mobile^...' run build`).

1. New and changed tests against the old source:
   - `Test Files  5 failed (5)` / `Tests  17 failed | 31 passed (48)` (walkRepair, searchEntry, writeTake, walkFixes, the screen pictures)
   - `walkRepair.test.tsx` again after its guard cases were folded into the red tests: `Test Files  1 failed (1)` / `Tests  7 failed (7)`
2. n5, shown by making the page ask 120 ms after it says it is searching (a temporary change, taken out):
   - old test file: `Test Files  1 failed (1)` / `Tests  2 failed | 5 passed (7)`
   - new test file: `Test Files  1 passed (1)` / `Tests  7 passed (7)`
3. Types (`pnpm run typecheck`) and lint (`pnpm run lint`) in `apps/mobile`: both exit 0.
4. The whole phone app, once, nothing beside it:
   `Test Files  199 passed (199)` / `Tests  3125 passed | 2 skipped (3127)`

No test is still running.

## Done when

| Point | State |
| --- | --- |
| M1 closed with tests at 59 and 0 | Done |
| M2 closed with tests: composer opens, sent without a plan, for this place, once after a double tap, back leads to the place; signed out; none on a dead page | Done, against a made-up API |
| n1, n2, n3, n5, n6 closed with tests | Done for n1, n2, n3, n5. n6 is a note in the code: no test can hold it |
| Every changed word and the counts in this file | Done |
| Pushed | Done |
| No test runs any more | Done |

## Known limits

- Nothing was looked at in a browser or on a phone. The layout changes are held by tests of styles and of what sits in which list.
- The double tap tested is on "Post Take". A double tap on the place page's "Write a Take" was not tried.
- Signed out, the sign-in step of the composer has no Back button of its own (a row in `docs/OPEN-ITEMS.md`).
- A place kept visible only because a plan chose it, and no longer listed, shows the button; the server then refuses with "That place isn't listed."
- A word made only of Latin letters that have no plain form (such as "ø" alone) counts as not matched on the phone.
- The session's branch name does not follow the repository's naming rule. Rename it when landing. The automatic message of the merge of main (89365472d) holds that branch name; it was pushed with the first commit and not rewritten.

## What is left

- Land the branch.
