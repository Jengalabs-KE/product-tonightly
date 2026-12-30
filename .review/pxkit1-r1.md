# pxkit1: the open rows of the cards and sheets, check round 1

Reviewed commit: `542b0d13c`, against `origin/main` `08a821019` (looked up again at the end: main had not moved, and the work sits straight on it).
Blockers: 0
Majors: 0
Minors: 5, and 3 low. All of them are on `main` too, but for finding 3, which is about a row this work takes out.
Tests: pass
Verdict: may it land: **yes**

The checker did not write the code. Report only: nothing was fixed. Made-up data only.

The change itself is small: a ring on the "How many of you?" stepper in both kits, two style lines taken out of the web card, three new tests in each kit, six snapshots, and 20 rows out of `docs/OPEN-ITEMS.md`. So most of this check asks whether those 20 rows are really closed. They are, with one half of a finding dropped on the way (finding 3).

## 1. Each row by its trigger

"Seen" is what happened in a real browser (Chromium), with the web kit and with the phone kit's web build. "Red" is how many tests fail when the fix is taken out by hand, web / phone. Every one of the 36 faults put back turned at least one test red.

| Row | Seen | Red |
| --- | --- | --- |
| pui03 #1, a reused card | The old item is told at once, with its own callback. The new item shows. See finding 5 for two in a row. | 3 / 3 |
| pui03 #2, Undo at the edge | Undo at 4.6 s brings it back and nothing is told. Ten taps across the 5 s mark on a page held busy: Undo won each time, nothing was told, and the card was back. A tap after it was told does nothing (test). | 1 / 1 |
| pui03 #3, page or app goes away | Link out, reload and closed tab: told once each. Phone: told when the app goes to the background (test only). The Why sheet has its own timer: finding 1. | 1 / 1 |
| pui03 #4, unknown warning | "Check before you go", drawn and spoken. | 1 / 1 |
| pui03 #5, personal codes | Unknown code, no code, health and taste codes: none on a shared card, or with the flags left out. See finding 3. | 4 / 4 |
| pui03 #6, friends on a shared card | No name drawn, no name spoken. | 1 / 1 |
| pui03 #7, no rating yet | No "0.0", drawn or spoken. | 1 / 1 |
| pui03 #8, keyboard focus (web) | More, then Undo, then the "Hidden." row, then the next card. After Undo: back on More. | 3 / web only |
| pui03 #9, next click swallowed (web) | After a long press and closing the menu, the next tap opens the card. | 2 and 1 / web only |
| pui03 #10, long press, no tap action | The menu opens in both. See finding 4 for what happens when the finger lifts. | 2 / 1 |
| pui03 #11, phone long press test | Test only. | phone only: 1 |
| pui03 #12, second photo fetch | One fetch per photo, counted on the network, both kits. | phone only: 1 |
| pui03 #13, sold out with tickets | No Book or Get tickets on sold out or cancelled. Save stays. | 2 / 2 |
| pui04 #1, ring on the stepper | Read from the screen: 3.07 to 1 in light, 3.86 to 1 in dark, both kits. | 2 / 8 |
| pui04 #2, words on a light photo | On pure white: 6.4 to 1, read from the screen on the web. The phone kit draws the same two layers. | 4 / 4 |
| pui04 #3, "Done" cut off | In view at 390 x 844 and 375 x 667, both kits. See finding 8 for the smallest screen. | 7 / 7 |
| pui04 #4, wrong group size | 0, 1, 21, 2.5, not a number, and text: all "Groups". 6: "Groups of 6". | 1 / 1 |
| pui04 #5, hidden character in a link | No link drawn. A capital HTTPS is still one. | 1 / 1 |
| pui04 #6, phone buttons outside their row | Both buttons are 44 by 44 and inside the row. | phone only: 7 |
| pui04 #7, missing tests | List and size changed while the sheet was open: Done kept the person's number and the newest list. | 2 / 2 |

**Two cards one after the other.** Hide the first, hide the second, undo the first: the first is back, only the second is told. With no Undo: both told, once each, in order.

