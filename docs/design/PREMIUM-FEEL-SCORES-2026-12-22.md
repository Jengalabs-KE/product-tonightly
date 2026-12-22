# Premium feel: scores for every screen, web and phone

22 Dec 2026. Row PF32 of the finish plan, the part that needs no real phone. Scored on `main` at `94c1f241`. The Takes files changed while we worked, so those were read again at `0c828e98`. No code was changed.

The bar is the ten points in `plan/23-premium-feel-and-motion.md`. This file scores 78 web screens and 98 phone screens against it, counting states such as "map, empty", then lists 90 fixes for steps M2 to M9.

## The short version

- **No web page meets the whole bar.** On the phone app only the start gate and the tab bar have nothing below it, and they still need a phone. The app is calm, but it feels still and slow to answer.
- **Most taps show nothing.** On the web almost only the main buttons react to a press. On the phone, the app's own copy of the kit drops the press the kit already has.
- **Nothing drags.** Every sheet shows a grab bar, and none of them moves with the finger.
- **Pages load as a spinner, then jump.** On signed-in web pages that spinner is also broken: it shows as a thin line on an empty page.
- **The best moment breaks the rules.** "Deciding" on the phone loops, waits a forced 1.6 s and then bounces for 900 ms.
- **Haptics never fire.** The code is there, but nothing switches it on.
- **Good news:** nothing on the web moves when Reduce Motion is on, scroll is kept on the way back on the public pages we checked, and no page scrolls sideways.

### Do these first

The fixes that lift the most screens.

| Fix | Size | Lifts |
|---|---|---|
| M4-05: one line of style repairs the web page spinner | S | The first thing seen on every signed-in web page |
| M4-01 and M4-02: one press rule for the web kits | S, S | Point 2 on most web pages |
| M4-06: hold the page height, so the footer stops jumping | M | Every signed-in web page |
| M3-01, then M3-04 and M3-06: libraries, one shared press, haptics on | M, M, M | Point 2 on almost every phone screen |
| M6-01: one phone sheet that follows the finger | L | Points 3, 4 and 5 on every phone screen with a sheet |
| M9-06: the phone's shared loader keeps what is on screen | S | Most of Me, Seen, Takes and Settings |
| M8-03: calm the "Deciding" screen | S | The moment people remember |

## How we scored

**The marks**

- **pass**: meets the bar.
- **weak**: partly meets it.
- **fail**: does not meet it.
- **phone**: needs a phone. Only a real phone can settle it. It is not a pass.
- **–**: the point does not apply. For example, nothing on that screen drags.

**The web** ran on made-up data at 390 px wide, light and dark, on a slow line (150 ms, 1.6 Mbps). We looked at screenshots of the pages. The party invite, the thing-to-do page and the signed-in venue pages were seen in light only. We measured four things.

- *Press:* we pressed up to 25 tappable things per page and counted how many changed look. All is a pass. More than one in ten is weak. Less is a fail. The counts are in the last column.
- *Shift:* how far the page jumps while it loads. Above 0.1, or a spinner in the middle of the page, is a fail.
- *Way back:* on six public pages we opened a link and came back. The scroll was kept on all six.
- *Reduce Motion:* we loaded 56 pages with it on and off. With it on, nothing moved while they loaded. Signed-in, party and venue pages were read from the style files.

**The phone app** was scored from its code and tests. We also looked at a browser build of it to check loading and shifts. That build says nothing about frames, touch or haptics, so those are marked "phone".

**What we could not see**

- The venue bookings and menu pages did not load their data here, so they are scored from code.
- The web collection page only showed "not available". The web friend invite only showed "link not complete".
- The phone's "Who's in" and booked plan showed an error in the browser build. We did not find out why. They are scored from code.
- We did not test the way back on signed-in web pages. Those marks come from code.

**Three rules we used**

- Point 1 is never a pass. It is weak when a long list draws every row at once, and a fail when a drag runs on the JavaScript thread.
- On the phone, a tap that waits for the server with no change is weak or a fail on point 2, even if the button itself moves.
- Point 10 is about the web only. No web page passes it, because no page has a transition yet.

### Totals

Each cell reads pass / weak / fail / needs a phone.

| Point | Web | Phone app |
|---|---|---|
| 1. No dropped frames | 0 / 3 / 0 / 75 | 0 / 13 / 1 / 84 |
| 2. Touch answers at once | 15 / 38 / 24 / 0 | 0 / 73 / 22 / 1 |
| 3. Motion follows the finger | 0 / 1 / 9 / 5 | 0 / 2 / 34 / 8 |
| 4. Motion can be interrupted | 0 / 9 / 0 / 4 | 0 / 34 / 0 / 59 |
| 5. Springs, not timers | 0 / 12 / 0 / 0 | 0 / 10 / 0 / 24 |
| 6. Things keep their place | 48 / 29 / 0 / 0 | 0 / 30 / 3 / 55 |
| 7. No layout jumps | 35 / 12 / 31 / 0 | 40 / 21 / 37 / 0 |
| 8. Restraint | 76 / 2 / 0 / 0 | 96 / 1 / 1 / 0 |
| 9. Reduce Motion | 78 / 0 / 0 / 0 | 0 / 59 / 0 / 38 |
| 10. Same feel on web | 0 / 54 / 24 / 0 | 0 / 0 / 0 / 0 |

## Web screens

The web screens' "phone" marks need a real phone browser. Haptics are left out: iPhone browsers do not offer them.

