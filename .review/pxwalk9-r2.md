# pxwalk9, review round 2 of 2

Reviewed commit: 06500406d (against 2eb9cc501, and main at 31dbdfcc9)
Blockers: 0
Majors: 0
Minors: 5

Paths are under `apps/mobile/src/` unless they start with another folder.

## 1. Round 1, each by its own trigger

| Point | Closed? | How it was looked at |
| --- | --- | --- |
| M1, Back on Search under the status bar | Yes | Browser, table below. The button takes a tap at its top edge |
| M2, "Write a Take" from a place | Yes | Browser and tests, section 2 |
| n1, words of another alphabet | Yes on the phone's search page | Browser: "Nothing matches yet", no result. With a chip on: the repair's test. The server part has a row |
| n2, button at the left | Yes | Browser: ends at 377 of 393 wide, and at 304 of 320 wide |
| n3, button's row stays on screen | Yes for the lists | It is the first row of the list. Under the map it still has a row of its own: see r1 |
| n4, "20:00" on plan pages | Left, with a row | The row is right |
| n5, test red now and then | Yes | That file alone: 6 of 6 green |
| n6, note in the code | Yes | By reading |

Where the Back button is, from top to bottom:

| Page | Inset 0 | Inset 24 | Inset 59 |
| --- | --- | --- | --- |
| Search | 8 to 52 | 32 to 76 | 67 to 111 |
| Save from a link | 8 to 52 | 32 to 76 | 67 to 111 |
| Place, and a place that is gone | 8 to 52 | 32 to 76 | 67 to 111 |
| A feed's page, and Tomorrow | 8 to 52 | 32 to 76 | 67 to 111 |
| Write a Take ("Close") | 12 to 56 | 36 to 80 | 71 to 115 |

Each was tapped, and each led off the page.

## 2. "Write a Take" from a place

