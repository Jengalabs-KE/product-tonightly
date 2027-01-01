# Venue sites: hours, menus and prices (source `venue_site`)

Plan/19 rows 2.5 and 2.14(a), DECISIONS 46, repo rule 1. A job that reads opening hours, menus and
prices from venues' own websites, only where the site has been cleared one by one, and loads them as
facts with provenance for places we already know. Run by hand unless `venuecrawl` is named in `JOBS_SOURCES_ON` (infra/jobs/jobs.env); it is off by default.

```bash
cd services/venue-crawl
uv sync
uv run venue-crawl run --dry-run --fixtures tests/fixtures --sites tests/fixtures/sites.toml   # made-up pages
uv run venue-crawl run --dry-run                       # the real list, no facts written (reads the web: cleared pages only); needs DATABASE_URL
uv run venue-crawl run                                 # the weekly run; needs DATABASE_URL
uv run venue-crawl takedown --host www.example.co.ke   # one site: never fetched again, its data removed
uv run venue-crawl takedown --all                      # the whole source
uv run pytest -q && uvx ruff check .
```

Exit codes: 0 done (or the source is off), 2 usage (no database), 3 the site list is broken, the opt-outs or the
shared limit could not be read, or the database refused the source mid-run.

**Without the database it does not start**, and says why. The limit of one read an hour per page, the hosts that rest
after a refusal, and the opt-outs live there, shared with the nightly run and Tilly. A dry run needs it too: it writes no
facts, but it leaves its marks of what was read and which host refused. The login in `DATABASE_URL` must be allowed to
take the role `tonightly_discovery`, as the discovery jobs do. A page that another job read within the hour is reported as
`read_recently` and left for the next run. Only `--fixtures` runs without a database.

## How a page is read

1. **The site list** (`config/sites.toml`). Same shape as the discovery reader's clearance list (ps205)
   plus `[[site.page]]` entries (url, kind `hours` | `menu` | `prices`, venue). A page is read only when its
   exact host is a site with `cleared = "yes"`, its path is under `allowed_paths` and under no
   `blocked_paths`, and it is listed as a page. `www.`, a subdomain or a look-alike is a different host. A
   missing or broken list (one bad entry is enough) clears nothing. Filled only from
   `knowledge/research/2026-12-explore-source-facts.md` table B: today one site is cleared (Westgate, open
   pages only) and it has no hours, menu or price page listed, so a run reads nothing.
2. **The fetch** goes through discovery's `PoliteFetcher` (honest user agent, 5 s per-host gap, RFC 9309
   robots.txt with nothing fetched if it cannot be read, a stop for the host at 401, 403, 429, a bot check
   or a login redirect, no private addresses, opt-outs). Every request, redirect hop and robots.txt is
   checked against the site list first (`fetching.gated`), so a cleared page that redirects to an uncleared
   host or path is not followed. Weekly and change-checked: ETag / Last-Modified and a hash per page; an
   unchanged page is not read again.
3. **The text**: Crawl4AI 0.9.6 turns the HTML our fetcher got into clean Markdown (its lxml scraping
   strategy and Markdown generator only). It makes no request: no crawler, browser, model, proxy or
   telemetry code is called, and the tests run it with sockets disabled.
4. **The facts**, by rules, schema.org first (`facts.py`): opening hours (`openingHoursSpecification`,
   `openingHours`, then hour lines on an hours page), the menu link, menu items (name, section, price,
   currency) from schema.org `Menu` or from table rows on a menu or prices page, and a price band from a
   plain `$` to `$$$$` `priceRange`. A price without a currency, a range, a "from" or "market price" is left
   out and counted. Prices in minor units. No descriptions, photos, staff names, reviews, phones or emails.
5. **The load** (`load.py`): only a place whose website host and name match the page; no new places;
   several matches go to a person (a `venue_change` candidate and a `mid_confidence` queue item). Removed
   places and places under a takedown hold are never updated. Hours and price band go in as
   `place_field_values` with licence class `public_page`, so a venue's own claim and our checks, which rank
   higher, always win. A menu is written only when the page gave at least one certain item, never over a
   menu the venue uploaded or confirmed. An empty or broken read writes nothing, so the last good menu and
   hours stay.
6. **Provenance** on every record: a `place_sources` row per page (source `venue_site`, the page URL, the
   licence text, the credit "venue name (site link)", fetch time, extract version, page hash, kind and the
   licence class); menus keep the page hash.