| Screen | Where | Group | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Fixed by | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Today (home) | `/` | W2 | phone | **fail** | – | – | – | weak | weak | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 · M9: 10, 11 | 1 of 25 taps shows a press. A signed-in person's plan strip drops in late and pushes the page |
| Ask, empty and answered | `/ask` | W2 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 23 of 25 |
| Explore, places | `/explore` | W2 | weak | **fail** | – | – | – | weak | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M5: 9, 10 · M6: 11 | 1 of 25. 12,087 px page built in one go |
| Explore, made-up feed view | `/explore (fixtures)` | W2 | phone | weak | **fail** | weak | weak | weak | pass | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 10, 11 | "Why this?" sheet does not drag |
| Explore v3, home | `/explore?screen=explore` | W2 | phone | weak | – | – | – | weak | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 5 of 25 |
| Explore v3, filtered | `?screen=explore-filtered` | W2 | phone | weak | – | – | – | weak | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 10 of 16 |
| Explore v3, area | `?screen=explore-area` | W2 | phone | weak | – | – | – | weak | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 5 of 18 |
| Explore v3, map | `?screen=explore-map` | W2 | phone | weak | phone | phone | – | weak | weak | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 · M9: 10 | 4 of 23. Ready after 9 s, shift 0.019 |
| Explore v3, pin picked | `?screen=explore-map-pin` | W2 | phone | weak | phone | phone | – | weak | weak | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 · M9: 10 | 2 of 8. Shift 0.019 |
| Explore v3, empty | `?screen=explore-empty` | W2 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 3 of 10 |
| Explore v3, map empty | `?screen=explore-map-empty` | W2 | phone | weak | phone | phone | – | pass | weak | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M9: 10 | 3 of 7. Shift 0.019 |
| Explore v3, offline | `?screen=explore-offline` | W2 | phone | **fail** | – | – | – | pass | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 0 of 1 |
| Explore v3, map offline | `?screen=explore-map-offline` | W2 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 1 of 2 |
| Explore v3, error | `?screen=explore-error` | W2 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 2 of 9 |
| Explore v3, low data | `?screen=low-data` | W2 | phone | weak | – | – | – | weak | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 6 of 20 |
| Explore v3, search | `?screen=search` | W2 | phone | pass | – | – | – | weak | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 7 · M6: 11 | 10 of 10 |
| Explore v3, search empty | `?screen=search-empty` | W2 | phone | pass | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 7 | 3 of 3 |
| Explore v3, filters | `?screen=filters` | W2 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 12 of 13 |
| Explore v3, location ask | `?screen=location-consent` | W2 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 2 of 3 |
| What's on | `/events` | W2 | weak | **fail** | – | – | – | weak | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M5: 9, 10 · M6: 11 | 0 of 25. 14,160 px page |
| Event | `/events/[eventId]` | W2 | phone | weak | **fail** | weak | weak | weak | pass | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 10, 11 | 5 of 8 |
| Place | `/places/[placeId]` | W2 | phone | weak | **fail** | weak | weak | weak | weak | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 10, 11 · M9: 10 | 11 of 20. Photo has a size but pops in |
| Thing to do | `/activities/[activityId]` | W2 | phone | weak | **fail** | weak | weak | weak | pass | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 10, 11 | 4 of 5 |
| Collection | `/collections/[id]` | W2 | phone | **fail** | – | – | – | weak | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 0 of 4. Seen only as "not available"; cards read from code |
| Map | `/map` | W2 | phone | **fail** | phone | phone | – | weak | weak | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 · M9: 10 | 2 of 25. Ready after 8.7 s |
| Search, empty and with results | `/search` | W2 | weak | **fail** | – | – | – | weak | weak | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M5: 9, 10 · M6: 11 · M9: 10 | 1 and 2 of 25. Loading is one line of text |
| Trending | `/trending` | W2 | phone | **fail** | – | – | – | weak | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 0 of 12 |
| Where the data comes from | `/sources` | W2 | phone | **fail** | – | – | – | pass | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 0 of 1 |
| Get the app | `/get-the-app` | W2 | phone | pass | – | – | – | pass | weak | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 7 · M9: 9, 10 | 2 of 2. Shift 0.016 |
| Privacy at a glance | `/privacy` | W2 | phone | **fail** | – | – | – | pass | weak | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M9: 9, 10 | 0 of 1. Shift 0.016 |
| Save from a link | `/save-link` | W2 | phone | **fail** | – | – | – | pass | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 0 of 1 |
| Events on full data | `/u1/events` | W2 | phone | **fail** | – | – | – | weak | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 0 of 14 |
| Event on full data | `/u1/events/[eventId]` | W2 | phone | weak | – | – | – | weak | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 | 1 of 2, seen only as "not listed now" |
| Place on full data | `/u1/places/[placeId]` | W2 | phone | weak | – | – | – | weak | weak | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M6: 11 · M9: 10 | 3 of 8. Hero has a height but pops in |
| Place photos on full data | `/u1/places/[placeId]/photos` | W2 | phone | **fail** | – | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 · M9: 10 | 0 of 1. 6 of 6 photos have no size |
| Place sources on full data | `/u1/places/[placeId]/sources` | W2 | phone | **fail** | – | – | – | pass | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 7 | 0 of 2 |
| Site header, tabs and footer | `every consumer page` | W1 | phone | **fail** | – | – | – | pass | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4 | Header links, tabs and footer links show nothing on press |
| "Table freed" alert and its sheet | `on place pages` | W1 | phone | weak | **fail** | weak | weak | – | pass | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 3, 4 · M6: 10 |  |
| Sign in | `/sign-in` | W1 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 3, 4 | 1 of 4 |
| View as (test site only) | `/view-as` | W1 | phone | pass | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 4 | 2 of 2 |
| Not found and error pages | `not-found.tsx, error.tsx` | W1 | phone | weak | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 3, 4 | 2 of 3 |
| Plans | `/plans` | W3 | phone | **fail** | – | – | – | weak | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M6: 12 · M9: 11 | 1 of 10. Shift 0.145 |
| New plan | `/plans/new` | W3 | phone | **fail** | phone | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M9: 11 | 0 of 13 |
| Plan, gathering | `/plans/[planId]` | W3 | phone | weak | **fail** | weak | weak | weak | **fail** | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M6: 10, 12 · M9: 11 | 7 of 25 |
| Plan, voting and deciding | `/plans/[planId]` | W3 | phone | weak | **fail** | weak | weak | weak | **fail** | weak | pass | weak | M2: 1, 2, 3, 4 · M4: 1, 2, 3, 4, 5, 6, 8 · M6: 10, 12 · M7: 7 · M8: 9, 10 · M9: 11 | 5 of 25. "Deciding" always waits 1.2 s |
| Plan, locked | `/plans/[planId]` | W3 | phone | weak | **fail** | weak | weak | weak | **fail** | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M6: 10, 12 · M9: 11 | 7 of 17 |
| Plan, booked | `/plans/[planId]` | W3 | phone | weak | **fail** | weak | weak | weak | **fail** | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M6: 10, 12 · M9: 11 | 5 of 12 |
| Booking | `/plans/[planId]/booking` | W3 | phone | weak | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M9: 11 | 3 of 5 |
| Square up before the night | `/plans/[planId]/square-up` | W3 | phone | **fail** | – | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M9: 11 | 0 of 11 |
| The night | `/night/[planId]` | W3 | phone | pass | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 5, 6, 8 · M9: 11 | 18 of 18. Shift 0.238 |
| Square up | `/night/[planId]/square-up` | W3 | phone | **fail** | – | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 8 · M9: 11 | 1 of 16. Shift 0.223 |
| Me | `/me` | W4 | phone | weak | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 9 · M9: 12 | 13 of 16 |
| My plan and limits | `/me/plan` | W4 | phone | **fail** | – | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 9 · M9: 12 | 0 of 1 |
| Privacy and consents | `/me/privacy` | W4 | phone | weak | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 9 · M9: 12 | 6 of 20. Shift 0.321, the worst on the web |
| Plus | `/plus` | W4 | phone | pass | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 9 | 1 of 1 |
| Plus, upgrade | `/plus/upgrade` | W4 | phone | pass | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 9 | 1 of 1 |
| Plus, not open | `/plus/not-open` | W4 | phone | **fail** | – | – | – | pass | pass | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 9 | 0 of 1 |
| Takes feed | `/takes` | W4 | phone | weak | – | – | – | weak | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 9 · M6: 13 · M8: 11 · M9: 12 | 1 of 5. Shift 0.102. Measured before 0c828e98, then re-read |
| One Take | `/takes/[takeId]` | W4 | phone | weak | – | – | – | weak | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 9 · M6: 13 · M9: 12 | Spinner in the middle while it loads |
| Write a Take | `/takes/new` | W4 | phone | **fail** | – | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 9 · M9: 12 | 2 of 25. Shift 0.251. Measured before 0c828e98, then re-read |
| Did you go? | `/takes/did-you-go` | W4 | phone | pass | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 5, 6, 9 · M9: 12 | 2 of 2 |
| Seen | `/seen` | W4 | phone | weak | – | – | – | weak | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 2, 3, 4, 5, 6, 9 · M6: 13 · M9: 12 | 2 of 2 on the empty feed; reaction chips on a full one show nothing |
| Find friends | `/seen/find` | W4 | phone | pass | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 5, 6, 9 · M9: 12 | 3 of 3. Shift 0.028 |
| Friend invite | `/seen/invite/[token]` | W4 | phone | pass | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 5, 6, 9 · M9: 12 | Seen only as "link not complete"; rest from code |
| Guest plan, gathering and voting | `/p/[code]` | W5 | phone | pass | – | – | – | pass | weak | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 10 · M9: 13 | 5 of 5. Loading is a line of text |
| Guest plan, booked | `/p/[code]` | W5 | phone | pass | – | – | weak | pass | weak | weak | pass | weak | M2: 1, 2, 3, 4 · M4: 1, 4, 10 · M8: 9, 12 · M9: 13 | 3 of 3. The tick pops for 700 ms |
| Guest link ended | `/p/[code]` | W5 | phone | pass | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 10 | 1 of 1 |
| Guest plan, earlier version (used when the API has no guest routes) | `/p/[code]` | W5 | phone | weak | weak | – | weak | pass | **fail** | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 3, 4, 10 · M7: 7 · M8: 12, 13 · M9: 13 | From code only |
| Party invite | `/party/[code]` | W5 | phone | weak | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 3, 4, 10 · M9: 13 | 1 of 2 |
| Host a party | `/party/new` | W5 | phone | weak | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 3, 4, 5, 6, 10 · M9: 13 | 2 of 2 signed out; switches in the form show nothing |
| Your venues | `/venues` | W6 | phone | pass | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 11 · M9: 14 | 2 of 2 |
| Claim a venue | `/venues/claim/[placeId]` | W6 | phone | pass | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 11 · M9: 14 | 1 of 1 |
| Venue terms | `/venues/terms` | W6 | phone | – | – | – | – | pass | pass | pass | pass | weak | M2: 2, 3 · M4: 1, 4, 11 | Text only, nothing to tap |
| Venue listing | `/venues/[placeId]` | W6 | phone | weak | – | – | weak | pass | **fail** | pass | pass | weak | M2: 1, 2, 3 · M4: 1, 3, 4, 11 · M8: 14 · M9: 14 | 6 of 25 |
| Venue bookings | `/venues/[placeId]/bookings` | W6 | phone | **fail** | – | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 3, 4, 11 · M9: 14 | 0 of 2. Data did not load here; from code |
| Venue menu | `/venues/[placeId]/menu` | W6 | phone | weak | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 3, 4, 11 · M9: 14 | Data did not load here; from code |
| Venue Takes | `/venues/[placeId]/takes` | W6 | phone | weak | – | – | – | pass | **fail** | pass | pass | weak | M2: 2, 3 · M4: 1, 3, 4, 11 · M9: 14 | 2 of 4 |
| Venue help | `/venues/[placeId]/help` | W6 | phone | **fail** | – | – | – | pass | **fail** | pass | pass | **fail** | M2: 2, 3 · M4: 1, 3, 4, 11 · M9: 14 | 0 of 10 |

Not scored: the image and data routes, which have no screen, and two separate apps. `apps/admin` is our own staff tool. `apps/site` is the public one-page site and its legal pages; it has its own style files, a 700 ms lift on the first picture and looping typing dots, so it needs its own short pass if it is in scope.

## Phone screens

