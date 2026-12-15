# Plansy pb3b: the Explore tab, build brief

- **Date:** Tue 15 Dec 2026
- **Task ID:** D1
- **Files read:** `plansy/prototype-v3/README.md`, `plansy/prototype-v3/screens-explore.js`, `plansy/prototype-v3/screens-today.js`, `plansy/prototype-v3/kit.js`, `plansy/prototype-v3/screens-kit.js`, `plansy/prototype-v3-data/README.md`, `plansy/prototype-v3-data/screens-data.js`, `plansy/DECISIONS.md`, the Plansy repo rules file (the session-rules file at the repo root, as named in TASKS.md D1), `plansy/code-file-list.txt`, `common/HANDOVER-SOBHAG-TO-JENGA-SEAT-2026-12-15.md` (section 3, plus sections 1, 2 and 4 for context).

## Summary

1. pb3b rebuilds the Explore tab on web and phone to match prototype v3 and its full-data rows: the Explore home, one area, filters, the map, a tapped pin, and the empty, offline, error and low-data states.
2. Explore code already exists on both apps, so pb3b is a rebuild of those screens on the pb1 kit, not a new feature. It starts after pb1 (and pb2) land.
3. The two prototypes disagree in four places (the Explore home, the pin card, checked dates, one screen id). This brief picks a default for each and lists them under "Questions for Nilay".
4. Every place fact shows its checked date, counts are rounded down, open status is not claimed when a place is stale, and distances show only after location is allowed.
5. Likely size: 3 agent-days (low 2, high 5). The place page, events list and trending feed are not in pb3b; pu1 builds them.

---

## 1. Where pb3b sits

- **Decision 48** (13 Dec 2026) approves prototype v3 as the reference and the builds pb1 to pb7 and pu1. pb3b is the Explore half of pb3.
- **pb3 (Today) is on main** at `88c262d2`. The hand-over says: "Explore is not done (pb3b)."
- **pb1 (the v3 UI kit reskin)** is on `oracle/sob-pb1-land` (`6d7ea765`). It must land first. The hand-over (section 3) says to build pb3b "after pb1 and pb2 land".
- **pt50b** (`oracle/sob-pt50b`, `907ea548`) takes `/explore` to 287 KB and changes 7 Explore snapshot tests. If pt50b lands before pb3b, rebase on it and keep `/explore` under the 300 KB first-screen limit. If it has not landed, say so in the pull request; do not redo its work.
- **The data** comes from the pipeline that decision 52 switched on (all 13 sources, jobs on their own schedules). pb3b reads what the pipeline stores. It adds no source and no paid service (decisions 40, 46, 52).

## 2. Which prototype wins, screen by screen

There are two prototypes:

- **v3** (`design/prototype-v3/`, row 3.2): the look, the kit, search and filters.
- **v3 full data** (`design/prototype-v3-data/`, row U1): the same look, with real-data rules (checked dates, rounded counts, stale, offline, error, source credit).

Rule for the builder: **use the full-data screen where one exists, and v3 where it does not.** The full-data README says its kit is copied from v3 unchanged, so the parts are the same.

One screen id is used twice:

- v3 `explore-offline` is "Map offline": the list from the last visit.
- Full-data `explore-offline` is "Explore offline": the saved list with no open status. Full data adds `explore-map-offline` for the map.

Build the two full-data screens. The v3 `explore-offline` is replaced by them.

## 3. Every screen and state

"Web" means `apps/web`, "phone" means `apps/mobile` (iOS and Android). Every screen is built in light and dark.

