# Review: pex17s, round 2

Reviewed: the fix diff `git diff 44136d13..e6b20bf0` on `oracle/pex17s` (`ops/tools/opscheck.py`,
`services/discovery/src/discovery/monitor.py`, `schedule.py` and their tests).
Reviewer: a fresh session that did not write this code and did not do round 1. Model: opus, effort: high.

```
Round: 2
Findings: 7
Blockers: 0
Majors: 1
1. [major] ops/tools/opscheck.py:1233 (gap matched by id) and :897-918 (the 14 new gaps) A changed value hides behind a gap id, and the fix for round 1 major 3 now rests on 14 such gaps. Probes on a scratch copy, all PASS with "0 problem(s), 19 known gap(s)": ticketsasa config risk "medium" -> "low"; vendor:apify "high" -> "low"; writer RISK "medium" -> 1; writer SOURCE_KIND poster licence -> "open"; writer adds ig_connected as ("feed", "open"). So the promised rule "the tier may be stricter than the list, never softer" can be got round by a normal config edit on four sources, and six sources can be given licence "open" (which outranks every source) unseen. Fix: pin each gap to its exact values (for example store (ours, theirs) with the gap and compare, or put the values in the problem id), so any change fails; this also closes round 1 minor 6.
2. [minor] ops/tools/opscheck.py:1039 and :1162 `writer_tables` fails open on some shape changes: a later `SOURCE_KIND["luma"] = ("site", "open")` or `RISK.update({"high": 1})` in writer.py is not seen (probes PASS), and the fall-back ("site", "public_page") at :1162 is a copy of writer.py:249, so changing the writer's default passes (probe PASS). An annotated or computed table does fail closed (ValueError, good). Fix: error on any other top-level statement in writer.py that names SOURCE_KIND or RISK, and read the default from writer.py (or move the tables and the default into one module both use).
3. [minor] services/discovery/src/discovery/schedule.py:651 `check_source_agreement` runs before `for a in out: self.alerts.raise_(a, now)`. If it raises (its two queries or the alert write), the whole `checks` step is rolled back: that tick's optout_violation (critical), breaker and budget alerts are not raised and its resolves are undone (only `tick_step_failed:checks` is raised). Fix: call it after the raise loop, in its own try, or as its own `step("sources", ...)` in `tick`.
4. [minor] services/discovery/src/discovery/schedule.py:707 Source health is computed inside `finish_night` before the report is written, with no guard: if `source_run_history` raises, the whole night report is lost and retried every tick until the fault is fixed. Fix: wrap it; on error write the report with `source_health: null` and a line saying why.
5. [minor] services/discovery/src/discovery/schedule.py:656-667 Round 1 minor 8 is only partly fixed now it is live. Other cities are read from `CONFIG_DIR`, not the folder this city was loaded from; a city file that fails to load is skipped without a word, so its rows read "not in the config" in every other city's alert with no reason given; a city file added before its own scheduler has run puts all its ids under "no database row" in every other city's `source_mismatch` alert until it runs; and each city raises the same database-wide alert under its own key. Fix: report a skipped file in the alert text, check "no database row" and "row not linked" only for this city's own sources, and add a two-city test.
6. [minor] ops/tools/opscheck.py:897-918 The fix text of the `writer-differs` gaps ("change the config ..., then remove this line") is not enough. The writer makes a `sources` row for every config source, on or off (writer.py:243), and never changes the type, licence or tier of a row it already made (writer.py:253-262). On any database where the scheduler has run, the rows already have tier 2 or site/public_page; after the suggested fix the check passes while the rows stay wrong. Fix: say in each fix that the existing row needs an update (a migration), or have the writer bring type, licence and tier in line on every run.
7. [minor] services/discovery/tests/test_source_health.py:264 The pg test's blocked, dry-run, tick and other-city runs all fall inside the window, so the window query returns them and Python's `_good_run` filters them. Removing `and (coalesce(errors, 0) = 0 or fetched > 0)` from the last-good-run subquery (monitor.py:317), or `{base}` inside that subquery (monitor.py:333), is not caught. Probe (the test's own cases and assertions, the same SQL run on SQLite): both mutants keep every assertion passing, while a good run 20 days ago followed by a blocked night (or a dry run) 10 days ago then reads "never succeeded". Fix: add a source with an old good run and a newer blocked run, both outside the window, and one with a newer dry run outside the window.
Tests: pass
Verdict: fix needed
```

## Round 1 majors