## Switches and takedown

- **Whole source:** the `venue_site` row in `public.sources` (migration
  `20261212370000_pdven_venue_site_source.sql`) starts **paused**. Paused or opted out: the run makes no
  request and writes nothing; the database also refuses new rows (55000) and the run stops.
- **Per site:** `cleared` in the site list, and the opt-outs. Before every run that has a database
  (`DATABASE_URL` or `--database-url`), the job reads the domain, URL and venue opt-outs from
  `public.discovery_optouts` and `public.source_optouts` (what the admin console's takedown writes) into the
  fetcher's list, on top of the local `data/optout.json`. If they cannot be read, the run stops (exit 3)
  with no request and no write. A dry run on fixtures with no database uses the local file only. URL
  opt-outs match without regard to capital letters (the console stores them in lower case), for the page
  and for every redirect hop.
- **Takedown of one site:** `venue-crawl takedown --host <host>` records the opt-out in the database
  (`private.admin_add_optout`, so every checkout and a rebuilt server see it) and in the local file, drops
  its page memory, then removes its menus, field values and provenance rows and recomputes the places'
  winning values. **Whole source:** `venue-crawl takedown --all` runs the shared `private.purge_source` (it
  pauses the source and keeps a purge record), removes every `venue_site` menu and clears the page memory,
  so a later restart reads every page again. Both are one command, so a request is met well inside 24 hours.
- **Page memory:** a page's hash is kept only when its load said `written` or `unchanged`. After
  `no_match`, `review`, `empty`, `venue_menu_kept`, `taken_down`, `hours_held` or an error, the page is
  loaded again next run (a place whose website is added later, a chain a person resolves).
- **Hours:** the hours stored from `venue_site` are replaced only by an `hours` page, and never by a page
  that covers fewer days; that case goes to a person's review (`venue_site_hours`). Hours lines are read
  day group by day group ("Mon-Thu 10am-10pm, Sun closed"); a line that does not read cleanly is left out.
  Two-letter days (Mo, Tu) are read only in schema.org `openingHours` strings. A range of bare hours
  ("Sat 10-4", "Sun 1-6") is left out: it is read only when the end is later than the start on the same day and
  the line is 24-hour style ("9-17"); an overnight stretch is read only for "18:00-02:00" or "6pm-2am".
- **Hours review:** the item carries `place_id`. Publishing it in the admin console
  (`20261212380000_pdven_hours_publish.sql`) writes the new hours as the `venue_site` value and recomputes
  the place; a removed or taken-down place is refused. Rejecting it keeps the old hours, and the same hours
  from the same page are not queued again; different hours are.

## Clearing a site

Read its robots.txt and terms logged out; write what you read in `config/sites.toml` with the date and
where; set `cleared = "yes"` only when both allow reading facts and links; add the hours, menu or price
pages as `[[site.page]]` entries; keep `allowed_paths` to the folders those pages are in. "Ask the founder"
is a no until Nilay says yes for that site.

## Repo rule 1: what is not installed

Crawl4AI lists `patchright` and `playwright-stealth` (stealth browser tools) and a model client as hard
dependencies but imports them only in modes this job never uses. `pyproject.toml` overrides all three with
an impossible marker and limits resolution to CPython on Linux and macOS, so none is in `uv.lock`;
`tests/test_lockfile.py` checks that, and that `browserforge`, `impit`, `curl-cffi` and `camoufox` are absent.
`tiktoken` (an open tokenizer) is added because Crawl4AI imports it at load time. Plain `playwright` is
installed as a library because Crawl4AI imports it, but no browser is downloaded or started.

## Credit (Crawl4AI's licence)

Crawl4AI is Apache-2.0 with an added attribution requirement. The command prints it in its help output.
For the app, the About or Credits screen must show:

> This product includes software developed by UncleCode (https://x.com/unclecode) as part of the Crawl4AI
> project (https://github.com/unclecode/crawl4ai).

## Data folder

`data/` (or `$VENUE_CRAWL_DATA`): `page-memory.json` (ETag, Last-Modified, hash per URL; no page text),
`optout.json`, and Crawl4AI's empty cache folders (`CRAWL4_AI_BASE_DIRECTORY` is pointed here, not at the
home folder).