**A list that is drawn anew.** Drawn again, or put in another order: Undo and its time stay with the right item. Thrown away and built again: the item is told at once. If the new list still holds the item, it shows again (finding 2).

**In the running phone app** (web build, made-up picks, 320 wide, light and dark): Today's cards hide, come back with Undo, hide again and stay hidden. No page error.

## 2. The size of every page

67 pages measured on both sides on the same machine, none over 300 KB. The limit and the scripts that measure are the same as on `main`. Biggest: a plan page, 299.7 KB on both sides. The stylesheet with these rules, compressed: 11,620 bytes on main, 11,617 now. 64 of the 67 pages read the same on both sides. The other three moved by less than 1 KB, one down and two up:

| Page | main | this work |
| --- | --- | --- |
| /explore | 292.3 | 291.7 |
| /map | 229.4 | 229.9 |
| /party/[id] | 223.0 | 223.2 |

The hand-over saw the same small moves on unchanged code. The full table is at the end.

## 3. Keyboard, screen reader, largest text, 320 wide, light and dark

- Web card boards with the old and the new stylesheet: 8 of 8 pictures identical (320 and 1440 wide, light and dark, text at 100% and 200%). So the two lines taken out did nothing.
- No control on the cards or in the stepper is under 44 by 44. Nothing on these parts makes the page wider than 320.
- Stepper at 200% text: the ring and the two digits fit.
- Spoken names read from the page: the card as full sentences, "One fewer", "One more", "Undo, show <name> again", and two links of one source told apart.
- At 200% text a long warning tag does not fit: finding 6.

## 4. The whole website and phone app, once each

- Website: 64 pages, light at 100% text and dark at 200%, 320 wide, this work beside `main`: **128 of 128 pictures identical**. No page of today's website draws the card or the stepper of this work.
- Phone app, web build: 34 screens, light and dark, 320 wide, beside `main`: 66 of 68 identical. The other two are one opening screen that was still moving; once it had settled it was identical, twice.
- Old and not from this work: with text at 200%, 26 website pages are wider than 320. Most by 1 to 5 points; the place page by most (609).

## Findings

Lines are those of `542b0d13c`.

1. [minor, main too] `apps/mobile/src/features/tonight/TillyPicks.tsx:78`. "Not for me" chosen in the "Why this?" sheet has its own five-second timer, and that one does not hear the app going to the background. If the phone closes the app in that time, the choice is lost and the place comes back. The same choice made on the card itself is kept. Today only made-up picks in a preview build use this shelf, and the store build draws no shelf. That is why this is not a major.
   Smallest fix: when the app goes to the background, tell the running choices at once. Tried in a copy: told once, no Undo left, and all 61 older tests of the shelf stayed green.
2. [minor, main too] `apps/mobile/src/features/tonight/TillyPicks.tsx:141`. A place hidden on the card shows again when the whole shelf is loaded anew and the new answer still holds it, for example an answer worked out before the choice was saved. The choice was told, so a later load leaves it out. The Why sheet does not have this fault: it remembers by item.
   Smallest fix: remember it as told here too (`setToldKeys` beside `tell`). Tried in the same copy: stays "Hidden.", older tests green.
3. [minor, the row was taken out by this work] `packages/ui-web/src/explore/model.ts:97` (same file in ui-native). The first check's finding behind pui03 #5 had two halves. The half about shared cards is closed. The other half is not: a diet, health or faith reason sent without its "sensitive" flag is drawn on the person's own card. Tried: both a diet and a health code are drawn. The hand-over names this, but no row is left for it.
   Smallest fix: add the row below. In code: treat those code families as sensitive without the flag. Not tried.
