Status: finished
Model and effort I ran as: Opus 5.5, medium

**No site is `forbidden`. All three sites ship switched off.** Robots.txt and terms were read on 8 Dec 2026,
logged out, once each, with discovery's honest user agent. No listing page was read.

| Site | Verdict | Links read | Clause |
| --- | --- | --- | --- |
| KenyaBuzz (`scrape:kenyabuzz`) | not checked | https://www.kenyabuzz.com/robots.txt, https://www.kenyabuzz.com/terms-and-conditions | robots.txt is `User-agent: * Allow: /`. The terms page returns 200, but its text appears only after scripts run, so no clause could be read. |
| Nairobi Now (`scrape:nairobinow`) | allowed (feed only) | https://nairobinow.wordpress.com/robots.txt, https://wordpress.com/tos/ (redirects to automattic.com/tos/) | robots.txt allows all but admin, sign-in and sign-up paths, and asks regular crawlers to use the WordPress.com push feed. The blog has no terms of its own. The host's terms (updated 9 Nov 2026) have no clause on automated reading. |
| Myjiji (`scrape:myjiji`) | not checked | https://myjijievents.com/robots.txt, https://myjijievents.com/terms | robots.txt allows public pages and bars /api/, /checkout/, /organizer/, /profile/, /orders/ and account paths. /terms redirects to myjijiglobal.com/terms, which returned HTTP 500. |

Why each site is off:
- KenyaBuzz and Myjiji: terms not readable, and no written permission (D5) is recorded.
- Nairobi Now: Nilay has not said yes (plan/18: "ask the founder").

What I did:
- Built a new uv project, `services/scrapers/nairobi_listings`, with its own lock file and Crawlee 1.11.5 pinned. Crawlee is only the queue and run loop; every request goes through discovery's PoliteFetcher.
- Added a gate per site, readers for JSON-LD (KenyaBuzz, Myjiji) and RSS feed only (Nairobi Now), personal-data stripping, and provenance. De-duplication, takedown and purge-source come from discovery.
- Added made-up fixtures, 47 offline tests and a README.

