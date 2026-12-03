# Plansy UI: Explore, Tilly, suggestions, booking and social buzz

3 Dec 2026. Design plan for the screens. Corrected after review round 1 (`.review/puiplan-r1.md`). Nothing here is built by this plan yet.

**What Nilay asked (3 Dec):** "Ensure the UI represents all the Explore features, the AI assistant, suggestions at your fingertips, and also the booking, and exploring to find on social media what people are talking about."

**What this document gives:** every screen and state those five areas need, on the phone and the web (part 1); what goes on each one and how it looks in prototype v2 (part 2); the gaps, ranked by what brings people back (part 3); 42 build rows (part 4); and the honest-design rules every row must pass (part 5). Open questions for Nilay are at the end, each with a safe default that applies until he answers.

**Row ids.** The rows are `pui01` to `pui23` and `pui25` to `pui43` (`pui41` to `pui43` were added in review round 2). The hold row of the first draft is withdrawn (pui24 is withdrawn: holds belong to `plan/12` G6 and G8). Ids are never reused or renumbered.

**Read with:**
- Prototype v2 and its kit: `design/prototype-v2/README.md`, `KIT.md`, `shots/`. Approved by Nilay on 2 Dec (DECISIONS #41).
- The Explore spec: `docs/product/20-explore-and-things-to-do.md` on `oracle/pex02-spec-mac` (the one Explore request, the six windows, the ten kinds, the reason codes). It is not on `main` yet and its review (`pex03`) is not done.
- The Explore and Tilly plan: `plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md` on `oracle/tonightly-explore-plan-mac` (rows `pex40` to `pex43` and `pex48` are its screens).
- The engagement plan: `plan/EXPLORE-ENGAGEMENT-2026-12-03.md` on `oracle/tonightly-engage-plan-mac` (`pex109` "Plan this", `pex111` and `pex140` the Thursday ideas, `pex142` honest design as tests).
- Social buzz: `docs/product/19-social-buzz.md`. The trending contract: `oracle/pltrend` (in review).
- The booking agent: `services/agents/src/booking/DESIGN.md` and `state-machine.ts` on `oracle/p10b29-rev2-mac` (24 states, `BOOKING_STATES`, and `TRACKER_TEXT`: what the tracker says for each). Not on `main` yet.
- The group loop: `plan/12-group-loop-build-out.md` (GD-5 holds, GD-18 first contact, G6 the plan screens with the hold sheet, G8 the agent's hold).
- The re-skin: `oracle/plskin` (not merged) and `plan/13` rows UI-2a and UI-2b.

**How this fits the other rows.**
- The `pex` plan queues the Explore kit parts (`pex40`: time switch, kind chips, why line, why sheet, source line), Explore on the phone (`pex41`) and the web (`pex42`), Ask on the web calling Tilly (`pex43`) and Share to Plansy (`pex48`). This plan does not repeat those.
- `oracle/plskin` already moves the phone shell, the tabs, Tonight, Explore, place, event and Ask onto the v2 look. That is the work `plan/13` calls UI-2a (and part of UI-2b: Me, settings, Takes, onboarding). This plan does not repeat it. `pui01` is cut to what plskin leaves.
- The engagement plan owns "Plan this" in one tap (`pex109`), the Thursday ideas (`pex111`, `pex140`) and the word, switch and reach tests of honest design (`pex142`). This plan builds on them. See "What the other plans must change" at the end.
- `plan/12` owns holds: G6 owns the hold sheet and G8 the agent's hold. This plan builds no hold.
- This plan adds what those leave out: the missing v2 kit parts, the good-for chips, the card anatomy, "What people are talking about", Tilly from every screen, the suggestions on Today, the booking flow from a suggestion, the thing-to-do page, and the web side of each.

## The state of things, in five lines

1. **The prototype is ahead of the apps.** Prototype v2 has 90 screens in Cobalt. On `main` the apps still draw with the old kit (Dusk, Glow, Flare) and the old tabs (Tonight, Explore, Plan, Activity, Me).
2. **The v2 kit is merged, is small, and no app file on `main` imports it.** `packages/ui-native/src/v2` and `packages/ui-web/src/v2` have the Cobalt tokens, `Button`, `GlassButton`, `Tag`, `Skeleton`, `PhotoCard`, `PlaceCard`, `EventCard`, `TrendingCard`, `TabBar`, `SearchField`, `Sheet`, `Shelf`, `GroupedList`, `LargeTitleHeader`, `EmptyState`, `LoadingState` and `TodayFeed`. They have **no** chip, segmented control, toast, error state, offline bar, composer, field, switch, stepper, step bar or callout, and the tag tones are `neutral, live, new, glass, tilly` only. `pui29` adds the missing parts.
3. **The re-skin is done on a branch, not on `main`.** `oracle/plskin` puts the shell, tabs (with the decision 41 labels), Tonight, Explore, place, event and Ask on v2, and builds stand-ins for the missing kit parts in `apps/mobile/src/shell/ui.tsx`.
4. **The engine is mostly there.** Tilly answers (with posters on the phone; **voice is off**: the sheet says "Voice is coming soon. Type your Ask instead."). Explore feeds, place, event, plan and night screens are built. The booking screen on the phone already has the request, the self routes ("They said yes", "They said no"), the counter-offer, cancel, and re-plan with a quick re-vote. A Thursday nudge to each crew's organiser is built, with an opt-out. The buzz parts (`BuzzPill`, `BuzzLine`, `BuzzSheet`) exist in both kits but no screen shows them.
5. **The missing pieces are the ones people would feel:** a "when" switch, reasons on every card, Tilly from any screen, suggestions on Today, "what people are talking about", and a booking flow that keeps you informed from tap to table.

---

## Part 1. Screen inventory

**Legend.** *Proto:* the screen id in prototype v2 (`shots/<id>-light.png`), or "no". A name marked "(shot)" is a picture of a screen, not a screen id; a name marked "(kit helper)" is a part, not a screen. *Built:* where it is in the apps on `main` (mobile `apps/mobile/src/features/…`, web `apps/web/app/(consumer)/…`), or "no". *Status:* **Missing** (nothing anywhere), **Proto only** (designed, not built), **Built, old kit** (works, but on the old kit and look), **Partial** (some of it built), **New design** (designed first in this document, or changed from the approved shot), **Off** (built as a "coming soon" notice). Every screen needs light and dark; the web needs 1440 and 390.

### 1a. Explore

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| E1 | Explore home: Tilly bar, time switch, kinds, good-for chips, list. **This plan redraws it** (list first, map behind a button; see 2.1 and Q10) | `explore` (map first, list sheet), `explore-up` (list pulled up: Nearby / Trending / Collections; no time switch) | `explore/ExploreScreen.tsx` (search, chips, list or map, feed rows; no Ask bar, no time switch) / `explore/` (place search, map) | New design | `pex41`, `pex42`, `pui07`, `pui39` |
| E2 | Time switch: Now, Today, Tonight, Tomorrow, This weekend, Pick a day (six, as spec 20) | no | no on `main`; six pills on `oracle/pex40-build-mac` (old kit look) | New design | `pex40`, `pui30`, `pex41` |
| E3 | Kinds: Places, Events, Things to do; the ten thing-to-do kinds | no (category chips only) | chips for categories | New design | `pex40`, `pui30`, `pex41` |
| E4 | Good-for chips (kids, groups, outdoors, on a budget; and dates, after work, sundowners, birthdays if Q8 says so) | no | "Good for dates" chip in search only | New design | `pui04`, `pui07`, `pui39`; `pui31` to `pui33` |
| E5 | Trending shelf, with buzz labels | `explore-up` (Trending), `tonight-feed1` (shot) | no on `main`; "Trending now" on `oracle/pltrend` (stays until Q16; it has no buzz label) | Proto only | `pui38`, `pui39`; data `pui42`; `pui43` (held on Q16) |
| E6 | Window header line ("Tonight, Sat 5 Dec, 17:00 to 05:00 · All of Nairobi") and weather line | no | no | New design | `pex41` |
| E7 | Loading | `explore-loading` | yes, old kit | Built, old kit | `pex41` |
| E8 | Empty: nothing in this window | `explore-empty` (filters) | yes, old kit | Partial | `pex41` |
| E9 | Empty: "Today's daytime is over" with Tonight and Tomorrow | no | no | New design | `pex41` |
| E10 | Error and offline | `search-error` style | yes, old kit | Built, old kit | `pex41` |
| E11 | Location off: "Location is off, so this is all of Nairobi" | `right-now-error`, `perm-location` | partial | Partial | `pex41` |
| E12 | Filters sheet | `filters` | `explore/components/FiltersSheet.tsx` | Built, old kit | `pex41` |
| E13 | Map with photo pins and list sheet | `explore` | `explore/components/AreaMap.tsx` / `/map` | Built, old kit | `pex41` |
| E14 | Search results | `search`, `search-empty`, `search-loading`, `search-error` | `search/` / `/search` | Built, old kit | later kit move |
| E15 | Collections and a collection | `collection` (+3 states) | feeds / no | Partial | later kit move |
| E16 | This weekend list | `weekend` (+3 states) | feed / `/events` | Partial | `pex41`, `pex42` |
| E17 | Right now | `right-now` (+3 states) | feed strip | Partial | `pex41` |
| E18 | Web Explore at 1440 and 390 | no (only `web-home`, `web-place`) | `/explore`, `/events`, `/map` | Partial | `pex42`, `pui39` |
| E19 | Thing-to-do page: facts, sources, day parts, how to book, the place it belongs to (spec 20: `GET /activities/:activityId`) | no | no | **Missing** | `pui34`, `pui35` |
| E20 | Day picker behind "Pick a day" | no | no (the `pex40` switch only calls `onPickDay`) | **Missing** | `pui36`, mounted by `pex41` and `pex42` |
| E21 | Area picker behind "Westlands · change" | no | location parts only (`explore/components/LocationParts.tsx`) | Partial | `pui36`, mounted by `pex41` and `pex42` |
| E22 | The Tomorrow window (a day and a night, as Today and Tonight) | no | no on `main`; a pill on `oracle/pex40-build-mac` | New design | `pex40`, `pui30`, `pex41` |
| E23 | "Hidden from your suggestions": the list of things you hid, each with Undo | no | no | **Missing** | `pui37` |

### 1b. Cards and detail

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| C1 | Place card: photo, name, meta, 2 reasons, friends or rating, one tag. **This plan adds action buttons to the card** (no prototype card has any; see 2.2 and Q11) | `ask`, `search`, `explore-up` rows | kit `PlaceCard` (one `why` string) | New design | `pui03` |
| C2 | Event card: time line first, price, tickets source, friends going | `weekend`, `event` | kit `EventCard` (no reasons) | Partial | `pui03` |
| C3 | Thing-to-do card: how long it takes, day part, price, "Good with kids" | no | no | New design | `pui03` |
| C4 | Card flags that win: Sold out, Cancelled, Not re-checked yet, Hours may be out of date | `event-empty`, `event-error` | partial (`stale`) | Partial | `pui03` |
| C5 | Why this? sheet: every reason, sources with links and check times, Not for me, personalisation switch | no (Ask has "How I searched") | no on `main`; on `oracle/pex40-build-mac` | New design | `pex40`, `pui30`, `pex41` |
| C6 | Buzz pill on a card | `explore-up`, `tonight-feed1` (shot) | kit only, unused | Proto only | `pui04`, `pui38` |
| C7 | Place page with buzz line | `place`, `buzz-place` | `place/PlaceScreen.tsx` / `/places/[placeId]` | Built, old kit (no buzz) | `pui08`, `pui09`; data `pui41` |
| C8 | Event page with tickets and "Selling fast" source | `event` (+3 states) | `event/EventScreen.tsx` / `/events/[eventId]` | Built, old kit | `pui26` |

### 1c. What people are talking about (social buzz)

| # | Screen or state | Proto | Built | Status | Row |
| --- | --- | --- | --- | --- | --- |
| S1 | "What people are talking about" shelf, on Explore **and on Today** | `tonight-feed1` (shot: Trending in Nairobi) | no on `main`; `TrendingNow` on `oracle/pltrend` (Explore and Tonight), with no buzz data | Partial | `pui38` (phone, both places), `pui39` (web Explore); data `pui42` |
| S2 | "What people are talking about" full page | no | no | **Missing** | `pui08`, `pui09` |
| S3 | Why it's buzzing sheet: one line per source family with its count and link | `buzz`, `buzz-place` | kit `BuzzSheet`, unused | Proto only | `pui08` |
| S4 | Selling fast: the seller's own words, with when we checked | `explore-up` row | kit only | Proto only | `pui08`, `pui26` |
| S5 | Fresh posts from venues' official accounts (after Meta approval) | no | no | **Missing** | later: after `pex50` (not in these rows) |
| S6 | Thin week: "Not much talk yet this week" | no | no | New design | `pui08` |
| S7 | Before Meta approval: the plain note that Instagram is not counted yet | no | no | New design | `pui08` |
| S8 | Loading, error, offline | no | no | New design | `pui08` |
| S9 | "Why no buzz label?" help page | no | no | New design | `pui08` |
| S10 | Web page at 1440 and 390 | no | no | **Missing** | `pui09` |

### 1d. Tilly anywhere

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| T1 | Tilly bar on Today and Explore | `tonight` ("Ask Plansy" field) | the old kit's `AskBar` on Tonight (`tonight/TonightScreen.tsx`); not on Explore | Partial | `pex41`, `pui01` |
| T2 | Tilly button in the nav bar of every other screen | no | no | New design | `pui05`, `pui10` |
| T3 | Tilly sheet: context chip, suggestion tray, composer (photo, link; no mic) | `tilly` (full chat) | `ask/AskScreen.tsx` (full screen) | Partial | `pui05`, `pui10` |
| T4 | Ask answers: "My pick", "How I searched", one big card, two rows, trust labels | `ask` | yes / `/ask` (own search, does not call Tilly) | Built, old kit (phone); web is `pex43` | `pex43` |
| T5 | Ask loading ("Tilly is looking"), and "Looking live" row | `ask-loading` | yes | Built, old kit | later kit move |
| T6 | Ask nothing found: closest things, what to loosen | `ask-empty` | yes | Built, old kit | later kit move |
| T7 | Voice: listening, writing it down, not clear, mic off | `take-voice` (for Takes) | `ask/voice/VoiceSheet.tsx` shows "Voice is coming soon. Type your Ask instead."; no microphone is asked for / no | **Off** (phone and web) | later: when a free on-device speech module exists (Q5) |
| T8 | Paste a link: reading, read, refused (private address, login page) | no | no | New design | `pui11` |
| T9 | Social or Google link: "I can't open that link. Send a screenshot instead." | no | no | New design | `pui11` |
| T10 | Poster or screenshot: reading, check what we read, could not read | `submit-event` (+2 states) | `ask/poster/PosterSheet.tsx` | Built, old kit (phone) | `pui11` |
| T11 | Share to Plansy from another app | no | no | **Missing** | `pex48` |
| T12 | Live look-ups used up: "I've used today's live searches" | `ask` quota line | yes | Built, old kit | later kit move |
| T13 | Tilly on the web: side panel at 1440, sheet at 390, "/" opens it | no | no | **Missing** | `pui06`, `pui12` |
| T14 | Tilly on WhatsApp | `whatsapp` | no | Proto only | not in this plan |

### 1e. Suggestions at your fingertips

| # | Screen or state | Proto | Built | Status | Row |
| --- | --- | --- | --- | --- | --- |
| G1 | Today: "Tilly's picks for tonight" (3 cards with reasons) | `tonight` (Tonight near you shelf) | Tonight "for you" items, no reasons | Partial | `pui13` |
| G2 | Today, first run: one shelf, one question in context | `tonight-new` | onboarding first-open | Partial | `pui13` |
| G3 | Thursday weekend plan: the card on Today (Thu 12:00 to Sat 12:00) | no | the card: no. The push: **built** (`services/notify/src/producers/thursday-nudge.ts`: one nudge a week to each quiet crew's organiser, with an opt-out) | Partial | `pui14` (the card and page; it does not wait for `pex111`); `pex111`, `pex140` (the nudge's ideas) |
| G4 | Weekend plan page: Fri night, Sat day, Sat night, Sun day, one pick each, swap, Plan this | no | no | **Missing** | `pui14` |
| G5 | After a save: toast, then a tray "3 more like this" | toast (kit helper) | no | **Missing** | `pui15` |
| G6 | Crew page: "Ideas for this crew" (fits everyone, no personal reasons) | `crews` (favourites, try next) | no crew page on `main` (`apps/mobile/app/crew/[crewId]/` holds only `new-plan.tsx`) | Proto only | `pui16` |
| G7 | Not for me: hide, undo toast | no | no | New design | `pui03`, `pui37` |
| G8 | Suggestions switched off (personalisation off): plain list, says why | no | no | New design | `pui13` |
| G9 | Web home picks and weekend plan | `web-home` (live plan + one shelf) | `/` home | Partial | `pui17` |

### 1f. Booking from a suggestion

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| B1 | Book from a suggestion: the booking sheet opens filled in | `booking` (from It's on) | `plan/screens/Booking.tsx` (from a plan only) | Partial | `pui19` |
| B2 | The booking sheet shows the same reasons as the card | no | no | New design | `pui19` |
| B3 | "How the ask is sent" and "What the venue reads" (GD-18) | `booking` | partial ("Checking how {venue} takes bookings", the message text) | Partial | `pui19` |
| B4 | Hold a table while the crew decides | no | no | **Missing** | not in this plan: `plan/12` G6 (the hold sheet) and G8 (the agent's hold) |
| B5 | Tracker: one line for each of the 24 states; loading, error and empty | `booking-tracker`, `booking-tracker-loading`, `booking-tracker-error`, `booking-tracker-empty` | partial (the phone has its own shorter state list, `plan/data/booking.ts`) | Partial | `pui20` |
| B6 | Venue offered another time: "They can do 9:00pm. Take it?" | `re-plan` | **built** (`Booking.tsx`: "They can do … Take it?", `take-counter`) | Built, old kit | `pui21` (moves it) |
| B7 | Venue asked a question / deposit / our team is checking | no | no | **Missing** | `pui21` |
| B8 | Booked: the moment and the pass | `booked`, `its-on` | partial (`Booking.tsx` "You're booked.", `Result.tsx`) | Partial | `pui22` |
| B9 | Change time or size, running late, cancel | `running-late` | cancel booking and cancel request: **built**. Change and running late: no | Partial | `pui22` |
| B10 | Declined, no reply, could not send, venue stopped: options | `re-plan` | **built** (`Booking.tsx` Re-plan: book the runner-up, quick re-vote for 10 minutes, "Contact … myself") | Built, old kit | `pui23` (moves it) |
| B11 | Event tickets: link out to the seller, with source and check time | `event` | partial | Partial | `pui26` |
| B12 | Web booking at 1440 and 390 | no | venue side only | **Missing** | `pui25`, `pui40` |
| B13 | Back from the self route: "They said yes" / "They said no" (GD-18 makes this the route for most venues) | no | **built** (`Booking.tsx`: `they-said-yes`, `they-said-no`) | Built, old kit | `pui19` (keeps it) |
| B14 | Refused before sending: too close to the time, late at night (queued for 9:00am), outside desk hours, no confirmed number | no | partial (`Booking.tsx`: too soon gives the call route with its reason) | Partial | `pui19` |
| B15 | After the night: `completed` and `no_show` (the tracker is gone; no words in the source) | no | no | **Missing** | `pui20` |

### 1g. Plans with friends

| # | Screen or state | Proto | Built | Status | Row |
| --- | --- | --- | --- | --- | --- |
| P1 | "Plan this" from a card: the item lands pitched in a plan | `place` ("Pitch to Friday dinner") | `plan/screens/Pitch.tsx` | Partial | `pex109` (the tap and the plan), `pui18` (the other entry points and the shared-screen rules) |
| P2 | New plan, Let Tilly pick, pick 2 or 3, share, plan home, It's on | `new-plan`, `plan-options`, `plan-share`, `plan-home`, `its-on` | `plan/screens/*` / `/plans/*` | Built, old kit | later kit move |
| P3 | Full Huddle (In, Maybe, Pass) | `huddle` | `plan/screens/Vote.tsx` | Built, old kit | later kit move |
| P4 | Guest link (no app) | `guest`, `guest-done` | `/p/[code]` | Built, old kit | later kit move |
| P5 | Tilly's picks for a plan (no personal reasons, hard limits applied quietly) | `plan-options` | partial | Partial | `pui16` |

**Count:** 84 screens and states (23, 8, 10, 14, 9, 15, 5). By the status column: 14 **Missing**, 20 New design, 6 Proto only, 25 Partial, 18 Built on the old kit, 1 Off. Of the 14 Missing, three are not built by this plan's rows: S5 (after `pex50`), T11 (`pex48`) and B4 (`plan/12` G6 and G8).

**Prototype screens in these areas with no line above, on purpose:** `ask-error`, `tilly-error`, `take-voice-error` and `explore-error` (error states of screens already listed; the rows that build those screens shoot them), `suggest` and `deciding` (plan flow, later kit move), `notif-settings` (the Thursday switch lives there; `pui14` links to it), `web-home-390`, `web-place-390` (the 390 shots of G9 and C7) and the three Android screens (Q14).

---

## Part 2. What goes on each screen

### 2.0 Shared look (all screens)

From prototype v2's kit (`KIT.md`). Every row in part 4 follows it.

- **Colour.** Cobalt (`--primary-fill` #2457F5) for the one filled button on a screen, links and selected states. Jacaranda (`--accent`) **only for Tilly** (and Maybe in the Huddle). Status colours only as small text (`--success-text`, `--warning-text`, `--error-text`) on soft fills. Buzz is never Jacaranda and never a red "hot" colour, so it never looks like an ad. Where the pill sits and its tone wait for Q12; until then it follows spec 19 (under the title line, a neutral colour), as the built kit draws it.
- **Type.** The phone's own font at Apple sizes. Large title 34/41 bold at the top of a tab. Card titles 17/22 semibold. Second lines and reasons 15/20 (secondary colour); meta lines 13/18 (`.fn`). Freshness and source lines 12/16 (`.cp`). Figtree only for "You're booked." and big moments. Caption 12 is the floor.
- **Shape.** Radius 12 (lists, inputs, thumbnails), 16 (cards, photos), 24 (sheets, hero), capsule (chips, tags). Sheets have a grabber, close on the left, one plain action on the right.
- **One of each.** One filled button per screen. **At most one tag per card.** At most 2 reasons per card.
- **Dark mode** is designed night-first: lighter surfaces for depth, photo glow behind the big moments.
- **States.** The prototype's kit names `skeleton`, `emptyState`, `errorState`, `offlineBar` and `toast`. The **app** kits on `main` have only `Skeleton`, `EmptyState` and `LoadingState`. The error state, the offline bar, the toast, the chip, the segmented control, the field, the switch, the stepper, the step bar, the callout and the `pri` and warning tag tones come with `pui29`. Until `pui29` is merged no app row can meet "v2 kit parts only".
- **Touch.** Every tap target at least 44 by 44 points. Every icon button has a label for screen readers.
- **Contrast.** Text at least 4.5:1; controls and the selected chip's edge at least 3:1. `passesAA` is exported by the old kit index today; `pui29` exports it from `v2`.

### 2.1 Explore home (E1 to E13, E20 to E22)

**Job:** answer "what can we do, and when?" in one glance, for any time of day.

**This is a new design, and it waits for Q10.** The approved `explore` shot is map first: a full-screen map, a glass search field and filter chips, and a list sheet. `explore-up` has the Nearby, Trending, Collections switch that decision 42 names. The layout below is list first, puts the map behind a button and drops that switch. **Until Nilay answers Q10, `pex41` builds the approved layout** (map first, list sheet, the decision 42 switch kept), and the parts below (Tilly bar, time switch, window line, kinds, good-for chips, the shelf) sit at the top of the list sheet in the same order.

**Top to bottom (phone), as proposed:**
1. **Large title "Explore"**, with the area under it ("Westlands · change"). Collapses on scroll. "change" opens the area picker (E21, `pui36`).
2. **Tilly bar.** A search field with a sparkle in Jacaranda, placeholder "Ask Tilly: rooftop for 6 on Friday…". Typing a place name searches; typing a sentence asks Tilly (one field, as built in the Ask bar). **No mic button** while voice is off (2.4).
3. **Time switch.** One scrolling row of six pills, as `pex40` built it: **Now · Today · Tonight · Tomorrow · This weekend · Pick a day**. Pills, not a segmented control: six labels do not fit one segmented control at 390 points. "Pick a day" opens the day picker (E20, `pui36`). `pui30` moves the pills onto v2 tokens and adds a `windows` prop so a screen can show fewer of them. All windows follow spec 20 part 2, in city time. The spec sets no default window; this plan proposes Now before 17:00 and Tonight from 17:00 to 05:00 and raises it for the spec's review (`pex03`). Which windows show is Q1.
4. **Window line.** One footnote line: "Tonight, Sat 5 Dec, 17:00 to 05:00 · Near you". When location is off: "All of Nairobi. Location is off · Turn on". When there is a fresh forecast: "Dry evening, 21°. Weather: MET Norway".
5. **Kinds.** Three chips: **Places · Events · Things to do**, any mix, all on by default. When "Things to do" is the only one on, a second chip row shows the ten kinds (Outdoors, Wildlife, Sights and culture, Active and sport, Games and fun, Classes and making, Wellness, Family and kids, Shows and screens, Views and sundowners).
6. **Good-for chips.** One scrolling row headed by a small "Good for" label. **Four chips until Q8 is answered**, because only these four have a field in spec 20: **Kids** (`filters.kids`), **Groups** (`filters.groupSize`; asks how many with a stepper in a small sheet), **Outdoors** (`filters.setting: outdoor`), **On a budget** (`filters.pricePerHeadMax`; opens the price chips). Dates, After work, Sundowners and Birthdays have no field, tag or reason code in the spec; they come only if Q8 says so, with `pui31` (spec), `pui32` (server) and `pui33` (the chips). The selected chip uses the kit's one look: ink fill with light text (`KIT.md`).
7. **What people are talking about** (shelf, only when at least 3 items have a buzz label in the window): title 2 header with "See all", then 3 compact ranked rows as in `explore-up` (thumbnail, name, meta, buzz pill, source line). **Until Nilay answers Q16 it sits directly below `oracle/pltrend`'s "Trending now" part, which stays** (they are two different scores, spec 19: rising on Plansy, published by a person, against talk in the last 7 days). Its rows come from the `pui42` list, not from the trending contract. See 2.3.
8. **The list.** Cards from the Explore request (2.2), events first in Tonight. "3 left out over your budget" as a footnote at the end, seen only by you.
9. **Map** button (top right) flips to the map with photo pins and the list as a sheet at the medium detent (as `explore`).

**Main action:** tap a card (opens the place, the event or the thing-to-do page, E19). Whether cards also carry Book or Get tickets, Plan this and Save buttons is Q11; until answered they do not (2.2). Explore home has no filled button in normal use; the one exception is the "Today's daytime is over" state below.

**Web (1440):** the same order in a two-column page: Tilly bar and time switch across the top; kinds and good-for chips in a left rail; cards in a 3-column grid; the talked-about shelf as a right rail. At 390 it is the phone layout. `pex42` builds the page; `pui39` adds the good-for chips and the shelf.

**States:**
- **Loading:** the header and switch draw at once; the list shows 3 card skeletons; the talked-about shelf is not drawn until it has data (no empty shelf).
- **Empty window:** "Nothing on near you tonight." with the closest things from the reply's `empty` field as one row ("Tomorrow night: 12 things in Westlands") and one tinted button "Ask Tilly instead".
- **Today after 17:00:** "Today's daytime is over." Two buttons side by side: Tonight (filled) and Tomorrow (tinted).
- **Filters too tight:** "No match for these filters." with each active filter as a removable chip.
- **Error:** the kit error state (`pui29`), "Couldn't load Explore. Try again." The time switch still works.
- **Offline:** the kit offline bar (`pui29`) with the time of the saved list; the switch greys out windows not saved.

### 2.2 Place, event and thing-to-do cards (C1 to C5)

One card anatomy for all three kinds. The kit's "a card has a name, one meta line and one social or rating line" rule, with one extra line for reasons.

| Line | Place | Event | Thing to do |
| --- | --- | --- | --- |
| Photo (16 radius, 4:3 on Explore, 44 or 72 thumbnail in lists) | Venue photo; "No photo yet" tile when none | Poster or venue photo | Photo |
| Title (17/22 semibold) + verified seal | "Lantern House" ✓ | "Jazz on the Terrace" | "Karura Forest walk" |
| Meta line (secondary), `.tnum` for numbers | Rooftop grill · Westlands · KSh 1,800 a head | **Sat 20:00** · Lantern House · KSh 1,000 | About 2 hours · Muthaiga · Free |
| Reasons (15/20; up to 2, from spec 20's codes, joined by " · ") | Open till 23:00 · 12 minutes from you | Starts in 40 minutes · 2 friends are going | Good for a Saturday morning · Dry morning, good for outdoors |
| Social or rating line (13/18) | Faces (20 px) + "Wanjiru went", or ★ 4.6 Plansy (58) | Faces + "Kamau and Nia going" (only friends who allow it) | ★ 4.5 Google (860) |
| The one tag (top right on the photo, glass) | See the rule below | | |
| Actions (**new design, Q11**) | Book · Plan this · Save | Get tickets · Plan this · Save | Directions · Plan this · Save |

**The action row is a new design and waits for Q11.** No card or row in the approved prototype has action buttons: you tap the card to open it. **Until Q11 is answered the card has no action row.** Book, Get tickets, Plan this and Save are on the place, event and thing-to-do pages (as today) and in the card's "…" menu. `pui03` builds the action row as a slot that is off by default.

**The one-tag rule, in order (the first that applies wins):** a warning (Sold out, Cancelled, Not re-checked yet, Hours may be out of date) → Unconfirmed → the buzz pill (Talked about, Selling fast, Saved on Plansy) → New this week. "Verified" is a small seal after the name, not a tag. A warning card never shows buzz (`buzzAllowedWith`, built).

**Good-for on cards.** A good-for tag is not drawn on the card (it would break one tag per card). With the four chips of 2.1 the reason comes from codes spec 20 already has (for Kids: `kids.ok`, "Good with kids"). A reason such as "Good for dates" needs a new reason code (`goodfor.match`) and a good-for tag set that spec 20 does not have: Q8, `pui31`, `pui32`.

**Friends.** Named only when each friend allows it; otherwise "2 friends are going". Personal reasons (friends, taste, distance) show only to you, only with personalisation on, and never on a shared screen (plan, guest link, vote).

**Long press or "…"** opens: Why this?, Not for me, Share, Report a problem (and, until Q11, Book or Get tickets, Plan this, Save).

**Why this? sheet (C5).** Sheet at the medium detent: title "Why Tilly showed this"; every reason as a row with an icon; "Where this came from" group with each source, its link and "checked 2 hours ago"; then **Not for me** (plain, red text, hides it with an Undo toast); then the personalisation switch (the D7 words, once Nilay approves them; `pex40` has a placeholder). Footer: "Venues can't pay to appear here or change these reasons."

**States on a card:** loading (skeleton card), photo failed (the "No photo yet" tile), stale hours (the warning tag "Hours may be out of date" and no buzz), hidden (collapses with "Hidden. Undo" for 5 seconds). Hidden things stay listed, each with Undo, under Settings › "Hidden from your suggestions" (E23, `pui37`).

**The thing-to-do page (E19).** Opened from a thing-to-do card. Photo, title, the meta line, the reasons, then grouped rows: when it is good (day parts), how long it takes, price, good with kids, the place it belongs to (a row that opens the place page), how to book or "Just turn up", and "Where this came from" with each source, its link and check time. Buttons: Directions, Plan this, Save. States: loading, not found, offline. Phone `pui34`, web `pui35`.

### 2.3 What people are talking about (S1 to S10)

**Job:** show what Nairobi is actually talking about this week, from sources we are allowed to read, with credit and a link to each, so a group can decide with confidence.

**Where you find it:** the shelf on Explore home (2.1 step 7) and on Today (the `tonight-feed1` shot, "Trending in Nairobi"); "See all" opens the full page. `pui38` builds the shelf for both places on the phone. On the web it is a page in the nav under Explore (`pui09`) and a shelf on web Explore (`pui39`).

**The data.** Neither `main` nor `oracle/pltrend` can feed this page. pltrend's contract (`packages/contracts/src/trending.ts` on that branch) has a city, a kind and a limit, and returns a rank, "new" and exact counts per signal (saves, Takes, RSVPs, link-outs, mentions, new sources): no buzz label, no source family, no link, no check time, no time window and no "All". On `main`, the buzz label and its sources are read only inside `packages/ranking` and no API reply carries them. So this plan adds two server rows and the screens read only them:
- **`pui41`: buzz on the place and event replies and the sheet's sources.** It gives the label, the pill and line, the exact count, the source families, the check time, the seller and the credit links of the Why it's buzzing sheet. It needs nothing and can start today. `pex35` already gives the label on `GET /explore` items; `pui41` does not touch that route and uses the same field shape, defined once.
- **`pui42`: the talked-about list with a time window.** `GET /talk` with a window (Now, Today, Tonight, Tomorrow, This weekend, or All), a kind (Places, Events, or All) and a count of labels, so the shelf can hide with fewer than 3. It needs one migration, a read function over `ranking.buzz`.

A pill is never made from trending's save and RSVP counts: those are exact counts of something else, and a rounded number made from them would be fake social proof (part 5). A card with no label shows no pill.

**"Trending now" stays until Nilay says otherwise (Q16).** pltrend adds a "Trending now" part to Explore and Tonight on the phone (`explore/components/TrendingNow.tsx`) and to web Explore (`explore/TrendingSection.tsx`). `pui38` and `pui39` add the talked-about shelf beside it and remove nothing. `pui43` removes it, and is held on Q16.

**Name on screen:** "What people are talking about" (title), "Talked about" on short labels (open question Q3).

**The full page (phone):**
1. Nav bar title "What people are talking about", back on the left, Tilly button on the right.
2. **The same time pills** as Explore, limited to Now, Tonight, This weekend (the `windows` prop of `pui30`), and a segmented **All · Events · Places**.
3. **One line under it:** "From public posts by venues and organisers, ticket sites, the press and people on Plansy, in the last 7 days."
4. **Ranked rows** (as `explore-up`): rank number, thumbnail, name, meta line, then the buzz pill ("150+ this week", "Selling fast", "Saved by 40+") and the source line ("Instagram, Plansy · 2h ago").
5. **Footer** on every page: "Counted from public posts and Plansy activity in the last 7 days. Updated 2 hours ago. Venues can't pay for this." and a link "How buzz is counted".

**Venue posts (S5) are held.** Rows that link to a venue's own fresh posts need stored posts (`pex50`) and Meta's approval. They are not in these rows. When they come: the account's name, the network icon, "posted 3 hours ago" and **Open post ↗**; no copy of the caption, the image or the video.

**Main action:** tap a row (opens the place or event, with the buzz line under the title). "Plan this" on a row follows Q11 and Q15 (`pui18`).

**Why it's buzzing sheet (S3, proto `buzz`):** the photo behind, the sheet with "Why Kanzi Rooftop is buzzing", the pill, one row per source family with its count and link, the footer "Buzz never changes a rating or the group vote", one filled button "Add to a plan". Built in the kits as `BuzzSheet`; the words come from `ranking.buzzSheet()`, not from this page.

**Selling fast (S4):** the row's source line names the ticket seller and when we checked ("Few tickets left, says the seller · checked 40 minutes ago"), and the row's button is "Get tickets ↗". Shown only when the ticket seller itself said so in the last 48 hours.

**States:**
- **Loading:** 4 row skeletons.
- **Thin week (S6):** "Not much talk yet this week." One line: "When people start talking about a place, you'll see it here. Here's what's new instead." Then the New this week shelf. Never "0 mentions" or a made-up list.
- **Before Meta approval (S7):** a small neutral callout at the top, once: "Instagram and Facebook posts aren't counted yet. We're waiting for Meta's approval. Ticket sites, the press and Plansy are." Dismissible.
- **Error:** the kit error state, "Couldn't load what people are talking about."
- **Offline:** the kit offline bar; the list from the last visit, with its time.
- **No label on a place (S9):** nothing on the card. The help page "Why no buzz label?" explains the thresholds in plain words.

**Web (S10):** a 2-column list at 1440 with the Why sheet as a right panel; 390 as the phone. The buzz line also goes under the title on the web place and event pages (`pui09`).

### 2.4 Tilly anywhere (T1 to T14)

**Job:** Tilly is one tap away from every screen, already knows what you are looking at, and offers the next useful question before you type.

**Where the tap is:**
- **Today and Explore:** the Tilly bar at the top (2.1 step 2).
- **Every other screen** (place, event, collection, talked-about page, plan home, crew, Activity, the booking tracker): a **Tilly button in the nav bar**, top right: a 44-point glass circle with Tilly's mark in Jacaranda. Not a floating button over the content or the tab bar (it would cover cards and the docked buttons). Q2.
- **Web:** a "Ask Tilly" item in the top nav, and the "/" key opens it from any page.

**The Tilly sheet (phone, T3):** opens at the medium detent over the screen you are on.
1. Grabber; close on the left; "Tilly" centred.
2. **Context chip:** "About Lantern House" (or "About Friday dinner", "About this weekend"). Tap the × to ask about anything instead.
3. **Suggestion tray:** 3 tappable prompts made for that screen, from rules (not a model):
   - Place: "Is it good for a group of 6?" · "What's near it for after?" · "Book for Friday 20:00"
   - Event: "Who else is going?" · "Something before it nearby" · "Is it still on?"
   - Plan home: "Pick for us" · "Somewhere cheaper" · "Closer to Kilimani"
   - Explore: "What's on now near me" · "Something outdoors on Saturday" · "Date idea under 3,000"
   - Talked-about page: "Why is this busy?" · "Is it worth the queue?" · "Book before it fills"
4. **Composer** at the bottom: text field and a photo button (screenshot or poster); pasting a link works straight into the field. **No mic button.** The composer is not in the app kits; `pui05` (phone) and `pui06` (web) build it.
5. Answers appear in the sheet as in `ask` (bold one-sentence pick, "How I searched", one big card, two rows). Pull the sheet up for the full chat (`tilly`).

**Voice (T7) is off, on the phone and on the web.** On `main`, `ask/voice/VoiceSheet.tsx` says "Voice is coming soon. Type your Ask instead."; it asks for no microphone and records nothing, because no free on-device speech module is in the app. So: **no mic button anywhere in these rows** (not on the Tilly bar, not in the composer, not on the web). The listening, writing-it-down, didn't-catch-that and mic-is-off states are not built by `pui05`, `pui10` or `pui12`; they stay as a later design, for the day a free on-device module exists (per `plaskm`: never a paid call). Q5.

**Links and posters (T8 to T10):**
- **A web link** (a venue page, a ticket page): a link card appears in the chat, "Reading this page…", then Tilly answers with a card that names the page as its source.
- **A social or Google link** (Instagram, TikTok, Facebook, X, Google; the refused hosts of spec 20): the link card shows the account name only, and Tilly says, in the spec's words: "I can't open that link. Send a screenshot instead." with a "Send a screenshot" button. Nothing is fetched (`pex47`).
- **A private or login page:** "I can't open that page." No detail.
- **A poster or screenshot:** "Reading the poster…", then the `submit-event` check screen ("Check what we read": name, date, time, place, price, each editable) and "Send to Plansy". Until a reading model exists: "I can't read images yet. A person on our team will look at it." (honest, per the Explore spec Ask 9).

**Web (T13):** at 1440, a right-side panel (400 wide) that pushes the page; at 390, the same sheet as the phone. No mic (Q5).

**States:** loading ("Tilly is looking", with the "Looking live" row when a live look-up runs), nothing found (closest things and what to loosen), live look-ups used up ("I've used today's live searches, so this is from what we already know"), error ("Tilly couldn't answer. Try again."), offline (composer disabled, "You're offline").

### 2.5 Suggestions at your fingertips (G1 to G9)

**Job:** good options arrive when you need them (today, the weekend, after you save something, when your crew plans), always with the reason, and never in the way.

**Today: Tilly's picks for tonight (G1).** On Today, under the live plan hero: a `tillyLine` ("Three for tonight, near you") and a horizontal shelf of 3 cards with their reasons. "See more" opens Explore set to Tonight. Before 17:00 the shelf says "For tonight"; after 23:00 it becomes "Still open near you".

**Thursday weekend plan (G3, G4).** What is built: every Thursday afternoon the notify service sends one nudge to the organiser of each crew with no plan for the weekend ("3 ideas for Saturday with <Crew>. Start a plan?"), at most one a week, with an opt-out. `pex111` makes those ideas come from the Explore request and `pex140` tests its time and content. **This plan sends no new push.** It adds the in-app side:
- From Thursday 12:00 to Saturday 12:00 city time (a holiday Friday moves it to Wednesday), Today shows one card: "Your weekend, in four ideas", 4 small photos, one tinted button "See the plan".
- The page has four slots: **Friday night · Saturday day · Saturday night · Sunday day**. Each has one pick (card with 2 reasons) and a "Swap" button that shows the next 3. The picks come from the same Explore request as the nudge's ideas (same window, city and kinds), but the lists are not the same: the nudge sends 3 ideas to one crew, the page shows 4 slots to one person, and the nudge's link opens a new plan. A slot also has a **Book** button that opens the booking sheet filled in with that pick (`pui14` mounts it; the sheet is `pui19`'s).
- At the bottom, one filled button **"Plan this with a crew"** (added by `pui18`, on top of `pex109`): pick a crew, and every slot you kept becomes an option in a plan (Simple mode).
- "Not this weekend" (plain) hides the card until next Thursday.
- The page shows the built nudge's own switch ("Thursday ideas", as in Settings › Notifications), so the opt-out is one tap away. Who gets the nudge and whether it starts on is Q6; until answered nothing about the built nudge changes.

**After a save (G5).** The kit toast "Saved to Want to go · Undo", then a small tray slides up above the tab bar: "More like Lantern House" and 3 thumbnails with one reason each. It closes on scroll, after 8 seconds, or with ×. A "Don't show after saves" line sits in the tray itself. It never shows twice in 10 minutes. **Off until Q9 is answered** (the toast alone shows).

**Crew ideas (G6, P5).** On a crew page: "Ideas for Friday dinner crew", 3 cards from `for: plan`. Only shared reasons (time, price fits, "Takes groups of 6"). Hard limits (diet, allergy, budget) are applied quietly; the line uses the spec's neutral words ("4 left out for the group's settings"), never whose.

**Switched off (G8).** With personalisation off, the shelves still show, ordered for everyone, and the line says "Not personalised. Turn on in Why this?". Nothing personal is used.

**Not for me (G7):** on every suggestion, one tap from "…" and from the Why sheet. Undo toast. The hidden list (E23) lets you undo later.

**Web (G9):** the web home shows the same picks shelf beside the live plan, and the weekend plan as a page. Each web card has Why this and Not for me in its "…" menu (`pui17`).

**States:** loading (shelf skeleton), nothing to suggest ("Nothing new near you tonight. Try another area." with the area picker), error (the shelf is hidden; Today never shows an error box for a suggestion).

### 2.6 Booking from a suggestion (B1 to B15)

**Job:** from a suggestion, a real booking starts in one or two taps; you see exactly what will be sent; you always know where it stands; and you can cancel a request at any time before the venue confirms, and cancel a booking after.

**What is already built, and stays.** `apps/mobile/src/features/plan/screens/Booking.tsx` on `main` has the request form, the route choice (Tilly on WhatsApp, your own WhatsApp, or a call script), "They said yes" and "They said no" after a self route, "You're booked.", Cancel booking, Cancel request, the counter-offer ("They can do … Take it?"), and Re-plan (book the runner-up, a quick re-vote for 10 minutes, "Contact … myself"). `pui19` to `pui23` **move** that code into smaller files on the v2 kit and add what is missing. They do not write it again. Nothing the built screen does is dropped: the venue's reply stays quoted, and **the quick re-vote stays** (it is built, it is in `docs/product/04` step 10, and the `re-plan` shot shows the three choices: take the new time, the next pick, a quick re-vote).

**The tap.** "Book" on a place page, a Tilly answer, the weekend plan or It's on (and on the card itself only if Q11 says so). On an event the button is **"Get tickets ↗"**: we open the seller's page with its name and check time ("Tickets on the seller's site · checked 1h ago"). We do not sell tickets.

**The booking sheet (B1 to B3, proto `booking`).** Form sheet with grabber.
1. A small card of what you are booking: photo, name, **the same 2 reasons you saw** ("Open till 23:00 · Takes groups of up to 8"). From a plan, only shared reasons.
2. Grouped rows, filled from the window and the plan: party size, day and time, name on the booking, a note (optional, 140 characters).
3. **"How the ask is sent"** (GD-18): "Tilly sends it on WhatsApp to Lantern House. Our team confirmed their number by phone." Or, where the desk has not confirmed the number (most venues at first): "Send it from my WhatsApp" (Tilly writes it, you tap send) or "Call them" with a script. After a self route the sheet asks **"They said yes" / "They said no"** (B13, built).
4. **"What the venue reads":** the exact message.
5. The honest line: "Nothing is charged. You can cancel any time before they confirm."
6. One filled button: **"Send request"**. This tap is the approval the booking agent needs; nothing is sent without it. The approval is for exactly these details and is short-lived (30 minutes).

**Refused before sending (B14).** The sheet says why and offers what still works; it never fails silently:
- **Too close to the time** (inside 2 hours): "It's too close to the time for Tilly to ask. Call them or message them yourself." (built for the call route).
- **Late at night** (quiet hours): "We'll send at 9:00am." The request is queued; Cancel request is on screen.
- **Outside desk hours** (the pilot, `plan/12` K24): only the self routes are offered, with the reason.
- **No number the desk has confirmed, or the venue asked us to stop:** only the self routes.

**Holds are not in this plan.** GD-5 is decided: the agent can ask a venue to hold a table, and no venue claim or sign-up is needed. The confirm-by time is ours (K7: the cutoff plus 20 minutes), told to the venue, and shown on the hold sheet with the three messages that may follow, word for word, before the tap. `plan/12` G6 owns that sheet and G8 owns the agent's hold; G8 has not started. The first draft of this plan drew a different hold (only at venues that agreed, the venue's own time, one button). That row is withdrawn (pui24 is withdrawn) and nothing here builds or draws a hold. Q7 asks only whether to pull G6's hold sheet forward.

**The tracker (B5, proto `booking-tracker`).** On plan home and as its own screen. A step line (Sent · Seen · Confirmed) and one status sentence. Under it, as in the shot: "Your crew sees 'Booking in progress'".

**The source of the words is `TRACKER_TEXT`** in `services/agents/src/booking/state-machine.ts` (on `oracle/p10b29-rev2-mac`; 24 states, checked by its own test). The tracker reads the state list and the short text from there once the booking agent is merged; `pui20` waits for that. The table below has every one of the 24 states. The third column is this plan's full sentence around the source text; where the source has "—" the tracker shows no status line and the words are a proposal, marked so.

| Agent state | `TRACKER_TEXT` (the source) | What you see | Your options |
| --- | --- | --- | --- |
| `draft` | Ready to send | Ready to send | Send request |
| `approved` | Sending | "Sending…" Or, when the request is queued for the morning (not a state: `approved` with a queued send): "We'll send at 9:00am." | Cancel request |
| `sending` | Sending | "Sending…" | Cancel request |
| `sent` | Sent | "Sent to Lantern House." After 5 minutes with no delivery: "They may be offline." and the call option | Cancel request |
| `delivered` | Sent | "Sent to Lantern House." | Cancel request |
| `read` | Seen | "Seen by Lantern House." | Cancel request |
| `waiting` | Usually replies in about N min | "Usually replies in about 15 minutes" (only when we have their real average; otherwise "Waiting for their reply.") | Cancel request |
| `followed_up` | Nudged the venue | "We nudged them once." | Cancel request |
| `clarifying` | Checking a detail | "Checking a detail with them." Outside desk hours, after 10 minutes: the venue's own words, quoted | Cancel request |
| `needs_info` | The venue asked: … | "Lantern House asked: Is it for a birthday?" | Answer (text field) · Cancel request |
| `counter_offered` | They can do <time>. Take it? | "They can do 9:00pm, not 8:00pm. Take it?" with the answer window (below) | Take 9:00pm · No, show other places · Cancel request |
| `deposit_info` | Amount, payee, the venue's rule | The venue's own words, quoted, then: "Pay the venue directly if you choose to. Card details never go through Plansy or our desk." | Deposit paid · Show other places · Cancel request |
| `human_review` | Our team is checking | "Our team is checking their reply." | Cancel request |
| `confirmed` | You're booked + code | "You're booked." (the moment, then the pass with the code) | Change · Running late · Cancel booking |
| `declined` | Re-plan | "Lantern House can't take you tonight." | Options (below) |
| `no_reply` | Options | "No answer from Lantern House yet." | Options, keep waiting, Cancel request |
| `expired` | Options | "This request has closed." | Options |
| `send_failed` | Options | "We couldn't send this one." | Options, Cancel request |
| `withdrawn` | — | No status line. Proposed closing words: "Request cancelled." plus the told-or-not line (below) | Book somewhere else |
| `cancelled_by_user` | — | No status line. Proposed closing words: "Booking cancelled." plus the told-or-not line (below) | Book somewhere else |
| `cancelled_by_venue` | — | No status line. Proposed words: "Lantern House cancelled." The crew is told at once | Options |
| `venue_opted_out` | Options | "We couldn't send this one." (never why) | Options |
| `completed` | — | No status line: the tracker is gone and the plan's after-the-night screens take over | — |
| `no_show` | — | No status line; no words in the source, and this plan adds none | — |

**The told-or-not line.** After a cancel the card says "We told Lantern House." **only when the cancel message was delivered.** When it could not be sent, the desk is closed or it is outside sending hours, the card says "Lantern House has not been told yet." with the text to send and a Call button (`plan/12` 2.5 and the G8 test). When you booked it yourself: "You booked this one directly, so please let Lantern House know yourself." (built).

**Counter-offer and questions (B6, B7, proto `re-plan`).** The venue's reply quoted, then the offer as a card: "They can do 9:00pm." **There is always an answer window:** 15 minutes, ours; the venue's own if it named a longer one, 60 minutes at most. It is shown as text ("Answer by 7:30pm"), with one reminder at 10 minutes. One filled "Take 9:00pm", one plain "No thanks, show other places". After the window: "That offer has ended." and the options; a tap after the end is refused. A second offer from the venue replaces the first.

**Deposits.** Nothing is paid through Plansy. The sheet shows the venue's own words. The tap that exists is **"Deposit paid"** (`plan/12` 2.2; the agent's event is `deposit_paid`), tapped after you pay the venue directly. There is no "OK" button.

**Booked (B8, proto `booked`).** "You're booked." in Figtree with the pop (haptic on the phone), then the Wallet-style pass: day, time, table for 5, code. A deposit or a free-cancel time shows only when the venue stated it. Under it: Add to calendar · Share with the crew · Directions. **"Cancel booking" stays visible** (built).

**Changes (B9).** Change time or party size: a small sheet, then "Send change" (a new tap, a new approval). The head-count rule is `plan/12`'s: a change of 1 is never sent (the venue is told on arrival); a change of 2 or more goes after one tap. Running late (proto `running-late`): "Tell them we're 20 minutes late" sends one message; the table stands unless they say no. Cancel: one confirm sheet ("Cancel your table at Lantern House?"), then the told-or-not line.

**When it doesn't work (B10).** One sheet, "Here's what we can do", built today as Re-plan: the venue's reply quoted; the next pick from the same list **with its reasons** and a Book button; **Quick re-vote (10 minutes)**; "Call Lantern House"; "Message them yourself on WhatsApp"; "Pick another place with Tilly". No blame, no red screen.

**Tracker states of its own (B5):** loading ("Sending the ask…", proto `booking-tracker-loading`), error ("The ask didn't send." with Try again and the two self routes, proto `booking-tracker-error`), empty ("No winner yet", proto `booking-tracker-empty`).

**Web (B12):** the sheet is a centred dialog (560 wide) at 1440 and a full sheet at 390; the tracker, with Cancel request, sits on the plan page (`pui25`). The venue's answers, booked, changes and the options follow in `pui40`.

**States of the sheet:** sending (button shows a spinner, the sheet stays), could not load the venue's booking route ("We can't book Lantern House through Plansy yet. Call them or message them yourself." with both buttons), **offline: "You're offline. Nothing was sent."** The button is disabled until you are back online and you tap Send request again. A request is never kept and sent later by itself: the approval is exact and short-lived.

### 2.7 Plans with friends (P1 to P5)

Prototype v2 has the full Simple-mode flow, and the app has the plan screens on the old kit. This plan adds entry points and two rules:
- **"Plan this" (P1).** The tap, and the plan it makes, are `pex109`'s (engagement plan): one tap from a place, event or thing-to-do card to a ready plan with the item as its first pitch, one more tap to the share sheet. `pui18` does not build a second version. It adds the same action to the talked-about rows, Tilly's answers and the weekend plan, and the rules below. One tap or two (through a crew sheet) is Q15; until answered it is one tap, as `pex109` is queued.
- **Shared screens show shared reasons only.** A pitched option shows "Open till 23:00 · Takes groups of up to 8", never "You saved 3 rooftop bars".
- **Buzz on the pitch card, never in the vote** (spec 19). The Huddle cards stay buzz-free so talk can't sway a vote.

---

## Part 3. The gaps, ranked by what brings people back

Ranked by how much each one creates a reason to open Plansy again this week. Each gap names the rows that close it.

| Rank | Gap | Why it brings people back | Closed by |
| --- | --- | --- | --- |
| 1 | **The apps on `main` are not on the v2 kit or tabs, and the kit lacks parts.** Everything Nilay approved looks different in the app | Every other gain is judged by how the app looks and feels. The approved premium look is the base for return visits | `oracle/plskin` (UI-2a, not merged), `pui29` (the missing kit parts), `pui01` (what plskin leaves), `pui02` (web shell) |
| 2 | **No "when" switch, no reasons on cards** | "What's on tonight?" answered in one glance, every day, is the habit loop. Reasons build trust that the list is worth checking | `pex40`, `pui30`, `pex41`, `pex42`, `pui03`, `pui07`, `pui36` |
| 3 | **Suggestions don't come to you in the app** (no picks on Today with reasons, no weekend card; the Thursday push exists) | A weekly ritual (Thursday) and a daily one (tonight's three) are the strongest return triggers; both need no typing | `pui13`, `pui14`, `pui17`; `pex111` |
| 4 | **No "Plan this" from a card** | Every plan pulls friends in through WhatsApp; that is how the app grows and how people come back to vote | `pex109`, `pui18` |
| 5 | **No "What people are talking about"** | New, changing content every day; FOMO without fake scarcity. Gives a reason to look even with no plan | `pltrend`, `pui41`, `pui42`, `pui08`, `pui09`, `pui38`, `pui39`; `pui43` (held on Q16) |
| 6 | **Booking is one long old-kit screen with gaps** (no state-by-state tracker, no question or deposit answers, no change or running late, nothing on the web) | A booking that just works makes the next plan start in Plansy instead of WhatsApp | `pui19` to `pui23`, `pui25`, `pui40` |
| 7 | **Tilly only lives on Ask** | Help one tap away on every screen turns "I'll check later" into a decision now | `pui05`, `pui06`, `pui10`, `pui11`, `pui12` |
| 8 | **No after-save tray, no crew ideas, no thing-to-do page** | Each save and each crew visit becomes the next idea; a thing to do needs somewhere to land | `pui15`, `pui16`, `pui34`, `pui35`, `pui37` |
| 9 | **Event tickets path is thin** | Trust: you see who sells, when we checked, and go there | `pui26` |
| 10 | **No honest-design guard on the screens and no screenshot board** | Trust lost to one fake count is hard to win back | `pex142`, `pui27`, `pui28` |

---

## Part 4. Build rows

Same columns as the agency build plan, section 3. **Pri** is a proposal: **block 133**. The first draft used block 132, which the engagement plan also uses; this plan gives 132 up, so the engagement plan changes nothing. The number after the dot is the row's id number, not its order: **Wave** and **After** give the order. The scribe gives the final numbers. **Tier 4** (Plansy beta scope). **Wave** is this plan's own order: 1 shell, kit and the buzz server row, 2 Explore, Tilly and the talked-about list, 3 suggestions, the weekend plan and the booking sheet, 4 the booking tracker, the venue's answers, web booking and "Plan this", 5 proof. **%** is the share of a week's usage. Rows are sized at 30 to 90 minutes and use fixtures (no key, no account, no paid service); the review found eight rows that look larger (`pui03`, `pui04`, `pui08`, `pui10`, `pui14`, `pui19`, `pui22`, `pui26`), and the build plan may split them. `pui42` (a migration and a route) is also at the top of the range.

**How to read After.** A `pui` id is a row of this plan. A `pex` id is a row of the Explore plan or the engagement plan. "plskin", "pltrend", "pex02", "pex40" and "p10b29" followed by "merged" mean that branch's work is on `main`. A `Q` number means the row's scope depends on that answer; the row can start on the question's safe default, written in the questions table.

**How to read Owns.** A path with no mark exists on `main`. "(new)" is a file or folder the row creates. "(from plskin)", "(from pex40)" and so on mean the file comes to `main` with that branch. "(mount)" is the one existing file where the row's part is wired in, a line or two. Rows that share a mount file are ordered by After, so no two edit it at once. All kit rows add their export lines to `v2/index.ts` and their stories to `v2/stories.tsx` of the kit they touch.

**Every row's Done when includes, without repeating it in the table:**
- Screenshots of every state the row lists, light and dark, at **phone 390 by 844** and, for web rows, **web 1440 and 390**, saved in `.shots/<row id>/` on the branch, and compared side by side with the prototype v2 shot named in part 1. A state that has a screen id but no shot is re-shot from the prototype first (`design/prototype-v2/shoot.py`).
- **Kit tokens only:** `grep` finds no hex colour, raw palette token, px font size or px radius in the row's changed files; only v2 kit components (no local button, chip, tag or card). App rows therefore come after `pui29`.
- **Contrast:** every text pair at least 4.5:1 and every control edge at least 3:1, checked by the kit's `passesAA` in a test.
- **Touch and screen readers:** every tap target at least 44 by 44; every icon button has a label; the reasons and the buzz pill read as full sentences.
- **Honest design:** the part 5 checks that apply to the row.
- Its own package's lint, typecheck and tests pass (`pnpm turbo run lint typecheck test --filter=<package>`). No CI (rule 11). A review follows each build row (decision 144).

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 133.01 | 4 | `pui01` | Plansy | 1 | Phone shell, **only what plskin leaves**: the Tilly bar on Today (Jacaranda sparkle, no mic) in place of the old kit's `AskBar`; the tab bar floating over the content with the right bottom inset (plskin's sits in the page flow); plskin's stand-in parts in `shell/ui.tsx` swapped for the kit parts of `pui29`. The tabs, labels and theme are plskin's and are not redone | `apps/mobile/src/shell/TabsLayout.tsx`, `apps/mobile/src/shell/ui.tsx` (from plskin), `apps/mobile/src/features/tonight/AskBar.tsx` (new), `apps/mobile/src/features/tonight/TonightScreen.tsx` (mount) | plskin merged, `pui29` | build | mac | The Tilly bar opens Ask from Today in both themes; no screen's last row or docked button is covered by the tab bar (test walks every tab); `shell/ui.tsx` holds no chip, segmented control, field, switch or notice of its own; shots of each tab root | 0.3 | proposed |
| 133.02 | 4 | `pui02` | Plansy | 1 | Web shell on the v2 kit: nav labels from the same tab set, the "Ask Tilly" nav item, the "/" shortcut hook (opens nothing yet) | `apps/web/src/consumer/components/Nav.tsx`, `apps/web/app/(consumer)/layout.tsx` | none | build | mac | Nav matches the phone's labels at 1440 and 390; "/" fires the hook in a test; focus ring visible | 0.3 | proposed |
| 133.03 | 4 | `pui03` | Plansy | 1 | Kit: one Explore card for place, event and thing to do: photo, title and seal, meta line, up to 2 reasons (the `pui30` why line), social or rating line, the one-tag rule (warning, Unconfirmed, buzz, New), "…" menu with Why this and Not for me (Undo toast), and an action-row slot that is off by default (Q11). Both kits | `packages/ui-native/src/v2/exploreCard.tsx` (new), `packages/ui-web/src/v2/exploreCard.tsx` (new), `packages/ui-native/src/v2/index.ts`, `packages/ui-native/src/v2/stories.tsx`, `packages/ui-web/src/v2/index.ts`, `packages/ui-web/src/v2/stories.tsx`, tests | pex02 merged, `pui29`, `pui30`, Q11 | build | mac | A story per kind and per state (normal, warning, Unconfirmed, buzz, no photo, hidden, action row on), light and dark; a test proves a warning card shows no buzz and never more than one tag or two reasons; with the slot off the card has no action button | 0.5 | proposed |
| 133.04 | 4 | `pui04` | Plansy | 1 | Kit: good-for chip row (**four chips: Kids, Groups, Outdoors, On a budget**; the kit's one selected look; the Groups stepper sheet) and the buzz parts moved onto v2 tokens and exported from `v2` (`BuzzPill`, `BuzzLine`, `BuzzSheet`). Both kits | `packages/ui-native/src/v2/goodFor.tsx` (new), `packages/ui-native/src/v2/buzz.tsx` (new), `packages/ui-web/src/v2/goodFor.tsx` (new), `packages/ui-web/src/v2/buzz.tsx` (new), `packages/ui-native/src/v2/index.ts`, `packages/ui-native/src/v2/stories.tsx`, `packages/ui-web/src/v2/index.ts`, `packages/ui-web/src/v2/stories.tsx`, tests | `pui29`, Q8, Q12 | build | mac | Stories for every buzz state in spec 19 (talked about, rising, selling fast, saved on Plansy, held, none) and every chip state; each chip maps to one named field of spec 20 (test); the pill is never Jacaranda; none draws anything with no label | 0.4 | proposed |
| 133.05 | 4 | `pui05` | Plansy | 1 | Kit (phone): `TillyButton` for nav bars and `TillySheet`: context chip, 3-prompt suggestion tray, and the composer (text, photo, link paste; **no mic**), which the kit lacks and this row builds | `packages/ui-native/src/v2/tilly.tsx` (new), `packages/ui-native/src/v2/index.ts`, `packages/ui-native/src/v2/stories.tsx`, tests | none | build | mac | Stories: closed, open with context, tray, typing; no mic button in any story; the button is 44 points with a label; Jacaranda only on Tilly's mark | 0.4 | proposed |
| 133.06 | 4 | `pui06` | Plansy | 1 | Kit (web): Tilly side panel (400 wide at 1440, sheet at 390), same parts as `pui05` with its own composer (no mic); Esc closes; focus is trapped while open and returns to the opener | `packages/ui-web/src/v2/tilly.tsx` (new), `packages/ui-web/src/v2/index.ts`, `packages/ui-web/src/v2/stories.tsx`, tests | none | build | mac | Stories at 1440 and 390; keyboard test (/, Esc, Tab order); panel pushes, not covers, the page at 1440 (checked in a browser shot, not jsdom) | 0.4 | proposed |
| 133.07 | 4 | `pui07` | Plansy | 2 | Explore on the phone, on `pex41`'s screen: the good-for chip row (four chips) wired to the request fields, and the cards switched to the `pui03` card | `apps/mobile/src/features/explore/components/GoodFor.tsx` (new), `apps/mobile/src/features/explore/components/ItemCard.tsx`, `apps/mobile/src/features/explore/ExploreScreen.tsx` (mount) | `pex41`, plskin merged, `pui03`, `pui04`, Q8, Q10 | build-plus | mac | Fixture tests: Kids sets `filters.kids`, Groups sets `filters.groupSize`, Outdoors sets `filters.setting`, On a budget sets `filters.pricePerHeadMax`; a Kids pick shows the "Good with kids" reason; shots of normal, loading, empty window, daytime over | 0.4 | proposed |
| 133.08 | 4 | `pui08` | Plansy | 2 | "What people are talking about" page on the phone, **on the list and the replies of `pui41` and `pui42`** (not on pltrend's contract, which has no buzz): time pills limited to Now, Tonight, This weekend (`window`), All/Events/Places (`kind`), ranked rows with pill and source line, Why it's buzzing sheet, thin week, before-Meta note, loading, error, offline; buzz line on the place and event pages; the "Why no buzz label?" help page | `apps/mobile/src/features/talk/` (new), `apps/mobile/app/talk.tsx` (new), `apps/mobile/src/features/place/BuzzLine.tsx` (new), `apps/mobile/src/features/place/PlaceScreen.tsx` (mount), `apps/mobile/src/features/event/EventScreen.tsx` (mount) | `pui04`, `pui30`, `pui41`, `pui42`, plskin merged | build-plus | mac | Fixture tests per state, with fixtures in the shape of the `pui41` and `pui42` replies; a test proves every row shows its source line and opens its item's page, a row with an outside link opens that link from the sheet, and a Plansy-only row shows no outside link; no pill shows a zero or an unrounded count (the sheet's per-source counts are exact, by spec 19); the thin-week state shows when the reply says `thin`, the before-Meta note when it says `socialConnected` is false; shots of all 7 states | 0.6 | proposed |
| 133.09 | 4 | `pui09` | Plansy | 2 | The same page on the web, with the Why sheet as a right panel at 1440; its link in the nav; the buzz line on the web place and event pages | `apps/web/app/(consumer)/talk/` (new), `apps/web/src/consumer/components/Nav.tsx` (mount), `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx` (mount), `apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx` (mount) | `pui08`, `pui41`, `pui02`, `pui06` | build | mac | Page tests as `pui08`; the place and event pages show the buzz line (from the `buzz` field of the place and event replies) under the title, and nothing when the reply has none; shots at 1440 and 390 | 0.4 | proposed |
| 133.10 | 4 | `pui10` | Plansy | 2 | Tilly anywhere on the phone: the nav-bar Tilly button on place, event, collection, talked-about, plan home, Activity and the tracker (through one `Screen` header prop; the crew page gets it in `pui16`), the sheet with the screen's context and its 3 rule-made prompts, answers inside the sheet | `apps/mobile/src/shell/Screen.tsx`, `apps/mobile/src/features/ask/anywhere/` (new); mounts: `apps/mobile/src/features/place/PlaceScreen.tsx`, `apps/mobile/src/features/event/EventScreen.tsx`, `apps/mobile/src/features/explore/FeedScreen.tsx`, `apps/mobile/src/features/talk/` (from `pui08`), `apps/mobile/src/features/plan/screens/PlanHome.tsx`, `apps/mobile/src/features/activity/index.tsx`, `apps/mobile/src/features/plan/screens/Booking.tsx` | `pui05`, `pui08`, plskin merged, Q2 | build-plus | mac | A test opens Tilly from each of the 7 screens and sees the right context chip and prompts; a prompt tap sends the right Ask on the fixture; no mic button; shots of the sheet on 3 screens | 0.6 | proposed |
| 133.11 | 4 | `pui11` | Plansy | 2 | Links and posters in the Tilly sheet: web link (reading, read with source), social or Google link (shown, not fetched, "I can't open that link. Send a screenshot instead."), refused page, poster (reading, check what we read, "I can't read images yet") | `apps/mobile/src/features/ask/anywhere/shared/` (new, inside `pui10`'s folder) | `pui10` | build | mac | Fixture tests per state; a fetch spy proves a link to each refused host of spec 20 makes no call; shots of 5 states | 0.4 | proposed |
| 133.12 | 4 | `pui12` | Plansy | 2 | Tilly anywhere on the web: the panel in the consumer layout, context per page, the prompts. **No mic and no voice states** (Q5) | `apps/web/app/(consumer)/_tilly/` (new), `apps/web/app/(consumer)/layout.tsx` (mount) | `pui06`, `pui02`, `pex43` | build-plus | mac | Page tests: "/" opens it on 5 pages with the right context; no mic button and no audio call on any page; shots at 1440 and 390 | 0.5 | proposed |
| 133.13 | 4 | `pui13` | Plansy | 3 | Today: "Tilly's picks for tonight" shelf (3 cards with reasons, See more to Explore Tonight), its time-of-day titles, the personalisation-off version, loading and nothing-to-suggest states | `apps/mobile/src/features/tonight/TillyPicks.tsx` (new), `apps/mobile/src/features/tonight/TonightScreen.tsx` (mount) | `pui01`, `pui03`, pex02 merged | build-plus | mac | Fixture tests: titles change at 17:00 and 23:00 city time; with personalisation off no personal reason shows and the line says so; shots of 4 states | 0.4 | proposed |
| 133.14 | 4 | `pui14` | Plansy | 3 | Weekend plan in the app, **built on the Thursday nudge that exists**: the Today card (Thu 12:00 to Sat 12:00, a Friday holiday moves it to Wednesday), the four-slot page for one person with Swap, "Not this weekend", the **Book button on each slot, which opens `pui19`'s booking sheet (this is the weekend entry point of `pui19`)**, and the built nudge's own switch shown on the page. "Plan this with a crew" is added to this page by `pui18`. No new push and no change to the nudge | `apps/mobile/src/features/suggest/weekend/` (new), `apps/mobile/app/weekend-plan.tsx` (new), `apps/mobile/src/features/tonight/TonightScreen.tsx` (mount) | `pui13`, `pui19`, `pex35`, pex02 merged, Q6 | build-plus | mac | Clock tests for the window and the holiday shift; "Not this weekend" hides it until next Thursday; the Book button on a slot opens the booking sheet filled in with that slot; the page's four picks come from the same request as the nudge's ideas (same window, same city, same kinds, for one person), and no test compares the two lists, because the nudge sends 3 ideas to one crew and the page shows 4 slots to one person; the switch on the page is the `thursday_plan` switch and no second one exists; shots of card, page, swap, empty | 0.5 | proposed |
| 133.15 | 4 | `pui15` | Plansy | 3 | After a save: the toast, then the "More like this" tray (3 items, one reason each), closes on scroll, after 8 seconds or ×, at most once in 10 minutes, "Don't show after saves" inside the tray. **Off by default until Q9** | `apps/mobile/src/features/suggest/afterSave/` (new), `apps/mobile/src/features/explore/hub/saves.ts` (mount) | `pui03`, `pui29`, pex02 merged, Q9 | build | mac | Tests for each close path, the 10-minute limit and the off switch; with the default setting only the toast shows; shots of toast and tray | 0.3 | proposed |
| 133.16 | 4 | `pui16` | Plansy | 3 | Crew ideas: "Ideas for this crew" (3 cards from `for: plan`), shared reasons only, the spec's "left out for the group's settings" line, the same rule on Tilly's picks for a plan, and the Tilly button on the crew page | `apps/mobile/src/features/suggest/crew/` (new), `apps/mobile/app/crew/[crewId]/index.tsx` (new, unless a crew page exists by then; then that file is the mount) | `pui03`, `pui10`, pex02 merged | build | mac | A test proves no personal reason code and no member name for a hard limit ever reaches the screen; shots of normal, loading, empty | 0.4 | proposed |
| 133.17 | 4 | `pui17` | Plansy | 3 | Web: picks shelf on the home beside the live plan, and the weekend plan page; Why this and Not for me on each web card | `apps/web/app/(consumer)/_suggest/` (new), `apps/web/app/(consumer)/weekend/` (new), `apps/web/app/(consumer)/page.tsx` (mount) | `pui13`, `pui14`, `pui02` | build | mac | Page tests as `pui13` and `pui14`; every web suggestion has Why this and Not for me; shots at 1440 and 390 | 0.5 | proposed |
| 133.18 | 4 | `pui18` | Plansy | 4 | "Plan this", **on top of `pex109`** (which owns the tap on cards and the plan it makes): the same action on the talked-about rows, Tilly's answers and the weekend plan (the "Plan this with a crew" button on `pui14`'s page); shared reasons only on the pitch; buzz on the pitch card, none on vote cards. The crew sheet is built only if Q15 says two taps. It comes after `pui14` and `pui19` so the weekend page and `OptionCard.tsx` are each edited by one row at a time | `apps/mobile/src/features/plan/planThis/` (new), `apps/mobile/src/features/ask/components/OptionCard.tsx` (mount, after `pui19`), `apps/mobile/src/features/talk/` (mount, from `pui08`), `apps/mobile/src/features/suggest/weekend/` (mount, from `pui14`) | `pex109`, `pui03`, `pui08`, `pui14`, `pui19`, Q15, Q11 | build | mac | From each of the three entry points the item lands pitched through `pex109`'s action and no second plan-making path exists (test); a test proves the vote card has no buzz pill and the pitch shows no personal reason; shots of each entry point and done | 0.3 | proposed |
| 133.19 | 4 | `pui19` | Plansy | 3 | Book from a suggestion, **moving the built form out of `Booking.tsx`**: the booking sheet opens filled in from a place page, Tilly's answer, It's on and the weekend plan (and from the card if Q11 says so; **the weekend page's Book button is mounted by `pui14`**, this row only exports the sheet and its "open with this item" call), with the card's 2 reasons, "How the ask is sent" (GD-18), "What the venue reads", the "Nothing is charged" line, "Send request" as the approval tap; the built self routes and "They said yes / no" kept; the refusals before sending (too close, queued for 9:00am, outside desk hours, no confirmed number); the "can't book through Plansy" and offline ("Nothing was sent") states | `apps/mobile/src/features/plan/screens/Booking.tsx`, `apps/mobile/src/features/plan/booking/Sheet.tsx` (new); mounts: `apps/mobile/src/features/ask/components/OptionCard.tsx`, `apps/mobile/src/features/plan/screens/Result.tsx` | `pui03`, `pui29`, Q11 | build-plus | mac | Tests: nothing is sent without the tap; nothing is queued while offline; the reasons match the card's; from a plan no personal reason shows; each refusal shows its reason and a self route; the sheet opens filled in from a place page, Tilly's answer and It's on (the weekend entry is tested in `pui14`); every test of the built screen still passes; shots of 3 entry points and 5 states | 0.6 | proposed |
| 133.20 | 4 | `pui20` | Plansy | 4 | Booking tracker: the step line and one line for **each of the 24 states**, read from the agent's `BOOKING_STATES` and `TRACKER_TEXT` (the phone's own shorter list goes); "usually replies in about N minutes" only with a real average; the queued "We'll send at 9:00am" line; Cancel request in every state that can be withdrawn; nothing for `completed` and `no_show`; the tracker's loading, error and empty states; the tracker on plan home | `apps/mobile/src/features/plan/booking/Tracker.tsx` (new), `apps/mobile/src/features/plan/screens/Booking.tsx`, `apps/mobile/src/features/plan/data/booking.ts`, `apps/mobile/src/features/plan/screens/PlanHome.tsx` (mount), tests | `pui19`, p10b29 merged | build | mac | A table test covers every state in `BOOKING_STATES` with its sentence and options, and fails if a state is added without a line; Cancel request shows in every withdrawable state; no reply-time line without data; shots of 6 states plus loading, error, empty | 0.5 | proposed |
| 133.21 | 4 | `pui21` | Plansy | 4 | Venue answers, **moving the built counter-offer out of `Booking.tsx`**: the venue's reply quoted; the counter-offer with its answer window always shown (15 minutes, the venue's if longer, 60 at most), the reminder at 10 minutes, "That offer has ended"; the venue's question with an answer field; the deposit in the venue's words with "Deposit paid" (no "OK"); "Our team is checking"; Cancel request on each | `apps/mobile/src/features/plan/booking/Answers.tsx` (new), `apps/mobile/src/features/plan/screens/Booking.tsx`, tests | `pui20` | build | mac | Fixture tests per state; a tap after the window ends is refused with the right words; the window shows even when the venue named none; no button reads "OK"; shots of 4 states | 0.5 | proposed |
| 133.22 | 4 | `pui22` | Plansy | 4 | Booked and changes, **moving the built booked view and cancel out of `Booking.tsx`**: "You're booked." moment with haptic, the pass, Add to calendar, Share with the crew, Directions, Cancel booking always visible; new: Change time or size (new approval tap, the head-count rule of `plan/12`), Running late; the told-or-not line after a cancel | `apps/mobile/src/features/plan/booking/Booked.tsx` (new), `apps/mobile/src/features/plan/booking/Change.tsx` (new), `apps/mobile/src/features/plan/screens/Booking.tsx`, tests | `pui21` | build-plus | mac | Tests: Cancel booking is on screen in every confirmed state; "We told the venue" shows only after a delivered cancel, otherwise "has not been told yet" with the text and Call; a change sends only after its own tap; Reduce Motion turns the pop off; shots of 5 states | 0.6 | proposed |
| 133.23 | 4 | `pui23` | Plansy | 4 | When it doesn't work, **moving the built Re-plan out of `Booking.tsx`**: declined, no reply, could not send, venue stopped, expired, venue cancelled: "Here's what we can do" with the venue's reply quoted, the next pick and its reasons, **the quick re-vote (kept)**, call, message yourself, ask Tilly; the crew is told when the venue cancels | `apps/mobile/src/features/plan/booking/Options.tsx` (new), `apps/mobile/src/features/plan/screens/Booking.tsx`, tests | `pui22` | build | mac | Tests per state; the next pick shows its reasons; the quick re-vote still opens the plan for 10 minutes; no red error screen; `Booking.tsx` is now only the route and the choice of view; shots of 4 states | 0.4 | proposed |
| 133.25 | 4 | `pui25` | Plansy | 4 | Web booking, part 1: the sheet as a 560 dialog at 1440 and a sheet at 390, and the tracker with Cancel request on the plan page | `apps/web/app/(consumer)/plans/[planId]/_booking/` (new), `apps/web/app/(consumer)/plans/[planId]/page.tsx` (mount) | `pui20`, `pui02` | build-plus | mac | Page tests as `pui19`, `pui20`; keyboard and focus test for the dialog; shots at 1440 and 390 | 0.5 | proposed |
| 133.26 | 4 | `pui26` | Plansy | 4 | Event tickets: "Get tickets ↗" with the seller's name and check time on the event page (and the card's "…" menu), "Selling fast" only from the seller within 48 hours, Sold out and Cancelled states with no buzz. The link is the event's `ticketUrl`; the seller's name, the check time and the label come from the `buzz` field of the event reply (`pui41`). Phone and web | `apps/mobile/src/features/event/Tickets.tsx` (new), `apps/mobile/src/features/event/EventScreen.tsx` (mount), `apps/web/app/(consumer)/events/[eventId]/_tickets/` (new), `apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx` (mount) | `pui04`, `pui10`, `pui09`, `pui41` | build | mac | Tests: no "Selling fast" with a signal older than 48 hours or with a warning (the reply already leaves the label out; the screen draws only what the reply has); every ticket button names its seller; shots of 4 states at phone and web sizes | 0.4 | proposed |
| 133.27 | 4 | `pui27` | Plansy | 5 | Honest-design checks on the screens, **beside `pex142`** (which owns the banned words, the switches, the consent rules and how far an opt-out is): every suggestion has Not for me and Why this; every count on a pill is rounded down and never zero; every countdown or answer window has a real deadline field behind it; no copied post text | `apps/mobile/src/features/suggest/__tests__/honest.test.tsx` (new), `apps/web/test/honest.test.tsx` (new) | `pui08`, `pui13`, `pui21`, `pex142` | build | mac | The tests pass on every `pui` screen and fail on a planted fake count, a planted countdown without a deadline and a planted copied caption; no check here repeats one in `tests/unit/honest-design.test.ts` | 0.3 | proposed |
| 133.28 | 4 | `pui28` | Plansy | 5 | Screenshot board: every built `pui` screen and state at phone 390 and web 1440 and 390, light and dark, beside its prototype v2 shot, with a contrast table | `design/app-shots/pui/` (new: index page, shots, `CONTRAST.md`) | all `pui` rows that are not held | build-plus | mac | The board opens offline; every state in part 1 marked `pui` has a shot; the contrast table has no pair under 4.5:1 for text or 3:1 for controls | 0.4 | proposed |
| 133.29 | 4 | `pui29` | Plansy | 1 | Kit, both kits: the v2 parts the app kits lack: chip and chip row, segmented control, field, switch, stepper, toast, error state, offline bar, step bar, callout (notice), the `pri` and warning tag tones, and `passesAA` exported from `v2`. Same names and props as plskin's stand-ins in `shell/ui.tsx`, so the swap in `pui01` is an import line. The composer is not here (`pui05`, `pui06`) | `packages/ui-native/src/v2/controls.tsx` (new), `packages/ui-web/src/v2/controls.tsx` (new), `packages/ui-native/src/v2/base.tsx`, `packages/ui-web/src/v2/base.tsx`, `packages/ui-native/src/v2/index.ts`, `packages/ui-native/src/v2/stories.tsx`, `packages/ui-web/src/v2/index.ts`, `packages/ui-web/src/v2/stories.tsx`, tests | none | build-plus | mac | A story and a test per part and state, light and dark, both kits; the selected chip is ink fill with light text; every part is 44 points to tap; the same names are exported by both kits (test) | 0.5 | proposed |
| 133.30 | 4 | `pui30` | Plansy | 1 | Kit, both kits: `pex40`'s Explore parts (time pills, kind chips, why line, why sheet, source line) moved from the old kit's look onto v2 tokens and the `pui29` chip, and a `windows` prop on the time pills so a screen can show fewer than six | `packages/ui-native/src/explore/` (from pex40), `packages/ui-web/src/explore/` (from pex40), in each: `ExploreParts.tsx`, `model.ts`, `exploreStories.tsx`; `packages/ui-native/test/explore.test.tsx` (from pex40), `packages/ui-web/test/explore.test.tsx` (from pex40) | pex40 merged, `pui29` | build | mac | The parts draw from v2 tokens only (scan test); with `windows` set to Now, Tonight and This weekend only those three pills show; pex40's own tests still pass | 0.4 | proposed |
| 133.31 | 4 | `pui31` | Plansy | 1 | Spec change, **only if Q8 says "add"**: good-for in spec 20: a good-for tag set on places, events and things to do (dates, after work, sundowners, birthdays), a `filters.goodFor` field, the `goodfor.match` reason code and its sentence, and where the tags come from | `docs/product/20-explore-and-things-to-do.md` (from pex02) | pex02 merged, Q8 | deep | cloud, server | The spec has the field, the tag set with a source for each tag, the reason code with its sentence and a worked Ask; a review finds no blocker or major | 0.2 | held: Q8 |
| 133.32 | 4 | `pui32` | Plansy | 2 | Server, **only if Q8 says "add"**: good-for in the Explore request, the reasons and the contract | `packages/ranking/src/explore.ts` (from `pex30`), `packages/ranking/src/why.ts` (from `pex34`), `packages/contracts/src/explore.ts` (from `pex35`), tests | `pui31`, `pex35` | build-plus | server | A request with `filters.goodFor: dates` returns only tagged items; the reason "Good for dates" shows only when the fact is in the row; every older ranking and contract test passes | 0.5 | held: Q8 |
| 133.33 | 4 | `pui33` | Plansy | 3 | The four more chips, **only if Q8 says "add"**: Dates, After work, Sundowners, Birthdays on the kit row and on both Explore screens, with the `goodfor.match` reason | `packages/ui-native/src/v2/goodFor.tsx` (from `pui04`), `packages/ui-web/src/v2/goodFor.tsx` (from `pui04`), `apps/mobile/src/features/explore/components/GoodFor.tsx` (from `pui07`), `apps/web/app/(consumer)/explore/GoodFor.tsx` (from `pui39`) | `pui32`, `pui07`, `pui39` | build | mac | Each new chip sets `filters.goodFor`; the reason shows when a chip is on; shots of the row with eight chips | 0.3 | held: Q8 |
| 133.34 | 4 | `pui34` | Plansy | 2 | Thing-to-do page on the phone: photo, facts, reasons, day parts, how long, price, the place it belongs to, how to book, sources with check times; Directions, Plan this, Save; loading, not found, offline | `apps/mobile/src/features/thing/` (new), `apps/mobile/app/thing/[activityId].tsx` (new) | `pex20`, pex02 merged, `pui03`, plskin merged | build | mac | Fixture tests per state; a thing-to-do card opens this page; every fact row names its source; shots of 4 states | 0.5 | proposed |
| 133.35 | 4 | `pui35` | Plansy | 2 | Thing-to-do page on the web | `apps/web/app/(consumer)/things/[activityId]/` (new) | `pui34`, `pui02` | build | mac | Page tests as `pui34`; shots at 1440 and 390 | 0.4 | proposed |
| 133.36 | 4 | `pui36` | Plansy | 1 | Kit, both kits: the day picker sheet (behind "Pick a day") and the area picker sheet (behind "Westlands · change"). `pex41` and `pex42` mount them | `packages/ui-native/src/v2/pickers.tsx` (new), `packages/ui-web/src/v2/pickers.tsx` (new), `packages/ui-native/src/v2/index.ts`, `packages/ui-native/src/v2/stories.tsx`, `packages/ui-web/src/v2/index.ts`, `packages/ui-web/src/v2/stories.tsx`, tests | `pui29` | build | mac | Stories: day picker (today, a picked day, a past day refused), area picker (near me, an area, all of the city, location off); keyboard test on the web; shots of each | 0.4 | proposed |
| 133.37 | 4 | `pui37` | Plansy | 3 | "Hidden from your suggestions" on the phone: the list of things you hid with Not for me, each with Undo; empty state | `apps/mobile/src/features/settings/Hidden.tsx` (new), `apps/mobile/src/features/settings/Home.tsx` (mount) | `pui03`, `pui13` | build | mac | A hidden item appears in the list and Undo brings it back to the shelf (test); shots of list and empty | 0.3 | proposed |
| 133.38 | 4 | `pui38` | Plansy | 2 | The "What people are talking about" shelf on the phone, on Explore **and on Today** (3 ranked rows from the `pui42` list for the window Tonight, shown only when the reply says it is not `thin`, which is 3 labels or more; See all to the page). **Written for the Q16 default: it sits directly below pltrend's `TrendingNow` and does not touch it.** Nothing is removed here | `apps/mobile/src/features/talk/TalkShelf.tsx` (new, inside `pui08`'s folder), `apps/mobile/src/features/explore/ExploreScreen.tsx` (mount), `apps/mobile/src/features/tonight/TonightScreen.tsx` (mount) | `pui08`, `pui01`, `pui42`, pltrend merged, Q16 | build | mac | Fixture tests: the shelf hides with 2 labels and shows with 3, on both screens; `TrendingNow` is still imported and still shows beside it (test); the shelf never draws a count of its own, only the reply's pill and source line; shots of both screens with both shelves, with only "Trending now", and with neither | 0.4 | proposed |
| 133.39 | 4 | `pui39` | Plansy | 2 | Web Explore, on `pex42`'s page: the good-for chip row (four chips) and the talked-about shelf in the right rail, **under pltrend's `TrendingSection`, which stays** (the Q16 default; nothing is removed here) | `apps/web/app/(consumer)/explore/GoodFor.tsx` (new), `apps/web/app/(consumer)/explore/TalkShelf.tsx` (new), `apps/web/app/(consumer)/explore/page.tsx` (mount) | `pex42`, `pui04`, `pui09`, `pui42`, pltrend merged, Q8, Q10, Q16 | build | mac | Page tests as `pui07` and `pui38`; `TrendingSection` is still on the page beside the shelf (test); shots at 1440 and 390 | 0.4 | proposed |
| 133.40 | 4 | `pui40` | Plansy | 4 | Web booking, part 2: the venue's answers (counter-offer with its window, question, deposit), booked and the pass, change, running late, cancel booking with the told-or-not line, and the options | `apps/web/app/(consumer)/plans/[planId]/_booking/` (from `pui25`), `apps/web/app/(consumer)/plans/[planId]/page.tsx` (mount) | `pui23`, `pui25` | build-plus | mac | Page tests as `pui21` to `pui23`; Cancel booking is on screen in every confirmed state; shots at 1440 and 390 | 0.5 | proposed |
| 133.41 | 4 | `pui41` | Plansy | 1 | Server: **buzz on the place and event replies, and the sheet's sources.** `GET /places/:placeId` and `GET /events/:eventId` gain an optional `buzz` field; two new routes, `GET /places/:placeId/buzz` and `GET /events/:eventId/buzz`, return `{ buzz, sheet }` for the Why it's buzzing sheet. It reads the label and sources that are built (`readBuzzLabels`, `readBuzzSources`, `buzzText`, `buzzSheet`, `buzzAllowedWith` in `packages/ranking`) and **changes nothing in `packages/ranking`**. **What `pex35` already gives:** the buzz label on each `GET /explore` item; this row does not touch that route and adds what `pex35` lacks: the place and event replies, the sheet and its links. The field is defined once, as `BuzzField` in `packages/contracts/src/buzz.ts`; if `pex35` merges first it defines it there and this row imports it, so nothing is built twice. No migration and no new source: the tables and SQL functions are B46's, on `main`. Fields: `buzz.label` (`selling_fast`, `talked_about`, `saved_on_plansy`); `buzz.pill`, `buzz.line`, `buzz.spoken` (the words, from `buzzText`, rounded down, pill at most 32 characters); `buzz.mentions` (exact); `buzz.families` (source families, loudest first); `buzz.asOf` (check time); `buzz.ticket` with `signal`, `source` (the seller's name) and `seenAt`; `sheet.title`, `sheet.ticketLine`, `sheet.families[]` (`family`, `text` with the exact count), `sheet.links[]` (`family`, `source`, `url`, `when`) and `sheet.footer` ("Updated 2 hours ago. Venues cannot pay for this."). Both are `null` when the item has no label | `packages/contracts/src/buzz.ts` (new), `packages/contracts/src/places.ts` (mount), `packages/contracts/src/routes.ts` (mount), `packages/contracts/src/index.ts` (mount), `apps/api/src/modules/buzz/` (new), `apps/api/src/modules/places/routes.ts` (mount), `apps/api/src/app.ts` (mount; `pex35` adds a different line to the same route table, merged by hand), `apps/api/test/contract/buzz.test.ts` (new) | none | build-plus | server | Contract tests on seeded rows: a labelled place and a labelled event return `buzz` and a `sheet`; an item with no label, a held one, an opted-out one or a cancelled event returns `null` for both and no word of buzz; a `selling_fast` label whose ticket signal is older than 48 hours is returned as no label; `buzzAllowedWith` hides the label on a card with a warning; every `sheet.links[].url` starts with http or https, newest first; the pill is rounded down and never zero, the sheet's counts are exact; the signed-out and signed-in calls return the same field; the older place and event tests and the route-table test pass | 0.5 | proposed |
| 133.42 | 4 | `pui42` | Plansy | 2 | Server: **the talked-about list with a time window.** One new route, `GET /talk`, with `city`, `kind` (`place`, `event` or `all`), `window` (`now`, `today`, `tonight`, `tomorrow`, `weekend` or `all`) and `limit` (30 at most). Reply: `window`, `kind`, `total` (labelled items in that window and kind, counted before the limit), `thin` (true when `total` is under 3), `socialConnected` (false until a social family has counted posts in the last 7 days), `asOf`, and `items[]`, each with `rank`, `kind`, `card` (the place or event card as built), `buzz` (the `BuzzField` of `pui41`), `sourceLine` (for example "Instagram, Plansy · 2h ago"; for a ticket sale, the seller and when it was checked) and `href` (the item's own page; the credit links stay in the `pui41` sheet). Windows are the Explore plan's shared windows in city time (`pex30`): an event is in a window when it overlaps it, a place when `pex30`'s rule says it is open then (day parts, `pex24`); `all` has no window. Order: the stored buzz score, then exact mentions, then newest. This is a list of buzz, not a change to any feed's order (spec 19: `feed_weight` stays 0). **Needs one migration:** a read function `ranking.buzz_list` over `ranking.buzz` (nothing else; no table change). High risk (SQL in `ranking`), cap 4. Until `pex15` feeds ticket and press signals the list is thin and the screens show the thin-week state; no row waits for `pex15`. Fields drawn by the screens: label, pill, count, source family and source line, link, check time, window and "All" | `packages/contracts/src/buzz.ts` (from `pui41`), `packages/contracts/src/routes.ts` (mount), `apps/api/src/modules/buzz/` (from `pui41`), `apps/api/src/modules/buzz/talk.ts` (new), `apps/api/src/app.ts` (mount), `packages/ranking/src/talk.ts` (new), `supabase/migrations/20261208120000_pui_01_buzz_list.sql` (new), `supabase/tests/pui_buzz_list_test.sql` (new), `apps/api/test/contract/talk.test.ts` (new) | `pui41`, `pex30` | build-plus | server | pgTAP with a fixed clock and seeded labels: `tonight` returns an event that overlaps tonight and not one next week; `all` returns both; a held, opted-out, ended or not-live item never returns; 2 labels give `thin: true` and 3 give `thin: false`; with only ticket and Plansy sources `socialConnected` is false; each item has a pill of at most 32 characters, a source line and an `href`; a `selling_fast` item with a ticket signal older than 48 hours is not in the list; the signed-out and signed-in calls return the same list; all older ranking, buzz and trending tests pass | 0.6 | proposed |
| 133.43 | 4 | `pui43` | Plansy | 3 | Remove "Trending now", **only if Q16 says the talked-about shelf replaces it (option b)**: delete pltrend's phone and web parts, their mount lines and their tests, and let the talked-about shelf take the slot. The trending route, the job and the admin queue stay (they are pltrend's) | `apps/mobile/src/features/explore/components/TrendingNow.tsx` (from pltrend; removed), `apps/mobile/src/features/explore/hub/trending.ts` (from pltrend; removed), `apps/mobile/src/features/explore/__tests__/trending.test.ts` (from pltrend; removed), `apps/web/app/(consumer)/explore/TrendingSection.tsx` (from pltrend; removed), `apps/web/app/(consumer)/explore/trending.ts` (from pltrend; removed), `apps/web/app/(consumer)/explore/trending.test.tsx` (from pltrend; removed), `apps/mobile/src/features/explore/ExploreScreen.tsx` (mount), `apps/mobile/src/features/tonight/TonightScreen.tsx` (mount), `apps/web/app/(consumer)/explore/page.tsx` (mount) | `pui38`, `pui39`, `pui07`, `pui13`, `pui14`, pltrend merged, Q16 | build | mac | `TrendingNow` and `TrendingSection` are imported nowhere; the shelf keeps its slot on Explore, Today and web Explore; the trending route test and the admin queue test still pass; shots of the three screens | 0.2 | held: Q16 |

