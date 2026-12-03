# Targeted check of the Explore spec fix (pex02), c1

Check: task `pex02`, spec `docs/product/20-explore-and-things-to-do.md`, branch `oracle/pex02-fix1-mac`, head `db1b7f6`. Fix commits `d87a3ff` and `db1b7f6`, against `2c1b8cc` (the commit before the fix). Done by a fresh session that did not write the fix. Report only; the spec was not changed.

Result: **fix needed** (1 new major; all 20 round 1 findings fixed).

What I checked against:
- `.review/pex02-r1.md` and `.handover/pex02-fix1.md`.
- The plan of record for `pex` rows: `plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md` on `origin/oracle/tonightly-explore-plan-mac`. The joined plan `plan/PLANSY-BUILD-PLAN-2026-12-03.md` (`origin/oracle/plansy-bplan-plan-mac`, line 15) names that file "the plan of record for `pex` rows".
- `docs/product/08-places-data-plan.md` (hard rule 1).
- `origin/main` for every built name the spec leans on.

## Round 1 findings

| Finding | Severity | Fixed / still open / new | Evidence |
| --- | --- | --- | --- |
| 1. Refused hosts not listed | major | Fixed | Spec 384-391: full list by family, subdomains and every hop, short links never followed. 393-397: the gap in the built reader is named and given to `pex45`, `pex47`, `pex82`, `pex39`. The "eight hosts" claim matches `services/agents/src/live/page-reader.ts:60` on `origin/main` |
| 2. Collectors could read social "own pages" | major | Fixed | Spec 110, 114 ("own websites"), 117 (no collector reads a refused host; social-only operators come from a claim, a team entry or the official API), 638 |
| 3. No allow-list | major | Fixed | Spec 362-363, 371-382 (`tilly.reader`, `pex45`); open point 776. Agrees with the plan, line 138 ("Only pages already on our allow-list") |
| 4. Novelty seen-history had no consent row | major | Fixed | Spec 198, 206, 509 (`ranking.item_seen` under Personalisation; off means "new this week" only), 569 |
| 5. Affinity computed with consent off | major | Fixed | Spec 504, 516 (skip and delete in the same request; tests in `pex32`), 621, 634, Ask 7 at 734 |
| 6. Personal reasons could name a sensitive tag | major | Fixed | Spec 306-312 (each taste code excludes sensitive targets), 345 (`ranking.sensitive` list; six codes; test per code in `pex34`) |
| 7. Affinity could learn faith | major | Fixed | Spec 518, 568, 634 |
| 8. Purge did not cover new tables | major | Fixed | Spec 559, 580, 586-602 (every new table; purge may delete from `item_rechecks`; removal by item and venue; `pex39` tests each) |
| 9. `leftOut` on a shared Plan | minor | Fixed | Spec 245, 259, 348, 742, 747 |
| 10. `point` could carry the device position; stored in `agent_runs` | minor | Fixed | Spec 225, 243-244, 507-508 |
| 11. 12:61 timestamps | minor | Fixed (superseded) | Spec 527-546: the scheme is gone; every timestamp is a real time |
| 12. "Tomorrow" on the switch | minor | Fixed | Spec 162, 222, 702; open point 775 |
| 13. Weekend end and early-morning Today | minor | Fixed | Spec 144, 159-160, 166-172 |
| 14. Reason order and the Asks | minor | Fixed | Spec 330-344 place all 27 codes. I re-walked the reasons in Asks 1-10 (650-769) against the night and day orders; each matches |
| 15. Indoor, outdoor and kids facts by kind | minor | Fixed | Spec 199, 209, 562 |
| 16. Intro facts and who writes the intro | minor | Fixed | Spec 366-367, 695, 709, 747 |
| 17. Source of travel minutes | minor | Fixed | Spec 207-208 (straight-line estimate in code, no outside call) |
| 18. Ask 2 consent, Ask 10 live search | minor | Fixed | Spec 659, 761, 764-765 |
| 19. No rule-by-rule self-check | minor | Fixed | Spec 12-25 |
| 20. Who reads and writes the personal tables | minor | Fixed | Spec 568-571 |

Migration names (last commit). The six names in spec 537-543 match the plan of record exactly (`pex20` `20261206120000_pex_01_activities.sql`, `pex24` `..._121000_pex_02_dayparts.sql`, `pex25` `..._122000_pex_03_city_settings.sql`, `pex30` `20261207120000_pex_04_explore.sql`, `pex32` `..._121000_pex_05_affinity.sql`, `pex33` `..._122000_pex_06_city_context.sql`; plan lines 404-418). The joined plan names four of them and says "a migration" for `pex25` and `pex33` (lines 809-837); no conflict. The plan puts `ranking.explore()` in `pex30` (line 415), as the spec now does. No migration dated 6 or 7 Dec exists on `origin/main` or any origin branch; the newest on main is `20261205130000`. The four files the spec adds (`pex31`, `pex45`, `pex46`, `pex50`) are not in the plan's rows; open point 774 says so.

