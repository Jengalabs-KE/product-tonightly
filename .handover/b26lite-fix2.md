Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed round-2 majors 1 and 2 only. Held ticket links are skipped in the re-check before any page is counted and get next_check_at = tomorrow. Room counts in-flight readings per tier (L = 6,000).
Files changed: services/discovery/src/discovery/freshness.py, services/discovery/src/discovery/extract.py, services/discovery/tests/test_b26lite.py, .handover/b26lite-fix2.md

| Finding | Change | Test |
|---|---|---|
| 1 (major) | `run_rechecks` checks `fetcher.is_held` before `fetcher.get`; held item logged "skipped: site switched off", next check in 1 day; budget not charged | `test_held_ticket_links_do_not_use_the_recheck_budget_and_leave_the_queue` (budget of 1 page; held item sorts first; the normal item is fetched, budget.fetches == 1, held items leave the due queue). Fails before the fix. |
| 2 (major) | `Extractor._room` sums the estimate per row tier (`case tier when 'L' then 6000 else 300`) for pending and submitted | `test_second_pass_readings_in_flight_count_at_the_large_estimate` (6 L readings, room 7,000, 4 ticks: 1 sent). Fails before the fix (4 sent). |

Tests run and result: `cd services/discovery && uv run pytest -p no:warnings`: pass, 181 passed, 80 skipped (was 179 passed, 79 skipped). Ruff `--select E4,E7,E9,F src tests`: 35 findings, same as base (36 before I removed one unused variable in my test).
Self-check against the brief:
- Each blocker and major has a fix and a test: there were no blockers; majors 1 and 2 are in the table, each test shown failing on the old code (git stash of src) and passing on the new.
- No file outside the list changed: `git diff --stat ab3ea9f..HEAD` touches only services/discovery and .handover.
- Hand-over says finished and is pushed.
Known limits: The `_room` SQL change (case on tier) was run on SQLite only; Postgres tests are skipped here (no Supabase stack). Minors/lows 3-8 not touched, per brief.
What is left or risky: Minors 3 to 7 and low 8 remain open. Run the Postgres tests on the server.

## Founder said
nothing
