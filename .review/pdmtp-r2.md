# Review: pdmtp (Meetup event job), round 2

Reviewed the fix diff `git diff e10b1958 c3c896e6` on `oracle/pdmtp`. Unchanged code was opened only as far as
needed to judge it. Fresh reviewer; report only, nothing fixed. Model: opus. Effort: high.

Round: 2
Findings: 4
Blockers: 0
Majors: 1
1. [major] services/scrapers/meetup/src/scrape_meetup/job.py:173 `_hide_blocked` runs `select 1 from discovery_items where ... payload like ?`. On the real store (Postgres), `discovery_items.payload` is `jsonb` (supabase/migrations/20261130101100_b08_12_b02_discovery.sql:42), and Postgres has no `jsonb ~~ text` operator: the query raises "operator does not exist: jsonb ~~ unknown". Discovery's other `like` queries are on text columns, and pii.py:127 casts json columns with `::text` on Postgres for this reason. So on Postgres the organiser fix of major 3 does not work: the first run that reads an opted-out organiser's event crashes after storing the other events, the stored event stays visible, and every later run that reads that page crashes the same way. Probe D shows the exact SQL sent, with no cast; the SQLite tests cannot see it. Fix: do not match the payload in SQL. Call `store.takedown(url=...)` for each blocked page (it matches in Python with `norm_url`), or select `payload::text` on Postgres. Add the owed Postgres test for this path.
2. [minor] services/scrapers/meetup/src/scrape_meetup/job.py:173 The raw `like %<url>%` pre-check misses a stored event whose link differs only by the trailing slash, which `EVENT_PATH` allows (crawl.py:33). Probe E: stored `.../events/12`, read again as `.../events/12/`: no takedown, the event stays live. `store.takedown(url=)` itself would have hidden it, since `norm_url` drops the slash. Event 12 does not hide event 123 (probe E: pre-check hit, but `_under_url` hid 0). `_` and `%` only widen the pre-check, which is harmless. SQLite `like` is case-blind and Postgres `like` is case-sensitive, so the two stores also differ. Fix: the same as finding 1: drop the SQL pre-check and let `takedown(url=)` decide.
3. [minor] services/discovery/src/discovery/store.py:608 The URL prefix rule now applies to every source's `takedown --url`. A root or bare-domain target hides the whole host: probe F, `https://venue.example/` and `venue.example` each hid 6 of 6 items on that host. A query URL hides every sibling: `norm_url` drops the query, so `https://venue.example/events?id=12` hid `/events/12`, `/events/99` and `/events?id=99`. It never hides less than before; it errs towards hiding. The fetch side (`OptOutList.url_blocked`) already used this prefix rule, so future reads were blocked the same way before the fix. Fix: match exactly when the target has an empty path or a query string, or make the prefix match opt-in (`--under`). Print the number hidden and say in discovery's README that `--url` now covers links under the target.
4. [minor] services/scrapers/meetup/src/scrape_meetup/adapter.py:97 `takedown --organiser` hides a stored event only when the job reads that page again (documented in README.md:94). If the job is switched off or paused, or the event drops off the group list or past the cap, it is never hidden, so the 24-hour takedown rule rests on the operator also taking down the group URL. Also, once `_hide_blocked` takes down an event page that is listed in `[crawl] pages`, the whole job stops for every group (probe C2: the third run refused with "opted out or taken down: .../events/300000004/"). That fails closed but is not said for organiser takedowns. Fix: keep a one-way key of the organiser (a salted hash, never the name) on the record, so `takedown --organiser` can match stored events at once. Or have the README route tell operators to always add the group URL takedown, and say that it can stop the job.
Tests: pass
Verdict: fix needed

## Round 1 majors: verdicts

