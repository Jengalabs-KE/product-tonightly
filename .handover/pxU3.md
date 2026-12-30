# pxU3: web pages Today, Explore, search, map, place, event

Status: finished
Ran as: opus, effort medium. Branch `claude/product-tonightly-web-3xuugc`. Nothing merged, no pull request.

## What changed, for the person using it

- **Today.** The first event card is whole on the first phone screen (it starts at 364 of 852; before, 845). One row of days, with the areas behind "All Nairobi". Each row keeps to the chosen day, an event shows once, one clock style, "Sold out" once. Empty rows are not drawn.
- **Map.** It starts at 173 (before, 480). Dots that would touch are one circle with a number; a tap on it zooms in. A tap on a dot shows a card with the name, the facts and "Open". Works by finger, mouse and keyboard; Escape goes back to the dot. The same places are in a list for a screen reader.
- **Explore and search.** Two rows of controls: the search field with Filters inside, then one row of chips. Twelve places, then "Show more". No empty Trending block.
- **Place.** One tag by the name. One grey line at the end of the overview says who claimed the page, when it was checked and its source. One picture, or none on a wide screen. "Write a take" is in the Takes tab.
- **Event.** The date is plain text. The check date and the source are one line at the end.
- **All pages.** No small capitals and no letter spacing in the shared styles. An error names what did not load and what is safe. "Sign in" in the bar is tinted, so it does not compete with the page's own action.

## Screen, mark, reason, what was done

The goal of 4 of 5 is for the next design review to mark. This table says what was done for each reason.

| Screen | Mark | Reason in the report | Done |
| --- | --- | --- | --- |
| Today | Calm 2 | 17 chips in 8 rows before the first card (F1) | Two rows: examples, then days; 88 areas behind one button |
| Today | Action 3 | Ask, Sign in and chips before what is on | "Sign in" tinted; one filled button on the phone, "Ask Tilly". On the Mac the bar's "Ask" is filled too: not in this piece |
| Today | Space 2 | First card at 845 of 852 (F1) | Starts at 364, whole at 617 |
| Today | Type 3 | Small capitals, spaced letters (F21) | Gone from both shared style sheets, held by a test |
| Today | Words 3 | "18:30" and "6:30pm" on one card (F7) | One clock. Server side: OPEN-ITEMS pxU3 #1, #2 |
| Today | States 2 | Five or six empty rows (F6) | Not drawn; the words of the report when all are empty. OPEN-ITEMS #3 |
| Explore, search | Calm 2 | Three chip rows, note, switch, empty block (F9) | One chip row; note moved under the list; List/Map is one button; no empty block |
| Explore, search | Action 3 | Blue Search button and two blue chips | No filled button on the page; chosen chips are tinted |
| Explore, search | Space 3 | First place below the first screen (F9) | First place starts at 279 |
| Explore, search | Type 3 | 11 point text, small capitals (F21, F22) | Smallest is 12, measured |
| Explore, search | Move 3 | Page jumped by 0.15 (F9) | 0 on the phone, 0.0004 on the Mac, one load each |
| Explore, search | Words 3 | "Source not recorded", "Found" (F8) | Left out |
| Explore, search | States 3 | Empty Trending block (F9) | Not drawn; if it did not load, one quiet line |
| Map | Calm 2 | 48 dots on each other (F3) | 9 marks on the phone, 19 on the Mac, never closer than 44 |
| Map | Action 2 | A dot can hardly be chosen (F3) | 44 to tap, picked first, then "Open" |
| Map | Space 2 | Starts at 480 (F3) | Starts at 173 |
| Map | Words 3 | Note about hours hard to follow (F3) | "Open now by the hours we hold, near the city centre. Call ahead for big groups." |
| Place | Calm 3 | Four tags, three drawings (F8, F10) | One tag, one picture |
| Place | Words 3 | "Not claimed" beside "Verified" (F8) | One line of what is known. OPEN-ITEMS #5 |
| Event | Type 3 | Date in purple small capitals (F21) | Plain, sentence case |

## Changed words, for the owner

