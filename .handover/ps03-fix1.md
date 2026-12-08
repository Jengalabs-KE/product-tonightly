Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed review findings 1 to 9 in plan/20-own-data-import-route.md. Each has its rule (sections 2 to 6), its change in section 7 (S2, S4 to S6, S9, S11 to S15, 7.2) and a named test (7.3, new tests 46 to 58; tests 22, 25, 30 and 20 extended) and the 2.13 drill (7.4).
Files changed: plan/20-own-data-import-route.md, .handover/ps03-fix1.md
Wiring files touched: none

Tests run and result:
- `git diff --name-only 05c022b1cd93260bd2f90928c33c44ce13b5fdb3...HEAD`: pass, lists only plan/20-own-data-import-route.md and .handover/ps03-fix1.md.
- `grep -n "^## " plan/20-own-data-import-route.md`: pass, still eight sections (1. Summary, 2. The files you deliver, 3. Source tags, 4. Import steps, 5. Switches, 6. Takedown and purge, 7. Schema and code changes, and tests, 8. Risks).
- grep for the nine names: pass, all nine show (own_pause_hides_events, own_market_off_hides_events, own_event_loses_to_ticketing_source, social_source_trends_only, places_plugin_never_reads_instagram, event_title_scrubbed, urls_lose_query_strings, website_drops_social_profiles, own_on_refuses_non_founder_actor).

Checked against code: findings 1 (writer.py:412 `status_only`), 2 (freshness.py:146 `recheck_url`, :160 `run_rechecks`), 5 (b46_03:148 `voice <> '*'`) and 9 (b08_01:39 `tonightly.actor`) are right as the review says. I did not open the other cited lines; I took them from the review.

Findings:
| Finding | Change (section) | Test name |
| --- | --- | --- |
| 1 pause/opt-out/market-off hides events | 5.1, 5.2, 5.4, S5, S15(a) | `own_pause_hides_events`, `own_market_off_hides_events` (tests 46, 47) |
| 2 no re-check fetches own items | 4.1 step 7 and "Nothing is ever fetched", S13 | `test_recheck_makes_no_request_for_own_item` (48); also drill line |
| 3 event matching, own ranked last, better source replaces | 3.3, 4.1 step 6, S14 | `own_event_loses_to_ticketing_source` (49) |
| 4 scrub event title, venue, location on purge and takedown | 5.4, 6.1, 6.5, S9, S15(b) | `own_event_scrub_after_purge_and_takedown` (56); drill: "check that `events.title`, `events.venue_name`, `discovery_items.title` and `discovery_items.location` hold the fixed 'Listing removed' text" |
| 5 trends earn `talked_about`; self/paid not mentions | 2.2, 3.3, 4.1 step 7, S11 (voices/mentions columns, `refresh_buzz` and `trending_inputs` change) | `own_trend_row_earns_talked_about` (53) |
| 6 social platforms trends only; no `instagram` in places | 2.2, S2 | `social_source_trends_only` (50), `places_plugin_never_reads_instagram` (51) |
| 7 scrub free text, strip URL queries, refuse social links, names caveat | new 2.3, 2.2 tables, 8 | `event_title_scrubbed`, `urls_lose_query_strings`, `website_drops_social_profiles`, `test_free_text_fields_scrubbed` (54) |
| 8 `place_own_ratings` applies the three tests; B09 change | 5.1, 5.2, 5.3, S6, S7, 7.2 | tests 22, 25, 30 now also call the function; test 52 |
| 9 founder staff actor, CLI takes staff id | 5.1, 4 commands, S3, S4 | `own_on_refuses_non_founder_actor` (in test 20) |

Minors and lows also changed because the line was already touched: 10 (drill uses the command line, 7.2 says the console cannot target them), 11 (C6, 4.2, 6.5, test 57), 12 (4.1 step 8, 6.5, test 58), 14 (host check, 4.1 step 6), 15 (item blocks carry place or event ID, S9), 17 (drain in S5), 18 (B09 start-up change in 7.2, S12, test 52), 19 (neutral key `own.instagram.1`), 20 (C4 names candidate confidence 0.8), 21 (C3 and C5 stated as rules), 22 (4.2 key names only), 23 (cache rule in 7.2, test 55).
Left: 13 (keyed review-ID hash as a second excerpt block key) and 16 (new own candidates near removed listings).

Self-check against the brief:
- Findings 1, 3, 6, 7, 9: rule, section 7 change and names are in the file (grep shows all nine names).
- Findings 2, 4, 5, 8: rule, section 7 change and a test in 7.3. New test lines: 48 `test_recheck_makes_no_request_for_own_item`; 56 `own_event_scrub_after_purge_and_takedown`; 53 `own_trend_row_earns_talked_about`; 22/25/30 "also calls `private.place_own_ratings`".
- 2.13 drill line quoted in the table above (finding 4).
- Eight sections present, name-only diff lists only allowed files.

Known limits: Cited line numbers for the S items were kept from the original design; new S13 to S15 and the `staff(id)` reference were not checked against a migration. The `refresh_buzz` change in S11 is a design; the builder must read the latest function definition first.
What is left or risky: findings 13 and 16 (minors). The B02 discovery change (S13, S14) reaches into the discovery service, so step 2.9 needs a small discovery edit as well.

## Founder said
nothing
