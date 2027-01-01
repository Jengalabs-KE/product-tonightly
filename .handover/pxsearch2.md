pxsearch2

Status: finished


## Founder said

(nothing)

## What changed

- Phone search screen (`features/search/SearchScreen.tsx`): the next page is asked for by the pages read, not by the rows held.
- Past the last row the server gives, the screen shows the website's words in place of "Show more". No call is made that the server would refuse.
- Same screen: a first page with every row left out, with more behind it, no longer reads "Nothing matches yet". It says "Nothing to show yet. There may be more." and keeps "Show more".
- Explore's search results (`features/explore/ExploreScreen.tsx`) had the same counting (it loads more on scrolling, without a button). Mended the same way, with the same words at the end. A page with every row left out is read past, so the list does not stand still.
- The other phone lists with "Show more" or "More ..." were read: Activity, your Takes and profile lists, Seen, the Takes feed, a place's Takes (both screens) and comments. They go on from a marker the server gives, so rows held are not counted. Feed pages ask by page number. None needed a change.
- `docs/OPEN-ITEMS.md`: the row on empty pages now names the phone too; one new minor row for the Explore map.
- No server, database or package change.

## For landing

`docs/OPEN-ITEMS.md` on this base has no pxsearch1 phone rows. If the rows from the pxsearch1 check (round 2) are added later, leave out or close the two phone rows (major 1 and minor 2): this piece mends both.

## Tests run

Through the heavy gate, on the finished code.

`vitest run src/features/search src/features/explore src/ui/__tests__/screens --maxWorkers=2`

```
 Test Files  38 passed (38)
      Tests  411 passed (411)
```

`turbo run lint typecheck --filter=@tonightly/mobile`

```
 Tasks:    6 successful, 6 total
```

The new tests (`search/__tests__/longList.test.tsx`, `explore/__tests__/searchPages.test.tsx`) with the two screens as on origin/main:

```
 Test Files  2 failed (2)
      Tests  6 failed | 1 passed (7)
```

The one that passes checks only that the limit in the app is the route's limit.

## Done when

1. Next page asked by pages read; test with rows left out of each page; red without the change: done.
2. Stops at the last page and says so: done.
3. Same counting in other lists: one found (Explore's search results), mended. Rows in `docs/OPEN-ITEMS.md`: done.
- Counts in the hand-over: here (`.handover/pxsearch2-r1.md`, the name for a run on the server).
- Pushed: not by this session; committed only, the orchestrator pushes.
- No test still running: yes.

## Known limits

- Not seen on a phone or in a browser; the screens ran in the test environment only.
- The website's words say "this page"; on the phone the list is one long page. Kept word for word.
- The phone shows up to 520 rows of one search; the server skips no further than 500.
- In the browser build, Explore may ask for the same page twice as a scroll ends. No row shows twice and none is missed.
- The map of Explore's search results shows only the pages the list has read (row in `docs/OPEN-ITEMS.md`).

## Left

Nothing in this piece.
