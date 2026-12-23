# pwalk1, round 1: web, discovery, not signed in

Walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (`oracle/stack-1224a`)

Blockers: 0, Majors: 5, Minors: 20

Rows walked: 12 of 12

To walk again: 6

Local only, made-up Nairobi, 23 Dec 23:55 to 24 Dec 00:15 Nairobi time. 393 px first, then 1440 px, then dark. Slow connection on `/` and `/search`. No security or privacy fault found.

## Rows

"AGAIN" rows were walked in full. Their tasks are not in this commit. The result in brackets is what the page is today.

### Table A

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| `/map` | nobody signed in | major | M3, M4, m4 | m3, m4 |
| `/search` | nobody signed in | minor | m1 to m5 | |
| `/collections/[id]` | nobody signed in | minor | m6 | |
| `404` | nobody signed in, and signed in | right | | |
| `/cards/event/[eventId]`, `/cards/place/[placeId]`, `/cards/site` | link preview | major | M5, m7 | m5 |
| `/places/[placeId]/photos/[photoId]`, `/api/places` | picture and data addresses | minor | m8, m9 | |

### Table B

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| `/` | nobody signed in | AGAIN after pf20m, pf20l, pt4, pxanyage2 (major) | M2, m10, m11 | m2 |
| `/explore` | nobody signed in | AGAIN after pxanyage2, pt3 (minor) | m4, m12, m13, m14 | |
| `/events` | nobody signed in | AGAIN after pf20m, pt3 (minor) | m10 | |
| `/events/[eventId]/[[...slug]]` | nobody signed in; signed in for "suggest" | AGAIN after pt4, pxidec, pxvenueage, pxanyage (major) | M1, m15 to m18 | m1 |
| `/places/[placeId]/[[...slug]]` | nobody signed in | AGAIN after pt4, pxvenueage, pxanyage, pfgapm (major) | M1, m8, m18, m19 | m1 |
| `/activities/[activityId]` | nobody signed in | AGAIN after pt4 (major) | M1, m18, m20 | m1 |

Only pt3a, a part of pt3, is in this commit. "0% match" was not seen. Match percentages of 41 to 51 were, and are not counted: pf20m removes them.

## Majors

Each was repeated twice.

### M1. "Try again" does nothing on a place, event or thing-to-do page

- **Do:** open a place, an event or a thing to do while the server is down. Wait until the server is back. Tap "Try again".
- **See:** "Something went wrong" stays. Three taps sent no request at all. Only a reload of the page works.
- **Should see:** the page.
- **Where:** `apps/web/app/(consumer)/error.tsx:7`. It calls `reset()` only, which does not ask the server again. "Try again" on `/search` works.
- **Picture:** `pwalk1/m1-try-again.png`

### M2. The area buttons on Today leave out the areas where the places are

- **Do:** open `/` and look for Westlands, Kilimani or Karen.
- **See:** 12 buttons in A to Z order: Airbase, Babadogo, California, CBD, Claycity, four Dandora areas, two Eastleighs, Embakasi. In the test data only CBD of these has any place. There is no "more".
- **Should see:** the launch areas first, as Explore and Search do.
- **Where:** `apps/web/app/(consumer)/page.tsx:65` takes the first 12. `apps/api/src/modules/freshness/routes.ts` sorts by name, though `areas.priority` already puts CBD, Westlands and Parklands first. Opening Westlands by its address works and shows 14 cards.
- **Picture:** `pwalk1/m2-today-areas.png`

### M3. `/map` opened late in the evening has no map, and its way out does nothing

- **Do:** open `/map` when no listed place is open (here 23:59 and 00:05). Tap "Clear all", then "Right Now".
- **See:** no map. "Nothing matches all of that. Try fewer chips or filters", though the person chose none. Both taps give the same page again.
- **Should see:** the map, with "Nothing we know is open right now" and a way to see all places.
- **Where:** `apps/web/app/(consumer)/map/page.tsx` turns "Right Now" on for a bare address. "Clear all" links to that same bare address (`search/SearchView.tsx:129`).
- **Limits:** picking an area or "List" gets out. With places open, 38 pins showed and a pin opened its place. I found no link to the bare `/map` on the web, so people reach it by its address.
- **Picture:** `pwalk1/m3-map-empty.png`

### M4. No event is ever on the map, and the page gives a wrong reason

- **Do:** open `/map?kind=event`, or `/map?area=Westlands`.
- **See:** an empty map for events. All 48 are listed under "Not on the map (no exact spot yet)", with their venue and "9 min from the city centre".
- **Should see:** event pins. The page has code for them.
- **Where:** search results for events carry the venue, distance and travel time but no `lat` and `lng`. So `splitForMap` (`apps/web/app/(consumer)/search/model.ts:338`) puts each one off the map. All events tried have a spot in the database.
- **Picture:** `pwalk1/m4-map-events.png`

### M5. The preview of a called-off event looks as if it is on

- **Do:** share the link of a cancelled event and look at the preview.
- **See:** "Fri 25 Dec · 8pm, Karaoke battle, Mzinga Taproom Kileleshwa". The preview text ends "Tickets on the door or online." Nothing says cancelled. The picture of a second cancelled event, and of a postponed one, is the same.
- **Should see:** "Cancelled" or "Postponed" first, in the picture and the text.
- **Where:** `apps/web/app/(consumer)/cards/event/[eventId]/route.tsx`, and `generateMetadata` in `events/[eventId]/[[...slug]]/page.tsx`. Neither reads `status`.
- **Why major:** a friend who reads only the preview is misled. The page itself does say it.
- **Picture:** `pwalk1/m5-card-called-off.png`

