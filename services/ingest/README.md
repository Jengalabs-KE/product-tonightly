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

## The weekly open-data job (Overture, OpenStreetMap, Foursquare)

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
  downloaded once and loaded. `--force` still makes this check; only `--reload` loads a release again
  (after a database rebuild, or a purge and unpause): `refresh --source overture --reload`.
- **OpenStreetMap** is due every 7 days (late after 8). It comes from the Geofabrik Kenya extract, cut
  to the area's box and shaped by the same rules as the Overpass reader (nodes, and ways at the centre
  of their bounding box). The download reads robots.txt first, sends a clear User-Agent with no
  personal contact, skips the file when the published MD5 matches the copy we hold (and sends
  `If-Modified-Since` otherwise), verifies the MD5 after download (a mismatch loads nothing) and backs
  off on 429 and 5xx. **It is switched off today** (`config/open-data.json`, `automatic_download:
  false`): Geofabrik's robots.txt disallows `*.osm.pbf` and `*.md5` (see "Source rules" below). Until
  Nilay picks a route, the weekly job (`infra/jobs/job-places.sh`) passes `--osm-fetch overpass`. The
  command's default is still Geofabrik, so without that flag OSM is `SKIPPED`. A file a person saved
  also works: `refresh --source osm --osm-input kenya-latest.osm.pbf`.
- **Foursquare open places** runs after OpenStreetMap, every 7 days (late after 8), from a local file
  only (below). With no file named it is `skipped` and is not a failure.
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
  only when asked for (`--osm-fetch overpass`), which the weekly job does.
- Library: pyosmium (`osmium` on PyPI, 4.0.2) reads `.osm.pbf` and `.osm` files; BSD-2-Clause. It
  pulls in `requests` (Apache-2.0).

## Wikidata: landmarks and venues with IDs (switched off today)

`tonightly_ingest/wikidata.py`. Museums, galleries, theatres, cinemas, concert halls, stadiums,
parks, gardens, malls, hotels, restaurants, bars, clubs, casinos, monuments and attractions in the
area box, from an allow list of Wikidata classes in the module.

**Status: off.** The `wikidata` source is added **paused** (migration
`20261209112100_pdwkd_wikidata_source.sql`), because the query service's robots.txt refuses
automated queries (below). The job is built and tested on saved replies, and loads them with
`--input`. It sends nothing while the source is paused or `INGEST_CONTACT` is unset.

```bash
python -m tonightly_ingest.cli wikidata --dry-run --input saved-reply.json       # shape and count
python -m tonightly_ingest.cli wikidata --input saved-reply.json                  # load (source must be on)
python -m tonightly_ingest.cli refresh --source wikidata --wikidata-input saved-reply.json --dry-run
```

### What we read first (8 Dec 2026)

