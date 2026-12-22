Status: finished

# pfsrc fix round 1 (data licensing)

Ran as: model sonnet (claude-sonnet-5-6), effort medium. No sub-sessions or helpers. No collector was run against a live site. No GitHub Actions.

Start: `origin/claude/product-tonightly-build-tx9xly` with `origin/main` merged in (one conflict, `STATUS.md`, both sides kept). Review copied to `.review/pfsrc-r1.md`.
Branch: `claude/pfsrc-fix1-mieojy`, the branch assigned to this session.

## Findings

| # | State | How |
|---|---|---|
| 1 major | Closed | `deploy/search-trends.sh` refuses a missing settings file (exit 1) or one that others can read or own (exit 2), and exits with the command's code. A blocked run now exits 3, never retried (`infra/jobs/sources.conf`). Tests in `infra/jobs/test.sh`, including a run with no program installed: failed, one alert, no `last_ok`. |
| 2 major | Closed | `fetch.py` `_robots_for` refuses a redirect to Luma unless it goes to `/robots.txt` while the Luma feed is being read. Tests with Luma on. |
| 3 major | Closed | The `luma` adapter keeps no organiser, so none enters the page memory. `normalise.py` also drops it for items already read and flags `organiser_withheld`. Test with made-up names. |
| 4 | Closed | A permission now needs `kind`: `founder_decision` or `site_consent`. Ticket sites need `site_consent`. The Luma block is `founder_decision` and says it is accepted by the founder, not granted by Luma. |
| 5 | Closed | `lu.ma` and `luma.com` are in the page reader's `NEVER_FETCH`. |
| 6 | Closed | `purge_source` makes the source row when it is missing. Tested on SQLite only. |
| 7 | Left open | The filter is unchanged. Only the config sentence that overstated it is corrected. |
| 8 | Half closed | Google Trends has a register row (src-126, `Ask Nilay`, #53). Left: `source-health` does not yet fail on a config source with no register row (there is no config-to-register map). |
| 9 | Closed | src-027 records the 22 Dec reading. One freshness figure: 24 hours, the nightly read. Plan 2i's 3 hours by day is not built. |
| 10 | Config names only | `name = "Luma"` and `name = "Google Trends"`. Left: no public source id for either in `data-rules.ts`; needed before Luma events show. |

No new permission, name or date was written. The only recorded yes is the one already there (Nilay, DECISIONS #53). Both sources stay on, and ticket sites stay off.

Also updated: `docs/runbooks/scheduled-jobs.md`, `services/discovery/README.md`, `STATUS.md`, and existing test fixtures (they now carry `kind`).

## Tests run

```
services/discovery pytest (SQLite):     1513 passed, 133 skipped
infra/jobs/test.sh:                     infra/jobs tests: 111 passed, 0 failed
ops/tools/tests unittest:               Ran 313 tests ... OK (skipped=9)
register_check.py:                      OK: 126 sources checked, 0 problem(s)
opscheck.py validate:                   OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:              OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
services/agents vitest test/live.test.ts: Test Files 1 passed (1), Tests 41 passed (41)
services/agents typecheck, eslint on the two changed files: no errors
```

Not run: the Postgres store tests (no Docker or prepared database here), `infra/monitoring/test.sh` (no file there changed), the full repository suite.

## Done when

- Major 1, smallest fix with a test in `infra/jobs/test.sh`: done.
- Major 2, refused, with a test with Luma on: done.
- Major 3, no organiser for the luma adapter, with a test: done.
- Minors 4, 5, 6, 8, 9, config names of 10: done, except the second half of 8.
- Named test sets: run, above.
- Hand-over saying how each was closed: this file.

## Known limits

- Minor 6 on Postgres: the new row has no `source_ref`, so the `sources` row is not marked. The stop holds through `discovery_sources.opted_out`. Read in the code, not run on Postgres.
- A purge of a mistyped source id now leaves an empty stopped row. It printed "Purged" before as well.
- A settings file must now exist wherever the `searchtrends` job is scheduled.
- `fetch.py` defines `luma_feed` twice, the same text both times. It is harmless and was left as it is.

## Left

- Re-review of this round.
- Minors 7, 8 (check) and 10 (public id).
- On the server: the Postgres store tests.