| Where | Before | Now |
| --- | --- | --- |
| Any page that failed | Something went wrong / our listings can't be reached | We couldn't load Today (or the map, this place...). Your plans and saved places are safe. Try again |
| Shared error in the kit, also on plan pages | the older general words | We couldn't load this page. That didn't work on our side. Your votes and plans are safe. |
| Today, one row failed | Some rows didn't load. (and again on the row) | Events didn't load. What you see is from 5:40pm. Try again |
| Today, all empty | one line for each row | Quiet around here right now. Try another area or ask Tilly. |
| Today on the phone | Places and events across Nairobi. Decide with your crew, no app needed. | Shown on the Mac only |
| Map and Right Now | Open by the hours we hold, within about 30 minutes of the city centre. No live space info yet: call ahead for big groups. | Open now by the hours we hold, near the city centre. Call ahead for big groups. |
| Search cards | Source not recorded | left out |
| Explore, Trending | No events are trending yet. When people here start saving... We never fill this with made-up picks. | not drawn |
| Explore, 48 shown | nothing | These are the first 48. Pick an area or a kind of place to see others. |
| Place, tags | Not claimed, Verified, Found | left out. "Unconfirmed" stays |
| Place, end of overview | Sources: ... | Claimed by the venue · Checked 2 Nov 2026 · Source: ... |
| Place, picture | Illustrations stand in until the venue adds photos. / fill the rest. | left out; "Photo: name" stays |
| Place, claim | Is this your venue? Claim this page | Run this place? Claim it |
| Place, not known | Booking method not known yet / No contact details yet. | left out |
| Event, tags | Verified, Found, and the age as a tag | left out; the age is in the facts |

Kept as they were: "Unconfirmed", "Call ahead", "Not checked yet", "Check details before you buy", "We never guess allergens", "Plansy never charges you", "Tickets are sold by the organiser, not Plansy", the made-up venue label and every photo credit.

## Tests

Run once each at the end, with all servers stopped.

```
@tonightly/web     Test Files  257 passed (257)   Tests  3370 passed (3370)
                   First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 299.1 KB.
@tonightly/ui-web  Test Files  31 passed (31)     Tests  1408 passed (1408)
types and lint     web: clean   ui-web: clean
```

- **New tests:** `map-groups`, `explore-map`, `today-day`, `look-rules` (in `src/consumer/test/`), `explore/find`, and a part of `pwalk1-pages`.
- **Red without the change:** ten test files were run with the older source put back: 28 failed, 58 passed. Not red there: `map-groups` and the day rules in `today-day`, which test new helper files that stayed in place, and a few checks of what must stay.
- **Older tests that asked for the old look, changed:** `today`, `today-states`, `places-explore` (saved pages), `chips`, `trending`, `search`, `pwalk1`, `pwalk1-pages`, `events`, `u1-pu1b` (saved page), the plan view "plans-failed", and in the kit `a11y`, `controls`, `snapshots`. The words are in the table above.
- **Weaker in one point:** the empty Trending state no longer has a sentence to test, because it is not drawn.
- **Not run:** the browser specs in `src/consumer/e2e/`. Two of them have the new words.

## Seen in a running build

Made-up city, before and after, 320, 393 and 1440 wide, light and dark: `.handover/pxU3/` (57 pictures, the largest 143 KB; left is before, right is after). No page scrolls sideways and no page had a script error.

- **Tap size, letters, contrast:** measured on 7 pages at 393 and 1440, light and dark. Nothing under 12. Under 44: the map's credit links (OPEN-ITEMS #8) and the "Ask" field in the bar on the Mac (42, not in this piece). Text over pictures can not be measured this way.
- **Keyboard:** 22 steps on Today, Explore and the map, each with a visible ring. Filters open with Enter and shut with Escape.
- **Letters at twice the size:** the title, the field and the buttons take a row each; no word is cut in two.
- **Without scripts:** search and "Show more" on Explore work.
- **Pages of others:** plan, plans list, night, guest, Me and sign-in keep their layout. The letters of the tab bar are a little bolder, the bar's "Sign in" is tinted, and the plan page is 28 longer on the phone.

## Done when

1. F1 and F3: closed.
2. F6 and F7: closed on the website; the server's part is in OPEN-ITEMS pxU3 #1 to #4.
3. F8, F9, F10: closed on the web; one rest in #5.
4. Ask page and the bar's "Ask" field: their files are untouched. Its cards show the shared letter style.
5. F19, F20, F21, F22: closed on these pages; one rest in #8.
6. Table, pictures and counts: above. Pushed. No test or server runs any more.

## Known limits

- No page has a new loading shape on Today, Explore, a place or an event: a loading page there would make a missing place answer 200 and not 404.
- The code of a plan that is read out loud keeps its spaced letters: it is a code, not a style of text.
- `/activity` is at 299.1 of 300 KB, so the next change to shared styles can push it over.

## What is left

The OPEN-ITEMS rows pxU3 #1 to #8, and the next design review.
