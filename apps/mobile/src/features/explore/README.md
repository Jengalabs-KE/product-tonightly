# The hub on the phone: Tonight, Explore, map, place and event pages (B13)

What people use to answer "what are we doing tonight?" before a plan starts: the Tonight home, Explore
(search, chips, filters, list or map), the feed screens and Right Now, the place page (with its menu and
Takes) and the event page. Screens 8 and 10 to 19 in `docs/product/11`, flows F-2 and F-3, built from
`design/prototype` (flows "tonight" and "detail") on the UI kit (`@tonightly/ui-native`).

Screens say **Plansy** (the app's new name, 30 Nov 2026); code names stay `@tonightly/*` until the
rename pass. The concierge is Tilly.

## Folders

| Folder | What is in it |
| --- | --- |
| `features/tonight/` | Tonight home: greeting and area, Ask bar and Tilly chips (open B15's Ask), your live plan, the Tonight strip (Events tonight, Right now, New this week), For you and Seen tabs |
| `features/explore/` | Explore, `FeedScreen` (every feed and Right Now), the shared data layer (`hub/`), cards, map, filters and location parts (`components/`), tests, dev tools |
| `features/place/` | The place page: Overview, Menu ("my allergies"), Takes, Events tabs; Book, Pitch and Report sheets |
| `features/event/` | The event page: date, trust label, source and checked time, Get tickets, Plan this or Pitch, Takes |

The route files in `app/` (B12) are one-line re-exports of `TonightScreen`, `ExploreScreen`,
`PlaceScreen` and `EventScreen`. Feed screens open inside the Explore tab as `/explore?feed=<name>`
(there is no feed route yet: request to B12 in STATUS.md).

## Where the data comes from

Every call goes through `packages/contracts` (the shell's `useApi()`), except routes the contracts don't
have yet, which `hub/routes.ts` lists with their owner and `hub/call.ts` calls with the same session
rules (current token, one retry after a 401):

| Route | Owner | When it is missing (404 "No such endpoint") |
| --- | --- | --- |
| `GET /feeds/:feed` (B25's 12 feeds) | B25, to B09 | A basic version from `GET /events` and `GET /places` for Events tonight, This weekend, Business this month, Near you, Right now and For you ("Sorted by distance and time for now"); the other feeds say they are coming |
| `GET /search` (B25) | B25, to B09 | Place names (`GET /places?q=`) and event titles in the next 14 days |
| `GET /places/:id/ratings`, `/places/:id/takes`, `/events/:id/takes` | B30 (merged, not mounted) | Ratings tiles say "Coming soon"; the Takes tab says Takes aren't switched on |
| `GET /places/:id/menu` | proposed by B13 | The Menu tab says menus aren't on Plansy yet |
| `POST /reports` with a place or event | B30 (asked to add the target types) | The sheet says reports about places open soon, and that nothing was sent |

The query names for `/feeds` and `/search` are the app's proposal (B25's `FeedRequest` and
`SearchRequest`, flattened: `lat, lng, page, pageSize, planId, includeWeekend, occasion, collectionId`;
`q, lat, lng, kinds, categories, openNow, maxPriceMinor, diets, allergenFree, bookable, minRating,
offset, limit`; lists comma-separated). Area chips are sent as words in `q`, which B25 reads, until there
is a `listAreas` route.

Places and events always come from the API; data for tests and previews comes from
`packages/fixtures` (made-up Nairobi). No real person's data is in this folder.

## Rules the screens keep

- **Every card shows its source and when it was checked** (`ProofLine`: freshness dot, "Checked 2 days
  ago", amber past the check interval: places 30 days, events 2 days, deals 7 days; "Source: ...").
  A card with no date says "Not checked yet"; with no source, "Source not recorded". Events also carry
  their trust label (Verified, Found, Unconfirmed).
- **Every flag from B25 is shown in words** (`hub/words.ts`): "Not confirmed safe for peanut allergy",
  "18+", "Hours not checked yet", "Sold out", "Date may change", "Offer"... An unknown flag is shown, not
  dropped. Right Now says "No live space info yet" on every card.
- **Ratings by source, never blended**: Friends and Plansy tiles from B30. The Plansy rating shows only
  once enough Takes exist ("New on Plansy" before).
- **Allergies**: a dish is "safe" only when the venue confirmed its allergens; anything else is "not
  confirmed", never safe. The person's own allergies come from `GET /me/sensitive` (only they see them)
  and stay on the phone screen; "Always tell staff" is on every allergy line.
- **Private stays private**: a pitch's limit warning is shown only to the pitcher ("Only you see this").
- **Location (C-LOC)** is asked in context, with B12's `ConsentCard` and the exact `docs/legal/07` words,
  the first time someone opens Right Now or a location feed without an answer. The consent is recorded
  before the phone's own pop-up; "Not now" never shows the pop-up and offers areas instead. The device
  position is rounded to about 100 m, sent with a request and never stored. A picked area is kept on this
  phone (`tonightly.hub.area`). Signed out, only areas are offered.
- **Saves**: the heart and Opening soon's "Notify me" (B24's request) create a save; signed out, they open
  sign-in.
- **Outside links** (tickets, WhatsApp, phone, website, maps) open only `http(s)`, `tel`, `geo` and `maps`
  links, and are tracked as `outbound_link_tapped` / `ticket_link_tapped`. Tickets are sold by the
  organiser; Plansy takes no fee. Booking from a place page is with the venue directly; Tilly books for a
  group inside a plan (B29).
- **Low data** (A18): when Settings (B17) writes `tonightly.settings.low-data` = "1", lists draw small icon
  tiles instead of illustrations and the place and event pages drop the hero art. No remote image is
  loaded anywhere yet: the art is the brand's illustrations, labelled as stand-ins for photos.
- **Smooth lists**: FlatList everywhere with small render windows, fixed item sizes in carousels and
  clipped views on Android.

## Run it

```bash
pnpm --filter @tonightly/mobile test          # unit and screen tests (features/explore, place)
pnpm --filter @tonightly/mobile typecheck
pnpm --filter @tonightly/mobile lint

# Preview with real data on port 5181 (own database; never the shared one)
cd apps/mobile
node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/explore/dev/build-db.mts   # once, ~15 s
pnpm build:web
node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/explore/dev/hub-preview.mjs
# sign in with the made-up number +254 000 000 001; the code is at /__dev/last-code?phone=%2B254000000001

node src/features/explore/dev/shots.mjs      # screenshots, light and dark, 393 × 852
node src/features/explore/dev/perf.mjs       # scroll smoothness at 4× and 6× CPU slowdown
```

`build-db.mts` builds `tonightly_mobile_hub` with `apps/api/scripts/test-db.sh`, loads B33's fixtures
through B25's loader anchored to now, and gives one made-up fixture person the demo number.
`hub-preview.mjs` mounts the routes above that the API doesn't have yet (dev only);
`HUB_PREVIEW_BASIC=1` leaves them out to check the fallbacks.

## Checked

- Screenshots of every screen at phone size, light and dark: `dev/shots/` (checked against the
  prototype's "tonight" and "detail" flows).
- Scroll smoothness, web build at 360 × 640 with the CPU slowed (a stand-in for a low-end Android phone):
  Tonight and feed lists 60 fps at 4× and 6× (p95 frame 17 ms, no frame over 50 ms); carousels 54 fps at
  4× and 49 fps at 6× (3 and 5 frames over 50 ms in 3 s). The device check on a real low-end Android
  phone is the Mac's.
- Maestro flows F-2 and F-3 with the real screen ids: `e2e/` (B33 moves them into `tests/e2e/mobile/`;
  they run on the Mac's simulators).

## Known limits

- No photos yet (rights and a photo pipeline come with the data vendor and venue uploads).
- The map draws the launch areas from B11's open ward shapes with pins, not map tiles: there is no tile
  host yet (`packages/geo/docs/tile-plan.md`). Events have no map position in B25's cards yet.
- Group allergies in the menu need a server answer that never says whose limit it is (request to B09).
- "Review" from a place page explains that Takes are asked for the morning after a plan; the Take
  composer is B17's and has no route from here yet.
- The consent words still say "Tonightly": they are versioned legal text (B12, B37), changed only with a
  new wording version.
