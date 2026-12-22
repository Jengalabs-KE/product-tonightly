# Review: pex17s, round 1

Reviewed: `git diff b93662a6..bb8e7b6c` on `oracle/pex17s` (source-health check, `monitor.py` source health, tests).
Reviewer: a fresh session that did not write this code. Model: opus, effort: high.

```
Round: 1
Findings: 11
Blockers: 0
Majors: 5
1. [major] services/discovery/src/discovery/schedule.py:652 (finish_night), :749 (render_night), :602 (_checks) Half the goal is not delivered: per-source yield and last success are not in the night report, and the `source_mismatch` alert is never raised or cleared, because nothing calls `source_health`, `source_run_history`, `render_source_health` or `check_source_agreement` (schedule.py was outside the part's file list). Fix: a follow-up part with schedule.py in its list (or fold it explicitly into pbp20). The hand-over's wiring works if the table is rendered from the in-memory rows before the JSON write (see finding 9), with an aware `now`; add a scheduler test (the `sched` fixture) that the report has a "Source health" section and the alert rises and clears.
2. [major] services/discovery/src/discovery/monitor.py:277 `_good_run` counts any finished run that did not raise as a success. The scheduler writes `stopped_reason = None` when every fetch got HTTP 403, robots.txt refused, or the adapter failed and found nothing (schedule.py:539-545), so a source blocked every night shows "last success: today, ok" while `source_blocked`/`source_failed` fire for it. Probe: seven blocked nights with found 0 → state `ok`, `days_since_success` 0. pbp20's "N of M sources inside target" would count it as fresh. Fix: success = finished, not `failed:`, and (errors = 0 or fetched > 0); add `errors` to the history query and a test for a blocked night.
3. [major] ops/tools/opscheck.py:903 and :1080 The risk rule uses its own scale (`medium`=3, `high`=4), not the one that reaches the database: the writer maps `medium`→2 and `high`→3 (writer.py:94). When Ticketsasa, Mookh or Quicket are switched on (list tier 3, config "medium") the writer makes a tier-2 row, softer than the list, and the check passes (probe: ticketsasa on in both → PASSES). `vendor:apify` "high" becomes tier 3 against list tier 4. The rows the writer makes are never compared at all: `ig:connected`, `fb_page_connected:nairobi`, `tiktok_connected:nairobi` would get type `site`/licence `public_page` (SOURCE_KIND default) against list row `venue-connected` (`venue`/`venue`); `poster:*` and `submissions:form` get licence `public_page` against `submissions` (`venue`). Fix: compute the row the writer will make from each config source (SOURCE_KIND, RISK, read from writer.py or a shared table) and compare type, licence and tier with the list row exactly as rule 4 does for seeds; accept `medium-high` like the writer.
4. [major] ops/tools/opscheck.py:1065 A source present only in the list passes. Rule 2 only looks at list rows some config source maps to; nothing checks list rows that no config source and no seed stands for. Probe: `fsq-os` switched on with nothing reading it → PASSES. Today six rows are `on` with no reader and no seed (`ig-watch-list`, `venue-sites`, `partner-hotels`, `business-events`, `aggregators`, `press`); some are hand work, but `venue-sites` is owned by agents and no config source maps to it. Fix: a `LIST_ONLY` table naming each list row that is hand-run or not built, with its reason; any other list row with switch `on` that nothing maps to fails.
5. [major] services/discovery/tests/test_source_health.py:205 and :217 The only database test asks for a city with no runs and expects `[]`; the offline test only checks that words appear in the SQL. Neither fails if the window, the `failed:` filter, the last-good-run join, the latest-try query, or the dry-run, tick and other-city exclusions are wrong (for example `not dry_run` turned into `dry_run`, or the `good` clause dropped from the subquery). The yield and last-success numbers rest on untested SQL; the hand-over's Postgres check was by hand and is gone. Fix: in the `pg` test, insert discovery_runs rows for each case (in window, old success, failed, unfinished, dry run, tick, other city, a source with no run) and assert the `source_health` rows.
6. [minor] ops/tools/opscheck.py:1151 A known gap is matched on its id only, so the values behind it can drift unseen. Probe: a migration changing the `submissions` seed to licence `open`, tier 4 still passes as the same two known gaps (`open` would outrank every source in licence_rank). Fix: pin each gap to the exact (theirs, ours) values or the full message, so any change fails.
7. [minor] ops/tools/opscheck.py:969 The seed parser fails open: a seed with no column list, `insert ... select`, quoted identifiers (`"public"."sources"`), and a later `update` or `delete` of a seeded row are all skipped without a word (probes: all PASS). A deleted `tilly_finder` seed still reads as a live known gap. It also takes the last insert of a key, while `on conflict (key) do nothing` keeps the first (probe: false alarm on `osm`). None exists today. Fix: fail closed: any top-level statement that writes `sources` and that the parser cannot read is an error; with `do nothing`, the first insert wins.
8. [minor] services/discovery/src/discovery/monitor.py:379 `source_mismatch_alert` reads every writer-made row of every city but the scheduler only knows its own city's config, so with a second city file every other city's source reads as "not in the config" and the alert never clears. Fix: scope the rows to the city (or have the scheduler load every city file) and test with two cities.
9. [minor] services/discovery/src/discovery/monitor.py:282 and render_source_health Odd input crashes: a naive `now` raises `TypeError` (naive and aware compared), and rendering rows rebuilt from the stored JSON report raises `AttributeError: 'str' object has no attribute 'astimezone'` (probe), so the table cannot be re-rendered from `discovery_nights.report`. Fix: treat a naive `now` as UTC and parse `last_success_at` with `_utc` before rendering.
10. [minor] services/discovery/src/discovery/monitor.py:23 and :26 The module docstring lists `source_mismatch` as a check and says "The report itself is written in schedule.py, which calls these"; nothing calls them yet. Fix: say they are not wired until finding 1 is done.
11. [minor] ops/tools/opscheck.py:1003 `_load_config_sources` keys config sources by id across all city files, so a second city file with the same id silently replaces the first (its `enabled` and `risk_tier` win). Fix: error on a repeated id with different settings, or key by (city, id).
Tests: pass
Verdict: fix needed
```

