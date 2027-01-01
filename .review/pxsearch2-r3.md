# pxsearch2: a list on the phone says truly where it ends, check round 3 (short, the last)

Reviewed commit: `e5a71710a` on `claude/pxsearch2-fix2-v682up`, against `22a8a321b` and main `14a90f3ab`
Blockers: 0
Majors: 0
Minors: 3 in this change (one is new with it), and 2 rows that are on main too
Tests: pass
Verdict: may it land: **yes**, on the code. One thing first, for the orchestrator: the builder's hand-over says that Nilay's yes to list 169 is not on record. This check did not find out either.

The checker did not write the code. Made-up rows only. "Old code" below is `d5a52b634`: `22a8a321b` joined with main, before this fix. "Tried" means run in the phone's test environment; "read" means in the code only.

## 1. Majors 1 to 3 and row A: their own triggers and near forms

| What | Old code | `e5a71710a` |
| --- | --- | --- |
| **Major 1**, its trigger: a slow third page lands after the list was opened again | Red | Right: 20 rows, "20+ results", then all 90 |
| Near: the slow page fails instead | Red | Nothing is said under the other end |
| Near: it lands when the list ends there again | Red | Added once, in place |
| Near: two slow pages land the wrong way round | Red | The early one is left out, then asked for again. All 90 |
| Near: it lands while the other list is open | Right | Right |
| **Major 2**, its trigger: a page of Yours fails, before and after the change to Friends | Red | Nothing is said under Friends |
| Near: the other way round, both times | Red | Right |
| Near: by way of Near you | Red | Right |
| Near: it fails after the person came back | Red | Said at the same end, not at another |
| **Major 3**, its trigger: 120 match, 47 come | "47 results" | "47+ results" and the cut words |
| Near: 47 beside 3 places | "50 results" | "50+ results" and the cut words |
| Near: exactly 48, and no more | "48+ results" | "48 results", no cut words |
| Near: none of the 48 may be shown, more behind | "Nothing matches yet" | "Nothing to show yet. There may be more." and the cut words |
| **Row A**, its trigger: 11 Takes, the later page lands after Friends is read again | Red | 3 Takes, then all 11 |
| Near: the later page lands first | Right | Right |
| Near: by way of Near you, and the screen comes back too | Red | Right |
| Near: the same under Yours | Right | Right |

Things to do that could not be read beside places: the line is there, with and without a place that matches. The old code said nothing.

## 2. Random orders: 390 of the checker's own

The driver is the checker's, not the builder's. Each order is 24 or 26 steps, then the open list is read to its end. Lists have 1 to 7 pages, some with no row at all. First pages, later pages and things to do are slow, fail and come late. After every step: the rows, none twice; "more"; the count; each sentence; a failure only for its own list and end; no button busy with nothing asked.

| Screen | Orders | Later pages | Of them late | Left with a page still out | Failed answers | Red |
| --- | --- | --- | --- | --- | --- | --- |
| Search, with things to do and both kinds of server | 140 | 786 | 159 | 120 | 332 | 0 |
| Explore's results, chips and words | 110 | 712 | 191 | 133 | 229 | 0 |
| Takes: Friends, Yours, Near you | 140 | 707 | 218 | 103 | 226 | 0 |

No row was missing, twice, or of another list. No count or sentence was wrong.

- The first run of Search had 2 red orders of 140. Both were a fault of the driver: it took "Rooftop, Outdoor" and "Outdoor, Rooftop" for one search, and to the screen they are two. With that put right, all 140 were run again, those two included: 0 red.
- The same driver on the old code: Search 13 red of 35, Takes 13 red of 50. Explore was not run there with it.

## 3. The API

On a throw-away database with all 172 steps, limit 48:

| Match | Hidden area | Rows | `hasMore` |
| --- | --- | --- | --- |
| 0, 1, 47, 48 | none | 0, 1, 47, 48 | false |
| 49, 50 | none | 48 | true |
| 47, 48, 49 | the first | 46, 47, 47 | false, false, true |
| 48, 49 | the 48th | 47 | false, true |
| 49 | only the 49th | 48 | true (minor 2) |
| 48, 49 | the first 48 | 0 | false, true |
| 48, 49, all checked at the same moment | none | 48 | false, true |
| 49, the last one is 18+ | none | 48 | true; for someone under 18: false |

An old app is served as before. 125 questions were put to the new and to the old server code on the same database: 91 answers had the same rows, in the same order, with the same fields beside the new one, and 34 were refused alike. The old app's own reader drops the new field and gives the same result.

A new app with an old server counts rows as before (48: "48+", 47: no "+").

## 4. New tests without their change

All red on the old code: 5 in `longList`, 3 in `feedPages`, 1 in `searchPages`, 1 on the server, 1 on the website, and the three random ones (Search at order 1009 with wrong rows, Takes at 2006, Explore at 3035).

Older tests: no check was taken away. Three lines were changed, all to take in something new.

## Findings

### Minor 1, new with this change. One tab's late failure wipes out the other tab's

