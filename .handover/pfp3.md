# pfp3: premium feel, phone Today and Explore (M3-12, M5-03, 04, 05, M6-03, 05, M7-06, M9-02)

**This branch lands only after pf20 is on `main`.** It starts from `claude/pf20-fix3-4oxzai` with `origin/main` merged into it.

Status: blocked (one item only: M6-05). The other seven items and the three extra fixes are finished and pushed.

**Why M6-05 is blocked.** The kit sheet is a modal with a dim layer. The panel on the two v3 map screens sits beside a live map. A modal would cover the map and stop taps on the pins. It needs a "peek" mode in the kit sheet: stays low, no dim, map still works. The kit belongs to group P1. I did not guess a different design. The panel is unchanged.

23 Dec 2026. Row PF33/PF34, group P3. Ran as: the model set in the brief, effort high. (Model names are left out of committed files, as in `pft.md`; the session's reply gives it.) No helpers were started. Nothing was tried on a phone or in a browser.

**Needs a new app build** to see the shared-photo move and the long-press on a phone (they use the libraries and build switch that pfp2 added).

## What changed, item by item

| Item | Fix | Test |
| --- | --- | --- |
| M3-12 press feedback | Cards, saved rows, place rows, map pins, removable chips, link radio rows, the area button, Things to do cards and two links in "Why this?" now use the kit `Pressable`. A map pin that changes size springs to it (no spring under Reduce Motion). Today's row cards already had it on `main` (kit card). | `explore/__tests__/pressFeedback.test.tsx` |
| M5-03 Today is a list | Today is one kit list: the top of the page, one item per row, then For you/Seen. Each row is a sideways list. Rows off the screen are not drawn. | `tonight/__tests__/todayList.test.tsx` |
| M5-04 feeds are lists | Explore's home, a feed's page, Tomorrow, search results, the card rows and the map's card strip use the kit list. | `explore/__tests__/screens.test.tsx`, "Feeds are lists (M5-04)" |
| M5-05 pull to refresh | iPhone: one drawn ring follows the pull, turns while loading, light haptic when the pull takes. Reduce Motion: fade only. Android gives no pull distance, so its own puller (which follows the finger) stays, in theme colours. A browser has no pull. | `explore/__tests__/pullRing.test.tsx`; `screens.test.tsx`, "Pull ring on the screens" |
| M6-03 shared photo tags | The card photo carries the place or event tag while it is the card last touched. So one tag means one photo, even with the same place in two rows, or Today and Explore both open. Done on tiles, rows, v3 place rows and pin card, and Today's cards. | `explore/__tests__/cardPhoto.test.tsx` |
| M6-05 kit sheet on v3 | **Not done.** See above. | none |
| M7-06 long-press menu | Holding a place or event card opens Save (or Remove from saved), Share, Not for me, with a haptic. Screen readers get "More actions". "Not for me" leaves "Hidden. Undo". | `explore/__tests__/holdMenu.test.tsx` |
| M9-02 loading shapes | Today holds one row shape for each row the server will send (8, or 9 late at night and on Right now), and the time chips' height. Tilly's shelf already had three card shapes on `main`; I added the place for its line. Explore, feeds, Tomorrow, search, Trending, For you and Seen each hold their own shape. **"Load the next row's photos early" is not done: Today's cards carry no photo, so there is nothing to load.** | `tonight/__tests__/todaySkeleton.test.tsx` (also checks the row count against the server's rules at every hour and chip); `screens.test.tsx`, "Explore's loading shapes" |

M3-12, M5-03 and M5-04 tests were run against the old code and failed there. The others test things that did not exist before.

## The three open minors of `.review/pf21-c1.md`

Each had a test that failed first.

| Minor | Fix | Failed first |
| --- | --- | --- |
| "Try again" wiped the list when only some rows failed | `TodayRows.tsx`: with rows on screen, try again works like a pull and keeps them. | 2 failed, 1 passed |
| An area was called quiet after a partly failed read | `apps/api/src/modules/places/today.ts`: if the nearby read failed and too few cards are left, the Reliable row says it failed. | 2 failed, 16 passed |
| Saved old counts still said "Not trending this week" | `packages/contracts/src/data-rules.ts`: old counts never make that claim, saved or not. | 2 failed, 23 passed |

About `.review/pfp2-r1.md` minor 1: the kit `Pressable` on `main` already keeps the caller's own opacity and transform. Nothing to do.

## The merge of `main` into pf20

