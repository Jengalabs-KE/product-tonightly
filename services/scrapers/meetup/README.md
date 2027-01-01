# Meetup event job (`scrape:meetup`)

Reads public Meetup event pages for Nairobi and adds the events to the discovery pipeline.
**It ships switched off, and as committed it makes no request to Meetup at all.**

## Verdict (8 Dec 2026)

Checked once each, logged out, with discovery's honest user agent (`PlansyDiscoveryBot/0.2`). No retry.

| What | Verdict | Link | What it said |
|---|---|---|---|
| robots.txt | allows event pages | https://www.meetup.com/robots.txt | `User-agent: *` disallows `/files/`, `/fb/`, `/preview/`, `/n/*`, the calendar, events, RSVP and newest feeds (atom, rss, xml), the APIs and search filters (`?location=`, `?keywords=` and others). `/<group>/events/<number>/` is allowed. GPTBot is barred. |
| Terms of service | **not checked** | https://www.meetup.com/terms/ | Answered 308 to `help.meetup.com/hc/en-us/articles/360027447252`, which answered 403 with a bot check ("Just a moment... Enable JavaScript and cookies to continue"). We do not get round bot checks, so the terms could not be read. |

Overall: **not checked**. The job is built in full but stays off. The record is in `config/meetup.toml` (`[terms]`).

## Why it is off: the gate

A live request happens only when all five hold (`src/scrape_meetup/gate.py`):

1. discovery's site list opens Meetup for this job alone (the Meetup entry names `job = "scrape:meetup"`; `sites.no_parser_site(url, job)` is None only for that job). **Today the entry names no job.**
2. `enabled = true` in `config/meetup.toml`. **Today it is false.**
3. Terms verdict `allowed`, or `not checked` with a filled `[permission]` record (who, date, where). **Today it is empty.**
   A `forbidden` verdict is never opened, whatever `enabled` or the permission record say.
4. The source is not purged (a `purge-source` takedown record counts even before the first stored run), paused or opted out, meetup.com is not on the opt-out list, and the host is not resting after a pushback.
5. robots.txt, read through discovery's `PoliteFetcher`, allows every listed page.

Conditions 1 to 4 need no network. Any failure stops the run with every reason printed and no event-page request.

## How it works

- Crawlee for Python (1.11.5, Apache-2.0) is only the queue and run loop (`BasicCrawler`). `crawl.crawlee_settings()` is the one place that sets it up: no proxy, no session pool, no block retries, no retries, its own robots check off, one request at a time, memory storage. Its HTTP client is replaced by one that refuses every request.
- Every request goes through discovery's `PoliteFetcher`: honest user agent, no cookies, RFC 9309 robots.txt (nothing is fetched if it cannot be read), `gap_seconds` between requests (at least 10; robots.txt `Crawl-delay` wins if longer). A 401, 403, 429, bot check or login redirect stops the whole run, and the host then rests for 24 hours.
- Pages: an event page (`/<group>/events/<number>/`) is parsed. A group's own event list (`/<group>/events/`) adds its event-page links to the queue. Nothing else is read. `max_requests` caps a run (hard ceiling 100).
- Parser: schema.org `Event` JSON-LD, read by discovery's own `adapters/jsonld.py` reader. Kept: title, start, end, venue name, address, area, coordinates, price, status and the event's own link. Dropped: organiser, host, attendee and speaker names, handles, photos and the description. A number of people going is not kept (no existing field holds it); the run report counts the pages that showed one. Online events and events not shown to be in Nairobi are not kept.
- Every record carries source `scrape:meetup`, its page URL, the licence class `public-page-facts` and `fetched_at`.
- Crawlee brings in `browserforge` and `impit`, so this job has its own `uv.lock`; discovery's lock file stays free of them.

## Run

```sh
cd services/scrapers/meetup
uv sync
uv run pytest                                                         # offline: SQLite, fake web
uv run python -m scrape_meetup run --dry-run                          # live gate check: stops today and says why
uv run python -m scrape_meetup run --dry-run --fixtures tests/fixtures # offline, made-up pages, no network
```

