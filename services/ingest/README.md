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

- OpenStreetMap merge for Kenya (ODbL: needs its own table and share-alike care; see the data plan).
- Places that drop out of a new Overture release are not yet marked; `last_seen` shows it.
- Google place IDs: added later by live match, only the ID is stored.
