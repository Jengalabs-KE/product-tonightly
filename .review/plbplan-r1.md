# Review: plbplan, round 1 (the Plansy build plan)

Round: 1
Findings: 10
Blockers: 0
Majors: 4
1. [major] plan/PLANSY-BUILD-PLAN-2026-12-03.md:774 (also 779, 780, 785, 933, 789) Five READY rows add a CSV under `ops/` and none owns the file that must change with it. On main, `ops/tools/opscheck.py:344` fails on any CSV that is not in its `SPECS` list ("unknown CSV (add it to SPECS in ops/tools/opscheck.py)"), and `ops/tools/tests/test_opscheck.py:130` asserts that `validate` passes on the real `ops/` folder. So `pbp01` (`source-register.csv`), `pbp06` (`weekly-programmes.csv`), `pbp07` (`lexicon.csv`), `pbp12` (`copylint-words.csv`) and `pex61` (its sample list, if it is a CSV outside a `tests` folder) each either break the ops test on main or edit the same `SPECS` block of `opscheck.py`, which `pex04` (in check) also edits. The 15 READY rows are then not disjoint. Queued `pbp16` has the same trap. Fix: one small row first that registers the new files (or lets a folder carry its own check script and be skipped by `validate`), and put it in After of these rows; or add `ops/tools/opscheck.py` (one `SPECS` entry) and `test_opscheck.py` to each row's Owns and order the rows.
2. [major] plan/PLANSY-BUILD-PLAN-2026-12-03.md:779 (also 172, 789) READY row `pbp06` collects facts from venues' own web pages whose terms nobody read. That is page text, not a feed, a sitemap, schema.org markup, an API or a partner feed, so it is outside the data rule as the plan states it (line 43). By the plan's own table (lines 137 to 141) a site with robots.txt allowed and terms unread is "Ask Nilay" or [U], never "Clear", and only "Clear" may be switched on by a row. Decision 4 (new, unanswered) asks exactly this for venue sites and recommends markup only. So a startable row depends on an unanswered decision. Queued `pbp16` does the same for 150 places. Fix: hold `pbp06` and `pbp16` behind decision 4 (or a new decision that names hand look-ups of venue pages), or narrow them to feeds, markup and what venues send us, with a "terms read, link, date" column per row. READY then drops to 14.
3. [major] plan/PLANSY-BUILD-PLAN-2026-12-03.md:775 READY row `pbp02` (the trending and good-for spec) builds on the Explore spec, doc `20`, which is not on main. Doc `20` (`pex02`) is in fix round 1 with 8 majors open. `pbp02` must write the windows ("the shared windows"), reason codes, the consent map and the hand-off contract, and doc `20` owns the first three. Other rows that build on doc `20` carry it in After (`pex05`, `pex40`: `pex02`; `pex20`: `pex03` clean). `pbp02` says After "none", and its review `pbp13` does not check it against doc `20`. Result: two specs that can disagree on the shared contract. Fix: After `pex03` clean, status queued; or keep it startable but say in the row that doc `21` cites doc `20` for windows, reason codes and consent and defines none of them, and add doc `20` to `pbp13`.
4. [major] plan/PLANSY-BUILD-PLAN-2026-12-03.md:844 (also 851, 899, 905, 907, 921, 918, 919, 897, 917, 916, 913, 915, 923, 898, 906, 910, 818, 855, 943, 945) Rows with no After path between them own the same file, so they can be started together and will collide. Same file: `packages/ranking/src/trending.ts` (`pbp32`, `pbp39`, and `pbp119` against both); `services/agents/src/finder/answer.ts` (`pbp67`, `pbp73`); `apps/api/src/modules/ask/store.ts` (`pbp73`, `pbp75`, `pbp89`); `apps/admin/app/(console)/cost/` (`pbp86`, `pbp87`); `services/agents/src/plan/manager.ts` (`pbp65`, `pbp85`); `services/agents/src/booking/reply.ts` (`pbp83` against `pbp81` and `pbp91`; `pbp84` owns the whole `booking/` and `plan/` folders against `pbp81`, `pbp85`, `pbp91`, `pbp65`); `services/agents/src/finder/rules.ts` (`pbp66` against `pbp74` and `pbp78`); `services/ingest/tonightly_ingest/cli.py` (`pbp23`, `pbp43`, and `pex21` in the plan of record); `services/notify/src/catalogue.ts` and `templates.ts` (`pbp100`, `pbp102`). Same folder, split only by words in brackets: `apps/mobile/src/features/explore/` (`pbp55`, `pbp56`, `pbp60`), `apps/web/app/(consumer)/explore/` (`pbp57`, `pbp61`), `apps/mobile/src/features/ask/` (`pbp60`, `pbp70`, `pbp80`), `apps/api/src/modules/plans/` (`pbp63`, `pbp65`), `apps/api/src/modules/ask/` (`pex49` against `pbp73`, `pbp75`, `pbp76`, `pbp86`, `pbp88`, `pbp89`). Fix: add an After between each pair, or name different files.
5. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:1030 (also 1053, 1055, 739) The "Waits" column of three decisions that D20 did not answer names READY rows: decision 20 (`pbp02`, `pbp07`), decision 38 (`pbp03`), decision 40 (`pbp01`). Line 739 says the READY rows need nothing undecided. Each can be built on the recommended option, and a different answer only adds work. Fix: say so in each row ("built on option (a); if Nilay picks (b), add …"), or mark these three as covered by D20.
6. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:822 (also 825, 996) Two wave 2 rows depend on later waves: `pbp27` After `pex30` (wave 3); `pbp30` After `pex60` (wave 5) and `pbp27`. No cycle, and the After order is right, but wave 2 cannot finish before wave 5. Fix: move `pbp27` to wave 3 and `pbp30` to wave 5, and correct "After wave 2 (about 25 rows)".
7. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:980 (also 15, 807, 806, 975, 729) The `pex` rows do not fully match the plan of record (`origin/oracle/tonightly-explore-plan-mac` at 27974f3). (a) The plan of record has 57 `pex` rows and ends at `pex87`; `pex88` is not in it. So "58 `pex` rows, ids kept" is 57 kept and 1 new under a `pex` id. (b) `pex18` had After `pex17` there and has "none" here. The hand-over names only `pex16` and `pex61`. The change looks safe (no shared file), but it is not said. (c) `pex17` gained "`pex04` merged" and `pex83` gained `pbp18`: fine, also not said. (d) Owns is shortened on 17 rows, and the dropped files matter for clashes: three migrations (`20261206122000`, `20261206123000`, `20261207122000`), `apps/api/src/app.ts` (`pex35`), `finder/rules.ts`, `router.ts`, `query.ts` (`pex44`), `cli.py` (`pex21`). (e) "Can run on" went from "cloud, server" to "mac" on 33 rows. Fix: say `pex88` is new, list the three After changes, and copy the full Owns (or write "Owns: see the plan of record" on those rows).
8. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:108 (also 3, 106, 783) "What we have" is one merge behind and misses two things on main. Main is now 7cf1cff0: the WhatsApp venue side (`plwa`) is merged, not "waits for merge". Main already holds a booking agent (`services/agents/src/booking/agent.ts`, `reply.ts`); `p10b29` adds the rules and state machine, so "not merged" needs that note, and `pbp05` should say which branch it reads. Main already holds a 300-reply set (`services/agents/eval/suites/sets.ts`, `REPLY_SET`, size held by `suites.test.ts:15`); `pbp10` and `pbp17` grow a second set to 300 and the plan never mentions the first. Fix: update the three lines; say in `pbp10`, `pbp17`, `pbp81`, `pbp91` which set is meant and why there are two.
9. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:777 (also 781, 782, 783, 784, 774, 780) Small gaps a brief must settle in READY rows. `pbp04`: the done line says "every [U] in section 6", but section 6 has two [U] marks (lines 712, 714) and neither is a fact the row lists; use the row's own list. `pbp08`: say which code is in scope (the five `task:` call sites and the `ModelTask` type in `services/agents`, or also `apps/api/src/modules/ask/paid.ts` and the Python reader). `pbp09` and `pbp11`: the test file is not named, and "loads in the suite runner" would mean editing `run-suites.ts`, which neither owns; say "a loader test". `pbp09` measures the rules on main while unmerged `oracle/plask` changes `finder/rules.ts`; say "run again after `plask` merges". `pbp10`: "expected answer and time" changes the `truth` type that `harness.ts`, `recordings.ts` and `sets/takes.ts` import; name those files or keep the type. `pbp01`, `pbp07`: say where the test lives (`ops/tools/tests/`).
10. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:754 (also 775) Migration dates. The `oracle/pltrend` branch adds `20261204130000_pltrend_01_trending_now.sql`; main already has `20261204130000_g2_01_group_loop.sql`. Six rows wait on that merge, and the list of what `pltrend-fix1` must do does not include a new date. 16 `pbp` rows say "a migration" with no name, so their dates cannot be checked yet. `pbp02` must list dates that clash with "none on main"; it should also avoid the seven dates the `pex` rows hold (`20261206120000` to `20261206123000`, `20261207120000` to `20261207122000`). Fix: add the rename to the `pltrend-fix1` line; widen `pbp02`'s done line.
Tests: pass
Verdict: fix needed