4. [minor, main too, not proven on a phone] `packages/ui-web/src/v2/exploreCard.tsx` (the card's `Sheet`). In a browser that imitates touch, the menu opens on a long press and closes again when the finger lifts, because the click lands on the dimmed area that is now under it. With the browser's own long-tap gesture it stayed open. Which of the two a real phone does is not known. "More" opens the same menu, so nothing is out of reach, and no page uses this card on the website yet.
   Smallest fix: the dimmed area closes the sheet only when the press also began on it. Not tried. Ignoring every close while the long-press mark is set was tried: the menu stays open, but one older test (Esc straight after the long press) goes red, so that is not the fix.
5. [low, main too] `packages/ui-web/src/v2/exploreCard.tsx`, `useNotForMe` (same in ui-native). A card that is reused remembers one item only. Hide the first, then the second in the same card, then show the first again: it is no longer hidden. Both were told, and no screen reuses a card this way today (each has its own key).
   Smallest fix: keep the told items in a set. Not tried.
6. [minor, main too] `packages/ui-web/src/v2/v2.css:661`. At 200% text and 320 wide, "Hours may be out of date" does not fit on the photo and its first letter is cut off at the edge of the screen. The tag's height does not grow either. A screen reader still says all of it. The hand-over names this too.
   Smallest fix: let the tag wrap and grow, with a left limit. Not tried.
7. [low, new] `packages/ui-web/src/v2/v2.css:469`. The ring is a shadow, and browsers drop shadows when a person has set high-contrast colours. The stepper then has no edge, as before this work. The signs and the number stay readable.
   Smallest fix: a real 1 px border and 1 px less padding. Not tried.
8. [low, main too] `packages/ui-web/src/v2/buzz.tsx:123` (same in ui-native). On a 320 x 568 screen "Done" starts just below the edge when the buzz sheet opens. A scroll reaches it, and the close button is in view.
   Smallest fix: none needed; the note in the code could say "on most phones".

Beside these: pui03 #14 and #16 and pui04 #8 and #9 are fixed on today's code. #14 and #16 have their own test files, #8 has a test, and #9 was seen in the browser. Their rows may go. pui03 #15 stays open.

## Tests

Whole runs on `542b0d13c`. The two kits ran side by side. The phone app ran with small browser checks beside it.

```
packages/ui-web                 Test Files  31 passed (31)     Tests  1408 passed (1408)
packages/ui-native              Test Files  34 passed (34)     Tests  1436 passed (1436)
apps/web                        Test Files  232 passed (232)   Tests  3114 passed (3114)
apps/web, size of every page    67 measured, 0 over 300.0 KB
apps/mobile                     Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)
types and lint of those four    8 of 8 clean
```

The counts are the same as in the hand-over. A first run of `apps/mobile` failed to load 130 files because one shared package was not built yet on the checker's machine. It was built, and the whole run was done again: the line above.

- New tests red without their change: yes. Ring, web 2 and phone 8 (6 of them snapshots); one photo fetch, phone 1; long press that nothing follows, web 1.
- Older tests none weaker: no line was taken out of any test file. The six snapshots differ by the border only.
- No switch, no database step, nothing sent: the change touches styles, one phone part, tests and notes only.

Not checked: a real phone, so also a real long press, a real move to the home screen, and a real screen reader; Safari and Firefox; a phone browser that is put away and closed later without the page being told; the phone's own large-text setting (the web build does not follow it); pages that need a sign-in or real data; the pages on which the server answers "not available" beyond that answer; the full repository suite.

## Rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxkit1 round 1, #1 | apps/mobile/src/features/tonight/TillyPicks.tsx:78 | "Not for me" from the "Why this?" sheet is lost if the phone closes the app within five seconds; the card's own is kept. Made-up picks only today. Fix: tell the running choices when the app goes to the background (tried). Before real picks are shown. | minor |
| pxkit1 round 1, #2 | apps/mobile/src/features/tonight/TillyPicks.tsx:141 | A place hidden on the card shows again when the shelf is loaded anew and the answer still holds it. Fix: remember it as told, as the Why sheet does (tried). Before real picks are shown. | minor |
| pxkit1 round 1, #3 (second half of pui03 round 1, #5) | packages/ui-web/src/explore/model.ts:97 (same in ui-native) | A diet, health or faith reason sent without its "sensitive" flag is drawn on the person's own card. Fix: treat those code families as sensitive without the flag. | minor |
| pxkit1 round 1, #4 | packages/ui-web/src/v2/exploreCard.tsx | Web long press: where touch is imitated, the menu closes when the finger lifts. Not known on a real phone; "More" works. Fix: the dimmed area closes only when the press began on it. | minor |
| pxkit1 round 1, #5 | packages/ui-web/src/v2/exploreCard.tsx (same in ui-native) | A reused card remembers one hidden item only. No screen reuses a card this way today. Fix: keep a set. | low |
| pxkit1 round 1, #6 | packages/ui-web/src/v2/v2.css:661 | At 200% text and 320 wide a long warning tag is cut at the edge of the screen. Fix: let it wrap and grow. | minor |
| pxkit1 round 1, #7 | packages/ui-web/src/v2/v2.css:469 | The stepper's ring is a shadow, so it is gone with high-contrast colours. Fix: a real border. | low |
| pxkit1 round 1, website at 200% text | apps/web | With text at 200% 26 pages are wider than 320, most by 1 to 5 points, the place page by most. Older than that work. | minor |

## Every page, KB, main and this work

```
  main   this  page
 242.4  242.4  /
 258.2  258.2  /activities/[id]
 297.6  297.6  /activity
 265.8  265.8  /ask
 273.1  273.1  /ask?q=rooftop%20for%206
 213.5  213.5  /child-safety
 212.4  212.4  /collections/[id]
 214.0  214.0  /community-rules
 217.0  217.0  /delete-account
 215.7  215.7  /events
 261.0  261.0  /events/[id]/quiz-night
 292.3  291.7  /explore
 260.2  260.2  /explore (explore fixtures)
 261.1  261.1  /explore (explore v3)
 256.7  256.7  /explore?screen=explore-map (explore v3)
 212.3  212.3  /get-the-app
 229.4  229.9  /map
 294.0  294.0  /me
 273.4  273.4  /me/plan
 294.9  294.9  /me/privacy
 292.2  292.2  /me/want-to-go
 262.7  262.7  /night/[id]
 272.8  272.8  /night/[id]/square-up
 289.0  289.0  /p/[id]
 213.5  213.5  /p/[id]/my-data
 287.1  287.1  /p/[id]/u/1
 223.0  223.2  /party/[id]
 217.3  217.3  /party/new
 271.1  271.1  /places/[id]/acacia-coffee-room
 297.5  297.5  /plans
 299.7  299.7  /plans/[id]
 245.5  245.5  /plans/[id]/booking
 242.0  242.0  /plans/ask
 292.5  292.5  /plans/new
 248.9  248.9  /plus
 248.5  248.5  /plus/not-open
 248.8  248.8  /plus/upgrade
 213.1  213.1  /privacy
 215.7  215.7  /save-link
 219.1  219.1  /search
 256.9  256.9  /seen
 256.9  256.9  /seen/find
 256.3  256.3  /seen/invite/[id]
 266.1  266.1  /sign-in
 213.6  213.6  /sources
 214.0  214.0  /takedown-policy
 294.8  294.8  /takes
 258.0  258.0  /takes/[id]
 254.7  254.7  /takes/did-you-go
 260.8  260.8  /takes/new
 218.1  218.1  /terms
 213.8  213.8  /trending
 254.6  254.6  /trending/[id]
 255.9  255.9  /u1/events
 254.6  254.6  /u1/events/[id]
 256.7  256.7  /u1/places/[id]
 254.8  254.8  /u1/places/[id]/photos
 254.8  254.8  /u1/places/[id]/sources
 249.3  249.3  /venues
 262.4  262.4  /venues/[id]
 251.6  251.6  /venues/[id]/bookings
 252.1  252.1  /venues/[id]/help
 254.5  254.5  /venues/[id]/menu
 253.3  253.3  /venues/[id]/takes
 255.9  255.9  /venues/claim/[id]
 247.3  247.3  /venues/terms
 213.7  213.7  /view-as
```
