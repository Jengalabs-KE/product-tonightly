# Hand-over: pdall, review round 1

Status: finished
Model: opus (Opus 5.5). Effort: high.
Branch: claude/pdall-rev1-a1-eblkue, started from origin/oracle/pdall (9fbfd96c). Reviewed `git diff origin/main...origin/oracle/pdall`.
Report: `.review/pdall-r1.md`. 6 findings: 0 blockers, 0 majors, 4 minor, 2 low. Tests: pass. Verdict: minors only.

## Round 1 earned? Yes (decision 144 (6))

- "Done when" with a test per case: yes. Each item names its tests (`test_no_request_whether_enabled_or_not`, `test_missing_config_stops`, `test_broken_config_stops`, `test_kill_switch.py`, `test_lock_file_has_no_crawler_or_browser`).
- Pasted output of the touched tests in `.handover/pdall-build.md`: yes (`33 passed in 6.72s` and the dry-run output).
- Self-check and known limits: yes, both sections are there. The Postgres tests are listed as owed at the server gate.

## Rules judged

- Goal, nothing extra: holds. Everything new is under `services/scrapers/allevents/` plus the build hand-over. `services/discovery` and `main` are unchanged. There is no parser, no crawler and no fetch code.
- Any way to send a request (flags, config path, env, edited verdict, `--dry-run`, import side effects, DNS): holds. `transport` is thrown away; an `allowed` verdict or `enabled = true` still stops with "no reader". Importing the job and the discovery store loads no HTTP, fetch, trafilatura or psycopg module (checked with `sys.modules`). `--database-url` reaches only the database, never the site.
- Kill switch and takedown compared with `services/discovery` (SQLite and Postgres via `supabase/migrations`): mostly holds. `purge-source` is seen through both `discovery_sources.opted_out` and `discovery_takedowns`. Gaps are findings 1 to 3: the README's wrong store path, a missing `--db` path skipped without a word, a URL-shaped domain not matched, `source_optouts` and `optout.json` not read, and a `public.sources` pause keyed by `key` not seen. A store that raises an error is reported as unreadable, and the job stops in every case.
- Exit 2 for a missing config, exit 0 for a "forbidden" stop: holds against the goal. A broken install is not a scheduled stop, and the scheduled stop exits 0. But the missing-config message does not say the terms forbid crawling (finding 4).
- Tests really test the change: holds. Removing the verdict check would fail `test_no_request_whether_enabled_or_not` and `test_any_verdict_but_allowed_stops_for_terms`. The socket fixture fails any connect or DNS lookup. The transport argument proves nothing (finding 6, low).
- Source tag `scrape:allevents`, provenance (terms record with verdict `forbidden`, date 8 Dec 2026, page links, the barred words, the route in), kill switch, takedown within 24 hours: hold, with the gaps above.
- Public pages only, robots.txt and terms, no logins or fake accounts, no CAPTCHA solving, no paid unblocking or proxies: hold. Nothing is read; the job is stricter than #46.
- Slow rates with back-off, crediting sources: not applicable (no requests, no data).
- Check each LICENSE, AGPL tools as separate jobs: holds. No new tools; the lock file has no crawler or browser package (test and manual check).
- Venue facts only; no names, handles or photos of people: holds. Nothing is stored. Test records are made up, and no page from the site is in fixtures.
- Repo CLAUDE.md: no secrets, client or personal data: holds. No hard-coded machine paths in code (the build hand-over names a scratch uv path, which is fine there). No `main` changes. No workflow changes. Commit authors are `jenga-cloud` with no AI credit.
- README and `.gitignore` (`.venv/`, `var/`): hold. The README store path is wrong (finding 1).
- Hand-over says the site is NOT read and the paid API licence is Nilay's decision: holds.

## Tests run (in `services/scrapers/allevents`, this cloud container, uv 0.11.32, Python 3.13)

`uv sync`: pass (24 packages resolved, no download of any crawler or browser).

`timeout 900 uv run pytest`:
```
.................................                                        [100%]
33 passed in 1.13s
```

`uv run python -m scrape_allevents run --dry-run` (exit 0):
```
stopped: terms forbid crawling
Allevents.in job stopped before any request: terms forbid crawling.
The site's terms, read 08 Dec 2026, forbid crawling: The terms bar any 'crawl', 'scrape' or 'spider' of the site.
Only route in: Paid data and API licence (https://allevents.in/pages/events-api), no price shown: Nilay's decision.
enabled = false (does not open the job). Requests made: 0.
```

Reviewer probe (offline, sockets blocked, temporary SQLite stores, made-up data):
- A purged store opened at the README's path (`discovery.sqlite`, which does not exist): only "terms forbid crawling", with no warning. At the real path (`discovery.db`) the report adds "source purged (kill switch)".
- `discovery takedown --domain` given as `https://allevents.in` or `allevents.in/`: discovery hides the records, but the job does not report "site taken down". `ALLEVENTS.IN` is matched.
- Missing config: exit 2; the message does not mention the terms.

Not run: Postgres and Docker (out of scope for this review; the builder lists those tests as owed at the server gate). No allevents.in page, API or feed was fetched.

## Founder said

Nothing.
