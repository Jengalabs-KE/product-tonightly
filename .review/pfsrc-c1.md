# Check of the fix: pfsrc, data sources switched on (rows PF15, PF16, PF41)

Checked: `origin/claude/pfsrc-fix1-mieojy` at `775bdd820`, merged locally into `origin/main` at `76cfb9e5c` (clean merge, not pushed). The checker did not write it. Only the fix commit and what it touches were read. No collector was run against a live site: every run below used saved or made-up answers and made-up names.

Round: 2
Findings: 6
Blockers: 0
Majors: 2
Minors: 4

## Majors

1. **[major] `services/discovery/src/discovery/pages.py:379` (rule at `:141-145`). A Luma host's personal name is still stored.** Round 1 finding 3 is half closed. The name no longer reaches the event, its source facts, or the remembered items, and so is not published. But the page memory also keeps the whole feed text in `discovery_page_state.body`. `clean_feed_body` keeps the `ORGANIZER` line when the name "looks like a business", which is the same test round 1 found too loose.
   - Trigger: one stored run of `luma:nairobi` on a feed with made-up hosts, then search every table. Found in `discovery_page_state.body`: `ORGANIZER;CN=JANE TESTPERSON`, `ORGANIZER;CN=Jane Testperson | Nairobi`, `ORGANIZER;CN=Jane Bar`. This happens on each nightly read, on the committed config.
   - The hand-over says "none enters the page memory". That is not so. The new test `test_no_luma_host_name_is_kept_anywhere` never runs the page memory, so it passes.
   - A name written in the event's description ("Hosted by ...") is kept in the same text. The saved Luma sample has no such line, so how often this happens is not known.
   - Smallest fix: for the `luma` adapter, drop every `ORGANIZER` line before the feed text is kept (pass `keeps_organiser` to `clean_feed_body`). Test it with a stored run that searches `discovery_page_state`.

