# pxkit1: the open rows of the cards and sheets in both kits

Status: finished

Model: sonnet, effort high. Base: origin/main 08a821019 (main had not moved at the end of the work).

## Founder said

(nothing)

## In short

All 20 rows are closed and taken out of docs/OPEN-ITEMS.md. 19 were already fixed by earlier work on main (pkcard, pkbuzz), whose rows were never removed. One was still open: pui04 #1, the edge of the stepper buttons.

## What changed

1. The stepper in "How many of you?" has a 1 px ring in the `control-edge` colour, web and phone (pui04 #1). Against the sheet it is at least 3:1 in light and dark. No app screen draws this part yet, so nobody sees it today.
2. To pay for the ring, two lines that did nothing were taken out of the web card's styles (`display: block` on `.xc-card`, `z-index: 2` on `.xc-tag`). The card looks the same: old and new pictures are pixel-identical.
3. New tests: the ring (both kits), one photo fetch on the phone (pui03 #12), a long press that nothing follows on the web (pui03 #9).
4. Six phone snapshots of the stepper: the border is the only difference. No older test was changed.
5. docs/OPEN-ITEMS.md: 20 rows out. STATUS.md: one short note (the repository's rule 10).

## Rows

Each fix was taken out by hand, its test run, and the file put back. "Red" is the number of failed tests without the fix, web / phone. All pass with it.

| Row | What it was | Red | Test file in `test/` |
| --- | --- | --- | --- |
| pui03 #1 | A reused card told the wrong item | 3 / 3 | exploreCardFaults |
| pui03 #2 | Undo after the time had ended | 1 / 1 | exploreCardUndoEdge |
| pui03 #3 | "Not for me" lost when the page or app goes away | 1 / 1 | exploreCardPageLeft |
| pui03 #4 | An unknown warning drew no tag | 1 / 1 | exploreCardWarningWords |
| pui03 #5 | Only three code families counted as personal | 4 / 4 | explore |
| pui03 #6 | A friends line on a shared card | 1 / 1 | exploreCardFaces |
| pui03 #7 | "0.0 out of 5" for a place with no rating | 1 / 1 | exploreCardUnrated |
| pui03 #8 | Web keyboard focus lost after "Not for me" (also seen right in a real browser) | 2 / web only | exploreCard |
| pui03 #9 | Web long press swallowed the next click | 3 and 1 / web only | exploreCard, exploreCardPress |
| pui03 #10 | No menu on a long press without a tap action | 1 / 1 | exploreCard |
| pui03 #11 | No phone test of the long press | phone only: 1 and 1 | exploreCardPress |
| pui03 #12 | A second photo fetch on the phone | phone only: 1 (broken photo), 1 (second fetch put back) | exploreCard |
| pui03 #13 | "Sold out" with Get tickets | 2 / 2 | exploreCardSoldOut |
| pui04 #1 | No 3:1 edge on the stepper | 2 / 2 (red before the change) | goodFor |
| pui04 #2 | Words on a light photo under 4.5:1 | 4 / 4 | buzzV2 |
| pui04 #3 | Buzz sheet cut "Done" off | 7 / 7 | buzzV2 |
| pui04 #4 | A wrong group size shown as another number | 1 / 1 | goodFor |
| pui04 #5 | A link with a hidden character was drawn | 1 / 1 | buzzV2 |
| pui04 #6 | Phone stepper buttons hung outside their row | phone only: 7 | goodFor |
| pui04 #7 | Missing tests (list changing while open; capital HTTPS; group size as #4; hidden characters as #5) | 1 / 1 and 1 / 1 | goodFor, buzzV2 |

No row was found wrong.

## Words for the owner

This task changed no words. Words that the earlier fixes of these rows had already put on main, in case you have not seen them:

- "Check before you go": the tag for a warning the app has no words for.
- Screen reader name of a source link: "Open source: <source>, <when>", with ", link 1" and ", link 2" when two would sound the same.

## Size

- Limit not touched. 67 pages measured, none over.
- Biggest page (a plan page): 299,753 bytes before, 299,746 after (299.8 to 299.7 KB).
- The stylesheet with these rules, compressed: 11,620 bytes before, 11,617 after.
- A few pages move by up to 0.6 KB from one run to the next in their HTML. `/explore` read 291.7 and then 292.4 on the unchanged code.

## Looked at (320 wide)

- Web card stories, light and dark, text at 100% and 200%: old and new stylesheet give pixel-identical pictures; the page stays 320 wide.
- Web stepper, the same four cases: the ring shows, the digits stay inside it.
- Phone stepper in the kit's web preview, the same four cases, with the text doubled by hand. This is not a phone.
- The phone card's code did not change.
- Every outside picture was replaced by a made-up one made on the spot; nothing outside was read.

## Tests run

Each whole run once, one after the other, nothing beside them. Scripts were started with pnpm directly (turbo cannot start them in this container).

| Run | Count lines |
| --- | --- |
| `packages/ui-web` | `Test Files  31 passed (31)`, `Tests  1408 passed (1408)` |
| `packages/ui-native` | `Test Files  34 passed (34)`, `Tests  1436 passed (1436)` |
| `apps/web` (tests and size check) | `Test Files  232 passed (232)`, `Tests  3114 passed (3114)`, `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/[id] at 299.7 KB.` |
| `apps/mobile` | `Test Files  194 passed (194)`, `Tests  3085 passed | 2 skipped (3087)` |
| Types and lint of those four | 8 of 8 exit 0 |

While working: single test files of the two kits, and the size check before and after. No red run is left unexplained.

## Done when

| Line | Result |
| --- | --- |
| Every row closed with a test, or left with its reason | 20 of 20 closed with a test; none left |
| Counts in this file | Yes, above |
| Changed words listed for the owner | None changed by this task; earlier ones listed |
| Pushed | Yes |
| No test still running | Yes |

## Known limits

- No real phone or emulator. A long press, going to the home screen within five seconds, and the ring on a phone are not proven on a device.
- At very large text two small things on the web card do not grow well: a long tag on the photo does not fit, and the initial in the friends line sits low. Both were there before, are not rows of this task and were not changed. The first hides part of a warning, so it is worth a row.
- The card tells the screen "not for me" when the page or app goes away. Whether that save reaches the server is the screen's part, which this task did not touch.
- The review's further idea under pui03 #5 (some codes sensitive without the flag) is not part of the row and is not done.
- The assigned branch's name does not follow the repository's rule 8. Please land the work without keeping the name in a merge message.

## What is left

- Landing, by the orchestrator.
- Rows not in this task, left as they are: pui03 #14 and #16 and pui04 #8 and #9 look fixed on today's code (not checked with a red run); pui03 #15 is open; pui04 #10 is about an old merge message.

## Every page, KB before and after

```
before  after  page
 242.4  242.4  /
 258.2  258.2  /activities/[id]
 297.6  297.6  /activity
 265.8  265.8  /ask
 213.5  213.5  /child-safety
 212.4  212.4  /collections/[id]
 214.0  214.0  /community-rules
 217.0  217.0  /delete-account
 215.7  215.7  /events
 261.0  261.0  /events/[id]/quiz-night
 291.7  292.3  /explore
 212.3  212.3  /get-the-app
 229.4  229.4  /map
 294.0  294.0  /me
 273.5  273.4  /me/plan
 294.9  294.9  /me/privacy
 292.2  292.2  /me/want-to-go
 262.7  262.7  /night/[id]
 272.8  272.8  /night/[id]/square-up
 289.0  289.0  /p/[id]
 213.5  213.5  /p/[id]/my-data
 287.1  287.1  /p/[id]/u/1
 223.2  223.0  /party/[id]
 217.3  217.3  /party/new
 271.1  271.1  /places/[id]/acacia-coffee-room
 297.5  297.5  /plans
 299.8  299.7  /plans/[id]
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
 273.1  273.1  /ask?q=rooftop%20for%206
 261.1  261.1  /explore (explore v3)
 256.7  256.7  /explore?screen=explore-map (explore v3)
 260.2  260.2  /explore (explore fixtures)
```