| Screen | Where | Group | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Fixed by | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Start gate | `index` | P2 | phone | – | – | – | – | – | pass | pass | – | – | nothing to fix | Sends you on at once |
| Tab bar | `(tabs)/_layout` | P2 | phone | phone | – | phone | phone | – | pass | pass | phone | – | nothing to fix | Has a press; tab scroll kept must be felt |
| Offline strip | `over every screen` | P2 | phone | – | – | – | – | – | weak | pass | phone | – | M3: 8 · M8: 2 · M9: 1 | Drops in and pushes the page |
| Error page | `ErrorBoundary` | P2 | phone | weak | – | – | – | – | pass | pass | phone | – | M3: 1, 4, 6, 11 |  |
| Not found | `+not-found` | P2 | phone | weak | – | phone | – | – | pass | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 11 |  |
| "Table freed" alert | `on place and event` | P2 | phone | weak | **fail** | weak | phone | – | pass | pass | phone | – | M3: 1, 4, 6, 11 · M6: 1 · M8: 1 |  |
| After-save tray | `over the screen` | P2 | phone | weak | – | phone | – | – | weak | pass | phone | – | M3: 1, 4, 6, 8, 11 · M8: 1, 2 · M9: 1 | Appears and goes with no exit |
| First open | `first-open` | P8 | phone | weak | – | phone | – | phone | pass | weak | weak | – | M2: 3, 4 · M3: 1, 3, 4, 6, 17 · M8: 7 | Holds 1.6 s. A tap skips it |
| Welcome | `welcome` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Phone number | `phone` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Sign in | `sign-in` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Code | `code` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Name | `name` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Taste | `taste` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Food needs | `needs` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Food consent | `food-consent` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Moved to Plansy | `moved` | P8 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 3, 4, 6, 17 |  |
| Me with no account | `me` | P8 | phone | weak | – | – | – | – | pass | pass | phone | – | M3: 1, 4, 6, 17 |  |
| Today | `tonight` | P3 | weak | weak | phone | phone | – | weak | **fail** | pass | phone | – | M3: 1, 4, 6, 8, 9, 10, 12 · M5: 1, 3 · M6: 2, 3 · M9: 1, 2 | Shift 0.512 signed out in the browser build |
| Explore | `explore` | P3 | phone | **fail** | **fail** | weak | phone | weak | weak | pass | phone | – | M3: 1, 4, 6, 8, 12 · M5: 5 · M6: 1, 2, 3 · M7: 3, 6 · M9: 1, 2 | Cards, chips and "See all" show nothing on press |
| Explore, one feed | `explore?feed=` | P3 | phone | **fail** | phone | phone | – | weak | weak | pass | phone | – | M3: 1, 4, 6, 8, 12 · M6: 2, 3 · M9: 1, 2 |  |
| Events tomorrow | `explore` | P3 | phone | **fail** | phone | phone | – | weak | weak | pass | phone | – | M3: 1, 4, 6, 8, 12 · M6: 2, 3 · M9: 1, 2 |  |
| Explore, results | `explore` | P3 | phone | **fail** | phone | phone | – | weak | weak | pass | phone | – | M3: 1, 4, 6, 8, 12 · M6: 2, 3 · M9: 1, 2 |  |
| Explore, map | `explore` | P3 | phone | **fail** | phone | phone | – | weak | weak | pass | phone | – | M3: 1, 4, 6, 8, 12 · M6: 2, 3 · M9: 1, 2 | Pins jump in size |
| Save from a link | `save-link` | P3 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 12 |  |
| Explore v3, home | `explore (v3 switch on)` | P3 | phone | **fail** | phone | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 2, 3 |  |
| Explore v3, filtered | `explore-filtered` | P3 | phone | **fail** | phone | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 2, 3 |  |
| Explore v3, area | `explore-area` | P3 | phone | **fail** | phone | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 2, 3 |  |
| Explore v3, map | `explore-map` | P3 | phone | **fail** | **fail** | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 2, 3, 5 · M7: 3 | Sheet is drawn but fixed |
| Explore v3, pin picked | `explore-map-pin` | P3 | phone | **fail** | **fail** | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 2, 3, 5 · M7: 3 | Pin size jumps |
| Explore v3, empty | `explore-empty` | P3 | phone | weak | – | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 |  |
| Explore v3, map empty | `explore-map-empty` | P3 | phone | **fail** | **fail** | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 5 · M7: 3 |  |
| Explore v3, offline | `explore-offline` | P3 | phone | **fail** | – | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 | Saved rows show nothing on press |
| Explore v3, map offline | `explore-map-offline` | P3 | phone | weak | – | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 |  |
| Explore v3, error | `explore-error` | P3 | phone | **fail** | – | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 |  |
| Explore v3, low data | `low-data` | P3 | phone | **fail** | – | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 2, 3 |  |
| Explore v3, search | `search` | P3 | phone | **fail** | – | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 12 · M6: 2, 3 |  |
| Explore v3, search empty | `search-empty` | P3 | phone | weak | – | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 |  |
| Explore v3, filters | `filters` | P3 | phone | weak | – | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 |  |
| Explore v3, location ask | `location-consent` | P3 | phone | weak | – | phone | – | phone | pass | pass | phone | – | M3: 1, 4, 6, 12 |  |
| Search, list, map and filters | `search` | P4 | weak | **fail** | **fail** | weak | phone | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 8, 9, 10, 13 · M5: 1, 6 · M6: 1, 2, 4 · M9: 1, 3 | Each letter swaps the results for a loader |
| Place, overview | `place/[placeId]` | P4 | phone | weak | **fail** | weak | phone | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 8, 13 · M6: 1, 2, 4 · M9: 1, 3 |  |
| Place, Menu tab | `place/[placeId]` | P4 | phone | weak | – | phone | – | weak | weak | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 8, 13 · M6: 2, 4 · M9: 1, 3 |  |
| Place, Takes tab | `place/[placeId]` | P4 | weak | weak | – | phone | – | weak | weak | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 8, 9, 10, 13 · M5: 1, 6 · M6: 2, 4 · M9: 1, 3 |  |
| Place, Events tab | `place/[placeId]` | P4 | phone | weak | – | phone | – | weak | weak | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 8, 13 · M6: 2, 4 · M9: 1, 3 |  |
| Event | `event/[eventId]` | P4 | phone | weak | **fail** | weak | phone | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 8, 13 · M6: 1, 2, 4 · M9: 1, 3 | Venue line fills in later and pushes the page |
| Thing to do | `thing/[activityId]` | P4 | phone | weak | **fail** | weak | phone | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 8, 13 · M6: 1, 2, 4 · M9: 1, 3 |  |
| Plans | `plans` | P5 | phone | **fail** | **fail** | weak | weak | weak | **fail** | pass | phone | – | M2: 1 · M3: 1, 4, 5, 6, 8, 9, 14 · M6: 1, 6 · M8: 4 · M9: 1, 4 | Rows show nothing on press |
| New plan | `plans, crew/[crewId]/new-plan` | P5 | weak | weak | weak | weak | weak | phone | weak | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 8, 9, 10, 14 · M5: 1, 2 · M6: 1 · M7: 2 · M8: 4 · M9: 1, 4 | Time slider runs on the JavaScript thread |
| Plan home | `plan/[planId]` | P5 | phone | weak | **fail** | weak | weak | weak | weak | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 8, 9, 14 · M6: 1, 6 · M8: 4 · M9: 1, 4 |  |
| Who's in | `plan/[planId]/members` | P5 | phone | weak | **fail** | weak | weak | phone | weak | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 8, 9, 14 · M6: 1 · M8: 4 · M9: 1, 4 |  |
| Pitch a spot | `plan/[planId]/pitch` | P5 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 5, 6, 8, 14 · M8: 4 · M9: 1, 4 | Pitches wait for the server |
| Vote, list | `plan/[planId]/vote` | P5 | weak | weak | **fail** | weak | weak | phone | weak | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 8, 9, 10, 14 · M5: 1, 2, 7 · M6: 1 · M8: 4 · M9: 1, 4 |  |
| Vote, swipe | `plan/[planId]/vote` | P5 | **fail** | weak | **fail** | weak | weak | phone | pass | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 9, 10, 14 · M5: 1, 2 · M7: 1, 4 · M8: 4 | Drag runs on the JavaScript thread and ignores speed on release |
| Deciding and the result | `plan/[planId]/result` | P5 | phone | weak | – | weak | weak | phone | weak | **fail** | weak | – | M2: 1, 3, 4 · M3: 1, 2, 4, 5, 6, 8, 9, 14 · M8: 3, 4 · M9: 1, 4 | Endless pulse, forced 1.6 s wait, 900 ms bounce |
| Booking | `plan/[planId]/booking` | P5 | phone | weak | **fail** | weak | weak | phone | **fail** | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 8, 9, 14 · M6: 1 · M8: 4 · M9: 1, 4 | "Loading…" text page |
| Booking sheet | `over place and plan` | P5 | phone | weak | **fail** | weak | phone | – | weak | pass | phone | – | M3: 1, 4, 5, 6, 8, 14 · M6: 1, 6 · M8: 4 · M9: 1, 4 |  |
| The night (directions) | `plan/[planId]/directions` | P6 | phone | weak | **fail** | weak | weak | phone | **fail** | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 8, 9, 15 · M6: 1 · M8: 5 · M9: 1, 5 | Marks wait for the server |
| Home safe | `plan/[planId]/home-safe` | P6 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 5, 6, 8, 15 · M8: 5 · M9: 1, 5 | Shift 0.337 in the browser build |
| Square up | `plan/[planId]/square-up` | P6 | phone | weak | **fail** | weak | weak | phone | **fail** | pass | weak | – | M2: 1, 3 · M3: 1, 2, 4, 5, 6, 8, 9, 15 · M6: 1 · M9: 1, 5 |  |
| Parties | `parties` | P6 | phone | **fail** | – | phone | – | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 5, 6, 8, 15 · M6: 7 · M9: 1, 5 |  |
| Party | `party/[planId]` | P6 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 5, 6, 8, 15 · M9: 1, 5 |  |
| New party | `party/new` | P6 | weak | weak | weak | weak | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 2, 4, 5, 6, 9, 10, 15 · M5: 1 · M7: 2 | Same JavaScript time slider |
| Activity | `activity` | P7 | weak | weak | **fail** | weak | phone | phone | **fail** | pass | phone | – | M3: 1, 4, 6, 7, 8, 9, 10, 16 · M5: 1, 2, 8 · M6: 1 · M7: 3, 5 · M8: 6 · M9: 1, 6, 7 |  |
| Me | `me` | P7 | phone | weak | – | phone | – | weak | pass | pass | phone | – | M3: 1, 4, 6, 7, 16 · M6: 8 · M8: 6 |  |
| Me, Your Takes | `me (view inside the tab)` | P7 | weak | weak | – | phone | – | **fail** | **fail** | pass | phone | – | M3: 1, 4, 6, 7, 8, 9, 10, 16 · M5: 1, 2, 8 · M6: 8 · M8: 6 · M9: 1, 6, 7 | View swaps in place and loses the scroll |
| Me, Want to go | `me (view inside the tab)` | P7 | weak | weak | **fail** | weak | phone | **fail** | **fail** | pass | phone | – | M3: 1, 4, 6, 7, 8, 9, 10, 16 · M5: 1, 2, 8 · M6: 1, 8 · M7: 3, 5 · M8: 6 · M9: 1, 6, 7 | Same |
| Me, Lists | `me (view inside the tab)` | P7 | weak | weak | **fail** | weak | phone | **fail** | **fail** | pass | phone | – | M3: 1, 4, 6, 7, 8, 9, 10, 16 · M5: 1, 2, 8 · M6: 1, 8 · M7: 3 · M8: 6 · M9: 1, 6, 7 | Same |
| Seen feed | `seen` | P7 | weak | weak | – | phone | – | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 9, 10, 16 · M5: 1, 2, 8 · M6: 2, 9 · M8: 6 · M9: 1, 6, 7 | Reactions wait for the server |
| One Take | `seen?view=take, plan take` | P7 | phone | weak | **fail** | weak | phone | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1 · M7: 3 · M8: 6 · M9: 1, 6, 7 | Comments and reactions wait |
| Write a Take | `seen?view=write` | P7 | phone | weak | **fail** | weak | phone | phone | weak | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1 · M7: 3, 5 · M8: 6 · M9: 1, 6, 7 |  |
| Take after a night | `plan/[planId]/take` | P7 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Did you go? | `card on Today and Activity` | P7 | phone | weak | – | – | – | – | weak | pass | phone | – | M3: 1, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Takes feed | `seen?view=takes` | P7 | weak | weak | **fail** | weak | phone | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 9, 10, 16 · M5: 1, 2, 8 · M6: 1, 2, 9 · M7: 3 · M8: 6 · M9: 1, 6, 7 | Reactions and delete wait for the server |
| All Takes for a place | `from place` | P7 | weak | weak | – | phone | – | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 9, 10, 16 · M5: 1, 2, 8 · M6: 2, 9 · M8: 6 · M9: 1, 6, 7 |  |
| A person | `seen?view=user` | P7 | phone | weak | **fail** | weak | phone | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1, 2, 9 · M7: 3 · M8: 6 · M9: 1, 6, 7 |  |
| Crews | `seen?view=crews` | P7 | phone | weak | **fail** | weak | phone | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1, 9 · M7: 3 · M8: 6 · M9: 1, 6, 7 | Sheet opens on a spinner, then grows |
| People you follow | `seen?view=people` | P7 | phone | weak | – | phone | – | weak | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 9 · M8: 6 · M9: 1, 6, 7 | A follow swaps the list for a spinner |
| Find friends | `seen?view=find` | P7 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Invite friends | `seen?view=invite` | P7 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Plus | `plus` | P7 | phone | **fail** | **fail** | weak | phone | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1 · M7: 3 · M8: 6 · M9: 1, 6, 7 |  |
| Settings | `settings` | P7 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 16 · M8: 6 |  |
| Settings, name and profile | `settings?page=account` | P7 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Settings, interests | `settings?page=interests` | P7 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Settings, notifications | `settings?page=notifications` | P7 | phone | **fail** | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 | Every switch waits and locks the rest |
| Settings, language | `settings?page=language` | P7 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 16 · M8: 6 |  |
| Settings, privacy | `settings?page=privacy` | P7 | phone | **fail** | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Settings, permissions | `settings?page=permissions` | P7 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 16 · M8: 6 |  |
| Settings, food and food consent | `settings?page=food, food-on` | P7 | phone | weak | **fail** | weak | phone | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1 · M7: 3 · M8: 6 · M9: 1, 6, 7 |  |
| Settings, your data and delete | `settings?page=data, delete` | P7 | phone | weak | **fail** | weak | phone | phone | weak | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1 · M7: 3 · M8: 6 · M9: 1, 6, 7 |  |
| Settings, blocked people | `settings?page=blocked` | P7 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 |  |
| Settings, devices | `settings?page=sessions` | P7 | phone | weak | – | phone | – | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M8: 6 · M9: 1, 6, 7 | Shift 0.163 in the browser build |
| Settings, appearance | `settings?page=appearance` | P7 | phone | weak | – | phone | – | phone | pass | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 16 · M8: 6 | Switch thumb jumps |
| Settings, consents | `settings?page=consents` | P7 | phone | **fail** | **fail** | weak | phone | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 4, 6, 7, 8, 16 · M6: 1 · M7: 3 · M8: 6 · M9: 1, 6, 7 | List becomes a spinner after every change |
| Ask | `ask` | P8 | phone | weak | **fail** | weak | phone | phone | **fail** | pass | weak | – | M2: 3 · M3: 1, 2, 3, 4, 6, 8, 17 · M6: 1 · M8: 8 · M9: 1, 8 | Turns appear with no motion; the header swaps |
| Tilly anywhere | `over any screen` | P8 | phone | weak | **fail** | weak | phone | phone | weak | pass | phone | – | M3: 1, 4, 6, 8, 17 · M6: 1 · M9: 1, 8 |  |
| Poster sheet | `over Ask` | P8 | phone | weak | **fail** | weak | phone | phone | weak | pass | phone | – | M3: 1, 4, 6, 8, 17 · M6: 1 · M9: 1, 8 |  |
| Voice sheet | `over Ask` | P8 | phone | weak | **fail** | weak | phone | phone | pass | pass | phone | – | M3: 1, 4, 6, 17 · M6: 1 |  |

