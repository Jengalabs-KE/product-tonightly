# Plansy prototype v3: the full data, and the free and paid tiers

9 Dec 2026. Plan 19, rows **U1** (the app on the full data) and **B2** (free and paid tiers: limits and the upgrade screen). A clickable phone prototype, light and dark, in the style of prototype v3 (`design/prototype-v3/` on `oracle/pv3`). Task pu1 builds U1 from it and task pb2b builds the B2 limits from it.

Every place, event, person, price and count is made up. Every Plus price and limit is labelled **Example**: Nilay has not chosen yet (the B2 decision row is task pbb1).

## How to open it

- Open `design/prototype-v3-data/index.html` in any browser. It works offline: no web fonts, photos or map tiles load from the internet.
- The board shows every screen in light and dark, grouped by row. Tap a screen to open it at phone size, then tap through it.
- One screen: `index.html#place--dark`, or `index.html?screen=place&theme=dark`.
- Shots: `shots/<id>-light.png` and `shots/<id>-dark.png`, 390 by 844. Re-shoot with `python3 design/prototype-v3-data/shoot.py` (add ids to shoot only some).
- Check: `python3 design/prototype-v3-data/check.py`. It fails if a screen id lacks a light or dark shot, a link or journey step points to an unknown screen id, a screen has no way out, a journey cannot be tapped step by step, an art file is unused or over 40 KB, or any file contains the banned names (the AI vendor's name and the old product name).
- One-file copy for sharing: `python3 design/prototype-v3-data/bundle.py <out.html>` (not committed).

The kit (`kit.js`, `styles.css`, `tokens.css`, `build-tokens.py`, `art/`) and the board (`app.js`) are copied from prototype v3, changed only in the board's groups, journeys and title. `base-map.js` holds v3's drawn map and chip helpers. The new screens are in `screens-data.js` (U1) and `screens-tiers.js` (B2).

## Screens

| Row | Screen id | What it shows | Plan 19 item |
| --- | --- | --- | --- |
| U1 | `today` | Today: Tonight near you, Trending in Nairobi with rounded counts and sources, What's on, New this week, a sources line | Today, trending |
| U1 | `today-stale` | Trend counts 4 hours old: amber note, last counts kept | Today, stale |
| U1 | `today-paused` | Trend sources switched off: the row says paused, no counts shown | Today, source off |
| U1 | `today-error` | One row failed: banner with the time of what is shown, Try again on the row | Today, error |
| U1 | `today-empty` | A quiet area early in the morning: empty rows hidden, one card to a busier area | Today, empty |
| U1 | `trending` | Trending feed: places ranked by posts this week, rounded down, sources named, no poster | Trending feed |
| U1 | `trending-why` | One place's counts by source and day, with the checked time | Trending feed |
| U1 | `trending-stale` | Trend run over 2 hours old: amber note | Trending, stale |
| U1 | `trending-error` | The trending feed failed: Try again; reached by Refresh on `trending-stale` | Trending, error |
| U1 | `trending-none` | No place in Karen has enough posts, every source on: an empty feed said plainly; reached by the Karen chip on `trending` | Trending, empty |
| U1 | `trending-empty` | One trend source paused: the rest only, said plainly | Trending, source off |
| U1 | `explore` | Explore by area: each area with rounded place counts and open now | Explore by area |
| U1 | `explore-area` | One area as a list, with chips and checked dates | Explore by area |
| U1 | `explore-map` | The drawn map, credited to its open map data | Map |
| U1 | `explore-map-pin` | A tapped pin's card with open status and checked date | Map |
| U1 | `explore-empty` | Filters leave nothing: drop a filter or switch area | Explore, empty |
| U1 | `explore-map-empty` | Karen map, Open now and Live music on: no pins, a plain note; reached by "See it on the map" on `explore-empty` | Map, empty |
| U1 | `explore-offline` | Offline: the saved list with its time and no open status | Explore, offline |
| U1 | `explore-map-offline` | Map tiles fail: no map, the saved list shows instead with its time; opened by the map button on `explore-offline` | Map, offline |
| U1 | `explore-error` | The area list failed: Try again | Explore, error |
| U1 | `place` | Place page, full: credited photo, open status, checked date, rating with source and count, hours, menu and prices, what's on | Place page, checked on |
| U1 | `place-2` | Place page scrolled: hours with today marked, menu and prices with source | Place page |
| U1 | `place-error` | The place page failed to load (offline or our side): Try again; reached by the Mlima row on `explore-offline` | Place page, error |
| U1 | `place-sources` | Every fact with its source and checked date; missing fields say so | Checked on |
| U1 | `place-photos` | Photos of the place, each credited | Place page |
| U1 | `place-bare` | Place page with no photo, rating, menu or events | Place page, bare |
| U1 | `place-stale` | Place last checked 3 weeks ago: amber line on the page and the hours | Place page, stale |
| U1 | `events` | Events by day, Thu 11 to Wed 24 Dec, Nairobi time, sources named | Events list |
| U1 | `events-empty` | Nothing tonight: points to the next days | Events, empty |
| U1 | `events-stale` | The daily event run didn't finish: amber note | Events, stale |
| U1 | `events-source-off` | Tickets chip with the ticket seller paused: said plainly, free events from venue sites only; reached by the Tickets chip on `events` | Events, source off |
| U1 | `events-error` | The list failed: Try again | Events, error |
| U1 | `event` | One event with its source and checked time | Events list |
| U1 | `sources` | Every source, what it gives, how often it refreshes, which is paused | Credits, kill switch |
| U1 | `low-data` | Low data on: photos load when tapped, lists and dates still show | Low data (T50) |
| B2 | `plans` | Plans tab; starting a plan is never limited | Tab home |
| B2 | `plan-people-near` | Adding people: 15 added; "Tilly reminds up to 15 on a free plan"; nobody is blocked | Group limit, near |
| B2 | `plan-people-limit` | The 16th person (Faith) still joins and votes; Tilly does not remind her; the organiser shares the link | Group limit, at |
| B2 | `tilly-near` | Tilly: "2 asks left today" | Tilly limit, near |
| B2 | `tilly-limit` | Today's asks used; plans keep working; asks come back at midnight | Tilly limit, at |
| B2 | `plus-compare` | Free, Plus and Plus Group compared, every figure Example | Comparison |
| B2 | `plus-upgrade` | Monthly or yearly, what you get, Continue | Upgrade screen |
| B2 | `plus-not-open` | "Payment is not open yet": the one end of every upgrade tap | Upgrade end |
| B2 | `me` | Me: plan row and Low data | Settings |
| B2 | `me-plus` | The free plan and today's use | Settings |
| B2 | `activity` | Activity tab; a gentle limit note, never a sales push | Tab home |

46 screens, 92 shots.

### Empty, stale and error states per surface

Every cell below was checked by opening its shot. "Not drawn" says why. Low data only changes how photos load, so it is drawn once, on Explore (`low-data`).

| Surface | Empty | Stale | Error | Offline | Source off |
| --- | --- | --- | --- | --- | --- |
| Today | `today-empty` | `today-stale` | `today-error` | Not drawn: works like `explore-offline` (the saved screen with its time) | `today-paused` |
| Trending feed | `trending-none` | `trending-stale` | `trending-error` | Not drawn: works like `explore-offline` | `trending-empty` |
| Explore by area (list) | `explore-empty` | Not drawn: the list shows each place's checked date; a stale place is drawn on `place-stale` | `explore-error` | `explore-offline` (and `low-data`) | Not drawn: the list has no source blocks; a source that is off leaves facts missing, drawn on `place-sources` |
| Map | `explore-map-empty` | Not drawn: the map shows no times | Not drawn: a failed map is the tiles failing, drawn as `explore-map-offline` | `explore-map-offline` | Not drawn: the map has no source blocks (credit is on the map) |
| Place page | `place-bare` (little data) | `place-stale` | `place-error` | `place-error` (the page is not saved on the phone) | `place-sources` (a field no source gives says so) |
| Events list | `events-empty` | `events-stale` | `events-error` | Not drawn: works like `explore-offline`; `events-error` says "Check your connection" | `events-source-off` |

## The journeys, with their taps

1. **Today to a trending place and its sources:** `today` (See all on Trending) → `trending` (row 1) → `trending-why` (the place) → `place` (Where this comes from) → `place-sources`.
2. **Explore by area to the map to a place:** `explore` (Westlands) → `explore-area` (map button) → `explore-map` (a pin) → `explore-map-pin` (the card) → `place`.
3. **What's on:** `today` (See all on What's on) → `events` (an event) → `event` (Venue) → `place`.
4. **Tilly limit to the end of the upgrade:** `tilly-near` (send) → `tilly-limit` (Get 60 asks a day with Plus) → `plus-compare` (Choose Plus) → `plus-upgrade` (Continue) → `plus-not-open`.
5. **Group-size limit:** `plans` (a plan) → `plan-people-near` (the 16th person) → `plan-people-limit` (Let Tilly remind up to 40 with Plus) → `plus-compare`.
6. **Settings:** `me` (Plansy plan) → `me-plus` (Compare plans) → `plus-compare` → `plus-upgrade` → `plus-not-open`.