| # | Round 1 major | Verdict | Proof |
| --- | --- | --- | --- |
| 1 | Night report lacked per-source yield and last success; `source_mismatch` never raised or cleared | Fixed | `finish_night` (schedule.py:706-715) builds `source_health` from the in-memory rows with the scheduler's aware clock and stores `generated_at`; `render_night` (schedule.py:786-789) renders "## Source health" from the in-memory or stored rows (stored text is parsed by `_utc`); `_checks` calls `check_source_agreement` every tick. The two `sched` tests check the section and the rise and clear; they are database tests and did not run here (no database) |
| 2 | A blocked night counted as a success | Fixed | `_good_run` (monitor.py:277) needs errors = 0 or fetched > 0; the history query carries `errors` and the subquery uses the same rule. Three offline tests pass here. Gap in the test only: finding 7 |
| 3 | The check did not compare the writer's row with the list row | Fixed in the rule, open through the gaps | Rule 3 (opscheck.py:1150-1173) builds type, licence and tier from writer.py's own SOURCE_KIND and RISK and compares them; `medium-high` is accepted. But 14 of the differences it finds are gap lines matched by id, so a further change on those sources passes (finding 1) |
| 4 | A list row switched on with nothing reading it passed | Fixed | Probes: `fsq-os` switched on fails with `list-only:fsq-os`; a new `on` row `probe-new` fails. Stale LIST_ONLY lines fail (tests in class `ListOnly`) |
| 5 | The database test could not fail on wrong SQL | Fixed, with a gap | The pg test now inserts ten cases and asserts every `source_health` field that matters. Run on SQLite with the same SQL, it fails for round 1's own examples (`not dry_run` turned into `dry_run`; the `failed:` clause dropped from the subquery) and for a dropped trigger filter. Two subquery mutants still pass (finding 7) |

## The 14 new known gaps

All 14 are real differences on the current tree, not a loosened rule: rule 3 compares type and licence exactly and
lets the tier only be stricter. Checked against writer.py:83-94 and sources.csv:

| Gap | Real? |
| --- | --- |
| ticketsasa, mookh, quicket risk_tier | Yes: config "medium" -> writer tier 2; list tier 3 |
| vendor:apify risk_tier | Yes: config "high" -> writer tier 3; list tier 4 |
| ig:connected, fb_page_connected:nairobi, tiktok_connected:nairobi db_type and licence_class (6) | Yes: no SOURCE_KIND entry, so site/public_page; list `venue-connected` says venue/venue |
| ig:business_discovery db_type | Yes: no SOURCE_KIND entry, so site; list says social_account |
| poster:inbox, poster:whatsapp, submissions:form licence_class | Yes: writer form/public_page; list `submissions` says venue |

Each is matched by its id only, so the values behind it can change unseen (finding 1).

## The builder's stated limit

`finish_night`'s "ran" set and `source_empty_alert` still count any finished run. This breaks no promised rule:
"ran" there feeds `not_finished` ("the night did not reach these sources"), and a blocked night did reach the source;
`source_blocked` or `source_failed` is raised for it in the same run. `source_empty_alert` only fires after three
nights that found items, so a blocked night before it suppresses it rather than faking it. Not a finding.

## Round 1 minors touched by the fix

Minor 9 (naive `now`, stored-report render) is fixed: `source_health` and `render_source_health` treat a naive `now`
as UTC and `_utc` parses stored text. Minor 10 (docstring) is fixed. Minor 8 is live now and only partly fixed
(finding 5). Minor 6 is now the major of this round (finding 1). Minors 7 and 11 were not in scope and are unchanged.

## What I ran

```
$ timeout 900 python3 -m unittest discover -s ops/tools/tests
Ran 174 tests in 3.958s
OK

$ timeout 900 python3 ops/tools/opscheck.py source-health
(19 "known gap" lines)
OK: 36 list rows, 15 config sources, 10 database sources checked, 0 problem(s), 19 known gap(s)    exit 0

$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 10 data files checked, 0 problem(s)    exit 0

services/discovery$ PYTHONPATH=src timeout 900 python3 -m pytest tests/test_source_health.py tests/test_schedule.py tests/test_basics.py -q -rs
36 passed, 12 skipped
SKIPPED: 1 in tests/test_source_health.py, 11 in tests/test_schedule.py: needs DISCOVERY_TEST_DATABASE_URL
```

Database tests: not run, no database. `DISCOVERY_TEST_DATABASE_URL` is not set, Docker has no daemon here, and the
local Postgres 16 has no PostGIS, so the real schema cannot be built. The 12 skips (the pg source-health test and
the two new `sched` tests among them) are not passes; the batched server database gate follows. Installed for the
run: the package's pinned runtime packages (trafilatura 2.4.0, psycopg 3.3.9, tzdata) and pytest.

Also run (scratch files only, nothing committed): 14 probes of `opscheck source-health` on a copy of the tree
(findings 1, 2 and the round 1 major 4 check); 7 SQL mutants of `source_run_history` against the pg test's own
cases and assertions on SQLite (finding 7 and the round 1 major 5 check). No CI, no workflow runs.

## Rules

No secrets, no personal data (made-up `pextest:` sources), no hard-coded machine paths in the fix. No `main` change;
no workflow added or changed. Commits by Jenga Labs.
