# Nairobi listings job

One job reads three Nairobi listing sites (KenyaBuzz, Nairobi Now and Myjiji) for event facts. It uses
discovery's rules. **Every site ships switched off.** No site gets a listing request until Nilay says yes to it,
and its record in `config/sites.toml` is filled in. KenyaBuzz and Myjiji are also on discovery's never-read list
(`discovery/sites.py`), so they get no request at all, whatever this job's config says.

## Verdict per site (robots.txt and terms read 8 Dec 2026, logged out, once each, with the honest user agent)

| Site | Source id | Verdict | robots.txt | Terms | Why it is off |
| --- | --- | --- | --- | --- | --- |
| KenyaBuzz | `scrape:kenyabuzz` | not checked | `User-agent: * Allow: /` | `/terms-and-conditions` loads, but its text appears only after scripts run. No clause could be read. | No written permission, and switched off |
| Nairobi Now | `scrape:nairobinow` | allowed (feed only) | Allows everything but admin, sign-in and sign-up paths. Asks regular crawlers to use the WordPress.com push feed. | The blog has no terms page of its own. The host's terms (automattic.com/tos, 9 Nov 2026) have no clause on automated reading. | Switched off until Nilay says yes |
| Myjiji | `scrape:myjiji` | not checked | Allows public pages. Bars `/api/`, `/checkout/`, `/organizer/`, `/profile/`, `/orders/` and account paths. | `/terms` redirects to myjijiglobal.com/terms, which answered HTTP 500. No clause could be read. | No written permission, and switched off |

No site is `forbidden`. A `forbidden` site keeps its record and its gate but gets no reader, and nothing opens it.
KenyaBuzz's pages may need scripts to show events. This job adds no browser. If a start page has no schema.org
markup, the run says so and reads nothing from it.

## What it does

- **Crawlee is only the queue and run loop** (`BasicCrawler`, pinned at 1.11.5). All its settings are in
  `src/scrape_listings/crawl.py`: no proxy, no session pool, no retries, no retry on a block, one request at a
  time, memory storage, and an HTTP client that refuses every call.
- **Every request goes through discovery's `PoliteFetcher`.** It uses the honest user agent and reads robots.txt
  by RFC 9309, fetching nothing if robots.txt cannot be read. It stops at 401, 403, 429, a bot check or a login
  redirect, and honours opt-outs and takedowns. Each site gets its own fetcher with its own gap (at least 10 s),
  its own hosts and a request cap per run. The hosts, feed-only and cap rules are checked on every request that
  leaves, redirect hops and robots.txt redirects included.
- **The gate** (`gate.py`) lets a site through only when all of these hold:
  1. discovery's never-read list names neither its start URLs nor the site;
  2. `enabled = true`;
  3. the terms verdict is `allowed`, or `not checked` with a full permission record;
  4. the source is not purged, paused or opted out;
  5. robots.txt allows the start URLs.

  Any failure stops that site, with the reason in the run report, before any listing request. The other sites
  carry on. A block stops that site for the rest of the run.
- **Readers, by rules only:**
  - KenyaBuzz and Myjiji: schema.org `Event` JSON-LD on the start pages, and on event pages they link to on
    the same site.
  - Nairobi Now: its RSS feed only. Its pages are never requested.
- **What is kept:** title, start, end, venue name, address, area, coordinates, price, status and the official
  event link.
- **What is dropped before anything is stored:** organisers and performers, authors, handles, photos,
  descriptions, phones, emails, @handles and till or paybill numbers (also inside titles and addresses). A link to
  WhatsApp, a phone, a social profile or a link shortener is never kept. A site's record ids are stored as hashes,
  and page memory keeps no copy of a page or feed. A person's name written plainly inside an event title or venue
  line cannot be told apart by rules; a new source's records all go to a person first.
- **Undated posts:** a feed post with no event date goes to a person. It is never published by itself.
- **Into discovery:** records go through discovery's pipeline (cleaning, de-duplication, scoring and store). The
  same event from two sites becomes one item that keeps both source links. Every record has its source id, URL,
  licence and fetched-at time. A new source's records all go to a person first.

## How to run

The commands below run from this folder. On jenga-cloud there is no `uv` on the PATH; use a scratch `uv` binary.

```sh
uv sync
uv run pytest                                              # offline: SQLite, fake web, made-up pages
uv run python -m scrape_listings run --dry-run             # says why each site stops (as shipped: all of them)
uv run python -m scrape_listings run --dry-run --fixtures tests/fixtures   # offline, made-up pages (the two never-read sites stop)
uv run python -m scrape_listings run --site nairobinow     # a live, saved run of one site, once it is switched on
```

The store is discovery's own Postgres (`--database-url` / `DISCOVERY_DATABASE_URL`). The job shares with every other
reader the limit of one read an hour per page, the sites that rest after a refusal, and the opt-outs. **Once a site is
switched on, a run without the database does not start, and says why; a dry run too.** On a machine without the shared
database, `--db FILE` names a file of your own: the limit then holds for the runs on that file only. On Postgres, a paused or opted-out row in `public.sources`
stops that site.

The job is not on any schedule yet.

## Switch one site on

1. Nilay says yes for that site. For KenyaBuzz and Myjiji, that means written permission from the site,
   because their terms could not be read.
2. In `config/sites.toml`, fill in `[site.permission]`: who agreed (a role and an organisation, never a personal
   phone or email), the date, and where the written permission is kept.
3. Set `enabled = true`.
4. Check the start URLs on the first run. They were never opened.
5. Run `run --dry-run --site NAME` first and read the report.
6. KenyaBuzz and Myjiji are on discovery's never-read list (`discovery/sites.py`), so they stay stopped. That
   guard is changed only in discovery, with Nilay's yes.

## Kill switch and takedown (discovery's own commands, same store)

```sh
uv run discovery purge-source --source scrape:kenyabuzz --reason "site asked us to stop"   # one site, everywhere
uv run discovery takedown --url https://... --reason "organiser asked" --requested-by organiser
uv run discovery takedown --domain myjijievents.com --reason "site asked" --requested-by legal
```

- **Purge** hides that site's records. Items that also came from another site are rebuilt from the other
  site's facts. The next run does not read the purged site.
- **Purge needs one saved run first.** Before that, the store has no row for the site and the purge does not stop
  it: set `enabled = false` instead.
- **Takedown** hides the item now and adds it to the opt-out list, so it does not come back on the next run.
  A takedown by domain also stops that site at the gate.
- Handle a takedown within 24 hours.
- To pause a site without purging it, set `enabled = false`, or pause its row in `public.sources`.
