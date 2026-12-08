# Ingest: place data workers

Loads open place data into the database. First job: every place in Nairobi from
[Overture Maps](https://docs.overturemaps.org/guides/places) (open licences, no key needed).

Python 3.12 + DuckDB. It runs in a Docker container (`python:3.12-slim`), so you need nothing but
Docker on the host. Your code folder is mounted into the container, so edits take effect at once.

## Run it

From the repo root, with the database up (`pnpm db:start`):

```bash
pnpm import:nairobi                                   # pull the latest Overture release and load it
bash services/ingest/bin/run.sh overture --dry-run    # shape and count only, write nothing
bash services/ingest/bin/run.sh overture --release 2026-11-18.0 --refresh
```

The first run pulls about 58,000 places from the public Overture bucket on S3 (about 15 seconds)
and saves them to `services/ingest/data/` (git-ignored). Reruns reuse that file unless you pass
`--refresh` or a new release comes out. A run prints the count per category.

Tests and lint (also part of `pnpm check`):

```bash
bash services/ingest/bin/run.sh --pytest
bash services/ingest/bin/run.sh --lint
```

The load test writes the fixture into the local database inside a transaction and rolls it back.
It skips itself when the database is not running.

## What it does

1. Finds the newest release in the public bucket (`release/YYYY-MM-DD.N/`).
2. Copies places inside the area's bounding box to Parquet (DuckDB reads S3 directly).
3. Shapes each place: name, point, first address, phone, website, Overture confidence and
   operating status, and our category (`tonightly_ingest/categories.py`).
4. Upserts into `places`, keyed by Overture ID. New places get `first_seen`; places seen again keep
   it and move `last_seen`. Each place gets a `place_sources` row with the licences of its sources
   (CDLA-Permissive-2.0, Apache-2.0 for Foursquare, CC0-1.0 for AllThePlaces), the attribution we
   must show, the release, and the raw source list.

## OpenStreetMap: second source, joined to Overture

`bash services/ingest/run-nairobi.sh` runs the Overture step, then the OSM step:

```bash
python -m tonightly_ingest.cli osm --area nairobi              # inside the container; run-nairobi.sh does this
python -m tonightly_ingest.cli osm --area nairobi --dry-run    # match against the cached Overture extract, write nothing
python -m tonightly_ingest.cli osm --input my-extract.json     # any Overpass JSON file
```

1. **Pull.** One Overpass API query for every named going-out venue in the area (`amenity`,
   `leisure` and `tourism` values in `tonightly_ingest/osm.py`, plus closed ones tagged
   `disused:` or `was:`). One request, a clear User-Agent, cached as `data/osm-<area>.json`;
   reruns read the cache unless you pass `--refresh`. The same reader takes any Overpass JSON file,
   for example one cut from a Geofabrik extract.
2. **Shape.** Same place shape as Overture: name, point (a way's centre), category and
   subcategory (Overture names where one fits), address, phone, website, Instagram, opening hours
   (common forms only; anything else stays as raw text), status (`closed_permanently` for
   lifecycle tags, otherwise `unverified`). Each row keeps its OSM ID, URL, raw tags, the extract
   timestamp, the ODbL-1.0 licence and the credit "© OpenStreetMap contributors".
3. **Match** (`tonightly_ingest/match.py`). Name likeness (generic words like "restaurant" and
   "bar" ignored), distance and category fit, with a shared phone or website as extra proof.
   - *Matched*: same name within 150 m, or a near name within 60 m, or a spelling variant of the
     name within 250 m with a phone or website that no other place and no other OSM venue in the
     area holds, and the categories fit. OSM becomes a second source on the Overture place. A
     shared phone or website never joins names that only share a start ("KFC" and "KFC Sarit
     Centre"): those go to review.
   - *New*: nothing alike within 500 m. Added as a new place from OSM alone.
   - *Unsure*: close but not enough (same name 150–500 m away, near name within 200 m), a
     hotel and a club with the same name, two branches of a chain both close, one source says
     closed and the other does not, two OSM records want the same place, or a possible (not
     certain) twin of a place we took down or that is under a takedown. These go to the
     review list: a `candidates` row (decision `queued`, with the possible place and the scores)
     and a `verification_queue` item. Never merged blind. `--review-file` also writes them as
     JSON lines.
4. **Load.** Every OSM value is stored as the `osm` source's value in `place_field_values`, so
   each field keeps both sources. The shown value is picked by `private.recompute_place_fields`:
   a venue's own answer or our checks first, then Overture where it has a value (it carries a
   confidence), then OSM (it fills gaps such as hours and Instagram). A joined place keeps
   `source_ids` as Overture wrote it; the OSM link is in `place_sources` (licence, credit,
   extract version, raw tags, match scores) and `place_external_ids`. Reruns refresh linked
   records in place and leave queued ones alone. Places we took down are never touched.

The run prints `loaded`, `matched`, `new`, `unsure`, plus `refreshed` and `waiting` on reruns.

## The weekly open-data job (Overture and OpenStreetMap)

The one command a scheduler calls once a week (inside the ingest container, with `DATABASE_URL` set):

```bash
python -m tonightly_ingest.cli refresh --area nairobi
```

It runs each source that is due, writes a run record to `data/refresh/runs.jsonl`, and exits 0 when
all is well, 1 when a place count moved more than 5% (nothing loaded; a person checks, then runs again
with `--source <name> --accept-drift`), and 3 when a source failed. A stopped source is `SKIPPED`
and is not a failure.

- **Overture** is checked every 7 days (late after 8). The check reads the newest release name in the
  public bucket listing. If it is the release we already loaded, nothing is downloaded or loaded and
  the check counts as a good run (no drift check, no "may have closed"). A new monthly release is
  downloaded once and loaded.
- **OpenStreetMap** is due every 7 days (late after 8). It comes from the Geofabrik Kenya extract, cut
  to the area's box and shaped by the same rules as the Overpass reader (nodes, and ways at the centre
  of their bounding box). The download reads robots.txt first, sends a clear User-Agent with no
  personal contact, skips the file when the published MD5 matches the copy we hold (and sends
  `If-Modified-Since` otherwise), verifies the MD5 after download (a mismatch loads nothing) and backs
  off on 429 and 5xx. **It is switched off today** (`config/open-data.json`, `automatic_download:
  false`): Geofabrik's robots.txt disallows `*.osm.pbf` and `*.md5` (see "Source rules" below). Until
  Nilay decides otherwise, OSM refreshes only from a file a person saved:
  `refresh --source osm --osm-input kenya-latest.osm.pbf`. Overpass is an explicit option only:
  `--osm-fetch overpass`.
- Try it without a database or network, on saved files:
  `python -m tonightly_ingest.cli refresh --area nairobi --dry-run --osm-input tests/fixtures/geofabrik_sample.osm --overture-input tests/fixtures/overture_places_sample.ndjson`

### Switch a source off and on

The kill switch is the source's row in `public.sources`. It is read before any request to the source
(the source is reported `SKIPPED`: nothing downloaded or written, the other source still runs) and
again, locked, inside the load, so flipping it mid-run stops the write. The database also refuses any
new row from a stopped source (error 55000). The same holds for `refresh`, `overture` and `osm`.

```sql
UPDATE public.sources SET paused = true WHERE key = 'overture';   -- off
UPDATE public.sources SET paused = false WHERE key = 'overture';  -- on again
UPDATE public.sources SET paused = true WHERE key = 'osm';        -- off
UPDATE public.sources SET paused = false WHERE key = 'osm';       -- on again
```

From the admin console the same change is `private.admin_source_update(actor, source_id,
'{"paused": true}', reason)`, which is logged. `opted_out = true` is the stronger stop (the source
asked us to stop); a purge leaves the source paused.

### Takedown path

A takedown request is handled in the admin console: `private.admin_takedown_targets` names the places,
then `private.admin_takedown_act(actor, request, 'hide' | 'remove', reason)`. Remove calls
`private.admin_remove_listing`, which sets the place to `removed`, drops every outside value, and keeps
the outside IDs so the next load finds it. From the moment a request is open
(`private.admin_takedown_hold`), neither loader updates, re-links or re-publishes that place:

- Overture drops rows for a removed or held place before its upsert (found by the place's Overture ID
  or one pinned on it). A new Overture ID that is certainly the same venue is not added; its ID is
  pinned on the removed place. A possible twin is not added either; it goes to the review list.
- OpenStreetMap skips linked records of removed or held places, pins a certain twin's OSM ID, and
  sends a possible twin to review (see above).
- The database keeps a removed row's listing fields and refuses new child rows for it whatever a
  loader sends (`admin_keep_removed`).

### Provenance and personal data

Every stored record carries the source tag, the source ID, the licence, the credit line, the release
or extract version and the fetch time (`place_sources`; OSM values also in `place_field_values` under
the `osm` source). Credits: "Overture Maps Foundation, overturemaps.org", plus Foursquare's notice
(https://opensource.foursquare.com/places-notice-txt/) on its rows; "© OpenStreetMap contributors"
(ODbL 1.0). Only venue facts are kept: from OSM we copy type, ID, point and tags, and drop notes to
mappers, `fixme`, and contact-person or owner tags (`osm.venue_tags`). User names, user IDs and
changeset IDs are never read.

### Source rules (read 8 Dec 2026)

- https://download.geofabrik.de/robots.txt: `User-agent: *` with `Disallow: *.osm.pbf`, `*.osm.bz2`,
  `*.osc.gz`, `*.shp.zip`, `state.txt`, `*.state.txt`, `*updates*`, `*.md5`. **This forbids an
  automated download of the Kenya file and its checksum, so the automatic Geofabrik download ships
  off.**
- https://download.geofabrik.de/africa/kenya.html: `kenya-latest.osm.pbf`, 336 MB, a `.md5` next to
  it, rebuilt daily; "do not contain the user names, user IDs and changeset IDs"; "License: ODbL 1.0".
- https://download.geofabrik.de/technical.html: updated once a day around 21:00 CET; nothing on user
  agents, rate limits or checksums.
- https://www.geofabrik.de/data/download.html: free; "you have to acknowledge OpenStreetMap as the
  data source. Derived databases have to retain the same license." No usage terms beyond that.
- https://www.openstreetmap.org/copyright: ODbL; credit OpenStreetMap and its contributors and make
  clear the data is under the ODbL.
- https://docs.overturemaps.org/getting-data/: download from the public S3 bucket or the STAC
  catalogue; no account; no usage or rate limits stated.
- https://docs.overturemaps.org/attribution/: credit "Overture Maps Foundation, overturemaps.org";
  places carry per-provider licences (CDLA Permissive 2.0 for most, Apache 2.0 with a notice for
  Foursquare, CC0 for AllThePlaces). Only the first half of the page loaded; the rest is not checked.
- https://overturemaps-us-west-2.s3.amazonaws.com/robots.txt and
  https://docs.overturemaps.org/robots.txt: 404, no robots.txt (so nothing is disallowed).
- Overpass (overpass-api.de) robots.txt and usage policy: not checked in this round. Overpass is used
  only when asked for (`--osm-fetch overpass`).
- Library: pyosmium (`osmium` on PyPI, 4.0.2) reads `.osm.pbf` and `.osm` files; BSD-2-Clause. It
  pulls in `requests` (Apache-2.0).

## Categories

Our 10 categories follow the taxonomy in
`knowledge/research/2026-11-29-venues-hospitality-business-discovery.md` (section 2). The most
specific Overture taxonomy node that has a rule wins (`hotel_bar` goes to drinks via `bar`). Then
the top of the hierarchy decides (`food_and_drink` goes to food). Anything else goes to `other`:
everyday places such as shops, services, offices, clinics and salons. The Overture category is kept
as `subcategory`, so a remap loses nothing.

Business means expos, conferences, networking and meetups, so from Overture it only picks up the
venues for them (coworking spaces, conference and exhibition centres). Business events come from
the discovery pipeline. Getaways by drive time (Naivasha, Nanyuki, Diani) come from the getaways
work; from Overture it only picks up resorts, lodges, campgrounds and nature.

## Add a city

Add a bounding box to `tonightly_ingest/areas.py`, then run `bin/run.sh overture --area <name>`.

## Not here yet

- OSM beyond Nairobi, and daily OSM diffs (today the area is pulled again with `--refresh`).
- An Overture place that first appears after its OSM twin was loaded as new is not joined to it
  yet; the duplicate shows up as two places until a re-match job exists.
- ODbL share-alike: a public export of a database mixing OSM and Overture needs the lawyer check
  named in the data plan before launch.
- Relations (big venues drawn as multipolygons) are not read from a Geofabrik file; the Overpass
  reader still takes them.
- Google place IDs: added later by live match, only the ID is stored.