1. **Major 1 (switch-on opens Meetup to everyone): fixed.** `Site.job` opens a no-parser site only when the caller
   names the same job. Probe A, with the Meetup entry set to `job="scrape:meetup"`:
   - a plain `PoliteFetcher` and fetchers with job `""`, `scrape:other` and `feed:x` are refused with 0 calls;
   - `check_source` refuses `scrape:meetup` as a `jsonld` source, `feed:x` as `html_list`, and a `ticketing` source
     naming meetup, even when it is called with `job="scrape:meetup"`;
   - discovery's config load (config.py:154 passes no job) refuses a discovery source named `scrape:meetup`;
   - `seedapply.py:208` passes no job, so seed lists stay refused;
   - `enabled = false` stops the run with 0 calls, and the purge check covers the purge case (major 2).
   The fix does nothing extra here.
2. **Major 2 (purge before the first run did nothing): fixed.** Probe B: discovery's own `purge-source` on an
   empty file store, then a live non-dry run. The gate is closed with "scrape:meetup is purged by the kill switch",
   with 0 requests (robots.txt not read either) and 0 items stored. The new `discovery_takedowns` query uses text
   columns (`target_kind`, `target`) and `?` placeholders, which `db.Connection` rewrites for Postgres, so it is
   right on Postgres. It fails closed: it runs in `offline_gate` before the fetcher exists, so any error stops
   the run before any request. There is no un-purge command, so a purge holds until someone deletes the row.
3. **Major 3 (organiser and group takedowns hid nothing): partly fixed.**
   - Group URL: fixed. Probe C1: after a live stored run, `takedown --url https://www.meetup.com/<group>/` hid 1
     item at once. A group with the same first letters is not hidden (fix's own test). The event did not come back:
     the next run with that group's event in `[crawl] pages` is refused, and a run with it removed reads only the
     other group and leaves the event hidden.
   - Organiser: fixed on SQLite only. Probe C2: `takedown --organiser` hid 0 at first, and the next live run hid
     the event (and read nothing more of it later). On Postgres this path errors (finding 1). It also hides only on a
     re-read (finding 4).
   - The organiser's name is not in the run summary (probe C2), and the fix's test checks every table the job
     writes to. Only the opt-out list and the takedown record hold it, by design. The `not kept` report line
     prints the event title, as discovery does for every opt-out.

## Other checks

- Rule 1 and DECISIONS #46: no new network path. The job fetcher still carries the opt-out list, robots, the gap and
  the rest. The `job` opening is per site entry, so the job's fetcher still cannot read any other no-parser site.
- No secrets, client data or hard-coded paths in the diff. No `main` change, no workflow change. The fixtures hold
  made-up names only.
- Minors 4 to 11 of round 1: not raised again. The fix does not make them worse. Finding 3 touches the same area
  as round 1's minor 8 (case); the case rule is unchanged.

## Tests I ran (each under `timeout 900`, about 1 minute in all)

- services/scrapers/meetup: `uv sync` (lock unchanged), `uv run pytest`: `69 passed in 4.13s`.
- services/discovery: `uv run pytest -W ignore tests/test_site_job_and_url_prefix.py tests/test_basics.py
  tests/test_store_freshness_takedown.py tests/test_cli.py tests/test_b26lite.py tests/test_plb26b_parsers.py
  tests/test_review_round1.py tests/test_review_regressions.py tests/test_cheap.py`: `195 passed, 58 skipped in
  2.18s` (the skips are database tests).
- services/scrapers/meetup: `uv run python -m scrape_meetup run --dry-run`: "STOPPED before any event-page
  request", 3 reasons (site list, switched off, terms not checked with empty permission), "robots.txt read: no;
  event-page requests: 0".
- My probes A to F: one offline script (fake transport, SQLite in memory or a temp file, sockets patched to fail).
  It sent no request to meetup.com or any other site. Not committed (only this report and the hand-over may be).

## Database tests owed (server gate, Postgres)

- The organiser path: an opted-out organiser's event read by a non-dry run, on Postgres (finding 1; fails today).
- purge-source on an empty store, then a run: the gate's `discovery_takedowns` query, 0 requests, nothing stored.
- Group URL takedown hides the stored events; a group with the same first letters is not hidden.
- discovery's existing Postgres takedown tests, since `Store.takedown(url=)` now matches links under the target.
