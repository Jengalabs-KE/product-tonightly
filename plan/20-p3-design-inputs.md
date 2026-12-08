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
| No real people's data | Made-up names, faces, phone numbers and plans only, in the prototype and in demo plans | `CLAUDE.md` rule 2 |
| Nothing paid | No paid fonts, photo packs, map tiles or services. Stand-in photos are labelled | `CLAUDE.md` rule 3; `plan/19` "Rules for the week" |
| Name is Plansy | Never "tonightly" on any screen. Tabs: Today, Explore, Plans, Crews, You | F1; `brand/v2/BRAND-V2.md` |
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
| Trending on social, with numbers | Partial. Shape and routes exist; no screen reads them; Instagram waits for Meta review; TikTok has no free route | `packages/contracts/src/buzz.ts`; `GET /places/:placeId/buzz`; P2 2.8 and plan/18 (missing) |
| What's on nearby | Exists (events, right now); event data is thin | feeds `events_tonight`, `right_now`, `nearby` (`packages/contracts/src/discovery.ts`); events from Ticketsasa, Mookh, Quicket planned P2 2.6 |
| Visited | Data exists, no row or feed | `visits` table (`plan/02-data-model.md` §8); `apps/api/src/modules/seen/`. A feed is missing |
| Want to go | Data exists, no row or feed | `saves` and `collections` (`plan/02-data-model.md` §8); `apps/api/src/modules/saves/`. A feed is missing |
| Our picks | Missing (editorial lane) | T29, planned P2; Tilly's picks run on a fixture (`apps/mobile/src/features/tonight/picks/port.ts`) |
| Friends' activity (Seen) | Exists | feed `friends`; `apps/mobile/src/features/seen/` |
| Reason line and match score | Partial: feed items carry a `reason` bag, no match score | `FeedItem` in `packages/contracts/src/discovery.ts`; one engine planned P3 3.9 and P3b 3b.2 |
| Photos | Missing | T2, planned P2 2.4 |
| Area advisory | Missing | T30, planned P2 |

**States.** Empty (new city, no activity: trending says so; editorial lane fills the gap); loading (row skeletons, as on the phone today); error (a row fails alone, "This is the list we had", as on the phone today); guest (no live plan, no visited, no want to go: show what a guest sees instead); offline and low data (stale lists kept, no photos in low-data mode).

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
| Place photos | Missing | T2, P2 2.4 |
| Reviews | Our Takes exist; outside reviews planned | `apps/api/src/modules/takes/`; P2 2.7 |
| Social buzz on the page | Exists (shape and route), unused | `BuzzField`, `BuzzSheet` in `packages/contracts/src/buzz.ts` |
| Good for chips | Planned in spec, not built | `docs/product/21-trending-and-good-for.md` §5 and §7 |
| Booking status (T44) | Missing | P3 3.5, P4.5 |
| "Checked <date>" | Exists as a field | `lastVerified`, `lastSeen` on `Place`; `lastChecked` on `EventCard` |
| Collections | Exists, broken | feed `collections`; fix P1 1.4 |

**States.** Empty search ("words not matched" chips exist in `apps/web/app/(consumer)/search/`); no results in an area; map with no pins; loading; error per row; guest (Book with Tilly and Add to plan ask for sign-in or start no-account mode); offline (map tiles fail: show the list); low data (map off by default?).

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

**Data.** Plans, members, slots, pitches, votes, private needs, results: exist (`plan/02-data-model.md`; `packages/contracts/src/plans.ts`). Crews: exist (`apps/api/src/modules/crews/`). Contact matching: missing route. Pitch search: `GET /search`. Social posts on swipe cards: buzz links only (`BuzzSheet.links`); no post images.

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
