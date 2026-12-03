Status: finished
Model and effort I ran as: fable, medium

What I did: closed the two majors left open by the targeted check (`.review/plb43-c1.md`), each with unit and database tests.
A shared phone or website now joins two records only when the names match, and it is counted over the whole run.
An unsure twin of a removed or held place now goes to review and is never pinned.

Files changed:
- services/ingest/tonightly_ingest/match.py
- services/ingest/tonightly_ingest/osm.py
- services/ingest/tests/test_match.py
- services/ingest/tests/test_osm_load.py
- services/ingest/README.md (the two lines on the contact rule and on what goes to review)
- .handover/plb43-fixz.md (new)

Wiring files touched: none

Behind main: `git rev-list --left-right --count origin/main...HEAD` gave `43 23` at the start (43 behind, 23 ahead: the 22 of oracle/plb43 plus my first commit). Not far behind for this part: the brief says `services/ingest` was the same on main and on oracle/plb43 on 3 Dec. Main was not merged. Started from oracle/plb43 at 96e0480.

Finding table:

| Finding | Change | Test |
|---|---|---|
| 2 (1) [major]: "KFC" and "KFC Sarit Centre" 220 m apart merge on a site held once each side | `match.py`: new `NAME_CONTACT = 0.85`. The contact rule in `verdict()` is now `NAME_CONTACT <= n < NAME_STRONG` (was `0.6 <= n`). A name that only shares a start with the other (score 0.80) is no longer merged on a contact; it goes to review. | unit: `test_shared_site_does_not_merge_a_branch_suffix_name`. database: `test_branch_suffix_with_a_shared_site_is_not_merged` (probe `p_major_single_run`, run and rerun) |
| 2 (2) [major]: on a later run a chain site looks unique, because joined places and linked OSM venues were not counted | `match.py`: `match()` takes `all_osm` and `all_others`, used only to count contacts. `osm.py`: one query (`PLACES_SQL`, `place_venues`) reads every place in the box once and gives the match targets and the full list; `load_osm` passes every OSM venue of the extract and every place in the box. | unit: `test_contacts_are_counted_over_joined_places_too`. database: `test_later_run_does_not_merge_a_new_branch_on_the_chain_site` (probe `p_major_rerun`), `test_phone_held_by_a_joined_place_is_no_proof_on_a_later_run`, `test_phone_held_by_a_linked_osm_venue_is_no_proof_on_a_later_run`, with the control `test_unique_phone_joins_a_spelling_variant` |
| A [major]: an unsure match to a removed or held place is pinned | `match.py`: an unsure pair is never put in `skipped`; it goes to `unsure` with reason `weak_match_blocked`. `osm.py`: only `skipped` (match grade) is pinned; the review entry names the place with `"removed_or_held": true` and has `match_id` null, so a removed or held place is never the merge target. | unit: `test_unsure_twin_of_removed_place_is_not_pinned`, `test_twin_of_a_removed_place_is_skipped_not_new` (165 m case changed). database: `test_unsure_twin_of_removed_place_goes_to_review_and_is_not_pinned` at 421 m and 190 m (probe `p_swallow_same_name_branch`, run and rerun), `test_unsure_twin_of_held_place_is_not_merged_after_the_hold_lifts` (probe `p_swallow_suffix_branch_then_hold_lifted`: held run, takedown rejected, rerun) |
| Blocker (removed venue returns as new) | not touched | the three existing tests still pass |

What I changed against the earlier attempt's diff (I checked it against the findings):
- It read the places twice (targets, then all places). I read them once and split the list. Same result, half the database work on a full city.
- Its database tests did not cover the run-wide count. The probe `p_major_rerun` alone cannot prove it, because the new name rule already stops "KFC" / "KFC Sarit Centre". So I added two database tests with a spelling-variant name that passes the name rule: one where only the joined place shows the phone is shared, one where only the linked OSM venue shows it. Both failed before the fix.
- Two old tests used a branch-suffix name as the "looser name" a contact may confirm ("Fixture Rooftop Lounge Westlands" / "Fixture Rooftop", "Fixture Roof" / "Fixture Roof Terrace"). That is the case the founder's rule forbids, so both now use a spelling variant ("Fixture Ruftop" / "Fixture Rooftop", "Fixture Fryd Chikn" / "Fixture Fried Chicken").

Tests run and result:

Database: local Postgres 16 + PostGIS 3.4.2 + pgvector 0.6.0 (the same as the check used), throwaway database. All 43 files of `supabase/migrations/` applied from a scratch copy, with a scratch shim for the Supabase-only parts (roles, `auth`, `storage`, `realtime`, `vault`), `sparsevec` changed to `text` and `hnsw.iterative_scan` dropped. No repo file changed for this. Python 3.13, `requirements-dev.txt`. Docker does not run in this session, so `bin/run.sh` was not used.

1. Untouched code, `DATABASE_URL=... PYTHONPATH=services/ingest python -m pytest services/ingest/tests -rs`: pass
```
collected 66 items
============================== 66 passed in 1.42s ==============================
```

