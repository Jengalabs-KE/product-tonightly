# pxsearch2: a long list on the phone can be read to its end, check round 1 of 1

Reviewed commit: `bba86359d` on `oracle/pxsearch2-line`
Blockers: 0
Majors: 3 (main has all three; this piece caused none and makes none worse)
Minors: 7
Tests: pass
Verdict: may it land: **yes**, on top of `f6747b1`, with the three majors added to `docs/OPEN-ITEMS.md`. If the rule is that nothing lands while main has an open major in the same lists, the answer is no until they are mended.

`main` moved during the check, from `c4c1100f9` to `f6747b1`, and that commit changes the search on the server. The results below are for the two joined on this machine (the join was not pushed). On the older main the phone's filtered lists still stopped after two pages, because of a fault on the server. `f6747b1` mends that fault, so **this piece needs `f6747b1` under it**.

The join has one clash, in `docs/OPEN-ITEMS.md`. See "For landing".

The checker did not write the code. Made-up data only, on a local throw-away database built from all migrations: 6,000 places (one in four a bar or a club, one in ten everyday) and 240 events. The real API code answered, for a guest. The phone's own screens ran in the phone's test environment. "Tried" means that. "Read" means in the code only.

## 1. Is every row reached once, and does "Show more" end?

Yes, in all 44 lists. "There are" is a separate count from the same server, with places and events asked for one by one. "Main" is the phone's screen as on `f6747b1`, on the same data, after 40 presses.

### Search screen, 32 lists

| List | Main | With this piece | There are |
| --- | --- | --- | --- |
| Can book | 16, stuck | 160 | 160 |
| Price up to 1 / 2 / 3 | 57 / 68 / 54, stuck | 120 / 240 / 280 | 120 / 240 / 280 |
| Tag: outdoor, good for dates | 50 / 68, stuck | 177 / 233 | 177 / 233 |
| Tag: with friends, big groups | 50 / 49, stuck | 176 / 177 | 176 / 177 |
| Tag: live music, rooftop, late night | 244 / 244 / 245 | 244 / 244 / 245 | 244 / 244 / 245 |
| Rating 4 / 4.5 and up | not run | 179 / 80 | 179 / 80 |
| Open now / Right Now / Events | not run on this main | 125 / 103 / 160 | 125 / 103 / 160 |
| A rarer word | not run | 120 | 120 |
| With a word: can book, rating 4, rooftop | not run | 66 / 21 / 27 | 66 / 21 / 27 |
| With a word: open now, Drinks, Events | not run | 19 / 83 / 240 | 19 / 83 / 240 |
| Can book with Places / with Drinks | not run | 160 / 101 | 160 / 101 |
| Price 3, with a word | not run | 0, "Nothing matches yet" | 0 |
| Food, Drinks, Nightlife, Places, a common word, Places with a word | not run | 520 each, then the cut words | more than 520 |

- No row was on the screen twice. "Show more" went away in every list. The server refused no call.
- "Stuck" means that "Show more" stayed and brought nothing new.
- With no word, chip or filter this screen lists nothing, by design ("What are you after?"). So "no filter" was tried as Places alone and as words alone.

### Explore's search results, 12 lists

| List | With this piece | There are |
| --- | --- | --- |
| Open now / Under KSh 2,500 / Events | 125 / 306 / 160 | 125 / 306 / 160 |
| Rated 4+ / Date night | 179 / 65 | 179 / 65 |
| A rarer word / Rated 4+ with a word / Drinks and Open now | 120 / 21 / 22 | 120 / 21 / 22 |
| Within 2 km | 378 after 26 pages, then the cut words | more |
| Food / Drinks / a common word | 520 each, then the cut words | more |

## 2. Past the last row: what does it say?

