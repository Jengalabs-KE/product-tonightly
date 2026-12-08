Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium

**Verdict: robots.txt allows Meetup's event pages; the terms are NOT CHECKED (the terms page sent us to a 403 bot check). The job is built in full and ships switched off: as committed it makes no request to Meetup, not even robots.txt.**

Permission check (8 Dec 2026, logged out, honest user agent `PlansyDiscoveryBot/0.2`, once each, no retry):
- robots.txt, https://www.meetup.com/robots.txt: 200. `User-agent: *` disallows `/files/`, `/fb/`, `/preview/`, `/n/*`, the calendar, events, rsvps and newest feeds (atom, rss, xml), `/api`, `/meetup_api`, `/mu_api`, `/gql*`, `/intl/*`, `/_next/data/*` and search filters (`?location=`, `?keywords=` and others); `GPTBot` gets `Disallow: /`. Event pages `/<group>/events/<number>/` are allowed. Verdict: allowed.
- Terms, https://www.meetup.com/terms/: 308 to https://help.meetup.com/hc/en-us/articles/360027447252, which answered 403 with "Just a moment... Enable JavaScript and cookies to continue" (a bot check). I followed that one redirect once, because it is where the terms live; I did not retry. Verdict: not checked.
- Why it is off: discovery's `sites.py` still lists Meetup as "never read" (untouched), `enabled = false`, and the permission record is empty. Each of these alone stops it.