2. New tests on the old code (the failing-before run): 11 failed, as they should
```
..........................................F.FFF...............FF.FFFFF.. [ 93%]
.....                                                                    [100%]
test_match.py:209: assert ({'matched': 0, 'new': 0, 'unsure': 0} ...) == ({'matched': 0, 'new': 0, 'unsure': 1}, [])   (165 m twin skipped)
test_match.py:232: assert {'matched': 1..., 'unsure': 0} == {'matched': 0..., 'unsure': 1}   (KFC / KFC Sarit Centre merged)
test_match.py:253: TypeError: match() got an unexpected keyword argument 'all_others'
test_match.py:269: unsure twin of a removed place skipped, not sent to review
test_osm_load.py:321: assert {'matched': 1} == {'unsure': 1}   (p_major_single_run)
test_osm_load.py:345: LoadReport(loaded=2, matched=1, new=0, unsure=0, refreshed=1, ...).matched == 0   (p_major_rerun)
test_osm_load.py:378: same, phone held by a joined place
test_osm_load.py:396: same, phone held by a linked OSM venue
test_osm_load.py:413: assert {'skipped_removed': 1} == {'unsure': 1}   (p_swallow_same_name_branch, 421 m)
test_osm_load.py:413: assert {'skipped_removed': 1} == {'unsure': 1}   (the same at 190 m)
test_osm_load.py:447: assert {'skipped_removed': 1} == {'unsure': 1}   (p_swallow_suffix_branch_then_hold_lifted)
11 failed, 66 passed in 1.86s
```

3. After the fix, `DATABASE_URL=... PYTHONPATH=services/ingest python -m pytest services/ingest/tests -rs`: pass, none skipped
```
collected 77 items

services/ingest/tests/test_categories.py ......................          [ 28%]
services/ingest/tests/test_load.py .                                     [ 29%]
services/ingest/tests/test_match.py ........................             [ 61%]
services/ingest/tests/test_osm.py .....                                  [ 67%]
services/ingest/tests/test_osm_cli.py ..                                 [ 70%]
services/ingest/tests/test_osm_load.py ................                  [ 90%]
services/ingest/tests/test_overture.py ....                              [ 96%]
services/ingest/tests/test_rls.py ...                                    [100%]

============================== 77 passed in 1.62s ==============================
```

4. `ruff check tonightly_ingest tests` (in services/ingest): pass
```
All checks passed!
```

No GitHub Actions or CI were run.

Self-check against the brief:
- "KFC" and "KFC Sarit Centre" 220 m apart sharing a site are not merged: yes. They go to review with the shared contact shown; the rerun leaves the entry waiting. Unit test and the `p_major_single_run` database test.
- A later run does not merge a new branch through a contact earlier joins made look unique: yes. `test_contacts_are_counted_over_joined_places_too` and the `p_major_rerun` database test (run 2: `refreshed 1, new 1`, nothing from OSM on "KFC Sarit Centre"), plus the two spelling-variant database tests that prove the count alone.
- An unsure twin of a removed place is not pinned and goes to review, on run and rerun: yes. Run: `unsure 1`; rerun: `waiting 1`; no `place_external_ids` row; `match_id` null; one review entry; the place is still removed.
- An unsure twin of a held place is not pinned, and not merged after the hold lifts: yes. Held run: `unsure 1`; after the takedown is rejected: `waiting 1`, no OSM source and no OSM value on "Chicken Inn".
- A "match" grade twin of a removed or held place is still skipped, never new: yes. `test_removed_overture_place_is_not_resurrected_by_first_osm_run`, `test_removed_osm_place_is_not_resurrected_under_a_new_osm_id` and `test_osm_twin_of_a_held_place_adds_nothing` pass unchanged.
- Fixture counts unchanged (7 loaded, 3 matched, 2 new, 2 unsure): yes. `test_osm_joins_overture_one_record_per_venue` passes unchanged.
- Only listed files changed and main not merged: yes. `git diff --stat origin/oracle/plb43...HEAD` lists the five ingest files above and this hand-over. No merge commit.
- The hand-over says `Status: finished` and is pushed: yes.

Known limits:
- A very short suffix still counts as the same name. "Java House" / "Java House 2" scores about 0.91, so a unique shared contact can still join them within 250 m. Names at 0.92 or more join within 150 m on the name alone, as before. The name scoring itself was not in this part.
- A near name (0.75 or more) within 60 m is still a match with no contact, as before. So "KFC" and "KFC Sarit Centre" 50 m apart are one venue. Not changed.
- Contacts are counted inside the area's box only. A branch just outside the box is not counted.
- The place side is counted from the phone and website each place shows now, not from every source's stored value. Hidden places (merged duplicates) are counted too. Both err on the safe side: fewer automatic joins, never a wrong one.
- A branch 220 m from another with no proof (probe `p_major_rerun`) loads as its own new place, not a review entry. The check accepted this as the safe side.
- A true twin of a removed place that is only an unsure match (for example 165 m off) is no longer skipped without asking. It waits in review with `removed_or_held: true`. If a reviewer publishes it, the removed venue is back. This is the trade the check asked for.
- Minor B (a removed duplicate takes the OSM twin from the live place) is not in this part and is unchanged.

What is left or risky:
- The review screen should show `evidence.possible_place.removed_or_held` and the reason `weak_match_blocked`, so a reviewer does not bring back a venue we took down. On this branch nothing outside `services/ingest` reads these fields. That work is outside this part's files (admin app; I did not look at main for it).
- The targeted check should rerun the probes of `.review/plb43-c1.md`. Expected now: `p_major_single_run` `unsure 1`; `p_major_rerun` run 2 `refreshed 1, new 1`; `p_swallow_same_name_branch` `unsure 1` then `waiting 1`; `p_swallow_suffix_branch_then_hold_lifted` `unsure 1` then `waiting 1`; `p_unsure_to_removed` now `unsure 1` (was `skipped_removed 1`).
- No migration and no wiring file was needed.

## Founder said
nothing
