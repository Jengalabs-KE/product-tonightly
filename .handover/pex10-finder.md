# pex10 finder (seed finder)

Status: finished

Branch: `oracle/pex10-finder-mac` (from `origin/main` at 761daea). Not merged. Mac build, 3 Dec 2026.

## What it does

`discovery seed-probe` looks at each known website once and writes a proposal file. It enables nothing.

- **Input:** a path you give it. `--sites-file` reads a CSV with a `site_url`, `website`, `url` or `url_or_handle` column (the pex04 list `ops/sources/event-feeds.csv` reads as it is; all 68 rows parse), or a text file with one address per line. `--site` adds one address. No file is read from a fixed place, so it does not need the pex04 list on `main`.
- **Per site:** `/robots.txt` and the one page, once each, through the service's polite fetcher (`fetch.PoliteFetcher`: robots.txt obeyed, 5 s per host and never less on a live run, no login, a bot check stops the host). Two venues on one host share one robots.txt read.
- **Finds:** iCal, webcal, RSS and Atom links (`<link rel=alternate>`, typed anchors, `.ics`/`.rss`/`/feed` paths, `?ical=1`, `?format=ical`); schema.org Event blocks (JSON-LD and microdata, all `*Event` types and `Festival`); event sitemaps named in robots.txt or linked from the page (not fetched); business social handles as text only.
- **Refuses, before any request:** social hosts (Instagram, Facebook, fb.me, fb.com, TikTok, X, Twitter, t.co, Threads and more) and Google (every `google.<country>` name, goo.gl, g.co, g.page, sites.google.com, googleusercontent, YouTube, Blogspot, FeedBurner). This holds for a seed, for a redirect target and for a link on a page. A feed, sitemap or event link on a refused host is dropped and counted (`refused_links`); it is never written to the proposal.
- **Skips and logs:** a host whose robots.txt cannot be read (network error, 401/403/429/5xx, a web page in its place, a redirect chain that ends unreadable). Its page is never asked for and nothing from it is proposed. Also skipped: robots.txt says no, opted out, bot check, not a web page.
- **Output:** one JSON file (default `services/discovery/var/seed-proposals.json`, git-ignored). `rows` holds one row per proposed source in the columns of `event-feeds.csv` plus `approved`; every row has `switch: "off"` and `approved: false`. `sites` holds the detail per site (feeds, event blocks, sitemaps, handles, robots state, skip reason). `enabled_sources` is always empty.
- No model call, no key, no database. The module imports only the standard library and the service's `fetch`, `robots`, `optout` and JSON-LD parser (a test checks this).

## Files changed

- `services/discovery/src/discovery/seedprobe.py` (new)
- `services/discovery/src/discovery/cli.py` (one command: `seed-probe`)
- `services/discovery/tests/test_seedprobe.py` (new), `services/discovery/tests/test_cli.py` (3 tests added)
- `services/discovery/tests/fixtures/seedprobe/` (new: 20 saved pages, `web/index.json`, `expected.json`, `seed-list.csv`; made-up places on `.example` hosts)
- `services/discovery/README.md` (one row in the command table)
- `.handover/pex10-finder.md`

`fetch.py` is not changed. `ops/sources`, migrations and other services are not touched.

## Tests

Run from `services/discovery` (virtualenv inside the worktree, Python 3.13, with pytest, tzdata and trafilatura 2.4.0 only):

```
PYTHONPATH=src .venv/bin/pytest tests/test_seedprobe.py tests/test_cli.py
```

Result: **48 passed, 0 failed** (41 in `test_seedprobe.py`, 7 in `test_cli.py`). Offline: the suite's network guard is on, pages come from fixtures.

Not run: the full suite, database tests, Docker, any live probe, CI. Lint and type check: the service has no ruff or mypy set up, and neither is installed; both files compile (`py_compile`).

## Self-check against the row's "Done when"

| Row says | Result |
| --- | --- |
| On 12 saved sites it finds every planted feed and markup | Yes: `test_finder_lists_every_planted_seed_on_12_saved_home_pages` checks feeds, events, sitemaps and handles on 12 sites against `expected.json` |
| A host with unreadable robots.txt is skipped | Yes: 500, 403, a web page in its place, a network error and a redirect to a host with a 503 robots.txt; the page is never asked for |
| Social hosts are refused | Yes: as seeds (no request at all), as redirect targets and as links; Google hosts the same way |
| No model call | Yes: import check plus a run with an empty environment |
| Writes a proposal file; never enables a source | Yes: one file; every row `switch: off`, `approved: false`; the seed list is unchanged byte for byte |
| One command in `cli.py` | Yes: `seed-probe` |

## Known limits

- It reads the one page given for each site. A feed that is only linked from an inner "events" page is not found; no second page is read by design.
- Microdata events are counted by type only (no name or date). JSON-LD events carry name, date and link.
- A sitemap is proposed only when its address looks like an events sitemap (`event`, `calendar`, `whats-on`, `agenda`, `gigs`, `shows`). A plain `sitemap.xml` is not proposed, and no sitemap is opened.
- Feeds are not opened, so a proposed RSS feed may be site news with no events. The approver, or pex11, must check.
- Many venues publish their calendar as a public Google Calendar file, and some feeds sit on FeedBurner. These are dropped under the never-Google rule and only counted. If Nilay wants them, that is a decision, not a code fix.
- A robots.txt that redirects to a different path, or to a host name in mixed case, is treated as unreadable (safe side).
- The finder puts its refuse list and its robots.txt memory on the fetcher's transport for the length of a run and takes it off after. `fetch.py` itself still does not refuse Google hosts for other callers.
- The proposal is JSON. pex11 (`seedapply.py`) has to read `rows` where `approved` is true; how a person marks a row approved is pex11's to settle.
- Never run against the live web. The first live run belongs on the server (pex11 or pex62).
- Leftover work from the stopped run in `~/Work/scratch/2026-12-03-mac-api-lane/wt/pex10-build-mac` is untouched and can be removed.