What I did: I built the uv project `services/scrapers/meetup` (Crawlee 1.11.5 pinned, its own lock file). It runs Crawlee's BasicCrawler only as the queue and run loop, and sends every request through discovery's PoliteFetcher. It has a five-condition gate, a parser that keeps venue facts only (reusing discovery's JSON-LD reader), provenance on every record, and takedown and kill through discovery's own commands. I also wrote made-up fixtures, 61 offline tests and a README.

Files changed:
- .handover/pdmtp-build.md
- services/scrapers/meetup/{.gitignore, README.md, pyproject.toml, uv.lock, config/meetup.toml}
- services/scrapers/meetup/src/scrape_meetup/{__init__, __main__, config, gate, crawl, adapter, job}.py
- services/scrapers/meetup/tests/{conftest, test_gate, test_web, test_crawlee, test_records}.py
- services/scrapers/meetup/tests/fixtures/pages/{index.json, group-events.html, event-westlands.html, event-online.html, event-mombasa.html, event-kilimani.html}

Wiring files touched: none. The adapter registers itself in `discovery.adapters.REGISTRY` from this package at run time. No file under services/discovery changed.

Tests run and result:
- `uv sync` (uv 0.9.5, Python 3.12.3): 42 packages, including crawlee==1.11.5 and impit 0.15.4, in this job's own venv and lock file. discovery's uv.lock is unchanged.
- `uv run pytest` (through the heavy gate): pass
  ```
  heavy: got slot 1 after 463 s
  .............................................................            [100%]
  61 passed in 3.93s
  ```
- `uv run python -m scrape_meetup run --dry-run`: stops and says why
  ```
  Meetup job (live, dry run)
  STOPPED before any event-page request:
    - https://www.meetup.com/: discovery's site list says meetup is never read (terms could not be read logged out; the API needs a paid plan: organisers' own feeds instead)
    - the job is switched off (enabled = false in config/meetup.toml)
    - Meetup's terms are 'not checked' and the permission record (who, date, where) is empty
  robots.txt read: no; event-page requests: 0
  ```
- `uv run python -m scrape_meetup run --dry-run --fixtures tests/fixtures`:
  ```
  Meetup job (fixtures, dry run)
  Live gate is closed (fixtures mode reads no network):
    - (the same three reasons)
  page requests: 5 (4 event pages) from fixtures, no network
  events found: 2; publish 0, queue 2, reject 0
    not kept: Online Talk: sensors on a budget: online event (not kept)
    not kept: Coast Meetup: kites on the beach: outside Nairobi (not kept)
  pages showing a number of people going: 1 (not kept: no field holds it)
    queue   0.55  Sat 19 Jun 14:00 Saturday Book Swap @ Example Reading Room
    queue   0.51  Sat 12 Jun 18:30 Maker Night: build a weather station @ Example Hub Westlands
  ```
- On the server, `uv` is not on the PATH. I used the uv binary at ~/Work/scratch/2026-12-08-pdnls-uv2/bin/uv.

Database tests owed (server gate):
- A stored run against Postgres (`DISCOVERY_DATABASE_URL`): `scrape:meetup` rows written to discovery_items and discovery_item_sources, with source, url, licence and fetched_at.
- `discovery purge-source --source scrape:meetup` on Postgres: items hidden, and the next run's gate refuses.
- `discovery takedown --url <event page>` on Postgres: the item is hidden and does not come back on the next run.
- A paused `scrape:meetup` row in `public.sources` (read through `LiveWriter.load_controls().stopped()`) stops the job before any request.
- Opt-outs and host rests read from Postgres (`discovery_optouts`, `discovery_host_blocks`) stop the gate.

Self-check against the brief:
- As committed, no live event-page request: done. `test_committed_job_makes_no_request_at_all` passes a transport that fails the test if it is called. robots.txt is not read either.
- Each gate condition alone stops it, and forbidden cannot be overridden: done. `test_gate.py` has one case each for the site list, the switch, unchecked terms without permission, forbidden plus enabled plus permission, purged, paused, opted out (domain, URL and a store takedown), resting host and robots. Positive controls show it reads when all conditions hold.
- robots disallow, unreadable robots, 403, 429, bot check and login redirect each stop the run with no retry: done, in `test_web.py`. Unreadable robots covers 500, 401, 403, network error, bot check and login redirect. A robots 429 rests the host. A page answering 401, 403, 429, bot check, captcha 503, login redirect or a login final URL is asked once, and the next page is never asked. The rest is stored, so the next run's gate stops.
- Crawlee runs with no proxy, no session pool, no block retry and no HTTP client of its own, and every request goes through PoliteFetcher at least the set gap apart: done, in `test_crawlee.py`. That file checks the settings and the built crawler's attributes, and that the refusing HTTP client raises. With a fake clock, requests are at least 12 s apart when the gap is 12 s. It also checks the request cap and the honest user agent with no cookies. The config refuses a gap under 10 s.
- No organiser, attendee or other person's name, handle, photo, phone, email or description is stored: done. The Westlands fixture carries made-up ones. `test_no_person_is_stored` scans every table, and discovery's `pii.scan` comes back clean.
- Every record has source `scrape:meetup`, url, licence and fetched_at: done (`test_every_record_has_provenance`).
- Purge and takedown remove or hide the records, and nothing comes back on the next run: done, in the purge and takedown tests and in `test_discovery_commands_work_on_the_jobs_store`, which runs discovery's own `takedown` and `purge-source` commands.
- The hand-over states the verdict, that the job is off and why, and says finished: done (this file, committed; this session commits and does not push).

Known limits:
- The robots step in the gate reads two private parts of PoliteFetcher (`_robots_for` and `_blocked_hosts`), because fetch.py has no public robots check. If ps205 renames them, the gate fails with an error. It does not fail open.
- Meetup's own event title or venue name could still contain a person's name (for example "Talk by ..."). The organiser, performer, attendee and description fields are never taken.
- discovery's page-change memory (pages.py) is not used. Each run reads every listed page again, up to `max_requests` (30; hard ceiling 100).
- On Postgres, the job stores into the discovery tables but does not call `LiveWriter.sync`, so nothing is published to the app's tables until discovery's own tick or writer runs. This is untested on Postgres (database tests owed).
- `discovery purge-source` only marks the source once the `scrape:meetup` row exists, which happens after the first stored run. Until then, `enabled = false` is the switch.
- The page list in the config is empty. No real Meetup page was read beyond robots.txt and the terms redirect, so there are no real group or event URLs yet.
- A run is cut short only by a pushback, robots or the cap. A 404 page is skipped and the run goes on.

What is left or risky:
- The job is not on any schedule yet.
- Switching on needs Nilay's yes and a change in `services/discovery/src/discovery/sites.py` (owned by ps206). The exact diff is in the README. Change Meetup's `Site(...)` entry from `False` to `True`, with new robots and terms notes and no `why_not`. Side effects: `PARSER_SITES` then includes `meetup`, so a `ticketing` source naming it would pass the config check (ticketing.py has no Meetup rules), and any discovery source's fetcher could then open meetup.com links.
- If Meetup's terms are later read and forbid scraping, set `verdict = "forbidden"`. The gate then never opens, whatever else changes.
- Crawlee brings in impit and browserforge, but only into this job's own venv and lock file. They are installed but never used: Crawlee's HTTP client is replaced by one that refuses every request.

## Founder said
nothing
