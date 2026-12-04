Status: finished
Model and effort I ran as: sonnet, high
What I did: Added `opscheck.py source-health`: it checks that the source list, the database's seeded sources and the city config agree, plus event-feeds against the feeds the config reads. It fails on a planted mismatch and passes on main with 5 named known gaps.
Added to `monitor.py`: per-source yield and last success (`source_run_history`, `source_health`, `render_source_health`) and a config-vs-database check (`source_mismatch_alert`, `check_source_agreement`).
The night report in `schedule.py` is not wired to them yet: that file is outside my paths (see "What is left or risky").

Files changed:
- ops/tools/opscheck.py (new command `source-health`, `CONFIG_TO_LIST`, `DB_TO_LIST`, `KNOWN_GAPS`, SQL seed parser)
- ops/tools/tests/test_source_health.py (new, 28 tests)
- services/discovery/src/discovery/monitor.py (source health and agreement functions; module docstring)
- services/discovery/tests/test_source_health.py (new, 20 tests, 1 needs the database)
- .handover/pex17s-build.md

Wiring files touched: none

Tests run and result:
- `python3 -m unittest discover -s ops/tools/tests`: pass. "Ran 161 tests in 3.847s / OK" (28 of them new)
- `python3 ops/tools/opscheck.py source-health`: pass. "OK: 36 list rows, 15 config sources, 10 database sources checked, 0 problem(s), 5 known gap(s)"
- `python3 ops/tools/opscheck.py validate`: pass. "OK: 10 data files checked, 0 problem(s)"
- `pytest tests/test_source_health.py` in services/discovery: pass. "19 passed, 1 skipped". The skipped one is `test_source_run_history_runs_on_postgres`: not run, needs the database (DISCOVERY_TEST_DATABASE_URL). Not counted as passed.
- Also, as a check that monitor.py still imports and works for its other users: `pytest tests/test_source_health.py tests/test_schedule.py tests/test_basics.py`: "33 passed, 10 skipped"; and `pytest tests/test_cli.py tests/test_review_regressions.py tests/test_extract_local.py`: "118 passed, 11 skipped". The skips are the database tests (need DISCOVERY_TEST_DATABASE_URL), not run here. These two runs were before my last added test (the raise/resolve helper); the final run of my own file is the "19 passed, 1 skipped" line above.
- Typecheck and lint: the discovery package has no Python lint or typecheck setup. `py_compile` of monitor.py passes.
- Extra check, not committed: I ran the three history queries and the mismatch queries once on a throwaway local Postgres 16 with stub tables using the real column names. They ran correctly, and the output matched made-up runs (window, old success, failed run, tick, dry run and other-city runs excluded). That scratch server is stopped and deleted. It is not a replacement for the real database test above.
- No CI, no workflow run.

Self-check against the brief:
- "The check fails on a planted mismatch": `PlantedMismatches`, `Feeds` and `KnownGaps` tests each change one thing in a made-up tree and assert the named error. `RealTree.test_planted_mismatch_in_a_copy_of_main_fails` copies the real list, config, seeds and migrations, switches Ticketsasa on in the config while the list says waiting, and asserts the failure. Checked first that the unplanted copy is clean.
- "and passes on main": `python3 ops/tools/opscheck.py source-health` exits 0 on this tree (output above). `RealTree.test_passes_on_main` asserts it.
- "per-source yield and last success in the night report": the functions exist and are tested (offline, and once on Postgres by hand). The report itself (`schedule.py`) still has to call them: see below. So this half is built but not yet shown in the report.

Known limits:
- Passing on main depends on 5 known gaps in `KNOWN_GAPS` (opscheck.py). Each prints on every run with its reason and the fix. The check fails once a gap is fixed until its line is removed, so the list cannot go stale. The 5 gaps (real, found on main):
  1. migration b08_03 seeds a `partner` source and the list has no row for it.
  2. migration b28_01 seeds `tilly_finder` and the list has no row for it.
  3. `submissions`: the database says licence `public_page` (on purpose, migration b31_02), the list says `venue`.
  4. `submissions`: the database says risk tier 2, the list says 1.
  5. `vendor.apify` (vendor importer, migration b27_01) against `vendor:apify` (discovery config and its CLI help): the same source spelled two ways, so the writer would make a second `sources` row.
- The crosswalks `CONFIG_TO_LIST` and `DB_TO_LIST` are my reading of which list row each source stands for. Two are judgement calls: `rss:organisers` maps to `ical-venues` ("iCal and RSS feeds"), and the `poster:*` and `submissions:form` sources map to `submissions`. Nilay or the curator should confirm.
- The check reads only `insert into sources` in migrations, not later `update sources`. None exists today.
- The risk rule is one-way on purpose: the config may call a source riskier than the list does (for example `ig:business_discovery` says medium, list says tier 1), but never safer.
- The mismatch alert expects `config_ids` of every city file, since the database rows are shared. With a second city file, pass both.
- `source_mismatch` will show as a warning on a fresh database until the writer's first run makes its rows. It clears on the next tick.
- Process slip: once I edited a test file through a shell heredoc (python) instead of the Edit tool, against the brief. The content is committed and correct. I used Edit and Write for everything else.

What is left or risky (files outside my list; the exact change):
1. `services/discovery/src/discovery/schedule.py`, `Scheduler.finish_night` and `render_night`: to put yield and last success in the night report, add in `finish_night`: `health = source_health(source_run_history(self.db, self.city.id, [s.id for s in self.city.sources if s.enabled], now), [s.id for s in self.city.sources if s.enabled], now)`; put `"source_health": [asdict(h) for h in health]` in `report`; and in `render_night` append `render_source_health(...)` under a "## Source health" heading (it needs the dataclass rows, or rebuild them from the dict). Import them from `.monitor`. Needs the database to test (the `sched` fixture in `tests/test_schedule.py`). `pbp20` ("N of M sources inside target") edits the same area, so do this wiring in or before that row.
2. Same file, `Scheduler._checks`: call `check_source_agreement(self.alerts, self.db, cid, [s.id for s in <every city's sources>], now)` so `source_mismatch` is raised and cleared each tick.
3. To clear the 5 known gaps: `ops/sources/sources.csv` (add `partner` and `tilly_finder` rows; `submissions` licence `public_page`, tier 2; then add the two new keys to `DB_TO_LIST` and delete the 5 `KNOWN_GAPS` lines in opscheck.py), and the config and CLI help for `vendor:apify` versus `vendor.apify` (`config/cities/nairobi.toml`, `services/discovery/src/discovery/cli.py` line 7).
4. A real database test of `source_run_history` is written but skipped here. Run `tests/test_source_health.py` with `DISCOVERY_TEST_DATABASE_URL` set on the server.

Blocked on (only if blocked): n/a

## Founder said
nothing