**Total:** 42 rows, about 17.9 % of a week's usage (four of them, 1.2 %, are held: three on Q8, one on Q16).

**What can start today:** `pui02`, `pui05`, `pui06`, `pui29` and `pui41` (the buzz replies, server) need nothing. `pui36` and `pui04` need only `pui29`.

**What waits, said plainly:**
- **For plskin to merge:** `pui01`, and through it `pui13`, `pui14`, `pui17` and `pui38`; also `pui07`, `pui08`, `pui10` and `pui34`, which touch files plskin rewrites.
- **For `pex40` and the spec to merge:** `pui30`, then `pui03`, and every row that uses the card.
- **For the server chain:** `pui07` is after `pex41`. `pex41` is after `pex35` and pltrend, and `pex35` is the end of a server-only chain (`pex02`, `pex03`, `pex20`, `pex24`, `pex14`, `pex30` to `pex34`): about 15 rows. `pui39` waits the same way through `pex42`, and `pui12` through `pex43` (after `pex42`). `pui34` needs `pex20`. These four rows are the last of wave 2 to start.
- **For the talked-about list:** the talked-about page, shelves and buzz lines (`pui08`, `pui09`, `pui38`, `pui39`) and the event tickets row (`pui26`) wait for the buzz server rows. `pui41` needs nothing and can start today. `pui42` is after `pex30` (the shared windows), so 16 `pex` rows are behind it: `pex01` to `pex05`, `pex10` to `pex14`, `pex20` to `pex24` and `pex30`, and none of `pex31` to `pex35`. The Explore plan's `GET /explore` (`pex35`) is not needed. Until `pex15` feeds ticket and press signals the list is thin, and the screens show the thin-week state.
- **For "Trending now" (Q16):** nothing is removed and nothing waits on a removal. `pui43` is held on Q16.
- **For the booking agent (p10b29) to merge:** `pui20`, and so `pui21` to `pui23`, `pui25` and `pui40`.
- **Booking does not wait for the engagement plan.** `pui19` (the booking sheet) is after `pui03`, `pui29` and Q11 only. The weekend entry point is mounted by `pui14`, which is after `pui19`, not the other way round. `pui19` to `pui23`, `pui25` and `pui40` have 2 `pex` rows behind them (`pex02` and `pex40`, through the card and the Explore parts), and none through `pui14`, `pui18`, `pex109` or `pex111`.
- **For the engagement plan:** `pui18` (after `pex109`; it is in wave 4, after `pui14` and `pui19`, so the weekend page and `OptionCard.tsx` each have one editor at a time) and `pui27` (after `pex142`). `pui14` is not after `pex111`: it needs the Explore request (`pex35`) and shows the same request as the nudge, not the nudge's list.

