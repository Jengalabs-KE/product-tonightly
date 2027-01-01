# pxsearch2: a list on the phone says truly where it ends, check round 2 (short, the last)

Reviewed commit: `22a8a321b` on `claude/pxsearch2-fix-sio97w`, against `bba86359d` and main `16cf127c3`
Blockers: 0
Majors: 3 (two are new with this change; the third is on main too and needs the server)
Minors: 1
Tests: pass
Verdict: may it land: **no**. Majors 1 and 2 first. Each is a fix of a few lines, and both were tried here. Major 3 can stay a row if the orchestrator agrees: this change neither causes it nor makes it worse.

The checker did not write the code. Made-up rows and stand-in answers only, in the phone's test environment. "Tried" means that; "read" means in the code only.

## 1. The three majors of round 1, by their own triggers

| Round 1 | `bba86359d` and main | `22a8a321b` |
| --- | --- | --- |
| 1. 120 things to do | 48 rows, "48 results", nothing said | 48 rows, "48+ results", the cut words under them. **Mended** |
| 2. 75 Takes of your own | 30 cards, no "More Takes" | 75 cards after 2 taps, none twice. **Mended**, but see major 2 below |
| 3. A failure stays on the button of a new list, both ways | Said on the new list | Not said, both ways. **Mended**, but the mend opened major 1 below |

## 2. The lists again, by size

| Things to do that match | Alone | With words, beside 30 places (after "Show more") |
| --- | --- | --- |
| 0 | "Nothing matches yet" | "30 results" |
| 1 | "1 results" | "31 results" |
| 47 | "47 results" | "77 results" |
| 48 | "48+ results", cut words | "78+ results", cut words |
| 49 | 48 rows, "48+ results", cut words | "78+ results", cut words |
| 120 | 48 rows, "48+ results", cut words | "78+ results", cut words |

With exactly 48 the words say "to see if there is more", so they are true there too.

| Takes of your own | First | Taps | End |
| --- | --- | --- | --- |
| 0 | "No Takes yet" | 0 | 0 |
| 1 / 29 / 30 | 1 / 29 / 30, no button | 0 | 1 / 29 / 30 |
| 31 | 30, "More Takes" | 1 | 31 |
| 75 | 30, "More Takes" | 2 | 75 |

No row was on the screen twice in any of these.

## 3. Random orders: a list changed while pages are slow, failed or late

Each order is 22 to 26 random steps, then the open list is read to its end. After every step the rows, the count and the sentences were compared with the list that is open.

| Screen | Orders | Answers that landed on another list | Result |
| --- | --- | --- | --- |
| Search, plain mix | 100 | 55 | Clean |
| Search, weighted to late pages | 100 | 143 | Clean. The order in major 1 is rare, and random steps did not meet it. It was found by reading, then tried by itself |
| Explore's results | 100 | 225 | Clean. A list that is opened again can show its own earlier failure; that is true, and the button works |
| Takes, both tabs | 100 | 153 | Major 2: 8 orders under Friends, and 8 the other way round. Row A: 2 orders |

No order showed rows or a count of another list. The older code (`bba86359d`) in the 100 weighted Search orders: a failure of another list in 19, a busy button with nothing asked in 76.

## 4. The tests

- New tests red without their change: yes, 7 of 8. The eighth ("one short of a full answer is the whole list") is a control. The sources were those of `bba86359d`, with only the new constant added.
- Older tests: none weaker. The change takes away no check. It renames one test, widens three import lines, and gives one helper an optional argument.

## Findings

### Major 1. Search can lose a page of rows, and the count then reads as whole

- **Where:** `apps/mobile/src/features/search/SearchScreen.tsx`, `loadMore` (the `setExtra` line).
- **When:** a list has been read past its second page and its next page is still on its way. The person opens another list, reads on there, and comes back before the slow page is in. The late page is then put directly after the first page.
- **Seen:** of 90 rows, 70 are shown and the count says "70 results". 20 rows in the middle can not be reached, and nothing says so.
- **Main too:** no. On main and on `bba86359d` the same order ends with all 90, because there one slow page held back "Show more" on every list. This change rightly ended that, and so opened this.
- **Smallest fix, tried:** add the page only if it is the next one: `(1 + pages held for this key) * PAGE === skip`; otherwise leave the pages as they are. With it the same order ends with "90 results", and 50 of the weighted orders stay clean. It needs its own test.

