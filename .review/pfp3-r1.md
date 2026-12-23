# pfp3, review round 1: phone Today and Explore feel

Round: 1
Findings: 4 (all minor)
Blockers: 0
Majors: 0
Minors: 4
Tests: pass
Verdict: no blocker or major. Ready to land once pf20 is on `main`. The minors can follow. The real-phone checks are still owed.

Reviewed: the pfp3 build branch at `2704b580f`, only what it adds over its start, the merge commit `96d3ffa4e` (10 commits, 41 files). It was merged locally with `origin/main` at `bb73ac4fc`; that merge was not pushed. The reviewer did not write the code. pf20's own open findings are not counted. M6-05 is left out on purpose and is not counted.
Phone paths are under `apps/mobile/src/features/` unless they start elsewhere.

"Before" is the start commit and "after" is the merge. Both web builds were driven in Chromium at 393 x 852 with made-up data. This matters because the tests replace the list library with a stand-in, and the browser runs the real one.

## Findings

1. [minor, got worse] `tonight/today/TodayRowsView.tsx:47-70`. **On Today, a card's photo no longer shows the press.** On the first touch, an identical photo is laid over the card to carry the shared tag. The card shrinks and dims under it; the copy does not. So the words shrink and dim while the photo, most of the card, stays still.
   - Seen while a finger was down: the card's own photo is 263.8 x 197.9 under a dim of 0.85. The copy over it is 272 x 204 with no dim. Before, there was no copy and the whole card answered.
   - The hand-over says "Today's row cards already had it", which was true before M6-03 was added.
   - Smallest fix: a photo slot in the kit card (group P1), as the hand-over suggests. Until then, add the copy when the tap goes through (`onPress`) and not on touch, if a phone shows the photo move still starts.

2. [minor, got worse, behind the U1 switch] `packages/contracts/src/data-rules.ts:317-321`, drawn by `u1/TrendingViews.tsx:58-85` and the web `trending/TrendingView.tsx:75-105`. **An old saved trend list with nothing in it is now a blank page.** The false claim is gone, as asked, but nothing took its place.
   - How to trigger: go offline with counts more than 2 hours old and pick an area with no trends.
   - Seen on the phone view. Before: "Nothing trending in ...", one line of reason and "Show all of Nairobi". After: only "Saved yesterday at 9am · Counts this week", with no message and no button. The web view has the same branches (read, not drawn).
   - Smallest fix: when there are no rows and the counts are old, give a title such as "No fresh trend counts for Karen" and keep the "Show all of Nairobi" button. Add one test that draws the view.

3. [minor, browser build only] `tonight/today/TodayRows.tsx:36-57`. **In a browser, going back to Today lands near the bottom of the page.**
   - How to trigger: scroll Today down, open a card, go back. Seen: scroll place 1100 before opening, 4444 after. The start commit comes back to 1100. Explore's home, and changing tabs, keep their place.
   - Cause: the browser's own scroll anchoring. The rows are empty for a moment and then grow by 3344, and the browser follows what stands below them. With anchoring switched off in the page, the place was kept. Phones have no such rule and the list's own version is off, so I do not expect it there. Not proven on a phone.
   - It is minor because this browser build is our preview, not the web app people use.
   - Smallest fix: `overflowAnchor: "none"` on the list's scroll box on web only.

4. [minor] `explore/components/ItemCard.tsx:213-218`. **The hold menu has no Save in four places.** M7-06 asks for save, share and not for me. Save shows only when the screen passes `onSave`. Four do not: the card strip under Explore's map (`ExploreScreen.tsx:420`), search results (`search/SearchScreen.tsx:201`), search's map cards (266, 270) and a place's events (`place/PlaceScreen.tsx:405`).
   - Smallest fix: pass `saved` and `onSave` on Explore's map strip here. Leave the other three to group P4 and say so in the hand-over.

## The three pf21 minors it was given