Done as "How to settle the merge" in `.review/pf20-c2.md` says. `main` had also gained pf35a, which caused more conflicts than that note lists. I settled those as `.review/pf35a-r1.md` (branch `claude/pf35a-rev-tajv0e`) says: `coming` replaces pf20's `going`; pf20's event-changed lines stay. pf20's own open findings were not touched.

`main` has moved again since (checked at the end). A trial merge conflicts in `apps/api/src/modules/ask/stream.ts` and `apps/api/src/modules/whatsapp/runtime.ts`. Neither is a P3 file. I did not merge again.

## Tests run

Only the changed files and those beside them.

At the branch head:

- Phone: `features/tonight`, `explore`, `place`, `search`, `event`, `thing`, `u1`, `ask/anywhere`, `ui/__tests__/screens.test.tsx`, `shell/__tests__/made-up-gate.test.tsx`: `Test Files  49 passed (49)` / `Tests  777 passed (777)`
- Contracts: `pf21-states`, `data-rules`: `Test Files  2 passed (2)` / `Tests  76 passed (76)`
- API: `test/today.test.ts`: `Test Files  1 passed (1)` / `Tests  18 passed (18)`

Right after the merge (none of these files changed since, except where listed above):

- Web, plan pages (`--project plan-views`, 8 snapshots updated): 16 files, 510 passed
- Web, `consumer/plan`, `(consumer)/night`, `(guest)/_tests`, `consumer/test`, `(consumer)/places`: 72 files, 1254 passed
- Phone, `features/night`, `features/plan`: 19 files, 346 passed, 2 skipped
- API: screen-claims, plans-coming, plans-card, plans-guests, pb5-tilly-booking, freed-alerts, today: 7 files, 87 passed

After the minors: web trending, u1 and today tests: 4 files, 46 passed.

Type check: clean for contracts, api, web and phone. Lint: clean on the P3 and minor files. The browser journey (`tests/journey`) and the full suite were not run.

## Done when

- **Each item listed with its fix and its test:** yes, above. M6-05 has neither.
- **Type check clean:** yes.
- **What needs a real phone is listed, not claimed:** yes, below.

## Needs a real phone

- Press look and pin spring: that they feel right.
- Today and the feeds: scroll speed, and that nothing jumps while rows load. The old shift number (0.512) was not measured again.
- Sideways rows: their height is set by the list library. Check no card is cut off, on Today, Explore and the map strip.
- Pull ring: its place under the header, and that the system spinner really is hidden on iPhone.
- Android puller colours.
- The shared photo: it moves only once P4 tags the page photo (M6-04).
- Long press inside a scrolling list: that scrolling does not open the menu, and that the sheet opens.

## Shared lines (other sessions may touch these)

- `apps/mobile/vitest.config.ts`: one alias line. Tests use a plain stand-in for the list library (`features/explore/__tests__/stubs/flash-list.tsx`), because it cannot run without real sizes. Any session that draws a list in a test needs this.
- `apps/mobile/src/ui/__tests__/__snapshots__/screens.test.tsx.snap`: Today, Explore and Explore feed snapshots updated.
- `explore/components/ItemCard.tsx`: search and place pages (P4) use these cards, so they get the long-press menu too.
- `explore/hub/refresh.tsx`: `usePullRefresh()` now gives `{ control, onScroll, ring }`, not one element.
- `explore/components/Parts.tsx`: `Loading` stays for P4's pages. New `RowsLoading`.
- `tests/journey/faults.journey.ts`, `groups.journey.ts`: changed by the merge settle only.

## Known limits

- "Not for me" lasts until the app closes. Nothing is sent or remembered: the feeds have no route for it.
- Share and Not for me have no visible button on a card, only the long press.
- The long-press menu is on `ItemCard` only, not on Today's row cards. Tilly's picks already have their own menu.
- Today's card photo is inside the kit card, so the tag sits on an identical copy laid over it. A photo slot in the kit card (P1) would be cleaner.
- Loading shapes are close to the real size, not exact. A row that comes back empty is shorter than its shape.
- For you and Seen, under Today's rows, still draw up to 10 cards at once.
- An old saved trend list can still be headed "Saved … · Counts this week" (seen while fixing the third minor).
- From `.review/pf35a-r1.md`: `/plans/[id]` with pf20 added is 300.2 KB, over the 300 KB first-screen limit. Not measured by me. The pf20 landing has to trim it.

## Left to do

- M6-05, after the kit sheet has a peek mode.
- Loading next-row photos early, once cards have photos.

Suggested line for `STATUS.md`: "pfp3 (phone Today and Explore feel): seven of eight items done and pushed on its branch; M6-05 waits for a peek mode in the kit sheet; lands after pf20; not tried on a phone."