Files changed: .handover/pdnls-build.md; services/scrapers/nairobi_listings/{pyproject.toml, uv.lock, .gitignore, README.md, config/sites.toml, src/scrape_listings/{__init__,__main__,cli,config,gate,fetching,crawl,adapters,job}.py, tests/{conftest,test_shipped_off,test_gate,test_blocks,test_crawlee_and_fetch,test_records}.py, tests/fixtures/**}
Wiring files touched: none. The adapters register into discovery's `adapters.REGISTRY` at run time, from this package. No discovery file was changed.

Tests run and result:
- `uv sync`: pass. Resolved 42 packages; uv 0.9.5 in a scratch folder, because uv is not on the server's PATH.
- `uv run pytest` (through the heavy gate): pass
  ```
  tests/test_blocks.py ..........                                          [ 21%]
  tests/test_crawlee_and_fetch.py ........                                 [ 38%]
  tests/test_gate.py ................                                      [ 72%]
  tests/test_records.py .........                                          [ 91%]
  tests/test_shipped_off.py ....                                           [100%]
  ============================= 47 passed in 18.81s ==============================
  ```
- `uv run python -m scrape_listings run --dry-run`: pass
  ```
  Nairobi listings job (DRY RUN, nothing saved)
  - kenyabuzz (scrape:kenyabuzz): STOPPED before any listing request: terms not checked and no written permission recorded (who agreed, date, where kept); switched off (enabled = false)
  - nairobinow (scrape:nairobinow): STOPPED before any listing request: switched off (enabled = false)
  - myjiji (scrape:myjiji): STOPPED before any listing request: terms not checked and no written permission recorded (who agreed, date, where kept); switched off (enabled = false)
  Records: none (no site passed the gate).
  ```
- `uv run python -m scrape_listings run --dry-run --fixtures tests/fixtures`: pass
  ```
  - kenyabuzz (scrape:kenyabuzz): read 2 pages, found 2 records
  - nairobinow (scrape:nairobinow): read 1 pages, found 2 records
  - myjiji (scrape:myjiji): read 2 pages, found 1 records
  Records: 5 raw -> 4 items, 1 merged. Publish 0, person check 4, reject or hold 0.
    [queue] Courtyard Jazz Night | Fri 15 Jan 20:00 | Kilimani Courtyard | sources: scrape:kenyabuzz, scrape:myjiji
    [queue] Open Mic Poetry Evening | Wed 20 Jan 19:00 | Kileleshwa Book Cafe | sources: scrape:nairobinow
    [queue] Sunday Food Market | Sun 17 Jan 11:00 | Westlands Green Yard | sources: scrape:kenyabuzz
    [queue] Our favourite rooftop spots this month | no date | - | sources: scrape:nairobinow
  ```
- Discovery's lock file still has no browserforge or impit (0 matches). This job's lock has them.

Database tests owed (server gate):
- A saved run on Postgres (`--database-url`) writes through discovery's LiveWriter. `public.sources` gets a row per scrape: id.
- A paused row in `public.sources` for one site stops only that site; the others still run.
- An opted-out row in `public.sources` does the same.
- `discovery purge-source --source scrape:kenyabuzz` on Postgres hides KenyaBuzz-only items. A merged item keeps its Myjiji link. The next run does not read KenyaBuzz.
- `discovery takedown` on Postgres: the item stays down after the next run.

Self-check against the brief:
- As committed, no site gets a live listing request: done. test_shipped_off uses a transport that fails the test if it is called, in dry and saved runs.
- Each gate condition alone stops a site: done. test_gate covers no_parser_site, enabled, permission (empty and half-filled), purged, paused, opted out, robots disallow, unreadable robots and a resting host. `forbidden` with enabled and a filled permission is still never opened. The other two sites run in every case.
- robots disallow, unreadable robots, 403, 429, bot check (200 and 503) and login redirect each stop the site with no retry: done (test_gate, test_blocks). A mid-run block stops the rest of that site, and a saved run remembers the host's rest.
- Crawlee has no proxy, session pool, block retry or HTTP client of its own: done. The settings and the built crawler are both checked. Every request carries PoliteFetcher's user agent, and requests to one host are at least 10 s apart on a fake clock.
- Nairobi Now is read from its feed only: done. Only robots.txt and /feed/ are requested, and a post URL is refused.
- No person's name, handle, photo, phone, email or description is stored: done. A fixture carries made-up ones, and a scan of every store table plus discovery's pii.scan finds none.
- Every record has its source id, URL, licence and fetched_at, and the same event from two sites is one item with two links: done (test_records).
- Purging one site leaves the others' records, and a takedown stays down on the next run: done (test_records, by item and by domain).
- Hand-over states the verdict per site, that all are off and why, and Status: finished: done. Committed only; the brief says this session never pushes.

Known limits:
- The start URLs (kenyabuzz.com/events, myjijievents.com/events) and the event-link pattern are guesses, because no listing page was read. Check them on the first run.
- KenyaBuzz's pages may need scripts to show their text, as its terms page did. No browser is added: a page with no JSON-LD yields nothing, and the run says so.
- `discovery purge-source` only marks a source purged once its row exists, which happens on its first saved run. Before that, use `enabled = false`.
- The robots pre-check calls PoliteFetcher's private `_robots_for`, because fetch.py has no public "read robots.txt only" method. If ps205 renames it, the gate fails closed: the site stops with an error.
- Host rests run on the wall clock, as in fetch.py, not on `--now`.
- Organiser and performer names are never kept, even organisations. Items with an organiser therefore score lower and go to a person.
- When a start page is unchanged since the last saved run, its links are not followed again. This is discovery's page memory: no fetch, no parse.

What is left or risky:
- The job is not on any schedule yet.
- What Nilay must say yes to, per site:
  - KenyaBuzz: written permission or a feed from KenyaBuzz (D5). Then fill in `[site.permission]` and set `enabled = true`. Also remove part ps206's never-read guard in discovery `sites.py`, which only Nilay can approve.
  - Myjiji: the same as KenyaBuzz.
  - Nairobi Now: a plain yes to reading its public RSS feed, then `enabled = true`.
- Nairobi Now's feed is also in `rss:organisers` (off). If both are switched on, the feed is read twice; de-duplication merges the records. Switch on only one.
- automattic.com's robots.txt was not read before its terms page was read once (wordpress.com/tos redirected there).

## Founder said
nothing
