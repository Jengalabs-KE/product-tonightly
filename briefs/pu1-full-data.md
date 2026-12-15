# Plansy pu1: the app on the full data (row U1). Build brief

- **Date:** Tue 15 Dec 2026
- **Task ID:** D2
- **Files read (all from PACK-plansy.md, plus one from PACK-common.md):**
  - `plansy/prototype-v3-data/README.md`
  - `plansy/prototype-v3-data/screens-data.js`
  - `plansy/prototype-v3-data/screens-tiers.js` (only to check the Me and Low data links; its B2 screens belong to pb2b)
  - `plansy/prototype-v3/README.md`
  - `plansy/prototype-v3/kit.js` and `plansy/prototype-v3/screens-today.js` (only to check overlap with pb3)
  - `plansy/DECISIONS.md` (rows 46 to 52, and 40)
  - `plansy/code-file-list.txt`
  - the Plansy repo rules file at the repo root (data, privacy and testing rules)
  - `common/HANDOVER-SOBHAG-TO-JENGA-SEAT-2026-12-15.md` sections 1 to 4 (to check what pb1, pb3 and the source switch-on look like on 15 Dec)
  - `TASKS.md` (the D1 entry, for pb3b's scope)
- **Web sources:** none used.

## Summary

1. pu1 builds the U1 screens from the prototype v3 full-data board: Today on real data, the trending feed, the place page, place sources, events, the sources screen, low data, and every empty, stale, error, offline and source-off state.
2. pb3 (Today, on main) already has the Today layout; pb3b (Explore) owns the nine Explore and map screens. pu1 adds the data, counts, credits and states on top and does not rebuild them.
3. The core of pu1 is one shared set of rules: "checked" dates, stale limits, rounded-down counts, source credits and paused sources. Every screen uses the same rules.
4. pu1 depends on the data pipeline that decision 52 switched on. The 15 Dec hand-over still lists the switch-on as pending, so pu1 must work from fixtures first and treat a paused source as a normal state.
5. Size: about 9.5 agent-days (low 7, high 13.5). The recommendation is to split it into pu1a (Today, trending, sources) and pu1b (place, events, low data).

---

## 1. What pu1 is, and where it sits

- **Decision 48 (13 Dec):** prototype v3 is the reference for the screen builds. The order is pb1 (UI kit) and pb2 (sign-up) first, then pb2b, pb3, pb4, pb6, pb7 and pu1. pb5 is last.
- **The design reference for pu1** is the full-data board: `design/prototype-v3-data/` (screens in `screens-data.js`, row U1). It uses the same kit as prototype v3.
- **Build after:** pb1 lands (the kit), and pb3b lands (Explore). Both are not on main yet as of the 15 Dec hand-over: pb1 is "built, needs a test run, then land"; pb3b is "not started". pu1 should start only when pb1 is on main. It can start before pb3b, but then see section 3.3.
- **Web and phone.** The board draws the phone only. The web screens follow the web layout that pb3 used for Today (check `apps/web/app/(consumer)/page.tsx`). No new web design round is part of pu1 (see Question 7).
- **Everything shown is made up** in the prototype: places, events, counts, prices. Fixtures in code must stay made up too. Use the prototype's names (Mlima Rooftop, Sauti Lounge, Stage Nine Bar, Kona Late, Moto Choma Garden, Chai na Chapo, Leaf Garden; events Benga Thursday, Sundowner set, Night market, Gengetone night). No real people, no real phone numbers, no real handles.

## 2. Rules that apply to every pu1 screen

These come from the board's "Choices made" and from decisions 46, 47 and 52. Build them once, as shared helpers, and use them everywhere.

| Rule | Exact behaviour | Where it comes from |
| --- | --- | --- |
| Checked date | Every place shows "Checked 8 Dec" (day and short month) by its open status. Events show "Checked today 4pm". Trends show "Updated 20 min ago". | README, "Checked dates everywhere" |
| Stale limits | Place stale if last checked over 7 days ago. Events stale if the daily event run did not finish today. Trends stale if the last run is over 2 hours old (one missed hourly run is not yet stale). Stale shows in amber (warning tone, clock icon). | README choices; open question 4 |
| No open claim when stale | A stale place says "Usually open till midnight", never "Open till midnight". | README choices; `place-stale` |
| No open claim when offline | Saved rows show "Saved at 5:12pm · checked 8 Dec" and no open status. | `explore-offline` |
| Rounded-down counts | Counts show as "120+ posts", "240+ places", "1,200+ ratings". Never an exact social count. The exact rounding rule is not written down (see Question 4). | README choices |
| Counts, never posters | Trend rows show the count and the source names. Never a poster's name, handle or photo. Photos of people from social posts are never shown. | Decision 46; README; `trending` foot line |
| Photo credit | Every photo has a credit line under it: "Photo: the venue's own site". A place with no photo shows the drawn art with the tag "Drawn art, no photo yet". | README choices; `place-bare` |
| Paused source | A paused source shows "Paused" on `sources`. Nothing from it shows as live. A block either drops it and says so (`trending-empty`, `events-source-off`) or says the whole block is paused (`today-paused`). | README choices |
| Missing fact | A field no source gives says so: "No source has it yet" with a dash. Missing blocks are left out on the place page. | `place-sources`, `place-bare` |
| No review text | Show the rating number, its count and its source only. Do not show review text. (Decision 47 keeps own review text off; `private.source_review_text_on` is the check to read, see 6.4.) | Decisions 24, 47 |
| Time zone | All event days and times are in Nairobi time. Asks and dates use Africa/Nairobi. | `events`, `event` |
| Failed load | Plain words, a Try again button, and nothing made up in its place. The rest of the screen keeps working. | All error screens |

## 3. What pb3 and pb3b already cover

### 3.1 pb3 (Today, on main at `88c262d2`)

pb3 built Today from prototype v3 row 3.1 (`today`, `today-2` to `today-4`, `today-empty`, `today-loading`, `today-offline` and others). That is a richer Today than the U1 board draws. Check the exact screens pb3 built on main before starting; the hand-over only says "the Today screen on web and phone (2 majors fixed)".

What this means for pu1:

- **Do not rebuild the Today layout or remove pb3's rows.** The U1 `today` shows only four rows (Tonight near you, Trending in Nairobi, What's on, New this week) because it is a data board, not a new layout.
- **pu1 adds to pb3's Today:** real counts and sources on the trending row, "Updated 20 min ago", What's on for the next 14 days, the sources line at the foot, and the four states `today-stale`, `today-paused`, `today-error`, `today-empty`.
- **Overlap to resolve:**
  - pb3's `today-loading` (a failed row) and U1's `today-error` do similar jobs. If pb3 already shows a per-row failure with Try again, pu1 adds only the banner with the time of what is shown ("What you see is from 5:40pm").
  - pb3's `today-empty` (v3: Trending says so plainly, our picks fill the space) and U1's `today-empty` (rows with no items hidden, one card pointing to a busier area) differ. See Question 3.
  - pb3's `today-offline` already covers Today offline (lists from the last visit with their time). U1 says Today offline "works like `explore-offline`". Keep pb3's behaviour and make sure it uses the shared "no open status when offline" rule.

