# pxU3, check round 1 of 2: the web pages Today, Explore, search, map, place and event after the designer's review

Reviewed commit: `b9c653cac9f0eb6b3521b87a3e40a09a24cb154e` on the pxU3 branch, against its starting point `58fc734` and `origin/main` at `ac1681562`
Blockers: 0
Majors: 4 (all from this piece, none on main)
Minors: 14 (8 from this piece only, 6 that main has too)
Tests: pass
Verdict: may it land: **no**. Mend majors 1 to 4. They are small and sit in four files. Then join it with today's `main`: 14 files clash (see "Landing").

The checker did not write the code. Made-up city of 315 places and 150 events, on one machine, with a local database. "Tried" means done in a running build of this commit and of main, side by side. "Read" means in the code only. No fix below was tried.

## 1. What the piece calls closed

Seen at 320, 393 and 1440 wide, light and dark. No page scrolled sideways at normal letter size and no page had a script error.

| Point | Is it so? |
| --- | --- |
| F1 Today's first screen | Yes. First card at 364 on the phone, one row of days, areas behind one button. All 88 areas are in it |
| F3 map | In part. Circles, 44 to tap, the card and "Open" work. **A tight group in one building can never be opened: major 1** |
| F6 empty rows | Yes. Not drawn; all empty gives one sentence |
| F7 days and cards agree | Yes in the day and evening. **Not between midnight and 5am: major 2** |
| F8 trust words | In part. The words that say nothing are gone. **Two warnings went with them or are cut: majors 3 and 4** |
| F9 Explore | Yes. Two rows of controls, 12 places, "Show more" |
| F10 place page | Yes. One picture, no doubles |
| F19 errors | Yes. Eight pages were made to fail: each says what failed and that plans are safe |
| F20 loading shapes | Yes for the pages it changed. Today, Explore, place and event have none, as the hand-over says |
| F21, F22 letters and sizes | Yes |

**Keyboard.** Every step on Today, Explore and the map has a visible ring. Filters open with Enter and shut with Escape, and the focus goes back. On the map, Enter on a circle zooms, Enter on a dot opens the card with the focus on "Open", and Escape goes back to the dot. The list after the map holds every place, so all can be reached without a mouse.

## 2. Findings

### Majors

**Major 1. A circle on the map that never opens.** (tried at all three widths; main: no)
- Where: `apps/web/src/consumer/components/ExploreMap.tsx:91` and `:97`; `apps/web/src/consumer/lib/mapGroups.ts:34`
- When: a few places in one building, about 8 to 16 m apart. At the closest zoom they are still one circle. It says "6 close together. Zoom in", and nothing happens on any tap or on Enter. Their names never show. On main each had its own pin.
- Way round: the List button.
- Smallest fix: when the map is at its closest zoom, show the list of names, as for places on one spot. Say "Show their names" on the circle then. `onOneSpot` measures 11 m; what counts is whether the group still joins at zoom 18.

**Major 2. After midnight, Today leaves out the events of the chosen day.** (tried; main: no)
- Where: `apps/web/src/consumer/lib/today.ts:14` to `:16`, used at `:36`; the server's side is `apps/api/src/modules/places/today.ts:131` and `ranking.weekend`
- When: between midnight and 5am. The page's day starts at 5am, the server's at midnight. "Tomorrow" at 1:30am on a Saturday: the server sends Sunday's events, the page keeps only Saturday's, and the row goes. "This weekend" at 1am on a Monday: 12 events sent, none shown. Main shows them.
- Nothing says that events were left out. If no other card is left, the page would say "Quiet around here", which is not so (this last step: read).
- Smallest fix: use the server's day for "tomorrow" and "this weekend", or do not filter the row the server already picked for that day.

**Major 3. "Unconfirmed" is cut off on event cards that carry a second warning.** (tried; main: no)
- Where: `apps/web/src/consumer/components/cards.tsx:66`; the line is cut in `packages/ui-web/src/components/Cards.tsx:83`
- When: an event is moved, sold out, cancelled or postponed and also not confirmed. The first warning is the tag. The second is put at the end of the line with the venue's name, and that line is cut to one row. With a long name the word can not be seen at any width. With a short name its end is cut at 1440. Main shows both tags. The event's own page still says it.
- Smallest fix: give the second warning a line of its own that may wrap.

