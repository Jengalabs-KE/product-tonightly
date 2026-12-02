Check: 2
Fixed: 2
Still open: 0
Tests: pass
1. fixed: freshness.py:180 checks the hold (`_url_held`, through BudgetedFetcher's pass-through to PoliteFetcher.is_held) before `fetcher.get`, so a held link charges no page and gets next_check_at = now + 1 day; test_held_ticket_links_do_not_use_the_recheck_budget_and_leave_the_queue (budget 1, held events sort first, normal item fetched, fetches == 1, held items leave the due queue) fails on the pre-fix code and passes now; no new blocker or major.
2. fixed: extract.py:332-337 sums the estimate per row tier (L = 6,000, else 300) for pending and submitted rows; test_second_pass_readings_in_flight_count_at_the_large_estimate (6 L readings, room 7,000, 4 ticks: 1 sent) fails on the pre-fix code (4 sent) and passes now; no new blocker or major.
