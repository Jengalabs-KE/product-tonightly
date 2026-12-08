# Review: pdmtp (Meetup event job), round 1

Reviewed: `oracle/pdmtp` at 691feb4e against `main` (three-dot diff, merge base 9c124f40). Code in
`services/scrapers/meetup/`. Fresh reviewer; report only, nothing fixed.

Round: 1
Findings: 11
Blockers: 0
Majors: 3
1. [major] services/scrapers/meetup/README.md:66 The switch-on plan flips Meetup to `parser=True` in discovery's `sites.py`. That takes meetup.com off the "never read" list for every discovery source, not only this job: the link check, seed lists, JSON-LD sources and a `ticketing` source naming `meetup` could then fetch meetup.com with discovery's default 5 s gap, with no `enabled`, terms or permission check, and `purge-source scrape:meetup` or `enabled = false` would not stop them. The gate and kill switch this job promises would hold only for this job. Fix: keep Meetup on the no-parser list for everyone else and open it for this job alone (for example a per-site `job = "scrape:meetup"` field, or a per-fetcher allowance the job's own PoliteFetcher carries); write that as the switch-on step instead of the `True` flip.
2. [major] services/scrapers/meetup/src/scrape_meetup/gate.py:74 The kill switch does nothing before the first stored run. `discovery purge-source --source scrape:meetup` prints "Purged scrape:meetup", but it only updates a `discovery_sources` row that does not exist yet, so `purged_sources()` stays empty and the next run reads and stores (probe A: gate open, two items stored after the purge). The README notes this, but the command reports success and the README's kill-switch line says "the job's gate then refuses to run". Fix: in `stop_reasons`, also treat a `discovery_takedowns` row with `target_kind = 'source'` and `target = 'scrape:meetup'` as purged (or have the job insert its source row with `opted_out` honoured), and add a test that purges on an empty store and then runs.
3. [major] services/scrapers/meetup/src/scrape_meetup/adapter.py:98 Taking down an organiser does not work for Meetup records. `_facts_only` drops `organiser` before `BaseAdapter.collect()` checks the opt-out list, so organiser opt-outs never match, and `discovery takedown --organiser "<group>"` hides 0 items (probe C). The other obvious route, `takedown --url <group page>`, blocks future fetches but hides nothing already stored, because discovery matches stored items by exact URL (probe B2). So when a group asks for its events to be removed, both obvious commands leave them visible; only one takedown per event URL works. Fix: in `parse_page`, check `ctx.optout.organiser_blocked()` on the raw organiser (Organization only) and `url_blocked()` on the group prefix before dropping the field. Document the group-wide takedown route in the README, and test it.
4. [minor] services/scrapers/meetup/src/scrape_meetup/crawl.py:152 An event page that redirects to another host is followed (with that host's robots.txt read), and its content is stored as a `scrape:meetup` record under the Meetup URL (probe D: content served by `evil.example` became a queued event). The provenance is then wrong, and the job reads a non-Meetup site with no gate. Fix: after `getter.get`, refuse a response whose `final_url` is not on meetup.com (stop or skip), and test it.
5. [minor] services/scrapers/meetup/src/scrape_meetup/gate.py:109 A 401, 403 or 429 on robots.txt stops the run, but no host rest is stored (`store.host_blocks` stays empty after a robots 429), so every scheduled run asks robots.txt again. The hand-over says "A robots 429 rests the host"; that holds only within the run. Fix: on a robots pushback in `robots_gate`, call `store.block_host` (or pass `on_block`) with the 24-hour rest, and test that the next run sends nothing.
6. [minor] services/scrapers/meetup/src/scrape_meetup/config.py:82 `pages` accepts any `*.meetup.com` host (probe F: `https://api.meetup.com/x/events/1/` and `https://secure.meetup.com/login/` load). The gate reads only www.meetup.com's robots.txt and checks only that host's rest, and an `api.` path matching `/<x>/events/<n>/` would be fetched as an event page, against the config's own "never a search, feed or API URL". Fix: accept only `www.meetup.com` (and bare `meetup.com`).
7. [minor] services/scrapers/meetup/src/scrape_meetup/config.py:45 The permission record opens a site whose terms nobody has read, and it accepts any non-empty text (`who = "x"`, `date = "x"`, `where = "x"` opens condition 3). That matches the build brief and Nilay's 8 Dec decision, but a one-line config edit can open it. Fix: require a real date, and name Nilay or a link to his written yes in `where`, and print the record in the run report.
8. [minor] services/scrapers/meetup/src/scrape_meetup/adapter.py:99 A takedown by URL matches query string, trailing slash and scheme variants (probe B: hidden), but not a different letter case in the group part of the path (`/Nairobi-Example-Makers/...` hid 0 items). Fix: lower-case the path of every Meetup URL the job queues and stores, or match takedowns case-blind for this host.
9. [minor] services/scrapers/meetup/src/scrape_meetup/__main__.py:48 Fixtures mode with `--db <real store>` and no `--dry-run` writes made-up fixture events into that store as `scrape:meetup` records, and fixtures mode ignores `--optout` (it loads `<fixtures>/optout.json`). Fix: refuse `--db` in fixtures mode unless `--dry-run`, or always use an in-memory store there.
10. [minor] services/scrapers/meetup/src/scrape_meetup/adapter.py:98 Kept free-text fields can still carry a person: a title such as "Talk by <name>", a venue name or street address that is someone's home, or a group slug in the event link. This is listed as a known limit, but nothing checks for it. Fix: drop the address when the location is not a `Place`, and send items whose title or venue name looks like a person (discovery's `privacy` helpers) to the review queue.
11. [low] services/scrapers/meetup/pyproject.toml:8 The comment, README and hand-over say Crawlee pulls in `browserforge`. It is not in `uv.lock` (only `impit` is). Fix the wording.
Tests: pass
Verdict: fix needed

## Round 1 earned (decision 144 (6))

Earned. The build brief had a "Done when" with a test per edge case. The builder pasted the output of `uv sync`,
`uv run pytest` (61 passed) and both dry runs. Self-check and known limits are in `.handover/pdmtp-build.md`.

## The build's "Done when", checked

- No live event-page request as committed: holds. The dry run stops on three reasons, and robots.txt is not read either
  (my run below; `test_committed_job_makes_no_request_at_all`).
- Each gate condition alone stops it, and `forbidden` cannot be overridden: holds in the tests. Exception: the purge
  condition fails before the first stored run (finding 2).
- robots disallow, unreadable robots, 403, 429, bot check and login redirect each stop with no retry: holds
  (`test_web.py`). A robots pushback is not remembered across runs (finding 5).
- Crawlee settings and gap hold: holds. Every request goes through PoliteFetcher. Crawlee's HTTP client refuses, there
  is no proxy, no session pool and no retries, and concurrency is 1. I also checked two things myself. Crawlee's
  public-suffix download (`impit.get`) is reached only by a `same-domain` enqueue strategy, which this job never uses
  (the default is `all`). And no `storage/` folder appears after a fixtures run.
- No person's name, handle, photo, phone, email or description is stored: holds for the structured fields
  (organiser, performer, attendee, image and description are dropped). Free text can still carry one (finding 10).
- Every record has source, url, licence and fetched_at: holds. A record built from an off-host redirect carries the
  wrong URL (finding 4).
- Purged or taken-down things do not come back: holds for an item, a URL and a domain. Fails for a purge before the
  first stored run (finding 2) and for an organiser or a whole group (finding 3).
- Hand-over states the verdicts: holds (robots allowed; terms not checked; job off).

## DECISIONS #46 and rule 1: one verdict each

- Public pages only: pass. Logged out, no cookies, honest user agent. An off-host redirect is followed (finding 4).
- robots.txt and terms: pass. robots.txt is read through PoliteFetcher (RFC 9309) and fails closed. The terms are
  `not checked`. The builder's terms request (one GET, one 308 hop to help.meetup.com, a 403 bot check, then stop)
  stayed within "once each, no retry": following a redirect is not a retry, and the bot check was not worked round.
  Note that `not checked` plus a filled permission record would allow reading a site whose terms nobody has read
  (finding 7).
- No logins: pass. A login redirect stops the run, and no account or key is used.
- No CAPTCHA or bot-block workarounds: pass. A bot check, 401, 403 or 429 stops the run, and Crawlee's
  `retry_on_blocked` is off.
- No proxies: pass. Crawlee has `proxy_configuration=None`, and discovery's urllib opener has no proxy handler, so
  not even an environment proxy is used.
- Slow rates with back-off: pass with a gap. Gap at least 10 s (15 s set), Crawl-delay honoured, concurrency 1,
  cap 30 (ceiling 100), 24-hour rest after a page pushback. A robots pushback rest is not stored (finding 5).
- Source tag: pass (`scrape:meetup`).
- Provenance: pass. Source, url, licence and fetched_at are on every record (finding 4 is the exception).
- Kill switch: partial. `enabled = false`, a pause, a domain opt-out and `purge-source` after a stored run all work.
  `purge-source` before the first stored run does nothing (finding 2). After the README's `sites.py` change, the
  kill switch would not stop other sources reading Meetup (finding 1).
- Takedown: partial. Item, event URL (query and trailing-slash variants) and domain work. Organiser and whole-group
  takedowns do not (finding 3), and neither do path-case variants (finding 8).
- No people's names or handles stored: pass for structured fields. Free text can carry one (finding 10). The run
  report prints only titles and venue names. Crawlee logging is off and its storage is in memory.
- Licence of Crawlee: pass. Crawlee 1.11.5 and impit 0.15.4 are Apache-2.0. No AGPL package is in the job's 42-package
  lock. Nothing paid.

## Other checks

- The gate reads `PoliteFetcher._robots_for` and `_blocked_hosts`. If either is renamed, the run raises
  `AttributeError` before any event page: it fails closed. A `None` robots answer also closes the gate.
- Links found on a group's event list go through `PoliteFetcher.get`, which checks the site list, opt-outs, robots
  and the rest per request. Only `/<group>/events/<number>/` links on meetup.com are queued.
- `--fixtures` touches no network (the test patches sockets; my probe did the same).
- `services/discovery` is unchanged, and discovery's guard on Meetup is not weakened. Nothing on `main` is changed.
  There are no secrets, client data or hard-coded paths in the code.
- The diff does only what the goal says. There is nothing extra beyond the README's proposed `sites.py` change
  (finding 1).

## Tests I ran (in services/scrapers/meetup, under `timeout 900`)

- `uv sync`: 42 packages from the committed lock; `uv.lock` unchanged.
- `uv run pytest`: `61 passed in 4.04s`.
- `uv run python -m scrape_meetup run --dry-run`: STOPPED before any event-page request, 3 reasons, robots.txt read: no.
- `uv run python -m scrape_meetup run --dry-run --fixtures tests/fixtures`: 5 page requests from fixtures, 2 events
  queued, online and Mombasa events not kept.
- My offline probes (fake transport, in-memory SQLite, sockets patched to fail; no Meetup page was fetched) are the
  ones cited as probe A to F above.