**Major 4. The place page no longer warns that its check is old.** (tried; main: no)
- Where: `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:104` and `:152`
- When: a place was checked more than 7 days ago, or never. Main has an amber mark near the name, and "(may be out of date)" for a screen reader. Now a plain grey line at the end of the overview gives the date only.
- The designer asked for one grey line there, so the place is right. The lost warning is not. The event page kept both. The brief counts a weaker warning as a major. The words by the opening hours ("call ahead") are still there, which softens it.
- Smallest fix: on that line use the warning colour and the hidden words when the check is old, as `events/[eventId]/[[...slug]]/page.tsx:126` does.

### Minors from this piece

1. **The hours note is not so for each card.** `apps/web/app/(consumer)/search/SearchView.tsx:44`. "Open now by the hours we hold" also stands over a place marked "Hours not checked yet" (1 of 48), and over the map's error. Main's older sentence had the same fault with such places. The card itself puts it right. Fix: "Where we hold hours, open now", and no note with an error. (tried)
2. **"No live space info yet" is gone from that note.** Same line. "Call ahead for big groups" stays and the designer asked for a shorter note. The owner should see it. (tried)
3. **"Show more", last step.** `explore/places-explore.tsx:182`. At 48 the button goes and the keyboard falls back to the top of the page. Nothing is said to a screen reader when places are added. Fix: move the focus to the first new card and say the new count. (tried)
4. **The map's card has no close button.** `ExploreMap.tsx`. A tap on the map or Escape shuts it, but nothing says so. (tried)
5. **The map's card has no "Made-up venue" tag.** `ExploreMap.tsx`. Only "(demo)" in the name tells it. Main's pin had neither. (tried)
6. **"Write a take" can not be reached without scripts.** Place page: it moved into the Takes tab, which needs scripts. Main shows it. (tried)
7. **A test with a name that is no longer so.** `search/search.test.tsx:151` says "there is no live space info". The page does not say it and the test only looks for a note. (read)
8. **Parts nobody uses now.** `cards.tsx:79` (`FreshLine`) and `:104` (`PlaceCheckedLine`). Take them out, or use them for major 4. (read)
9. **Large letters, place page.** At 200% at 320 wide, the path above the name breaks into two lines with a big gap (main: small gap). (tried)

### Minors that main has too

10. **Letters at 200%, 320 wide.** The place page is 295 wider than the screen (main 289) and the event page 96 wider (main 96). Share, Save, tabs and facts run over the edge. The hand-over's "no word is cut in two" is so for Today, Explore, map, search and the events list only. Explore got better: 0 against 45 on main. (tried)
11. **The tab bar at 320** runs 10 over the edge, so the last tab is partly cut. (tried)
12. **The tab bar covers the focus.** 3 of 15 links in the map's list were under it when reached with the keyboard at 393. Seen on the branch; main has the same bar (read there). Fix: scroll padding at the bottom.
13. **A place that is not confirmed** says so on its page, but not on its search card. (tried)
14. **Search and the map without scripts** stay on "Searching" and "Loading the map" (main: "Searching" and an empty map). (tried)

## 3. The questions of the brief

1. **Closed faults:** the table in part 1.
2. **Changed sentences:** each was read against the states the server can give, and most were made to show. So, apart from major 2 and minors 1 and 2. "What you see is from 1:23pm", "We couldn't load ...", the Trending line and the 48-places line are right. The shared error sentence is right on the other pages that use it (read).
3. **Left out:** majors 3 and 4. Everything else a person needs is still there: closed for now, opening soon, made-up venue, age limit (now in the facts), the source, "Not confirmed by the organiser yet", "Check details before you buy".
4. **Shared parts:** 45 pages of others, signed in and out, at 320 and 1440, against main. None lost a control, moved sideways or ran over an edge that main does not. Phone pages are 28 longer because the footer links are taller.
5. **Who sees whom:** nobody sees more of anybody than on main. The piece's own commits change no server route and no shared data shape.
6. **Tests:** next part.

## Tests: pass

```
apps/web          Test Files  257 passed (257)   Tests  3370 passed (3370)
packages/ui-web   Test Files  31 passed (31)     Tests  1408 passed (1408)
size check        First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 299.1 KB.
types and lint    web: clean   ui-web: clean
```

**New tests with the older source put back (they should fail, and do):**

```
apps/web          Test Files  12 failed | 2 passed (14)    Tests  39 failed | 136 passed (175)
packages/ui-web   Test Files  3 failed | 28 passed (31)    Tests  7 failed | 1401 passed (1408)
```