| # | Screen id (source) | What it shows | Notes for the build |
| --- | --- | --- | --- |
| 1 | `explore` (v3 and full data, see Question 1) | Large title "Explore" with a map button. Search box "Places, food, events, areas". Quick chips (Filters, Open now, This area, price, 4+). Vibe chips (Live music, Rooftop, Chill, Dates, Big groups, Choma). Map card with three pins, "Open map" button and a glass tag "34 open in Westlands". "By area": one card per area with rounded place count, rounded open-now count and a "good for" line. Then "Trending places and events", "Picks for your taste", "This weekend". Foot line: "Counts are rounded down. Places refresh every week." | Default order in Question 1. Tab bar on, Explore selected. |
| 2 | `explore-filtered` (v3) | Nav bar titled with the chips on ("Open now · Live music"), Reset on the right. Count line "8 places · best match first" and a Map link. List of places. | Reset clears every chip and returns to `explore`. |
| 3 | `explore-area` (full data) | Nav bar with the area name, back, map button. Area chips (Westlands, Kilimani, Karen, CBD, Kileleshwa, Lavington), the selected one filled. Quick chips with Open now on. "30+ open now", "Best match first". List rows. Foot: "Checked this week: most places on 8 Dec." with a Sources link. | Each row shows its checked date (Question 3). A place with no hours opens the bare place page; that page is pu1. |
| 4 | `explore-map` (full data) | Full-screen map, photo pins with names, events as rounded squares, quiet dots for the rest. Top: back button, glass search, glass chips (Open now, Tonight, Live music, Rooftop). Right: layers and locate buttons. "© OpenStreetMap contributors" on the map. Bottom sheet: "30+ places open now", a List link, one list row. | List opens `explore-area`. Locate opens the location consent first (see section 4). Map tiles: Question 6. |
| 5 | `explore-map-pin` (full data) | The tapped pin grows and shows its label and match. A card rises: art, name, "Rooftop bar · [area or distance] · KES 1,800 pp", "Open till 1am" in green, "Checked 8 Dec", match pill. | Tap the card to open the place page. Distance rule: Question 2. |
| 6 | `explore-empty` (full data) | Area "Karen" with Open now and Live music on. Empty art, "Nothing open with live music in Karen now", a pointer to an area that has matches ("Westlands has 6 places with live music open now."). Buttons: Drop "Open now" (tinted), Show Westlands (plain), See it on the map (plain). | The pointer area and its count come from data, not fixed text. Hide the pointer if no area has a match. |
| 7 | `explore-map-empty` (full data) | Map drawn with the same chips on, no pins. Sheet: "No pins in Karen", plain note, button "Show Westlands on the map". | Reached from "See it on the map" on screen 6. |
| 8 | `explore-offline` (full data) | Large title, map button. Card with offline art: "You're offline. This is the Westlands list from 5:12pm. Hours and open status may have changed." Saved rows with "Saved at 5:12pm · checked 8 Dec" and **no open status**. | A saved place opens its saved page if one exists; if not, the place error page (pu1 owns that page). |
| 9 | `explore-map-offline` (full data) | Nav bar "Map". Amber callout: "The map can't load without a connection. Here is the list saved at 5:12pm. Try again". Saved rows. Foot: "Hours and open status may have changed since 5:12pm." | Opened by the map button on screen 8, or when tiles fail. Try again retries the map. |
| 10 | `explore-error` (full data) | Nav bar with the area name, area chips. Offline art: "Kilimani didn't load. Something went wrong on our side. Your connection is fine." Try again (tinted), Back to all areas (plain). | Show nothing made up in place of the list. Use "Check your connection" wording when the device is offline instead. |
| 11 | `low-data` (full data) | Explore with a callout "Low data is on. Photos load when you tap them. Change". Rows with an icon tile in place of photos: "Rooftop bar · Open till 1am · checked 8 Dec". | "Change" opens the Low data setting in Me. The map waits for a tap too. Use the one existing low-data switch (see section 7). |
| 12 | `search` (v3) | Search field with typed text, Cancel. "Looking for" chips you can remove. Places list, then "Also": a dish, a collection, an event. Foot: "Showing going-out places only. Show everyday places too". | In scope as a reskin only: Question 4. |
| 13 | `search-empty` (v3) | "No going-out places match", the words we did not match, a tinted button to search the area instead, a switch row "Show everyday places". | Same as 12. |
| 14 | Loading (not drawn for Explore) | Use the v3 Today pattern (`today-loading`): skeleton cards (`skelCard`) while rows load; a row that fails says so alone and keeps the rest. | Not drawn: this is a default, not a design. |
| 15 | Stale place in a list (not drawn on a list) | Full-data rule: a place not checked for over 7 days shows "Usually open till midnight", not "Open", and its checked date in amber. Drawn on `place-stale` (pu1). | Apply the same rule to list rows, map cards and pin cards. |

### Taps that must work

From the full-data README, journey 2, and v3 journey 3:

