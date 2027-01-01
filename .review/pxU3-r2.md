# pxU3, check round 2 of 2: the web pages Today, Explore, search, map, place and event after the repair

Reviewed commit: `ee8d685ab099941e4ee900ded0ca59c68c4d6bbf`, against `origin/main` at `73f414ba8`; the repair alone against `eaab42088`
Blockers: 0
Majors: 1 (from this branch, not on main)
Minors: 3 (1 from this branch, 2 for the owner to choose or known)
Tests: pass
Verdict: may it land: **no**, not as it is. One line is wrong between midnight and 5am. The mend is one line and was tried. With it, one changed test, one new test and one corrected sentence, it may land.

The checker did not write the code. Made-up city, local database, both sites side by side in a running build. "Tried" means done in a running build. "Read" means in the code only.

## 1. The four majors of round 1

| # | Now | How it was tried |
| --- | --- | --- |
| 1, map circle that never opens | **Closed** | Six places in one building. Near forms: two groups 40 m apart, a row of six 16 m apart, three on the same point. By finger, mouse and keyboard, on the map page and on Explore's map. Every circle zooms or lists all its names; the focus goes to "Open" and back |
| 2, Today after midnight | **Closed for "What's on". The near form, "Our picks", fails: major 1 below** | The real server on a set clock: Friday 23:59; Saturday 0:01, 1:30, 4:59, 5:01; Sunday 1:30; Monday 1:00 and noon; all four day buttons |
| 3, second warning cut | **Closed** | Two and three warnings with a venue name of 72 letters, on the events list, Today and Explore: none cut, as on main |
| 4, old check looks fresh | **Closed** | Ten kinds of place, from checked today to never checked and closed for good: same words, same amber and same "(may be out of date)" as main |

Widths 320, 393 and 1440, light and dark (majors 1 and 2 not in every mix of width and colour).

## 2. Major

### Major 1. After midnight, the coming day's events in "Our picks" are left out with no word
- **Where:** `apps/web/src/consumer/lib/today.ts:28` (`chipRange`, the "tomorrow" line), used by `forTheDay` in the same file.
- **Trigger:** open Today between midnight and 5am on a weekday. "Tomorrow" starts at midnight of the next date, and "Tonight" ends at 5am. The day between them is under no button.
- **Seen:** Monday 1am. The server sent Monday's 6:30pm and 9pm events in "Our picks" under every button. Main draws them under all four. This branch draws them under none. The page is titled "What's on tonight?" and says nothing about it. At 320, 393 and 1440. On a Saturday at 1:30am, Saturday's events are only under "This weekend".
- **A sentence that is not so:** when such events are all that is sent, the page says "There are events on other days. Pick another day" under all four buttons. No button shows them. (Seen with a shaped reply, not with the server's own.)
- **Way round:** the events page for tomorrow lists them.
- **Main too:** no.
- **Smallest fix, tried:** let "Tomorrow" start at 5am of the coming day:
  `if (chip === "tomorrow") return { ...range, from: morning.toISOString() };`
  In a trial build on the real server: Monday 1am, "Tomorrow" shows 6 of 6 sent; Saturday 1:30am, 5 of 6 (the other is on Monday); Tuesday 3am, 4 of 5 (the other is on Friday). "Tonight" still leaves them out, which is right.
- **With it:** in `today-day.test.tsx` 91 tests pass and 1 fails. That one ("a row with every day in it still keeps to the chosen one") expects the old start and must change. Add a test for "Our picks" at 1am on a weekday.
- **Also correct:** the row "pxU3-fix1, #1" in `docs/OPEN-ITEMS.md` ends "The website shows what the server sends." That is not so for "Our picks".

## 3. Minors

1. **"Our picks" leaves out days that no button covers, at any hour.** Example: Monday noon, an event on Wednesday. This is the design the owner asked for (F7), and row pxU3 #1 holds it, so it is not counted as a major. Main shows them. Smallest fix, not tried: when events were left out, one line with a link to the week's events. From this branch.
2. **The map's card can cover the next circle** at 320 and 393 until it is closed. It has a close button. Owner's choice; no fix proposed.
3. **Search and map stay on their loading words without scripts.** Main too. Already a row.

## 4. The rest of the brief

- **Joined pages.** Explore's "Show more", by keyboard to the end, for five filters at three widths: no place lost against main, focus on the first new card, right count and right end sentence. Search (food 85, Westlands 94) and the map (191 results) to their true end: none lost, same count lines as main.
- **Whole pages.** 38 addresses, light and dark, three widths, both sites: no sideways scroll, no script error, the same status codes.
- **Words gone since main.** No warning, age or date is gone. Gone are "Verified", "Found", "Not claimed", "Source not recorded", "Illustrations stand in…", the empty "Ratings by source" box and the empty-row lines. "No live space info" is out as decided.
- **Changed sentences.** Failures of Today, Explore, trending, search, map, events, place and event were each forced. Each names what failed. "Right Now" says nothing about open places when it failed. The only wrong sentence is the one in major 1.
- **Keyboard.** Six pages at three widths: every stop has a name, and nothing sits under the tab bar. Every stop has a visible ring but one: no ring was measured on the map's own credit button. Main has the same button; its ring was not measured.
- **Who sees whom.** No server file changed. The pages ask for the same data as main, but for one more public list of trending places on Explore and one place page fetched early on search. Neither is about people.

## 5. Tests

The whole web app, once, on exactly the reviewed commit, in two parts:

```
apps/web part 1   Test Files  130 passed (130)   Tests  1683 passed (1683)
apps/web part 2   Test Files  129 passed (129)   Tests  1794 passed (1794)
packages/ui-web   Test Files  31 passed (31)     Tests  1408 passed (1408)
size check        First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.9 KB.
```

New tests on the older source: `Tests 108 failed | 69 passed (177)` in 8 files. Many of the 108 are red only because a function takes other arguments now. With the old call put back, `today-day.test.tsx` gives `19 failed | 73 passed (92)`, the count the author gives. Older tests that the repair changed were read: none is weaker.

## 6. Landing

`main` moved to `c4c1100f9` during this check. The branch still merges with it without a clash. The joined code was not built or tested. Run the size check on it: the biggest page was 1.1 KB under the limit here.

Not checked: `lint` and the separate `typecheck` (only the build's own type step ran for the web app, and it passed); the browser specs in `src/consumer/e2e/`; signed-in and under-18 views in a browser; letters at 200%; trending rows with real data; a real phone, a real screen reader, Safari and Firefox; the branch joined with today's `main`.

## 7. Ready rows for docs/OPEN-ITEMS.md

Replace the row "pxU3-fix1, 30 Dec 2026, #1" once major 1 is mended:

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxU3-fix1, 30 Dec 2026, #1 | apps/api (GET /today) | Between midnight and 5am the server's "tonight" ends at 5am and its "tomorrow" is the next date, so the coming day's own events are under neither in "What's on". Choose where they go. On the website, "Tomorrow" starts at 5am of the coming day. | owner's choice |

Add:

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxU3 check, r2, minor 1 | `apps/web/src/consumer/lib/today.ts` (`forTheDay`) | "Our picks" leaves out events on a day no button covers, and does not say so. Add one line with a link to the week's events, or let the server pick for the day (row pxU3 #1). | owner's choice |
| pxU3 check, r2, minor 2 | `apps/web/src/consumer/components/ExploreMap.tsx` | On a phone the open card can cover the next circle until it is closed. | low |