### 3.2 pb3b (Explore, D1 scope)

From the D1 entry in TASKS.md, pb3b owns these U1 screens. **pu1 does not build them:**

`explore`, `explore-area`, `explore-map`, `explore-map-pin`, `explore-empty`, `explore-map-empty`, `explore-offline`, `explore-map-offline`, `explore-error`.

### 3.3 Shared parts between pb3b and pu1

Both builds need the "checked" tag, the stale rules and rounded counts (pb3b shows "Checked 8 Dec" on map pins and area lists).

- **Default:** whichever build lands first owns the shared helpers in section 2. If pb3b lands first, pu1 reuses its helpers and fills any gaps. If pu1 starts first, pu1 writes them and pb3b reuses them.
- **Low data** is drawn once, on Explore (`low-data`). pu1 owns the low-data behaviour. If pb3b's Explore list is on main, pu1 adds the low-data banner to it. If not, pu1 builds the behaviour on Today, the place page and events, and leaves a note for pb3b.

## 4. Every pu1 screen and state

36 U1 screens are on the board. Nine belong to pb3b. **pu1 builds the 27 below** (some only as data and states on top of pb3's Today).

### 4.1 Today on the full data

| Screen id | What it shows | pu1 work |
| --- | --- | --- |
| `today` | Tonight near you (open now within 3 km, best match first), Trending in Nairobi (two rows: rank, place, "120+ posts this week", "TikTok, Instagram", a "Rising" tag), What's on (next 14 days in Nairobi), New this week, and a sources line at the foot with a link to `sources` | Add data, counts, credits and the foot line to pb3's rows |
| `today-stale` | Trending row sub-line "Counts from 2pm. Trends refresh every hour." plus an amber tag "Counts from 4 hours ago". The last counts stay | New state |
| `today-paused` | Both trend sources off: a card "Trends are paused. Trend counts are switched off for now. Places and events still show." with "See places instead" (to `explore`). No counts | New state |
| `today-error` | A red banner: "Some rows didn't load. What you see is from 5:40pm. Try again". The failed row (What's on) shows its own card: "Events didn't load. Check your connection, then try again." with Try again | New state, or extend pb3's failed row |
| `today-empty` | Karen at 7am: rows with no items hidden; one "Open now near you" card; a card "Quiet in Karen right now. Most places here open after 10am. Kilimani has 12 open now." with "Show Kilimani" | See Question 3 |

### 4.2 The trending feed

| Screen id | What it shows |
| --- | --- |
| `trending` | Nav "Trending in Nairobi", back to Today. Segment Places / Events (Events opens `events`). Area chips: All Nairobi, Westlands, Karen. "Updated 20 min ago · Counts this week". Five ranked rows with counts and sources; tags "Rising" and "New". Foot: "We count public posts that name a place. We keep the count, never who posted. How we count" (to `sources`) |
| `trending-why` | One place card (opens `place`). A grouped list "Posts this week": TikTok (Creative Center public trend page) 70+, Instagram (public post counts) 50+, Takes on Plansy 6. Foot "Checked 5:40pm. Numbers are rounded down." A 7-day bar chart, Fri to Thu |
| `trending-stale` | Amber banner "These counts are from 2pm. Trends normally refresh every hour." with Refresh. Rows keep the last counts |
| `trending-error` | Reached by Refresh on the stale feed. "Trending didn't load. Something went wrong on our side. Places and events still work." Try again, and "Explore by area" |
| `trending-none` | Karen chip on, every source on, no place has enough posts: "Nothing trending in Karen. A place needs 20+ public posts this week to show here. No source is paused." with "Show all of Nairobi" |
| `trending-empty` | TikTok paused: info callout "TikTok counts are paused for now. These use Instagram public counts only." Rows use Instagram counts only (Stage Nine drops from 120+ to 50+). A line "Fewer places than usual have counts this week." with "Explore by area" |

Note: the Takes count (6) is shown on `trending-why`. It is our own data, so it is exact, not rounded.

### 4.3 The place page

| Screen id | What it shows |
| --- | --- |
| `place` | Hero photo (340 px on the phone) with "1 of 6" (opens `place-photos`) and "Photo: the venue's own site". Name, kind, area, distance. "Open till 1am" plus "Checked 8 Dec". Rating card: stars, 4.4, "1,200+ ratings", "From Google Maps public page · checked 8 Dec". Buttons Add to plan and Book with Tilly. Hours (week, today marked, source and date). "Menu and prices" (items with KES prices, average a person, source and date, note "Prices can change"). "What's on here" (events at the place). Rows "Where this comes from" and "Something wrong?" (both open `place-sources`) |
| `place-2` | The same page scrolled to hours and menu. Not a separate build; it is a snapshot point |
| `place-sources` | "Where this comes from". Each fact with its source and checked date: name, kind, address (Overture, OpenStreetMap); hours (venue site); photos (venue site, credited on each); rating (Google Maps public page); menu and prices (venue site); events (ticket seller, Today); phone ("No source has it yet", dash). Rows "Report a problem" and "Is this your venue? Claim the page for free and fix it" |
| `place-photos` | Photos of the place only, each with "Photo: <source>". No photos of people from social posts |
| `place-bare` | No photo, rating, menu or events. Drawn art with "Drawn art, no photo yet". "Hours not known" plus "Checked 8 Dec". Info callout "We know little about this place yet... Going? Leave a Take and help others." Add to plan, Directions. Facts: address, and "Where this comes from" with its one source |
| `place-stale` | Checked 19 Nov (22 days before 11 Dec). Amber "Checked 19 Nov" tag, "Usually open till midnight", amber banner "We haven't checked this place for 3 weeks. Hours and prices may have changed." Hours foot "checked 19 Nov · may have changed" |
| `place-error` | Name stays in the nav. "Mlima Rooftop didn't load. You may be offline, or something went wrong on our side. The page isn't saved on this phone yet." Try again, "Back to the list". This is also the offline state of the place page |

Keep from main: the "Tell me if a table frees up" alert (decision 50, pt28, landed on main). It shows only on places that take Plansy bookings and on sold-out events. The U1 board does not draw it, but pu1 must not remove it.

### 4.4 Events

| Screen id | What it shows |
| --- | --- |
| `events` | Nav "What's on", back to Today. Segment Places / Events. Chips: Next 14 days, Tonight, Tickets, This weekend, Free, Live music. "Updated today 6am · Thu 11 to Wed 24 Dec". Rows grouped by day, Nairobi time, each with time, price and source ("ticket seller" or "venue site"), and a "Few left" tag where it applies. Foot "20+ more up to Wed 24 Dec". No past events |
| `event` | Hero art, name, "Thu 11 Dec · 9pm · Sauti Lounge". "Few left" plus "Checked today 4pm". Add to plan, Tickets. Price, Venue (opens `place`), Source with its date |
| `events-empty` | Tonight chip: "Nothing listed for tonight. The next events are on Friday." with "See the next 14 days" |
| `events-stale` | Amber banner "Events were last updated yesterday at 6am. Times and prices may have changed." Past events are still removed by time |
| `events-source-off` | Tickets chip while the ticket seller is paused: "Ticket seller pages are paused for now, so ticketed events are not shown. Free events from venue sites are below. Sources". No ticket prices |
| `events-error` | "Events didn't load. Check your connection, then try again." Try again |

### 4.5 Sources and low data

| Screen id | What it shows |
| --- | --- |
| `sources` | Opened from Today's foot line, the trending foot, events, and Me. Intro "Plansy shows going-out places, events and trends from these sources. We keep venue facts and counts, never people's names, handles or photos." A grouped list: Open maps (Overture, OpenStreetMap, Foursquare open places) Weekly; Venue sites and claimed pages Weekly; Google Maps public pages Weekly; Ticket and event pages Daily; TikTok Creative Center Paused; Instagram public counts Hourly. Foot "A venue can ask us to fix or remove its data; we act within 24 hours." |
| `low-data` | Info callout "Low data is on. Photos load when you tap them. Change" (Change opens `me`). Lists, open status and checked dates still show. The map waits. Drawn art (small files) stays |

The `me` screen (B2, pb2b) has the Low data switch and a "Where the data comes from" row to `sources`. pu1 owns what the switch does and the `sources` screen; pb2b owns the `me` layout. If the switch already exists on main (`apps/mobile/src/features/settings/lowData.ts` and `.../explore/hub/lowData.ts`, with a test called `lowDataOneSwitch`), reuse it. Do not add a second switch.

### 4.6 Offline states the board does not draw

The README says these "work like `explore-offline`" and are not drawn. pu1 must build them:

- **Trending feed offline:** the saved list with "Saved at <time>", counts kept, no "Updated" claim.
- **Events offline:** the saved list with its time. If nothing is saved, show `events-error` ("Check your connection").
- **Today offline:** already in pb3 (`today-offline`). Check only.

## 5. Parts to reuse from the pb1 kit

pb1 is the v3 kit reskin (`oracle/sob-pb1-land`, not yet on main). The hand-over gives three notes:

- Use `ListRow selected={…}` for choice rows (the area chips' rows and segment rows, where a row is a choice).
- A string `tag` on an ArtCard becomes a glass tag. Use it for "Drawn art, no photo yet" and "1 of 6".
- `.gb.sm` buttons already get a 44 px tap area. Use them for back, share and save on the hero.

Prototype kit parts used by U1, to map to pb1 components (names in code: check):

| Prototype part (`kit.js`) | Used for |
| --- | --- |
| `placeCard`, `eventCard`, `listCard` | Today shelves, events, place lists |
| `li`, `grp` (inset grouped list with header and foot) | Hours, menu, facts, sources, trending-why |
| `callout` (tones `wn` amber, `er` red, `pri` info) | Stale, error and paused banners |
| `empty` (art, title, text, button) | Every empty and error state |
| `tag` (tones `ok`, `wn`, `glass`) | "Checked 8 Dec", "Rising", "New", "Few left" |
| `chip`, `chips`, `seg` | Area chips, event chips, Places / Events segment |
| `sh` (section header with "See all" and sub-line) | Today rows |
| `navBar`, `largeTitle`, `gb`, `btn` | Headers and buttons |
| `skelCard` | Loading rows (pb3 already uses skeletons) |

New parts pu1 adds (put them in the kit only if pb1's kit has no match):

- **Trend row:** rank number, square art, name, kind and area, a count-and-sources line, an optional tag.
- **Freshness tag:** wraps `tag` with the stale rules from section 2.
- **Source credit line:** "From <source> · checked <date>".
- **7-day bar chart** for `trending-why` (seven bars, labels for first and last day).

## 6. The data each screen needs

### 6.1 Data shapes

Field names are proposals. Check them against the place-data service and the existing models before building (`apps/mobile/src/features/explore/hub/trending.ts`, `.../explore/hub/cards.ts`, `.../explore/hub/hours.ts`, `apps/web/app/(consumer)/explore/types.ts`, `apps/web/app/api/places/route.ts`).

**Place**
- `id`, `name`, `kind`, `area`
- `distance` (only after location consent; otherwise show the area)
- `pricePerPerson` (KES, minor units) or `entry` price
- `openStatus`: state (open, opens, closed, unknown) and the time; null when stale or offline
- `hours[]`: day and range, plus `source` and `checkedAt`
- `rating`: value, count, `source`, `checkedAt` (from Google Maps public pages only)
- `photos[]`: url, `creditSource` (venue site or claimed page; never a social post with people)
- `menu[]`: item, price, plus `source` and `checkedAt` for the block; `avgPerPerson`
- `events[]`: event ids at this place
- `facts[]`: field, `sources[]`, `checkedAt`, or `missing: true`
- `lastCheckedAt` (drives "Checked 8 Dec" and the 7-day stale rule)
- `takesPlansyBookings` (for the decision 50 alert button)

**Trend**
- `placeId`, `rank`, `area`
- `countsBySource`: TikTok, Instagram (raw, rounded down on screen), Takes (exact)
- `total` (rounded down on screen)
- `daily[7]` for the bar chart
- `badge`: Rising, New or none (rules not written down; see Question 5)
- run time: `lastRunAt` for the whole trend run (drives "Updated 20 min ago" and the 2-hour stale rule)
- threshold: 20+ public posts this week to appear

**Event**
- `id`, `name`, `placeId` (venue), `startsAt` (Nairobi time), `price` or "Free"
- `ticketState`: on sale, few left, sold out
- `source` (ticket seller or venue site), `checkedAt`
- run time: `eventsRunFinishedAt` (drives "Updated today 6am" and the daily stale rule)

**Source registry** (for `sources` and every paused state)
- `id`, label, what it gives, refresh cadence (weekly, daily, hourly)
- `state`: on or paused (the per-source kill switch from decision 46)
- `lastOkAt`

**On the phone only**
- `lowData` (one switch), network state, and `savedAt` for each saved list.

### 6.2 Per screen

| Screen | Needs |
| --- | --- |
| `today` and its states | Area; places open now within 3 km (needs open status and, for distance, location consent); top 2 trends plus `lastRunAt`; events in the next 14 days; new places this week; source registry states for the foot line and `today-paused` |
| `trending`, `trending-stale`, `trending-empty`, `trending-none` | Trends for the area this week, ranked; `lastRunAt`; source states (TikTok, Instagram) |
| `trending-why` | One trend with `countsBySource`, `daily[7]` and checked time; the place summary |
| `place`, `place-2`, `place-photos` | Full place record, events here, photo credits |
| `place-sources` | `facts[]` with source and date per field |
| `place-bare` | A place record with most fields missing |
| `place-stale` | `lastCheckedAt` over 7 days |
| `events` and its states | Events from now to 14 days ahead, grouped by Nairobi day; `eventsRunFinishedAt`; ticket seller source state |
| `event` | One event record and its venue |
| `sources` | Source registry |
| `low-data` | The low-data switch |

### 6.3 Where pu1 depends on the data pipeline (decision 52)

Decision 52 (14 Dec): "All 13 sources go on and the data pipeline runs for the app." Limits: no paid source, key or vendor; a source that needs a paid plan or Nilay's own login waits for him; the failure alerts stay on.

Flags for the builder:

1. **The switch-on may not be done.** The 15 Dec hand-over lists "Plansy, source switch-on (#52)" under "Pending: not started or only part built", and says "The Sobhag lead waited for Nilay's direct OK; the decision row is on main." So the decision is recorded, but the sources may still be off on jenga-cloud. **Unverified.** What would check it: read the pr1b switch states and the last run times of the discovery, places and trend jobs on jenga-cloud. pu1 must build and test against fixtures first, and must look right when every source is paused.
2. **Instagram waits for Nilay.** The trend job's Instagram source needs his own login on the server (decisions 46, 51, 52). Until he logs in, Instagram counts are absent. The app must treat that source as paused, not as zero. With TikTok also paused, Today shows `today-paused`.
3. **13 sources, but the board names 10 labels.** The prototype's source list is: OpenStreetMap, Overture, Foursquare open places, the venue (claimed page), the venue's own site, Google Maps public page, TikTok Creative Center, Instagram public counts, the ticket seller's page, Plansy Takes. The list of 13 pr1b sources is not in the pack. **Unverified.** What would check it: the pr1b switch list in plan/21. The `sources` screen must be driven by the real registry, not a fixed list of six rows.
4. **The app needs per-fact provenance.** `place-sources` needs a source and a checked date per field. Decision 46 requires a source tag and provenance per source. Check that the place-data tables expose per-field provenance to the app. If they only store it per record, pu1 shows one date for all facts and the gap goes on OPEN-ITEMS.
5. **The app needs run times.** The stale rules need the last finished time of the hourly trend run and the daily event run. Check that the pipeline writes them somewhere the app can read.
6. **Kill switch and takedown.** When a source is switched off, its data must stop showing at once (decision 46: kill switch per source; takedown within 24 hours; pr1c and pr1d added takedown gaps on main). The app should hide that source's facts, not show old values marked as live. Check how pr1c and pr1d mark taken-down rows, and filter on it.
7. **Database access.** Decision 47 lets signed-out and signed-in users call two checks: `private.own_row_market_on` and `private.source_review_text_on`. Use `source_review_text_on` only to confirm review text stays hidden. The four tables in decision 47 (`gmaps_web_takedowns`, `own_sources`, `source_decisions`, `own_import_blocks`) are staff-only by row rules. **pu1 must not read them from the app.** If pu1 needs source states or takedown flags, it needs a public view or API field, and any new database access is a decision for Nilay (decision 47 was a one-off approval for pdgmp and ps209).
8. **No paid keys.** Decision 40 and 52: no paid map tiles, no paid places API. The map is pb3b's job; pu1 adds no key.
9. **Where the pipeline code lives:** `code-file-list.txt` lists only `apps/`. The pipeline and API folders (`services/` per the repo layout) are not in the list. **Check** them in the repo.

## 7. Likely code folders (all marked "check")

From `code-file-list.txt`. The list holds only app files, so API and service folders must be found in the repo.

**Phone (`apps/mobile/src/features/`)**
- Today: `tonight/today/TodayRows.tsx`, `tonight/today/TodayRowsView.tsx`, `tonight/today/model.ts`, `tonight/TonightScreen.tsx`, test `tonight/__tests__/todayRows.test.tsx` (check)
- Trending: `explore/components/TrendingNow.tsx`, `explore/hub/trending.ts`, `explore/FeedScreen.tsx` (may already be a feed screen), test `explore/__tests__/trending.test.ts` (check)
- Freshness and refresh: `explore/hub/refresh.tsx`, `explore/hub/hours.ts`, `explore/hub/time.ts`, test `place/__tests__/freshness.test.ts` (check; a freshness helper may already exist)
- Place: `place/PlaceScreen.tsx`, `place/photo.ts`, `place/menu.ts`, `place/sheets.tsx`, tests `place/__tests__/photo.test.ts`, `menu.test.ts` (check)
- Event: `event/EventScreen.tsx`, `event/index.tsx` (check)
- Low data: `settings/lowData.ts`, `settings/Data.tsx`, `explore/hub/lowData.ts`, test `explore/__tests__/lowDataOneSwitch.test.tsx` (check)
- Sources: no screen in the list. New, for example `features/sources/` (check the naming used by other features)
- Screenshots: `explore/dev/shots.mjs` (check)

**Web (`apps/web/app/(consumer)/`)**
- Today: `page.tsx`, test `today.test.tsx` (check)
- Trending: `explore/TrendingSection.tsx`, `explore/trending.ts`, test `explore/trending.test.tsx`. No trending page route is listed; add `trending/` (new, check)
- Place: `places/[placeId]/[[...slug]]/page.tsx`, `places/_lib/photo.ts`, `places/[placeId]/photos/[photoId]/route.ts` (check)
- Events: `events/page.tsx`, `events/[eventId]/[[...slug]]/page.tsx`, test `events/events.test.tsx` (check)
- Sources: no route listed; add `sources/` (new, check)
- Errors: `error.tsx` (check)
- API: `apps/web/app/api/places/route.ts` (check)

**Two existing files that may clash with the board (check):**
- `place/MenuTab.tsx`: the board puts menus inside the place page, "No menu tab (next sprint)". pu1 shows the menu inline. Do not delete MenuTab; leave it unused and note it.
- `place/ReviewsTab.tsx`: review text stays off. pu1 must not show review text from any source. If the tab shows only our own Takes, it can stay; check.

## 8. Acceptance checks a reviewer can tick

Each check must pass on web and on the phone, light and dark, unless it says otherwise.

**Shared rules**
- [ ] One helper decides "checked", stale and "usually open". No screen has its own copy of the 7-day, 1-day or 2-hour limits.
- [ ] A place checked 8 days ago shows the amber tag and "Usually open till …", never "Open till …".
- [ ] An offline saved row shows "Saved at <time>" and no open status.
- [ ] Every social count on screen is rounded down and ends with "+". Takes counts are exact.
- [ ] No screen shows a poster's name, handle or a photo of a person from a social post. A fixture test fails if a trend record carries any of these fields.
- [ ] Every photo has a credit line. A place with no photo shows the drawn art and "Drawn art, no photo yet".
- [ ] No review text appears anywhere pu1 touches.
- [ ] Event days and times are in Nairobi time, also when the device is set to another zone.

**Today**
- [ ] `today` shows trend counts with source names and "Updated <n> min ago", What's on for 14 days, and the sources line linking to `sources`.
- [ ] pb3's other Today rows are still there.
- [ ] With trends 4 hours old, the row shows the amber tag and keeps the last counts (`today-stale`).
- [ ] With both trend sources paused, no counts show and the paused card appears (`today-paused`).
- [ ] When one row fails, the banner gives the time of what is shown, the failed row has Try again, and other rows work (`today-error`).
- [ ] The empty case matches the answer to Question 3.

**Trending**
- [ ] `trending` ranks places by this week's counts, with area chips and the Places / Events segment.
- [ ] A place with fewer than 20 public posts this week does not appear.
- [ ] Karen with no qualifying place shows `trending-none`, which says no source is paused.
- [ ] With TikTok paused, counts use Instagram only, the callout says so, and no TikTok number appears (`trending-empty`).
- [ ] Stale over 2 hours shows the amber banner with Refresh; Refresh failing shows `trending-error`.
- [ ] `trending-why` shows counts by source, the checked time and the 7-day chart, and opens the place page.
- [ ] Offline, the saved feed shows with its time and no "Updated" claim.

**Place page**
- [ ] `place` shows the open status with checked date, the rating with source and count, hours with today marked, menu and prices with source and date, and events here.
- [ ] "Where this comes from" lists every fact with its source and date; a missing field says "No source has it yet".
- [ ] `place-bare` leaves out missing blocks and still offers Add to plan and Directions.
- [ ] `place-stale` shows the amber line on the page and on the hours.
- [ ] `place-error` keeps the name, says what happened, and offers Try again; nothing is made up.
- [ ] The decision 50 alert button still shows on places that take Plansy bookings, and not on others.
- [ ] A fact from a switched-off source does not show.

**Events**
- [ ] `events` lists by Nairobi day, from now to 14 days ahead, with no past events.
- [ ] Each event names its source; `event` shows its checked time.
- [ ] Tonight with nothing listed shows `events-empty` with the next day that has events.
- [ ] Daily run not finished today shows `events-stale`; past events are still removed by time.
- [ ] Ticket seller paused: Tickets chip shows `events-source-off`, only free events from venue sites, no ticket prices.
- [ ] A failed load shows `events-error`.

**Sources and low data**
- [ ] `sources` lists every source from the real registry, with what it gives, its refresh cadence, and "Paused" where it is off.
- [ ] Low data on: photos load only on tap, the map waits, lists and dates still show. There is one switch only.
- [ ] "Change" on the low-data banner opens Me.

**Repo rules**
- [ ] Fixtures use made-up names only. No real people, numbers or handles.
- [ ] No AI vendor name in code, comments, commits or screens.
- [ ] Tests run lean, only for what changed (`pnpm turbo run lint typecheck test --filter='...[origin/main]'`). No CI runs or workflow changes.

## 9. Snapshot tests to add

Follow the existing patterns: web HTML snapshots in `__snapshots__/` (as in `apps/web/app/(consumer)/explore/__snapshots__/explore-before-*.html`) and phone `.snap` files (as in `apps/mobile/src/features/seen/__tests__/kitSnapshots.test.tsx`). Name each snapshot after the board's screen id. Take each in light and dark.

**Phone and web, one snapshot each:**

`today`, `today-stale`, `today-paused`, `today-error`, `today-empty`, `trending`, `trending-why`, `trending-stale`, `trending-error`, `trending-none`, `trending-empty`, `place`, `place-2` (scrolled, phone only), `place-sources`, `place-photos`, `place-bare`, `place-stale`, `place-error`, `events`, `events-empty`, `events-stale`, `events-source-off`, `events-error`, `event`, `sources`, `low-data`.

**Plus three for the undrawn offline states:** `trending-offline`, `events-offline`, and Today offline (only if pb3 has no snapshot for it).

**Unit tests (not snapshots):**
- the freshness helper at the edge of each limit (7 days, 1 day, 2 hours; one missed hourly run is not stale);
- the rounding helper (see Question 4);
- the source-paused filter (a paused source's values never reach a screen);
- Nairobi day grouping for events near midnight;
- the 20-post trending threshold.

Also compare the phone shots with the board's shots (`design/prototype-v3-data/shots/<id>-light.png` and `-dark.png`, 390 by 844) by eye in the review.

## 10. Out of scope

- The nine Explore and map screens (pb3b).
- The B2 screens: plans, group and Tilly limits, comparison, upgrade, "Payment is not open yet", the `me` and `me-plus` layouts, Activity (pb2b).
- Paying for Plus (B3, pbb3).
- The data pipeline itself: crawlers, schedules, source switches, Instagram login (pr1 and pr1b).
- Any new database grant (needs Nilay; see 6.3 point 7).
- The Today layout and its other rows (pb3).
- Search, Takes, the plan page, sign-up (prototype v3 and other builds).
- A menu tab; review text; real map tiles.
- Tilly's answers and booking flows (row 3.5, pb5). "Book with Tilly" keeps its current entry point.
- The "Report a problem" form, unless one already exists (see Question 6).
- Swahili and Sheng copy (not drawn).
- Whether events drop out at their start or stay until their end (T25, waiting on Nilay; see Question 8).
- A web design round (see Question 7).

## 11. Size

| Part | Agent-days (low / likely / high) |
| --- | --- |
| Shared helpers: freshness, stale, rounding, credit line, paused filter, source registry read | 0.75 / 1 / 1.5 |
| Today data and four states on pb3's screen | 0.75 / 1 / 1.5 |
| Trending feed, why screen, four states, offline | 1 / 1.5 / 2 |
| Place page: full, sources, photos, bare, stale, error | 1.5 / 2 / 3 |
| Events list, event page, four states, offline | 1 / 1.5 / 2 |
| Sources screen and low data | 0.5 / 0.75 / 1 |
| Snapshot and unit tests, web and phone | 1 / 1 / 1.5 |
| Review rounds and fixes | 0.5 / 0.75 / 1 |
| **Total** | **7 / 9.5 / 13.5** |

Call it **about 9.5 agent-days, range 7 to 13.5**. The high end is driven by two unknowns: whether per-fact provenance and run times already reach the app (6.3 points 4 and 5), and how much pb3b's shared helpers can be reused.

If split (Question 1): **pu1a** (shared helpers, Today, trending, sources) about 5 agent-days; **pu1b** (place page, events, low data) about 5 agent-days, each with its share of tests and review.

---

## Questions for Nilay

1. **Split pu1 into two builds?** Recommendation: yes. pu1a covers the shared rules, Today, trending and sources (about 5 agent-days). pu1b covers the place page, events and low data (about 5). Smaller builds are easier to review and land. Other option: one build of about 9.5 agent-days.
2. **Is the data pipeline really switched on?** Decision 52 is on main, but the 15 Dec hand-over still lists the switch-on as pending, waiting for your direct OK. Recommendation: build pu1 on made-up fixtures now; connect it to live data only after someone confirms the source switches and the last run times on jenga-cloud. Can you confirm whether you gave that OK?
3. **Today when an area is quiet: which version?** Recommendation: the full-data board's version (rows with nothing in them are hidden, and one card points to a busier area, "Kilimani has 12 open now"). It is the newer design and it always gives a next step. Other option: prototype v3's version, which keeps the Trending row and says plainly it has nothing, with our picks filling the space.
4. **How are counts rounded down?** The board shows "120+", "240+", "1,200+" but gives no rule. Recommendation: under 10 shown exactly; 10 to 999 rounded down to the nearest 10; 1,000 and over rounded down to the nearest 100. Takes counts are always exact.
5. **When is a place "Rising" or "New" on the trending feed?** The board shows both tags but gives no rule. Recommendation: "Rising" when this week's count is at least one and a half times last week's; "New" in the first week a place appears on the feed. Keep the 20-post threshold as drawn.
6. **"Report a problem" on the place page: build a form now?** Recommendation: if the takedown work already on main (pr1c, pr1d) has a report path, link to it; if not, leave the row out until a report flow is designed. Other option: a simple form in pu1 (adds about 1 agent-day and needs a place to store reports).
7. **Web screens are not drawn. Is it fine to follow pb3's web Today layout without a new design round?** Recommendation: yes; the review checks the web screens against the phone board.
8. **Stale limits as drawn?** Recommendation: yes. Places 7 days, events not updated today, trends 2 hours (README open question 4).
9. **Events: drop at their start or stay until they end (T25)?** This is already on your list (and in D20). Recommendation: keep "drop at the start" for now; pu1 builds it as one setting so the answer can change later without a rebuild.
10. **If pu1 needs source states or takedown flags that only staff tables hold, may it add a public view?** Recommendation: yes, a read-only view that exposes only the source name, its on or paused state and its last good run time, with no personal data. This would be a new database access decision like decision 47.
