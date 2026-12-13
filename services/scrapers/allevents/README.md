# Allevents.in (Nairobi) source job: stopped

This job is the discovery pipeline's source `scrape:allevents`. **It does not read Allevents.in, and it never will
as things stand.** Every run stops before any request and says why.

## Why it is stopped

- Allevents.in's terms bar any "crawl", "scrape" or "spider" of the site. Read on 8 Dec 2026:
  <https://allevents.in/conditions>.
- Its robots.txt does not bar `/nairobi` (<https://allevents.in/robots.txt>), but the terms still forbid crawling.
- The source item says the job stops when robots.txt or the terms forbid it. Decision 46 accepts terms risk for the
  scrapers it names; this item is stricter, so the stricter rule wins.

So there is no parser, no crawler, no browser and no saved page from the site in this folder. The lock file
holds no crawler or browser package (a test checks this).

## The only route in

Allevents.in sells a data and API licence (<https://allevents.in/pages/events-api>). No price is shown. It is
paid and needs an account, so it is **Nilay's decision** (decisions 3 and 40). Nobody signs up, makes an account
or uses a key without him. If he buys it, a reader for the licensed API is new work, and the terms record in
`allevents.toml` changes with his written decision.

## What stops a run

Checked in this order; every reason found goes in the report.

1. The config file is missing or cannot be read (exit code 2, so someone looks).
2. The terms verdict in `allevents.toml` is anything but `allowed`. It is `forbidden`.
3. The source was purged (kill switch), paused or opted out.
4. The site's domain was taken down.
5. Nothing else: no reader is built, so the run stops anyway.

`enabled = true` alone opens nothing. A stopped run exits 0, so a scheduled run is not an error.

## How to run it

```sh
uv sync
uv run python -m scrape_allevents run --dry-run       # prints the report, writes nothing
uv run python -m scrape_allevents run                 # also writes var/reports/run-<time>.json
uv run python -m scrape_allevents run --db ../../discovery/var/discovery.sqlite   # also read the kill switch
uv run pytest                                         # offline, SQLite only
```

On the server, `--database-url` (or `DISCOVERY_DATABASE_URL`) reads the kill switch from the real database: a
purged source, a paused or opted-out row in `public.sources`, or a domain takedown stops the job.

## How to kill it and take a record down

The discovery commands do this; this job reads what they leave behind and stops.

```sh
cd ../../discovery
uv run discovery purge-source --source scrape:allevents --reason "why"            # kill switch: removes every record from this source
uv run discovery takedown --url <link> --reason "why" --requested-by organiser    # hide one record
uv run discovery takedown --domain allevents.in --reason "why" --requested-by legal   # hide everything from the site
```

A takedown is done at once, well inside the 24 hours rule 1 allows. Records are only ever venue and event facts,
with no names, handles or photos of people.
