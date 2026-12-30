# pxwalk1: small findings of an earlier web walk (finding places, not signed in)

Status: finished

Model and effort: the model the brief assigned, at high effort. Its name is not written here: this repository is public and its rules keep vendor and product names out of files.

Start: main at e3e7d0d6f. Walk file: `.review/pwalk1-r1.md`.

## Counts

- Major findings (5): all closed already. None was built again.
- Minor findings (20): **0 closed already, 0 no longer true, 20 still open** on the code at the start.
  - **14 mended**: m1, m2, m3, m5, m6, m7, m8, m9, m12, m13, m14, m18 (place and thing-to-do pages), m19, m20.
  - **1 mended in part**: m4 (search and map page now; Explore and "things to do" alone are rows).
  - **5 left** as rows: m10, m11, m15, m16, m17. m18 also has a row for the event page.
- `docs/OPEN-ITEMS.md`: the one row of this walk is gone; 8 rows are in its place.

## The majors (closed already)

The history before 1a38d57fb is one commit, so "since" is that commit for all five.

| No. | Closed since | Held by | Run here |
| --- | --- | --- | --- |
| M1 "Try again" | 1a38d57fb | `apps/web/app/(consumer)/error.test.tsx` | yes |
| M2 area buttons on Today | 1a38d57fb | `apps/api/test/contract/ps25-freshness-area.test.ts` ("by priority") | no, database test |
| M3 map late in the evening | 1a38d57fb | `apps/web/app/(consumer)/search/search.test.tsx` ("the map when nothing is open") | yes |
| M4 events on the map | 1a38d57fb | `packages/ranking/test/db/event-spot.test.ts` (migration 20261224060200) | no, database test |
| M5 called-off preview | 1a38d57fb | `apps/web/app/(consumer)/events/[eventId]/[[...slug]]/called-off-preview.test.tsx` | yes |

## The minors, on today's code

| No. | What it was | At the start | Now | Test (new) or why left |
| --- | --- | --- | --- | --- |
| m1 | Words the search cannot read listed the whole city | open | mended | `search/pwalk1.test.tsx` |
| m2 | A very long word pushed the page sideways | open | mended | same; also looked at in a browser at 393 px |
| m3 | "From KSh 0" | open | mended | same |
| m4 | List stops at 48 | open | search and map mended; rest rows | same. Explore and the things-to-do list routes cannot skip rows (API change) |
| m5 | "1 results"; "KES" and "KSh" | open | mended | same |
| m6 | "All collections" landed at the top | open | mended | `pwalk1-pages.test.tsx` |
| m7 | Long name cut after two lines on link pictures | open | mended | `cards/pwalk1.test.tsx`; pictures looked at |
| m8 | Broken photo with its credit | open | mended | `pwalk1-pages.test.tsx` |
| m9 | `/api/places` named settings and a command | open | mended (plain words; address kept) | `app/api/places/route.test.ts` |
| m10 | Two meanings of "Tomorrow" after midnight | open | row | Needs the API (`places/today.ts`), outside this piece's files; the events list was with another task |
| m11 | "Area Ii", "Iii", "Iv" | open | row | Database step |
| m12 | "47 places" for more than 47 | open | mended | `pwalk1-pages.test.tsx` |
| m13 | Distance cut off on Explore cards | open | mended | same; looked at at 1440 px and 393 px |
| m14 | "Within 2 km" of what | open | mended | same |
| m15 | Called-off event: "Cancelled" comes late, buying words stay | open | row | Event page was with another task |
| m16 | Called-off event still offers "Suggest to plan" | open | row | same |
| m17 | Postponed or several-day event | open | row | same |
| m18 | Tab says "not found" when the server is down | open | place and thing-to-do mended; event is a row | `pwalk1-pages.test.tsx` |
| m19 | Closed for good still offers calling and booking | open | mended | same |
| m20 | Never-checked thing to do said nothing | open | mended | same |

Test paths without a folder are under `apps/web/app/(consumer)/`.

## What changed

