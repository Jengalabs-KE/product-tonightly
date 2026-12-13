# 20. P3 design inputs (8 Dec 2026)

Everything the P3 design session needs, in one place, so it can start designing without hunting. It is writing only: no design decisions are made here. P3 is the design session in `plan/19-sprint-plan-2026-12-08.md` ("P3: design session"), pulled forward from Thu 10. Its output is prototype v3 (phone, light and dark), in front of Nilay by Friday night.

## 1. How to use this file, and the rules that bind the design

**How to use it.** Read this section, then the section for the screen you are designing. Each screen section has five parts: Nilay's points in his meaning, the T-items designed there, what exists now, the data each block needs, the states, and the questions you must answer. Long sources are pointed to, not pasted. Nilay's own words are in `plan/17-review-feedback-build-plan.md` ("Every point, answered" and the T22 to T52 tables). Where a spec and Nilay's points disagree, Nilay's points win; the conflicts are listed in section 6.

**Start from prototype v2.** v3 builds on `design/prototype-v2/` (open `index.html`; read `README.md` and `KIT.md` first). It already has light and dark, the kit, photo rules (`PHOTO-DIRECTION.md`) and motion rules (`MOTION-AND-PLAY.md`). The earlier UI audit is `design/audit/`.

**Rules that bind every screen:**

