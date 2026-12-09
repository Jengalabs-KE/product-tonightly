# Review pdvev, round 2

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/discovery/src/discovery/adapters/venue_events.py:112 `read_seed_lines` reads the seed file with no error handling, and `CityConfig.held_hosts()` (config.py:140) now calls it for every command. A seed file that cannot be decoded (UnicodeDecodeError) or is a folder (IsADirectoryError) crashes `run`, `tick` and every other command for the whole city, including sources that have nothing to do with venue events. Before the fix only the one source reported an error. Probe: `denied_seed_hosts({"seeds_file": "bad.txt"}, dir, date)` with bytes `\xff\xfe` raises. Catch `OSError`/`UnicodeDecodeError` in `read_seed_lines`, report it through `on_error`, and keep going.
2. [minor] services/discovery/src/discovery/config.py:140 and cli.py:84: `_setup` builds `held_hosts(data_dir)` with the real `date.today()`, while the adapter and the pipeline use the run's `now`. With `--now` set to a past date (fixture or replay runs), a seed that is within its check age at `--now` but stale today is held by the fetcher and then blocked. `pipeline.run` only adds hosts (`|=`), so it cannot lift the hold. Pass `now.date()` in `_setup`.
3. [minor] services/discovery/src/discovery/cli.py:396-399: the seed-finder fetcher is built with no `held_hosts`, so `seeds --site <host>` can still fetch a host whose venue seed line says `refused` or `ask-founder`. Operator-typed input and not the pipeline path, so minor. Pass `city.held_hosts(...)` if the command has a city.

Tests: pass (see the hand-over for the pasted last line; database tests were not run)
Verdict: minors only

## Round 1 majors

| # | Major | Status | Evidence |
|---|-------|--------|----------|
| 1 | Off-host ticket link was kept and the link check fetched it on any host | Fixed | `config.py:140` adds the host of every seed line that is not cleared (refused, ask-founder, stale, undated) to `held_hosts()`; `pipeline.py:187`, `schedule.py:163` and `cli.py:84,273` pass it to the fetcher. `PoliteFetcher._get_one` (fetch.py:364), `_api_call` (fetch.py:318) and the freshness re-check (`freshness.py:155`) all refuse a held host, subdomains included. Spellings checked: `www.`, upper case, trailing dot, port and subdomain all hold the same host (`_bare_host`, `is_held`). A cleared line for a host that another line refuses is dropped too (`classify_seeds`). |
| 2 | `PoliteFetcher.get` followed redirects to any host | Fixed | `fetch.py:270-290`: inside `only_host` a start URL, a cached page whose final URL left the host, and every redirect hop are refused with `Blocked` before the other host is asked; `_robots_for` (fetch.py:456) refuses a robots.txt redirect off host. The adapter wraps both the seed read and the event page read (`venue_events.py:346,360`). |

## Attacks run

- **Other routes to an uncleared host**: all `PoliteFetcher` builders checked. `cli.py:82` (run), `cli.py:272` (scheduler) and `pipeline.run`/`Scheduler` pass `held_hosts` with the data folder. The only builder left without it is the seed finder (finding 3).
- **`only_host` state**: it is state on a shared fetcher, but every use is a synchronous `get` inside the `with`, with no `await` inside it, so Crawlee's async handlers cannot interleave. Restored in `finally`. Conditional gets and cache hits go through `get`, so they honour it. A concurrent thread using the same fetcher is not a case in the current code.
- **Missing seed file**: held hosts are empty and nothing is said by `held_hosts()`; the adapter still reports "seed list not found" so it is not silent for the run. A broken URL line holds nothing (no host to fetch).
- **Does a current config hit the stricter-wins rule**: not checked beyond reading the diff; no config in the diff has a refused line on a host another source uses.
- **Rules**: no secrets or personal data, no vendor name in the diff, no `main` change, no workflow changed.