Not scored: the kit gallery at `(dev)/kit`. It sends people to Today in a real build. "Loading" states are scored under point 7 of their own screen.

## Work list, M2 to M9

90 items: 48 small, 40 medium, 2 large.

- **S**: one small change, easy to check.
- **M**: several files, or one new kit part.
- **L**: new behaviour that must be tuned on a real phone.

Numbers after a file are line numbers on `0c828e98`. "(new)" means the file does not exist yet.

### M2: motion rules

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M2-01 | T | S | `brand/tokens.json`<br>`packages/tokens/src/tokens.css` 113 | Two springs exist (`gentle`, `pop`). There is no `snappy` or `smooth`. `slow` and `celebrate` are the same 240 ms as `base`. | Add `snappy` and `smooth` springs, give `slow` and `celebrate` their own values (at most 350 ms), and add a `linear()` curve per spring for the web. Run the token build. |
| M2-02 | T | S | `brand/tokens.json`<br>`packages/ui-web/src/styles/tokens.css` | The older web styles read `--duration-*` and `--ease-*`; the newer ones read `--motion-*`. Two names for one thing drift apart. | Keep `--motion-*`. Point the old names at the new ones. |
| M2-03 | T | S | `packages/ui-native/src/v2/motion.ts` 24<br>`packages/ui-web/src/v2/motion.ts` | Each kit has its own motion table and its own way to ask about Reduce Motion. | Both tables read the same tokens. Export one `useReducedMotion` from each with the same rule: moves become a 150 ms fade. |
| M2-04 | T | M | `design/MOTION.md` | The file does not exist, so each screen picks its own motion. | Write it: which motion for which job, with do and don't. Name the haptic for each tap. |

### M3: phone foundation

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M3-01 | P2 | M | `apps/mobile/package.json`<br>`packages/ui-native/package.json`<br>`pnpm-lock.yaml`<br>`apps/mobile/src/shell/RootLayout.tsx` 68 | Reanimated, Gesture Handler, FlashList, `expo-haptics` and `expo-image` are not installed. `HapticsProvider` is written but mounted nowhere, so no tap ever buzzes. | Install all five in one change (this group alone touches the lock file). Mount the gesture root and `HapticsProvider` in `RootLayout`. Needs a new app build. |
| M3-02 | P2 | S | `apps/mobile/src/shell/RootLayout.tsx` 116 | The page push ignores the app's own Reduce Motion switch: `Stack` gets no `animation`. | Pass `animation: reduceMotion ? "fade" : "default"`. |
| M3-03 | P8 | S | `apps/mobile/src/features/onboarding/Layout.tsx` 9 | Onboarding always slides from the right, even with Reduce Motion on. | Use `fade` when Reduce Motion is on. |
| M3-04 | P1 | M | `packages/ui-native/src/v2/press.tsx (new)`<br>`packages/ui-native/src/v2/base.tsx` 97<br>`packages/ui-native/src/v2/controls.tsx` 66<br>`packages/ui-native/src/v2/kit3.tsx` 123<br>`packages/ui-native/src/v2/cards.tsx` 26<br>`packages/ui-native/src/v2/structure.tsx` 34 | The kit has a good press (`usePress`) but only some parts use it. | Make one shared `Pressable`: 0.97 scale on the `snappy` spring, slight dim, optional haptic. Use it for every kit part that can be tapped. |
| M3-05 | P1 | M | `packages/ui-native/src/components/Button.tsx` 33<br>`packages/ui-native/src/components/Chip.tsx` 19<br>`packages/ui-native/src/components/Tabs.tsx` 42<br>`packages/ui-native/src/components/Cards.tsx` | Plan, night and party screens still use the first kit. Its chips, cards and segments show nothing on press. | Move them onto the shared `Pressable`. Slide the segment thumb with a spring. |
| M3-06 | P2 | M | `apps/mobile/src/ui/index.tsx` 59, 84, 98, 122, 196, 315, 335 | The app wraps the kit and loses its press on the way. Button jumps to 0.97. Icon button, chip, segments, switch, search field and "See all" show nothing. Thumbs jump. | Use the shared `Pressable` in all seven. Spring the thumbs. Light haptic on switch and segment. |
| M3-07 | P7 | M | `apps/mobile/src/features/me/kit.tsx` 89<br>`apps/mobile/src/features/me/ui.tsx` | Me, Seen, Takes and Settings use a third kit with the same gaps. | Same change as `ui/index.tsx`, or drop this copy and use the app kit. |
| M3-08 | P1 | M | `packages/ui-native/src/v2/base.tsx` 208 | Photos use the plain image. They pop in over a flat box. | Switch `Photo` to `expo-image` with a blurred or coloured placeholder and a 180 ms fade. |
| M3-09 | P1 | M | `packages/ui-native/src/v2/playParts.tsx` 83<br>`packages/ui-native/src/v2/structure.tsx` 189<br>`packages/ui-native/src/components/Huddle.tsx` 25 | Kit motion uses the old `Animated` API. | Move it to Reanimated, one part at a time, same look. |
| M3-10 | P2 | S | `apps/mobile/src/shell/Screen.tsx` 99 | The header fade uses the old `Animated` API. | Move it to Reanimated. |
| M3-11 | P2 | S | `apps/mobile/src/shell/ErrorBoundary.tsx`<br>`apps/mobile/src/shell/NotFound.tsx`<br>`apps/mobile/src/features/suggest/afterSave/AfterSaveTray.tsx`<br>`apps/mobile/src/features/alerts/FreedAlert.tsx` 134 | Taps on these jump or show nothing. | Use the shared `Pressable`. |
| M3-12 | P3 | M | `apps/mobile/src/features/explore/components/ItemCard.tsx` 185, 211, 229<br>`apps/mobile/src/features/explore/components/AreaMap.tsx` 121<br>`apps/mobile/src/features/explore/v3/parts.tsx` 53, 71, 105, 120<br>`apps/mobile/src/features/explore/v3/screens.tsx` 165<br>`apps/mobile/src/features/explore/saveLink/SaveLinkScreen.tsx`<br>`apps/mobile/src/features/tonight/today/TodayRowsView.tsx` | Cards, saved rows, map pins and removable chips show nothing on press. A picked pin jumps in size. | Use the shared `Pressable`. Spring the pin size. |
| M3-13 | P4 | S | `apps/mobile/src/features/search/SearchScreen.tsx` 213<br>`apps/mobile/src/features/event/EventScreen.tsx` 199<br>`apps/mobile/src/features/place/PlaceScreen.tsx` 258, 291, 333<br>`apps/mobile/src/features/place/MenuTab.tsx`<br>`apps/mobile/src/features/place/ReviewsTab.tsx`<br>`apps/mobile/src/features/thing/ThingScreen.tsx` | Thing rows, ratings, "Report" and the safe-menu link show nothing on press. | Use the shared `Pressable`. |
| M3-14 | P5 | M | `apps/mobile/src/features/plan/screens/Plans.tsx` 26<br>`apps/mobile/src/features/plan/screens/NewPlan.tsx` 238, 254, 262<br>`apps/mobile/src/features/plan/screens/Members.tsx` 240<br>`apps/mobile/src/features/plan/ui/parts.tsx`<br>`apps/mobile/src/features/plan/screens/PlanHome.tsx`<br>`apps/mobile/src/features/plan/screens/Pitch.tsx`<br>`apps/mobile/src/features/plan/screens/Vote.tsx`<br>`apps/mobile/src/features/plan/screens/Booking.tsx`<br>`apps/mobile/src/features/plan/booking/PlanForm.tsx`<br>`apps/mobile/src/features/plan/screens/Result.tsx` | Plan rows, crew row, occasion tiles and friend rows show nothing on press. | Use the shared `Pressable`. |
| M3-15 | P6 | S | `apps/mobile/src/features/night/ui/parts.tsx` 86, 123<br>`apps/mobile/src/features/night/screens/SquareUp.tsx` 470<br>`apps/mobile/src/features/party/screens/NewParty.tsx` 64, 111<br>`apps/mobile/src/features/party/screens/Parties.tsx` 46 | Action tiles, stars, square-up rows, party tiles and party rows show nothing on press. | Use the shared `Pressable`. |
| M3-16 | P7 | M | `apps/mobile/src/features/activity/index.tsx` 185<br>`apps/mobile/src/features/me/Profile.tsx` 89, 169<br>`apps/mobile/src/features/seen/Feed.tsx` 80, 83<br>`apps/mobile/src/features/takes/TakeBlock.tsx` 73, 122, 140<br>`apps/mobile/src/features/takes/inputs.tsx` 78<br>`apps/mobile/src/features/plus/index.tsx` 119 | Author names, Take cards, visit rows, stars, dots and Plus choices show nothing on press. | Use the shared `Pressable`. Selection haptic on stars and dots. |
| M3-17 | P8 | S | `apps/mobile/src/features/onboarding/parts.tsx` 17, 64, 86, 100<br>`apps/mobile/src/features/onboarding/NoAccountMe.tsx`<br>`apps/mobile/src/features/onboarding/screens/FirstOpen.tsx` 21<br>`apps/mobile/src/features/ask/AskScreen.tsx` 230, 285<br>`apps/mobile/src/features/ask/components/OptionCard.tsx` | "Skip", the question pill and the poster link show nothing. Choice tiles change with no motion. | Use the shared `Pressable`. Selection haptic on tiles. |

