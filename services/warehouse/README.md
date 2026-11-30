# Warehouse: history we own, and the Monday numbers

Every night this job copies what changed in the database into Parquet files we keep, builds the facts and
dimensions in `plan/02` section 13 from them, checks the result, and sends six marts back to the database
for the admin dashboards. It also writes the scorecard page from `docs/product/13`.

People appear only as pseudonymous IDs. No name, phone number, email, message, review text, exact
coordinate or sensitive field (diet, allergies, faith, date of birth, budgets, start points) ever reaches a
file. A check scans every file after every run, and a failed check stops the run before anything is published.

Python 3.12 and DuckDB in Docker, like `services/ingest`. Nothing to install on the host but Docker.

## Run it

```bash
bash services/warehouse/bin/rebuild-fixtures.sh   # tonightly_b32 from zero, with the made-up Nairobi and six weeks of activity
bash services/warehouse/bin/run.sh nightly        # the nightly job (also --weekly to force the reliability update)
bash services/warehouse/bin/run.sh build --from-zero   # rebuild the model from the landing files alone (no database)
bash services/warehouse/bin/run.sh check-privacy --names-file services/warehouse/.cache/names.txt
bash services/warehouse/bin/scorecard-preview.sh  # the scorecard on http://127.0.0.1:5188/ (prints the PID to stop)
bash services/warehouse/bin/test.sh               # every test (rebuilds tonightly_b32 first)
```

The scripts use the warehouse's own database, `tonightly_b32`, inside the shared local stack (plan/05,
section 4). `bin/test-db.sh create` builds it from every migration; it never touches the shared `postgres`
database. `WAREHOUSE_DATABASE_URL` points the job elsewhere; `WAREHOUSE_LAKE` picks the lake folder
(default `services/warehouse/lake`, git-ignored).

One full run on the fixture world takes about 5 seconds; the whole test script about 70.

## What a night does

| Step | What happens | Fails the run when |
| --- | --- | --- |
| 1. Audit copy | Copies the head (row number and hash) of each audit chain and the 7-year anchors into the lake, keeps every copy, and asks the database whether each copied head is still in its chain. | A chain was rewritten after a copy (only the database owner could do that). |
| 2. Export | Reads every view in `wh_export` changed since the last run, minus a one-hour overlap, into `landing/<table>/<run>.parquet`. | |
| 3. Deletions | Applies new tombstones and finished purges to every landing file (below), then marks the tombstones done. | |
| 4. Retention | Applies the warehouse's own "kept for" rules: tracked events 24 months (then daily totals only), notifications 24 months, taste snapshots 12 months, payments 7 years. | |
| 5. Build | Builds 14 dimensions, 20 facts and aggregates, and 6 marts from the landing files only. | A model's SQL fails. |
| 6. Checks | Every row the database holds is in the lake; each fact has the rows its source has; each model's grain is unique; facts point at real Plans, places and events (116 checks on the fixture world). | Any check fails. |
| 7. Privacy | Scans every file in the lake. | Anything is found. |
| 8. Publish | Replaces the six `public.mart_*` tables in one transaction; on Mondays (or `--weekly`) updates each source's reliability. | |
| 9. Scorecard | Writes `lake/scorecard/index.html`. | |

Each run is logged in `lake/runs/<run>.json` and in `public.warehouse_runs` (ops and the founder can read it).

## The lake

| Folder | What it holds |
| --- | --- |
| `landing/<table>/` | Every exported version of every row, as it left the database. The source of every rebuild. |
| `state/` | Watermarks per table; the deletion ledger; daily totals of tracked events older than 24 months. |
| `model/` | Dimensions, facts and marts, rebuilt every night. Delete it and `build --from-zero` gives the same rows (a test proves it). |
| `audit/` | Daily copies of the audit chain heads and anchors. Keep them for good. |
| `runs/`, `scorecard/` | Run reports and the Monday page. |

In staging and production the lake is object storage (plan/01, free tier under 10 GB; check). Mount or sync
it to the worker host; nothing in the code assumes a local disk beyond the folder.

## What the warehouse may read

The migration `supabase/migrations/20261130120000_b32_warehouse.sql` adds:

- **`wh_export`**: one view per table the warehouse needs. Person IDs are swapped for pseudonymous IDs
  (`*_pid`); names, contact fields, free text, links and points are left out; a place or event keeps only
  facts (category, area, status, price band, "has a phone" yes or no). Ask intents are reduced to fixed words
  and bands. Sensitive tables (`user_sensitive`, `plan_private_needs`), raw Ask text, chat, messages, review
  excerpts and approvals are not exported at all.