## Minors

| No. | Page | What a person sees | What they should see | Where |
| --- | --- | --- | --- | --- |
| m1 | `/search` | An emoji, "!!!" or a word in Arabic letters gives "48+ results": the whole city, with no note | "Your words didn't match", or nothing found | search answer has no `words_not_matched` flag |
| m2 | `/search` | A very long word pushes the page 1,544 px sideways on a phone | The word breaks | `search/SearchView.tsx:27` |
| m3 | `/search` | "From KSh 0" for free events | "Free entry", as on the event page | `search/model.ts:316` |
| m4 | `/search`, `/map`, `/explore` | The list stops at 48 with no "show more" | A way to see the rest | `SearchView.tsx:104`, `explore/places-explore.tsx` |
| m5 | `/search` | "1 results"; prices in "KES" in the filter but "KSh" elsewhere | "1 result"; one way to write it | `SearchView.tsx:104`, `:166` |
| m6 | `/collections/[id]` | "All collections" lands at the top of Today, not at the collections | The collections part | `src/consumer/components/Section.tsx` never sets its `id` |
| m7 | `/cards/...` | A very long name is cut after two lines ("Rooft..."), with room left for a third | The full name, or smaller letters | `app/(guest)/_og/card.tsx:89` |
| m8 | place page | When the photo file cannot be read: a broken picture with its alt text, and the photo credit below | A drawn tile, as when there is no photo | `places/[placeId]/[[...slug]]/page.tsx:159` |
| m9 | `/api/places` | Without its settings it answers 500 and names two settings and a command. It ignores every query value. Its only user, `components/PlacesExplorer.tsx`, is on no page | A plain error, or remove the address | `app/api/places/route.ts` |
| m10 | `/`, `/events` | Between midnight and 5am "Tomorrow" means two days: at 00:01 on Thursday, Events shows Thursday and Today shows Friday. Each card has its date | One meaning | `src/consumer/lib/windows.ts` (day starts at 5am), `apps/api/src/modules/places/today.ts:154` |
| m11 | `/` | "Dandora Area Ii", "Iii", "Iv" | "II", "III", "IV" | names in `supabase/migrations/20261130101200_b08_13_b11_areas.sql` |
| m12 | `/explore` | "47 places" under "Everything in Nairobi", with 271 live places in the data. The "+" goes when a closed place is dropped from the 48 | "47+" | `explore/places-explore.tsx:82` |
| m13 | `/explore`, 1440 px | The end of the line, with the distance, is cut on the cards | The distance shows | place card |
| m14 | `/explore` | "Within 2 km" is counted from the city centre. The page does not say so and never asks where you are | "Within 2 km of the centre" | `explore/chips.ts:13` |
| m15 | event, called off | "Cancelled" comes after the name, date, price and a large picture. Below it: "Tickets on the door or online", "Check details before you buy", and an empty "Go with friends" box | Cancelled first, no buying words | event `page.tsx:92` to `:137` |
| m16 | event, called off, signed in with an open plan | "Suggest to plan" is still there. The tap answers "Karaoke battle was cancelled." | No button | event `page.tsx:105` |
| m17 | event, postponed or over several days | Postponed: "Plan this", "Ask the group" and "Get tickets" stay, and New plan fills in the old date without a word. The group does see "Postponed". Several days: "Thu 24 Dec, 3pm – 3pm" for one that ends on 26 Dec | No plan on a dead date (`plans/from-item.ts:47` already refuses one); the end date | event `page.tsx:83`, `:103`, `:133` |
| m18 | place, event, activity | Server down: the browser tab says "Place not found", "Event not found" or "Not listed" | The tab does not say it is gone | `generateMetadata` in each page |
| m19 | place, closed for good | Says so, but then "They may have changed: call ahead", "Call" and "Books by phone" | None of these | place `page.tsx` |
| m20 | activity, never checked | Nothing about checking. Search says "Not checked yet" for the same thing | "Not checked yet" | activity `page.tsx:68` |

## What was right

- **Server down:** `/`, `/explore`, `/events`, `/search`, `/map` and collections say "We can't reach our listings right now", never "nothing is on".
- **Map:** with the map pictures blocked, a plain note came after 15 seconds and the list worked. The site never asks for location, so there was nothing to refuse.
- **Cards:** an id that does not exist gives the plain Plansy card. No personal data on any card.
- **Going back:** Explore, Search and Events keep the filters. Explore has "Clear filters".
- **Unknown facts:** "We don't have checked hours yet", "Booking method not known yet", "Not checked yet". Age shows as plain "18+ only".
- **Signed out:** save works in the browser. Report, claim and take ask for sign-in. A plan keeps its place, event or thing to do through sign-up.
- **Keyboard and dark theme:** every control was reached (the place tabs share one stop). No low contrast found in dark.
- **Slow connection:** the heading showed after about 2 seconds on both pages.

## Not faults, or not proven

- Area names differ between pages for some places (90 of 271). The test data sets the area by hand and the point does not match. With areas worked out from the point, the two agree for all 271.
- The photo test used a small stand-in for the file store on this machine, not the real one.
- Two states were made with SQL: opening hours moved so places were open at midnight, and the closed, long-name, unknown-hours, photo, collection and thing-to-do records.