Built names checked on `origin/main` (all found): `discovery_rechecks`, `agent_tool_calls`, `private.b28_month_reserve`, `private.b28_budget_reserve`, `buzzText`, `buzzAllowedWith`, `ranking.momentum`, `place_field_values`, `place_docs`, `event_sources`, `place_sources`, `discovery_item_sources`, `purge_runs`, `ask_texts`, `agent_runs`, `taste_profiles`, `wording_version`. The ones the spec marks new are absent, as claimed.

## New

| Finding | Severity | Evidence | Suggested fix |
| --- | --- | --- | --- |
| N1. The move of `ranking.explore()` to `pex30` was only half done. The routes table still gives `POST /explore` and the `GET /feeds/:feed` window change to `pex44` (spec 608, 620). The plan of record, which the spec now says wins (527, 774), has **`GET /explore` in `pex35`** (plan line 420; `pex41` and `pex42` read `GET /explore`, lines 431-432) and puts the feeds' windows in `pex30` (line 415). Spec 578 also puts the `ranking.feed()` change in `pex30`. So the route's method and owning row disagree with the plan, and `pex44` (a Tilly row, `services/agents` only, plan line 434) is told to build an API route the plan gives to `pex35`. Two rows would build or skip the same route | major | Spec 213-215, 608, 620, 578; plan 415, 420, 431-434 | Use `GET /explore` (or record why POST) owned by `pex35`; give the feed window change to `pex30`; keep `pex44` for `find_things` and `POST /ask` |
| N2. `ranking.explore()` now lands in `pex30` (`20261207120000`), before the tables it scores with: the consent switch (`pex31`), `ranking.affinity`, `ranking.item_seen`, `item_hides` (`pex32`), and weather (`pex33`). The spec never says which rows extend the function | minor | Spec 541-543, 576-577; plan 416-418 (`pex32` "used in every window"; `pex33` `context.ts`) | Say `pex30` builds the non-personal score, and `pex31`, `pex32`, `pex33` each add their part to `ranking.explore()` in their own migration |
| N3. `pex30` applies the holiday and weekend rule, but `city_holidays` and `cities.weekend` come from `pex25`, which is not a dependency of `pex30` in the plan. If `pex30` merges first, `pex25`'s earlier-dated migration lands after a later one | minor | Spec 172, 539, 564-565; plan 409, 415 | Add `pex25` to `pex30`'s dependencies in the plan, or say `pex30` runs with no holidays until `pex25` |
| N4. `check_fresh` still writes `discovery_rechecks` (431), while part 7 says live re-checks of any item go to the new `item_rechecks` (580), which the purge table covers (594) | minor | Spec 431, 580, 594 (pre-existing) | Make 431 say `item_rechecks` |
| N5. `open_knowledge` caches 30 days (444, 582); the plan's `pex46` says "cached a day" | minor | Spec 444, 582; plan 436 (pre-existing) | Pick one and say why |
| N6. The plan of record the spec cites (527) is on a branch, not on `main` or this branch | minor | `git ls-tree origin/main plan/` has no such file | Name the branch beside the path |
| N7. Open point 781 lists only `09` and `17` as older docs to update. `08-places-data-plan.md` line 13 (and `16`) still describe logged-out discovery of Instagram and Facebook business pages, which the spec refuses (36, 638). Also, line 117 "every other collector" could be read as banning the founder's vendor bulk fill in `08` (option B); the spec does not say that bulk fill is out of its scope | minor | Spec 36, 117, 781; `08` lines 9, 13 | Add `08` and `16` to the open point, and say the `08` vendor import is not a collector in this spec's sense |

No new blocker. No personal-data break: the Asks use made-up people and venues, and positions are stripped before storage. No data-licensing break: nothing in the spec scrapes, logs in, or gets round bot checks; it is stricter than `08`, not looser.

## Verdict

Fix needed. All 8 round 1 majors and all 12 minors are fixed with evidence. One new major (N1): the routes table still gives the Explore route and the feed window change to `pex44`, against the plan of record the spec now follows (`GET /explore` in `pex35`, windows in `pex30`). Six new minors (N2 to N7) can be fixed in the same pass.
