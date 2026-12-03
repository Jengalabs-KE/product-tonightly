# Plansy UI: Explore, Tilly, suggestions, booking and social buzz

3 Dec 2026. Design plan for the screens. Nothing here is built yet.

**What Nilay asked (3 Dec):** "Ensure the UI represents all the Explore features, the AI assistant, suggestions at your fingertips, and also the booking, and exploring to find on social media what people are talking about."

**What this document gives:** every screen and state those five areas need, on the phone and the web (part 1); what goes on each one and how it looks in prototype v2 (part 2); the gaps, ranked by what brings people back (part 3); 28 build rows, `pui01` to `pui28` (part 4); and the honest-design rules every row must pass (part 5). Open questions for Nilay are at the end.

**Read with:**
- Prototype v2 and its kit: `design/prototype-v2/README.md`, `KIT.md`, `shots/`. Approved by Nilay on 2 Dec (DECISIONS #41).
- The Explore spec: `docs/product/20-explore-and-things-to-do.md` on `oracle/pex02-spec-mac` (the one Explore request, the windows, the ten kinds, the reason codes).
- The Explore and Tilly plan: `plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md` on `oracle/tonightly-explore-plan-mac` (rows `pex40` to `pex52` are its screens).
- Social buzz: `docs/product/19-social-buzz.md`.
- The booking agent: `services/agents/src/booking/DESIGN.md` on `oracle/p10b29-rev2-mac` (24 states and what the tracker says for each).

**How this fits the `pex` rows.** The `pex` plan already queues the Explore kit parts (`pex40`: time switch, kind chips, why line, why sheet, source line), Explore on the phone (`pex41`) and the web (`pex42`), Ask on the web calling Tilly (`pex43`) and Share to Plansy (`pex48`). This plan does not repeat those. It adds what they leave out: good-for chips, the card anatomy, "What people are talking about", Tilly from every screen, the suggestions, the booking flow from a suggestion, "Plan this", and the move of the apps onto the v2 kit.

## The state of things, in four lines

1. **The prototype is ahead of the apps.** Prototype v2 has 90 screens in Cobalt. The apps still draw with the old kit (Dusk, Glow, Flare) and the old tabs (Tonight, Explore, Plan, Activity, Me).
2. **The v2 kit is merged but unused.** `packages/ui-native/src/v2` and `packages/ui-web/src/v2` (Cobalt tokens, `PhotoCard`, `PlaceCard`, `EventCard`, `TrendingCard`, `TabBar`, `SearchField`, `Sheet`, `EmptyState`, `LoadingState`, `TodayFeed`) are imported by no app file.
3. **The engine is mostly there.** Tilly answers (with voice and posters on the phone), Explore feeds, place, event, plan, booking request and night screens are built. The buzz parts (`BuzzPill`, `BuzzLine`, `BuzzSheet`) exist in both kits but no screen shows them.
4. **The missing pieces are the ones people would feel:** a "when" switch, reasons on every card, Tilly from any screen, suggestions that arrive on their own, "what people are talking about", and a booking flow that keeps you informed from tap to table.

---

## Part 1. Screen inventory

**Legend.** *Proto:* the screen id in prototype v2 (`shots/<id>-light.png`), or "no". *Built:* where it is in the apps (mobile `apps/mobile/src/features/…`, web `apps/web/app/(consumer)/…`), or "no". *Status:* **Missing** (nothing anywhere), **Proto only** (designed, not built), **Built, old kit** (works, but on the old kit and look), **Partial** (some of it built), **New design** (designed first in this document). Every screen needs light and dark; the web needs 1440 and 390.

### 1a. Explore

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| E1 | Explore home: Tilly bar, time switch, kinds, good-for chips, list | `explore`, `explore-up` (map, list, Nearby / Trending / Collections; no time switch) | `explore/ExploreScreen.tsx` (search, chips, list or map, feed rows; no Ask bar, no time switch) / `explore/` (place search, map) | Partial | `pex41`, `pex42`, `pui07` |
| E2 | Time switch: Now, Today, Tonight, This weekend, Pick a day | no | no (events page on the web has tonight, weekend, week) | New design | `pex40`, `pex41` |
| E3 | Kinds: Places, Events, Things to do; the ten thing-to-do kinds | no (category chips only) | chips for categories | New design | `pex40`, `pex41` |
| E4 | Good-for chips (dates, groups, kids, after work, sundowners, birthdays, outdoors, on a budget) | no | "Good for dates" chip in search only | New design | `pui04`, `pui07` |
| E5 | Trending shelf, with buzz labels | `explore-up` (Trending), `tonight-feed1` | no | Proto only | `pui07` |
| E6 | Window header line ("Tonight, Sat 5 Dec, 17:00 to 05:00 · All of Nairobi") and weather line | no | no | New design | `pex41` |
| E7 | Loading | `explore-loading` | yes, old kit | Built, old kit | `pex41` |
| E8 | Empty: nothing in this window | `explore-empty` (filters) | yes, old kit | Partial | `pex41` |
| E9 | Empty: "Today's daytime is over" with Tonight and Tomorrow | no | no | New design | `pex41` |
| E10 | Error and offline | `search-error` style | yes, old kit | Built, old kit | `pex41` |
| E11 | Location off: "Location is off, so this is all of Nairobi" | `right-now-error`, `perm-location` | partial | Partial | `pex41` |
| E12 | Filters sheet | `filters` | `explore/components/FiltersSheet` | Built, old kit | `pex41` |
| E13 | Map with photo pins and list sheet | `explore` | `explore/components/AreaMap` / `/map` | Built, old kit | `pex41` |
| E14 | Search results | `search`, `search-empty`, `-loading`, `-error` | `search/SearchScreen.tsx` / `/search` | Built, old kit | later kit move |
| E15 | Collections and a collection | `collection` (+3 states) | feeds / no | Partial | later kit move |
| E16 | This weekend list | `weekend` (+3 states) | feed / `/events` | Partial | `pex41`, `pex42` |
| E17 | Right now | `right-now` (+3 states) | feed strip | Partial | `pex41` |
| E18 | Web Explore at 1440 and 390 | no (only `web-home`, `web-place`) | `/explore`, `/events`, `/map` | Partial | `pex42` |

### 1b. Cards and detail

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| C1 | Place card: photo, name, meta, 2 reasons, friends or rating, one tag | `ask`, `search`, `explore-up` rows | kit `PlaceCard` (one `why` string) | Partial | `pui03` |
| C2 | Event card: time line first, price, tickets source, friends going | `weekend`, `event` | kit `EventCard` (no reasons) | Partial | `pui03` |
| C3 | Thing-to-do card: how long it takes, day part, price, "Good with kids" | no | no | New design | `pui03` |
| C4 | Card flags that win: Sold out, Cancelled, Not re-checked yet, Hours may be out of date | `event-empty`, `event-error` | partial (`stale`) | Partial | `pui03` |
| C5 | Why this? sheet: every reason, sources with links and check times, Not for me, personalisation switch | no (Ask has "How I searched") | no | New design | `pex40`, `pex41` |
| C6 | Buzz pill on a card | `explore-up`, `tonight-feed1` | kit only, unused | Proto only | `pui04`, `pui07` |
| C7 | Place page with buzz line | `place` | `place/PlaceScreen.tsx` / `/places/[placeId]` | Built, old kit (no buzz) | `pui08` |
| C8 | Event page with tickets and "Selling fast" source | `event` (+3 states) | `event/EventScreen.tsx` / `/events/[eventId]` | Built, old kit | `pui26` |

### 1c. What people are talking about (social buzz)

| # | Screen or state | Proto | Built | Status | Row |
| --- | --- | --- | --- | --- | --- |
| S1 | "What people are talking about" shelf on Explore and Today | `tonight-feed1` (Trending in Nairobi) | no | Partial (proto) | `pui07` |
| S2 | "What people are talking about" full page | no | no | **Missing** | `pui08`, `pui09` |
| S3 | Why it's buzzing sheet: one line per source family with its count and link | `buzz` | kit `BuzzSheet`, unused | Proto only | `pui08` |
| S4 | Selling fast: "Mookh shows few tickets left · checked 40 minutes ago" | `explore-up` row | kit only | Proto only | `pui08`, `pui26` |
| S5 | Fresh posts from venues' official accounts (after Meta approval) | no | no | **Missing** | `pui08` |
| S6 | Thin week: "Not much talk yet this week" | no | no | New design | `pui08` |
| S7 | Before Meta approval: the plain note that Instagram is not counted yet | no | no | New design | `pui08` |
| S8 | Loading, error, offline | no | no | New design | `pui08` |
| S9 | "Why no buzz label?" help page | no | no | New design | `pui08` |
| S10 | Web page at 1440 and 390 | no | no | **Missing** | `pui09` |

### 1d. Tilly anywhere

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| T1 | Tilly bar on Today and Explore | `tonight` ("Ask Plansy" field) | Ask bar on Tonight (old kit); not on Explore | Partial | `pex41`, `pui01` |
| T2 | Tilly button in the nav bar of every other screen | no | no | New design | `pui05`, `pui10` |
| T3 | Tilly sheet: context chip, suggestion tray, composer (mic, photo, link) | `tilly` (full chat) | `ask/AskScreen.tsx` (full screen) | Partial | `pui05`, `pui10` |
| T4 | Ask answers: "My pick", "How I searched", one big card, two rows, trust labels | `ask` | yes / `/ask` (own search, does not call Tilly) | Built (phone), old kit; web is `pex43` | `pex43` |
| T5 | Ask loading ("Tilly is looking"), and "Looking live" row | `ask-loading` | yes | Built, old kit | — |
| T6 | Ask nothing found: closest things, what to loosen | `ask-empty` | yes | Built, old kit | — |
| T7 | Voice: listening, transcribing, not clear, mic off, no on-device speech | `take-voice` (for Takes) | `ask/voice/VoiceSheet.tsx` / no | Built (phone) / Missing (web) | `pui12` |
| T8 | Paste a link: reading, read, refused (private address, login page) | no | no | New design | `pui11` |
| T9 | Social link: "I can't open Instagram links. Send a screenshot instead." | no | no | New design | `pui11` |
| T10 | Poster or screenshot: reading, check what we read, could not read | `submit-event` (+2 states) | `ask/PosterSheet` | Built (phone), old kit | `pui11` |
| T11 | Share to Plansy from another app | no | no | Missing | `pex48` |
| T12 | Live look-ups used up: "I've used today's live searches" | `ask` quota line | yes | Built, old kit | — |
| T13 | Tilly on the web: side panel at 1440, sheet at 390, "/" opens it | no | no | **Missing** | `pui06`, `pui12` |
| T14 | Tilly on WhatsApp | `whatsapp` | no | Proto only | not in this plan |

### 1e. Suggestions at your fingertips

| # | Screen or state | Proto | Built | Status | Row |
| --- | --- | --- | --- | --- | --- |
| G1 | Today: "Tilly's picks for tonight" (3 cards with reasons) | `tonight` (Tonight near you shelf) | Tonight "for you" items, no reasons | Partial | `pui13` |
| G2 | Today, first run: one shelf, one question in context | `tonight-new` | onboarding first-open | Partial | `pui13` |
| G3 | Thursday weekend plan card on Today (Thu 12:00 to Sat 12:00) | no | no | **Missing** | `pui14` |
| G4 | Weekend plan page: Fri night, Sat day, Sat night, Sun day, one pick each, swap, Plan this | no | no | **Missing** | `pui14` |
| G5 | After a save: toast, then a tray "3 more like this" | `toast` in kit only | no | **Missing** | `pui15` |
| G6 | Crew page: "Ideas for this crew" (fits everyone, no personal reasons) | `crews` (favourites, try next) | crew route, no ideas | Partial | `pui16` |
| G7 | Not for me: hide, undo toast | no | no | New design | `pui03` |
| G8 | Suggestions switched off (personalisation off): plain list, says why | no | no | New design | `pui13` |
| G9 | Web home picks and weekend plan | `web-home` (live plan + one shelf) | `/` home | Partial | `pui17` |

### 1f. Booking from a suggestion

| # | Screen or state | Proto | Built (phone / web) | Status | Row |
| --- | --- | --- | --- | --- | --- |
| B1 | Book from any card: one tap opens the booking sheet, filled in | `booking` (from It's on) | `plan/screens/Booking.tsx` (from a plan only) | Partial | `pui19` |
| B2 | The booking sheet shows the same reasons as the card | no | no | New design | `pui19` |
| B3 | "How the ask is sent" and "What the venue reads" (GD-18) | `booking` | partial ("Checking how {venue} takes bookings") | Partial | `pui19` |
| B4 | Hold a table while the crew decides | no | no | **Missing** | `pui24` |
| B5 | Tracker: Sending, Sent, Seen, Waiting, Nudged, Checking a detail | `booking-tracker` (+2 states) | partial | Partial | `pui20` |
| B6 | Venue offered another time: "They can do 21:00. Take it?" | `re-plan` | no | Proto only | `pui21` |
| B7 | Venue asked a question / deposit / our team is checking | no | no | **Missing** | `pui21` |
| B8 | Booked: the moment and the pass | `booked`, `its-on` | partial (Result) | Partial | `pui22` |
| B9 | Change time or size, running late, cancel | `running-late` | no | Partial (proto) | `pui22` |
| B10 | Declined, no reply, could not send, venue stopped: options | `re-plan` | no | Partial (proto) | `pui23` |
| B11 | Event tickets: link out to the seller, with source and check time | `event` | partial | Partial | `pui26` |
| B12 | Web booking at 1440 and 390 | no | venue side only | **Missing** | `pui25` |

### 1g. Plans with friends

| # | Screen or state | Proto | Built | Status | Row |
| --- | --- | --- | --- | --- | --- |
| P1 | "Plan this" from any card: pick a crew or start a plan, item already pitched | `place` ("Pitch to Friday dinner") | `plan/screens/Pitch.tsx` | Partial | `pui18` |
| P2 | New plan, Let Tilly pick, pick 2 or 3, share, plan home, It's on | `new-plan`, `plan-options`, `plan-share`, `plan-home`, `its-on` | `plan/screens/*` / `/plans/*` | Built, old kit | later kit move |
| P3 | Full Huddle (In, Maybe, Pass) | `huddle` | `plan/screens/Vote.tsx` | Built, old kit | — |
| P4 | Guest link (no app) | `guest`, `guest-done` | `/p/[code]` | Built, old kit | — |
| P5 | Tilly's picks for a plan (no personal reasons, hard limits applied quietly) | `plan-options` | partial | Partial | `pui16` |

**Count:** 76 screens and states. 11 are **Missing** everywhere, 16 are new designs written in part 2, the rest are designed or built and need the v2 kit, reasons or buzz.

---

## Part 2. What goes on each screen

### 2.0 Shared look (all screens)

From prototype v2's kit (`KIT.md`). Every row in part 4 follows it.

- **Colour.** Cobalt (`--primary-fill` #2457F5) for the one filled button on a screen, links and selected states. Jacaranda (`--accent`) **only for Tilly** (and Maybe in the Huddle). Status colours only as small text (`--success-text`, `--warning-text`, `--error-text`) on soft fills. Buzz is neutral (`pri` tag tone on a soft Cobalt fill, never Jacaranda, never a red "hot" colour), so it never looks like an ad.
- **Type.** The phone's own font at Apple sizes. Large title 34/41 bold at the top of a tab. Card titles 17/22 semibold. Meta and reasons 15/20 (`.sb`, secondary colour). Freshness and source lines 12/16 (`.cp`). Figtree only for "You're booked." and big moments. Caption 12 is the floor.
- **Shape.** Radius 12 (lists, inputs, thumbnails), 16 (cards, photos), 24 (sheets, hero), capsule (chips, tags). Sheets have a grabber, close on the left, one plain action on the right.
- **One of each.** One filled button per screen. **At most one tag per card.** At most 2 reasons per card.
- **Dark mode** is designed night-first: lighter surfaces for depth, photo glow behind the big moments.
- **States** from the kit: `skeleton` for loading, `emptyState` (64 icon disc, title, one line, one button), `errorState` (amber disc, "Try again"), `offlineBar`, `toast`.
- **Touch.** Every tap target at least 44 by 44 points. Every icon button has a label for screen readers.
- **Contrast.** Text at least 4.5:1; controls and the time switch's selected edge at least 3:1. Checked with the kit's `contrast` / `passesAA`.

### 2.1 Explore home (E1 to E13)

**Job:** answer "what can we do, and when?" in one glance, for any time of day.

**Top to bottom (phone):**
1. **Large title "Explore"**, with the area under it ("Westlands · change"). Collapses on scroll.
2. **Tilly bar.** A search field with a sparkle in Jacaranda, placeholder "Ask Tilly: rooftop for 6 on Friday…", and a mic button on the right. Typing a place name searches; typing a sentence asks Tilly (one field, as built in the Ask bar). Tapping the mic opens the voice sheet.
3. **Time switch.** A segmented control: **Now · Today · Tonight · Weekend**, then a calendar button for "Pick a day". Selected segment uses the kit's one segmented look (white thumb on the track). Default: Now before 17:00, Tonight from 17:00 to 05:00. The switch scrolls away with the title but stays pinned in the list sheet's header when the map is open. All windows follow spec 20 part 2, in city time.
4. **Window line.** One footnote line: "Tonight, Sat 5 Dec, 17:00 to 05:00 · Near you". When location is off: "All of Nairobi. Location is off · Turn on". When there is a fresh forecast: "Dry evening, 21°. Weather: MET Norway".
5. **Kinds.** Three chips: **Places · Events · Things to do**, any mix, all on by default. When "Things to do" is the only one on, a second chip row shows the ten kinds (Outdoors, Wildlife, Sights and culture, Active and sport, Games and fun, Classes and making, Wellness, Family and kids, Shows and screens, Views and sundowners).
6. **Good-for chips.** One scrolling row headed by a small "Good for" label: Dates, Groups, Kids, After work, Sundowners, Birthdays, Outdoors, On a budget. One tap filters. The selected chip uses the kit's one chip-selected look (Cobalt soft fill, Cobalt text, check icon). "Kids" sets `filters.kids`; "On a budget" opens the price chips; "Groups" asks how many (stepper in a small sheet).
7. **What people are talking about** (shelf, only when at least 3 items have a buzz label in the window): title 2 header with "See all", then 3 compact ranked rows as in `explore-up` (thumbnail, name, meta, buzz pill, source line). See 2.3.
8. **The list.** Cards from `POST /explore` (2.2), events first in Tonight. "3 left out over your budget" as a footnote at the end, seen only by you.
9. **Map** button (top right) flips to the map with photo pins and the list as a sheet at the medium detent (as `explore`).

**Main action:** tap a card (opens the place, event or thing). Each card also has Book or Get tickets, Plan this and Save. There is no filled button on Explore home; the cards carry the actions.

**Web (1440):** the same order in a two-column page: Tilly bar and time switch across the top; kinds and good-for chips in a left rail; cards in a 3-column grid; the talked-about shelf as a right rail. At 390 it is the phone layout.

**States:**
- **Loading:** the header and switch draw at once; the list shows 3 card skeletons; the talked-about shelf is not drawn until it has data (no empty shelf).
- **Empty window:** "Nothing on near you tonight." with the closest things from the reply's `empty` field as one row ("Tomorrow night: 12 things in Westlands") and one tinted button "Ask Tilly instead".
- **Today after 17:00:** "Today's daytime is over." Two buttons side by side: Tonight (filled) and Tomorrow (tinted).
- **Filters too tight:** "No match for these filters." with each active filter as a removable chip.
- **Error:** kit `errorState`, "Couldn't load Explore. Try again." The time switch still works.
- **Offline:** `offlineBar` with the time of the saved list; the switch greys out windows not saved.

### 2.2 Place, event and thing-to-do cards (C1 to C5)

One card anatomy for all three kinds. The kit's "a card has a name, one meta line and one social or rating line" rule, with one extra line for reasons.

| Line | Place | Event | Thing to do |
| --- | --- | --- | --- |
| Photo (16 radius, 4:3 on Explore, 44 or 72 thumbnail in lists) | Venue photo; "No photo yet" tile when none | Poster or venue photo | Photo |
| Title (17/22 semibold) + verified seal | "Lantern House" ✓ | "Jazz on the Terrace" | "Karura Forest walk" |
| Meta line (15/20 secondary), `.tnum` for numbers | Rooftop grill · Westlands · KSh 1,800 a head | **Sat 20:00** · Lantern House · KSh 1,000 | About 2 hours · Muthaiga · Free |
| Reasons (15/20; up to 2, from spec 20's codes, joined by " · ") | Open till 23:00 · 12 minutes from you | Starts in 40 minutes · 2 friends are going | Good for a Saturday morning · Dry morning, good for outdoors |
| Social or rating line (13/18) | Faces (20 px) + "Wanjiru went", or ★ 4.6 Plansy (58) | Faces + "Kamau and Nia going" (only friends who allow it) | ★ 4.5 Google (860) |
| The one tag (top right on the photo, glass) | See the rule below | | |
| Actions (plain icon buttons, 44 points) | Book · Plan this · Save | Get tickets · Plan this · Save | Directions · Plan this · Save |

**The one-tag rule, in order (the first that applies wins):** a warning (Sold out, Cancelled, Not re-checked yet, Hours may be out of date) → Unconfirmed → the buzz pill (Talked about, Selling fast, Saved on Plansy) → New this week. "Verified" is a small seal after the name, not a tag. A warning card never shows buzz (`buzzAllowedWith`, built).

**Good-for on cards.** A good-for tag is not drawn on the card (it would break one tag per card). When you pick a good-for chip, its match becomes a reason ("Good for dates"). This needs a new reason code `goodfor.match` in spec 20 (open question Q8).

**Friends.** Named only when each friend allows it; otherwise "2 friends are going". Personal reasons (friends, taste, distance) show only to you, only with personalisation on, and never on a shared screen (plan, guest link, vote).

**Long press or "…"** opens: Why this?, Not for me, Share, Report a problem.

**Why this? sheet (C5).** Sheet at the medium detent: title "Why Tilly showed this"; every reason as a row with an icon; "Where this came from" group with each source, its link and "checked 2 hours ago"; then **Not for me** (plain, red text, hides it with an Undo toast); then the personalisation switch with Nilay's approved words (D7). Footer: "Venues can't pay to appear here or change these reasons."

**States on a card:** loading (skeleton card), photo failed (the "No photo yet" tile), stale hours (the warning tag "Hours may be out of date" and no buzz), hidden (collapses with "Hidden. Undo" for 5 seconds).

### 2.3 What people are talking about (S1 to S10)

**Job:** show what Nairobi is actually talking about this week, from sources we are allowed to read, with credit and a link to each, so a group can decide with confidence.

**Where you find it:** the shelf on Explore home (2.1 step 7) and on Today (proto `tonight-feed1`, "Trending in Nairobi"); "See all" opens the full page. On the web it is a page in the nav under Explore.

**Name on screen:** "What people are talking about" (title), "Talked about" on short labels (open question Q3).

**The full page (phone):**
1. Nav bar title "What people are talking about", back on the left, Tilly button on the right.
2. **The same time switch** as Explore, limited to Now, Tonight, This weekend, and a segmented **All · Events · Places**.
3. **One line under it:** "From public posts by venues and organisers, ticket sites, the press and people on Plansy, in the last 7 days."
4. **Ranked rows** (as `explore-up`): rank number, thumbnail, name, meta line, then the buzz pill ("150+ this week", "Selling fast", "Saved by 40+") and the source line ("Instagram, Plansy · 2h ago").
5. **Under a row with fresh venue posts:** up to 2 "post" rows. Each is the account's name, the network icon, "posted 3 hours ago" and **Open post ↗** (opens the post in the browser or the network's app). We show **no copy of the caption, the image or the video** (the data rule: facts and links only). Our own one-line summary of the fact is allowed when it is a fact we have stored ("New date added: Sat 12 Dec").
6. **Footer** on every page: "Counted from public posts and Plansy activity in the last 7 days. Updated 2 hours ago. Venues can't pay for this." and a link "How buzz is counted".

**Main action:** tap a row (opens the place or event, with the buzz line under the title). On each row a plain "Plan this" button.

**Why it's buzzing sheet (S3, proto `buzz`):** the photo behind, the sheet with "Why Kanzi Rooftop is buzzing", the pill, one row per source family (Instagram: 41 posts by 23 accounts · Open; Plansy: 38 people saved it · 6 Takes; Press: Nation Lifestyle · Open; Forwarded posters: 6), the footer "Buzz never changes a rating or the group vote", one filled button "Add to a plan". Built in the kits as `BuzzSheet`; the words come from `ranking.buzzSheet()`.

**Selling fast (S4):** the row's source line reads "Mookh shows few tickets left · checked 40 minutes ago", and the row's button is "Get tickets ↗". Shown only when the ticket seller itself said so in the last 48 hours.

**States:**
- **Loading:** 4 row skeletons.
- **Thin week (S6):** "Not much talk yet this week." One line: "When people start talking about a place, you'll see it here. Here's what's new instead." Then the New this week shelf. Never "0 mentions" or a made-up list.
- **Before Meta approval (S7):** a small neutral callout at the top, once: "Instagram and Facebook posts aren't counted yet. We're waiting for Meta's approval. Ticket sites, the press and Plansy are." Dismissible.
- **Error:** `errorState`, "Couldn't load what people are talking about."
- **Offline:** `offlineBar`; the list from the last visit, with its time.
- **No label on a place (S9):** nothing on the card. The help page "Why no buzz label?" explains the thresholds in plain words.

**Web (S10):** a 2-column list at 1440 with the Why sheet as a right panel; 390 as the phone.

### 2.4 Tilly anywhere (T1 to T14)

**Job:** Tilly is one tap away from every screen, already knows what you are looking at, and offers the next useful question before you type.

**Where the tap is:**
- **Today and Explore:** the Tilly bar at the top (2.1 step 2).
- **Every other screen** (place, event, collection, talked-about page, plan home, crew, Activity, the booking tracker): a **Tilly button in the nav bar**, top right: a 44-point glass circle with Tilly's mark in Jacaranda. Not a floating button over the content or the tab bar (it would cover cards and the docked buttons).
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
4. **Composer** at the bottom (kit `composer`): text field, mic, a photo button (screenshot or poster), and pasting a link works straight into the field.
5. Answers appear in the sheet as in `ask` (bold one-sentence pick, "How I searched", one big card, two rows). Pull the sheet up for the full chat (`tilly`).

**Voice (T7):** tap the mic. Built on the phone (`ask/voice/`). States: *asking for the mic* (the consent words, first time only), *listening* (a waveform in Cobalt, "Listening… tap to stop"), *writing it down*, *didn't catch that* ("Try again" or "Type instead"), *mic is off* (link to settings), *voice isn't on this phone* (when no free on-device speech module, per `plaskm`: the mic is hidden, never a paid call). Nothing is recorded or sent without the tap.

**Links and posters (T8 to T10):**
- **A web link** (a venue page, a ticket page): a link card appears in the chat, "Reading this page…", then Tilly answers with a card that names the page as its source.
- **A social link** (Instagram, TikTok, Facebook, X): the link card shows the account name only, and Tilly says: "I can't open Instagram links. Send a screenshot instead." with a "Send a screenshot" button. Nothing is fetched (`pex47`).
- **A private or login page:** "I can't open that page." No detail.
- **A poster or screenshot:** "Reading the poster…", then the `submit-event` check screen ("Check what we read": name, date, time, place, price, each editable) and "Send to Plansy". Until a reading model exists: "I can't read images yet. A person on our team will look at it." (honest, per the Explore spec Ask 9).

**Web (T13):** at 1440, a right-side panel (400 wide) that pushes the page; at 390, the same sheet as the phone. Voice on the web: see Q5.

**States:** loading ("Tilly is looking", with the "Looking live" row when a live look-up runs), nothing found (closest things and what to loosen), live look-ups used up ("I've used today's live searches, so this is from what we already know"), error ("Tilly couldn't answer. Try again."), offline (composer disabled, "You're offline").

### 2.5 Suggestions at your fingertips (G1 to G9)

**Job:** good options arrive when you need them (today, the weekend, after you save something, when your crew plans), always with the reason, and never in the way.

**Today: Tilly's picks for tonight (G1).** On Today, under the live plan hero: a `tillyLine` ("Three for tonight, near you") and a horizontal shelf of 3 cards with their reasons. "See more" opens Explore set to Tonight. Before 17:00 the shelf says "For tonight"; after 23:00 it becomes "Still open near you".

**Thursday weekend plan (G3, G4).** From Thursday 12:00 to Saturday 12:00 city time (a holiday Friday moves it to Wednesday), Today shows one card: "Your weekend, in four ideas", 4 small photos, one tinted button "See the plan". The page:
- Four slots: **Friday night · Saturday day · Saturday night · Sunday day**. Each has one pick (card with 2 reasons) and a "Swap" button that shows the next 3.
- At the bottom, one filled button **"Plan this with a crew"**: pick a crew, and every slot you kept becomes an option in a plan (Simple mode).
- "Not this weekend" (plain) hides the card until next Thursday.
- No push by default. The push ("Your weekend ideas are ready") is off until you turn it on, from this page or Settings › Notifications (Q6).

**After a save (G5).** The kit toast "Saved to Want to go · Undo", then a small tray slides up above the tab bar: "More like Lantern House" and 3 thumbnails with one reason each. It closes on scroll, after 8 seconds, or with ×. A "Don't show after saves" line sits in the tray itself. It never shows twice in 10 minutes.

**Crew ideas (G6, P5).** On a crew page: "Ideas for Friday dinner crew", 3 cards from `for: plan`. Only shared reasons (time, distance from the crew's usual area, price fits, "Takes groups of 6"). Hard limits (diet, allergy, budget) are applied quietly and the line says "Fits everyone's settings", never whose.

**Switched off (G8).** With personalisation off, the shelves still show, ordered for everyone, and the line says "Not personalised. Turn on in Why this?". Nothing personal is used.

**Not for me (G7):** on every suggestion, one tap from "…" and from the Why sheet. Undo toast.

**Web (G9):** the web home shows the same picks shelf beside the live plan, and the weekend plan as a page.

**States:** loading (shelf skeleton), nothing to suggest ("Nothing new near you tonight. Try another area." with an area picker), error (the shelf is hidden; Today never shows an error box for a suggestion).

### 2.6 Booking from a suggestion (B1 to B12)

**Job:** from any card, one tap starts a real booking; you see exactly what will be sent; you always know where it stands; and you can change or cancel at any time.

**The tap.** "Book" on a place card, a Tilly answer, the weekend plan or It's on. On an event card the button is **"Get tickets ↗"**: we open the seller's page with its name and check time ("Tickets on Ticketsasa · checked 1h ago"). We do not sell tickets.

**The booking sheet (B1 to B3, proto `booking`).** Form sheet with grabber.
1. A small card of what you are booking: photo, name, **the same 2 reasons you saw** ("Open till 23:00 · Takes groups of up to 8"). From a plan, only shared reasons.
2. Grouped rows, filled from the window and the plan: party size, day and time, name on the booking, a note (optional, 140 characters).
3. **"How the ask is sent"** (GD-18): "Tilly sends it on WhatsApp to Lantern House. Our team confirmed their number by phone." Or, where the number is not confirmed: "Send it from my WhatsApp" (Tilly writes it, you tap send).
4. **"What the venue reads":** the exact message.
5. The honest line: "Nothing is charged. You can cancel any time before they confirm."
6. One filled button: **"Send request"**. This tap is the approval the booking agent needs; nothing is sent without it.

**Hold a table while the crew decides (B4).** Only at venues that offer holds (plan/12 2.3, G8's hold). On plan home, before picks close: "Hold a table at Saffron Yard till 18:00?" One tinted button. The release time is **the venue's own**, shown as text ("Held till 18:00"); a countdown appears only in the last 30 minutes and only because the hold really ends then. "Let it go" is always visible. When it lapses: "The hold at Saffron Yard ended at 18:00." No hold where the venue has not agreed.

**The tracker (B5, proto `booking-tracker`).** On plan home and as its own screen. A step line (Sent · Seen · Confirmed) and one status sentence. What each agent state shows:

| Agent state | What you see | Your options |
| --- | --- | --- |
| `draft` | Ready to send | Send request |
| `approved`, `sending` | Sending… | — |
| queued for 09:00 | "It's late, so we'll send it at 9:00am." | Cancel |
| `sent`, `delivered` | Sent to Lantern House | Cancel request |
| `read` | Seen by Lantern House | Cancel request |
| `waiting` | "Usually replies in about 15 minutes" (only when we have their real average) | Cancel request |
| `followed_up` | "We nudged them once." | Cancel request |
| `clarifying` | "Checking a detail with them." | — |
| `needs_info` | "Lantern House asked: Is it for a birthday?" | Answer (text field) |
| `counter_offered` | "They can do 21:00, not 20:00. Take it?" | Take 21:00 · No, show other places |
| `deposit_info` | "They ask a KSh 2,000 deposit to Lantern House, paid at the door." (amount, payee, their rule, word for word) | OK · Show other places |
| `human_review` | "Our team is reading their reply." | — |
| `confirmed` | You're booked (the moment, then the pass) | Change · Running late · Cancel |
| `declined` | "Lantern House can't take you tonight." | Options |
| `no_reply` (45 minutes) | "No answer from Lantern House yet." | Options, and keep waiting |
| `send_failed`, `venue_opted_out` | "We couldn't send this one." | Options |
| `expired` | "This request has closed." | Options |
| `withdrawn`, `cancelled_by_user` | "Cancelled. We told Lantern House." | Book somewhere else |
| `cancelled_by_venue` | "Lantern House cancelled." | Options, and we tell the crew |

**Counter-offer and questions (B6, B7, proto `re-plan`).** The venue's offer as a card: "They can do 21:00." If the venue gave a time limit to answer, it is shown as text ("They'll keep it till 19:30"). One filled "Take 21:00", one plain "No thanks, show other places". After the time ends: "That offer has ended."

**Booked (B8, proto `booked`).** "You're booked." in Figtree with the pop (haptic on the phone), then the Wallet-style pass: day, time, table for 5, deposit, code, "Free to cancel until 18:00". Under it: Add to calendar · Share with the crew · Directions. **"Cancel booking" stays visible.**

**Changes (B9).** Change time or party size: a small sheet, then "Send change" (a new tap, a new approval). A size change of 1 or 2 goes as a note inside the booking. Running late (proto `running-late`): "Tell them we're 20 minutes late" sends one message; the table stands unless they say no. Cancel: one confirm sheet ("Cancel your table at Lantern House?"), with the venue's own cancellation rule shown.

**When it doesn't work (B10).** One sheet, "Here's what we can do": the next pick from the same list **with its reasons**, "Call Lantern House", "Message them yourself on WhatsApp", "Pick another place with Tilly". No blame, no red screen.

**Web (B12):** the sheet is a centred dialog (560 wide) at 1440 and a full sheet at 390; the tracker sits on the plan page.

**States:** sending (button shows a spinner, the sheet stays), could not load the venue's booking route ("We can't book Lantern House through Plansy yet. Call them or message them yourself." with both buttons), offline (the request is kept and sent when back online, and the sheet says so).

### 2.7 Plans with friends (P1 to P5)

Prototype v2 has the full Simple-mode flow, and the app has the plan screens on the old kit. This plan adds one entry point and two rules:
- **"Plan this" (P1)** on every card, the talked-about page, the weekend plan and Tilly's answers. One tap opens a small sheet: your crews (photo-avatar rows) and "Start a new plan". Picking one adds the item as an option and opens the plan with it pitched. Two taps from a card to a plan.
- **Shared screens show shared reasons only.** A pitched option shows "Open till 23:00 · Takes groups of up to 8", never "You saved 3 rooftop bars".
- **Buzz on the pitch card, never in the vote** (spec 19). The Huddle cards stay buzz-free so talk can't sway a vote.

---

## Part 3. The gaps, ranked by what brings people back

Ranked by how much each one creates a reason to open Plansy again this week. Each gap names the rows that close it.

| Rank | Gap | Why it brings people back | Closed by |
| --- | --- | --- | --- |
| 1 | **The apps are not on the v2 kit or tabs.** Everything Nilay approved looks different in the app | Every other gain is judged by how the app looks and feels. The approved premium look is the base for return visits | `pui01`, `pui02` (shell and tabs), then each row builds on v2 |
| 2 | **No "when" switch, no reasons on cards** | "What's on tonight?" answered in one glance, every day, is the habit loop. Reasons build trust that the list is worth checking | `pex40`, `pex41`, `pex42`, `pui03`, `pui07` |
| 3 | **Suggestions don't come to you** (no picks on Today with reasons, no Thursday weekend plan) | A weekly ritual (Thursday) and a daily one (tonight's three) are the strongest return triggers; both need no typing | `pui13`, `pui14`, `pui17` |
| 4 | **No "Plan this" from a card** | Every plan pulls friends in through WhatsApp; that is how the app grows and how people come back to vote | `pui18` |
| 5 | **No "What people are talking about"** | New, changing content every day; FOMO without fake scarcity. Gives a reason to look even with no plan | `pui08`, `pui09` |
| 6 | **Booking stops at the request** (no hold, tracker states, counter-offers, changes, options when it fails) | A booking that just works makes the next plan start in Plansy instead of WhatsApp | `pui19` to `pui25` |
| 7 | **Tilly only lives on Ask** | Help one tap away on every screen turns "I'll check later" into a decision now | `pui05`, `pui06`, `pui10`, `pui11`, `pui12` |
| 8 | **No after-save tray, no crew ideas** | Each save and each crew visit becomes the next idea | `pui15`, `pui16` |
| 9 | **Event tickets path is thin** | Trust: you see who sells, when we checked, and go there | `pui26` |
| 10 | **No honest-design guard and no screenshot board** | Trust lost to one fake count is hard to win back | `pui27`, `pui28` |

---

## Part 4. Build rows

Same columns as the agency build plan, section 3. **Pri** is a proposal (block 132, after the `pex` block 131); the scribe gives the final numbers. **Tier 4** (Plansy beta scope). **Wave** is this plan's own order: 1 shell and kit, 2 Explore and Tilly, 3 suggestions and Plan this, 4 booking, 5 proof. **%** is the share of a week's usage. All rows are 30 to 90 minutes, all run on the Mac, all use fixtures (no key, no account, no paid service).

**Every row's Done when includes, without repeating it in the table:**
- Screenshots of every state the row lists, light and dark, at **phone 390 by 844** and, for web rows, **web 1440 and 390**, saved in `.shots/<row id>/` on the branch, and compared side by side with the prototype v2 shot named in part 1.
- **Kit tokens only:** `grep` finds no hex colour, raw palette token, px font size or px radius in the row's changed files; only v2 kit components (no local button, chip, tag or card).
- **Contrast:** every text pair at least 4.5:1 and every control edge at least 3:1, checked by the kit's `passesAA` in a test.
- **Touch and screen readers:** every tap target at least 44 by 44; every icon button has a label; the reasons and the buzz pill read as full sentences.
- **Honest design:** the part 5 checks that apply to the row.
- Its own package's lint, typecheck and tests pass (`pnpm turbo run lint typecheck test --filter=<package>`). No CI (rule 11). A review follows each build row (decision 144).

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 132.01 | 4 | `pui01` | Plansy | 1 | Phone shell on the v2 kit: the v2 `ThemeProvider` beside the old one, the v2 `TabBar` (glass), tabs **Today · Explore · Plans · Activity · Me** (DECISIONS #41), the Tilly bar on Today | `apps/mobile/src/shell/tabs.ts`, `TabsLayout.tsx`, `RootLayout.tsx`, `apps/mobile/src/features/tonight/AskBar.tsx` | — | build-plus | mac | The five tabs read the decided labels in both themes; old screens still render inside the new shell (test walks every tab); shots of each tab root | 0.5 | proposed |
| 132.02 | 4 | `pui02` | Plansy | 1 | Web shell on the v2 kit: nav labels from the same tab set, the "Ask Tilly" nav item, the "/" shortcut hook (opens nothing yet) | `apps/web/src/consumer/components/Nav.tsx`, `apps/web/app/(consumer)/layout.tsx` | — | build | mac | Nav matches the phone's labels at 1440 and 390; "/" fires the hook in a test; focus ring visible | 0.3 | proposed |
| 132.03 | 4 | `pui03` | Plansy | 1 | Kit: one Explore card for place, event and thing to do: photo, title and seal, meta line, up to 2 reasons, social or rating line, the one-tag rule (warning, Unconfirmed, buzz, New), actions, "…" menu with Why this and Not for me (Undo toast). Both kits | `packages/ui-native/src/v2/exploreCard.tsx`, `packages/ui-web/src/v2/exploreCard.tsx`, stories, tests | `pex40` | build | mac | A story per kind and per state (normal, warning, Unconfirmed, buzz, no photo, hidden), light and dark; a test proves a warning card shows no buzz and never more than one tag or two reasons | 0.5 | proposed |
| 132.04 | 4 | `pui04` | Plansy | 1 | Kit: good-for chip row (8 occasions, one selected look, the Groups stepper sheet) and the buzz parts moved onto v2 tokens and exported from `v2` (`BuzzPill`, `BuzzLine`, `BuzzSheet`) | `packages/ui-native/src/v2/goodFor.tsx`, `packages/ui-native/src/v2/buzz.tsx`, `packages/ui-web/src/v2/goodFor.tsx`, `packages/ui-web/src/v2/buzz.tsx`, tests | `pui03` | build | mac | Stories for every buzz state in spec 19 (talked about, rising, selling fast, saved on Plansy, none) and every chip state; the pill uses the neutral `pri` tone, never Jacaranda; none draws anything with no label | 0.4 | proposed |
| 132.05 | 4 | `pui05` | Plansy | 1 | Kit (phone): `TillyButton` for nav bars and `TillySheet`: context chip, 3-prompt suggestion tray, kit composer with mic, photo and link paste | `packages/ui-native/src/v2/tilly.tsx`, stories, tests | `pui01` | build | mac | Stories: closed, open with context, tray, typing, listening, no-voice (mic hidden); the button is 44 points with a label; Jacaranda only on Tilly's mark | 0.4 | proposed |
| 132.06 | 4 | `pui06` | Plansy | 1 | Kit (web): Tilly side panel (400 wide at 1440, sheet at 390), same parts as `pui05`; Esc closes; focus is trapped while open and returns to the opener | `packages/ui-web/src/v2/tilly.tsx`, stories, tests | `pui02` | build | mac | Stories at 1440 and 390; keyboard test (/, Esc, Tab order); panel pushes, not covers, the page at 1440 | 0.4 | proposed |
| 132.07 | 4 | `pui07` | Plansy | 2 | Explore on the phone, after `pex41`: the good-for chip row and the "What people are talking about" shelf (3 ranked rows, only when at least 3 labels in the window), cards switched to the `pui03` card | `apps/mobile/src/features/explore/components/GoodFor.tsx`, `TalkShelf.tsx`, `ItemCard.tsx` | `pex41`, `pui03`, `pui04` | build-plus | mac | Fixture tests: a chip sets the right request field; the shelf hides with 2 labels and shows with 3; a reason from `goodfor.match` shows when a chip is on; shots of normal, loading, empty window, daytime over | 0.5 | proposed |
| 132.08 | 4 | `pui08` | Plansy | 2 | "What people are talking about" page on the phone: time switch, All/Events/Places, ranked rows with pill and source line, venue post rows (account, network, time, Open post, no copied caption or image), Why it's buzzing sheet, thin week, before-Meta note, loading, error, offline; buzz line on the place page; the "Why no buzz label?" help page | `apps/mobile/src/features/talk/`, `apps/mobile/app/talk.tsx`, `apps/mobile/src/features/place/BuzzLine.tsx` | `pui04`, `pui07` | build-plus | mac | Fixture tests per state; a test proves no caption text or image from a post is rendered, every row has a source and a working link, and no row shows a zero or an unrounded count; shots of all 7 states | 0.6 | proposed |
| 132.09 | 4 | `pui09` | Plansy | 2 | The same page on the web, with the Why sheet as a right panel at 1440 | `apps/web/app/(consumer)/talk/` | `pui08` | build | mac | Page tests as `pui08`; shots at 1440 and 390 | 0.4 | proposed |
| 132.10 | 4 | `pui10` | Plansy | 2 | Tilly anywhere on the phone: the nav-bar Tilly button on place, event, collection, talked-about, plan home, crew, Activity and the tracker (through one `Screen` header prop), the sheet with the screen's context and its 3 rule-made prompts, answers inside the sheet | `apps/mobile/src/shell/Screen.tsx`, `apps/mobile/src/features/ask/anywhere/` | `pui05` | build-plus | mac | A test opens Tilly from each of the 8 screens and sees the right context chip and prompts; a prompt tap sends the right Ask on the fixture; shots of the sheet on 3 screens | 0.6 | proposed |
| 132.11 | 4 | `pui11` | Plansy | 2 | Links and posters in the Tilly sheet: web link (reading, read with source), social link (shown, not fetched, "Send a screenshot instead"), refused page, poster (reading, check what we read, "I can't read images yet") | `apps/mobile/src/features/ask/anywhere/shared/` | `pui10` | build | mac | Fixture tests per state; a fetch spy proves a social link makes no call; shots of 5 states | 0.4 | proposed |
| 132.12 | 4 | `pui12` | Plansy | 2 | Tilly anywhere on the web: the panel in the consumer layout, context per page, the prompts, voice states behind the free on-device rule (mic hidden where it is not available; Q5) | `apps/web/app/(consumer)/_tilly/` | `pui06`, `pex43` | build-plus | mac | Page tests: "/" opens it on 5 pages with the right context; no mic and no audio call when on-device speech is missing; shots at 1440 and 390 | 0.5 | proposed |
| 132.13 | 4 | `pui13` | Plansy | 3 | Today: "Tilly's picks for tonight" shelf (3 cards with reasons, See more to Explore Tonight), its time-of-day titles, the personalisation-off version, loading and nothing-to-suggest states | `apps/mobile/src/features/tonight/TillyPicks.tsx` | `pui01`, `pui03` | build-plus | mac | Fixture tests: titles change at 17:00 and 23:00 city time; with personalisation off no personal reason shows and the line says so; shots of 4 states | 0.4 | proposed |
| 132.14 | 4 | `pui14` | Plansy | 3 | Thursday weekend plan: the Today card (Thu 12:00 to Sat 12:00, a Friday holiday moves it to Wednesday), the four-slot page with Swap, "Plan this with a crew", "Not this weekend"; push off by default with its switch | `apps/mobile/src/features/suggest/weekend/`, `apps/mobile/app/weekend-plan.tsx` | `pui13`, `pui18` | build-plus | mac | Clock tests for the window and the holiday shift; "Not this weekend" hides it until next Thursday; "Plan this with a crew" makes a plan with the kept slots as options; the push switch starts off; shots of card, page, swap, empty | 0.6 | proposed |
| 132.15 | 4 | `pui15` | Plansy | 3 | After a save: the toast, then the "More like this" tray (3 items, one reason each), closes on scroll, after 8 seconds or ×, at most once in 10 minutes, "Don't show after saves" inside the tray | `apps/mobile/src/features/suggest/afterSave/` | `pui03` | build | mac | Tests for each close path, the 10-minute limit and the off switch; shots of toast and tray | 0.3 | proposed |
| 132.16 | 4 | `pui16` | Plansy | 3 | Crew ideas: "Ideas for this crew" (3 cards from `for: plan`), shared reasons only, "Fits everyone's settings", and the same rule on Tilly's picks for a plan | `apps/mobile/src/features/suggest/crew/`, the crew route's mount line | `pui03` | build | mac | A test proves no personal reason code and no member name for a hard limit ever reaches the screen; shots of normal, loading, empty | 0.4 | proposed |
| 132.17 | 4 | `pui17` | Plansy | 3 | Web: picks shelf on the home beside the live plan, and the weekend plan page | `apps/web/app/(consumer)/_suggest/`, `apps/web/app/(consumer)/weekend/` | `pui13`, `pui14` | build | mac | Page tests as `pui13` and `pui14`; shots at 1440 and 390 | 0.5 | proposed |
| 132.18 | 4 | `pui18` | Plansy | 3 | "Plan this" from any card, the talked-about page and Tilly's answers: a sheet of crews and "Start a new plan"; the item lands pitched (Simple mode); shared reasons only on the pitch; buzz on the pitch card, none on vote cards | `apps/mobile/src/features/plan/planThis/` | `pui03` | build-plus | mac | Two taps from a card to a plan with the item pitched (test); a test proves the vote card has no buzz pill; shots of sheet, empty (no crews yet), done | 0.5 | proposed |
| 132.19 | 4 | `pui19` | Plansy | 4 | Book from a suggestion: one tap from a card, Tilly's answer, the weekend plan or It's on opens the booking sheet filled in, with the card's 2 reasons, "How the ask is sent" (GD-18), "What the venue reads", "Nothing is charged" line, "Send request" as the approval tap; the "can't book through Plansy" and offline states | `apps/mobile/src/features/plan/screens/Booking.tsx`, `apps/mobile/src/features/plan/booking/Sheet.tsx` | `pui03` | build-plus | mac | Tests: nothing is sent without the tap; the reasons match the card's; from a plan no personal reason shows; shots of 4 entry points and 3 states | 0.6 | proposed |
| 132.20 | 4 | `pui20` | Plansy | 4 | Booking tracker: the step line and the sentence for each of the 24 agent states (part 2.6 table), "usually replies in about N minutes" only with a real average, the 09:00 queue line | `apps/mobile/src/features/plan/booking/Tracker.tsx`, tests | `pui19` | build | mac | A table test covers every state in `BOOKING_STATES` with its sentence and options; no reply-time line without data; shots of 6 states | 0.5 | proposed |
| 132.21 | 4 | `pui21` | Plansy | 4 | Venue answers: counter-offer (the venue's own answer window as text, "That offer has ended"), the venue's question with an answer field, deposit info word for word, "Our team is reading their reply" | `apps/mobile/src/features/plan/booking/Answers.tsx`, tests | `pui20` | build | mac | Fixture tests per state; a tap after the offer ends is refused with the right words; shots of 4 states | 0.5 | proposed |
| 132.22 | 4 | `pui22` | Plansy | 4 | Booked and changes: "You're booked." moment with haptic, the pass, Add to calendar, Share with the crew, Directions, Change time or size (new approval tap), Running late, Cancel always visible with the venue's rule | `apps/mobile/src/features/plan/booking/Booked.tsx`, `Change.tsx`, tests | `pui20` | build-plus | mac | Tests: Cancel is on screen in every confirmed state; a change sends only after its own tap; Reduce Motion turns the pop off; shots of 5 states | 0.6 | proposed |
| 132.23 | 4 | `pui23` | Plansy | 4 | When it doesn't work: declined, no reply, could not send, venue stopped, expired, venue cancelled: "Here's what we can do" with the next pick and its reasons, call, message yourself, ask Tilly; the crew is told when the venue cancels | `apps/mobile/src/features/plan/booking/Options.tsx`, tests | `pui20` | build | mac | Tests per state; the next pick shows its reasons; no red error screen; shots of 4 states | 0.4 | proposed |
| 132.24 | 4 | `pui24` | Plansy | 4 | Hold a table while the crew decides, only at venues that offer it: the offer on plan home, "Held till 18:00" as text, a countdown only in the last 30 minutes, "Let it go", the lapse notice | `apps/mobile/src/features/plan/booking/Hold.tsx`, tests | `pui20` | build | mac | Tests: no hold offer at a venue without holds; no countdown before the last 30 minutes; the time shown equals the venue's release time; shots of 4 states | 0.4 | proposed |
| 132.25 | 4 | `pui25` | Plansy | 4 | Web booking: the sheet as a 560 dialog at 1440 and a sheet at 390, the tracker and the options on the plan page | `apps/web/app/(consumer)/plans/[planId]/_booking/` | `pui19`, `pui20`, `pui23` | build-plus | mac | Page tests as `pui19`, `pui20`; keyboard and focus test for the dialog; shots at 1440 and 390 | 0.6 | proposed |
| 132.26 | 4 | `pui26` | Plansy | 4 | Event tickets: "Get tickets ↗" with the seller's name and check time on cards and the event page, "Selling fast" only from the seller within 48 hours, Sold out (waitlist) and Cancelled states with no buzz. Phone and web | `apps/mobile/src/features/event/Tickets.tsx`, `apps/web/app/(consumer)/events/[eventId]/_tickets/` | `pui04` | build | mac | Tests: no "Selling fast" with a signal older than 48 hours or with a warning; every ticket button names its seller; shots of 4 states at phone and web sizes | 0.4 | proposed |
| 132.27 | 4 | `pui27` | Plansy | 5 | Honest-design checks as tests: every suggestion has Not for me and Why this; every count is rounded down and never zero; every countdown has a real deadline field behind it; every opt-out is at most 2 taps away; no pre-ticked consent; no copied post text | `apps/mobile/src/features/suggest/__tests__/honest.test.tsx`, `apps/web/test/honest.test.tsx` | `pui08`, `pui13`, `pui24` | build-plus | mac | The tests pass on every `pui` screen and fail on a planted fake count, a planted countdown without a deadline and a planted copied caption | 0.4 | proposed |
| 132.28 | 4 | `pui28` | Plansy | 5 | Screenshot board: every `pui` screen and state at phone 390 and web 1440 and 390, light and dark, beside its prototype v2 shot, with a contrast table | `design/app-shots/pui/` (index page, shots, `CONTRAST.md`) | all `pui` rows | build-plus | mac | The board opens offline; every state in part 1 marked `pui` has a shot; the contrast table has no pair under 4.5:1 for text or 3:1 for controls | 0.4 | proposed |

**Total:** 28 rows, about 13 % of a week's usage. `pui01`, `pui02`, `pui05` and `pui06` need nothing and can start today. `pui03` waits for `pex40` (the why line and time switch parts), and `pui07` for `pex41` (the Explore screen). `pui18` sits in wave 3 because the weekend plan (`pui14`) uses its sheet.

**Not in these rows (on purpose):** the kit parts and Explore screens of `pex40` to `pex43`; Share to Plansy (`pex48`); moving the existing search, collection, plan and night screens onto the v2 kit (a separate kit-move plan, likely in the build plan being written today); Tilly on WhatsApp; the live social feeds (wait on Meta, `pex81`).

---

## Part 5. Honest design: no dark patterns

These rules apply to every row. `pui27` turns them into tests.

**No fake scarcity.**
- "Selling fast" shows only when the ticket seller itself said so in the last 48 hours, with the seller's name and when we checked.
- A countdown appears only for a real deadline: the organiser's "picks close", a venue's hold release time, or the venue's own answer window. Never "Only 2 tables left" from us, never "Book in the next 10 minutes".
- No "X people are looking at this".

**No fake social proof.**
- Counts are rounded down ("40+", "120+"), never up. A count below the threshold shows nothing, never "0".
- "Talked about" needs at least 2 kinds of source; one loud source is not buzz.
- Friends are named only when each one allows it. Otherwise a count.
- Venues cannot pay for buzz, reasons or order. Every buzz sheet and Why sheet says so.
- Posts are linked, never copied, so nothing is put in a venue's mouth.

**No hidden opt-outs.**
- Every suggestion has Not for me and Why this, one tap from "…".
- The personalisation switch is in every Why sheet, not only in Settings.
- The weekend push starts off. Every Tilly nudge has its off switch in the nudge itself.
- Cancel booking is always on screen once you are booked. "Let it go" is always on screen during a hold.
- "No thanks" buttons say what they do in plain words; no shaming copy ("No, I don't like fun").

**No surprise actions.**
- Nothing is sent to a venue, a crew or a friend without your tap, and you see the exact message first.
- Nothing is charged in the app. Deposits are shown word for word from the venue, paid only where the venue says.
- Personal reasons never appear on shared screens; a sensitive fact is never the stated reason.

---

## Open questions for Nilay

| # | Question | Options | Recommended |
| --- | --- | --- | --- |
| Q1 | The time switch: your brief says Now, Tonight, Weekend; spec 20 also has Today and Pick a day | (a) All five, as spec 20. (b) Only the three | **(a).** "Today" is how day plans (hikes, museums, brunch) get found; it hides itself after 17:00 |
| Q2 | Tilly on screens without the Tilly bar | (a) A nav-bar button. (b) A floating button above the tab bar | **(a).** A floating button covers cards and docked buttons |
| Q3 | Name of the buzz page | "What people are talking about" / "Talked about" / "Trending in Nairobi" | **"What people are talking about"** as the page title; "Talked about" on short labels |
| Q4 | Ship the talked-about page before Meta approves the social API? | (a) Yes, with ticket sites, press, Plansy and posters, and the plain note. (b) Wait | **(a).** It is useful now and honest about what is missing |
| Q5 | Voice on the web | (a) Hide the mic unless the browser can turn speech to text on the device. (b) Use the browser's speech service with a consent line (audio goes to the browser maker) | **(a)**, in line with `plaskm` (no paid or outside speech service) |
| Q6 | The Thursday weekend push | (a) Off by default, offered once on the weekend page. (b) On by default | **(a)** |
| Q7 | Holds while the crew decides | Only at venues that agreed to holds (G8), or nowhere at the beta | **Only where agreed** |
| Q8 | Good-for chips need a new reason code (`goodfor.match`, "Good for dates") and a good-for tag set on items | Add to spec 20 / leave good-for as filters only | **Add to spec 20** (a small spec row, before `pui07`) |
| Q9 | The after-save tray | On by default with its off switch inside / off by default | **On**, at most once in 10 minutes |