- **Where:** `apps/mobile/src/features/takes/Feed.tsx`, the one `pageError` for both tabs.
- **When:** "More Takes" under Friends is slow. The person goes to Yours, where a page fails and this is said. Then the Friends page fails too.
- **Seen:** the line under Yours goes away. Nothing untrue is said, and "More Takes" still works. Tried; the old code kept a line there.
- **Fix, not tried:** keep the failure by tab, or leave the held one alone if the late one is not for the open tab.

### Minor 2. "48+" when the only one more is in a hidden area

- **Where:** `apps/api/src/modules/activities/routes.ts`. 49 match and only the 49th is hidden: the phone says "48+ results".
- **Why not a major:** the field says what it promises, that the limit left something out. The words say "to see if there is more". No row is kept from the person. The old code showed the same "+". The builder names it as a known limit.

### Minor 3. "Nothing matches yet" when things to do could not be read and no place matches

- **Where:** `apps/mobile/src/features/search/SearchScreen.tsx`. The new line stands right above it, so the page tells the truth as a whole. But the advice under it is to use fewer filters, and there is no "Try again". On main the line is missing too.

### Rows that are on main too, in places this change does not touch

- **Row B, by the rule of this check a major.** A place's Takes (`takes/PlaceTakes.tsx`): a later page of "People you follow" that fails after the person changes to "Everyone" is said under "Everyone". Tried, on the old code as well; that file is the same on main. Its rows are right: a slow page of one tab does not land in the other.
- **Row C, minor.** Takes: a reaction under Friends that could not be saved can be said under Yours if the answer comes after the change of tab. Read only. The builder names it too.

Me, Activity, Seen and a place's Takes also use the changed `useMore`. Each has its own guard for the end of its list, so a page can not land in the wrong place. Read for all four, tried for a place's Takes.

## Ready rows for docs/OPEN-ITEMS.md

| Where from | Where | What | Size |
| --- | --- | --- | --- |
| pxsearch2 round 3, row B (main too) | apps/mobile/src/features/takes/PlaceTakes.tsx (`setError`, `setView`) | On a place's Takes, a later page of one tab that fails after the change of tab is said under the other tab. Fix, not tried: as in the Takes feed, keep the failure with its tab and end. | major by that check's rule |
| pxsearch2 round 3, minor 1 | apps/mobile/src/features/takes/Feed.tsx (`pageError`) | A late failure of one tab takes away the failure that the open tab shows. "More Takes" still works. Fix, not tried: keep it by tab. | minor |
| pxsearch2 round 3, minor 2 (main too) | apps/api/src/modules/activities/routes.ts | If the only things to do past the limit are in hidden areas, the "+" still shows. Fix, not tried: leave hidden areas out before the cut. | minor |
| pxsearch2 round 3, minor 3 | apps/mobile/src/features/search/SearchScreen.tsx | If things to do can not be read and no place matches, "Nothing matches yet" stands under the line that says so, with no "Try again". | minor |
| pxsearch2 round 3, row C (main too) | apps/mobile/src/features/takes/Feed.tsx (`useReactions`, `failed`) | A reaction under Friends that could not be saved can be said under Yours after a change of tab. Read only. | minor |

## Tests: pass

At `e5a71710a`. Phone: search, Explore, Takes, Seen and Activity (the builder's 212 random orders are in these); then Me, thing and place:

```
 Test Files  52 passed (52)
      Tests  534 passed (534)

 Test Files  23 passed (23)
      Tests  411 passed (411)
```

Server (activities, advisories, under 18, route table, coverage, cost map):

```
 Test Files  6 passed (6)
      Tests  61 passed (61)
```

Website (search, Explore, activities), then contracts:

```
 Test Files  14 passed (14)
      Tests  284 passed (284)

 Test Files  30 passed (30)
      Tests  379 passed (379)
```

New tests on the old code (phone, the three random ones, website, server):

```
 Test Files  3 failed (3)
      Tests  9 failed | 24 passed (33)

 Test Files  3 failed (3)
      Tests  3 failed (3)

 Test Files  1 failed (1)
      Tests  1 failed | 26 passed (27)

 Test Files  1 failed (1)
      Tests  1 failed | 11 passed (12)
```

The checker's named cases: 14 of 14 in Search. In Takes 9 of 11; the two red ones are minor 1 and row B. Its server probe passes on both codes.

`tsc --noEmit` for the phone app, the server and the website: no error. `eslint` on the changed folders: no error.

The commit holds all of main `14a90f3ab`. The checker's own probes are not kept in the repository.

## Not checked

- A real phone or a browser. The recycling list is a plain one in the test environment.
- The random orders did not cover: a list past the route's last page (the builder's test does, and it passes), the map view, a vibe picked in Takes, a Take deleted or a person blocked while a page is out, and the "I'm under 18" switch.
- The whole phone, server and website suites.
- Row C and minor 2 on the phone were read, not tried.
- Whether Nilay said yes to list 169.