### M4: web foundation

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M4-01 | W1 | S | `packages/ui-web/src/styles/kit.css` 137, 182, 232, 239, 354 | Only `.tn-btn` answers a press. Chips, cards, tabs, segments and switches do not. This is the main reason so many pages fail point 2. | One shared `:active` rule: 0.97 scale and slight dim in `--motion-duration-press`. Dim only under Reduce Motion. |
| M4-02 | W1 | S | `packages/ui-web/src/v2/v2.css` 67, 493, 506, 619 | In the newer kit, round buttons, chips, segments and link rows have no press. | Add them to the same rule. |
| M4-03 | W1 | S | `apps/web/src/consumer/consumer.css` 37<br>`apps/web/src/consumer/components/Nav.tsx`<br>`apps/web/src/consumer/components/links.tsx` 19 | Header links and footer links show nothing. On a slow line every link shows nothing at all for 0.7 to 1.2 s, until the next page answers. | Add the press. Use Next's link status in `links.tsx` to dim the tapped link while it waits. |
| M4-04 | W1 | M | `apps/web/next.config.ts`<br>`apps/web/app/layout.tsx`<br>`apps/web/app/globals.css` | Pages swap with no transition. In-page jumps are instant. | Turn on view transitions in Next 16 (check its docs for the current flag) with a 150 ms cross-fade, none under Reduce Motion. Add `scroll-behavior: smooth` for people who allow motion. |
| M4-05 | W1 | S | `packages/ui-web/src/styles/kit.css` 83 | The page spinner is broken. `.tn-spinner` has no `display`, so on signed-in pages it draws as a 4 by 24 px line, not a ring. See picture 1. (Guest, venue and night pages put it in a flex row, so it is a ring there.) | Add `display: inline-block`. One line. Do it first. |
| M4-06 | W1 | M | `apps/web/src/consumer/consumer.css` 5<br>`apps/web/src/consumer/session/RequireSignIn.tsx` 36<br>`packages/ui-web/src/v2/structure.tsx` 192 | Every signed-in page starts as that line on an empty page with the footer high up. The footer then jumps down. This is most of the 0.10 to 0.25 shifts. | Give `.c-main` a minimum height of one screen. Show a page skeleton instead of the spinner. Add card, row and page skeletons to the kit. |
| M4-07 | W2 | M | `apps/web/app/(consumer)/trending/TrendingView.tsx` 87<br>`apps/web/app/(consumer)/u1/EventsDataView.tsx` 68<br>`apps/web/app/(consumer)/u1/PlaceDataView.tsx` 140<br>`apps/web/app/(consumer)/sources/SourcesView.tsx`<br>`apps/web/app/(consumer)/privacy/page.tsx`<br>`apps/web/app/(consumer)/collections/[id]/page.tsx`<br>`apps/web/app/(consumer)/explore/v3/ExploreScreens.tsx`<br>`apps/web/src/consumer/components/cards.tsx`<br>`apps/web/src/consumer/components/TodayRows.tsx` 25<br>`apps/web/app/(consumer)/events/page.tsx`<br>`apps/web/app/(consumer)/save-link/SaveLink.tsx` | Many rows and cards are plain links with no kit class, so the shared press cannot reach them. Some make only the name tappable, not the row. | Use the kit's card or row class. Make the whole row the link. |
| M4-08 | W3 | S | `apps/web/src/consumer/plan/plan.css` 242<br>`apps/web/src/consumer/plan/PlansList.tsx` 52<br>`apps/web/src/consumer/plan/NewPlan.tsx`<br>`apps/web/src/consumer/plan/kit.tsx`<br>`apps/web/src/consumer/plan/SquareUp.tsx`<br>`apps/web/app/(consumer)/night/_night/night.css`<br>`apps/web/app/(consumer)/night/_night/SquareUpView.tsx` | Plan rows, occasion tiles, friend chips and square-up rows show nothing on press. | Add the shared press rule to the plan and night classes. |
| M4-09 | W4 | S | `apps/web/src/consumer/me/Me.tsx`<br>`apps/web/src/consumer/me/Privacy.tsx`<br>`apps/web/src/consumer/me/NoAccountMe.tsx`<br>`apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx`<br>`apps/web/app/(consumer)/takes/_components/Composer.tsx`<br>`apps/web/app/(consumer)/takes/_components/TakesFeed.tsx`<br>`apps/web/app/(consumer)/_lib/QuickReactions.tsx`<br>`apps/web/src/consumer/plus/Plus.tsx` | Stars, vibe chips, privacy rows, reaction chips and the Plus back link show nothing on press. | Use kit row and chip classes so the shared press reaches them. |
| M4-10 | W5 | S | `apps/web/app/(guest)/_styles/guest-v2.css` 148, 151<br>`apps/web/app/(guest)/_styles/guest.css` 208 | Guest pages hand-write a 100 ms curve. | Use the shared press token and curve. Add the press to chips and switches. |
| M4-11 | W6 | S | `apps/web/app/(venue)/_styles/venue.css` 91<br>`apps/web/app/(venue)/_components/Shell.tsx` 22<br>`apps/web/app/(venue)/_components/ui.tsx` | Venue tabs, help rows and form rows show nothing on press. | Add the shared press rule to the venue classes. |

### M5: lists and scrolling

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M5-01 | P1 | M | `packages/ui-native/src/v2/list.tsx (new)` | There is no recycling list in the kit. | Wrap FlashList v2 once, for long lists and for sideways rows, with memoised rows. |
| M5-02 | P2 | M | `apps/mobile/src/shell/Screen.tsx` 81 | `Screen` puts everything in one `ScrollView`, so lists inside it cannot recycle. | Let `Screen` take a list as its scroller and keep the shrinking header. |
| M5-03 | P3 | M | `apps/mobile/src/features/tonight/TonightScreen.tsx` 65<br>`apps/mobile/src/features/tonight/today/TodayRowsView.tsx` 39 | Today draws up to ten rows at once in one `ScrollView`. | Make the rows a list. Use the sideways list inside each row. |
| M5-04 | P3 | M | `apps/mobile/src/features/explore/FeedScreen.tsx` 192<br>`apps/mobile/src/features/explore/TomorrowScreen.tsx` 38<br>`apps/mobile/src/features/explore/components/Parts.tsx` 30<br>`apps/mobile/src/features/explore/ExploreScreen.tsx` 169 | Feeds use the plain list. Only a phone can say if they drop frames, but the plan asks for FlashList everywhere. | Swap in the kit list. |
| M5-05 | P3 | S | `apps/mobile/src/features/explore/hub/refresh.tsx` 7 | Pull to refresh is the stock spinner. | Draw one calm indicator that follows the pull. Every screen that uses this hook gets it. |
| M5-06 | P4 | M | `apps/mobile/src/features/search/SearchScreen.tsx` 130, 190<br>`apps/mobile/src/features/place/ReviewsTab.tsx` 243 | Search draws every result in a `ScrollView`. The Takes tab draws every Take. | Use the kit list for both. |
| M5-07 | P5 | S | `apps/mobile/src/features/plan/screens/Vote.tsx` 174 | The vote list draws every pitch at once. | Use the kit list. |
| M5-08 | P7 | M | `apps/mobile/src/features/activity/index.tsx` 182<br>`apps/mobile/src/features/seen/Feed.tsx` 120<br>`apps/mobile/src/features/takes/Feed.tsx` 170<br>`apps/mobile/src/features/takes/PlaceTakes.tsx` 83<br>`apps/mobile/src/features/me/Profile.tsx` 166, 236 | Six long lists are mapped inside a `ScrollView`. Activity and Takes load more with a button. | Use the kit list. Load the next page near the end. |
| M5-09 | W1 | S | `apps/web/src/consumer/consumer.css` | What's on is 14,160 px tall, Explore 12,087 and search results 7,190, all laid out at once. | Add one class with `content-visibility: auto` and a size hint for below-the-fold sections. |
| M5-10 | W2 | S | `apps/web/app/(consumer)/events/page.tsx`<br>`apps/web/app/(consumer)/explore/places-explore.tsx`<br>`apps/web/app/(consumer)/search/SearchView.tsx` | Same three pages. | Put the new class on each day group, section and result block. |