Reviewed: `plan/PLANSY-BUILD-PLAN-2026-12-03.md` at 761e128 (tip of `origin/oracle/plansy-bplan-plan-mac`; it has not moved). Checked against `origin/main` at 7cf1cff0. Plan of record: `origin/oracle/tonightly-explore-plan-mac` at 27974f3. Line numbers are lines of the plan file.

No blocker. The plan is honest about what it does not know and the counts are right. The four majors are all about the queue: one hidden shared file, one startable row outside the data rule, one startable row on an unmerged spec, and later rows that share files. Each has a small fix in the plan text.

## The 15 READY rows

| Row | Buildable | Why |
| --- | --- | --- |
| `pbp01` | Yes, after finding 1 | `ops/sources/` is on main; both files are new. Done line can be checked. Its CSV trips `opscheck validate` (finding 1). "Owner" leans on decision 40 (finding 5) |
| `pbp02` | No, not yet | Doc `21` is free on main. But it builds on doc `20`, which is unmerged and in a fix round (finding 3). Tag list leans on decision 20 (finding 5) |
| `pbp03` | Yes | Doc `22` is free on main. Done line can be checked. Targets lean on decision 38; build on the recommended option (finding 5) |
| `pbp04` | Yes | New research note. Done line points at [U] marks that are not the row's facts (finding 9) |
| `pbp05` | Yes | New research note. Main has the reply reader with a "full" kind. Say which branch to read for the booking agent (finding 8) |
| `pbp06` | No | Outside the data rule and waits on decision 4 (finding 2). Also the CSV trap (finding 1) |
| `pbp07` | Yes, after finding 1 | New folder `ops/goodfor/`. The ten tags are named at plan line 502. CSV trap (finding 1); decision 20 (finding 5) |
| `pbp08` | Yes | `guardrails/` is on main; `cost-map.ts` is new. Tasks are already named on main (`ModelTask`, 5 call sites), so the test can be written. Scope needs one line (finding 9) |
| `pbp09` | Yes | `finder/rules.ts`, the eval cases and their language field are on main. Test file not named; number goes stale when `plask` merges (finding 9) |
| `pbp10` | Yes | `bakeoff/sets/venue-replies.ts` is on main with 36 replies (`r36`), as claimed. No test on main fixes its size. Type change touches three other files (finding 9) |
| `pbp11` | Yes | New file. Say "a loader test", not the suite runner (finding 9) |
| `pbp12` | Yes, after finding 1 | `ops/tools/` and `ops/tools/tests/` are on main; `services/notify/src/templates.ts` is there to scan. CSV trap (finding 1) |
| `pex16` | Yes | `extract.py` (with `provider_from_env` and the provider interface) and `budget.py` are on main. No open branch touches them. The old After (`pex15`) was lane order only: true |
| `pex18` | Yes | `adapters/__init__.py` is on main; `partner.py` is new; the `partner_feed` type with trust 1.0 is already in `models.py`. Its old After (`pex17`) was dropped without a word (finding 7) |
| `pex61` | Yes, after finding 1 | All files new. It reads a file, so the old After (`pex14`) was lane order only: true. Sample list may trip the CSV check (finding 1) |

