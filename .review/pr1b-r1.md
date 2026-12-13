Round: 1
Findings: 18
Blockers: 0
Majors: 3
1. [major] infra/jobs/run-job.sh:44-57, infra/jobs/install-cron.sh:10-25 — Only three job groups exist: places (Overture, OSM, FSQ, Wikidata), events (the discovery tick) and trends (a read-only watch of the worker). The Instagram trends job (pdig), TikTok (pdttc), YouTube (pdytb), Wikipedia views (pdwpv), Commons photos (pdwmc), the venue-site crawl (pdven), the listing scrapers and own-import have no job under run-job: no schedule, retries, alert or freshness check. So the plan/19 2.12/2.14 must-have "one server job per source, each behind its kill switch, on a schedule, with retries, alerts and a freshness check" is not met. Failure: a source that is switched on is never run, or is run by hand and goes stale without anyone noticing. Fix: add one run-job entry per source (a generic `run-job.sh <source> -- <cmd>` is enough), each gated by its `public.sources` kill switch, and add the line to install-cron.sh. Sources that stay off can be listed as "off, not scheduled" in the runbook.
2. [major] services/ingest/tonightly_ingest/refresh.py:678-685, infra/jobs/run-job.sh (last_ok on rc 0), infra/monitoring/healthcheck.sh (places_job) — Freshness is tracked per job group, not per source, and a run that loads nothing counts as success. If every source is paused, skipped or not due, `exit_code` returns 0, run-job writes `places.last_ok`, and the health check stays green. Failure: after a takedown, a source left paused, or one that always skips (for example FSQ with no file), never shows red. Plansy then serves months-old place data while the dashboard says "ok". Fix: record per-source results (the `public.source_runs` from plan/21 or an equivalent) and have the health check apply the per-source grace (places 8 days, events 2 days, trends 3 hours) to every source that is switched on. Return non-zero, or at least warn, when a switched-on source loaded nothing.
3. [major] services/discovery/deploy/trends-tick.sh:33, services/discovery/src/discovery/trends/cli.py (returns res.code), services/discovery/deploy/trends-cron.sh — The Instagram trends job fails silently. trends-tick.sh always ends with `exit 0`. A missing or expired session (exit 2) and any crash raise no alert; only a login challenge alerts. The job runs from its own cron at :17, outside run-job.sh, so it has no retries, disk guard or FAIL/RECOVERED alert, and the health check has no Instagram trends line. Failure: Nilay's session expires and Instagram trend counts stop for weeks with no alert. Fix: run it through run-job.sh, or alert on any non-zero exit including 2. Add a health-check freshness line on the trends run table (3h grace once it is switched on).
4. [minor] services/discovery/src/discovery/trends/job.py (challenge halt) — A login challenge writes halt.json and alerts but does not set `public.sources.paused` for `ig:trends` (a plan/21 gap, still open). The kill switch the rest of the system reads stays "on". Fix: set paused with a reason in the same step and clear it only by hand.
5. [minor] services/discovery/src/discovery/trends/client.py:84-110 — `read_session` does not check that the session file is owned by the job user with mode 600. DECISIONS #51 keeps that as a no-cost measure. This is not the custody question (accepted in #51), only the cheap check it kept. Fix: refuse to start, and alert, if the owner or mode is wrong.
6. [minor] infra/jobs/run-job.sh:57 with refresh.py:681 — A drift stop (exit 1, "a count moved more than 5%") is retried three times, and each retry pulls Overpass again. Drift is a deliberate stop, not a transient fault. Fix: treat exit 1 from places as final (no retry), then alert.
7. [minor] infra/monitoring/healthcheck.sh:71 — EVENTS_JOB_MAX_HOURS=2, but the discovery tick allows up to 6 hours under the flock. A long night run holds the lock, the next ticks exit 0 without writing last_ok, and events_job goes red falsely. Fix: set the limit to at least the tick timeout plus 15 minutes, or have a lock-skip refresh a "running" marker that the check accepts.
8. [minor] services/discovery/deploy/tick.sh with infra/jobs/run-job.sh — An events failure alerts twice: tick.sh posts its own webhook and run-job sends a FAIL through alert.sh. Fix: under run-job, turn off the tick's own alert (an env flag).
9. [minor] infra/jobs/run-job.sh (3 failures) — After three failed attempts run-job alerts but does not pause the source, unlike plan/21's "3 retries, then pause and alert". Either pause the source or change plan/21 to match (an alert only seems fine; record which).
10. [minor] infra/jobs/run-job.sh:26 — jobs.env (and the discovery and trends env files) are sourced with `set -a` without checking that the file is mode 600 and owned by the job user. Similar to first-pass #25. Fix: refuse if group- or world-readable.
11. [minor] infra/jobs/drill/test_takedown_drill.py (CHECKS) — The takedown drill does not check venue-keyed trend counts (Instagram venue days, YouTube, Wikipedia views, TikTok), Commons `place_photos` or gmaps ratings. Re-import after a takedown is checked only on the Overture and OSM fixtures. The purge triggers exist, but the 24-hour takedown promise is not tested for these tables. Fix: add one fixture row per table to CHECKS and one re-import check per importer that writes place-keyed rows.
12. [minor] supabase/migrations (purge) — Purge coverage depends on separate `after insert on public.purge_runs` triggers spread over about 11 migrations, on top of the fixed list in `private.purge_source` (20261130100800_b08_09_data_jobs.sql). No single list shows which tables hold source data (plan/21 `private.source_tables` was not built), so a new table can be missed without anything failing. Fix: build the registry, or add a test that lists every table with a `source` or `place_id` column and requires a purge path for each.
13. [minor] supabase/migrations — `private.recompute_place_fields` is redefined four times (b08_09, pdwkd 20261209112100, ps2010_02 20261212120000, ps209_04 20261212800003). The latest keeps the ps2010 body and adds the own-market filters, so nothing has regressed yet, but the next job that copies an older body will drop fields. First-pass #9 is still open. Fix: one owner file plus a test that asserts every field it must set.
14. [minor] services/ingest/tonightly_ingest/commons.py:84 — The kill switch is checked only at start, so a pause during a long run does not stop fetching. Writes are safe because commons_load.py:154 checks again inside the write transaction. Fix: check before each batch of requests.
15. [minor] services/discovery (ig:trends) and services/own-import (own.instagram.instaloader) — Two Instaloader routes use Nilay's account, each with its own kill switch, so pausing one does not stop the other. Fix: one shared "instagram login" switch that both read, or a runbook line that says to pause both.
16. [minor] services/venue-crawl/README.md — The README says "a weekly job", but nothing schedules it (see finding 1). Fix: schedule it or say "run by hand".
17. [minor] policy column (first-pass #3) — No per-source policy column or table was built (terms, robots and licence are kept in per-service clearance files). Still open; it does not block anything while the sources are off.
18. [minor] services/ingest/tonightly_ingest/polite.py — robots.txt is still applied to API and dump downloads (first-pass #4, plan/21 Q1). Geofabrik stays off because of it. This needs Nilay's answer to Q1.
Tests: pass
Verdict: fix needed

Reviewed at main `32030443f5768938d6744a1e03b87de6fbcd42f6`. Worktree branch `oracle/sob-pr1b`. No blockers: nothing found gives a wrong result on the live path, loses data or exposes money or security, because every collector that could break a #46 guardrail is off or unscheduled.

Tests run (non-DB only):
- `timeout 900 bash infra/jobs/test.sh`: 73 passed, 0 failed (fake docker, crontab and df).
- `timeout 900 bash infra/monitoring/test.sh`: 50 passed, 0 failed (fixtures plus a throwaway Postgres on a temporary unix socket, not a shared database).

## Architecture notes

### 1. Place-data jobs (pd*)
- The weekly places refresh is Overture, OSM (Overpass), FSQ file and Wikidata, in that order, through `services/ingest/bin/run.sh refresh`.
- Every other pd source (TikTok, YouTube, Wikipedia views, Commons, Google place IDs, Reddit, Meetup, the listing sites) has its own CLI but no scheduled job.
- gmaps (pdgmp) is a frame only: `reader.live_reader()` returns None, and clearance.json records "terms forbid, allowed false". It honours `sources.paused` and opt-outs (job.py:99), keeps a takedown table, and stores ratings with no reviewer fields (record.py:4). Safe as built.
- Instagram trends (pdig):
  - Loader defaults are safe: no pictures, videos, comments or metadata files; library logs silenced (client.py:172).
  - The schema stores counts only (schema.py:6).
  - Non-business accounts are skipped, and the opt-out list is re-read for each target.
  - Gaps: findings 3, 4 and 5.

### 2. Source-system rows (ps20x)
- own-import (ps206/ps209) reads files only and has no HTTP client. Its allow-list refuses handle, username, author, owner, profile_url and post_url fields. It honours takedown_hold and opt-outs (importer.py:225, 302, 338, 437), and new sources start paused. This is the strongest #46 implementation in the repo.
- Takedown gaps (ps2013) were closed with purge triggers.
- One record per place (ps202), photos (ps204) and the data-quality page (ps2011) were checked only lightly (see "Not reviewed").

### 3. Scheduler (ps212)
- run-job.sh is a solid shared wrapper:
  - flock on the job name
  - three attempts with doubling back-off
  - `timeout --kill-after`, and a stuck container is removed
  - disk guard at 80%
  - one FAIL alert, then RECOVERED
  - logs pruned after 14 days
- It covers only three job groups (finding 1), and cron is not installed; Nilay switches it on (runbook "Switch the jobs on", which records "Walked once: Not yet on staging").
- install-cron.sh refuses to install while the old discovery cron block is present. Good.

### 4. Kill switches
- Each source has a `public.sources` row with `paused` and `opted_out`. Every collector I read checks it at start, and the loaders re-check it inside the write transaction (Commons, own-import).
- Gaps:
  - The Instagram challenge does not flip the switch (finding 4).
  - The two Instaloader routes have separate switches (finding 15).
  - Three failures do not pause a source (finding 9).
- Stopped for good: allevents (terms forbid). Off: Meetup (terms not checked), every listing site, venue-events, pdgtr, Google IDs, the Graph API hashtag adapters.

### 5. Freshness and alerts
- The health check has places_job (192 hours), events_job (2 hours plus a 30-hour night report) and trends (130 minutes on `ranking.trending_runs`).
- A job that never ran turns red only once the cron block is installed or `JOBS_EXPECTED=1` is set.
- There is no per-source freshness (finding 2) and no Instagram trends line (finding 3).

### 6. Licences and tools
- Locked dependencies include crawl4ai 0.9.6, crawlee 1.11.5 (three services), instaloader (MIT, documented), playwright and trafilatura.
- No AGPL package was found in any uv.lock (no pymupdf, no ultralytics), so the "AGPL as a separate job" rule has nothing to apply to today.
- No CAPTCHA solvers or stealth tools: patchright and playwright-stealth are excluded with `sys_platform == 'never'` markers. fake-useragent comes in as a transitive dependency but is unused; USER_AGENT is honest.
- No paid proxies were found.

### 7. Provenance and people's data
- Every table read carries a `source` tag and the source's place id.
- The own-import allow-list, the gmaps record and the trends schema all leave out names, handles, photos of people and post links.
- Reviewer and poster data is not stored anywhere I read.

## Job × guardrail table

| Job / source | #46 guardrail state | Kill switch | Schedule | Retries + alert | Freshness check |
| --- | --- | --- | --- | --- | --- |
| Overture (pdovt) | open data, licence noted | sources row | places, weekly (not installed) | run-job | places_job 192h (group only) |
| OSM Overpass | open data, slow rate | sources row | places | run-job (drift retried, finding 6) | group only |
| FSQ open file (ps201) | file | sources row | places | run-job | group only |
| Wikidata | open data | sources row | places | run-job | group only |
| Google place IDs (ps201) | API key, off | INGEST_GOOGLE_IDS + sources | none | none | none |
| gmaps pages (pdgmp) | no live reader, terms forbid | sources row + clearance | none | none | none |
| Events tick (discovery) | per-site clearance | sources rows | events, every 15 min (not installed) | run-job + tick webhook (double, finding 8) | events_job 2h (finding 7) + nights 30h |
| Trends watch (worker) | not a source | n/a | trends, hourly (not installed) | run-job | trends 130 min |
| Instagram trends (pdig) | own account, counts only | sources `ig:trends` (challenge does not set it) | own cron :17 (not installed) | none, exits 0 (finding 3) | none |
| TikTok (pdttc) | public trend pages | sources row | none | none | none |
| YouTube (pdytb) | API | sources row | none | none | none |
| Wikipedia views (pdwpv) | open API | sources row | none | none | none |
| Commons photos (pdwmc) | licence per file | sources row (start + write) | none | none | none |
| Reddit (pdrdt) | off (plan/21 Q3) | sources row | none | none | none |
| Meetup (pdmtp) | off (plan/21 Q3) | sources row | none | none | none |
| Search trends (pdgtr) | shipped off | sources row | none | none | none |
| Venue-site crawl (pdven) | Crawl4AI text only, site clearance list | `venue_site` | none (README says weekly) | none | none |
| Listing scrapers (pdnls) | Crawlee queue only, every site off | per site | none | none | none |
| allevents | stopped (terms forbid) | stopped | none | none | none |
| own-import (ps206/ps209) | files only, allow-list | per source, starts paused | none (by hand) | none | none |

## Branch and sha table (everything read)

| Ref | Sha | Read for |
| --- | --- | --- |
| origin/main | 32030443f5768938d6744a1e03b87de6fbcd42f6 | all code, migrations, plan/19, plan/21, DECISIONS #46 and #51, DPIA v0.3 |
| origin/oracle/pr1 | 6fb004d6 | .review/pr1-r1.md, .review/pr1-r2.md, .handover/pr1-rev2.md |
| origin/oracle/pdnls | 9c124f40 | compared with the squash on main |
| Brief | queue/held/bg26120820254382-018-pr1b-rev1.md | scope |

## Job status

On main as a merge, or as an ancestor of main:

| Job | Sha |
| --- | --- |
| pdwkd | 3edaa947 |
| pdwkdlf | 87784daa |
| pdall | 4d95f674 |
| pdmtp | f011c678 |
| pdmap | 1e4905be |
| pdig | 57259978 |
| pdigfx | 9a3e409b |
| pdigrs | b12ee81f |
| pdttc | 1b222380 |
| pdmus | 371c3c68 |
| pdswp | a2bd5d15 |
| pdub | d76b1d8a |
| pdin3 | b2fb7ca8 |
| ps203 | 97a5e141 |
| ps203fx | fae13355 |
| ps203rs | ed80b95e |
| ps205 | 61ce9a3e |
| ps207 | 242cff9c |
| ps207lf | abf4fdf1 |
| ps2011 | 573588f4 |
| ps2013 | fcfcaadc |
| ps2013lf | 3b1dc660 |

On main as a squash:

| Job | Branch sha | Main commit |
| --- | --- | --- |
| pdovt | a67dcbab | 75dab0e3 |
| pdgtr | d57fd1f1 | 8f4c75fa (ships off) |
| ps212 | b797de06 | 6a14e926 |
| pdebr | 97e309a2 | c36b9495 |
| pdvev | 3e174f87 | 2a0c1326 |
| pdwpv | 96e97b70 | f94ecdb6 |
| pdmeta | be099ce5 | e7ceff75 |
| pdrdt | cfdb66f5 | 463776b5 |
| pdven | 209d6741 | 4b7dd31e |
| pdgmp and ps206 | d20c75bf / a242621e | c7235ab5 |
| pdnls | 9c124f40 | 4757972f |

Other main commits:

| Job | Main commit |
| --- | --- |
| ps201 | 1411eab4, 3b4c69ed (FSQ file, Google IDs off) |
| ps202 | c2baa371 |
| ps204 | 14b9eaf8 |
| ps2010 | e32bb6d5 |
| ps25 | 1e747ad2 |

- On main by file evidence only (no single commit matched): pdwmc (the Commons files), pdytb (its migration) and ps209 (migrations 20261212800001-4).
- Not built: the plan/21 sourcekit (gate, PoliteFetcher, record_run), `private.source_tables`, `public.source_runs` and the policy table. Treat pdgpl and ps208 as not built: no code found.
- Not confirmed: pdgeo.

## First-pass findings (pr1-r1 / pr1-rev2)

Fixed or mostly fixed:

| # | Status |
| --- | --- |
| 2 | Instaloader defaults: **fixed** (client.py:172) |
| 5 | Google: **mitigated**. gmaps makes no requests; Google IDs are off behind a key and a flag. |
| 6 | Jobs outside #46: **fixed**. allevents stopped, pdgtr shipped off, Meetup off. |
| 8 | Purge coverage: **mostly fixed** with purge_runs triggers; the registry is still missing (finding 12). |
| 10 | No scheduler: **partly fixed**. ps212 covers three groups and is not installed (finding 1). |
| 23 | Disk cleanup: **fixed** (run-job prunes, disk guard). |
| 24 | Two ingest runs at once: **fixed** (flock in run-job). |

Still open:

| # | Status |
| --- | --- |
| 3 | Policy table: **open** (finding 17) |
| 4 | robots on APIs and dumps: **open**, Q1 for Nilay (finding 18) |
| 7 | No shared source runner: **open**. run-job is a shared wrapper, but the sourcekit gate, fetcher and run record are not built. |
| 9 | recompute_place_fields has no single owner: **open** (finding 13) |
| 11 | **Partly addressed** by own-import |
| 12 | **Open** |
| 25 | Env file modes: **open** (finding 10) |

Instagram session custody: accepted by Nilay in DECISIONS #51, so it is not raised again. Finding 5 covers only the no-cost owner and mode check that #51 keeps.

## Needs Nilay

1. Switch the jobs on: put jobs.env on the server, then run `install-cron.sh` (runbook "Switch the jobs on"). Nothing is scheduled until then.
2. Q1: should robots.txt apply to open APIs and data dumps? This decides Geofabrik and finding 18.
3. Which per-source jobs to schedule and unpause: TikTok, YouTube, Wikipedia views, Commons, the venue crawl, Instagram trends.
4. The Instagram login step (his own action, #51).
5. Permissions for Meetup and the listing sites before they are switched on.

## Not reviewed

- These ps20x rows were checked only lightly, at the level of their migrations and kill switches: photos (ps204), claims, the public-page reader, the events rows, one record per place (ps202), the data-quality page (ps2011) and categories.
- pdgeo, ps208 and pdgpl were not verified.
- DB-backed test suites were not run: rule against shared databases.
- No job was run against a real source.
- The staging and server state was not inspected.
