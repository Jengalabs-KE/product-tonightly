# Hand-over: pdvev review round 1

Status: finished
Model and effort: opus (high)
Report: `.review/pdvev-r1.md`. Verdict: fix needed (0 blockers, 2 majors, 6 minors, 4 lows). Tests: pass.

## What I did

- Started this branch from `origin/oracle/pdvev` (cdfdad08). Checked every item under Needs: the branch, the build
  hand-over, the adapter, its tests, the seed file and the lock are all there; Python 3.13 with uv; Crawlee installed
  from the lock. No database, key or account was used.
- Checked round 1 was earned: the build hand-over maps each "Done when" line to named tests, pastes the test count
  lines, gives a self-check and lists known limits. Earned.
- Read the adapter, `fetch.py`, `base.py`, `pipeline.py` (link check, paused and purged sources), `store.py` (purge,
  takedown), `writer.py` (Postgres source mapping and `sources.paused`), `schedule.py` and `monitor.py` (retries and
  alerts), `privacy.py`, the JSON-LD and feed parsers, the fixtures and the tests. Read Crawlee 1.11.5's
  `BasicCrawler`, `Request`, `Configuration` and public-suffix code for network calls, disk writes and side effects.
- Ran an offline probe (fictional `.example` hosts, in-memory transport, a script in my scratch folder, not
  committed). It confirmed three findings:
  1. A ticket link on a `refused` venue's host is fetched by the pipeline's link check.
  2. A redirect from a seed or event page to another host fetches that host (robots.txt and page).
  3. One malformed seed URL fails the whole source with zero requests.
- Checked the licences of every package the lock adds (Apache-2.0, BSD-3-Clause, MIT; no AGPL) and ran
  `uv lock --check --offline` (consistent).

## Tests run

- `cd services/discovery && timeout 900 uv run pytest -p no:warnings -o addopts="" -rs tests/test_venue_events.py tests/test_adapters.py tests/test_schedule.py tests/test_cli.py tests/test_store_freshness_takedown.py`
  -> `72 passed, 18 skipped in 68.48s`.
- Database tests not run: the 18 skipped are Postgres-marked (9 in `test_schedule.py`, 9 in
  `test_store_freshness_takedown.py`). No database was set up, as the brief says.
- No live fetch, no full suite, no CI.

## Known limits of this review

- The Postgres path (`writer.py` source mapping, `sources.paused`) was checked by reading only, not run.
- Crawlee was checked by reading its code and by the offline run, not by watching real network traffic.
- I did not read the Westgate robots.txt or terms myself (no live fetch allowed); I checked only that its
  `ask-founder` line is never fetched by the adapter.

## What is left or risky

- Two majors to fix before this source is switched on: hosts of non-`allowed` seed lines must never be fetched
  (link check and redirects), and redirects must stay on the seed's host.
- The merge commit on `oracle/pdvev` names a branch that contains an AI vendor's name (it was made by the merge step,
  not the builder); rule 8 says such branches are renamed when merged.

## Founder said

nothing
