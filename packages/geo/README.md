# @tonightly/geo

Maps, areas and travel time for Tonightly (workstream B11). It answers three questions without a paid API:

1. **Which area is this point in?** "Westlands", "Kilimani", "South B/C", or a Nairobi ward.
2. **How long will it take to get there tonight?** `estimateMinutes(from, to, at)`, with road and time-of-day factors.
3. **What does the map look like?** A MapLibre style in the brand colours, light and dark.

It also holds the plan for our own Kenya map tile file and the interface a routing engine will plug into later.

TypeScript package in the pnpm workspace. No runtime dependencies. Node 22 or newer.

```bash
pnpm install   # from the repo root
pnpm test          # 122 tests
pnpm build     # dist/
pnpm preview   # style preview on http://127.0.0.1:5180/
```

## Use it

```ts
import { findArea, matchAreaName, snapToArea, estimateMinutes, estimateTrip, buildMapStyle } from "@tonightly/geo";

findArea({ lat: -1.2606, lng: 36.8023 });          // { id: "westlands", name: "Westlands", kind: "launch", … }
matchAreaName("Kili");                               // Kilimani
snapToArea(privatePoint);                            // area + its centre point, to store area-level location only

const friday7pm = new Date("2026-12-04T19:00:00+03:00");
estimateMinutes(kilimani, westlands, friday7pm);     // 29
estimateTrip(kilimani, westlands, friday7pm);        // { minutes: 29, low: 20, high: 47, band: "evening_rush", … }

new maplibregl.Map({ container, style: buildMapStyle({ theme: "dark", tiles: { url: "pmtiles://https://…/kenya.pmtiles" }, glyphs: "https://…/fonts/{fontstack}/{range}.pbf" }) });
```

For the Huddle engine, fill `place.travelMinutes` from a provider, never from the estimator directly, so V1 can swap in a routing engine without touching callers:

```ts
import { estimatorProvider, travelMinutesByPlace } from "@tonightly/geo";
const minutes = await travelMinutesByPlace(estimatorProvider, starts, places, at); // place → member → minutes
```

## What is inside

| File | What it does |
| --- | --- |
| `src/areas.ts` | Area list, `findArea`, `nearestArea`, `matchAreaName`, `snapToArea`. |
| `src/estimate.ts` | `estimateMinutes` and `estimateTrip`: the travel model and its factors. |
| `src/time.ts` | Nairobi clock (UTC+3, no daylight saving) and time bands. |
| `src/provider.ts` | `TravelTimeProvider` interface; the estimator as a provider; an OSRM adapter; `withFallback`; `travelMinutesByPlace`. |
| `src/style.ts` | `buildMapStyle` and the light and dark palettes, every colour traced to `brand/tokens.json`. |
| `data/areas.geojson` | All areas as GeoJSON (about 50 KB). Built, do not edit. |
| `data/source/` | Open-data inputs and our launch-area definitions (`launch-areas.json`). |
| `style/light.json`, `style/dark.json` | Static styles with `TILES_HOST` placeholders, for the tile host. |
| `docs/tile-plan.md` | The Kenya tile file plan: build, hosting options and costs, updates, attribution, routing engine. |
| `docs/preview-*.png` | The style drawn on a synthetic test tile, light and dark. |
| `preview/` | Preview page and tiny server (port 5180). |
| `test/trips.ts` | The 30 reference trips and the stated error band. |

Rebuild steps after changing inputs: `pnpm extract:wards` (needs `scripts/fetch-sources.sh` first), `pnpm build:areas`, `pnpm build:brand`, `pnpm build:style`. Tests fail if the brand colours or the static styles are stale.

## Areas

**Source.** Nairobi County's 85 ward boundaries from geoBoundaries (gbOpen, KEN ADM3, 2020), originally by Benedict Aboki Omare and George Omare. Licence **CC BY 4.0**. Attribution line, shown wherever shapes are drawn: "Ward boundaries: Omare & Omare via geoBoundaries (CC BY 4.0)". The county outline (used only to pick Nairobi's wards) is RCMRD data, public domain. File hashes are in `data/source/nairobi-wards.geojson`.

**The nine launch areas** (from `docs/business/04-go-to-market-nairobi.md`) are built from wards, because wards do not follow the names people use:

| Area | Built from | km² |
| --- | --- | --- |
| CBD | Nairobi Central ward | 3.9 |
| Westlands | Parklands/Highridge ward (Sarit, Westgate and ABC Place are in it) | 3.9 |
| Parklands | Karura ward, cut to a box around the Parklands avenues and City Park | 7.2 |
| Gigiri | Karura ward, cut to a box around the UN and Village Market | 12.4 |
| Lavington | West of Kilimani and Kileleshwa wards, cut to a box | 7.8 |
| Kileleshwa | Kileleshwa ward (minus the Lavington cut) | 7.2 |
| Kilimani | Kilimani ward, west of about 36.806° E | 8.0 |
| Karen | Karen ward | 73.3 |
| South B/C | Nairobi South and South-C wards | 4.5 |

Every other ward, and what is left of a cut ward ("Milimani" from Kilimani ward, "Karura and Muthaiga" from Karura ward), is an area of kind `ward`, so every point in the county gets an answer. Areas do not overlap. 88 areas in all.

Why wards and not OpenStreetMap neighbourhood shapes: the OSM servers were not reachable from the build machine, and OSM data is ODbL (share-alike), which would pull our area table under ODbL. CC BY wards avoid that.

## Travel time

`estimateMinutes(from, to, at)` uses no road network. The model:

1. Straight-line distance (haversine).
2. **Road factor**: road distance = straight line × 1.5 for very short trips, falling to × 1.25 from 6 km.
3. **Time-of-day band**, in Nairobi time: night, early, morning rush (06:30–09:30), day, evening rush (16:00–20:00, Friday to 21:00), evening, weekend day, weekend evening (Friday 21:00–22:30, Saturday 17:00–22:00), weekend night (Friday 22:30 and Saturday 22:00 to 02:00). Each band has a speed for a 5 km trip: 13 km/h in the evening rush up to 37 km/h at night.
4. **Distance scaling**: speed × (road km ÷ 5)^0.3. Short trips are all junctions; long trips reach the bypasses.
5. **Extra factors**: Friday evening rush × 0.85 speed; rush hour with either end in the CBD or Upper Hill × 0.7 speed; weekend nights in Westlands +2.5 minutes; 1 minute to get going.
6. Returns whole minutes (at least 1), plus a low–high range that is wider in rush hours.

`mode: "walk"` uses 4.8 km/h and no traffic.

### The error band, and how it was tested

`test/trips.ts` holds 30 made-up but realistic trips between public places (malls, hospitals, the UN) in all nine areas, on weekdays and weekends, morning to small hours. Each has a door-to-door time a Nairobi driver would quote, written down before the model was tuned.

**Stated band:** each trip within ±35% or ±6 minutes (whichever is wider); median error at most 20%; mean bias within ±10%.

**Result:** all 30 inside the band. Median error 16.7%. Mean bias +2.6%. Worst cases:

| Trip | Judged | Estimate | Error |
| --- | --- | --- | --- |
| Westgate to ABC Place, Saturday 21:30 | 8 | 12 | +50% |
| Lavington to Kileleshwa, Wednesday 19:00 | 10 | 14 | +40% |
| Parklands to Westlands, Friday 19:00 | 15 | 21 | +40% |
| Westlands to CBD, Saturday 23:00 | 10 | 14 | +40% |
| Gigiri to Westlands, Wednesday 17:30 | 35 | 23 | −34% |
| South B to Westlands, Friday 18:30 | 55 | 40 | −27% |

The factors were fitted to these same 30 trips (`pnpm fit`), so this is an in-sample result. Expect a larger error on new trips. See Limits.

## Routing engine seam

Callers use `TravelTimeProvider` (`travel` and `matrix`). Today: `estimatorProvider`. In V1: `withFallback(createOsrmProvider({ baseUrl, fetch }))`, which asks a self-hosted OSRM for road times, scales them by time band (`OSRM_TRAFFIC_FACTOR`) and falls back to the estimator when the engine fails. The OSRM adapter is tested against a fake server only; no engine exists yet. Setup notes are in `docs/tile-plan.md`, section 6.

## Map style

`buildMapStyle({ theme, tiles, glyphs })` returns a MapLibre style for OpenMapTiles-schema vector tiles plus our area shapes. Every colour comes from `brand/tokens.json` or a mix of two tokens. Tests check: the MapLibre style spec passes for both themes; only palette colours are used; place, road and area labels have at least 4.5:1 contrast on the land colour and the halo; dark mode uses the dark grey, never black; colours match the tokens file.