- `explore` → an area card → `explore-area` → map button → `explore-map` → a pin → `explore-map-pin` → the card → place page.
- `explore` → map card → `explore-map`.
- `explore` → a chip → `explore-filtered` → Reset → `explore`.
- `explore` → search box → `search` → Cancel → `explore`.
- `explore-area` → an area chip → that area.
- `explore-empty` → Drop "Open now" → the area list with that chip off.
- `explore-empty` → See it on the map → `explore-map-empty`.
- `explore-offline` → map button → `explore-map-offline` → Try again → `explore-map`.
- `explore-error` → Try again → the area list; Back to all areas → `explore`.
- Every screen has a way out (back, tab bar or a button). The prototypes' `check.py` checks the same rule.

## 4. Parts to reuse from the pb1 kit

Use only kit parts and tokens. Add no new colour, size or shadow. The pb1 hand-over notes say:

- **`ListRow selected={…}`** for choice rows. Use it in the Filters sheet, the area switcher and any single choice.
- **A string `tag` on an `ArtCard`** becomes a glass tag. Use it for the map card ("34 open in Westlands") and the trending tags ("Up 3× this week").
- **`.gb.sm` buttons already get a 44 px tap area.** Use them for the map, back, layers and locate buttons. Do not add extra padding.

The prototype part names below map to pb1 components. The component names on the right are a guess: **check** them against pb1 before building.

| Prototype part (`kit.js`) | Used on | pb1 component (check) |
| --- | --- | --- |
| `largeTitle` | `explore`, `explore-offline`, `low-data` | large title header |
| `navBar` | `explore-area`, `explore-filtered`, `explore-empty`, `explore-error`, `explore-map-offline` | nav bar |
| search field (`.search`, `.search.glass`) | `explore`, `explore-map`, `search` | search field |
| `chip` (on, line, sm, glass, down, icon) and `chips` | quick chips, vibe chips, area chips, map chips | chip, chip row |
| `tag` (tones ok, wn, pri, glass) | open status, stale, trend, map card | tag |
| `btn` (fill, tint, plain; sm) | Open map, Try again, Drop "Open now", Reset | button |
| `gb` | map, back, layers, locate | glass button `.gb.sm` |
| `grp` and `li` | inset grouped lists, low-data rows, search "Also" | inset grouped list, `ListRow` |
| `listCard` | area list, filtered list, map sheet, offline rows | place list row |
| `placeCard` | trending, picks shelves | `ArtCard` |
| `eventCard` | trending, this weekend shelves | event `ArtCard` |
| `.match` pill | every place card and row | match pill |
| `empty` (with art) | empty, offline, error states | empty state |
| `callout` (wn, pri, info) | low data, map offline, one source off | callout |
| sheet with grab handle | map bottom sheet | sheet |
| pins (`.pin`, `.pin.sel`, `.pin.ev`, `.dotpin`) | `explore-map`, `explore-map-pin` | map pin |
| `skelCard` | loading | skeleton |

Kit rules kept from v2 (`screens-kit.js`): tokens only, **one filled button per screen**, three button styles, **one tag per card**. The match pill does not count as the card's tag (v3 choice 5).

Art: the 13 Nairobi art files stand in for photos and are labelled "Stand-in art" where they do (v3 choice 1). Empty states use `empty-search` and `offline` art.

## 5. The data each screen needs

All data is made up in fixtures. No real people, phone numbers or locations go into git (repo rules file, rule 2). The API paths that serve this data are not in `code-file-list.txt` (it lists `apps/` only), so **check** what exists in `services/` before adding anything.

### Rules for every screen

- **Rounded down counts:** "240+ places", "30+ open now", "8 open now" (small counts stay exact, as drawn). Never round up.
- **Checked date** on every place fact: "Checked 8 Dec".
- **Stale:** a place not checked for over 7 days is stale. Show the date in amber and say "Usually open till …", never "Open".
- **Distances** show only after the person allows location. Until then show the area (v3 README: "Distances show only after location is allowed").
- **Offline:** show the saved list with its saved time and no open status.
- **Credit:** the map shows "© OpenStreetMap contributors". Photos carry their credit under the image. A place with no photo shows the drawn art, labelled.
- **No people:** counts only; never a poster's or reviewer's name, handle or photo (decision 46).
- **18+ places** show with an "18+" flag to signed-out visitors (decision 6).
- **Unknown hours** show after known-open places, flagged (decision 8).

### Per screen