### M6: screen changes

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M6-01 | P1 | L | `packages/ui-native/src/v2/structure.tsx` 184<br>`packages/ui-native/src/components/Sheet.tsx` 19 | Both sheets show a grab bar but do not drag. No snap points, no way to catch one mid-move, no closing motion. The older one is a timed slide. | One sheet on Gesture Handler and Reanimated: follows the finger, snaps, closes at the finger's speed. Keep both names so screens need no change. |
| M6-02 | P2 | M | `apps/mobile/src/shell/RootLayout.tsx` 116<br>`apps/mobile/src/shell/TabsLayout.tsx`<br>`apps/mobile/app/place/[placeId].tsx`<br>`apps/mobile/app/event/[eventId].tsx`<br>`apps/mobile/app/thing/[activityId].tsx` | A card opens its page with a plain push. Nothing links the two. | Set up the shared-photo move for place, event and thing. Fade on Android if it looks broken there. Check on a phone that each tab keeps its scroll. |
| M6-03 | P3 | M | `apps/mobile/src/features/explore/components/ItemCard.tsx` 185<br>`apps/mobile/src/features/tonight/today/TodayRowsView.tsx`<br>`apps/mobile/src/features/explore/v3/parts.tsx` 53 | Card photos have no shared tag. | Tag each card photo with the place or event id. |
| M6-04 | P4 | M | `apps/mobile/src/features/place/PlaceScreen.tsx` 217<br>`apps/mobile/src/features/event/EventScreen.tsx` 127<br>`apps/mobile/src/features/thing/ThingScreen.tsx` 57 | The page photo has no shared tag. The page waits on a loader before any photo shows. Tabs swap with no motion. | Tag the photo and draw it at once from the card's data. Fade between tabs in 150 ms and keep the tab bar still. |
| M6-05 | P3 | S | `apps/mobile/src/features/explore/v3/screens.tsx` 106 | Explore v3 has its own fixed sheet. | Use the kit sheet. |
| M6-06 | P5 | M | `apps/mobile/src/features/plan/screens/Plans.tsx` 111<br>`apps/mobile/src/features/plan/screens/PlanHome.tsx`<br>`apps/mobile/src/features/plan/screens/Members.tsx`<br>`apps/mobile/src/features/plan/screens/Vote.tsx`<br>`apps/mobile/src/features/plan/screens/Booking.tsx`<br>`apps/mobile/src/features/plan/booking/Sheet.tsx` 61 | Moving between plan states swaps whole blocks. The plan row does not grow into the plan. | Fade and settle a block when it changes. Share the plan title between row and page. |
| M6-07 | P6 | S | `apps/mobile/src/features/party/screens/Parties.tsx` 46<br>`apps/mobile/src/features/party/screens/Party.tsx` | Same for a party row. | Share the party title between row and page. |
| M6-08 | P7 | M | `apps/mobile/src/features/me/Profile.tsx` 158, 219<br>`apps/mobile/src/features/me/index.tsx` | Your Takes, Want to go and Lists replace Me inside the tab. Going back starts at the top. There is no back swipe. | Open them as pushed pages, so the phone keeps Me where it was. |
| M6-09 | P7 | S | `apps/mobile/src/features/me/People.tsx` 113<br>`apps/mobile/src/features/takes/TakeBlock.tsx` 86<br>`apps/mobile/src/features/seen/Feed.tsx` 83 | People rows and Take cards open with a plain push. | Share the avatar or the Take photo between row and page. |
| M6-10 | W1 | M | `packages/ui-web/src/v2/structure.tsx` 130<br>`packages/ui-web/src/v2/v2.css` 138<br>`packages/ui-web/src/components/Sheet.tsx` 18<br>`packages/ui-web/src/styles/kit.css` 217<br>`apps/web/src/consumer/components/PlaceActions.tsx` 133<br>`apps/web/src/consumer/components/FreedAlert.tsx` 128 | Web sheets show a grab bar but do not drag. They slide in on a timer and vanish on close. | Drag to close with pointer events, a spring curve in, and a closing move. Same feel as the phone. |
| M6-11 | W2 | M | `apps/web/src/consumer/components/cards.tsx`<br>`apps/web/src/consumer/components/TodayRows.tsx`<br>`apps/web/src/consumer/components/CollectionRows.tsx`<br>`apps/web/app/(consumer)/explore/ExploreCard.tsx` 34<br>`apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx`<br>`apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx`<br>`apps/web/app/(consumer)/activities/[activityId]/page.tsx`<br>`apps/web/app/(consumer)/explore/v3/ExploreScreens.tsx`<br>`apps/web/app/(consumer)/u1/EventsDataView.tsx` 68<br>`apps/web/app/(consumer)/u1/PlaceDataView.tsx` 69<br>`apps/web/app/(consumer)/trending/TrendingView.tsx` 87 | A card does not grow into its page. Scroll is kept on the way back (checked on six pages). | Give the card and the page heading the same `view-transition-name`, only for the tapped card. |
| M6-12 | W3 | S | `apps/web/src/consumer/plan/PlansList.tsx` 75<br>`apps/web/src/consumer/plan/PlanHome.tsx` 85 | Going back loads the page again from an empty state, so the place can be lost (from code; not measured signed in). | Keep the last answer in memory and show it at once while it refreshes. Clear it on sign-out. |
| M6-13 | W4 | S | `apps/web/app/(consumer)/takes/_components/TakesFeed.tsx` 96<br>`apps/web/app/(consumer)/takes/[takeId]/page.tsx` 43<br>`apps/web/app/(consumer)/seen/_components/SeenPages.tsx` 132 | Same for Takes and Seen. | Same fix. |

### M7: gestures

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M7-01 | P1 | L | `packages/ui-native/src/components/Huddle.tsx` 101, 116 | The swipe card follows the finger on the JavaScript thread. On release it always takes 240 ms and ignores speed. A voted card does not fly off. | Rebuild on Gesture Handler: tilt, throw at the finger's speed, catch mid-move, haptic when it passes the line. |
| M7-02 | P1 | M | `packages/ui-native/src/components/TimeRangeSlider.tsx` | The time slider also runs on the JavaScript thread. | Rebuild on Gesture Handler. Selection haptic at each step. |
| M7-03 | P1 | M | `packages/ui-native/src/v2/swipeRow.tsx (new)`<br>`packages/ui-native/src/v2/pressMenu.tsx (new)` | Rows have no swipe actions and no long-press menu. | Build both once in the kit, with a haptic when they arm. |
| M7-04 | P5 | M | `apps/mobile/src/features/plan/screens/Vote.tsx` 152 | Only one card shows, so the deck feels like a form. | Show the next card behind. Give a clear moment when everyone picks the same place. |
| M7-05 | P7 | M | `apps/mobile/src/features/activity/index.tsx` 185<br>`apps/mobile/src/features/me/Profile.tsx` 236<br>`apps/mobile/src/features/takes/inputs.tsx` 46 | Mark read and remove from saved need extra taps. Stars take taps only. | Add swipe actions to Activity and saved rows. Let a finger slide across the stars. |
| M7-06 | P3 | S | `apps/mobile/src/features/explore/components/ItemCard.tsx` | Holding a card does nothing. | Add the kit's long-press menu: save, share, not for me. |
| M7-07 | W1 | S | `packages/ui-web/src/components/Huddle.tsx` 108 | The web swipe card follows the finger, but on release always takes 240 ms. | Release at the finger's speed. Let a new touch catch it. |

### M8: small moments

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M8-01 | P1 | S | `packages/ui-native/src/v2/controls.tsx` 355<br>`packages/ui-native/src/v2/playParts.tsx` 83 | Toasts appear and vanish. Numbers change with a jump. | Slide the toast in and out with a spring. Roll counts up with the kit's `useRoll`. |
| M8-02 | P2 | S | `apps/mobile/src/shell/OfflineBanner.tsx`<br>`apps/mobile/src/features/suggest/afterSave/AfterSaveTray.tsx`<br>`apps/mobile/src/shell/ErrorBoundary.tsx`<br>`apps/mobile/src/shell/NotFound.tsx` | The offline strip drops in and pushes the page. The tray goes with no exit. Error pages pop. | Overlay the strip or grow its height with a spring. Give the tray an exit. Fade the error pages in. |
| M8-03 | P5 | S | `apps/mobile/src/features/plan/screens/Result.tsx` 35, 42, 90, 102 | The best moment in the app breaks the rule on restraint: an endless pulse, a forced 1.6 s wait and a 900 ms bounce from 120 px. | Show the result as soon as it is known. One `smooth` spring of about 24 px, one success haptic, no loop. |
| M8-04 | P5 | M | `apps/mobile/src/features/plan/screens/Vote.tsx`<br>`apps/mobile/src/features/plan/screens/Pitch.tsx`<br>`apps/mobile/src/features/plan/screens/PlanHome.tsx` 307<br>`apps/mobile/src/features/plan/screens/Members.tsx` 118<br>`apps/mobile/src/features/plan/screens/Booking.tsx` | Pitch, undo, time answer and approve all wait for the server. "You're booked." just appears. | Show the result of the tap at once and put it back if the server refuses. One short settle and a haptic for pitch added and booking confirmed. |
| M8-05 | P6 | S | `apps/mobile/src/features/night/screens/Night.tsx` 297, 304<br>`apps/mobile/src/features/night/screens/HomeSafe.tsx` | "I'm here" and the other marks wait for the server. | Tick at once with a success haptic, and undo if it fails. Not for home safe: there show "sending" until the server has it, so nobody thinks friends were told when they were not. |
| M8-06 | P7 | M | `apps/mobile/src/features/takes/TakeView.tsx` 70<br>`apps/mobile/src/features/takes/Feed.tsx` 98<br>`apps/mobile/src/features/takes/PlaceTakes.tsx` 62<br>`apps/mobile/src/features/seen/Feed.tsx` 55<br>`apps/mobile/src/features/me/People.tsx` 52<br>`apps/mobile/src/features/me/Profile.tsx` 210<br>`apps/mobile/src/features/activity/index.tsx` 139<br>`apps/mobile/src/features/settings/Notifications.tsx` 63<br>`apps/mobile/src/features/settings/ConsentsPage.tsx` 92<br>`apps/mobile/src/features/settings/Privacy.tsx` | Reactions, comment votes, follows, unsave, mark all read and settings switches wait for the server. In Notifications one change locks every switch. | Change the screen first, then send. Put it back with a clear line if it fails. For consents, show the new state as "saving" until the server says yes: a consent must not look given before it is recorded. |
| M8-07 | P8 | S | `apps/mobile/src/features/onboarding/screens/FirstOpen.tsx` 10 | First open holds for 1.6 s on every new install. | Go on as soon as the app is ready, at most 600 ms, with one fade. |
| M8-08 | P8 | S | `apps/mobile/src/features/ask/AskScreen.tsx` 271<br>`apps/mobile/src/features/ask/components/TurnView.tsx` | New turns snap in. The header swaps between two shapes. | Fade and rise each new turn by 8 px. Cross-fade the header at a fixed height. |
| M8-09 | W1 | S | `apps/web/src/consumer/consumer.css` 172 | `.c-moon-rise` is a 900 ms bounce that nothing uses now. | Delete it. |
| M8-10 | W3 | S | `apps/web/src/consumer/plan/Decided.tsx` 59 | Locking a plan always shows "Deciding" for at least 1.2 s, even when the answer is already in. | Move on as soon as the answer is in. One short settle. |
| M8-11 | W4 | S | `apps/web/app/(consumer)/takes/_components/TakesFeed.tsx`<br>`apps/web/app/(consumer)/takes/_lib/feed.ts` | A reaction on a Takes card shows nothing until the server answers. Place names on your own Takes fill in late. | Show the reaction at once and put it back if it fails, as `QuickReactions.tsx` already does. Hold the line for the place name. |
| M8-12 | W5 | S | `apps/web/app/(guest)/_styles/guest-v2.css` 232<br>`apps/web/app/(guest)/_styles/guest.css` 208 | The booked tick pops for 700 ms with a bounce. The earlier page has a bouncing moon. | One spring of about 300 ms with little or no bounce. |
| M8-13 | W5 | S | `apps/web/app/(guest)/_components/guest/GuestApp.tsx` 50<br>`apps/web/app/(guest)/_components/guest/Parts.tsx` 85 | A guest's vote greys out every button until the server answers. | Mark the pick at once. Put it back if it fails. |
| M8-14 | W6 | S | `apps/web/app/(venue)/_styles/venue.css` 147 | The "listing complete" bar animates its width on a timer. | Animate a scale with the shared curve, or do not animate it. |