| Page | What it says | What we do |
|---|---|---|
| [query.wikidata.org/robots.txt](https://query.wikidata.org/robots.txt) | `User-agent: *` / `Disallow: /sparql` / `Disallow: /bigdata` | **Refuses this job.** The source ships paused; the fetcher reads robots.txt on every run and stops before the query. |
| [www.wikidata.org/robots.txt](https://www.wikidata.org/robots.txt) | For `*`: `Disallow: /w/` (so the Action API), `Disallow: /wiki/Special:`, but `Allow: /wiki/Special:EntityData/*.` | Entity JSON pages are allowed. Not used: it needs a list of item IDs first. |
| [Wikidata:Licensing](https://www.wikidata.org/wiki/Wikidata:Licensing) | Structured data (items, properties) is CC0. No attribution required. | Licence `CC0-1.0`; we still credit "Wikidata" and keep the item link. |
| [WDQS user manual](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual) | 60 s query limit; 60 s of processing per minute per client; 30 error queries a minute; 429 with Retry-After; a good User-Agent required; 5 parallel queries per IP. (Read from a summary: the limits section was cut off.) | One query, 75 s time-out, Retry-After honoured, back-off 10/20/40 s, 4 tries, a wait over 15 min ends the run. |
| [Robot policy](https://wikitech.wikimedia.org/wiki/Robot_policy) | Identify the bot in the User-Agent; honour every robots.txt directive; respect Retry-After on 429; one request at a time; pause after 5xx. | As above. |
| [User-Agent policy](https://meta.wikimedia.org/wiki/User-Agent_policy) | Moved to foundation.wikimedia.org. | **Not checked.** User-Agent follows the usual form `PlansyIngest/0.1 (<INGEST_CONTACT>) python-urllib`. |
| [Terms of Use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) | No blanket ban on automated use; forbids abusive or disruptive automated use and undue load; API users follow the API policies. | Respecting robots.txt keeps us inside them. |

Ways in that robots.txt allows, for Nilay to choose (none built here): the Wikidata JSON dumps
(dumps.wikimedia.org, very large; cut to the box offline), or Special:EntityData JSON for item IDs we
already hold (OpenStreetMap's `wikidata=` tags, Overture). Asking Wikimedia about this job is a
third. Until then, switching the source on does nothing live: robots.txt still refuses.

### Rules the job follows

1. **Kill switch.** `public.sources` row `wikidata` (`dataset`, `open`). `paused` or `opted_out`
   is read before any request: the run is *skipped*, not failed, and nothing is fetched or
   written. `refresh` prints the skip and its exit code does not change. The database also refuses
   new rows from a stopped source (error 55000).
2. **Contact.** The User-Agent carries `INGEST_CONTACT` (a team web page or email; decision D11,
   not yet named). Unset: skipped, nothing sent. Never a person's name or personal email.
3. **Venue facts only.** Item ID, label (English, then Swahili), class, point, official website,
   street address, closed or dissolved date. The query names only P31, P279, P625, P856, P6375,
   P576 and P3999, and filters out instances of human. The shaper drops everything else in a reply,
   any website that is not an http(s) page, and any address holding an email or a phone number.
4. **Partial replies.** A reply that does not parse, or lacks the result shape, raises: the run
   ends as `error` and nothing is loaded or marked.
5. **Match** with `match.py`, as for OpenStreetMap: matched, new or unsure (a `candidates` row and
   a `verification_queue` item). A closed item never becomes a new place; a closed item matching an
   open place goes to review, and its "closed" status is not filed.
6. **Fills gaps only.** `sources.fills_gaps_only` is true for Wikidata, and
   `private.recompute_place_fields` ranks such a source after every other source of its licence
   class. So a venue's answer, our checks, Overture and OpenStreetMap always win.
7. **Provenance.** `place_sources` (source `wikidata`, item ID, licence CC0-1.0, credit
   "Wikidata", fetch time, release `wikidata-venues/1+<fetch time>`, raw facts with the item URL and
   extract version), `place_field_values` (source and fetch time per value) and
   `place_external_ids` (system `wikidata`, item ID).
8. **Takedowns.** A removed or held place is never updated, re-linked or re-created, also under a
   new item ID (the matcher's certain twin pins the ID to the removed row; a possible twin goes to a
   person). To remove Wikidata's values: pause the source (values hide at once,
   `sources_pause_changed`), then `private.purge_source(<wikidata source id>)` deletes them; a
   single place goes through the console's Takedowns (`private.admin_takedown_act`).
9. **Timetable.** `refresh` runs it monthly (late after 35 days) with the 5% drift stop and the
   "may have closed" mark, like the other sources.

## Foursquare open places: third source

Foursquare's open places (FSQ OS Places) add names, addresses, phones, websites, social handles,
categories and created, refreshed and closed dates. No hours, ratings or popularity.

```bash
python -m tonightly_ingest.cli fsq --area nairobi --input data/fsq/              # a Parquet file, a folder, or ndjson
python -m tonightly_ingest.cli fsq --area nairobi --input data/fsq/ --dry-run    # match against the Overture extract
INGEST_FSQ_PATH=data/fsq/ python -m tonightly_ingest.cli refresh --area nairobi --source fsq
```

- It ships **paused** (migration `20261212430000_ps201_open_place_sources.sql`). An admin turns the
  `fsq` source on with the source switch. A paused or opted-out source loads nothing.
- It reads a local file only, inside the area's box, and downloads nothing. Keep the file in a folder
  such as `data/fsq/`: the scheduled job prunes old files that sit directly in `data/`. Email
  addresses are never read or stored.
- It matches against every place we hold, with the same rules as OSM (name, distance, category,
  contact). That includes places Foursquare added alone: a second Foursquare record of the same
  venue joins that place, whether it comes in the same file or a later one. The record already
  linked to a place is never matched again. Only going-out venues may become new places. Everyday
  rows (shops, offices, clinics) may join a place already held, but never add one.
- Records of one venue inside one file become ONE place with every Foursquare ID linked to it, so a
  rerun refreshes it and adds nothing. A shared phone or website does not prove two records are one
  venue here (every branch of a chain shares them); only name and distance count, and records more
  than 50 m apart are never joined without a person. A pair that is not sure goes to the review list
  once and is not added.
- A record that may be a twin of one already waiting for a person, or of a removed or held place, is
  held back (`twin_waiting`). It never becomes a second place while the question is open.
- A place with two records takes its values from ONE of them: the lowest Foursquare ID among the open
  records in the file. So a reload gives the same values every time.
- A row with a closed date never adds a place. If it is the record of a place we hold, a person is
  asked to confirm the closure (a `closure` item in the review queue), once for each closed date.
  Nothing closes on its own. If the place has another open Foursquare record, no closure is asked:
  the closed record is stored and counted as `closed_twin`.
- A removed or held place is never revived.
- The weekly refresh loads the file only when it has changed, with the same 5% drift stop and "may
  have closed" marks as the other sources.

## Google place IDs: the ID only

```bash
python -m tonightly_ingest.cli google-ids --limit 50              # needs GOOGLE_PLACES_API_KEY and INGEST_GOOGLE_IDS=on
python -m tonightly_ingest.cli google-ids --dry-run               # count the places it would ask about
python -m tonightly_ingest.cli google-ids --scheduled             # for a daily job (one status line)
python -m tonightly_ingest.cli google-ids --forget                # takedown: remove every Google ID
python -m tonightly_ingest.cli google-ids --forget --place <uuid> # takedown: one place's Google ID
```

For live going-out places with no Google ID, one Text Search call each, asking for `places.id`
only, biased to within 100 m of the place. The ID is kept (in `place_external_ids`, system
`google`) only when exactly one result comes back. Nothing else from Google is kept or shown on our
map. It is off by default: without the key and `INGEST_GOOGLE_IDS=on` it makes no call and says so. The key is never printed. A place with no single
answer is not asked about again for 90 days. Nothing schedules this command yet.

**One run at a time, every call counted first.** The usage file (`data/google-ids/usage.json`) is
locked for the whole run. A second run that cannot get the lock makes no call (exit 0). Each call is
counted and saved to disk before it is sent. A usage file that cannot be read stops the run with a
message naming the file (exit 3); it is never reset by itself.

**Never a charge.** Google bills a Text Search call at the dearest SKU among the fields it asks for.
Asked for `places.id` alone it is "Text Search Essentials (IDs Only)", which Google lists at no
charge with no monthly cap (checked 9 Dec 2026). Any other field is billed. So every call is checked
before it is sent (the fixed Text Search URL, the field mask exactly `places.id`), and a reply that
carries any field beyond `id` stops the run and keeps nothing from it. As a second guard in case the
price changes, `--monthly-cap` (default 5,000) and `--daily-cap` (default 200) stop the run. They are
counted per UTC month and day **for each data folder**: two machines or checkouts count apart, so run
this from one place only. `--limit` caps one run (default 50; with `--scheduled`, the day's cap). A
429 stops the run; a 403 stops it as an alert.

**Off by default.** The command uses the key only when `INGEST_GOOGLE_IDS=on` is set as well. A
paused or opted-out `google` source makes no call. The source itself is not paused by default,
because the API's "reviews on Google Maps" link needs it.

**Takedown.** An opted-out `google` source has every stored Google ID removed on the next run, with no
call. A place under a takedown hold loses its Google ID at the start of every run. These removals
come first and are committed at once; they need no key, no running source and no free cap. A dry run
removes nothing. `--forget` removes them at once, with no key needed. All of this covers the IDs this
command stores (`place_external_ids`, system `google`); it does not touch a Google ID that another
part of the product keeps elsewhere.

**Exit codes** (for a scheduler's alert): 0 done or nothing to do (no key, source off, a cap used
up), 2 no database, 3 a person must look (a 403, a refused or possibly billed call, a network failure).

## Credits

Every stored row keeps its licence and credit in `place_sources`:

- Overture Maps Foundation (CDLA-Permissive-2.0; Apache-2.0 rows from Foursquare inside it).
- "© OpenStreetMap contributors" (ODbL 1.0).
- "Foursquare Open Source Places © Foursquare Labs, Inc. (Apache License 2.0)".
- Google: no credit is needed, because only the place ID is kept and nothing from Google is shown.

## Only Nilay can do these

1. **Foursquare token.** The FSQ OS Places download needs a Foursquare or Hugging Face account and
   token. Once the file is under `data/fsq/`, set `INGEST_FSQ_PATH` and turn the `fsq` source on.
2. **Google billing and key.** The "IDs Only" Text Search calls are free with no cap, but Google
   still needs a Cloud billing account before it issues a Places API key. Set it as
   `GOOGLE_PLACES_API_KEY` on the server only, never in git, with `INGEST_GOOGLE_IDS=on`. Pausing the
   `google` source in the admin console stops the job (and the API's "reviews on Google Maps" link). Restricting the key to the Places API (New) in Google's console is a further guard.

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

A name is matched by one rule, `private.area_name_key` in the database, however the takedown was
written. Capitals, spacing, invisible characters, combining or composed marks, full-width forms,
apostrophe and dash variants, and Cyrillic or Greek look-alikes inside a Latin word do not count.
Accents and tildes do count (`Gĩthũrai` is not `Githurai`), so take down each spelling, or the ID.
A word spelt entirely in look-alike letters is not caught: take that record down by its ID.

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
- Relations (big venues drawn as multipolygons) are not read from a Geofabrik file; the Overpass
  reader still takes them.
- A scheduled job for `google-ids` (it is run by hand until the key exists).
