# pxwalk9, review round 1 of 2

Reviewed commit: 2eb9cc501 (against main at 467162255)
Blockers: 0
Majors: 2
Minors: 6

Paths are under `apps/mobile/src/` unless they start with `services/` or `packages/`.

## Majors

### M1. Search: on a phone the new Back button sits under the status bar

- **File:** `features/search/SearchScreen.tsx:279` (`contentContainerStyle={{ padding: 16 }}`), the button at line 190.
- **Trigger:** open search on a phone with a notch or an island. With a top inset of 59 points the button runs from 16 to 60, so all but one point of it is under the clock. On a phone with a smaller status bar it is partly covered. Save from a link, Explore and the place page do keep that room: their Back button starts at 67.
- **Why major:** m4 is called "mended whole", but on such a phone the button cannot be relied on to take a tap. The new test draws the page with a top inset of 0, so it cannot see this.
- **Smallest fix:** `useSafeAreaInsets()` in `SearchView`, and `contentContainerStyle={{ padding: 16, paddingTop: insets.top + space[2] }}`. Add a test with a top inset of 59.
- **Tried:** yes, in a browser with the inset set to 59. Before: 16 to 60. With the fix: 67 to 111. Not tried on a real phone.
- **Main too:** the missing room is on main (the title sits there). The button that needs it is new.

### M2. Place page: the reason given for taking "Write a Take" away is not so, and another page still sends people to it

- **File:** `features/place/PlaceScreen.tsx:315` (the button that is gone); `features/takes/PlanTake.tsx:60`; `.handover/pxwalk9.md`, row m26.
- **Trigger:** open "How was it?" for a plan that settled on no place. It says "Find the place you went to and write a Take there." Go to that place: nothing on the page writes a Take any more.
- **What is not so:** the table says "there is no screen it could open from a place". There is one: `nav.write({ kind: "place", id, name })` in `features/me/nav.ts` opens the composer, and the API takes a Take without a plan (`planId` is optional). The owner would agree to the button going on a wrong reason.
- **Smallest fix:** put the button back and let it open `nav.write(...)`. That closes m26 and makes the other page's words true. If the owner wants no Takes from a place page, change the words in `PlanTake.tsx` instead, and correct the row.
- **Tried:** the composer's address was opened in a browser, signed out: it draws its own "Sign in to write a Take" step. Posting was not tried. The fix was not tried.
- **Main too:** in part. On main the button is there, but it only says that writing comes soon.

## Minors

| # | File | Trigger | Smallest fix | Tried | Main too |
| --- | --- | --- | --- | --- | --- |
| n1 | `features/search/SearchScreen.tsx:45` (`wordless`), `packages/ranking/src/query.ts:19` | Search in letters outside the Latin alphabet (Arabic, Cyrillic). The server's `norm` turns the words into nothing, as it does with an emoji, so any places come back as if they matched. The hand-over names this under "Known limits", but it has no row. | In `wordless`, test what is left after the same clean-up: no `[a-z0-9]` after NFKD and lower case | `norm` was run: empty for both. The full search was not run on a database | yes |
| n2 | `features/search/SearchEntry.tsx:14` | Open Explore: "Search with filters" is now at the left edge. The code asks for the right (`flex-end`), but the kit's button sets its own `alignSelf` to the start. On main it is at the right. The hand-over does not say that it moved sides. | Wrap the button in a plain `View`, or drop `alignItems` if left is wanted | seen in a browser, light and dark; the fix was not tried | no |
| n3 | `features/search/SearchEntry.tsx:14` | Explore at 320 wide with the largest text: the button's row stays on screen and takes about 100 of 640 points, so less of the list shows. Nothing is covered, which is better than main. | Let it scroll with the page, as the first or last row | seen in a browser | no: on main it covers the page |
| n4 | `features/plan/screens/Pitch.tsx:224`, `features/plan/logic/huddle.ts:102` | The m14 mend is for Today and the cards. By reading, plan pages print a suggestion's reason as it was sent; if it holds "open at 20:00", it stays so. | Use `plainTimes` there too | by reading only | yes |
| n5 | `features/search/__tests__/premium.test.tsx:115` | The test "a search that fails drops the old results and says so" is red now and then: "Try again" never comes. By reading, it lets the held answer go as soon as "Searching…" shows, which can be just before the page has asked, so there is nothing to let go. | Wait until the held search has been asked, then let it go | seen red twice (see "Tests"); the fix was not tried | by reading yes, the test and what it waits on are the same there; not seen red in 12 runs |
| n6 | `shell/TabsLayout.tsx:12` | A note in the code still says that the search button floats at `bottom: 24`. The hand-over says so too. | Correct the note | by reading | no |

## 1. The table

All 29 minors have a line in the table. 14 are called closed and 15 have a row in `docs/OPEN-ITEMS.md`: no number is missing and none is there twice.

