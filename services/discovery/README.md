# Tonightly discovery pipeline

This service keeps Tonightly fresh. It reads places and events from public sources, turns each one into one clean record, merges duplicates, scores how sure we are, and decides: publish, send to a person, or reject.

Brief: `briefs/B02-discovery-pipeline.md`. Product rules: `docs/product/16-discovery-and-freshness-agents.md`, `08-places-data-plan.md`, `18-data-flywheel-and-warehouse.md`.

## Run it

You need Python 3.12 and [uv](https://docs.astral.sh/uv/).

```bash
cd services/discovery
uv sync
uv run pytest                                   # all tests, offline

# What would happen tonight, without saving anything:
uv run discovery run --source luma --city nairobi --dry-run        # live public Luma feed
uv run discovery run --source all --city nairobi --dry-run \
    --fixtures tests/fixtures --now 2026-12-03T09:00:00+03:00      # offline, every adapter
```

Add `-v` to see each score part and every page fetched, or `--json` for machine-readable output.

Other commands:

| Command | What it does |
| --- | --- |
| `discovery run --source all` | Collect, clean, score and save to `var/discovery.db` |
| `discovery recheck` | Re-check due items for cancelled, sold out, moved, closed |
| `discovery queue` | List items waiting for a person |
| `discovery resolve --item ID --resolution approved --reviewer ops-1` | Record a person's decision; trains source reliability. `--resolution merged --same-as OTHER_ID` merges a duplicate into the other item |
| `discovery undo-merge --item ID --reviewer ops-1` | Split a wrong merge back into its records; they are never merged again automatically |
| `discovery takedown --domain X` (or `--item`, `--url`, `--venue`, `--organiser`) `--reason ...` | Hide it and its sources now; add to the opt-out list |
| `discovery purge-source --source vendor:apify --reason ...` | Kill switch: remove one source everywhere |
| `discovery sources` | List the sources set up for a city |

`--source` takes an adapter name (`luma`, `ical`, `rss`, `jsonld`, `vendor`, `poster`, `submissions`), a source id (`luma:nairobi`) or `all`.

## How a run works

```
sources -> adapters -> opt-out filter -> normaliser -> venue match -> de-duplicate -> score -> decide -> store
```

1. **Adapters** read one kind of source and return `RawItem`s. Each records source, URL, licence and `fetched_at`.
2. **Opt-out filter.** The fetcher never fetches an opted-out URL. `BaseAdapter.collect()` then drops anything pointing at an opted-out domain, URL, venue, organiser or place.
3. **Normaliser** makes the Event and Place shapes from the docs: title, start, end, venue, address, area, coordinates, price, currency (KES by default), ticket URL, category from the 10-category taxonomy, age limit, organiser, status and source links. It writes our own one-line description. It never keeps the source's long text.
4. **Venue match** links events to places we already know.
5. **De-duplicate** (`dedupe.py`). Events: same ticket URL, or same venue with start within 3 hours and title similarity of 0.7 or more. Places: within 100 m (300 m for hotels, expo centres) or the same phone, website, Instagram or Google place ID; score 0.9 or more merges, 0.6 to 0.9 goes to a person, below 0.6 stays separate. The most reliable source wins each field. A merge record keeps every member and source link, so it can be undone.
6. **Score and decide** (`scoring.py`, below).
7. **Store** (`store.py`) saves the record, each source's own facts, merges, the queue and history.

## Adapters

| Adapter | Source | Notes |
| --- | --- | --- |
| `luma` | Luma city and calendar iCal feeds | Public. Nairobi: `What's Happening in Nairobi`. The event link comes from the description; the description itself is never stored (it often names private people). |
| `ical` / `rss` | Any venue or organiser `.ics`, RSS or Atom feed | Format is detected per feed. Handles time zones, all-day events, simple repeat rules (daily, weekly with days, monthly), exceptions and cancelled events. RSS dates come from the RSS event module (`ev:startdate`). |
| `jsonld` | schema.org `Event`, `LocalBusiness`, `Restaurant` and similar on pages in a seed list | robots.txt obeyed, rate-limited, logged out. A `Person` organiser is never kept. |
| `vendor` | Google Maps places and reviews from a data vendor (Apify format), read from a JSON export | No vendor key yet. Reviewer names, photos and IDs are dropped. Review text only when the city's `vendor_review_text` switch is on: at most 5 excerpts of 300 characters, shown as "A Google Maps reviewer". |
| `poster` | Posters forwarded with consent, read by a vision model | Interface plus a stub reader (no AI key yet). The model's output is checked against an allowed list of fields. A second pass runs when the first is unsure. Images are never stored, only a hash. |
| `submissions` | The Submit form: users, venues, promoters | The submitter's own contact details are never read. Phone numbers are kept only on a place sent by the venue itself. |

### Rules every adapter follows

- Logged-out access only. No cookies, no login, no proxies.
- robots.txt is read for every host, including `Crawl-delay`. If robots.txt cannot be read, nothing on that host is fetched.
- At least 5 seconds between requests to one host (`--min-interval`).
- A 401, 403 or 429, a captcha or bot-check page, or a redirect to a login page stops that host for the rest of the run. We never work around it.
- Facts and links only. No posters, photos, captions or long text are copied.
- Phone numbers and emails are removed from all free text. Organiser names that may be a private person are withheld.

## Confidence score

From `docs/product/16`:

```
confidence = 0.30 x source_reliability
           + 0.20 x field_completeness
           + 0.20 x cross_source_agreement
           + 0.15 x ticket_or_venue_link_check
           + 0.15 x venue_known_and_verified
           - penalties
```

| Part | How it is worked out |
| --- | --- |
| Source reliability | Claimed venue or partner 1.0; ticketing page and structured markup 0.9; organiser calendar 0.8; vendor 0.8; venue site and curated social 0.75; venue form 0.75; promoter form 0.7; news 0.7; web search 0.5; user or forwarded poster 0.4. Lowered by the share of that source's items people had to correct (up to half). |
| Field completeness | Events: title, date, time, venue, category. Places: name, category, location, address, a contact or hours. |
| Agreement | 1 when two or more independent sources agree on date, time (within an hour) and venue; 0.5 for one source; 0 when they conflict. |
| Link check | The ticket or venue page loads and mentions the item (1), fails with 404 (0), or could not be checked (0.5). A place with a Google place ID and no website counts as 1. |
| Venue known | 1 for a verified venue we know, 0.5 known but not verified, 0 new. |
| Penalties | Ambiguous date 0.2; poster readers disagree 0.2; more than 6 months out 0.1; price looks wrong 0.1; source not read for 48 hours (events) or 90 days (places) 0.1. |

### Decisions

| Score | What happens |
| --- | --- |
| 0.90 and above | Publish, with its source. 5% are picked for a daily spot check. |
| 0.60 to 0.90 | A person checks it. Events in the next 48 hours are due within 2 hours. |
| Below 0.60 | Held for 7 days, then dropped unless a second source raises it. |

Rejected whatever the score: no title, no date, already over, online only, outside the city, already cancelled.

Always sent to a person whatever the score: the first 20 items from a new source; opening soon, pop-ups, chef moves, moves and closures (a closure also needs two independent signals); a new venue; private-looking parties; anything aimed at children; free events at unknown venues; payment to a personal M-Pesa number; business events with paid registration above KES 10,000 or no named organiser; claims of government or big-brand partnership; poster reader output that had unexpected fields; possible duplicates.

## Freshness

`discovery recheck` re-fetches the ticket or venue page of every item that is due.

- Events: hourly in the 6 hours before start, every 3 hours on the day, daily in the next 7 days, weekly further out. Business events also 14 and 3 days before. Every weekend event once more on Thursday and Friday afternoon.
- Places: weekly for busy venues, monthly for the rest. Dated claims ("opens 15 Dec") 48 hours before.
- What it looks for: schema.org `eventStatus` and offer availability first, then "sold out", "cancelled", "postponed", "moved to", "new date", and a 404 or 410.
- Cancelled: the event leaves the feeds and its page stays 7 days. Sold out: stays, labelled. Moved, postponed, removed, or a venue that says it closed: goes to a person. A venue is never marked closed automatically.
- A cancelled or moved event whose page later looks normal again goes to a person before it returns to the feeds.
- What a re-check found is kept (`checked_status`), so the next run does not undo it while the sources catch up. An item with an open human check never goes live without a person.
- A sweep closes cancelled pages after 7 days and drops held items after their 7 days.
- Every item has `last_checked`. An event in the next 3 days not re-checked for 48 hours is marked stale ("Not re-checked yet").

## Takedown and opt-out

- `config/optout.json` lists opted-out domains, URLs, venues, organisers and Google place IDs. The fetcher and every adapter honour it.
- `discovery takedown` hides the item and all its source links at once, closes any queue entry, logs the request and completion times, and adds the target to the opt-out list so it never comes back. It runs in well under a minute; the promise is 24 hours.
- `discovery purge-source` removes one source everywhere. Records with other sources are rebuilt from those sources' own facts; records with only that source are hidden. This is the vendor kill switch from `docs/product/08`.

## Storage

- Local: SQLite at `var/discovery.db` (not in git).
- Production: Postgres. The SQL is in `sql/001_discovery_queue_and_history.sql` (sources, items, item sources, merges, queue, history, opt-outs, takedowns, re-checks). It moves into `supabase/migrations` when B01 is merged. Table and column names match the SQLite store. Tested on Postgres 17 with PostGIS.
- History is kept: every change writes a row to `discovery_history`; merges, takedowns and re-checks are append-only.

## Add a source

1. **Same kind as an existing adapter** (another iCal feed, another seed page): add the URL to `config/cities/<city>.toml` or `config/seeds/<city>-jsonld.txt`. Check its robots.txt first. Done.
2. **New kind of source:**
   - Add `src/discovery/adapters/<name>.py` with a class that subclasses `BaseAdapter`, sets `name`, and implements `fetch() -> list[RawItem]`. Fetch only through `self.ctx.fetcher`. Put facts in `fields` using the field names in `normalise.py`, say where each came from in `evidence`, and put signals in `flags` (for example `personal_mpesa`). Free text you need for detection goes in `fields["_text"]` (scrubbed, never stored).
   - Register it in `adapters/__init__.py` (`REGISTRY`).
   - Add a `[[sources]]` block to the city config with `id`, `adapter`, `source_type` (sets reliability), `licence`, `risk_tier` and `onboarded = false`.
   - Add a fixture under `tests/fixtures/` (no personal data, fictional venues) and a test.
3. **New vendor format:** add a mapper to `FORMATS` in `adapters/vendor.py` and set `format = "<name>"` in the config.
4. Set `onboarded = true` only after a person has checked the source's first 20 items.

## What is stubbed

- **Poster reader:** `StubPosterReader` reads a saved reading next to each poster. Plug a real vision model in by implementing `PosterReader.read()`.
- **Vendor import:** reads an Apify export file. There is no vendor key or account.
- **Known venues:** comes from published places in the store, plus a state file (`--state`). B01's verified places will feed this.

## Layout

```
config/cities/nairobi.toml   sources and rules for Nairobi
config/seeds/                seed pages for the JSON-LD adapter
config/optout.json           opt-out list
sql/                         Postgres tables (to merge into supabase/migrations)
src/discovery/
  adapters/                  one file per kind of source
  fetch.py                   polite, logged-out fetching
  normalise.py               Event and Place shapes
  dedupe.py                  merging and the venue registry
  scoring.py                 confidence score and rules
  freshness.py               re-check schedule and status detection
  store.py                   SQLite store, takedown, purge
  pipeline.py                one run, start to finish
  cli.py                     the discovery command
tests/fixtures/              saved feeds and pages (synthetic, no personal data)
```
