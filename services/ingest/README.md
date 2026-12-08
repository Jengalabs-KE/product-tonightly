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

## GeoNames: area names (shipped switched off)

Names people use for Nairobi's neighbourhoods, estates and localities, with their other spellings.
They help search find an area. They are names of areas, not venues: nothing becomes a place card,
and a launch area's name or shape is never changed. Each name only points at the launch area its
point falls in (`packages/geo/data/source/launch-areas.json` with the ward shapes), or at none.

**Status: the `geonames` source ships paused.** GeoNames' download server asks robots not to fetch
anything (below). Turning it on is Nilay's decision. Until then the job is skipped on every run.

### Source rules, as read on 8 Dec 2026

| Page | What it says |
| --- | --- |
| [download.geonames.org/robots.txt](https://download.geonames.org/robots.txt) | `User-agent: *` / `Disallow: /`. Every path is closed to robots, the dumps included (file dated 4 Mar 2006). |
| [export/dump/readme.txt](https://download.geonames.org/export/dump/readme.txt) | "This work is licensed under a Creative Commons Attribution 4.0 License". 19 columns in the country files; 10 in alternate names V2; `link`, `post`, `iata`, `icao`, `faac`, `abbr`, `wkdt` are not names. |
| [geonames.org/about.html](https://www.geonames.org/about.html) | Free to download under a Creative Commons attribution licence (CC BY 4.0). |
| [geonames.org/export](https://www.geonames.org/export/) | "You should give credit to GeoNames when using data or web services with a link or another reference to GeoNames." Commercial use allowed. Credit limits apply to the web services (which need an account; we do not use them). No download limit is stated for the dumps. |
| [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Give credit, link to the licence, say if changes were made. |
| [export/codes.html](https://www.geonames.org/export/codes.html) | Feature codes used for the allow list below. |

So the licence allows our use with credit, but robots.txt refuses automated download. The job
reads robots.txt on every run and loads nothing while it refuses. A person may download `KE.zip`
and `alternatenames/KE.zip` by hand and load them with `--input` once the source is switched on.

**Credit line** (must be shown wherever these names appear, for example in search results or on an
area page, and in the app's open data credits): `Area names: GeoNames (www.geonames.org), CC BY 4.0`,
with a link to the licence. Every row also stores it in `credit`.

### What it keeps

- Points inside the Nairobi county polygon only.
- Feature codes: `PPL`, `PPLX` (section of a populated place), `PPLL`, `PPLS`, `PPLA`-`PPLA4`, `PPLC`,
  `LCTY`, `AREA`, `ADM3`-`ADM5`. Not historical, abandoned or destroyed places, and no buildings,
  water, roads or terrain.
- Fields: GeoNames ID, name, ASCII name, feature code, point, alternate names in English, Swahili or
  no language (links, codes and postal entries dropped), the source's modified date.
- One row per record and name in `public.area_names`, with `source_id`, external ID, page URL, licence,
  credit, extract version and fetch time.

### Run it

```sh
bin/run.sh geonames --dry-run --input KE.zip --alternates alternates-KE.zip   # counts per launch area
bin/run.sh geonames                     # the weekly run: switch, robots.txt, If-Modified-Since, load
bin/run.sh geonames --force --accept-drift   # after a person has checked a run stopped by the 5% rule
```

How a run goes, in order:

1. Reads `paused` / `opted_out` for `geonames`. Stopped: skipped, no request, no write, exit 0.
2. Weekly: not again within 7 days of the last good run (`--force` overrides).
3. Reads robots.txt. A refusal records `refused`, loads nothing, exit 3.
4. Asks for both zips with `If-Modified-Since`. Unchanged since the last load: nothing loaded.
   User-Agent `PlansyOpenData/0.1` (no personal contact), 5 seconds between requests, back-off on
   429 and 5xx (Retry-After, else 30 s doubling, 4 retries).
5. Checks every file: zip CRC, the member read by exact name (`KE.txt`) in memory, the column count
   on every row, a newline at the end, and at least 5,000 dump rows. A broken or short file
   records `error`, loads nothing, and the kept copy is not replaced.
6. 5% stop: more than 5% more or fewer names than the last good run records `drift`, loads nothing.
7. Loads in one transaction. Names gone from the new dump get `gone_at` (hidden, never deleted).

The command needs the shapes in `packages/geo/data/source`. `bin/run.sh` mounts only
`services/ingest`, so in the container pass `--geo-dir` (or `INGEST_GEO_DIR`) to a mounted copy.

### Take a name down

A takedown is a suppression record, so the next load cannot bring the name back. It hides the name
from every read at once. It can name one GeoNames ID (all its names), one name (on every record), or
one name on one ID.

```sh
bin/run.sh geonames-takedown --geonameid 123456 --reason "takedown request ref"
bin/run.sh geonames-takedown --name "Some Estate" --reason "takedown request ref"
```

The same in SQL, run with the service key (the admin API acting for staff, or the operator on the
service connection): `select private.area_name_takedown('123456', null, 'reason');`. App users, staff
included, cannot call it through the app roles.

A purge of the whole source (`select private.purge_source((select id from public.sources where key =
'geonames'));`, service key) deletes every GeoNames name and every old version of one, in the same
transaction, and counts them in the purge report (`area_names`, `area_names_history`). Takedown
records stay, so a taken-down name stays hidden if the source is ever loaded again.

### Kill switch

`update public.sources set paused = true where key = 'geonames';` hides every name at once and
the table's trigger refuses any new or changed row. The job reads the flag before any request.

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