The job shares with every other reader the limit of one read an hour per page, the sites that rest after a refusal, and
the opt-outs. Once its gate is open, a run without the database does not start, and says why; a dry run too.

Options: `--db PATH` (a file of your own, on a machine without the shared database; the limit then holds for that file only),
`--database-url` (or `DISCOVERY_DATABASE_URL`: the real database; a paused `scrape:meetup` row in `public.sources` stops the job),
`--optout PATH`, `--config PATH`, `--now ISO`. Without `--dry-run` the run stores what it finds.

The job is not on any schedule yet.

## Switch on (only after Nilay's yes)

All three, in this order:

1. **discovery's site list** (`services/discovery/src/discovery/sites.py`, owned by another part). Add `job="scrape:meetup"` to the Meetup entry, with new robots and terms notes. `parser` stays `False`:

   ```diff
        Site("meetup", ("meetup.com",), False,
   -         robots="allows most pages; disallows its feeds",
   -         terms="not readable logged out on 2 Dec 2026 (terms page gave 403)",
   +         robots="allows event pages; disallows feeds, APIs and search filters (read 8 Dec 2026)",
   +         terms="not readable logged out on 8 Dec 2026 (bot check, 403); reading public event pages agreed by "
   +               "Nilay on <date>, kept in <where>",
            why_not="terms could not be read logged out; the API needs a paid plan: organisers' own feeds instead",
   +         job="scrape:meetup"),
   ```

   Side effects: none for other sources. Meetup stays on the "never read" list for every discovery source (link check, seed lists, JSON-LD sources, a `ticketing` source naming `meetup`). Only a fetcher built with `job="scrape:meetup"` (this job's) and `check_source(..., job="scrape:meetup")` (this job's gate) pass. A discovery source whose id is `scrape:meetup` opens nothing. `purge-source` and `enabled = false` still stop the job.
2. **`config/meetup.toml`**: fill `[permission]` (who agreed, the date, where the record is kept), or set `verdict = "allowed"` if the terms are later read and allow it; list the pages under `[crawl] pages`; set `enabled = true`.
3. Run `uv run python -m scrape_meetup run --dry-run` and read the report before the first stored run.

## Kill and take down

Both use discovery's own commands on the same store (`--db` or `DISCOVERY_DATABASE_URL`):

```sh
# Kill switch: hide everything from this source; the job's gate then refuses to run (also before the first run)
discovery purge-source --source scrape:meetup --reason "why"
# One event, within 24 hours of the request; it is not read or shown again
discovery takedown --url https://www.meetup.com/<group>/events/<number>/ --reason "why" --requested-by organiser
# A whole group: hides its stored events at once, and the job never reads the group again
discovery takedown --url https://www.meetup.com/<group>/ --reason "why" --requested-by organiser
# An organiser (a company or club named on the page): stops new events from it
discovery takedown --organiser "<name>" --reason "why" --requested-by organiser
# All of Meetup; the gate then refuses to run
discovery takedown --domain meetup.com --reason "why" --requested-by legal
```

- `--url` matches a link equal to the target or under it, on a path-segment boundary: `/group-a` hides `/group-a/events/1` but not `/group-ab/events/1`.
- `--organiser` stops new events of that organiser at once. The job stores no organiser name, so it cannot find a stored event by it: the stored event is hidden when the job next reads that page (not on a dry run; the link is matched in Python, so it works on SQLite and Postgres, and a trailing slash or letter case does not matter). To hide it sooner, take down the group URL or the event URL.
- The job never stores, logs or prints an organiser's name. Only the opt-out list and the takedown record hold the target, by design.
- A takedown that covers a page listed in `[crawl] pages` stops the whole run (the gate refuses) until the page is removed from the config.
- Quicker still: set `enabled = false`. On the real database, pausing the `scrape:meetup` row in `public.sources` also stops it.
- `purge-source` writes a takedown record even when the job has stored nothing yet, and the gate reads that record, so it works before the first run too.

## Known limits

- Takedown URLs are case-sensitive in the path (review finding 8): give the URL exactly as Meetup writes it.
