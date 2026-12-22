Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Fixed the 5 majors of review round 1, each with a test (order 2, 5, 1, 3, 4). The scheduler now puts source health in the night report and raises and clears `source_mismatch`.
The check now compares the row the writer will make, and fails on list rows that are on with no reader. The database test inserts every history case.
Files changed: ops/tools/opscheck.py, ops/tools/tests/test_source_health.py, services/discovery/src/discovery/monitor.py, services/discovery/src/discovery/schedule.py, services/discovery/tests/test_source_health.py, services/discovery/tests/test_schedule.py, .handover/pex17s-fix1.md
Wiring files touched: services/discovery/src/discovery/schedule.py (finish_night, render_night, _checks, new `_config_source_ids`)

Tests run and result:
- `python3 -m unittest discover -s ops/tools/tests`: pass. "Ran 174 tests ... OK"
- `python3 ops/tools/opscheck.py source-health`: exit 0. "OK: 36 list rows, 15 config sources, 10 database sources checked, 0 problem(s), 19 known gap(s)"
- `python3 ops/tools/opscheck.py validate`: exit 0. "OK: 10 data files checked, 0 problem(s)"
- services/discovery, with a throwaway local Postgres 16 built from supabase/migrations (PostGIS added; Supabase-managed schemas stubbed; the b25 search/ranking migrations failed to apply, which these tests do not touch): `PYTHONPATH=src python3 -m pytest tests/test_source_health.py tests/test_schedule.py tests/test_basics.py` with DISCOVERY_TEST_DATABASE_URL set: pass. "48 passed in 2.26s". The `pg` test and the two new `sched` tests RAN.
- Same command without the database: "36 passed, 12 skipped" (the 12 are the database tests: not run, needs the database; not counted).
- Both new `sched` tests fail with the schedule.py change stashed, and pass with it.

Findings:
1. Fixed. `finish_night` adds `report["source_health"]`, rendered as "## Source health" from the in-memory rows (aware `now`, saved as `generated_at`); `_checks` calls `check_source_agreement` with every city file's source ids. Tests: `test_the_night_report_has_source_health_with_yield_and_last_success`, `test_source_mismatch_rises_and_clears_on_a_tick` (schedule tests, `sched` fixture).
2. Fixed. `_good_run`: success = finished, not `failed:`, and (errors = 0 or fetched > 0); `errors` is in the history query and the last-good-run subquery. Tests: `test_a_blocked_night_is_not_a_success` and two more (offline), plus the blocked case in the pg test.
3. Fixed. Rule 3 reads SOURCE_KIND and RISK from writer.py (parsed, not imported, not changed) and compares the writer's type, licence and tier with the list row (tier may be stricter, never softer); `medium-high` accepted. Tests: class `WriterRows` (softer medium, softer high, medium-high, connected account with and without a writer kind, submissions form licence, writer file must have both tables) and `test_every_case_of_the_review_is_a_named_gap_on_main`.
4. Fixed. `LIST_ONLY` names the six rows with reasons; any other list row that is on and unmapped fails (`list-only:<key>`); a stale `LIST_ONLY` line fails. Tests: class `ListOnly` (fsq-os on with no reader fails; a LIST_ONLY row passes; stale lines fail; waiting/off is fine).
5. Fixed. The `pg` test `test_source_run_history_and_source_health_on_postgres` inserts runs for: in window, old success, failed (with an older good run), blocked (errors, nothing fetched), unfinished, dry run, tick, other city, no run, budget-stopped; asserts the `source_health` rows. It RAN (see above).

Self-check against the brief:
- Night report has a "Source health" section with yield and last success: the `sched` test reads the stored JSON and the .md file. Ran.
- `source_mismatch` raised and cleared by the tick: `sched` test plants a ghost `discovery:` row, sees the alert, deletes the row, sees it resolved. Ran.
- Blocked night and adapter failure with nothing fetched are not a success: monitor tests plus pg case.
- Each planted case of finding 3 fails the check or is a named gap: 14 new gaps, one id each (list below); a test pins ten of them on main and the planted-tree tests fail on made-up cases.
- `fsq-os` on with no reader fails; a LIST_ONLY row passes: two tests.
- pg test asserts every case of finding 5: yes, and it ran.
- `source-health` and `validate` exit 0: pasted above.

Known limits:
- The 14 gaps below are real differences today. I did not loosen the rule and did not edit the list, config or writer. Each is in `KNOWN_GAPS` with its fix; the check fails when one is fixed until its line is removed.
- The database tests ran on a reduced local build (b25 search and ranking migrations did not apply, as they need pgvector sparsevec); the discovery tables came from the real migrations. The batched server database gate should still run them.
- `finish_night`'s own "ran" test and `source_empty_alert` still treat any finished run as ran (only the new health table uses the blocked-night rule). Not in this round.
- Minors 6 to 11 not done, except: a naive `now` is treated as UTC and `render_source_health` now parses stored `last_success_at` text (finding 9), and the monitor docstring says the checks are wired (finding 10).

What is left or risky (for Nilay):
New known gaps from finding 3 (all need a change outside this part's files):
1. `writer-differs:ticketing:{ticketsasa,mookh,quicket}:risk_tier`: the writer maps `medium` to tier 2; the list says 3. Fix: change the config risk_tier to `medium-high` on those three (maps to 3), then remove the lines.
2. `writer-differs:vendor:apify:risk_tier`: config `high` becomes tier 3; the list says 4. Fix: raise `RISK["high"]` in writer.py to 4, or set the list row to 3.
3. `writer-differs:ig:connected:{db_type,licence_class}`, `fb_page_connected:nairobi:{...}`, `tiktok_connected:nairobi:{...}`: the writer files them as site/public_page; the list row `venue-connected` says venue/venue. Fix: add `ig_connected`, `fb_page_connected`, `tiktok_connected` to writer.py SOURCE_KIND as ("venue", "venue").
4. `writer-differs:ig:business_discovery:db_type`: found while checking; filed as site, the list says social_account. Fix: add `ig_business_discovery` to SOURCE_KIND as ("social_account", "public_page").
5. `writer-differs:{poster:inbox,poster:whatsapp,submissions:form}:licence_class`: public_page against list `submissions` venue. Same fix as the existing `submissions` seed gap: change the sources.csv row to public_page.
`LIST_ONLY` lines (reasons in opscheck.py): ig-watch-list, partner-hotels, business-events, aggregators, press (hand work); venue-sites (not built, an agent task).

Blocked on: nothing.

## Founder said
nothing
