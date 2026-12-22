# pfsrc: turn sources on where a decision and every rule allow it (rows PF15, PF16, PF41)

Status: finished

Model and effort: sonnet, high. No helpers or sub-sessions.

## Founder said

Nothing: Nilay did not type in this session.

## What changed

- `services/discovery/config/cities/nairobi.toml`: `luma:nairobi` on, with `permission = { by = "Nilay", date = "2026-12-22", kept_at = "DECISIONS.md row 53" }`. `gtrends:nairobi` on. No other source changed. The permission records his yes in DECISIONS #53; it is not a yes from Luma.
- `services/discovery/src/discovery/seedapply.py`: with Luma on, generated seed lists would have taken a Luma web page. Luma hosts are now always left out. The fetcher already refused Luma pages.
- `ops/sources/sources.csv` (+ `README.md` count): a row for Google Trends. `ops/tools/opscheck.py`: two known gaps closed (31 to 29).
- `infra/jobs/jobs.env.example`: `JOBS_SOURCES_ON="searchtrends"`. No secret.
- `docs/runbooks/scheduled-jobs.md`: which jobs are on, and what the server must install.
- `docs/research/SOURCE-SWITCHES-2026-12-22.md` (new): the table and Nilay's list.
- `STATUS.md`, `services/discovery/README.md`, tests (new `tests/test_sources_on.py`).
- Merged `origin/main` (the pf44 commit) into the branch. No conflicts.

## Tests run

```
services/discovery  pytest:              1504 passed, 133 skipped
ops/tools/tests     unittest:            Ran 313 tests ... OK (skipped=9)
infra/jobs/test.sh:                      infra/jobs tests: 103 passed, 0 failed
register_check.py:                       OK: 125 sources checked, 0 problem(s)
opscheck.py validate:                    OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:               OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
services/scrapers/venue-events pytest:   49 passed
services/scrapers/meetup pytest:         76 passed, 1 skipped
services/scrapers/allevents pytest:      33 passed
services/venue-crawl pytest:             158 passed, 13 skipped
services/scrapers/nairobi_listings:      1 failed, 68 passed
```

- The one failure, `tests/test_gate.py::test_resting_host_is_not_asked`, fails the same way on unchanged `origin/main`. Not mine, not fixed.
- The skips include the database tests: there is no Docker or Postgres here. No database code or migration changed.
- The test runs above came before the last merge and the last document edit. After those, `register_check.py` and `validate` were run again. The merge added only docs and counting scripts.
- `ruff` reports 4 errors in `seedapply.py`, the same count as before this change.
- No GitHub Actions. `pnpm turbo` not run: no TypeScript package changed.

## Done when

| Line | Result |
| --- | --- |
| A table shows each source on or off with its reason | Met: `docs/research/SOURCE-SWITCHES-2026-12-22.md` |
| `register_check` passes | Met: 125 sources, 0 problems |
| Nilay has a short list of what only he can clear | Met: last section of the same page |
| On only where a decision covers it and every rule is met | Met: Luma and Google Trends |
| No invented permission | Met. No site's written yes is recorded anywhere |
| Slow rates, kill switch tested | Rates unchanged. Both kill switches tried offline on SQLite, not on the server |
| `jobs.env.example` filled, server install written, no secret | Met |

## Known limits

- "Robots and terms today" covers robots files for the hosts of the pages and feeds in the discovery and listing configs and the API hosts. Terms were read today only where the table says so. News and organiser feed terms were not read: none can go on without a person or Nilay.
- Nairobi Now is the closest call. Its job's gate would pass; I left it off because the README asks for Nilay's yes for that site and #52 names no sites.
- Luma's terms bar using site content "except" through publicly supported interfaces. I read the documented city feed as one, as plan/18 did. `source-register.csv` src-027 still says whether the feed is covered is unknown; not edited.
- Nothing was installed or deployed, so PF15's "three days of runs" and PF16's first fill have not started. The first 20 Luma events need a person before they show.

## Found, not fixed

- `services/discovery/deploy/search-trends.sh` exits 0 when the run fails or `.venv` is missing, so `run-job.sh` records "ok". Matters for PF17.
- `services/ingest/bin/run.sh` does not pass `INGEST_CONTACT` or a YouTube key into its container.
- Westgate: `services/venue-crawl/config/sites.toml` says `cleared = "yes"`; discovery's clearance list says "no". Nothing is read either way (no page listed). The stricter one should probably win.
- `config/seeds/nairobi-jsonld-proposed.txt` still lists `https://luma.com/nairobi`; no source reads that file.
- `source-register.csv` has no Google Trends row (the check passes without it).
- `khusoko.com/feed/` is now disallowed by its robots file (the source is off).

## Shared lines (other rows may touch these)

- `STATUS.md`: new section at the top.
- `ops/tools/opscheck.py`: `CONFIG_TO_LIST`, `KNOWN_GAPS`, `KNOWN_GAP_VALUES`.
- `ops/sources/sources.csv`: one new row after `luma-nairobi`.
- `nairobi.toml`, `services/discovery/README.md`, `docs/runbooks/scheduled-jobs.md`, `infra/jobs/jobs.env.example`.

## For the orchestrator

- The assigned branch name carries a vendor name, against `CLAUDE.md`. Rename when landing.
- The merge commit `e5516f94c` quotes that branch name in its subject. Not rewritten (no force-push). Squash or reword it when landing.

## What is left

- Server: install, apply migrations, run, watch three days, try both kill switches on Postgres (PF15, PF16, rest of PF41).
- Nilay: the list on the research page.
