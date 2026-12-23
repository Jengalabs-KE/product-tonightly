# pfw2 review, round 1

Round: 1
Findings: 8
Blockers: 0
Majors: 0
Minors: 8
Tests: pass (web 2104 of 2104; type check and lint clean; first screens 61 measured, 0 over)

Reviewed: the pfw2 branch (`motion-reduced-setting-14popu`) at 3b6e8417a, merged locally on `origin/main` ee710824f. No conflict and no shared files. The merge was not pushed.

**Verdict: clean.** All four items (M4-07, M5-10, M6-11, M9-10) do what they say. Two things did get worse than `main`, both small and both easy to fix: findings 1 and 2.

## Minors

1. **A slow photo is now a blank box until all of it has arrived.** `apps/web/app/(consumer)/explore/Photo.tsx:12-16`, used for the main photo on the live place page.
   - `main` draws the photo from the top as it comes in. This branch sets it to invisible once the page's code runs, and shows it only at the end. The photo's words are hidden too.
   - Seen with a photo sent over 5 seconds: `main` showed the top part by 2.9 s. This branch showed nothing until 5.0 s.
   - A venue photo can be up to 6 MB and is not made smaller, so on a weak line the box could stay empty for much longer.
   - It can also hide a photo that is already partly drawn, because it is hidden only after the page's code loads (at 1.9 s in this test). I saw it switch to invisible, but did not catch a drawn part disappearing.
   - Smallest fix: put a grey fill behind the photo, and do not hide a photo that was already in the page when it arrived.
2. **If the map fails, real pins sit on made-up streets.** `apps/web/app/(consumer)/explore/motion.css:46-52` and `ExploreMap.tsx`.
   - With the tile host blocked, 30 pins showed on the drawing, with working zoom buttons. It looks like a real map. After 15 s the "map didn't load" notice came up below it, and the drawing stayed. On `main` the box is plain grey.
   - The pins also sit on the drawing during a normal slow load. The work list asks for the drawing, but not for pins on it.
   - Smallest fix: remove the drawing when the map has failed, and hide the pins until the map style is in.
3. **The full-data photo page crops every photo to 4:3.** `apps/web/app/(consumer)/u1/PlaceDataView.tsx:209`. `main` shows the whole photo. A tall photo now loses its top and bottom, and there is no other page that shows it whole. This is a preview page on made-up data, and the builder listed it. Fix before real photos arrive: carry each photo's real size, or fit it without cropping.
4. **The card does not shrink back on the way back.** `design/MOTION.md` says to "go back there". The builder listed it: it needs a change in group W1's shared layout. It needs an owner.
5. **Opening an empty search flashes four result cards.** `apps/web/app/(consumer)/search/loading.tsx`. With no words typed, the page that follows is "What are you after?", not results. (Read, not timed.)
6. **The fade comment is wrong.** `motion.css:41-42` says the photo fade stays under Reduce Motion. It does not: the kit switches it off, and the photo just appears. The result is fine. Fix the comment.
7. **Shared components now import from a page folder.** `TodayRows.tsx`, `CollectionRows.tsx`, `ExploreMap.tsx` and `ExploreMapLoader.tsx` in `src/consumer/components/` import from `app/(consumer)/explore/`. `CardGrow`, `Photo` and `motion.css` would sit better in `src/consumer/`.
8. **Many of the new tests only read the source text.** For example, `motion.test.tsx` checks that a file contains `<CardGrow />`. They would pass if the style had no effect. The browser checks below cover that today, but nothing in the suite does.

## The four items

| Item | Result |
| --- | --- |
| M4-07 press | Correct. The whole row or card is the link. Rows highlight and dim; result cards and the "Filters" line scale to 0.97 and dim to 0.85. Under Reduce Motion only the scale goes. Keyboard focus shows on the whole row or card. |
| M5-10 long lists | Correct. Page heights match `main` within 10 px on What's on and Explore. Search is 59 px out until you scroll. On What's on and search, going back landed on the same card. Explore sometimes lands 108 px off, and `main` does the same. |
| M6-11 card grows | Correct on Explore, What's on, search, trending, full-data events and things to do. Only the tapped card moves. Tapping a second card while the first is loading moves the name to the second. Nothing animates under Reduce Motion. |
| M9-10 loading | The map drawing and photo sizes are in place. Findings 1, 2, 3 and 5 are here. |

One change to know about: result, trending and event names are no longer underlined, because the whole card is the link. This matches the kit's other cards.

## Checks run

On the merge with the newest `main` (ee710824f):

- Whole web suite, in two halves: `Test Files  64 passed (64)` / `Tests  1100 passed (1100)` and `Test Files  63 passed (63)` / `Tests  1004 passed (1004)`
- `tsc --noEmit` in `apps/web`: clean. `eslint .` in `apps/web`: clean.
- First-screen check: `Budget kept.` 61 pages measured, 0 over 300.0 KB.

On the merge with `main` as it was when the review began (5741e256d):

- First-screen check on both sides: this branch adds 1.2 to 1.8 KB to the pages it touches. It adds nothing to the four biggest pages except `/explore` (290.2 to 291.5 KB).
- Do the new tests catch the old state? Yes. `motion.test.tsx` on `main`'s code: `Tests  17 failed | 1 passed (18)`.
- Browser checks, production builds of both sides, Chromium, 390 px wide (page heights also at 1280 px), made-up data from a stand-in API. These were not repeated after `main` moved; the new commits share no file with this branch.

Not run or not seen:

- `turbo` would not start here (`Exec format error`), so its tasks were run directly in `apps/web`. No other package changed.
- Today and collections with cards on them: the stand-in API had no data for these. Their code and unit tests were read.
- Real map tiles, a real phone, Safari and Firefox.
- The builder's layout time figures were not measured again.

## For the merge

- **`/plans/<id>` is now at the limit: 300.0 of 300.0 KB.** It was 299.9 before `main` moved. This branch adds nothing to it. The next change to code that every page loads will probably fail the check.
- The reviewed branch's full name breaks decision 146. Rename it when it lands, as its hand-over also asks.