**The true count of rows behind each waiting row** (`pex` rows of the Explore and engagement plans that must finish first, counted by script from the After columns; the Explore plan's `pex35`, `pex41` and so on are in it, and so is `pex02` where the card is used):

| `pex` rows behind | Rows |
| --- | --- |
| 45 | `pui28` (the board waits for every other row that is not held) |
| 43 | `pui27` (through `pex142`) |
| 32 | `pui18` (through `pex109`) |
| 24 | `pui12` (through `pex43`), `pui33` and `pui43` (held) |
| 23 | `pui07` (through `pex41`), `pui39` (through `pex42`) |
| 22 | `pui14`, `pui17` (through `pex35`) |
| 21 | `pui32` (held, through `pex35`) |
| 17 | `pui08`, `pui09`, `pui10`, `pui11`, `pui16`, `pui26`, `pui38` (through `pui42`; `pui10` waits because it edits files `pui08` edits first) |
| 16 | `pui42` (through `pex30`) |
| 4 | `pui34`, `pui35` (through `pex20`) |
| 2 | `pui03`, `pui13`, `pui15`, `pui19`, `pui20`, `pui21`, `pui22`, `pui23`, `pui25`, `pui30`, `pui37`, `pui40` (`pex02` and `pex40` only) |
| 1 | `pui31` (held; `pex02`) |
| 0 | `pui01`, `pui02`, `pui04`, `pui05`, `pui06`, `pui29`, `pui36`, `pui41` |

**Not in these rows (on purpose):** the kit parts and Explore screens of `pex40` to `pex43`; Share to Plansy (`pex48`); the re-skin of the shell and built screens (plskin, UI-2a, UI-2b); moving the existing search, collection, plan and night screens onto the v2 kit (a separate kit-move plan); holds (`plan/12` G6 and G8; pui24 is withdrawn); voice (until a free on-device module exists); venue post rows (after `pex50`); Tilly on WhatsApp; the live social feeds (wait on Meta, `pex81`).

**Phone only at the beta, until Q13 is answered:** "Plan this" entry points, crew ideas, the after-save tray and the hidden list. The web gets: the shell, Explore with chips and shelf, the talked-about page, Tilly, the picks and weekend plan, the thing-to-do page, booking (both parts) and tickets.

**Android.** Until Q14 is answered, every phone row must pass its tests on the shared code (nothing iOS-only without an Android path), and Android shots are a later pass.

---

## Part 5. Honest design: no dark patterns

These rules apply to every row. `pex142` (engagement plan) turns the word, switch, consent and reach rules into tests; `pui27` adds the screen checks `pex142` does not have.

**No fake scarcity.**
- "Selling fast" shows only when the ticket seller itself said so in the last 48 hours, with the seller's name and when we checked.
- A countdown or a deadline appears only when a real deadline field is behind it: the organiser's "picks close", the counter-offer's answer window, or (on `plan/12` G6's hold sheet, not built here) the confirm-by time K7. Never "Only 2 tables left" from us, never "Book in the next 10 minutes".
- No "X people are looking at this".

**No fake social proof.**
- Counts on pills are rounded down ("40+", "120+"), never up. A count below the threshold shows nothing, never "0".
- "Talked about" needs at least 2 kinds of source; one loud source is not buzz.
- Friends are named only when each one allows it. Otherwise a count.
- Venues cannot pay for buzz, reasons or order. Every buzz sheet and Why sheet says so.
- Posts are linked, never copied, so nothing is put in a venue's mouth.

**No hidden opt-outs.**
- Every suggestion has Not for me and Why this, one tap from "…". What you hid can be undone later from the hidden list.
- The personalisation switch is in every Why sheet, not only in Settings.
- The Thursday nudge keeps its switch, and the weekend page shows it. Every Tilly nudge has its off switch in the nudge itself.
- Cancel request is on screen in every state before the venue confirms. Cancel booking is always on screen once you are booked.
- "No thanks" buttons say what they do in plain words; no shaming copy ("No, I don't like fun").

**No surprise actions.**
- Nothing is sent to a venue, a crew or a friend without your tap, and you see the exact message first. Nothing is kept to send later while you are offline.
- Nothing is charged in the app. Deposits are shown in the venue's own words and paid to the venue directly.
- The app never says a venue was told when it was not.
- Personal reasons never appear on shared screens; a sensitive fact is never the stated reason.

---

## Open questions for Nilay

Each question is Nilay's to decide. **Until he answers, the safe default applies**, and the rows named can start on it.

| # | Question | Options | Recommended | Safe default until answered | Rows that wait |
| --- | --- | --- | --- | --- | --- |
| Q1 | The time switch. Your brief says Now, Tonight, Weekend. Spec 20 has **six** windows: Now, Today, Tonight, Tomorrow, This weekend, Pick a day, and `pex40` built six pills. (The Explore plan asks the same as its D5: one answer serves both.) | (a) All six, as spec 20. (b) Only your three | **(a).** "Today" and "Tomorrow" are how day plans (hikes, museums, brunch) get found | (a) all six, as built | `pex40`, `pex41` (not `pui` rows); `pui30`, `pui08` (the limited pills) |
| Q2 | Tilly on screens without the Tilly bar | (a) A nav-bar button. (b) A floating button above the tab bar | **(a).** A floating button covers cards and docked buttons | (a) | `pui05`, `pui10`, `pui16` |
| Q3 | Name of the buzz page | "What people are talking about" / "Talked about" / "Trending in Nairobi" | **"What people are talking about"** as the page title; "Talked about" on short labels | The recommended names; cheap to change later | none needs to wait (`pui08`, `pui09`, `pui38`, `pui39` use the name) |
| Q4 | Ship the talked-about page before Meta approves the social API? | (a) Yes, with ticket sites, press, Plansy and posters, and the plain note. (b) Wait | **(a).** It is useful now and honest about what is missing | (a), with the plain note | `pui08`, `pui09`, `pui38`, `pui39` |
| Q5 | Voice. **Fact first: voice is off on the phone today** (the sheet says "Voice is coming soon") and the web has none, because no free on-device speech module is in the app | (a) No mic anywhere until a free on-device module exists. (b) On the web only, use the browser's speech service with a consent line (audio goes to the browser maker). (c) Pay for a speech service | **(a)**, in line with `plaskm` (no paid or outside speech service) | (a): no mic button in any row | `pui05`, `pui06`, `pui10`, `pui12` |
| Q6 | The Thursday nudge. **Fact first: it is built.** Each Thursday afternoon one nudge goes to the organiser of each crew with no weekend plan, at most one a week, with an opt-out switch. It is on unless switched off. This plan adds only the card and page in the app | (a) Keep the built nudge as it is. (b) Make it off until a person turns it on (a change to what is built; needs a notify row). (c) Send it to every member, not only the organiser (needs a notify row and the alert caps) | **(a).** It already has its switch and its weekly limit; `pex140` tests its time and content | (a): nothing about the built nudge changes | `pui14` |
| Q7 | Holds. **Fact first: GD-5 is decided.** The agent can ask any venue to hold a table; no venue sign-up is needed; the confirm-by time is ours (K7). G6 owns the hold sheet and G8 the agent's hold; G8 has not started. This plan draws and builds no hold | (a) No hold in the app until G6 and G8 are built in `plan/12`'s order. (b) Pull G6's hold sheet forward as a design-only row, drawn to `plan/12` 2.3 and 2.4 | **(a)** | (a): no hold in these rows | none (the hold row is withdrawn; pui24 is withdrawn) |
| Q8 | Good-for chips. Only four have a field in spec 20: Kids, Groups, Outdoors, On a budget. Dates, After work, Sundowners and Birthdays need a tag set on every item, a new field, a new reason code, and ranking and contract changes | (a) Four chips only. (b) Add the other four: a spec row (`pui31`), a server row (`pui32`) and a chips row (`pui33`), about 1.0 % more | **(b)**, after the beta's first Explore is live: occasions are how people think about a night out | (a): four chips | `pui04`, `pui07`, `pui39` (start on four); `pui31`, `pui32`, `pui33` (held) |
| Q9 | The after-save tray | (a) On by default, with its off switch inside. (b) Off by default | **(a)**, at most once in 10 minutes | (b): off; only the toast shows | `pui15` |
| Q10 | Explore home. You approved the map-first screen on 2 Dec (`explore`), and decision 42 names the Nearby, Trending, Collections switch (`explore-up`). Part 2.1 proposes a list-first page with the map behind a button, and no such switch | (a) Map first, as approved; the new parts go at the top of the list sheet; the decision 42 switch stays. (b) List first, as part 2.1; the switch goes | **(b)**: the time pills, chips and reasons need the room, and the list is what answers "what's on tonight" | (a): as approved | `pex41`, `pex42` (not `pui` rows); `pui07`, `pui39` |
| Q11 | Buttons on cards. No card in the approved prototype has action buttons: you tap the card to open it. Part 2.2 proposes Book or Get tickets, Plan this and Save on every card | (a) Cards as approved; actions on the page and in the "…" menu. (b) Three icon buttons on each card | **(b)** for Plan this and Save; Book only on the page (a booking deserves the full page first) | (a): no buttons on cards | `pui03` (the slot), `pui18`, `pui19` |
| Q12 | The buzz pill. Spec 19 puts it under the title line in a neutral colour, "never over the photo"; the built kit draws it that way. The prototype you approved puts it on the photo in soft Cobalt | (a) Spec 19: under the title, neutral. (b) Prototype: on the photo, soft Cobalt (spec 19 then changes) | **(a)**: it cannot be mistaken for an ad or a badge | (a) | `pui04`, and the rows that show the pill (`pui03`, `pui08`, `pui38`) |
| Q13 | The web. Which parts are phone only at the beta? This plan gives the web: shell, Explore with chips and shelf, the talked-about page, Tilly, picks and the weekend plan, the thing-to-do page, booking and tickets | (a) As listed: "Plan this" entry points, crew ideas, the after-save tray and the hidden list are phone only at the beta. (b) Add web rows for those four too (about 1.5 % more). (c) Cut web booking part 2 (`pui40`) as well | **(a)** | (a) | `pui40` (only for option c); no row waits otherwise |
| Q14 | Android. The product ships on Android and the prototype has three Android screens. No row above shoots Android | (a) Shared code must pass on Android now; Android shots and Material touches in a later pass. (b) Every phone row also shoots Android (about a fifth more per phone row) | **(a)** | (a) | none; `pui28` (the board) grows under (b) |
| Q15 | "Plan this": how many taps? `pex109` (engagement plan, queued) makes a ready plan in one tap. The first draft of this plan drew two taps, through a sheet of your crews | (a) One tap to a ready plan; you pick the crew on the share step. (b) Two taps: a crew sheet first, then the plan | **(a)**: fewer steps, and one owner | (a): `pex109` as queued; no crew sheet | `pui18` (including the button on the weekend page) |
| Q16 | "Trending now" beside the talked-about shelf. `oracle/pltrend` adds "Trending now": what is rising on Plansy, counted from saves, Takes, RSVPs, link-outs and new listings, and shown only after a person publishes it. The talked-about shelf is talk in the last 7 days from outside sources and Plansy. Spec 19 keeps them as two separate scores. The approved `explore-up` and `tonight-feed1` shots show one Trending shelf with buzz pills, not two shelves | (a) Both stay: "Trending now" in its slot and the talked-about shelf directly below it, on Explore, Today and web Explore. (b) The talked-about shelf replaces "Trending now" (`pui43` removes pltrend's parts; the trending route and admin queue stay). (c) One shelf with two tabs, "Rising on Plansy" and "Talked about" (a new design row, not written) | **(a)** for the beta: nothing is thrown away, the two scores answer different questions, and we see which one people open. Look again after a month of use and take (b) if one shelf is ignored | (a): both stay; no row deletes "Trending now" until you answer | `pui38`, `pui39` (written for (a)); `pui43` (held; built only for (b)) |

## What the other plans must change

This plan edits no other plan. It asks for these changes; the scribe or the next planning session makes them.

- **Engagement plan (`plan/EXPLORE-ENGAGEMENT-2026-12-03.md`):** it keeps Pri block 132; this plan moved to 133. `pex109` stays the one owner of "Plan this" on cards; it should name `pui18` as the row that adds the other entry points. `pex142` stays the owner of the word, switch, consent and reach tests; it should not add count, countdown or copied-post checks (those are `pui27`'s). `pex111` need not change: the weekend page (`pui14`) does not wait for it and shows the same Explore request as the nudge, not the nudge's list (the nudge sends 3 ideas to one crew; the page shows 4 slots to one person). Nothing in it has to be dropped.
- **Explore plan (`plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md`):** `pex41` and `pex42` should name `pui30` (the v2 look of the parts) and `pui36` (the day and area pickers) in their After, mount the pickers, and build the approved map-first layout until Q10 is answered. `pex41` and `pex42` should expect `pui38` and `pui39` to add the talked-about shelf beside pltrend's "Trending now" part, which stays until Q16 is answered. `pex35` should export its buzz field as the shared `BuzzField` (or import it from `packages/contracts/src/buzz.ts` of `pui41`, whichever merges first), so the field is defined once; `pex35` and `pui41`/`pui42` each add a different line to the API route table. Its D5 and this plan's Q1 are one question.
- **Spec 20 (`pex02`, `pex03`):** a default window is proposed here (Now before 17:00, then Tonight); good-for is Q8.
- **Build plan (`plan/13`):** UI-2a is plskin; the "v3 kit" plskin's hand-over asks for is `pui29` here.
- **Booking design (`DESIGN.md`):** the deposit tap is "Deposit paid" in `plan/12` and "I've paid" in the design; one label should win. `TRACKER_TEXT` has no words for the three cancelled states; this plan proposes closing words for them.
