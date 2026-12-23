# pwfix-chk-e: one check of three fixes (pages, map, areas)

| Fix | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| `pwfix-pages` | 0 | 0 | 2 |
| `pwfix-map` | 0 | 0 | 5 |
| `pwfix-areas` | 0 | 0 | 1 |

Tests: pass (two ranking rights checks fail, and they fail the same without these fixes)

All three can land. Each closes its majors from the walk (`pwalk1`, round 1), and I found nothing they break.

Reviewed: `pwfix-pages` at a9c743004, `pwfix-map` at d853c7e68 and `pwfix-areas` at a065a1228, merged locally with `main` at d08d1609e. No conflicts. The merge was not pushed. This session did not write the code.

## Are the majors closed? Yes, all five

I walked a production build of the merged tree on a phone-size screen (393 px), with the real API and the made-up Nairobi, at about 01:40 Nairobi time.

| Major | Fix | What I saw | Closed |
| --- | --- | --- | --- |
| M1, "Try again" | pages | With the API stopped, a place, an event and a thing to do each showed "Something went wrong". A tap while it was still down kept that page. With the API back, one tap showed each page. | Yes |
| M5, preview of a called-off event | pages | Cancelled and postponed events say so first in the title, the text and the picture. The words about tickets are gone. The preview of an event that is on has no such word. | Yes |
| M3, the late map | map | `/map` with nothing open shows the map, "Nothing we know is open right now" and "See all places". That link, "Clear all" and turning Right Now off each gave 48 pins. | Yes |
| M4, events on the map | map | `/map?kind=event`: 48 event pins, none under "Not on the map". Westlands: 13 events among 48 pins. A tapped event pin opened its event. | Yes |
| M2, Today's area buttons | areas | CBD, Westlands, Parklands, Gigiri, Lavington, Kileleshwa, Kilimani, Karen, South B/C, then three more. Westlands, Kilimani and Karen each opened with 12 cards. | Yes |

The new tests are real. Against `main`'s code, 9 web tests, 1 API test and 1 database test fail. With the fixes, all pass.

## Findings

### pwfix-pages: 0 blockers, 0 majors, 2 minors

1. [minor] `apps/web/app/(venue)/error.tsx:11` **"Try again" on the venue claim page has the same fault M1 had.** It still calls `reset`, and that page is also made on the server. Already on `main`; the fix covers the consumer pages only. `map/error.tsx` and `search/error.tsx` use `reset` too, but those pages handle a server that is down by themselves. Read in the code, not walked.
2. [minor] `apps/web/app/(consumer)/cards/event/[eventId]/route.tsx:16` **The picture says "Cancelled" twice**, above the title and in it. The title is cut after two lines, so a long event name now loses about 11 more letters.

### pwfix-map: 0 blockers, 0 majors, 5 minors

1. [minor] `apps/web/src/consumer/components/ExploreMap.tsx:50` **One far-away event zooms the whole map out.** The made-up data has a weekend package in Diani, 454 km away, listed under Nairobi. So `/map?kind=event` opens on half the country, with the other 47 pins in one clump. Zooming in works. Real trips sold in Nairobi would do the same.
2. [minor] `apps/web/src/consumer/components/ExploreMap.tsx:47` **Events at the same venue sit exactly on top of each other.** Of 48 events, 7 share 3 spots, so 4 cannot be seen or tapped on the map. Before, all were listed under it. The List view still has them. The phone has this too, and there an event can also cover its venue; the hand-over says so.
3. [minor] `apps/web/app/(consumer)/search/SearchView.tsx:137` **From the late map, choosing "Show: Events" gives no events.** Right Now stays on, and it only looks for places. The page says "Nothing we know is open right now", and "See all places" then opens the events. The way out works, but its words are wrong.
4. [minor] `apps/web/app/(consumer)/search/SearchView.tsx:133` **"Try again" on the map of all places goes to a different map.** If the search fails on `/map?all=1`, the link is the bare `/map`, which turns Right Now on again. It should use `go({})`, as the other links do.
5. [minor] `apps/web/app/(consumer)/search/SearchView.tsx:114` **"List" on the map of all places shows no list.** It opens an empty Search page, "What are you after?", while the map had 48 places. The map's own failure note says "The list has every result".

### pwfix-areas: 0 blockers, 0 majors, 1 minor

1. [minor] `apps/web/app/(consumer)/page.tsx:65` **The last three of the 12 buttons have no places in the test data:** Airbase, Babadogo and California. All the places in the test city are in the nine launch areas. Showing only areas that have places would fix it.

## Does it break anything? Nothing found

- **Other users of the areas list:** only Today on the web calls it. The phone does not.
- **Event spots in other answers:** the new database step only adds `lat` and `lng`; the rest of the function is the same as before. Group picks use the distance they already had, so their order does not change.
- **Is an event's spot private?** No. These are public events, and that field was already readable by anyone. Private parties are stored apart and are not touched.
- **The three together:** they share no file.
- **The database step:** it comes after every step on `main`. All 149 steps built three databases from zero.

## Tests run, on the merged tree

| What | Result |
| --- | --- |
| Web: changed files and neighbours (error page, events, search and map, explore, places, today, shared words, guest pages, brand assets, screen claims) | `Test Files  60 passed (60)`, `Tests  910 passed (910)` |
| API: areas, collections, today, picks, source switches, takedown, wiring | `Test Files  14 passed (14)`, `Tests  114 passed (114)` |
| Ranking: event spot, on the database | `Tests  1 passed (1)` |
| Ranking: package tests | `Test Files  18 passed (18)`, `Tests  353 passed (353)` |
| Ranking: SQL tests | `total 299 checks, 2 failed, 1 files with problems` |
| Type checks: web, API, ranking | passed |
| Lint on the changed files | passed |
| Web first-screen check | `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.0 KB.` |

The two failed SQL checks are numbers 3 and 14 of `b25_001_rights_test.sql`, about who may use the ranking tables. I put the old event function back in a copy of the database: the same two fail.

## Not checked

- The phone app was not run. No phone code changed; I read how it uses the new spots.
- Desktop width and the dark theme were not walked.
- The other ranking database tests were not run. The map hand-over says their shared made-up data does not load.
- The full suite was not run, as the brief asks.

For the landing: `main` already conflicts with `oracle/stack-1224b` and `oracle/stack-1224c`, in `docs/OPEN-ITEMS.md` only. These three fixes add no other conflict with them.