Venue pins and points of interest are not in the style; the app draws its own markers.

The preview page renders without errors in both themes, drawn on a synthetic test pattern (`docs/preview-light.png`, `docs/preview-dark.png`). B10's web gallery can embed `preview/index.html` or call `buildMapStyle` directly.

## Limits (read before relying on it)

**Areas**
- Launch-area cuts are rectangles drawn from memory of the road layout, not surveyed and not checked on the ground. A place near an edge (for example on Riverside Drive, Ngong Road or Limuru Road) can land in the neighbouring area.
- The ward shapes are the simplified edition (about 84 points per ward). Edges can be off by a few hundred metres.
- Ward names do not match everyday names. Upper Hill sits in Woodley/Kenyatta Golf ward; "Milimani" and "Karura and Muthaiga" are names we gave to leftover pieces.
- Popular places just outside the county (Ruaka, Two Rivers, Rongai, Syokimau, Kitengela, Ruiru) return `null` from `findArea`. `nearestArea` reaches 3 km past the line; beyond that there is no area.
- Aliases ("kili", "town", "lavi") are guesses to be checked with users.
- The landmark coordinates used in tests are from memory, accurate to a few hundred metres.

**Travel time**
- No road network. It does not know about rivers, Karura Forest, Nairobi National Park, one-way streets, the Nairobi Expressway, Thika Road, U-turns or roadworks. Trips that depend on one road (Limuru Road to Gigiri, Mombasa Road to South B) are the least accurate.
- No live traffic: rain (which can double times), accidents, events, presidential motorcades, public and school holidays are all treated as a normal day.
- The same time both ways, and the same time for leaving or arriving.
- Car and ride-hail only (plus walking). No matatu, boda boda or train.
- The 30 reference times are judgement, not measurement, and the factors were fitted to them. Replace them with logged trips (with consent) as soon as the app has them, and re-run `pnpm fit`.
- The range (`low`, `high`) is a rule of thumb, not a measured spread.

**Style and tiles**
- Not yet seen on real Kenya tiles or with real fonts: no tile file or glyph set exists yet. The founder's taste review is still to come.
- The OSRM traffic factors are starting guesses.

## Status

Done (branch `cloud/tonightly-geo`, all inside `packages/geo/`):
- Area shapes: nine launch areas plus 79 ward areas, from CC BY 4.0 open data, licence recorded.
- Point-to-area lookup, nearest area, name matching, privacy snapping.
- `estimateMinutes(from, to, at)` with road, time-of-day, Friday, city-core and weekend-night factors; 30 reference trips within the stated band.
- Routing-engine interface with the estimator, an OSRM adapter, fallback and a Huddle helper.
- MapLibre style, light and dark, from the brand tokens; preview page; static style files.
- Kenya tile file plan (`docs/tile-plan.md`).
- 122 tests passing; typecheck and build clean.

Assumptions (made so the work could carry on; each is easy to change):
1. The nine launch areas are the ones in `docs/business/04-go-to-market-nairobi.md`, and South B and South C are one area.
2. Area cuts are drafts until the founder checks them on the map (decision 17, due 13 Dec). Their status is `draft` in the data.
3. Open data means the geoBoundaries ward set (CC BY 4.0), because OpenStreetMap could not be reached from the build machine and its licence is share-alike.
4. Going out in Nairobi is mostly by car or ride-hail, so that is the default mode.
5. Tiles use the OpenMapTiles schema, built by Planetiler, stored as one PMTiles file. Hosting option A in the tile plan is a recommendation, not a decision; nothing was set up or bought.
6. The Huddle engine reads `place.travelMinutes[memberId]`; `travelMinutesByPlace` returns that shape.
7. Start points are snapped to the area centre unless a member chose to share a precise point (privacy rule: area-level location only).

Next:
1. Founder checks the nine areas on the map, including the aliases (decision 17).
2. Build the Kenya tile file and glyphs on `jenga-cloud`, then look at the style on real tiles in both themes.
3. Log real trip times (with consent) and re-fit the estimator; add the Expressway and Thika Road as fast corridors if the logs show the gap.
4. B08 seeds the `areas` table from `data/areas.geojson`; B10 adds the map to the web gallery.