### M9: loading and images

| ID | Group | Size | Files | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| M9-01 | P1 | S | `packages/ui-native/src/v2/base.tsx` 278<br>`packages/ui-native/src/v2/structure.tsx` 275 | The kit has one generic loading row. | Add skeletons for a card row, a list row, a place page and a form. |
| M9-02 | P3 | M | `apps/mobile/src/features/tonight/today/TodayRowsView.tsx` 21<br>`apps/mobile/src/features/tonight/TonightScreen.tsx` 143<br>`apps/mobile/src/features/tonight/TillyPicks.tsx`<br>`apps/mobile/src/features/explore/ExploreScreen.tsx` 252, 304<br>`apps/mobile/src/features/explore/FeedScreen.tsx` 177<br>`apps/mobile/src/features/explore/TomorrowScreen.tsx` 62<br>`apps/mobile/src/features/explore/components/TrendingNow.tsx` 56 | Today shows two grey cards, then many rows land (shift 0.512). Explore uses one generic loader for every shape. | Hold one row-shaped skeleton per row the server will send. Load the next row's photos early. |
| M9-03 | P4 | M | `apps/mobile/src/features/search/SearchScreen.tsx` 180<br>`apps/mobile/src/features/place/PlaceScreen.tsx` 93, 388<br>`apps/mobile/src/features/place/MenuTab.tsx`<br>`apps/mobile/src/features/place/ReviewsTab.tsx`<br>`apps/mobile/src/features/event/EventScreen.tsx` 81<br>`apps/mobile/src/features/thing/ThingScreen.tsx` | Place, event and thing show one loader for the whole page. In search each letter clears the results. The event's venue line lands late. | Page-shaped skeletons. In search keep the old results, dimmed, until new ones arrive. Save the space for the venue line. |
| M9-04 | P5 | M | `apps/mobile/src/features/plan/screens/Plans.tsx` 111<br>`apps/mobile/src/features/plan/screens/Booking.tsx` 66<br>`apps/mobile/src/features/plan/screens/Members.tsx` 237<br>`apps/mobile/src/features/plan/screens/Pitch.tsx` 142<br>`apps/mobile/src/features/plan/screens/PlanHome.tsx` 291<br>`apps/mobile/src/features/plan/ui/parts.tsx` 209<br>`apps/mobile/src/features/plan/screens/NewPlan.tsx`<br>`apps/mobile/src/features/plan/screens/Vote.tsx`<br>`apps/mobile/src/features/plan/booking/PlanForm.tsx` | Spinners and "Loading…", "Looking…" and "Searching…" text. Then blocks push each other down. | Use the skeletons. Keep a fixed place for notices and for each card. |
| M9-05 | P6 | S | `apps/mobile/src/features/night/ui/parts.tsx` 64<br>`apps/mobile/src/features/night/screens/SquareUp.tsx` 71, 119<br>`apps/mobile/src/features/night/screens/HomeSafe.tsx`<br>`apps/mobile/src/features/night/ui/Album.tsx` 87<br>`apps/mobile/src/features/party/screens/Parties.tsx` 38<br>`apps/mobile/src/features/party/screens/Party.tsx` 47 | Spinner in the middle of the page. Home safe loads its settings late (shift 0.337). | Use the skeletons. Hold the space for the settings block. Fade album photos in. |
| M9-06 | P7 | S | `apps/mobile/src/features/me/data/load.ts` 26 | The shared loader throws away what is on screen when the key changes or a reload starts. That is why a new segment, a follow or a consent turns the list into a spinner. | On a reload of the same thing, keep the old rows until the new ones land. On a new key, the file is right that old data must not show under it: remember each key's own last answer instead, and clear all of it on sign-out. |
| M9-07 | P7 | M | `apps/mobile/src/features/me/ui.tsx` 89<br>`apps/mobile/src/features/takes/Composer.tsx` 391, 525<br>`apps/mobile/src/features/takes/TakeView.tsx` 151<br>`apps/mobile/src/features/takes/PlanTake.tsx` 54<br>`apps/mobile/src/features/takes/DidYouGo.tsx`<br>`apps/mobile/src/features/takes/TakeBlock.tsx` 86<br>`apps/mobile/src/features/settings/Account.tsx` 34<br>`apps/mobile/src/features/settings/Data.tsx`<br>`apps/mobile/src/features/activity/index.tsx` 174<br>`apps/mobile/src/features/plus/index.tsx` 180<br>`apps/mobile/src/features/seen/FindFriends.tsx` 87<br>`apps/mobile/src/features/seen/Invite.tsx` 58 | `Loading` is a bare spinner, used in 16 files. Take photos pop in. | Turn `Loading` into a row skeleton in one place, then give the Take page and the form their own shape. Use the kit `Photo` in Takes. |
| M9-08 | P8 | S | `apps/mobile/src/features/ask/components/TurnView.tsx` 30, 44<br>`apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx` 264<br>`apps/mobile/src/features/ask/anywhere/shared/LinkCard.tsx` 89<br>`apps/mobile/src/features/ask/anywhere/shared/PosterCard.tsx` 103<br>`apps/mobile/src/features/ask/poster/PosterSheet.tsx` 134 | A spinner, then the answer pushes in. | Hold an option-card skeleton where the answer will land. |
| M9-09 | W1 | S | `apps/web/app/layout.tsx` 15 | Get the app and Privacy shift by 0.016. The late font swap is the likely cause; not proven. | Find the line that moves. If it is the font, set a size-matched fallback. |
| M9-10 | W2 | M | `apps/web/app/(consumer)/search/loading.tsx`<br>`apps/web/app/(consumer)/map/loading.tsx`<br>`apps/web/src/consumer/components/ExploreMapLoader.tsx` 8<br>`apps/web/app/(consumer)/explore/v3/ExploreScreens.tsx`<br>`apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx` 155<br>`apps/web/app/(consumer)/u1/PlaceDataView.tsx` 70, 194 | Search loads as one line of text. The map takes about 9 s to settle over an empty box. Photos pop in. Photos on the full-data page have no size. | A results skeleton. A still map drawing under the live map. Width and height on every photo, and a short fade. |
| M9-11 | W3 | M | `apps/web/src/consumer/plan/MyPlansStrip.tsx` 28<br>`apps/web/src/consumer/plan/PlansList.tsx` 75<br>`apps/web/src/consumer/plan/PlanHome.tsx` 85<br>`apps/web/src/consumer/plan/NewPlan.tsx`<br>`apps/web/src/consumer/plan/SelfBooking.tsx` 82<br>`apps/web/src/consumer/plan/SquareUp.tsx` 41<br>`apps/web/app/(consumer)/night/_night/parts.tsx` 20<br>`apps/web/app/(consumer)/night/_night/NightPage.tsx` 99<br>`apps/web/app/(consumer)/night/_night/SquareUpPage.tsx` | The plan strip on Today lands late and pushes the page. Plans shifts 0.145, the night 0.238, square up 0.223. | Hold the strip's space for signed-in people. Shape each skeleton like its page. |
| M9-12 | W4 | M | `apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx`<br>`apps/web/app/(consumer)/me/privacy/_parts/PrivacyConsents.tsx`<br>`apps/web/app/(consumer)/takes/_components/Composer.tsx` 332<br>`apps/web/app/(consumer)/takes/_components/TakesFeed.tsx` 97<br>`apps/web/app/(consumer)/takes/_components/DidYouGo.tsx` 87<br>`apps/web/app/(consumer)/takes/[takeId]/loading.tsx` 4<br>`apps/web/app/(consumer)/seen/_components/SeenPages.tsx` 55<br>`apps/web/app/(consumer)/me/plan/page.tsx`<br>`apps/web/src/consumer/me/Me.tsx` | Privacy shifts 0.321, write a Take 0.251, Takes 0.102. Seen and one Take show a spinner in the middle. | Shape each skeleton like its page and hold the height of late blocks. |
| M9-13 | W5 | S | `apps/web/app/(guest)/p/[code]/loading.tsx`<br>`apps/web/app/(guest)/_components/plan/PlanApp.tsx` 20<br>`apps/web/app/(guest)/_components/plan/PlanHome.tsx` 205<br>`apps/web/app/(guest)/_components/party/PartyApp.tsx` 127<br>`apps/web/app/(guest)/party/_components/GuestParty.tsx` 141<br>`apps/web/app/(guest)/party/_components/NewParty.tsx` | Guests wait on a line of text or a still ring. This is the first thing a new person sees. | A plan-card skeleton for all of them. |
| M9-14 | W6 | S | `apps/web/app/(venue)/_components/ui.tsx` 28<br>`apps/web/app/(venue)/_components/menu/MenuPage.tsx` 253<br>`apps/web/app/(venue)/_components/claim/ClaimFlow.tsx` 372 | Every venue page loads as a small still ring on an empty page. | Turn the shared `Loading` into a form skeleton in one place. |