Not red: `map-groups.test.ts`, `search/pwalk1.test.tsx` and most day rules in `today-day`. They test new helper files that stayed in place, or a looser pattern. The hand-over says so for the first and the last.

**Older tests:** their words were changed with the page. Weaker in two points: the empty Trending sentence (the hand-over says so) and minor 7. No test covers majors 1 to 4.

**Browser specs** (the author did not run them; run here on the desktop size):

```
f02, lowend-layout, ask-source      5 passed
f03 (place, report and claim)       7 passed, 2 failed
f04 (group plan)                    3 passed, 1 failed, 3 did not run
```

The same three fail on main with main's specs, so they are not from this piece: a heading that has another name when the check is old, a claim form that is closed until the venue terms are final, and joining by code. The last may come from the stand-in parts of the local database.

## Landing

`main` moved by two commits during this check, to `73f414ba8`. **The branch no longer joins without clashes: 14 files.** They are STATUS.md, six saved Explore pages, `explore/places-explore.tsx`, the place page, `PlaceGallery.tsx`, `pwalk1-pages.test.tsx`, `SearchView.tsx`, `search/pwalk1.test.tsx` and `Section.tsx`.

- Main now has pages of results on Explore and search, a place page with no hours or booking box when a place is closed for good, and a live count of results. The join must keep these and this piece's look.
- "These are the first 48" may then no longer be so. Read it again after the join.
- `/activity` has 0.9 KB of room. Measure again after the join.
- Round 2 should look at the joined pages, not only at the four fixes.

## Not checked

- The branch joined with today's `main`. Every "main" above is `ac1681562`.
- A real phone, a real screen reader, Safari and Firefox. All was done in one desktop browser at phone sizes.
- The browser specs at phone size.
- The guest page in depth: it drew one control only on both sides with the made-up plan.
- Today without scripts against main.
- Real map data with many places in one building; the group was made up.

## Ready rows for docs/OPEN-ITEMS.md

Majors 1 to 4 are to be mended before landing and need no row.

| Source | Where | What | Severity |
| --- | --- | --- | --- |
| pxU3 check, r1, minor 1 (main too) | `apps/web/app/(consumer)/search/SearchView.tsx:44` | "Open now by the hours we hold" also stands over a place whose hours are not known, and over the map's error. Fix, not tried: "Where we hold hours, open now"; no note with an error. | minor |
| pxU3 check, r1, minor 2 | `apps/web/app/(consumer)/search/SearchView.tsx:44` | The note no longer says that there is no live space info. Keep it short, or bring the words back. | owner's choice |
| pxU3 check, r1, minor 3 | `apps/web/app/(consumer)/explore/places-explore.tsx:182` | After the last "Show more" the keyboard falls to the top of the page, and nothing is said when places are added. Fix, not tried: focus the first new card, say the count. | minor |
| pxU3 check, r1, minor 4 | `apps/web/src/consumer/components/ExploreMap.tsx` | The card on the map has no close button. | minor |
| pxU3 check, r1, minor 5 | `apps/web/src/consumer/components/ExploreMap.tsx` | The card on the map does not carry the "Made-up venue" tag. | minor |
| pxU3 check, r1, minor 6 | `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx` | "Write a take" can not be reached without scripts. | minor |
| pxU3 check, r1, minor 7 | `apps/web/app/(consumer)/search/search.test.tsx:151` | The test's name says more than it tests. Test the sentence. | low |
| pxU3 check, r1, minor 8 | `apps/web/src/consumer/components/cards.tsx:79`, `:104` | Two parts that no page uses. | low |
| pxU3 check, r1, minors 9 and 10 (10: main too) | place page and event page, web | With letters at 200% at 320 wide, both pages run over the edge, and the path above a place's name has a big gap. Let the buttons, tabs and facts wrap. | minor |
| pxU3 check, r1, minor 11 (main too) | web, the tab bar | At 320 wide it runs 10 over the edge. | minor |
| pxU3 check, r1, minor 12 (main too) | web, the tab bar | It covers a link that is reached with the keyboard. Fix, not tried: scroll padding at the bottom. | minor |
| pxU3 check, r1, minor 13 (main too) | `apps/web/app/(consumer)/search/model.ts` | A place that is not confirmed says so on its page but not on its search card. | minor |
| pxU3 check, r1, minor 14 (main too) | web `/search`, `/map` | Without scripts both stay on their loading words. | low |