`check.py` proves each journey can be tapped step by step.

## Choices made

- **Checked dates everywhere.** Places show "Checked 8 Dec" by the open status. Stale shows in amber: places over 7 days, events not updated today, trends over 2 hours (one missed hourly run is not yet stale).
- **Open status is not claimed when stale.** A stale place says "Usually open till midnight", not "Open".
- **Counts are rounded down** ("120+ posts", "240+ places") and always name their sources; we show counts, never posters.
- **Photos carry their credit** under the image ("Photo: the venue's own site"). A place with no photo shows the v3 drawn art, labelled "Drawn art, no photo yet".
- **Menus and prices sit inside the place page**, under "Menu and prices", with their source and date. No menu tab (next sprint).
- **A paused source** shows as paused on `sources`; its blocks either drop it (`trending-empty`) or say it is paused (`today-paused`). Nothing from it is shown as live.
- **The map** is v3's drawn map (no paid tiles), with "© OpenStreetMap contributors" on it.
- **The group limit is on who Tilly reminds, never on who joins or votes.** On a free plan Tilly sends reminders and nudges to up to 15 people in a plan (Example). The 16th person and everyone after still joins, sees the plan, votes and decides; the organiser shares the link with them. This follows option B of the B2 decision row (`docs/business/08-business-model.md`, section 7: "no limit ever stops anyone joining a plan or the group deciding"). **Nilay has not chosen an option yet.**
- **The Tilly limit counts asks, not plan actions.** Voting, deciding, inviting and Book by tap never use asks. Asks come back at midnight, Nairobi time.
- **Limits are offered, not pushed.** Plus appears only at a limit, on the comparison or in settings; no pop-ups on open.
- **Example labels.** Every price and limit carries an "Example" tag. The numbers (10 asks a day and Tilly reminds 15 people free; 60 asks a day and 40 people on Plus; KES 299 a month or 2,500 a year; Plus Group KES 799) are placeholders for the B2 decision row. Only the group limit follows option B. Where the other drawn figures still differ from option B (redrawing them is not part of this fix):
  - **Tilly asks:** drawn as 10 a day free and 60 a day on Plus; option B is 20 messages a day with 5 live searches free, and 200 turns with 60 live searches a month on Plus.
  - **Plus Group:** drawn as Plus limits with "Perks for your crew"; option B is Plus for the organiser and up to 10 crew in their plans, and 4 WhatsApp Plan groups a month.
  - **Plan pass:** option B has KES 99 for one Plan group; it is not drawn.