2. **[major] `services/discovery/src/discovery/adapters/feeds.py:385`. New in this fix: an organiser's opt-out or takedown no longer works for Luma events.** The adapter now drops the name before the opt-out check at `adapters/base.py:72` can see it. The takedown at `store.py:631` compares against a name that is no longer there. #46, kept by #53, promises takedowns within 24 hours, and the README (line 87) offers `takedown --organiser` for this.
   - Trigger A: put "Kilele Hub" and "Jane Testperson" on the organiser opt-out list, then run Luma. Before the fix, both events were dropped. After the fix, both are stored and wait to be published.
   - Trigger B: store the feed, run `takedown --organiser "Kilele Hub"`, then run Luma again. Before: 1 event hidden, and it stays hidden. After: `items_hidden=0`, and the event stays, also after the next run. The command does not say that it could not match.
   - Smallest fix: in the adapter, check `organiser_blocked(name)` first and drop the event, then forget the name. For events already stored, make `takedown --organiser` say that Luma events hold no organiser and need `--url` or `--item`. It should also clear the Luma page memory, or an unchanged feed is re-read from the copy without names (finding 1's fix) and the opt-out is missed. Add tests for A and B.

## Minors

3. **[minor] `services/discovery/src/discovery/search_trends.py:507`, with `fetch.py:551`. A short network fault is reported as "blocked" and is never retried.** Each run asks for robots.txt first. If that request times out, the fetcher treats the site as closed, so the run ends as blocked, exit 3, which `sources.conf` says never to retry.
   - Trigger: a timeout on `trends.google.com/robots.txt`. Seen: `blocked ... disallowed by robots.txt`. The same timeout on the feed itself gives `failed`, which is retried.
   - Effect: one alert at the first hiccup, with the wrong cause, and a "working again" alert an hour later. It is on the safe side. `docs/runbooks/scheduled-jobs.md` says a blocked run means the site pushed back.
   - Smallest fix: tell "robots.txt could not be read" from "robots.txt says no", and return 1 for the first.

4. **[minor] `services/discovery/deploy/search-trends.sh:31`. A settings file with no database address still gives a healthy run.** The script refuses a missing file, but not one without `DISCOVERY_DATABASE_URL`. The command then writes to a local SQLite file, where it cannot see a staff pause or purge.
   - Trigger: a private settings file with that line commented out. Seen: `ok after 1 tries`, `last_ok` written, "1 new rows" in the local file. The new tests use an empty file as the good case.
   - Minor, because the runbook lists the address as required, and the `events` job reads the same file and refuses to start without it.
   - Smallest fix: after loading the file, exit 1 when `DISCOVERY_DATABASE_URL` is empty.

5. **[minor] `services/discovery/src/discovery/writer.py:318`. The new credit names do not reach a database that already has the source rows.** The writer makes rows for switched-off sources too, and later renames partner rows only.
   - Trigger: a `sources` row named "Discovery: luma:nairobi", then the writer runs. Seen on Postgres: the name does not change. On a new database it is right ("Luma", "Google Trends").
   - Smallest fix: update the name when the config sets one, for every source type.

6. **[minor] `services/discovery/src/discovery/scoring.py:296`. Every Luma business event now waits for a person, for good.** With no organiser kept, each one gets the reason "business event with no named organiser". Before, a named business passed that check. Luma lists mostly tech and business events, so this adds steady work after the first 20 checks. The result is safe.
   - Trigger: "Made-up startup founders conference" by "Kilele Hub". Seen in the queue with that extra reason, only after the fix.
   - Smallest fix: write it down as a known limit in the switches page, or keep an organiser once it matches a known venue, as the code comment plans.

## Round 1 findings, one by one

| # | Said | Found |
| --- | --- | --- |
| 1 major, dead Google Trends job reads as healthy | Closed | **Closed.** Through `run-job.sh`: no program, no settings file, and database down each give `failed`, one alert and no `last_ok`. A settings file others can read is refused. Exit codes pass through. What is left: findings 3 and 4 |
| 2 major, Luma page through another site's robots.txt | Closed | **Closed.** Eight spellings of the redirect were tried, with the feed read on and off (other case, trailing dot, `www.`, no scheme, `/robots.txt/../x`). No Luma page and no feed address was asked. Only `/robots.txt`, during the feed read |
| 3 major, a Luma host's name stored and published | Closed | **Not closed.** No longer published. Still stored (finding 1), and the fix opened finding 2 |
| 4 kind of permission | Closed | Closed. A founder's yes does not open a ticket site; a missing or unknown `kind` is refused; the Luma block says the risk is accepted, not granted |
| 5 concierge page reader | Closed | Closed. `luma.com`, `lu.ma` and their subdomains are refused |
| 6 purge before the first run | Closed, SQLite only | Closed. Also run here on Postgres, for both sources, with the real `purge-source` command: neither asks anything, and the first run does not undo it |
| 7 a person's name as a trend term | Left open | Open, as said. The config sentence is now true |
| 8 register row | Half closed | As said. src-126 is there and passes. `source-health` still does not fail on a source with no register row |
| 9 Luma records disagree | Closed | Closed. The register and the config both say nightly, 24 hours |
| 10 credit | Names only | Names only, and only on a new database (finding 5). A public source id is still needed before Luma events show |

## Is a source on whose conditions are not met?

| Source | Answer |
| --- | --- |
| `luma:nairobi` | **Yes, on with two conditions not met:** #46's "never names" (finding 1) and "takedown within 24 hours" (finding 2). The decision, robots file, terms reading, rate, feed-only rule and kill switch hold |
| `gtrends:nairobi`, `JOBS_SOURCES_ON="searchtrends"` | No. #52's alert condition is now met. Minors 7 and 10 of round 1 stay open, as the hand-over says |
| Everything else | Nothing else is switched on. The set of enabled sources is the same as in round 1. No ticket site is on |

## Tests

Run on the local merge.

```
services/discovery pytest, SQLite:           1513 passed, 133 skipped (421 + 282 + 430 + 380, in four groups)
services/discovery pytest, with Postgres:    1645 passed, 1 skipped (444 + 316 + 445 + 440, in four groups)
ops/tools/tests unittest:                    Ran 313 tests ... OK (skipped=9)
infra/jobs/test.sh:                          infra/jobs tests: 111 passed, 0 failed
infra/monitoring/test.sh:                    Result: 72 passed, 0 failed
register_check.py:                           OK: 126 sources checked, 0 problem(s)
opscheck.py validate:                        OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:                   OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
services/agents vitest test/live.test.ts:    Test Files 1 passed (1), Tests 41 passed (41)
```

- Postgres was a local PostgreSQL 16 with every migration on the merge. Two things were changed in the test copy only, because the installed vector extension is old: the `sparsevec` type was a text stand-in, and the `hnsw.iterative_scan` settings were left out. Both belong to search, not to discovery. Vault, auth, storage and realtime were small stand-ins.
- The counts match the hand-over. No suite covers findings 1 and 2.

Tests: pass
Verdict: not clean. 0 blockers, 2 majors. Fix findings 1 and 2 before the Luma feed is read on the server. Google Trends can run.