## Was the round earned (decision 144 (6))

| Needed | Found | Verdict |
| --- | --- | --- |
| Definition of done with a test per edge case | Self-check against the brief; one planted test per rule in `ops/tools/tests/test_source_health.py`; monitor edge cases tested offline | Earned. The SQL edge cases have no test that can fail (finding 5) |
| Builder's targeted tests pasted | Yes, with skip counts and the DB test marked not run | Earned |
| Self-check with known limits | Yes: five gaps, two judgement-call mappings, no `update sources`, wiring left | Earned |

## Goal and "Done when"

| Line | Verdict | Proof |
| --- | --- | --- |
| The source list, the database's sources and the city config must agree | Partly met | Seeds against the list and config against the list work; 12 of 12 rule-breaking mutants are caught by the tests. The rows the writer makes are not compared (finding 3) and list-only rows pass (finding 4) |
| Per-source yield and last success in the night report | Not met | Functions exist and render, but nothing in `schedule.py` calls them (finding 1); "last success" counts blocked nights (finding 2) |
| The check fails on a planted mismatch | Met | `RealTree.test_planted_mismatch_in_a_copy_of_main_fails` passes; my probes caught 3 planted cases; 12 mutants of `opscheck.py` killed |
| ... and passes on main | Met | `opscheck.py source-health` exits 0 on this branch, and on current `origin/main` (09eab08, read-only worktree) with the same 5 known gaps |

## The five known gaps

All five are real (checked in the migrations, the list, the config and the vendor importer):

| Gap | Real? | Note |
| --- | --- | --- |
| `partner` seed, no list row | Yes | b08_03 line 33 |
| `tilly_finder` seed, no list row | Yes | b28_01 line 247 |
| `submissions` licence `public_page` against list `venue` | Yes | b31_02 line 12, on purpose |
| `submissions` tier 2 against list 1 | Yes | b31_02 line 12 |
| `vendor.apify` against `vendor:apify` | Yes | vendor importer defaults to `vendor.apify`; discovery config and `cli.py:7` purge help use `vendor:apify`. `discovery purge-source --source vendor:apify` would purge the writer's row, not the imported vendor data: worth fixing soon for takedowns |

A new mismatch on another key or column is not hidden (gaps are matched by exact id). A changed value on one of these same ids is hidden (finding 6).

## Crosswalks

`CONFIG_TO_LIST` names all 15 config sources and `DB_TO_LIST` all 8 mapped seeds; stale or missing entries fail (tested and mutant-checked). The two judgement calls (`rss:organisers` → `ical-venues`, `poster:*`/`submissions:form` → `submissions`) read right against the list's own wording. `submissions` (seed) and `submissions:form` (config) become two `sources` rows; the spelling rule does not see it because the names differ. Whether that is one source or two is for the curator.

## What I ran

```
$ timeout 900 python3 -m unittest discover -s ops/tools/tests
Ran 161 tests in 4.025s
OK

$ timeout 900 python3 ops/tools/opscheck.py source-health
(5 "known gap" lines)
OK: 36 list rows, 15 config sources, 10 database sources checked, 0 problem(s), 5 known gap(s)

$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 10 data files checked, 0 problem(s)

services/discovery$ PYTHONPATH=src timeout 900 python3 -m pytest tests/test_source_health.py tests/test_schedule.py tests/test_basics.py -q -rs
33 passed, 10 skipped
SKIPPED [1] tests/test_source_health.py:204: needs DISCOVERY_TEST_DATABASE_URL
SKIPPED [9] tests/test_schedule.py: needs DISCOVERY_TEST_DATABASE_URL
```

DB tests not run: no `DISCOVERY_TEST_DATABASE_URL` here. A skip is not a pass; the batched server database gate follows.
The package is not installed in this container, so I ran it with `PYTHONPATH=src` after `pip install` of its three
pinned runtime packages (trafilatura 2.4.0, psycopg 3.3.9, tzdata).

Also run (scratch files only, nothing committed): the source-health check against a read-only worktree of
`origin/main`; 11 planted probes on a copy of the real tree; 12 mutants of the check's rules against
`test_source_health.py` (all killed); 3 probes of `monitor.source_health` (blocked nights, stored-report render,
naive `now`). No CI, no workflow runs.

## Rules

No secrets, no personal data (made-up sources and `example.org` sites only), no `main` change, no vendor name in the
build's own commits. Commits are by Jenga Labs with the part token.