- **The list is over:** "Show more" goes away and the count loses its "+". The number was the true one in every list above.
- **The list is cut** where the server skips no further: "The list goes no further than this page. Narrow your search to see if there is more." This is true. The count keeps its "+", as in "520+ results".
- **A first page with every row left out:** "Nothing to show yet. There may be more.", with "Show more". This is true (seen in the piece's own test).
- **Not true** for things to do: major 1.

## 3. Pulled down again, a filter changed half way, a slow answer

| Case | Search screen | Explore's results |
| --- | --- | --- |
| Pull down | This list has no pull (read) | The same (read) |
| Filter or words changed while a page is on its way | None of the old rows once the new list is in; it is read whole, 70 of 70 (tried) | The same (tried) |
| Back to the first list while its page is late | 70 of 70, none twice (tried) | 70 of 70, none twice (tried) |
| That late page fails | The new list says that it failed: major 3 (tried) | Not carried over (read) |

While a new search runs, the Search screen keeps the old rows, faint, under "Searching…" and without "Show more". That is the design on main, and the screen says so.

## 4. Every other list with "Show more"

| List | Result |
| --- | --- |
| Things to do, in Search | **Stops at 48 and says "48 results": major 1** (tried) |
| Takes feed, "Yours" | **Stops at 30 and says nothing: major 2** (tried) |
| Takes feed, "Friends" | Goes on by the server's marker, without repeats (read) |
| Activity, "Your Takes" on Me, Seen, a place's Takes | Go on by the server's marker. A late page is dropped if the end of the list has moved (read) |
| Comments under a Take; Takes on the place page | Go on by the marker. A small hole is possible: minor 3 (read) |
| Explore's feeds | Ask by page number. A late page after a pull is dropped (read). See minor 4 |

## 5. New tests red without their change

Yes. With the two screens as on main, 6 of the 7 new tests fail. The seventh only checks that the limit in the app is the server's limit.

## Findings

### Major 1. Things to do stop at 48, and the count says "48 results"

- **Where:** `apps/mobile/src/features/search/SearchScreen.tsx:259`; the limit is in `apps/mobile/src/features/search/model.ts` (`toThingsQuery`).
- **Trigger:** more than 48 things to do match, asked for alone or by a word. With 120: 48 rows, "48 results", no "Show more" and no cut words. The website says "48+ results".
- **Smallest fix, not tried:** when 48 came back, add the "+" and show the cut words. The server's list can not skip rows, so reaching the rest needs that first.
- **Tried:** yes, with a stand-in answer. **Main too:** yes. `docs/OPEN-ITEMS.md` has it for the website only.

### Major 2. The Takes feed's "Yours" stops at your newest 30 and does not say so

- **Where:** `apps/mobile/src/features/takes/Feed.tsx:134` and `:182`.
- **Trigger:** more than 30 Takes of your own. With 75: 30 cards, one call, no "More Takes". The full list is on Me under "Your Takes", but this screen does not say that.
- **Smallest fix, not tried:** go on by the marker the server already sends, as "Your Takes" on Me does; or add a line that links there.
- **Tried:** yes, with a stand-in answer. **Main too:** yes. The hand-over says that none of the other lists needed a change.

### Major 3. "That didn't load. Try again" stays on the button of a new list

- **Where:** `apps/mobile/src/features/search/SearchScreen.tsx:138-150`. The state `more` is not tied to its search.
- **Trigger:** a page fails and then a chip is changed; or a chip is changed while a page is on its way, and that page fails. The new list has loaded well, but its button says that it did not. It is a major only because the sentence is not so; one tap puts it right.
- **Smallest fix, not tried:** keep the search's key with `more`, as `extra` does, and read it as "idle" for any other key.
- **Tried:** yes, both ways. **Main too:** yes, both ways.

### Minors

1. `apps/mobile/src/features/explore/ExploreScreen.tsx:321-323`: while a slow page of the old words is on its way, the new list asks for no more rows, and nothing says so. It goes on once the old answer is in. Fix, not tried: tie `loadingMore` to the search's key. Tried. Main too.
2. `apps/mobile/src/features/explore/ExploreScreen.tsx:329`: the new loop past empty pages goes on for the old words after they were changed. In the worst case it reads to the last page, and that makes minor 1 longer. Fix, not tried: stop when the key has changed. Tried. New in this piece.
3. `apps/mobile/src/features/takes/TakeView.tsx:61` and `apps/mobile/src/features/place/ReviewsTab.tsx` (`loadMore`): if the first page is read again while older pages are held, rows between the two can be missing. Fix, not tried: add a page only under the marker it was asked for, as Seen does. Read. Main too.
4. `apps/mobile/src/features/explore/FeedScreen.tsx`: a feed page with every row left out would stop the list, or a first one would say "Nothing here right now." although there is more. Explore's results now read past such a page; the feeds do not. Fix, not tried: the same loop. Read. Main too.
5. The cut words say "this page", but the phone has one long list. The hand-over names this. Fix: "This list goes no further." New in this piece.
6. With a filter and bars nearby, pages are short: "Can book" took 18 presses for 160 rows. Nothing is lost. Known row ("pxwalk1 round 2, C"). Main too.
7. Two notes on main are out of date once this lands: the head of `apps/api/test/search-phone-pages.test.ts`, and a test name in `apps/mobile/src/features/search/__tests__/model.test.ts` ("skips the rows it holds"). The phone now skips by pages read. Fix: change the words. Read.

## For landing

- Clash in `docs/OPEN-ITEMS.md`: keep main's rows, and take this piece's words in the row "pxwalk1 round 2, C" and its new row on Explore's map.
- Close "pxsearch1 round 2, major 1" and "pxsearch1 round 2, minor 2". Both are mended here and were tried again.
- Add majors 1 to 3.

## Tests: pass

The phone app's search, Explore, Takes, Seen and Activity tests.

Joined with `f6747b1`:

```
 Test Files  47 passed (47)
      Tests  506 passed (506)
```

`bba86359d` alone:

```
 Test Files  47 passed (47)
      Tests  505 passed (505)
```

`tsc --noEmit` for the phone app, on `bba86359d`: no error.

The two new test files with the two screens as on main, run together with the checker's four race cases for the Search screen:

```
 Test Files  3 failed (3)
      Tests  8 failed | 3 passed (11)
```

Of the piece's own seven, 6 failed and 1 passed. Of the checker's four, 2 failed and 2 passed, the same as on `bba86359d`; the two that fail are major 3.

The checker's own walks, made for this check and not kept in the repository:

```
Search screen, joined        Tests  32 passed (32)
Explore, joined              Tests  12 passed (12)
```

A walk passes when it runs to its end; the tables hold the row counts. The walk of main's own screen was stopped by its time limit after 11 lists, so it has no count line. The table shows those 11.

## Not checked

- A real phone or a browser. In the test environment the recycling list is a plain one, so the moment when Explore asks for more on scrolling was only read in the list's code.
- The map view of either screen, beyond reading.
- A signed-in person's search against the real server. Majors 1 and 2 used stand-in answers.
- A picked area or a real position. Every walk was from the city centre.
- The race cases on the joined code. They ran on `bba86359d`; the two have the same phone screens.
- Lint, and the tests of the server, the packages and the rest of the phone app. This piece changes none of the first two.