## Open questions for Nilay (each with a safe default)

1. **The free numbers.** How many Tilly asks a day, and how many people does Tilly remind in a free plan? Default: 10 and 15, labelled Example (the 15 is option B's figure; the 10 is not).
2. **Which B2 option?** The group limit is drawn as option B (Tilly reminds up to 15 free, 40 on Plus; everyone joins and votes). Default: option B until Nilay chooses.
3. **Show the comparison before payments open?** Default: yes, ending at "Payment is not open yet" with "Tell me when it opens".
4. **Stale limits.** Places 7 days, events 1 day, trends 2 hours. Default: as drawn.
5. **Plus Group on the comparison.** Default: shown as a column, marked Example; it may start later.

## Known limits

- The place page uses v3's drawn art in place of real photos; credits are drawn as text under the image.
- Swahili and Sheng copy is not drawn.
- Search, Takes, the plan page and sign-up are not redrawn here; prototype v3 has them.
- Not published as a private page from this seat; the server can publish one with the merge.

## B3: waits for a Fable pass

Paying for Plus by M-Pesa is not designed in this board. Every upgrade tap ends at `plus-not-open`; no number is asked and no money is taken.

- **Entry point:** `plus-upgrade` → Continue. When payments open, Continue goes to the pay sheet instead of `plus-not-open`.
- **States a payment design must cover:** the pay sheet before the tap; waiting for the PIN prompt; slow ("We're checking with M-Pesa"); paid; failed with each M-Pesa reason (cancelled, wrong PIN, not enough money, phone unreachable); unknown; paused after 3 failures; renewal reminders; grace; lapsed back to Free; refund asked and done.
- **The rule:** no money is taken until Nilay says yes in `DECISIONS.md`; every payment and renewal needs the payer's own fresh tap.
- A first written design is in `docs/product/23-paying-for-plus-by-mpesa.md` (task pbb3, written with Opus); a Fable pass on it is still due.