- Search and map: unreadable words are not sent; "Show more results" and "Show earlier results"; long words break; free events and counts said right.
- Explore (the place search): count, distance chip and card line. Its style rule is in `explore/places.css`, so other pages do not load it.
- Place page: a photo that fails gives way to the drawn art (new small piece, `places/_lib/PlaceGallery.tsx`); closed for good hides hours, booking and calling; tab title when the server is down.
- Thing-to-do page: "Not checked yet"; tab title when the server is down.
- Link pictures of places and events: up to three title lines, smaller letters when long. This needed an opt-in setting in `app/(guest)/_og/card.tsx`, which is outside the folders named. Plan and party pictures are drawn as before (tested).
- Today's collections heading can be linked to (`Section.tsx`).

## Every changed word (for the owner)

| Where | Before | After |
| --- | --- | --- |
| Search, map: free event | From KSh 0 | Free entry |
| Search, map: one result | 1 results | 1 result |
| Search filter "Most a head" | KES 500 (and 1,000, 2,500, 5,000) | KSh 500 (and so on) |
| Search, map: later screenfuls | (none) | Results 49 to 96 |
| Search, map: links | (none) | Show more results / Show earlier results (spoken group name: More results) |
| Search, map: past the end | (none) | There are no more results. / Back to the first results |
| Search, map: unreadable words, nothing else picked | a list of the whole city | the existing "Nothing matches all of that. Try fewer chips or filters, or other words." and "Clear all" |
| Search, map: unreadable words with a chip | no note | the existing "Your words didn't match any place or event, so these fit your chips and filters." |
| Explore chip | Within 2 km | Within 2 km of the centre / of (area name) |
| Explore count | 1 places; 47 places | 1 place; 47+ places |
| Place page: photo that fails | alt text and credit | The photo could not be loaded. Illustrations stand in for now. |
| Place page: closed for good | hours, "call ahead", Call, booking lines, "Book with the venue directly..." | removed |
| Place page: closed for good | Your crew votes on the web, no app needed. | removed |
| Thing-to-do page, never checked | (nothing) | Not checked yet |
| Browser tab, server down | Place not found / Not listed | Place / Thing to do |
| `/api/places` failure | names of settings, a command, the cause | Places cannot be loaded right now. |

## Tests run

The whole web app once more after the last change, with the size check, alone (`pnpm --filter @tonightly/web test`):

```
 Test Files  236 passed (236)
      Tests  3144 passed (3144)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

`typecheck` and `lint` for `@tonightly/web`: both exit 0.

- It ran three times in all, each green: after the mending, after the style rule moved (it had put 0.1 KB on the largest page), and after the last word fix. No size limit was touched.
- Red without the change: with the mended files put back as they were, 26 of 27 new tests failed. The one that still passed could not fail on the old code, so it was folded into the paging test.
- Older tests: none removed. Six saved Explore pages were rewritten; the only differences are the distance chip, the card grid's class and the heading's wrap style. One pattern in `explore/chips.test.tsx` now names the new chip words, so it checks what it checked before.
- Not run: database tests (no database file changed), browser end-to-end tests, other packages.

## Done when

- The table and the counts are in this file: yes.
- Every finding is closed or has its row: yes (rows for m4 twice, m10, m11, m15, m16, m17, m18).
- Pushed: yes.
- No test still runs: yes.

## Known limits

- m2 and m13 were looked at on the drawn page with the site's style sheets, not on a running site.
- m4: the search route skips at most 500 rows, so the eleventh screenful is the last.
- m7: a title over 100 characters is still cut.
- m1: the search reads only the letters a to z and digits, so a name written in other letters cannot be searched. This is the server's rule.
- The largest page (a plan page, not touched here) has 0.3 KB left under 300 KB.

## What is left

- The 8 rows in `docs/OPEN-ITEMS.md`.
- The assigned branch name does not follow repo rule 8 (decision 146). Land the work so that the name does not reach main.
- `STATUS.md` was not changed: it is not among this piece's files.