| Minor | Result |
| --- | --- |
| "Try again" wiped the list when only some rows failed | **Closed.** In the browser, with one row failed and the server then down: before, 0 rows and the error page; after, the rows stay and the banner says "We couldn't refresh". |
| An area called quiet after a partly failed read | **Closed.** With the nearby read failed and fewer than 3 cards left, the row says it failed and no quiet card shows. One cost, as the pf21 check proposed: the 1 or 2 cards that did load are dropped from that row. |
| Saved old counts said "Not trending this week" | **Closed as said** for the place page. The list lost its false claim too, but see finding 2. |

## Item by item

| Item | Result |
| --- | --- |
| M3-12 press | Works on tiles, rows, saved rows, pins, chips and links. Finding 1 on Today. |
| M5-03 Today is a list | Works, with a smaller gain than the hand-over says ("Rows off the screen are not drawn"). Cards made at once: 64 before; 40 after in a browser (all 8 rows). With the phone's look-ahead distance set by hand in the build: 20, in 5 of 8 rows. |
| M5-04 feeds are lists | Works. No card was cut off in Today's rows, Explore's rows or the map strip. Tapping a pin brings its card into view, first and last included. |
| M5-05 pull ring | Read, and its tests pass. It cannot be seen in a browser. While loading, it stays at the top of the screen even if the person scrolls down. |
| M6-03 shared tags | One tag at a time, moved by touch. Its tests pass. The move itself needs a phone. |
| M7-06 hold menu | Hold, Not for me, "Hidden." and Undo all worked with a mouse, and the card did not open by mistake. A finger hold in the browser did not open it. I did not find out why, so check it on a phone. |
| M9-02 loading shapes | Real gain; see the numbers below. |

Page shift while loading (lower is better):

| Screen | Before | After |
| --- | --- | --- |
| Today, no live plan | 0.169 | 0.011 |
| Today, with a live plan | 0.220 | 0.197 |
| Explore, 8 trending events | 0.142 | 0.009 |
| Explore, nothing trending | 0.017 | 0.028 |

- With a live plan, the plan card arrives late and pushes everything down by 300 points. That was so before. It is the largest jump left on Today and worth its own row.
- A Today row's shape is 325 high and a full row is 394. The hand-over already says the shapes are not exact.

## Reduce Motion

Holds. The ring only fades, pins change size at once, the press keeps its dim without shrinking, the held card does not lift, and photos carry no shared tag. Tests cover the ring and the pins; I read the rest in the code. Sliding the map strip to a picked pin is still animated, as before.

## Also checked and sound

- **Reused rows.** The photo tag and the hidden state belong to the place or event, so a reused row does not pass them on.
- **Loading more.** The new list can ask for the next page more than once. Both feeds guard it, and a failed page does not loop.
- **"Not for me".** Nothing is sent and nothing says it is remembered. It clears when someone else signs in.
- **Page errors.** None in any browser run. The only new-build messages were missing settings and routes the made-up server does not have; the start commit has the same ones.
- **Commits.** Right author, no credit lines.

## For landing

`main` conflicts in two files, neither of them a pfp3 file. I settled them like this, and the type check is clean. The Ask and WhatsApp tests were not run on it.
- `apps/api/src/modules/ask/stream.ts`: one import line; keep both `freshnessLabel` and `sttCost`.
- `apps/api/src/modules/whatsapp/runtime.ts`: `main`'s `new DbBookingPort(this.outbox)` with pf20's `NoSuggestions` rule. Do not bring back `FixtureSuggestions`.

## Tests run on the merge

- Phone, all: `Test Files  125 passed (125)` / `Tests  1949 passed | 2 skipped (1951)`
- Contracts, `pf21-states` and `data-rules`: `Test Files  2 passed (2)` / `Tests  76 passed (76)`
- API, `today.test.ts`: `Test Files  1 passed (1)` / `Tests  18 passed (18)`
- Type check: clean for contracts, API, web and phone.
- Lint: clean on every changed code file.
- Web build of the phone app: exit 0, before and after.

Not run: the web app's tests, API tests that need a database, the browser journeys, a native build, a phone or simulator.

## Still needs a phone

Everything on the hand-over's list, and first: back from a card on Today keeps the place (finding 3), a finger hold opens the menu and scrolling does not, and the press on a Today card (finding 1).