| # | Called | Found |
| --- | --- | --- |
| m1, m2, m12, m13, m19, m20, m21, m25, m27, m28, m29 | left, with a row | Right, by reading each file: still open, and each row says what is wrong |
| m3 | mended | Right for an emoji and for "!!!" (browser). With a chip on, the line is held by its test. See n1 for other alphabets |
| m4 | mended | Works in a browser and goes to Explore. **Not on a phone with a notch: M1** |
| m5 | mended | Right: the box empties and a chip stays on |
| m6 | mended | Right: "Price up to" and "Plansy rating" show. The three groups for things to do are held by their test |
| m7 | in part, with a row | Right: box and cards both run from 16 to 377 at 393 wide. The second outline is still there |
| m8 | in part, with a row | Right on the phone, also with a query and for `vm.tiktok.com`. A page such as `/explore/` still passes; it is not a bare address |
| m9 | mended | Right, by its test |
| m10 | mended | Right: plain kind in a browser. Kind and area are held by the test |
| m11 | mended | Right, and clear of the status bar |
| m14 | mended | Right on Today and the cards. See n4 |
| m15 | mended | Right: nothing is covered. See n2 and n3 |
| m16 | mended | Right at 320 wide, light and dark |
| m17, m18 | closed before | True on this code: `refine` keeps the search for "something cheaper", and the offer is gone from the finder. The commit named, `ff90cbe02`, is not in this repository's history, so the row should name the test only |
| m22 | mended | Right for "closed for good" and "closed for now"; an open place keeps its facts |
| m23, m24 | in part, with rows | Right on the place page; "Search Plansy" opens search. Event and thing pages are as before |
| m26 | mended | The button is gone, but **see M2** |

The walk's eight majors were not walked again: earlier pieces took them, and this work does not change them.

## 2. The changes

- Outside its own folders the work changes one saved picture: six lines, all of them the button that was removed.
- Looked at in a browser: search, its filters, Save from a link, Explore, a closed place and a dead address. All at 320 wide, once in light at normal size and once in dark at the largest text. Nothing ran off the side except rows that are meant to scroll. The largest text was made by growing the type by the kit's own limits, because a browser has no such setting.
- Screen reader, by the names on the page: "Back", "Clear search" and "Search Plansy" are buttons with those names. A place to pick says name, kind and area. An event card still says its date once.

## 3. The words

Every changed word is plain. Each is so, apart from the reason in row m26 (M2).

## 4. Tests

Tests: pass

- The whole phone app at 2eb9cc501, once, nothing beside it:
  `Test Files  196 passed (196)` / `Tests  3110 passed | 2 skipped (3112)`
- The five new or changed test files on main's source: red, as they should be.
  `Test Files  5 failed (5)` / `Tests  29 failed | 14 passed (43)`
- `services/agents/test/ask-words.test.ts` (m17, m18): `Test Files  1 passed (1)` / `Tests  12 passed (12)`
- Older tests: none is weaker. Four in Save from a link expect the new spoken name or the new saved line; what they check is the same.
- With the M1 fix in a scratch copy, the search folder: `Test Files  1 failed | 4 passed (5)` / `Tests  1 failed | 41 passed (42)`. The red one is n5. That test file was then repeated alone: with the fix, 5 of 5 green; the commit under review as it stands, 16 of 17 green; main, 12 of 12 green. So it is also red without the fix.

## Not checked

- No real phone, no real screen reader, no real font setting.
- No real database: the browser pages were fed made-up answers. The words-not-matched line on the real search route was read, not run.
- Saving a link while signed in was not done in a browser; tests hold it.
- Light with the largest text, and dark at normal size, were not looked at.
- Types and lint were not run again.

## Verdict

May it land: no. M1 and M2 first; both are small.

## Ready rows for docs/OPEN-ITEMS.md

M1 and M2 are for the fix round and need no row if they are closed there.

| Piece | Where | What | Size |
| --- | --- | --- | --- |
| pxwalk9 round 1, n1 (`.review/pxwalk9-r1.md`) | packages/ranking/src/query.ts, apps/mobile/src/features/search/SearchScreen.tsx | Search words in letters outside the Latin alphabet are dropped, and any places show as if they matched. | minor |
| pxwalk9 round 1, n2 and n3 (`.review/pxwalk9-r1.md`) | apps/mobile/src/features/search/SearchEntry.tsx | "Search with filters" sits at the left although the code asks for the right, and its row takes much of a small screen at the largest text. | minor |
| pxwalk9 round 1, n4 (`.review/pxwalk9-r1.md`) | apps/mobile/src/features/plan/screens/Pitch.tsx, apps/mobile/src/features/plan/logic/huddle.ts | By reading: a suggestion's reason on plan pages can still write a time as "20:00". | minor |
| pxwalk9 round 1, n5 (`.review/pxwalk9-r1.md`) | apps/mobile/src/features/search/__tests__/premium.test.tsx | The test of a search that fails is red now and then. | minor |
| pxwalk9 round 1, n6 (`.review/pxwalk9-r1.md`) | apps/mobile/src/shell/TabsLayout.tsx | A note in the code still says the search button floats. | minor |