| Screen | Data |
| --- | --- |
| `explore` | Area list: area id, name, art key, place count, open-now count, "good for" line. Map card: the chosen area's open-now count and up to 3 pins. Shelves: trending places and events (with trend tag), picks (with the "You said: …" line from the person's taste pick), this weekend's events. |
| `explore-filtered` | Active chips; result count; place rows sorted by match. |
| `explore-area` | Area id and name; active chips; open-now count; place rows: id, name, kind, area, art or photo with credit, price band, match %, one-line reason, open status, checked date, distance (only if location allowed). |
| `explore-map` | Map bounds; pins: place or event id, latitude, longitude, kind (place, event, dot), label, art key; open-now count for the sheet; the first list row. |
| `explore-map-pin` | One place: name, kind, area or distance, price, open status, checked date, match %. |
| `explore-empty`, `explore-map-empty` | Active chips; zero results; the nearest area that has matches and its count (or none). |
| `explore-offline`, `explore-map-offline` | Saved list for the last area viewed: saved time, rows with name, kind, area, checked date. Only places already saved on the phone. |
| `explore-error` | Area name; error kind (our side or no connection). |
| `low-data` | The low-data setting; rows as in `explore-area` without photos. |
| `search`, `search-empty` | What the existing search returns today: places, dishes, collections, events, the parsed "Looking for" chips and unmatched words. |

Events on Explore: events drop out of Explore at their start time today (hand-over section 4, item 1, T25). Keep that until Nilay answers (Question 5).

## 6. Likely code folders (all marked "check")

From `code-file-list.txt`. It lists `apps/` only, so the kit package and `services/` paths are unknown.

**Phone** (`apps/mobile/src/features/`):

- `explore/ExploreScreen.tsx`, `explore/index.tsx` (check): the Explore home.
- `explore/components/AreaMap.tsx` (check): the map and pins.
- `explore/components/QuickChips.tsx`, `explore/components/FiltersSheet.tsx` (check): chips and filters.
- `explore/components/ItemCard.tsx`, `explore/components/Parts.tsx`, `explore/components/TrendingNow.tsx`, `explore/components/ThingsToDo.tsx` (check): cards and shelves.
- `explore/components/LocationParts.tsx`, `explore/hub/location.ts` (check): location and distance gating.
- `explore/hub/lowData.ts`, `settings/lowData.ts` (check): the one low-data switch (test `explore/__tests__/lowDataOneSwitch.test.tsx`).
- `explore/hub/hours.ts`, `explore/hub/time.ts` (check): open status and stale rule.
- `explore/hub/saves.ts`, `explore/hub/refresh.tsx` (check): saved list and Try again.
- `explore/hub/routes.ts`, `explore/hub/nav.ts` (check): taps between screens.
- `explore/__tests__/screens.test.tsx`, `explore/__tests__/chips.test.ts`, `explore/__tests__/refresh.test.tsx` (check): existing tests to update.
- `search/SearchScreen.tsx`, `search/SearchEntry.tsx` (check): screens 12 and 13.
- `place/PlaceScreen.tsx` (check): the place page the pin card opens (not changed by pb3b).
- Kit snapshot examples: `me/__tests__/__snapshots__/reskin.test.tsx.snap`, `seen/__tests__/kitSnapshots.test.tsx` (check).

**Web** (`apps/web/app/(consumer)/`):

- `explore/page.tsx`, `explore/layout.tsx`, `explore/ExploreView.tsx`, `explore/places-explore.tsx` (check): the Explore home and area list.
- `explore/ExploreCard.tsx`, `explore/ExploreControls.tsx`, `explore/chips.ts`, `explore/TrendingSection.tsx`, `explore/ThingsToDo.tsx` (check): cards, chips, shelves.
- `explore/ExploreLoading.tsx` (check): loading.
- `explore/ExploreTheme.tsx`, `explore/explore-theme.css` (check): light and dark.
- `explore/load.ts`, `explore/model.ts`, `explore/types.ts`, `explore/fixture.ts` (check): data and fixtures.
- `explore/__snapshots__/explore-before-*.html` (check): the 6 existing snapshots (down, empty, food-westlands, list, map, search).
- `map/page.tsx`, `map/error.tsx`, `map/loading.tsx` (check): the map route.
- `search/SearchView.tsx`, `search/error.tsx`, `search/loading.tsx` (check): screens 12 and 13.
- `places/[placeId]/[[...slug]]/page.tsx`, `events/[eventId]/[[...slug]]/page.tsx` (check): pages the cards open (not changed by pb3b).

**Kit:** wherever pb1 put its components (not in the file list; check on `oracle/sob-pb1-land`).

