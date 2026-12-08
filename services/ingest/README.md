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
   reruns read the cache unless you pass `--refresh`. `--input` takes any Overpass JSON file or a
   Geofabrik `.osm.pbf` (below).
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

### From the Geofabrik Kenya file

The weekly refresh reads Geofabrik's Kenya extract, not the public Overpass server. No account is
needed (https://download.geofabrik.de/africa/kenya.html, about 336 MB).

```bash
python -m tonightly_ingest.cli osm --input data/kenya-latest.osm.pbf     # any .osm.pbf
python -m tonightly_ingest.cli refresh --area nairobi --source osm       # downloads, then loads
```

- The file is read with DuckDB's spatial extension (`ST_ReadOSM`). The first run downloads the
  extension once from DuckDB's extension server; no new Python package is needed.
- Only named elements with one of our tags (or a closed form of one) are read. A way or relation
  gets the centre of its nodes' bounding box, as Overpass does, so the same venues give the same
  places as the Overpass JSON. The version is the extract's timestamp from the file header.
- The refresh downloads `kenya-latest.osm.pbf` into the data folder and replaces the old copy (one
  copy only). It asks Geofabrik first whether the file changed, and refuses the download if it would
  take the disk past 80% full (the old copy is removed first if that makes room).

## Foursquare open places: third source

Foursquare's open places (FSQ OS Places) add names, addresses, phones, websites, social handles,
categories and created, refreshed and closed dates. No hours, ratings or popularity.

```bash
python -m tonightly_ingest.cli fsq --area nairobi --input data/fsq/              # a Parquet file, a folder, or ndjson
python -m tonightly_ingest.cli fsq --area nairobi --input data/fsq/ --dry-run    # match against the Overture extract
INGEST_FSQ_PATH=data/fsq/ python -m tonightly_ingest.cli refresh --area nairobi --source fsq
```

- It reads a local file only, inside the area's box. Email addresses are never read or stored.
- It matches against every place we hold, the same rules as OSM (name, distance, category,
  contact). That includes places Foursquare added alone: a second Foursquare record of the same
  venue joins that place, whether it comes in the same file or a later one. The record already
  linked to a place is never matched again. Only going-out venues may become new places. Everyday
  rows (shops, offices, clinics) may join a place already held, but never add one.
- Records of one venue inside one file become ONE place with every Foursquare ID linked to it, so a
  rerun refreshes it and adds nothing. A shared phone or website does not prove two records are one
  venue here (every branch of a chain shares them); only name and distance count. A pair that is not
  sure goes to the review list once (it is then "waiting" on later runs) and is not added.
- A place with two records takes its values from ONE of them: the lowest Foursquare ID among the open
  records in the file. So a reload gives the same values every time.
- A row with a closed date never adds a place. If it is the record of a place we hold, a person is
  asked to confirm the closure (a `closure` item in the review queue). Nothing closes on its own. If
  the place has another open Foursquare record, no closure is asked: the closed record is stored and
  counted as `closed_twin`.
- A removed or held place is never revived, and a paused or opted-out `fsq` source loads nothing.
- The refresh runs it weekly, after OSM, and loads only when the file has changed, with the same 5%
  drift stop and "may have closed" marks as the other sources.
- With no file (no `--input`, no `INGEST_FSQ_PATH`), it says it is waiting on Nilay's account and
  exits without error, so the scheduled run does not fail.

## Google place IDs: the ID only

```bash
python -m tonightly_ingest.cli google-ids --limit 50              # needs GOOGLE_PLACES_API_KEY
python -m tonightly_ingest.cli google-ids --dry-run               # count the places it would ask about
python -m tonightly_ingest.cli google-ids --scheduled             # the daily server job (one status line)
python -m tonightly_ingest.cli google-ids --forget                # takedown: remove every Google ID
python -m tonightly_ingest.cli google-ids --forget --place <uuid> # takedown: one place's Google ID
```

For live going-out places with no Google ID, one Text Search call each, asking for `places.id`
only, biased to within 100 m of the place. The ID is kept (in `place_external_ids`, system
`google`) only when exactly one result comes back. Nothing else from Google is kept or shown on our
map. With no key it makes no call and says so (takedown removals still run, see below). The key is
never printed. A place with no single answer is not asked about again for 90 days.

**One run at a time, every call counted first.** The usage file is locked for the whole run (a lock
file beside it). A second run that cannot get the lock makes no call and says another run is in
progress (exit 0). Each call is counted and saved to disk before it is sent, so a crash, a network
error or a failed save never loses a call. A usage file that cannot be read stops the run with a
message naming the file (exit 3); it is never reset by itself.

**Never a charge.** Google bills a Text Search call at the dearest SKU among the fields it asks for.
Asked for `places.id` alone it is "Text Search Essentials (IDs Only)", which Google lists at no
charge with no monthly cap (checked 9 Dec 2026). Any other field is billed. So every call is checked
before it is sent (the fixed Text Search URL, the field mask exactly `places.id`), and a reply that
carries any field beyond `id` stops the run and keeps nothing from it. As a second guard in case the
price changes, `--monthly-cap` (default 5,000) and `--daily-cap` (default 200) stop the run, counted
per UTC month and day in `data/google-ids-usage.json`; `--limit` caps one run (default 50; with
`--scheduled`, the day's cap). A 429 stops the run; a 403 stops it as an alert.

**Off by default.** The migration `20261209230000_ps201_gpl_google_off_by_default.sql` pauses the
`google` source. A paused source makes no call. An admin turns it on with the source switch once the
key exists.

**Takedown.** An opted-out `google` source has every stored Google ID removed on the next run, with no
call. A place under a takedown hold loses its Google ID at the start of every run. These removals
come first and need no key, no running source and no free cap: they run (and are committed) with a
paused source, with no key, with `--scheduled`, and when the usage file is locked or damaged. A dry
run removes nothing. With no key and no `DATABASE_URL` the run says so and exits 0. `--forget`
removes them at once, with no key needed.

**Exit codes** (for the scheduler's alert): 0 done or nothing to do (no key, source off, a cap used
up), 2 no database, 3 a person must look (a 403, a refused or possibly billed call, a network failure).

## Credits

Every stored row keeps its licence and credit in `place_sources`:

- Overture Maps Foundation (CDLA-Permissive-2.0; Apache-2.0 rows from Foursquare inside it).
- "© OpenStreetMap contributors" (ODbL 1.0).
- "Foursquare Open Source Places © Foursquare Labs, Inc. (Apache License 2.0)".
- Google: no credit is needed, because only the place ID is kept and nothing from Google is shown.

## Only Nilay can do these

1. **Foursquare token.** The FSQ OS Places download needs a Foursquare or Hugging Face account and
   token (his decision D4). Once the file is in the data folder, set `INGEST_FSQ_PATH` to it.
2. **Google billing and key.** The "IDs Only" Text Search calls are free with no cap, but Google
   still needs a Cloud billing account before it issues a Places API key (his decision D2). Set it as
   `GOOGLE_PLACES_API_KEY` on the server only, never in git, then turn the `google` source on in the
   admin console. Restricting the key to the Places API (New) in Google's console is a further guard.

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
- OSM: a place OSM added alone is not a match target for a later OSM record; two such records of one
  venue stay two places until a re-match job exists. (Foursquare no longer has this gap: see above.)