- **`tonightly_warehouse`**: the only role that can read `wh_export`, and it can read nothing else (tests
  prove it cannot read `public`, `pseudo` or `private`). It cannot log in. Staging and production give the
  job a login that is a member of it, held only on the worker host:
  `create role warehouse_job login password '…' in role tonightly_warehouse;` (B34, with the founder's yes).
  Never the service key.
- **Marts**: `mart_quality_by_area`, `mart_cost_daily`, `mart_source_reliability`, `mart_venue_reply_time`,
  `mart_place_momentum`, `mart_funnel_weekly`, and `warehouse_runs`. Staff-only: ops and the founder read all;
  curators read quality, source reliability and momentum. Only `wh_export.publish_mart` writes them.

## Deletions reach every file

| The database says | The lake does |
| --- | --- |
| An account was deleted (a `user` tombstone with the pseudonymous ID) | Removes every row about that person (votes, events, saves, visits, Takes, memberships, the user versions) and blanks passing mentions (the organiser of a Plan, the curator of a decision). The database's raw events for that ID are deleted at once by the migration's trigger. |
| A source was purged (a finished `purge_runs` row) | Removes every row that source supplied before the purge: field values, ratings, deals, event sightings, venue changes, candidates. |
| A purge touched a listing (a `source_rows` tombstone) | Removes that listing's old versions, as the database does, and reads its current version again. |

The ledger of applied deletions (`state/tombstones.parquet`) also filters every new export, so a deleted row
cannot come back. A deleted person's pseudonymous ID is dropped from the ledger after 90 days. The ID links to
nothing: the database deleted the key with the account.

## Tracked events

Apps call `track()` from `@tonightly/analytics` (`packages/analytics`). The API passes each batch to
`select private.track_events(<signed-in account or null>, <events>)` with the service key. The database:

- refuses any event not in the tracking plan, and any property the plan does not list for that event. A
  property can only be a yes/no, a whole number up to 1,000,000, an ID, a slug, or a word from a fixed list, so
  there is nowhere to put a name, number or message;
- swaps the account for its pseudonymous ID (made on first use) and keeps the area, never a point;
- stores a retry once (same event ID and time), refuses events more than 7 days old or 1 day ahead, and
  refuses a batch of more than 50 whole.

A trigger on `events_raw` applies the same property rules to a direct insert, so nothing can go around them.

## The marts

| Mart | One row per | For |
| --- | --- | --- |
| `mart_quality_by_area` | City × area × category, plus a city-wide `all` row | Admin data-quality dashboard: live places, checked in 30 days, hours, contact, claimed, live events in 14 days, checked in 48 hours, freshness share, merges |
| `mart_cost_daily` | Day × service | Admin cost dashboard and budget breakers: spend, cap, share of cap, cost per 1,000 Asks |
| `mart_source_reliability` | Source × week | Confidence scoring: decisions, approvals, rejections, spot checks, corrections, current and proposed reliability |
| `mart_venue_reply_time` | Place | Bookability: requests, reply rate, median and 90th-percentile reply minutes, confirm rate |
| `mart_place_momentum` | Place × week (8 weeks) | Trending and "New this week": views, saves, pitches, Plan wins, visits, Takes, momentum |
| `mart_funnel_weekly` | Week × metric (12 weeks) | The scorecard in `docs/product/13`, 43 metrics with their targets |

**Source reliability, weekly.** The proposal is the share of right answers over 12 weeks (approved items and
correct spot checks; an edited approval counts half), pulled towards the current score by ten decisions' worth.
The database applies it only for sources with at least 20 decisions, moves at most 0.15 a week, keeps every
score between 0.05 and 0.98, applies it once per source per week however often the job runs, and logs each
change in the audit log and the source's history.

**Scorecard metrics not computed yet:** coverage against the curator's weekly "true list", crash-free sessions
and app size (B35), live finds later verified (needs B28's write-back link), no-shows and false confirmations
(need the "we went" check, B20), menus with allergen data (B21). They are listed in `funnel.py`.

## Definitions worth knowing

- **Week**: Monday to Sunday, UTC. The current week is partial.
- **Active**: any tracked event that week.
- **Activated**: two of five within 7 days of sign-up: joined or started a Plan, saved 3 places, followed 3
  people, tapped Book or Get tickets, posted a Take (docs/product/13).
- **Night out confirmed**: a locked Plan that was booked or happened, plus a solo visit checked by a booking or
  a location check.
- **Reply time**: from the first message to the venue to its first reply after it.
- **Calendar**: Kenyan public holidays (Sunday holidays move to Monday) and school terms. Eid dates and school
  terms are expected dates **[A]** until gazetted; see `calendar_ke.py`.

## Test data

`@tonightly/fixtures` gives the made-up world; `fixtures/load_world.py` maps it onto B08's real tables
(B08's seeded city, areas and tags are matched by slug). `fixtures/activity.py` adds six weeks of activity the
fixtures do not have (tracked events, Ask runs, discovery decisions, costs, notifications, takedowns) and plants
personal-looking text where the database allows it (Ask text, candidate fields, chat, booking notes, encrypted
phones), so the privacy test has something real to catch. Events from the last 7 days go through
`track_events` as the API would send them.

## For other workstreams

- **B09 (API)**: add the route `POST /v1/events` → `select private.track_events(<session user or null>, <body.events>)`,
  rate-limited by account and IP, and re-export the types in `packages/analytics/src/contract.ts` from
  `packages/contracts`. Server events (plan locked, booking confirmed, review posted…) call the same function
  from the API and worker with the subject's account.
- **B09 (worker)**: schedule `bin/run.sh nightly` after the retention sweep, 00:00–06:00 server time.
- **B34 (environments)**: the warehouse login role, the object-storage lake, and `WAREHOUSE_DATABASE_URL`,
  `WAREHOUSE_LAKE` in the worker's environment file. The turbo task for this package should not be cached
  (like `@tonightly/ingest#test`), since its tests read the database.
- **B35 (monitoring)**: alert on a failed `warehouse_runs` row, and on a broken audit chain in the run report.
- **The admin console**: read the `mart_*` tables as a staff user; join place and source names from the live
  tables by ID (the marts hold IDs only).