## 7. Acceptance checks (a reviewer can tick each)

Look and kit

- [ ] Every screen in section 3 exists on web and on phone, in light and dark.
- [ ] Each screen matches its prototype shot (`shots/<id>-light.png` and `-dark.png`, 390 by 844) by eye: same rows, same order, same words.
- [ ] Only pb1 kit parts and tokens are used. No new hex colours or pixel sizes in the diff.
- [ ] One filled button per screen at most. One tag per card at most (match pill not counted).
- [ ] `ListRow selected` is used for choice rows; ArtCard string `tag` for glass tags; `.gb.sm` buttons with no extra padding.
- [ ] Tap targets are at least 44 px.

Data rules

- [ ] Counts are rounded down ("240+", "30+") and never rounded up. A unit test covers 0, 7, 8, 30, 34, 239 and 240.
- [ ] Every place row, map card and pin card shows a checked date.
- [ ] A place checked over 7 days ago shows the date in amber and "Usually open till …", never "Open".
- [ ] No distance shows anywhere until location is allowed. After it is allowed, distances show.
- [ ] The locate button asks for location consent first and keeps a clear "Not now".
- [ ] Offline: the saved list shows its saved time and no open status.
- [ ] The map shows "© OpenStreetMap contributors".
- [ ] No person's name, handle or photo appears on any Explore screen except the signed-in person's own taste line.
- [ ] Events that have started do not show (current T25 rule), unless Nilay answers otherwise.

States

- [ ] Empty: filters with no result show `explore-empty`, with working Drop, Show [area] and See it on the map buttons.
- [ ] Map empty: `explore-map-empty` shows no pins and a way to another area.
- [ ] Error: a failed area list shows `explore-error`, nothing made up, and Try again reloads.
- [ ] Map tiles failing shows `explore-map-offline` with the saved list.
- [ ] Low data on: photos wait for a tap, the map waits, lists and dates still show. One switch only (the existing low-data test still passes).
- [ ] Loading shows skeletons; one failed shelf does not blank the screen.

Taps and limits

- [ ] Every tap in "Taps that must work" (section 3) works on web and phone.
- [ ] Every screen has a way out.
- [ ] Web `/explore` first screen stays under 300 KB (fonts not counted), as pt50 and pt50b set.
- [ ] No banned names (the ones `check.py` lists, including the old product name) in code, comments, screens or commits (repo rules file, rule 8).
- [ ] Lean tests pass: `pnpm turbo run lint typecheck test --filter='...[origin/main]'` (repo rules file, rule 11). No CI run.

## 8. Snapshot tests to add

Light and dark for each, on both apps. Follow the existing patterns: web HTML snapshots in `apps/web/app/(consumer)/explore/__snapshots__/`, phone snapshots like `me/__tests__/__snapshots__/reskin.test.tsx.snap` (check both paths).

Web (`explore` snapshot folder):

1. `explore-home`
2. `explore-filtered`
3. `explore-area-westlands`
4. `explore-map`
5. `explore-map-pin`
6. `explore-empty`
7. `explore-map-empty`
8. `explore-offline`
9. `explore-map-offline`
10. `explore-error`
11. `explore-low-data`
12. `explore-loading`
13. `explore-stale-row` (one row over 7 days old)
14. `explore-located` (distances shown after consent)
15. `search` and `search-empty` (in the search folder, if Question 4 is yes)

Phone: the same 15 names in a new `apps/mobile/src/features/explore/__tests__/reskin.test.tsx` (check name), with its `.snap` file.

The 6 old `explore-before-*.html` snapshots: replace each with its new version in the same commit, and say which new snapshot replaces which in the pull request.

Unit tests (not snapshots): rounding, stale rule, open status when stale, distance gating, offline rows hide open status, nearest-area pointer on the empty state.

## 9. Out of scope

- **The place page** (full, bare, stale, error, sources, photos), **the events list and event page**, **the trending feed** and **the sources screen**: pu1 builds these (D2). pb3b links to the existing routes.
- `why-this`, `place-alert`, `add-to-plan`, `book-tilly`: place-page sheets; not pb3b.
- Today (pb3, on main), sign-up (pb2), plan flow (pb4), limits (pb2b), Me (pb6), Takes (pb7).
- Tilly and booking (row 3.5), decision rules (row 3.4).
- New data sources, scrapers or pipeline changes (decisions 46, 52).
- Paid map tiles, keys or any paid service (decision 40).
- Swahili and Sheng copy (not drawn).
- Collections progress, follows, menu tab (v3 "not designed").
- Turning on CI or changing workflows (repo rules file, rule 11).