## Who can work at the same time

15 groups. Each file belongs to one group only. If you need a change in a file you do not own, ask that group.

| Group | What | Files it alone may change | Items, in order |
|---|---|---|---|
| T | Tokens and motion rules | `brand/tokens.json`, `packages/tokens/`, `design/MOTION.md`, `packages/ui-native/src/tokens/`, `packages/ui-native/src/v2/motion.ts`, `packages/ui-web/src/tokens/`, `packages/ui-web/src/v2/motion.ts`, `packages/ui-web/src/v2/tokens.css`, `packages/ui-web/src/styles/tokens.css` | M2-01 (S), M2-02 (S), M2-03 (S), M2-04 (M) |
| P1 | Phone kit | `packages/ui-native/src/` (except the token and motion files that T owns) | M3-04 (M), M3-05 (M), M3-08 (M), M3-09 (M), M5-01 (M), M6-01 (L), M7-01 (L), M7-02 (M), M7-03 (M), M8-01 (S), M9-01 (S) |
| P2 | Phone app shell | `apps/mobile/package.json`, `apps/mobile/app.json`, `apps/mobile/app/`, `apps/mobile/src/shell/`, `apps/mobile/src/ui/`, `apps/mobile/src/features/alerts/`, `apps/mobile/src/features/suggest/`, `packages/ui-native/package.json`, `pnpm-lock.yaml` | M3-01 (M), M3-02 (S), M3-06 (M), M3-10 (S), M3-11 (S), M5-02 (M), M6-02 (M), M8-02 (S) |
| P3 | Phone Today and Explore | `apps/mobile/src/features/tonight/`, `apps/mobile/src/features/explore/` | M3-12 (M), M5-03 (M), M5-04 (M), M5-05 (S), M6-03 (M), M6-05 (S), M7-06 (S), M9-02 (M) |
| P4 | Phone search, place, event, thing | `apps/mobile/src/features/search/`, `apps/mobile/src/features/place/`, `apps/mobile/src/features/event/`, `apps/mobile/src/features/thing/` | M3-13 (S), M5-06 (M), M6-04 (M), M9-03 (M) |
| P5 | Phone plans | `apps/mobile/src/features/plan/` | M3-14 (M), M5-07 (S), M6-06 (M), M7-04 (M), M8-03 (S), M8-04 (M), M9-04 (M) |
| P6 | Phone night and party | `apps/mobile/src/features/night/`, `apps/mobile/src/features/party/` | M3-15 (S), M6-07 (S), M8-05 (S), M9-05 (S) |
| P7 | Phone Me, Seen, Takes, Activity, Settings, Plus | `apps/mobile/src/features/me/`, `apps/mobile/src/features/seen/`, `apps/mobile/src/features/takes/`, `apps/mobile/src/features/activity/`, `apps/mobile/src/features/settings/`, `apps/mobile/src/features/plus/` | M3-07 (M), M3-16 (M), M5-08 (M), M6-08 (M), M6-09 (S), M7-05 (M), M8-06 (M), M9-06 (S), M9-07 (M) |
| P8 | Phone Ask and onboarding | `apps/mobile/src/features/ask/`, `apps/mobile/src/features/onboarding/` | M3-03 (S), M3-17 (S), M8-07 (S), M8-08 (S), M9-08 (S) |
| W1 | Web kit, shell and session | `packages/ui-web/src/`, `apps/web/next.config.ts`, `apps/web/app/layout.tsx`, `apps/web/app/globals.css`, `apps/web/app/not-found.tsx`, `apps/web/app/(consumer)/layout.tsx`, `apps/web/app/(consumer)/error.tsx`, `apps/web/app/(consumer)/not-found.tsx`, `apps/web/app/(consumer)/sign-in/`, `apps/web/app/(consumer)/view-as/`, `apps/web/src/consumer/consumer.css`, `apps/web/src/consumer/lib/`, `apps/web/src/consumer/session/`, `apps/web/src/consumer/viewas/`, `apps/web/src/consumer/components/Nav.tsx`, `apps/web/src/consumer/components/links.tsx`, `apps/web/src/consumer/components/ListPhoto.tsx`, `apps/web/src/consumer/components/Section.tsx`, `apps/web/src/consumer/components/Tabs.tsx`, `apps/web/src/consumer/components/Logo.tsx`, `apps/web/src/consumer/components/LowDataSwitch.tsx`, `apps/web/src/consumer/components/FreedAlert.tsx`, `apps/web/src/consumer/components/PlaceActions.tsx` (except the token and motion files that T owns) | M4-01 (S), M4-02 (S), M4-03 (S), M4-04 (M), M4-05 (S), M4-06 (M), M5-09 (S), M6-10 (M), M7-07 (S), M8-09 (S), M9-09 (S) |
| W2 | Web Today, Ask, Explore and place pages | `apps/web/app/(consumer)/page.tsx`, `apps/web/app/(consumer)/ask/`, `apps/web/app/(consumer)/explore/`, `apps/web/app/(consumer)/events/`, `apps/web/app/(consumer)/places/`, `apps/web/app/(consumer)/activities/`, `apps/web/app/(consumer)/collections/`, `apps/web/app/(consumer)/map/`, `apps/web/app/(consumer)/search/`, `apps/web/app/(consumer)/trending/`, `apps/web/app/(consumer)/sources/`, `apps/web/app/(consumer)/privacy/`, `apps/web/app/(consumer)/get-the-app/`, `apps/web/app/(consumer)/save-link/`, `apps/web/app/(consumer)/u1/`, `apps/web/app/(consumer)/_lib/Vibes.tsx`, `apps/web/app/(consumer)/_lib/u1/`, `apps/web/src/consumer/components/AskForm.tsx`, `apps/web/src/consumer/components/CollectionRows.tsx`, `apps/web/src/consumer/components/ExploreMap.tsx`, `apps/web/src/consumer/components/ExploreMapLoader.tsx`, `apps/web/src/consumer/components/TillyShortcut.tsx`, `apps/web/src/consumer/components/TodayRows.tsx`, `apps/web/src/consumer/components/cards.tsx` | M4-07 (M), M5-10 (S), M6-11 (M), M9-10 (M) |
| W3 | Web plans and the night | `apps/web/app/(consumer)/plans/`, `apps/web/app/(consumer)/night/`, `apps/web/src/consumer/plan/` | M4-08 (S), M6-12 (S), M8-10 (S), M9-11 (M) |
| W4 | Web Me, Takes, Seen, Plus | `apps/web/app/(consumer)/me/`, `apps/web/app/(consumer)/takes/`, `apps/web/app/(consumer)/seen/`, `apps/web/app/(consumer)/plus/`, `apps/web/app/(consumer)/_lib/QuickReactions.tsx`, `apps/web/app/(consumer)/_lib/TakesPanel.tsx`, `apps/web/app/(consumer)/_lib/takes.ts`, `apps/web/src/consumer/me/`, `apps/web/src/consumer/plus/` | M4-09 (S), M6-13 (S), M8-11 (S), M9-12 (M) |
| W5 | Guest links and parties | `apps/web/app/(guest)/` | M4-10 (S), M8-12 (S), M8-13 (S), M9-13 (S) |
| W6 | Venue pages | `apps/web/app/(venue)/` | M4-11 (S), M8-14 (S), M9-14 (S) |

**Order**

1. T does M2 first. Everyone reads its tokens.
2. P1 and P2 then do M3, and W1 does M4. M3-01 must land before any other phone item, because it changes the lock file.
3. After that all other groups can work side by side, each from its first item to its last.
4. In each later step, P1, P2 and W1 land their part first. The screen groups use it.

New `loading.tsx` files go in the route's own folder, so they belong to that route's group. Each group also owns the tests next to its files. A kit change can break snapshots in screen folders. P1, P2 and W1 land first, so they refresh those. M6-08 may need a new route file: ask P2 for it. Three share-image routes in `apps/web/app/(consumer)/cards/` have no screen and no owner.

## What a real phone must settle

For the second half of PF32, on a mid-range Android and an iPhone, in release builds.

1. **Frames.** Scroll Today, Explore, one feed, Search, Seen, Takes and Activity fast for 10 seconds each. Drag the vote card and the time slider. Pan both maps.
2. **Touch.** Is there an answer within 100 ms on tabs, cards and buttons? After M3, is each haptic light and in the right place?
3. **The way back.** Does the edge swipe follow the finger, and can it be stopped halfway? Does each tab keep its scroll?
4. **Sheets.** Does the kit sheet's spring feel right? Can a tap land while it is still moving?
5. **Reduce Motion.** Turn on the phone's own setting, then the app's own switch, and walk every tab and one pushed page.
6. **Web on a phone.** Repeat 1 to 3 in Safari and Chrome on Today, What's on, Explore, the map and a guest link.

## Also found

These are outside the ten points. No work item covers them.

- **Unreadable buttons on Today (web, light).** The area and day choices under the dark banner are white text on almost white. Dark mode is fine. See picture 2. The cause is `apps/web/src/consumer/consumer.css:87`: the colours were made for the dark banner, and `apps/web/app/(consumer)/page.tsx:63` and `apps/web/src/consumer/components/TodayRows.tsx:59` use the same class below it. The fix is small. It is worth doing now.
- **Explore v3 on the web has text and panels against the screen edge**: the map card on its home page, the map pages, the location ask, the notices and the "open now" line.
- **`/trending` and `/sources` are fixed at build time.** Switching the full-data flag later does not change them until the next build.
- **`ListPhoto.tsx` is not used by any page.**
- **`plan/23` is a little out of date.** The phone does follow Reduce Motion now, apart from page pushes. The kit does have two springs. Its `Animated` code mostly runs off the JavaScript thread already; the vote card and the time slider do not.

## Pictures

1. The page spinner on `/plans` while the page loads. It should be a ring.

   ![Plans page while loading: a thin line where the spinner should be](premium-feel-2026-12-22/web-page-spinner.png)

2. The area choices on Today in light mode.

   ![Today in light mode: white area names on a near-white page](premium-feel-2026-12-22/web-today-chips.png)