12 of 15 are buildable as written or with the one-line fix of finding 1. `pbp02` and `pbp06` should not start as they stand.

## Hand-over claims

| Claim | True? |
| --- | --- |
| 58 `pex` rows, ids kept | Partly. 58 are here. 57 are in the plan of record; `pex88` is new (finding 7) |
| 132 new `pbp` rows, `pbp01` to `pbp141`, `pbp19` and `pbp122` to `pbp129` unused | True. No duplicate id |
| 6 waves | True: 24, 28, 32, 52, 33, 21 rows. 190 in all. But two wave 2 rows wait on later waves (finding 6) |
| 47 decisions, 11 answered by D20 | True: 47 rows, 11 marked D20, 8 marked new |
| Exactly 15 READY rows, the ids named | True |
| All 15 run on the Mac with no database, key, account or money | True as written in the rows. Not run |
| They depend on nothing unmerged | Not true for `pbp02` (finding 3) |
| They depend on nothing undecided (plan line 739) | Not true for `pbp06` (finding 2); loosely for `pbp01`, `pbp02`, `pbp03`, `pbp07` (finding 5) |
| None is a ticketing reader | True |
| None makes a real Meta or TikTok call | True |
| `pex80` to `pex88` held | True: all nine say "held" |
| `pex16` and `pex61` had an After that was lane order only | True for both. `pex18` also had one (`pex17`) and it is not named (finding 7) |
| Each row has a checkable "done when" | True for all 190 (each has text). Checked one by one for the 15 READY rows; weak spots in finding 9 |
| The hand-over says what was not verified | True: the hand-over list and section 8f |
| About 74% of a week, wave 6 about 6, the 15 about 5 | True: 73.9, 6.0, 5.0 |

