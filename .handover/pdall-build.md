Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium

What I did: added `services/scrapers/allevents/`, a small uv project that depends on `services/discovery` by path. Its job,
`python -m scrape_allevents run [--dry-run]`, always stops before any request. The terms verdict `forbidden`, a missing or broken config,
a purged, paused or opted-out source, or a domain takedown each stop it. `enabled = true` opens nothing, and there is no fetch code.

Files changed:
- services/scrapers/allevents/.gitignore
- services/scrapers/allevents/README.md
- services/scrapers/allevents/allevents.toml
- services/scrapers/allevents/pyproject.toml
- services/scrapers/allevents/uv.lock
- services/scrapers/allevents/src/scrape_allevents/__init__.py
- services/scrapers/allevents/src/scrape_allevents/__main__.py
- services/scrapers/allevents/src/scrape_allevents/job.py
- services/scrapers/allevents/tests/conftest.py
- services/scrapers/allevents/tests/test_gate.py
- services/scrapers/allevents/tests/test_kill_switch.py
- services/scrapers/allevents/tests/test_lock.py
- .handover/pdall-build.md

Wiring files touched: none

Tests run and result:
- `uv sync` (uv 0.9.5 from ~/Work/scratch/2026-12-08-pdnls-uv2/bin/uv, because the server has no uv on PATH; `--python /usr/bin/python3`, 3.12.3): pass, 24 packages resolved.
- `uv run pytest` (through the heavy gate): pass
  ```
  .................................                                        [100%]
  33 passed in 6.72s
  ```
- `uv run python -m scrape_allevents run --dry-run`: says it stopped, exit 0
  ```
  stopped: terms forbid crawling
  Allevents.in job stopped before any request: terms forbid crawling.
  The site's terms, read 08 Dec 2026, forbid crawling: The terms bar any 'crawl', 'scrape' or 'spider' of the site.
  Only route in: Paid data and API licence (https://allevents.in/pages/events-api), no price shown: Nilay's decision.
  enabled = false (does not open the job). Requests made: 0.
  ```

Database tests owed (server gate):
- A `scrape:allevents` row in `discovery_sources`, linked to a `public.sources` row (`source_ref`) set to paused, stops the job: `run --database-url ...` reports "source paused or opted out".
- The same with `public.sources.opted_out = true`.
- `discovery purge-source --source scrape:allevents` on Postgres hides the records and sets `discovery_sources.opted_out` (or writes the `discovery_takedowns` row), and the job then reports "source purged (kill switch)".
- `discovery takedown --domain allevents.in` on Postgres adds the domain to `discovery_optouts`, and the job then reports "site taken down".

Self-check against the brief:
- No request with `enabled` false or true: yes. `test_no_request_whether_enabled_or_not` (both values) passes a transport that fails the test if called. A conftest fixture also makes every socket connect and DNS lookup fail the test. Even an `allowed` verdict makes no request, because no reader exists (`test_allowed_verdict_still_makes_no_request`).
- A missing or broken config stops the job: yes, `test_missing_config_stops`, `test_broken_config_stops` (6 cases), `test_unreadable_bytes_stop` and `test_cli_missing_config_exits_2`. These exit 2 so a scheduled run is noticed.
- The report and message say the terms forbid it: yes, `test_report_and_message_say_terms_forbid` and both CLI tests. A scheduled run exits 0 and writes `var/reports/run-<time>.json`.
- Records tagged `scrape:allevents` are removed by purge-source and hidden by takedown, and a purged id stops the job: yes, `test_kill_switch.py` (9 cases) on a temporary SQLite store with made-up records. It covers the store methods and the real `discovery purge-source` and `discovery takedown` commands, a purge before any record exists, a paused id, and a store that cannot be read.
- No Crawlee or browser package in the new lock file: yes, `test_lock_file_has_no_crawler_or_browser`. It checks for crawlee, crawl4ai, playwright, selenium, scrapy, pyppeteer and others.
- Hand-over says what is not read and why, says Status: finished, and is committed: yes. This session commits only; the orchestrator reads the folder.

Known limits:
- The Postgres path (`--database-url`: paused or opted-out row in `public.sources`, purge and takedown on Postgres) is not tested here. It is owed at the server gate, listed above. The paused query joins `discovery_sources.source_ref` to `public.sources`, the same join as `Writer.load_controls`.
- `uv` is not installed on jenga-cloud. I used another session's scratch copy of uv 0.9.5, and only to run it.
- The lock file pulls discovery's own dependencies (trafilatura, lxml, psycopg and others) because the job imports the discovery store. The job's own code imports none of them for fetching.

What is left or risky:
- **Allevents.in is NOT being read: its terms forbid crawling** (https://allevents.in/conditions, read 8 Dec 2026). robots.txt does not bar /nairobi, but the terms do. The job has no parser, no crawler and no saved pages from the site.
- The only route in is the site's data and API licence (https://allevents.in/pages/events-api). It is paid, no price is shown, and it needs an account: **Nilay's paid decision**. If he buys it, a licensed-API reader is new work.
- `scrape:allevents` is not in `services/discovery/config/cities/nairobi.toml` (off limits to this part). So `discovery sources` does not list it, and `ensure_sources` does not create its row. The job does not depend on that: it also counts a purge recorded in `discovery_takedowns`. If the orchestrator wants it listed, ps206 (which owns nairobi.toml) would add a `[[sources]]` entry with `id = "scrape:allevents"` and `enabled = false`. But `sites.py` lists allevents.in as never read, so that entry would need a URL-free option set to pass `check_source`.
- Nothing schedules this job yet (no cron or systemd unit was in scope). Running it on a schedule only produces a "stopped" report.

## Founder said
nothing
