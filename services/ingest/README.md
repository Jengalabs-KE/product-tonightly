# Ingest: place data workers

Loads open place data into the database. First job: every place in Nairobi from
[Overture Maps](https://docs.overturemaps.org/guides/places) (open licences, no key needed).

Python 3.12 + DuckDB. It runs in a Docker container (`python:3.12-slim`), so you need nothing but
Docker on the host. Your code folder is mounted into the container, so edits take effect at once.

## Run it

From the repo root, with the database up (`pnpm db:start`):

```bash
pnpm import:nairobi                                   # Overture, then OpenStreetMap (run-nairobi.sh)
bash services/ingest/bin/run.sh overture --dry-run    # shape and count only, write nothing
bash services/ingest/bin/run.sh overture --release 2026-11-18.0 --refresh
bash services/ingest/bin/run.sh osm --area nairobi    # OpenStreetMap venues, matched to the Overture places
bash services/ingest/bin/run.sh hours --area nairobi  # hours from the OpenStreetMap records already loaded
bash services/ingest/bin/run.sh refresh --area nairobi --dry-run    # the scheduled refresh: pull and count only
```

The database is `INGEST_DATABASE_URL`. **Without it, every command writes to the LOCAL `postgres`
database.** For staging, follow "OpenStreetMap hours and phones" in `docs/ops/STAGING.md`.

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
bash services/ingest/bin/run.sh osm --area nairobi              # the OSM step alone
bash services/ingest/bin/run.sh osm --area nairobi --dry-run    # match against the cached Overture extract, write nothing
bash services/ingest/bin/run.sh osm --input data/my-extract.json   # any Overpass JSON file inside services/ingest
```

`--dry-run` needs the cached Overture extract: run `overture --dry-run` once first if there is none.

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
- Places that drop out of a new Overture release are not yet marked; `last_seen` shows it.
- Google place IDs: added later by live match, only the ID is stored.