## Order and overlap: method and result

- **Parsed** every 13-column row of section 7 with a script (id, wave, Owns, After, status).
- **After ids:** every `pex` and `pbp` id named in After exists. `pui` ids (4 rows) belong to the UI lane and are not in this queue.
- **Cycles:** depth-first search over After. None.
- **Later waves:** two rows (finding 6). No row below wave 6 depends on a held wave 6 row.
- **READY rows:** all 15 have After "none"; unmerged needs found by reading each row (findings 2, 3).
- **File overlap:** took every path in backticks from Owns (for `pex` rows, joined with the fuller Owns of the plan of record), and compared every pair of rows with no After path either way, by equal path or folder prefix. Wave 6 left out.
  - Among the 15 READY rows: **no named file or folder in common.** One hidden shared file: `ops/tools/opscheck.py` (finding 1).
  - READY rows against the 8 rows in flight (`pex01` to `pex06`, `pex10`, `pex40`): none named. Hidden: `pex04` edits `opscheck.py`.
  - Inside waves 3, 4 and 5: the pairs in finding 4.
- **In-flight branches:** `oracle/p10b29`, `oracle/plask`, `oracle/pltrend`, `oracle/pex04-seeds1-mac`, `oracle/pex05-list-mac`, `oracle/pex10-build-mac` were diffed against main for the folders the READY rows use. No file a READY row owns is changed there. `oracle/plask` changes `finder/rules.ts`, which `pbp09` reads.
- **Migrations:** latest on main is `20261205130000`. The seven `pex` dates are free. `pbp` rows name none (finding 10).
- Side note for the `pex05` check: its branch adds `ops/activities/nairobi.csv` and does not touch `opscheck.py`, so its "validate passes" line will fail for the reason in finding 1.

## What we have: checked against main (7cf1cff0)

Right: Luma is the only event source switched on in `services/discovery/config/cities/nairobi.toml`; ticketing, social and vendor sources are `enabled = false`; link-outs exist and are not in the route table; 36 sources, 16 business-event sources, 30 hashtags, 49 recurring events, empty Instagram list; the finder, the live path, the eval suites, the notify producers, the warehouse funnel and scorecard, the cost page and `tests/e2e/flows.ts` are where the plan says. Out of date or missing: finding 8.

## Rules

- Ticketing readers stay off; no row switches one on outside held `pex80`. Social rows say "made-up posts only, no real call" and the live ones are held. No queued row needs a key, an account or money.
- Data rule: finding 2 (`pbp06`, `pbp16`). Luma is on today against its terms as read; the plan says so and asks (decision 2).
- No personal data or secrets in the plan: a pattern search for emails, phone numbers and keys found nothing.

## For the merge

`git merge-tree --write-tree origin/main 761e128` prints only the tree `4f2259bd5efd1dc72d0945d6232ef62cf45ea248`, with no conflict lines. **Clean** against main at 7cf1cff0. The branch adds two files and changes none.

## Tests run

```
$ git show origin/oracle/plansy-bplan-plan-mac:plan/PLANSY-BUILD-PLAN-2026-12-03.md | grep -c '| READY |$'
15
$ git diff --stat origin/main...origin/oracle/plansy-bplan-plan-mac
 .handover/plansy-bplan-plan.md       |  105 ++++
 plan/PLANSY-BUILD-PLAN-2026-12-03.md | 1089 ++++++++++++++++++++++++++++++++++
 2 files changed, 1194 insertions(+)
```

Both give the expected result.

## Not checked

- Sections 2e to 2j, 3, 5 and 6 were not read line by line. The site tables, journeys, measures and cost figures are not reviewed here.
- No source's robots.txt or terms were read. No web page was opened.
- The engagement, UI, trending and cost plans this file joins were not compared with it. The trending and cost plans are local to the Mac and cannot be seen from the server.
- The agency build plan (the queue this is copied into) was not read, so the `pex83` queued-or-held point and the Pri numbers are not checked.
- Nothing was run: no test, no `opscheck validate`. Finding 1 comes from reading `opscheck.py` and its test on main.
- Done lines of the 175 rows that are not READY were not judged one by one.
- Owns of rows that say only "tests", "a migration" or "fixtures" cannot be compared; overlaps there would not show.
- The `pui` rows named in After (`pui04`, `pui07`, `pui18`, `pui19`, `pui22`) were not looked up.