## 10. Size

**Likely 3 agent-days. Low 2, high 5.** This is a rough guess. The files hold no record of how long past screen builds took, so it is unverified. A check would be the real time pb3 (Today) took.

Why this size:

- About 15 screens and states, on two apps, in two themes.
- Most code exists (Explore, map, search, low data, location), so the work is a rebuild on the kit plus the data rules.
- The high case covers: pb1 component names differing from this brief, the map tile change (Question 6), and a 300 KB budget fight on web `/explore`.

## 11. Notes for the builder

- Branch: `oracle/tonightly-pb3b` on the server, or `cloud/tonightly-pb3b` in a cloud session. Follow the branch naming rule in decision 146. Push only that branch. Never force-push.
- Start from main after pb1 lands (and pb2, per the hand-over). Check whether pt50b has landed.
- Commit after every finished step and push.
- Preview servers on ports 5180 to 5189 only. Stop only the process you started.
- Review per decision 144, one round, a second only for blockers or majors. Use the model tier that rule 4 of the repo rules file sets for feature builds.
- Plain English in every screen and document.
- Update `STATUS.md` when done.
- Before linking "See all" on a trending shelf: if the trending feed route exists on main, link to it; if not, hide "See all" until pu1 lands.

## 12. Unverified, and what would check it

| Item | How to check |
| --- | --- |
| pb1 component names in section 4 | Read the kit package on `oracle/sob-pb1-land` |
| Where the kit package lives | `ls packages/` in the repo |
| API endpoints for areas, pins and counts | Read `services/` in the repo |
| Whether pb3 built the location consent screens (`location-consent`) | Search main for the consent screen |
| What map tiles `AreaMap.tsx` and web `map/page.tsx` use today | Read both files |
| OpenFreeMap terms and limits (v3 choice 13 names it as free) | Read OpenFreeMap's own terms page; I did not read it for this brief |
| Whether pt50b has landed | `git log origin/main` |
| The 3 agent-day size | Compare with the time pb3 took |

## Questions for Nilay

1. **What goes on the Explore home?** The two prototypes draw it differently. v3 has search, chips, a map card, then Trending, Picks for your taste and This weekend. Full data has search, chips, then "By area" only.
   - **Recommendation:** use both, in this order: search, chips, map card, By area (4 areas and an "All areas" link), Trending places and events, Picks for your taste, This weekend. It keeps the approved v3 look and adds the full-data area view.
   - Other options: v3 only (By area lives only behind the area chips), or full data only (drop the shelves).
2. **Should the map pin card show distance before location is allowed?** Full data draws "1.2 km"; v3's rule shows only the area until location is allowed.
   - **Recommendation:** show the area until location is allowed, then the distance. This follows the consent rule (decision 31) and the Kenya Data Protection Act.
3. **Should each place row in an area list show its own checked date?** The full-data screen description says yes, but the drawn screen shows one foot line ("most places on 8 Dec").
   - **Recommendation:** yes, one short "Checked 8 Dec" per row, amber when over 7 days, and keep the foot line. A stale place then stands out.
4. **Should pb3b include the search screens (`search`, `search-empty`)?** They are part of v3's Explore row (3.2), but no build in decision 48 names them.
   - **Recommendation:** yes, as a reskin only on the pb1 kit, with no change to how search works. Adds about half an agent-day (inside the estimate above).
5. **Events in Explore (T25): stay until they end, or drop out at their start?** Today they drop at the start. D20 covers this in full.
   - **Recommendation:** keep dropping at the start for pb3b, and build it so the rule is one setting that can change later without a rebuild.
6. **Map tiles: keep a drawn map, or use free OpenFreeMap tiles?** v3 says the app "would use free OpenFreeMap tiles styled the same way". I have not checked their terms (unverified).
   - **Recommendation:** use OpenFreeMap tiles styled with the Plansy tokens, with the OpenStreetMap credit, no key and no cost, once someone reads their terms. If the terms do not fit, keep whatever the current `AreaMap.tsx` uses.
7. **Is 7 days the right stale limit for places?** It is the full-data default (its open question 4).
   - **Recommendation:** keep 7 days, as drawn, matching the weekly place refresh.
