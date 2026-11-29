# Kenya tile file plan

Goal: the app and web map show Nairobi (and the rest of Kenya) in our own style, from one file we host, at no running cost and with no paid map API.

Status: plan only. Nothing is built, bought or signed up for. Sizes marked **[measure]** are estimates to check on the first build.

## 1. What we build

One vector tile file, `kenya-YYYYMM.pmtiles`, in the OpenMapTiles schema, zoom 0 to 14 (MapLibre over-zooms past 14 for street level).

| Piece | Choice | Licence | Cost |
| --- | --- | --- | --- |
| Map data | OpenStreetMap, Kenya extract from Geofabrik (`africa/kenya-latest.osm.pbf`, updated daily) | ODbL 1.0: show "© OpenStreetMap contributors" on every map | Free |
| Tile builder | Planetiler (Java 21), OpenMapTiles profile | Apache 2.0 (tool); OpenMapTiles schema CC BY 4.0: show "© OpenMapTiles" | Free |
| File format | PMTiles v3, one file, read with HTTP range requests | BSD-3 (format and libraries) | Free |
| Fonts | Plus Jakarta Sans glyphs as PBF, built with maplibre/font-maker; Noto Sans as fallback for non-Latin names | OFL 1.1 | Free |
| Area shapes | `data/areas.geojson` from this package | CC BY 4.0 (ward boundaries, Omare & Omare via geoBoundaries) | Free |

## 2. Build steps (on `jenga-cloud`)

```bash
# Once: Java 21 and the Planetiler jar (about 80 MB).
java -Xmx6g -jar planetiler.jar \
  --download --area=kenya \
  --output=kenya-$(date +%Y%m).pmtiles \
  --maxzoom=14 --nodemap-type=array
```

- `--download` fetches the Kenya extract, Natural Earth and the OSM water polygons. The water polygons are the big download (about 1 GB) and are cached between runs.
- Expected build time on the 4-core server: under 15 minutes **[measure]**.
- Expected file size: 0.4 to 1 GB for Kenya **[measure]**; building footprints are most of it. A Nairobi-only cut (`pmtiles extract kenya.pmtiles nairobi.pmtiles --bbox=36.6,-1.45,37.1,-1.15`) should be 50 to 150 MB **[measure]**.
- Glyphs: run font-maker over Plus Jakarta Sans Regular and SemiBold and Noto Sans Regular; output `fonts/{fontstack}/{range}.pbf` (a few MB).
- Copy `data/areas.geojson` and `style/light.json`, `style/dark.json` next to the tiles, with `TILES_HOST` replaced by the real host.

## 3. Where it lives and how it is served

PMTiles is one static file. Each map view makes about 20 to 60 small range requests, so request limits matter more than storage.

| Option | Storage | Requests | Fits MVP? | Needs |
| --- | --- | --- | --- | --- |
| A. Serve from `jenga-cloud` disk (`pmtiles serve` or Caddy with range support), cached by a free CDN in front | Server disk, already paid for | No meter on our side; CDN caches repeats | Yes, recommended | A domain (decision 16) and the founder's choice of CDN account |
| B. Oracle object storage (Always Free) | 20 GB free | About 50,000 requests a month free: roughly 1,000 to 2,500 map views. Too few beyond a closed beta | Beta only | Nothing new |
| C. Cloudflare R2 | 10 GB free | About 10 million reads a month free, no egress fee | Yes | A new account: founder's decision |

Free-tier numbers change; check the provider's page before deciding. Recommendation: A for launch (no new account beyond the domain), with C as the fallback if the server is busy. Decisions are Nilay's; nothing here is set up.

Mobile: MapLibre Native reads `pmtiles://` in recent versions; if the version in the app cannot, serve the same file as `/{z}/{x}/{y}.pbf` through `pmtiles serve` (option A does this anyway).

## 4. Updates

- Rebuild monthly with a cron job on `jenga-cloud`; OSM in Nairobi changes slowly. Name files by month, point the style at a stable alias, keep the last two for rollback.
- After each build, a smoke check: open the preview (`npm run preview`, `?tiles=…&glyphs=…`), check Westlands, Kilimani and Karen at zoom 12 and 16 in both themes, check the attribution line shows.

## 5. Attribution (required)

Every map, app and web, shows: "© OpenStreetMap contributors · © OpenMapTiles", plus the area line "Ward boundaries: Omare & Omare via geoBoundaries (CC BY 4.0)" when area shapes are drawn. The style sets these on its sources, and MapLibre's attribution control shows them. Do not hide the control.

## 6. Routing engine later (V1)

The same Kenya `.osm.pbf` feeds a self-hosted routing engine when we replace the straight-line estimate:

- **OSRM** (BSD-2): `osrm-extract -p car.lua`, `osrm-partition`, `osrm-customize`, then `osrm-routed --algorithm mld --max-table-size 100`. Kenya should need 2 to 4 GB of RAM **[measure]**. Free-flow only, so `createOsrmProvider` scales its times per time band (`OSRM_TRAFFIC_FACTOR`).
- **Valhalla** (MIT) is the alternative if we want time-dependent speeds from our own logged trips; it needs an adapter beside the OSRM one.

Never point production at the public OSRM demo server: its usage policy does not allow it.