| Case | Found |
| --- | --- |
| Signed in | The composer opens for that place. One Take is sent, with that place's id and no plan. A name with `'`, `&`, `#`, `/`, `%` and `?` in it also arrives whole |
| Signed out | "Sign in to write a Take". "Sign in" leads to the account page, "Not now" back to the step, and one step back is the place. Nothing is sent |
| Double tap on "Post Take" | Sent once (the repair's test) |
| Double tap on "Write a Take" | Two composers open: r2. Nothing is sent twice |
| Offline | "We can't reach Plansy right now. Check your connection and try again." The words stay, and nothing is sent. Back online, one press sends the same Take once |
| The server says no | 409, 404 and 500: the reason shows, the words stay, and nothing says it was posted |
| The answer is lost after the server saved it | By reading: a second press is refused with "You already have a Take here", so there are not two |
| The way back | From the Take: the place. "Close" with words written asks first, then the place |

## 3. Did the repair break or open anything?

No major. It adds r2 and r3. Types: exit 0. Lint of the changed files: exit 0. It joins with main at 31dbdfcc9 without a conflict.

## 4. The words

No new sentence. "Write a Take" is plain and now so. "Find the place you went to and write a Take there." (`features/takes/PlanTake.tsx`) is so again. Row m26 of `.handover/pxwalk9.md` is right.

## Minors

| # | File | Trigger | Smallest fix | Tried | Main too |
| --- | --- | --- | --- | --- | --- |
| r1 | `features/explore/ExploreScreen.tsx:173` | Explore, Map, on a small screen (375 by 667 with insets of 24 and 34). The button's row covers the lower part of the cards, and the line "Peanut allergy: not confirmed" is cut in half. The place's own page is not affected. At 393 by 852 the line is whole. | Put the button in the row with "Tap a pin", or make the map lower by the row's height | seen in a browser; the fix was not tried | in part: there the button floats over the right part of the same line. Same at 2eb9cc501 |
| r2 | `features/place/PlaceScreen.tsx:319` | Tap "Write a Take" twice, fast. Two composers open. After posting, one step back shows an empty composer, not the place. A second Take for that place would be refused. | Ignore a second press until the page is in view again | seen in a browser, two presses in one moment; the fix was not tried | no for this button. By reading, the Takes page's own button does the same there |
| r3 | `features/place/ReviewsTab.tsx:184` | Open the Takes tab of a place, write a Take, go back. The list is the old one, without the new Take, until the page is opened again. | Read the list again when the page comes back into view | yes: no second read in a test, not on the page in a browser; the fix was not tried | the list, yes; the way to it from the place page is new |
| r4 | `features/search/SearchScreen.tsx:49`, `:109` | By reading: words of another alphabet alone are no longer asked of things to do either. That route does read such words, so a thing with such a title is not found from the plain box. With "Things to do" picked it is still asked. | For such words, still ask things to do | by reading only | no: main asks, and shows any places with it |
| r5 | `features/me/__tests__/goneFromScreen.test.tsx:109` | The test "a Take: the old copy goes, and the error shows" was red once in the whole run. By reading: it holds back "GET /takes/(id)", and a late read of that Take's comments starts with the same words, so it can take the held answer. | End the held call with `$`, which asks for exactly that path | red once; then 4 of 4 green alone here, and 4 of 4 on main; the fix was not tried | yes: the test and its page are the same there |

Main too, not touched by this work and not counted:

- Signing in from the composer ends on Today, not at the place. Nothing was written yet, so nothing is lost. By reading.
- The phone's own way back out of the composer drops written words without asking; "Close" asks. By reading.

## 5. Tests

Tests: fail (one red of 3127, r5; not from this work)

- The whole phone app at 06500406d, once, no other test beside it:
  `Test Files  1 failed | 198 passed (199)` / `Tests  1 failed | 3124 passed | 2 skipped (3127)`
- The red file alone, four times on each side, all the same:
  here `Tests  28 passed (28)`, main `Tests  28 passed (28)`
- The new and changed test files on the source without the repair, with the screen pictures: red, as they should be.
  `Test Files  5 failed | 1 passed (6)` / `Tests  17 failed | 34 passed (51)`
  The green file is `premium.test.tsx`: it mends the test, not the page.
- `premium.test.tsx` alone, six times, all the same: `Tests  7 passed (7)`
- My own tests of section 2, not kept: `Test Files  1 passed (1)` / `Tests  9 passed (9)`
- Older tests: none is weaker. Row m26 now expects the button and what it opens. The two dead pages also check that there is none. The screen pictures are main's again.

## Not checked

- No real phone, no real screen reader, no largest text.
- No real server or database: made-up answers. The server's rules for a Take were read, not run.
- Photos, voice notes and the Visited check in the composer.

## Verdict

May it land: yes.

## Ready rows for docs/OPEN-ITEMS.md

| Piece | Where | What | Size |
| --- | --- | --- | --- |
| pxwalk9 round 2, r1 (`.review/pxwalk9-r2.md`) | apps/mobile/src/features/explore/ExploreScreen.tsx | On a small screen, the row of "Search with filters" under Explore's map covers the lower part of the cards, the allergy line included. | minor |
| pxwalk9 round 2, r2 (`.review/pxwalk9-r2.md`) | apps/mobile/src/features/place/PlaceScreen.tsx, apps/mobile/src/features/takes/PlaceTakes.tsx | A fast double tap on "Write a Take" opens two composers, so one step back after posting shows an empty one. Nothing is sent twice. | minor |
| pxwalk9 round 2, r3 (`.review/pxwalk9-r2.md`) | apps/mobile/src/features/place/ReviewsTab.tsx | Back on a place page after posting, its Takes tab still shows the old list. | minor |
| pxwalk9 round 2, r4 (`.review/pxwalk9-r2.md`) | apps/mobile/src/features/search/SearchScreen.tsx | By reading: search words in another alphabet alone are not asked of things to do, although that route can read them. | minor |
| pxwalk9 round 2, r5 (`.review/pxwalk9-r2.md`) | apps/mobile/src/features/me/__tests__/goneFromScreen.test.tsx | The test "a Take: the old copy goes, and the error shows" is red now and then. | minor |
| pxwalk9 round 2 (`.review/pxwalk9-r2.md`), main too | apps/mobile/src/features/takes/Composer.tsx | By reading: the phone's own way back drops a written Take without asking, and signing in from the composer ends on Today, not at the place. | minor |