### Major 2. A failed page of "Yours" is said under "Friends"

- **Where:** `apps/mobile/src/features/takes/Feed.tsx`: the shared `error` state, `pick`, and the two `useMore` calls.
- **When:** "More Takes" under Yours fails, before or after the person changes to Friends.
- **Seen:** Friends has loaded whole, but "That didn't work on our side. Try again in a moment." stands under it, and stays until the next tap on "More Takes" there. It is the same kind of fault as round 1's major 3.
- **Main too:** this way round, no, as Yours had no later pages. The other way round (a page of Friends fails, then Yours) is on main too.
- **Smallest fix, tried:** clear the error in `pick`, and take a late failure only if its own tab is still open. With it both ways are clean, alone and in 50 random orders. It needs its own test.

### Major 3, by the letter of this check. The "+" is lost when the server drops one of the 48

- **Where:** `apps/api/src/modules/activities/routes.ts` (`listActivities`) cuts at 48 and only then drops rows in a hidden area. The phone sees 47 (`SearchScreen.tsx`, `thingsCut`).
- **Seen:** 120 match and 47 come: "47 results" and no cut words. Tried with a stand-in answer; the server's part was read. It needs an area that staff have hidden.
- **Main too:** yes. The website has it as "pxwalk1 round 3, 2", a minor. The phone can not mend it alone.
- **Fix, not tried:** the server says whether it had more.

### Minor 1. Things to do that fail to load beside places are not mentioned

- **Where:** `SearchScreen.tsx`, the first read (`read().catch(() => [])`). With words, if places load and things to do do not, the count reads as whole. The code says that this is meant. Main too. Tried.

## Ready rows for docs/OPEN-ITEMS.md

| Where from | Where | What | Size |
| --- | --- | --- | --- |
| pxsearch2 round 2, row A (main too) | apps/mobile/src/features/takes/Feed.tsx (Friends, `useMore`) | After a change of tab, Friends is read again from its first page only. If "More Takes" is tapped before that is in, the later page is put under the shorter list: the Takes between are missing and nothing says so (11 Takes, 7 shown). This piece does not touch that code. Fix, not tried: add a page only under the end it was asked for, as Yours now does. | major |
| pxsearch2 round 2, major 3 (main too) | apps/api/src/modules/activities/routes.ts; apps/mobile/src/features/search/SearchScreen.tsx | On the phone too, the "+" and the cut words on things to do are lost when one of the first 48 is in a hidden area. Can be joined with "pxwalk1 round 3, 2". Fix, not tried: the server says whether it had more. | minor on the website's row; major by this check's rule |
| pxsearch2 round 2, minor 1 (main too) | apps/mobile/src/features/search/SearchScreen.tsx | When things to do can not be read beside places, the count reads as whole. Fix, not tried: one line that says so. | minor |

## Tests: pass

The phone app's search, Explore, Takes, Seen and Activity tests at `22a8a321b`, in two halves:

```
 Test Files  24 passed (24)
      Tests  231 passed (231)

 Test Files  23 passed (23)
      Tests  283 passed (283)
```

The three changed test files with the sources of `bba86359d`:

```
 Test Files  3 failed (3)
      Tests  7 failed | 17 passed (24)
```

`tsc --noEmit` for the phone app, and `eslint` on the search and Takes folders and Explore's screen with its test: no error.

The checker's own probes are not kept in the repository. The one for major 1 fails at `22a8a321b` and passes on main, on `bba86359d` and with the fix.

It joins with main `16cf127c3` without a clash.

## Not checked

- A real phone or a browser. The recycling list is a plain one in the test environment.
- The real server and a database. Every answer was a stand-in; the server's rules were read.
- The walk of all 44 lists of round 1. The code that counts pages is the same, except for the lines above.
- The tests on the joined code. Of this piece's files, main's newer commits change only `docs/OPEN-ITEMS.md`.
- The rest of the phone app's tests, the server's and the packages'. The builder's counts for them were not run again.
- The two trial fixes were run with the checker's probes only, not with the whole suite.
