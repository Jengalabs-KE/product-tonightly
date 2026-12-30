# pxU3-fix1: the web pages after check round 1

Status: finished
Ran as: opus, effort medium (as the brief sets; not read back from the session). Branch `claude/pxu3-fix1-qv47b8`, from `eaab42088`. `main` did not move, so it was not merged again. No pull request.
Tested commit: `ff110962c`. After it only this file changed.

## The four majors

| # | Now | Held by |
| --- | --- | --- |
| 1, map | A circle that no zoom can part says "6 at one spot. Show their names", and lists them. What counts is whether it is still one circle at the closest zoom, not a distance in metres. A wide circle always goes at least one step in. | `explore-map.test.tsx`, `map-groups.test.ts`. In a browser at 320, 393 and 1440: six places in one building, by finger, mouse and keyboard; Escape goes back to the circle |
| 2, Today | "Tomorrow" and "This weekend" follow the server's day, counted from the hour the server answered at. "Quiet around here" only when nothing was sent; with events of other days only, "Nothing listed for tomorrow. There are events on other days." An event with no time listed is no longer dropped. | `today-day.test.tsx`: 23:59, 0:01, 1:30, 4:59 and 5:01 on a Friday, Saturday, Sunday and Monday, four chips each. In a browser, 6 events sent: "tomorrow" at 1:30 on Saturday drew 0 before, 6 now; "weekend" at 1:00 on Monday 0 before, 6 now |
| 3, event card | The second warning is a tag on a line of its own. | `card-warnings.test.tsx`. Measured at 320, 393 and 1440 with a name of 72 letters: both tags whole on the events list and the place page. On Today the second one is in the line under the card, which wraps, as on main |
| 4, place page | An old check, or none, is in the warning colour with "(may be out of date)" read out, in its place at the end. | `pwalk1-pages.test.tsx` |

## The 8 minors of this piece

| # | Done |
| --- | --- |
| 1 | "Open now where we hold the hours, near the city centre. Call ahead for big groups." Not shown with an error |
| 2 | "No live space info" stays out, as decided; "Call ahead for big groups" stays |
| 3 | After "Show more" the keyboard is on the first new card, on the last step too; "48 of 48+ places shown" is said |
| 4 | The map's card has a close button |
| 5 | The map's card, its list and the dot's spoken name say "Made-up venue" |
| 6 | Without scripts there is a "Write a take" link on the place page |
| 7 | The test has a true name and tests the sentence |
| 8 | Both unused parts are out |
| 9 | The path above the name has rows of 44 at every letter size, so the gap no longer doubles. By the style rule only: not looked at with large letters |

**How many there are, read again after the join.** "These are the first 48" is still so on Explore: that page asks once for 48 and has no next page. The words after it now name only what is not picked yet: an area, a kind, or "another area or kind of place". Search counts "48+ results" and has "Show more results"; that is so.

**Minors that main has too.** 12 is closed (one line of style; 0 of 20 links under the bar at 320 and at 393). 10, 11, 13 and 14 are rows in `docs/OPEN-ITEMS.md`.

## Warnings, tags and dates against main, page by page

Compared in the code of both sides, and seen in a browser on this branch.

| Page | On main | Here |
| --- | --- | --- |
| Today, event card | Every warning in the line under the card | The strongest is a tag, the rest in the same line, with the check date |
| Today, place card | "Made-up venue" tag; warnings in the line | The same; both tags when it also has a warning |
| Today, rows that did not load | Each row named | Each row named in one line. It was "Some rows" with two or more; mended here |
| Events list, collections, trending, a place's events | Status tag and "Unconfirmed" tag; check date, amber when old | The same two tags; the same date |
| Explore, place card | "Closed", "Closed for now", "Opening soon", "Unconfirmed", "Made-up venue" | The same words. A second one is a tag again (it was grey text; mended here). "Closed" and "Unconfirmed" have no small picture in the tag |
| Search card | Flags, check date, source | The same, and "Not confirmed" for an event with an organiser's name |
| Map | Name and facts | Also the warnings and "Made-up venue" |
| Place page | "Unconfirmed", check date in amber when old, sources, notices of closing, "call ahead" | All there; the check and the sources are at the end |
| Event page | "Unconfirmed", age tag, check date, source, notices | All there; the age is in the facts, the check and the source at the end |
| Right Now note | "No live space info yet: call ahead for big groups" | "Call ahead for big groups", as decided |
| Trending on Explore did not load | A box | One quiet line, as the designer asked |

Left out on purpose, no warnings: "Verified", "Found", "Claimed" on cards, "Not claimed", "Source not recorded", "Booking method not known yet", "No contact details yet".

## Also changed

- Today scrolled 27 sideways at 1440 with a long name of a place, before this work too. Mended, with a test.
- Style rules that no page uses are out of `consumer.css`, to win back the size.
- `(consumer)/page.tsx`, `layout.tsx`, `Nav.tsx` and `AskForm.tsx`: **not touched, no line**. No server file, no database step, no new package.

## Tests

Run on `ff110962c`, in parts at the same time:

```
apps/web, part 1   Test Files  130 passed (130)   Tests  1683 passed (1683)
apps/web, part 2   Test Files  129 passed (129)   Tests  1794 passed (1794)
packages/ui-web    Test Files  31 passed (31)     Tests  1408 passed (1408)
size check         First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.9 KB.
types and lint     web: clean   ui-web: clean
```

The web app in all: 259 files, 3477 tests.

- **Size against the start:** no page is bigger. `/activity` 299.1 to 298.9 KB, `/plans` 299.0 to 298.9 KB.
- **New tests on the older source:** red. For Today the old source was called the old way, so it is red for the fault and not for a changed call: 19 of 92 failed, which are "tomorrow" at 0:01, 1:30 and 4:59 on all four days, "weekend" at those hours on Monday, and the four other new rules. The other hours were right before and stay green. `map-groups` and `show-more` are red because their parts did not exist.
- **Older tests changed:** the rule on places that zoom can not part (the new rule, five cases for two); the place page's check line is read without its hidden words; "writes a take from the Takes tab only" leaves out the link for no scripts. None is weaker.

## Pictures

`.handover/pxU3-fix1/`: Today, events, Explore's end, search with Right Now, map with the names, place (top, check line, events) and event, at 393 and 1440, light and dark. Made-up data only.

## Done when

1. Majors 1 to 4: closed, with tests.
2. The 8 minors, and the sentences on how many: closed.
3. Minor 12 closed; 10, 11, 13 and 14 are rows.
4. Counts are above, it is pushed, and no test or server runs any more.

## Known limits

- The browser trials used a made-up stand-in for the server, because no local database could start here. Its hours follow the server's own rules, read in the code. The browser specs in `src/consumer/e2e/` were not run.
- One desktop browser at phone sizes: no real phone, no real screen reader.
- Not tried: large letters on the place page, and the page without scripts (tested in its markup).

## What is left

- The owner's choice in the new row pxU3-fix1 #1: between midnight and 5am the server puts the coming day's own events under neither "Tonight" nor "Tomorrow".
- `STATUS.md` was not touched: it clashed in the last join. A line there goes with the landing.