| Rule | What it means for the design | Source |
| --- | --- | --- |
| Phone first | Design at 393 and 320 wide. Web follows the phone | `plan/19` P3; `docs/design/fix-2026-12-04/pdes03/README.md` |
| Light and dark | Every screen in both. Dark is grey, never black | `brand/v2/BRAND-V2.md`, `brand/v2/tokens.json` (`theme.light`, `theme.dark`) |
| Going-out places only | No offices or everyday places in any list, row, search or pitch. Everyday places only behind a filter | F2 in `plan/17`; T21 category list |
| No real people's data | Made-up names, faces, phone numbers and plans only, in the prototype and in demo plans | repo rule 2 |
| Nothing paid | No paid fonts, photo packs, map tiles or services. Stand-in photos are labelled | repo rule 3; `plan/19` "Rules for the week" |
| Name is Plansy | Never "tonightly" on any screen. Tab bar: Today, Explore, Plans, Activity, Me (Nilay, 2 Dec; crews stay as a feature, not a tab) | F1; `DECISIONS.md` #41 (on main); `brand/v2/BRAND-V2.md` |
| Data privacy (#46) | Show venue facts and trend counts only. Never show or store a reviewer's or poster's name, handle or photo of a person, on any card, row or swipe card. Every number carries its source and "checked on" date | `DECISIONS.md` #46 (on main); `plan/19` 2.14 (on main) |
| Mobile-data budget (T50) | First screen under 300 KB; photos lazy-loaded and under 40 KB each; a low-data switch; works on a cheap Android phone | T50 in `plan/17` |
| Real counts only | Trending and buzz show only real activity. An empty list is a correct state, not a bug | `packages/ranking/src/trending.ts` header; `docs/product/21-trending-and-good-for.md` |
| One engine | Today, Explore, Pitch a spot and Tilly rank with one suggestion engine, and every card says why it is shown | T6, T23 |

## 2a. Today (row 3.1)

**Nilay's points.** F7: "Today too simple; must be immersive and addictive." He means Netflix-style rows that pull you in: trending near you, trending on social media with the numbers, what's on nearby, places you visited, places you want to go, and our picks. The design must solve: many rows that feel alive even when data is thin, and a reason to open the app every day.

**T-items designed here.**

| T | What | Must or spill |
| --- | --- | --- |
| T23 | A match score and a one-line reason on every card ("4 friends saved it · near you · open now") | Must |
| T24 | Row order follows time and day; chips Tonight, Tomorrow, This weekend, Late night; a "Right now" mode | Must |
| T25 | A maximum age per item; an area switcher (Westlands, Kilimani, Karen) | Must |
| T27 | Share target and paste-link box that saves to "Want to go" | Spill in `plan/17`; P4 late in `plan/19` |
| T28 | "New at places you follow" row and "tell me if a table frees up" | Alerts part P4 late; follow part next sprint |
| T29 | Editorial lane: 10 to 20 hand-picked places per area each month, each with a reason | Must |
| T30 | Area advisory (for example a protest day): warn or hide | Must |

**What exists now.**
- Phone: `apps/mobile/src/features/tonight/TonightScreen.tsx` (route `apps/mobile/app/(tabs)/tonight.tsx`). Rows in order: title "Today"; where chip, Ask Tilly bar and four fixed ask chips; your live plan; Tilly's picks (`apps/mobile/src/features/tonight/TillyPicks.tsx`, a fixture until the Explore route lands); events tonight; right now; trending (compact); new this week; a For you / Seen switch. Each row has loading, error-with-retry and empty states.
- Web: `apps/web/app/(consumer)/page.tsx`. Hero with Ask; your plans; events tonight (or this week); six hard-coded collection tiles; "Drinks around town" within 8 km of the city centre. It uses no feed, trending or buzz route.
- Kit: `packages/ui-web/src/v2/today.tsx` and `packages/ui-native/src/v2/today.tsx` hold a `TodayFeed` with sections set in `packages/ui-native/src/v2/feed.ts`. Neither app uses it yet; only kit stories do.
- Broken or thin: no photos (the place card contract has no photo field, `packages/contracts/src/places.ts`; web says "no photos in the contract yet", `apps/web/src/consumer/lib/format.ts`); web collections are hard-coded; no visited or want-to-go row anywhere; the spec for Today (`docs/product/11-screens-and-flows.md`, screen 8) is an Ask bar, a Tonight strip and For you / Friends tabs, not rows.

**Data per block.**

| Block | Status | Where |
| --- | --- | --- |
| Trending near you | Exists by city, not by area. Method to change | `GET /trending`, `packages/contracts/src/trending.ts`; T22 rise-against-normal method is planned, P2 2.8; area lists need 5 or more items (`docs/product/21-trending-and-good-for.md` §1) |
| Trending on social, with numbers | Partial. Shape and routes exist; no screen reads them. Planned, not computed today: TikTok Creative Center public trend pages (2.14 c; Kenya listing still to be checked) and Instaloader on Nilay's own Instagram account (2.14 d). Counts only, no posters' names, handles or photos (#46) | `packages/contracts/src/buzz.ts`; `GET /places/:placeId/buzz`; `plan/19` 2.14 and `DECISIONS.md` #46 (on main); P2 2.8 |
| What's on nearby | Exists (events, right now); event data is thin | feeds `events_tonight`, `right_now`, `nearby` (`packages/contracts/src/discovery.ts`); events from Ticketsasa, Mookh, Quicket planned P2 2.6 |
| Visited | Data exists, no row or feed | `visits` table (`plan/02-data-model.md` §8); `apps/api/src/modules/seen/`. A feed is missing |
| Want to go | Data exists, no row or feed | `saves` and `collections` (`plan/02-data-model.md` §8); `apps/api/src/modules/saves/`. A feed is missing |
| Our picks | Missing (editorial lane) | T29, planned P2; Tilly's picks run on a fixture (`apps/mobile/src/features/tonight/picks/port.ts`) |
| Friends' activity (Seen) | Exists | feed `friends`; `apps/mobile/src/features/seen/` |
| Reason line and match score | Partial: feed items carry a `reason` bag, no match score | `FeedItem` in `packages/contracts/src/discovery.ts`; one engine planned P3 3.9 and P3b 3b.2 |
| Photos, credited (U1) | Missing. Each photo shows a credit line naming its source | T2, planned P2 2.4 and 2.14; `plan/19` U1 (on main) |
| Ratings with their source (U1) | Missing on cards. Our own Takes ratings exist (`GET /places/:placeId/ratings`, `apps/api/src/modules/takes/contract.ts`); outside ratings planned (2.14 b) | `plan/19` U1 and 2.14 (on main); section 6, gap 12 |
| Events list (U1) | Partial: feeds exist, events data thin; a "see all events" screen is not designed | feeds `events_tonight`, `right_now`; `apps/mobile/src/features/explore/FeedScreen.tsx`; events planned P2 2.6 and 2.14 a |
| "Checked on" date (U1) | Exists as a field; not shown on Today cards | `lastVerified`, `lastSeen`, `lastChecked` (`packages/contracts/src/places.ts`) |
| Area advisory | Missing | T30, planned P2 |

**States.** Empty (new city, no activity: trending says so; editorial lane fills the gap); stale (a source stopped refreshing: keep the list, show its "checked on" date and say it is old; U1, 2.14 freshness check); loading (row skeletons, as on the phone today); error (a row fails alone, "This is the list we had", as on the phone today); guest (no live plan, no visited, no want to go: show what a guest sees instead); offline and low data (stale lists kept, no photos in low-data mode).

**Questions to answer.**
1. Which rows, in which order, at 11am, 6pm and 11pm, and on a Thursday (T24)?
2. How does a row look with 0, 2 and 20 items?
3. "With the numbers": real counts, or doc 19's rounded "120+" (section 6, gap 4)?
4. What does a guest's Today look like, and what invites them to sign up?
5. Where do the area switcher and the advisory sit?

## 2b. Explore (row 3.2)

**Nilay's points.** F10: "Explore is a boring list." He means: trending places and events, picks from your tastes, a premium map where you tap a pin and the place opens, search as you type, and a full place page with Book with Tilly and Add to plan. F2 also applies: going-out places only. The design must solve: browsing that feels rich, a map that is a main way in, and a place page that leads to a plan or a booking.

**T-items designed here.**

| T | What | Must or spill |
| --- | --- | --- |
| T23 | Match score and reason on every card | Must |
| T25 | "Checked <date>" on every place page; area switcher | Must |
| T26 | One-tap chips (open now, distance, price, rating); vibe tags from Takes used as filters | Must |
| T31 | Tag a dish in a Take; "Popular here" strip on the place page | Spill in `plan/17`; P4 late in `plan/19` |
| T44 | Every suggestion shows a booking status: Live slot, Asked venue, Typical hours only, Unknown | Must |

**What exists now.**
- Phone: `apps/mobile/src/features/explore/ExploreScreen.tsx`. Search field, kind-of-night chips, where chip, list or map switch, a "Right now" chip, then feed rows: events tonight, new this week, this weekend, collections, opening soon, business this month, deals. See-all page: `apps/mobile/src/features/explore/FeedScreen.tsx`. Search: `apps/mobile/src/features/search/SearchScreen.tsx`. Place page: `apps/mobile/src/features/place/PlaceScreen.tsx` (menu and reviews tabs). Event page: `apps/mobile/src/features/event/EventScreen.tsx`.
- Web: `apps/web/app/(consumer)/explore/page.tsx` has two modes. By default a name search with category chips and a trending section (`TrendingSection.tsx`, from `GET /trending`). With a switch on, a new Explore (`ExploreView.tsx`) runs on a made-up fixture (`apps/web/app/(consumer)/explore/fixture.ts`) until the Explore route lands. Map: `apps/web/app/(consumer)/map/page.tsx` (OpenFreeMap tiles, search results as pins). Place page: `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx` (illustrations instead of photos, ratings, menu and Takes tabs).
- Kit: `packages/ui-web/src/v2/exploreCard.tsx`, `buzz.tsx` and `goodFor.tsx` exist but only stories use buzz and good-for.
- Broken or thin: F3 collections fail (P1 1.4); F2 offices show (P1 1.3); no photos; no good-for route; the Explore route (`POST /explore`, spec `docs/product/20-explore-and-things-to-do.md` §3) is not built; mobile place page calls a menu route that is not in the contracts.

**Data per block.**

| Block | Status | Where |
| --- | --- | --- |
| Trending places and events | Exists by city; method to change | `packages/contracts/src/trending.ts`; T22 planned P2 2.8; doc 21 asks for three lists: now, tonight, this weekend (`docs/product/21-trending-and-good-for.md` §1) |
| Picks from your tastes | Partial | feed `for_you`; `taste_profiles` (`plan/02-data-model.md`); one engine planned P3 3.9 |
| Search as you type | Exists (not as-you-type) | `GET /search`, `SearchQuery` and `SearchResponse` with `understood` chips (`packages/contracts/src/discovery.ts`) |
| Map with pins | Exists, basic | `apps/web/app/(consumer)/map/page.tsx`; search with `lat`, `lng`, `radiusKm` |
| Quick filters | Exists in the query | `openNow`, `maxPriceBand`, `minRating`, `radiusKm`, `tags` in `SearchQuery` |
| Place facts (hours, phone, address) | Exists; quality planned | `Place` in `packages/contracts/src/places.ts`; OSM hours P1 1.9; merge P2 2.2; check P2 2.11 |
| Place photos, credited (U1) | Missing. A `credits` list (source, licence, attribution) exists on `Place` but no photo field; design the credit line under each photo | T2, P2 2.4 and 2.14; `Place.credits` in `packages/contracts/src/places.ts`; `plan/19` U1 (on main) |
| Ratings with their source (U1) | Partial. Our Takes ratings exist; outside ratings (Google public pages) planned and conflict with docs 19 and 21 (section 6, gap 12) | `GET /places/:placeId/ratings` (`apps/api/src/modules/takes/contract.ts`); 2.14 b |
| Menus and prices (U1) | Partial. Phone has a menu tab (`apps/mobile/src/features/place/MenuTab.tsx`) calling a route not in the contracts; web has a menu tab; data only "where a source has it", so most places show none | `plan/19` U1 (on main); 2.14 a |
| Events list screen (U1) | Partial. Web `apps/web/app/(consumer)/events/page.tsx` exists; phone has feed rows and a see-all page, no dedicated list | `apps/web/app/(consumer)/events/`; `apps/mobile/src/features/explore/FeedScreen.tsx`; P2 2.6, 2.14 a |
| Reviews | Our Takes exist; outside reviews planned. Show text and counts only, never reviewers' names or photos (#46) | `apps/api/src/modules/takes/`; P2 2.7 |
| Social buzz on the page | Exists (shape and route), unused | `BuzzField`, `BuzzSheet` in `packages/contracts/src/buzz.ts` |
| Good for chips | Planned in spec, not built | `docs/product/21-trending-and-good-for.md` §5 and §7 |
| Booking status (T44) | Missing | P3 3.5, P4.5 |
| "Checked <date>" | Exists as a field | `lastVerified`, `lastSeen` on `Place`; `lastChecked` on `EventCard` |
| Collections | Exists, broken | feed `collections`; fix P1 1.4 |

**States.** Empty, stale and error apply to every U1 block above (menus, credited photos, ratings, events list, "checked on"): a missing menu or photo shows a finished fallback, a stale block shows its old date, a failed block fails alone with retry. Empty search ("words not matched" chips exist in `apps/web/app/(consumer)/search/`); no results in an area; map with no pins; loading; error per row; guest (Book with Tilly and Add to plan ask for sign-in or start no-account mode); offline (map tiles fail: show the list); low data (map off by default?).

**Questions to answer.**
1. Is the map a tab, a switch or the top of Explore?
2. What makes the map "premium" without paid tiles?
3. Place page order: photos, facts, why it's suggested, buzz, good for, Takes, events, Book with Tilly, Add to plan.
4. How do Today and Explore differ, so they don't repeat each other?

## 2c. The plan page (row 3.3)

**Nilay's points.**
- F12: "Make a plan is hard to use." He wants time slots by kind of night, a bigger time picker, people added from recents and groups, Not tonight as free text, search with cards to pitch from, Pitch from Today and Explore, going-out places only, and fixed controls (dropdown arrows).
- F13: a pitch limit for big groups (one to three each) and a Simply decide mode: the organiser gets strong suggestions and picks; if someone rejects, the second best comes up.
- F16: a smooth group workflow: saved named groups, reuse a past plan's group, suggested groups, web sign-ins are the same people as app users, contacts only with consent.
- F18: decide by list or by swipe, with photos, reviews and social posts; matches show as they form.
- F20: the plan must not decide before everyone has joined: a "Join and pitch" step with a time set by the organiser, then the vote; it decides only when all have voted or time ends.

**T-items designed here.** T34 nudge and reminders (must); T35 Going, Maybe, Can't and "Still coming?" (must); T36 max people and a waiting line (spill in `plan/17`, P4 late in `plan/19`); T37 organiser note and change alerts (must); T38 food needs, max spend and travel limit at join, used as hard filters (must); T39 hide votes until close (spill in `plan/17`, P4 late in `plan/19`; also 3.4); T40 bill split and who has paid (must); T33 WhatsApp share card (must, built in P1 1.15).

**What exists now.**
- Phone: `apps/mobile/src/features/plan/screens/` holds `NewPlan.tsx` (who, occasion, day chips, a time slider, pitches each, close time, Tilly's picks), `Members.tsx` (WhatsApp, link, code, crews and recent plans, contacts after consent; matching "opens soon"), `PlanHome.tsx` (time answers, private Not tonight chips, chat), `Pitch.tsx`, `Vote.tsx` (list and swipe already), `Result.tsx` (It's on, runners-up), `Booking.tsx`.
- Web: `apps/web/src/consumer/plan/` (`NewPlan.tsx`, `PlanHome.tsx`, `PlanSections.tsx`, `Pitches.tsx`, `Decided.tsx`, `SquareUp.tsx`). Guests: `apps/web/app/(guest)/README.md` lists what a guest can do and the gaps (no time slots, no Add a place, no Can't on the guest page).
- Rules: pitch limit 3 each up to 4 people, 2 for 5 to 8, 1 for 9 or more (`packages/huddle-engine/src/pitches.ts`). Winner: `packages/huddle-engine/src/v2/plan.ts` and `apps/api/src/modules/plans/loop.ts` (a vote never locks; the organiser is asked, or the leader locks at the deadline).
- Missing: Join and pitch phase; Simply decide with second best; Not tonight as free text (today it is fixed chips); saved named groups beyond crews.
- Spec: `docs/product/04-group-decision.md` (Simple mode, shapes, winner rule). It differs from F12, F13, F18 and F20 in several places (section 6, gap 5).

**Data.** Plans, members, slots, pitches, votes, private needs, results: exist (`plan/02-data-model.md`; `packages/contracts/src/plans.ts`). Crews: exist (`apps/api/src/modules/crews/`). Contact matching: missing route. Pitch search: `GET /search`. Social posts on swipe cards: buzz links only (`BuzzSheet.links`); no post images. Under #46, social posts on swipe cards (F18) may show counts and links to the post, never a poster's name, handle or photo of a person.

**States.** Organiser alone (F19, fixed in P1 1.5); nobody has joined yet; half voted; time ended with no votes; tie; second best rejected too; guest; organiser calls off and undoes (F17); offline vote.

**Questions to answer.**
1. One flow for a quick night (Simply decide) and a complex one (Join and pitch, then vote): where does the organiser choose?
2. What does "time slots by kind of night" mean on screen (brunch, after work, late)?
3. How do list and swipe switch, and how do matches show as they form?
4. Where does Not tonight free text go, and who sees it?

## 2d. Sign-up, sign-in, no-account mode and the taste pick (row 3.6)

**Nilay's points.** F4: sign-up as well as sign-in; the app is usable without an account. He means a clear "create account" path, and that someone can plan and save before giving a number, keeping it all when they sign up. The design must solve: when to ask for an account, and what moves across.

**T-items designed here.** T7 a short, skippable taste pick (vibes, food, budget, areas), must; T38 the same three taps as at join (food needs, max spend, travel limit), must; T49 one phone normaliser for 07, 01, +254 and 254 numbers, must (built P1 1.15, used P4.2); T11 the sign-in code stays a stand-in on staging (P5).

**What exists now.**
- Phone: `apps/mobile/src/features/onboarding/screens/`. Splash (`FirstOpen.tsx`), welcome with phone, Apple and Google (Apple and Google not switched on) and "Just look around first" (`Welcome.tsx`), number (`Phone.tsx`), code (`Code.tsx`), then four steps: persona, diet and allergies (separate consent), the night (taste tiles, budget bands, up to 5 areas), consents. Location and contacts are asked on first use.
- Web: `apps/web/src/consumer/session/SignIn.tsx`: number, code, first name for a new account. No taste pick.
- Missing: a separate sign-up screen (one flow does both); no-account mode beyond browsing (nothing local moves to the account on sign-up); taste pick on web.
- Spec: `docs/product/11-screens-and-flows.md` screens 1 to 7.

**Data.** `taste_profiles`, `user_sensitive`, `consents` exist (`plan/02-data-model.md`; `apps/api/src/modules/consents/`). Local-to-account move: missing.

**States.** Wrong code; code expired; too many tries; number already used; skipped taste pick; guest from a shared plan link who now signs up; deleting an account (T10).

**Questions to answer.**
1. Where does no-account mode store plans and saves, and what does the move look like?
2. Which actions ask for an account, and with what words?
3. Is the taste pick the same on web and phone?

## 3. Light and dark, the clean-up and the Nairobi art direction (row 3.7)

**Nilay's points.**
- F5: light and dark mode; cleaner, Apple-like. He means a light theme beside dark in both kits, following the phone, with a switch in Me, and tidier spacing, type and cards.
- F6: "Illustrations poor, not Nairobi or Plansy." He means a new art set in a Plansy style drawn from Nairobi scenes (rooftop bars, nyama choma, live music, matatu art), also used for collections.

**What brand v2 fixes** (`brand/v2/BRAND-V2.md`, `brand/v2/tokens.json`, logo rules in `brand/v2/logo/LOGO.md`):
- Name Plansy; line "Everyone's in."; the "bubble p" logo, only the p coloured.
- Colours: Cobalt `cobalt` `#2457F5` is the one action colour; Jacaranda `jacaranda` `#9B3CD9` is for Tilly and Maybe only. Light neutrals from `ink` `#17181C` to `paper` `#F5F6F8`. Dark greys from `grey-950` `#17181C` to `grey-50` `#F3F4F6`.
- Theme roles exist for both themes: `theme.light.*` and `theme.dark.*` (bg, surface, surface-2, line, text, primary, primary-fill, accent and more). In dark, filled buttons use `primary-fill` (Cobalt, white text), after the review in `docs/design/fix-2026-12-04/pdes01/REVIEW-round1.md`.
- Type: the phone's own face at Apple sizes (large-title 34/41 down to caption 12/16); Figtree 700 and 800 only for display moments.
- Space 4 to 64; radius 6, 10, 12, 16, 24 and pill; soft shadows in light, lighter surfaces in dark.
- Motion: 120, 180 and 240 ms; money and booking screens never bounce; Reduce Motion swaps movement for fades.
- Voice: sentence case, one exclamation mark per screen at most, one Cobalt action per screen.

**What exists.**
- Both kits already switch light, dark and system: `packages/ui-web/src/v2/theme.tsx`, `packages/ui-native/src/v2/theme.tsx`. The web app reads the saved theme in `apps/web/app/layout.tsx`.
- Prototype v2 is designed in both themes (`design/prototype-v2/`), with screenshots in `design/prototype-v2/shots/`. Phone-frame before and after shots in both themes: `docs/design/fix-2026-12-04/pdes03/`.
- Art today: `packages/ui-web/src/art/svg.ts` and `packages/ui-native/src/art/svg.ts` draw nine generic kinds (dinner, rooftop, music, comedy, brunch, pool, expo, grill, cafe) as stand-ins for venue photos, through `packages/ui-web/src/components/Art.tsx`. The file still carries the old orange moon palette. Nothing is Nairobi-specific: no nyama choma, no matatu.

**Scenes to draw (from F6).** Rooftop bar at dusk; nyama choma grill and table; live music stage; matatu art (its lettering and colour as pattern, not a copied matatu); plus one per collection (`apps/web/app/(consumer)/page.tsx` lists the six collections today).

**What not to do** (`brand/v2/BRAND-V2.md`, Imagery and Don'ts): no 3D, stock packs or mascots; no gradients in the UI except the app icon and the photo scrim; no coloured glows or confetti; no orange as a second brand colour; no "Nairobi as a costume". Photos lead: real venues, warm light, consented faces only (`design/prototype-v2/PHOTO-DIRECTION.md`). Art must stay small enough for the T50 budget.

**Conflict to settle.** Brand v2 says "Illustration is an accent only: empty states and onboarding." F6 asks for a full art set, also for collections, and art also stands in for missing photos. The design session must propose the new rule for Nilay (section 6, gap 7).

## 4. Trending and social data shapes

All fields below were checked against the code on 8 Dec.

**Trending item, as the app gets it** (`packages/contracts/src/trending.ts`, `TrendingItem`, from `GET /trending` with `TrendingQuery`: `cityId` or `city`, `kind`, `limit` 1 to 50):
- `kind`: "place" or "event"
- `rank`: whole number from 1
- `reasons`: list of `{ signal, count }`, largest first; `signal` is one of save, take, rsvp, link_out, buzz_mention, new_source
- `isNew`: an event found in the last three days
- `place`: a `PlaceCard` or null; `event`: an `EventCard` or null (one of the two)

`PlaceCard` (`packages/contracts/src/places.ts`): `id`, `name`, `category`, `subcategory`, `location`, `areaId`, `priceBand`, `pricePerHeadMinor`, `currency`, `status`, `isClaimed`, `distanceM`. No photo field. `EventCard`: `id`, `title`, `category`, `startsAt`, `endsAt`, `placeId`, `venueText`, `priceFromMinor`, `currency`, `status`, `label` (verified, found, unconfirmed), `lastChecked`.

Made-up example:

```json
{ "kind": "place", "rank": 2, "isNew": false,
  "reasons": [{ "signal": "save", "count": 14 }, { "signal": "take", "count": 4 }, { "signal": "link_out", "count": 3 }],
  "place": { "id": "00000000-0000-4000-8000-000000000001", "name": "Mlima Rooftop (made up)", "category": "drinks",
    "subcategory": "rooftop", "location": { "lat": -1.2650, "lng": 36.8040 }, "areaId": null, "priceBand": 2,
    "pricePerHeadMinor": 180000, "currency": "KES", "status": "open", "isClaimed": false, "distanceM": 1200 },
  "event": null }
```

**Trending queue entry, for admin** (`TrendingQueueEntry`): `id`, `kind`, `itemId`, `cityId`, `title`, `rank`, `score`, `why` (new_event, entered, rising), `reasonText` ("Up from #9 to #2 · 12 RSVPs, 5 saves"), `reasons`, `status` (waiting, published, rejected, ended, withdrawn), `onList`, `createdAt`, `decidedAt`, `decidedHow` (staff, auto), `publishedAt`. Only published entries reach the app.

**Social buzz** (`packages/contracts/src/buzz.ts`; on `Place` and `Event` as `buzz`, and from `GET /places/:placeId/buzz`, `GET /events/:eventId/buzz` as `BuzzResponse { buzz, sheet }`):
- `BuzzField`: `label` (selling_fast, talked_about, saved_on_plansy), `pill` (max 32 characters), `line`, `spoken`, `mentions`, `families` (instagram, facebook, tiktok, ticketing, press, whatsapp, plansy), `asOf`, `ticket` (`{ signal, source, seenAt }` or null; signal few_left, tier_sold_out, extra_date).
- `BuzzSheet`: `title`, `ticketLine`, `families` (`{ family, text }`), `links` (`{ family, source, url, when }`), `footer`.

Made-up example:

```json
{ "buzz": { "label": "talked_about", "pill": "40+ this week",
    "line": "40+ mentions this week · news and guides, Plansy · up from last week",
    "spoken": "40 plus mentions this week on news and guides and Plansy, up from last week.",
    "mentions": 47, "families": ["press", "plansy"], "asOf": "2026-12-08T15:00:00Z", "ticket": null },
  "sheet": { "title": "Where this buzz comes from", "ticketLine": null,
    "families": [{ "family": "press", "text": "6 news and guide pieces" }, { "family": "plansy", "text": "41 people on Plansy" }],
    "links": [{ "family": "press", "source": "a city guide (made up)", "url": "https://guide.example/piece", "when": "2 hours ago" }],
    "footer": "Counts are rounded down." } }
```

**How trending is computed today** (`packages/ranking/src/trending.ts`): each signal is weighted (RSVP 4, Take 3, save 2, new source 2, link-out 1, buzz mention 1), fades by half every 24 hours for events and 48 for places, inside a 7-day window. An item needs a raw count of 5, at least 2 signals, and 3 different people; no signal may give more than 0.6 of the score. A 10-times jump in a day waits for a person; a fallen item stays 3 hours. The hourly job is `packages/ranking/src/trendingJob.ts`, run by the API worker (`apps/api/src/worker/handlers.ts`). Whether it runs on a schedule on staging is P2 2.12.

**T22 method (planned, not built).** T22 (`plan/17`) wants trending as a rise against the place's own normal level and its category's normal level, with an activity floor, and three rows: Trending, New and rising, Reliable. Today's score is an absolute decayed count, so big venues stay on top. Doc 21 also asks for three time lists (now, tonight, this weekend) and an area split (`docs/product/21-trending-and-good-for.md` §1). Neither the three T22 rows nor the time and area lists exist. Planned in P2 2.8 and P3 3.9.

**Computed today and not.** Computed: trending by city and kind; buzz labels hourly from ticket pages, press and forwarded posters, and Plansy saves (`packages/ranking/src/buzzSignals.ts`, `services/warehouse/tonightly_warehouse/buzz_hourly.py`). Not computed: area trending, the T22 rise method, good-for chips, a match score, and any Instagram, Facebook or TikTok count.

**Social sources: planned this sprint, still not computed today** (`DECISIONS.md` #46 and `plan/19` 2.14, both on main).
- TikTok: public trend pages from TikTok Creative Center (2.14 c). 2.14 says to check that Kenya is listed; if it is not, the job says so and the row stays empty.
- Instagram: Instaloader on Nilay's own Instagram account, which he logs in himself on the server (2.14 d). Counts only.
- Guardrail (#46): store venue facts and trend counts only, never reviewers' or posters' names, handles or photos of people. A source tag, provenance and kill switch per source; a takedown within 24 hours.
- Facebook: only a venue's own posts after the venue connects.
- X, Stories, private WhatsApp groups: never used.

So at launch buzz depends on these jobs landing and on Kenya being listed. If they do not, most cards show no buzz and "trending on social media with the numbers" (F7) stays thin. Design for both.

## 5. Short inputs for the other P3 rows

| Row | Inputs |
| --- | --- |
| 3.4 Decision rules (F21, T39; Fable) | Today's rules: `packages/huddle-engine/src/v2/plan.ts`, `packages/huddle-engine/src/decide.ts`, `apps/api/src/modules/plans/loop.ts`; spec `docs/product/04-group-decision.md` ("The fit score", winner rule). Output: winner, reason and runner-up on made-up groups of 1, 3 and 12; organiser confirms, books or overrides |
| 3.5 Tilly and booking (F9, F14, F24, T42 to T47; Fable) | The full table "Tilly as a booking assistant" in `plan/17`; booking screen `apps/mobile/src/features/plan/screens/Booking.tsx`; `apps/api/src/modules/bookings/`; spec `docs/product/07-ai-concierge-and-agents.md`. Free AI hosts FA1 to FA5 (`plan/19` P1). T47 deposits: design only |
| 3.8 Takes (F22, T31, T32) | `apps/api/src/modules/takes/`; `apps/web/app/(consumer)/takes/`; spec `docs/product/06-reviews-and-trust.md`; P0 0.5 own review (not in the repo yet) |
| 3.9 One engine, venue side (T6, T19, T23) | Feeds and search: `packages/contracts/src/discovery.ts`; ranking per feed `docs/product/05-feeds-and-ranking.md`; Explore reasons `docs/product/20-explore-and-things-to-do.md` §4; venue screens `apps/web/app/(venue)/` (mocked); spec `docs/product/10-venue-side.md` |
| B2 Free and paid tiers (design in P3: limits and upgrade screen) | Free: plans, the full group flow, Explore, Tilly with a daily limit. Plansy Plus, as examples only and not decided: more Tilly, priority booking, bigger groups, no promoted items. Design: where the Tilly daily limit shows (counter, "x left today"), what happens at the limit, a clear upgrade screen. Done when v3 shows limits and the upgrade screen. Source: `plan/19` B2 (on main). The B1/B2 decision row for Nilay may not exist yet: `docs/business/08-business-model.md` is not on main and `DECISIONS.md` has no tier-limit row, so mark the numbers "to be decided" |
| B3 Paying for Plus by M-Pesa (design only; Fable) | Design the payment states: choose plan, enter number, waiting for the phone prompt, paid, failed, cancelled, timed out, restore. Nothing live and no money taken until Nilay says yes (`DECISIONS.md` #40 and the payments rule). Money screens never bounce (brand v2 motion). Source: `plan/19` B3 (on main) |
| 3.10 Test set (T8, T30, T48) | 50 real Nairobi asks (15 in Swahili, Sheng or mixed; one protest-day ask) and 20 booking scripts (book, change, cancel, declined, waitlist). Ten worked asks to start from: `docs/product/20-explore-and-things-to-do.md` "Ten worked Asks" |

## 6. Gaps and open questions for Nilay

| # | Gap or question | Recommendation |
| --- | --- | --- |
| 1 | `plan/18` (free-source plan) is still not in the repo, but #46 and `plan/19` 2.14 name the sources (Crawlee and Crawl4AI, Google Maps public pages, TikTok Creative Center, Instaloader) | Design every block for "no data yet" first; data blocks marked "planned", citing 2.14 |
| 2 | P0's own review (0.5) and P0 research results are not in the repo; P3's gate is "P0 research" | Start P3 on this file; add P0 findings when they land |
| 3 | No photos in the card contract; free photos come in P2 2.4 | Design with photo and with art fallback; art must look finished, not "No photo yet" |
| 4 | F7 asks for social numbers; doc 19 rounds counts down ("40+") and shows nothing below its thresholds | Keep rounded counts (honest, harder to game); show the row only when it has items |
| 5 | The plan page specs (`docs/product/04-group-decision.md`) differ from F12, F13, F18, F20: slots only under "More options", one pitch each in Simple mode, swipe app-only, no Join and pitch, no second best | Nilay's points win; P3 rewrites doc 04's flow after he approves v3 |
| 6 | Sign-up is one flow with sign-in; no-account mode only browses | Design a no-account mode that stores plans and saves on the phone and moves them at sign-up (F4) |
| 7 | Brand v2 says art is an accent only; F6 asks for a full Nairobi art set | Ask Nilay to widen the rule to collections and photo stand-ins, still flat, ink line and one fill |
| 8 | Streaks and countdowns: decision 43 asks for them, doc 22's never list bans them (`docs/product/22-habit-loop.md`, Questions for Nilay) | Weekly crew streak only, no loss words, as doc 22 recommends; Nilay decides |
| 9 | `plan/17` marks T27, T31, T36, T39, T41 as spill; `plan/19` says only five things move and places them in P4 late | Treat them as this sprint (`plan/19` is newer); design them lightly |
| 10 | Visited and want-to-go rows have data but no feed | Add both feeds to the one engine (3.9) |
| 11 | Instagram and TikTok trend jobs (2.14 c, d) may not land by the build, and TikTok Creative Center may not list Kenya | Design each social row to work with only Plansy, press and ticket buzz; add TikTok and Instagram counts when the jobs run; label the source on every number |
| 12 | U1 shows ratings. `docs/product/19-social-buzz.md` ("Never used") says Google ratings are never stored or shown; `docs/product/21-trending-and-good-for.md` never reads them for good-for. #46 and 2.14 b plan Google Maps ratings | #46 is newer and wins. Show outside ratings with their source and "checked on" date, never in good-for or trending; Nilay confirms; docs 19 and 21 are updated after |
