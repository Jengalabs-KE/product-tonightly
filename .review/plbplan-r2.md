# Review: plbplan, round 2 (the Plansy build plan)

Round: 2
Findings: 6
Blockers: 0
Majors: 1
1. [major] plan/PLANSY-BUILD-PLAN-2026-12-03.md:733 (also 775, 795, 810, 918, 917, 927, 906, 880, 897) The new rule "two rows that own the same file or folder always have an After path between them" is not yet true. Three places are left where two rows change one file and nothing orders them. Each is hidden because Owns names the file in words, or not at all, so a path check cannot see it. (a) `ops/tools/opscheck.py` and `ops/tools/tests/test_opscheck.py`: the `pex05` fix (branch `oracle/pex05-fix1-a1`, d4688dba, 18:17 on 3 Dec, after this fix) now adds its own `SPECS` entry: 71 new lines in `opscheck.py`, 72 in the test. `pex05`'s row (line 775) does not own those files, `pbp19` (line 795) waits only for "pex04 merged", and `pex17` (line 810) the same. This already bites: a trial merge of `oracle/pex04` with `oracle/pex05-fix1-a1` conflicts in both files (output below). `pbp19` would be the third row in that conflict. (b) `services/agents/src/booking/reply.ts`: `pbp82` (line 918) owns "one line at each call site", and one of the five model call sites on main is `booking/reply.ts:93`. `pbp81` (line 917) and `pbp91` (line 927) own the same file. No After path joins `pbp82` to either. All three open on the same event, the `p10b29` merge. (c) `apps/web/app/(consumer)/ask/`: `pbp70` (line 906) owns the Tilly card button on the phone "and the same on web". The web Ask folder belongs to `pex43` (line 880) and `pbp61` (line 897). The fix ordered the phone side (`pbp70` after `pbp60`) and left the web side open. Suggested fix: add `ops/tools/opscheck.py` and its test to `pex05`'s Owns, make `pbp19`'s After "pex04 merged, pex05 merged", and add `pex05` to the in-flight table line 757; add `pbp91` to `pbp82`'s After and name its five call-site files (`booking/reply.ts`, `finder/classify.ts`, `finder/extract.ts`, `plan/manager.ts`, `review/helper.ts`); add `pbp61` to `pbp70`'s After and name the web folders. About five small edits.
2. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:809 (also 36, 740, 998, 803) `pex16` is marked READY but is already built. Branch `oracle/pex16` (c78c7c83, 18:16 on 3 Dec, 15 minutes after the fix) holds the build. So 9 rows can start now, not 10. The build also went outside the row's Owns: it changes `cli.py` (9 lines), `config.py` (47) and `schedule.py` (40) in `services/discovery/src/discovery/`, where the row says "its files overlap no open row". `pex10` (line 803, building) also changes that `cli.py`; a trial merge of the two branches is clean. `pbp20`, `pbp21` and `pbp24` own `config.py` and `schedule.py` and already come after `pex16`. Fix: status "built, in check: `oracle/pex16`", say 9 startable rows, and list the three extra files in Owns.
3. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:902 (also 901, 920, 916, 829, 1065) The new After entries are safe but make some rows wait for things they do not need, and the status does not say so. No order is wrong: no cycle, no row waits for a row it must come before, and no new wait on a held row beyond the three the fix names. But: (a) `pbp66` (Tilly reads occasions) now comes after `pbp78`, which comes after `pbp74` ("rules first", marked decision 41) and `pbp11`. So the occasion, hand-off and booking-draft chain `pbp66` to `pbp72` and journey J1 (`pbp107`) now sit behind a cost row and its open decision. Before, they needed only `pex44` and `pbp49`. (b) `pbp65` (re-plan) now waits for `pbp85`, so for the `p10b29` merge and the whole cost chain; its status still says only "queued", while `pbp25`, `pbp28` and `pbp43` got a note. (c) `pbp84` (messages from templates) went from 1 row deep to 18. (d) `pbp80` (poster text on the phone) now waits for the booking hand-off (`pbp70`). (e) `pbp30`, a wave 2 row, now waits for seven more wave 4 rows through `pex49` (round 1's minor 6, made deeper). Fix: name files where a row shares a folder by name only (`pbp84`'s two folders are the main one), so some entries can go; or turn `pbp66`/`pbp78` round; add a status note to `pbp65` and `pbp80`; add "then `pbp66` to `pbp72`" to decision 41's Waits.
4. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:824 (also 827, 859) Three build rows wait for decision 4 though their code does not need the answer. `pbp25` (load the programmes) is tested on "60 rows", which can be made-up rows. `pbp28` (the one test that every source type works end to end, wave 2's proof) is stuck behind it. `pbp43` has a map-data half that needs no venue page. The fix hand-over says this and did not split them, which was right for a fix round. Fix: let `pbp25` build on a made-up list (After `pex13` only) and load the real file when `pbp06` lands; split `pbp43` into map data now and the seed later.
5. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:795 (also 937) `pbp19` is buildable as written (trial below), with three things a brief must say. (a) "In a test folder" must be a copy of the real `ops/`: on an empty folder `validate` reports the `SPECS` files and two settings files missing. (b) Today the personal-data check reads CSVs only through `SPECS`. The row's "the personal-data check still reads it" is new code (a line-by-line read, as for `.md` files); it fits "the unknown-CSV rule only" but is not a one-line change. (c) `pex61`'s README "tells a person how to make the real list". A real list saved under `ops/coverage/` fails `validate` (trial below). The README must say to keep it in the tests folder or outside `ops/`, or the file joins `pbp19`'s list.
6. [low] .handover/plbplan-fix1.md:4 (also plan line 893) Two wording points. "23 After entries" is 23 rows for major 4, which gained 26 ids; in all 30 rows gained 33 ids. `pbp57`'s "What" does not say the city comes from the request; only its done line does. The done lines moved from "no screen has Nairobi in code" to trending screens only.
Tests: pass
Verdict: fix needed

Reviewed: the fix `git diff 761e128 b8a0e13e -- plan/ .handover/plansy-bplan-plan.md` (98 changed lines in the plan, 2 in the hand-over), and the whole of section 7 by script. Checked against `origin/main` at 7cf1cff0 (fetched; it has not moved since round 1). Plan of record: `origin/oracle/tonightly-explore-plan-mac` at 27974f3. Line numbers are lines of the plan at b8a0e13e.

The fix does what round 1 asked. It answers no decision for Nilay and adds no scope beyond one 0.2% row. The one major is small: the plan now promises a rule in so many words, and three pairs still slip through it. One of them conflicts today.

## Round 1's four majors

| Major | Now | Evidence |
| --- | --- | --- |
| 1. READY rows add a CSV under `ops/` with no owner for `opscheck.py` | **Fixed** for the five files. One new clash, see finding 1(a) | Row `pbp19` (line 795) owns `opscheck.py` and its test, names the five files, After "pex04 merged", status gated. `pbp01`, `pbp06`, `pbp07`, `pbp12`, `pbp16` and `pex17` each have `pbp19` in After (script part 4). Trial on a copy of `ops/`: before the change `goodfor/lexicon.csv` fails `validate`; with the change all five pass, there or missing, another CSV fails, a planted phone number fails. `pex61`'s sample at `ops/tools/tests/fixtures/coverage-sample.csv` is skipped by `validate` (trial A) |
| 2. `pbp06` read venue pages with unread terms | **Fixed** | `pbp06` (line 782) and `pbp16` (line 792) say "held: decision 4" and "Not started before decision 4". The source table (line 172) says "Ask Nilay (decision 4). Held: `pbp06`", not "Clear". Decision 4 (line 1013) names both rows in Waits and is not answered. Both done lines ask for the terms link and the date read |
| 3. `pbp02` built on unmerged doc 20 | **Fixed** | `pbp02` (line 778): After "pex03 clean", status queued, "defines none of them a second time". `pbp13` (line 789) reviews against doc `20`. The in-flight table (line 759) names `pbp02` under `pex02-fix1` |
| 4. Rows with no After path owned the same file or folder | **Fixed for every path the rows name; three pairs left that hide in words** (finding 1) | My script: 0 pairs outside wave 6, with the fuller Owns of the plan of record joined for `pex` rows. Every pair round 1 listed now has an After path. `pbp35` is narrowed to `trendingJob.ts`; its screen part is owned by `pbp55` and `pbp57`, and the trending screen files on `oracle/pltrend` are all inside the folders those two own. `pbp38`'s named file `apps/api/src/modules/places/trending.ts` is where `oracle/pltrend` has the route |

## The six things the brief asked

1. **Does the fix do what was asked, no decision answered, no new scope?** Yes. Decision 4's text asks; it does not answer. The only new row is `pbp19`.
2. **Round 1's attacks, re-run.** 191 rows parsed. 0 After ids that do not exist. 0 cycles. 0 READY pairs that share a path. 0 pairs outside wave 6 with no After path and a shared path. By reading the Owns words the script cannot parse: finding 1.
3. **New After edges and `pbp19`.** No wrong order. `pbp25`, `pbp28` and `pbp43` are the only rows outside wave 6 that wait for a held row, through any chain; each status says so. Nothing else comes after them. Longer waits: findings 3 and 4. `pbp19` is buildable against main and against the `pex04` branch: 7 added lines in the trial, and its four done-when checks came out as the row says. A listed-but-missing file lets `validate` pass, and the repo test's skip rule (it looks at `SPECS` only) still runs the test. Another unknown CSV still fails.
4. **`pex61`'s sample list.** Really skipped: `validate` leaves out any CSV with `/tests/` in its path (`opscheck.py:346`), and the trial passes with the file there.
5. **The 10 READY rows.** All have After "none". None adds an `ops/` CSV outside a tests folder. 484 branch tips that are not in main were checked for files the ten own: the only live one is `pex16`'s own build (finding 2). The other hits are old: `b26lite` and `plsocial` are lanes already merged into main, and `cloud/tonightly-models` is from 30 Nov (it was there at round 1). `pbp03` still leans on decision 38 (round 1's minor 5, unchanged).
6. **Counts and statements.** Rows per wave 25, 28, 32, 52, 33, 21: right. 191 rows, 58 `pex` and 133 `pbp`: right. READY 10 by count: right, but one is already built (finding 2). 74.1% in all, wave 6 6.0, the ten 3.2: right. Held outside wave 6: `pbp06` and `pbp16` only: right. Decision 4's Waits: right. "Nothing here is in a startable row" (8a): true. In-flight table: the two changed lines are right; `pex05` is missing from the `opscheck.py` line (finding 1). `pbp35`: nothing dropped without an owner.

## Tests run

```
$ grep -c '| READY |$' plan/PLANSY-BUILD-PLAN-2026-12-03.md
10

$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 8 data files checked, 0 problem(s)

$ python3 r2check.py <worktree> b8a0e13e        (my own script, outside the repo; long lists cut, marked [...])
Plan: b8a0e13e; rows parsed: 191; duplicate ids: none
pex rows: 58; pbp rows: 133
pex rows not in the plan of record: ['pex88']

1. After ids that do not exist: 0
2. Cycles: 0

Backtick words in Owns not read as a path: {'validate': ['pex61']}
Short paths with more than one reading (all readings kept): 8
[...]
3a. READY rows: 10: pbp03 pbp04 pbp05 pbp08 pbp09 pbp10 pbp11 pex16 pex18 pex61
    READY pairs that share an owned path: 0
    READY rows with an After that is not 'none': []
    READY row against any other row (not wave 6), no After path, same path: 0

3b. Pairs outside wave 6, no After path either way, same file or folder: 0
    (for information) pairs with a wave 6 row, no After path, same path: 120
[...]
4. Rows that own a CSV under ops/ outside a tests folder:
    pex04 [in check: 68 rows, all off, ] ops/sources/event-feeds.csv | on main: False | named in pbp19: False | pbp19 before it: False | After: none
    pex05 [in check: unverified first p] ops/activities/nairobi.csv | on main: False | named in pbp19: False | pbp19 before it: False | After: pex02
    pbp01 [queued] ops/sources/source-register.csv | on main: False | named in pbp19: True | pbp19 before it: True | After: pbp19
    pbp06 [held: decision 4] ops/events/weekly-programmes.csv | on main: False | named in pbp19: True | pbp19 before it: True | After: pbp19
    pbp07 [queued] ops/goodfor/lexicon.csv | on main: False | named in pbp19: True | pbp19 before it: True | After: pbp19
    pbp12 [queued] ops/tools/copylint-words.csv | on main: False | named in pbp19: True | pbp19 before it: True | After: pbp19
    pbp16 [held: decision 4] ops/goodfor/nairobi-seed.csv | on main: False | named in pbp19: True | pbp19 before it: True | After: pbp07, pbp05, pbp19
    pex63 [queued] ops/sources/sources.csv | on main: True | named in pbp19: False | pbp19 before it: False | After: pex52
    pex80 [held: decision 1] ops/sources/sources.csv | on main: True | named in pbp19: False | pbp19 before it: False | After: pex12
    Rows that own ops/tools/opscheck.py or its test: [('pex04', 'in check: 68 rows, all off, `o', 'none'), ('pbp19', 'gated: `pex04` merge (both edi', 'pex04 merged'), ('pex17', 'queued', 'pex04 merged, pex16, pbp19')]
[...]
5. Rows per wave: {'1': 25, '2': 28, '3': 32, '4': 52, '5': 33, '6': 21}; total 191
   % per wave: {'1': 7.8, '2': 11.3, '3': 13.5, '4': 22.8, '5': 12.7, '6': 6.0}; all 74.1; READY 3.2
   Status words: {'in check': 3, 'fix round 1 running': 1, 'round 1 done': 1, 'drafted, not sent': 1, 'queued': 140, 'READY': 10, 'held': 23, 'gated': 10, 'building': 1, 'built, check done': 1}
   held rows outside wave 6: [('pbp06', '1', 'held: decision 4'), ('pbp16', '1', 'held: decision 4')]
   wave 6 rows not held: []
   queued rows with After 'none': []

6. Rows that wait (directly) for a later wave: [('pbp27', '2', 'pex30', '3'), ('pbp30', '2', 'pex60', '5')]
   Rows outside wave 6 that wait directly for a held row: [('pbp25', ['pbp06']), ('pbp43', ['pbp16'])]
   Rows outside wave 6 that wait for a held row through any chain: 3
      pbp25 wave 2 <- ['pbp06'] (says so: queued (waits for `pbp06`, held on decision 4))
      pbp28 wave 2 <- ['pbp06'] (says so: queued (through `pbp25` it waits for `pbp06`, held on decisi)
      pbp43 wave 3 <- ['pbp16'] (says so: queued (waits for `pbp16`, held on decision 4))
[...]
RESULT: missing ids 0, cycles 0, overlaps 0, READY 10: PASS
```

All three give the expected result. The wave 6 list (120 pairs) is for information: wave 6 rows are held and own whole folders ("settings; a runbook in `services/agents/`"); the brief leaves wave 6 out.

**The trial of `pbp19` and `pex61`** (a second throwaway script; it works on a copy of `ops/` in a temp folder, and changed nothing in the repo):

```
A. opscheck.py as on origin/main, on a copy of ops/
  copy as it is: exit 0; OK: 8 data files checked, 0 problem(s)
  plus tools/tests/fixtures/coverage-sample.csv (pex61's sample): exit 0; OK: 8 data files checked, 0 problem(s)
  plus coverage/weekend.csv (a list outside a tests folder): exit 1; FIX: 8 data files checked, 1 problem(s)
      coverage/weekend.csv: unknown CSV (add it to SPECS in ops/tools/opscheck.py)
  plus goodfor/lexicon.csv (pbp07's file, before pbp19): exit 1; FIX: 8 data files checked, 1 problem(s)
      goodfor/lexicon.csv: unknown CSV (add it to SPECS in ops/tools/opscheck.py)

B. The change pbp19 describes, tried on the copy (a second list; the unknown-CSV rule only)
  lines added to opscheck.py: 7
  all five listed files missing: exit 0; OK: 8 data files checked, 0 problem(s)
  all five listed files there: exit 0; OK: 8 data files checked, 0 problem(s)
  plus goodfor/other.csv (on neither list): exit 1; FIX: 8 data files checked, 1 problem(s)
      goodfor/other.csv: unknown CSV (add it to SPECS in ops/tools/opscheck.py)
  a listed file with a planted phone number: exit 1; FIX: 8 data files checked, 1 problem(s)
      goodfor/lexicon.csv:2: looks like a phone number (keep contacts in the admin console, not in git)
  the repo test's skip rule still looks at SPECS only: SPECS has 8 files, all there: True

  pbp19's four done-when checks on the trial: all as the row says (0, 0, 1, 1)
```

The same trial on `oracle/pex04` (the state `pbp19` will be built on) gives the same lines with 9 data files.

**Evidence for finding 1** (the tree id and the "Auto-merging" lines are cut from the first; the type line and its field are cut from the second):

```
$ git merge-tree --write-tree --name-only oracle/pex04 oracle/pex05-fix1-a1
ops/tools/opscheck.py
ops/tools/tests/test_opscheck.py
CONFLICT (content): Merge conflict in ops/tools/opscheck.py
CONFLICT (content): Merge conflict in ops/tools/tests/test_opscheck.py

$ git grep -n -E "task: ?['\"]" origin/main -- services/agents/src
services/agents/src/booking/reply.ts:93:    task: 'booking.read_reply',
services/agents/src/finder/classify.ts:40:    task: 'finder.classify',
services/agents/src/finder/extract.ts:54:    task: 'finder.extract',
services/agents/src/plan/manager.ts:354:        task: 'plan.read_message',
services/agents/src/review/helper.ts:149:        task: 'review.draft',
```

The other four call sites are safe: `pbp82` comes after `pex44` (the `finder/` folder) through `pbp74`, `pbp83` and `pbp85` come after `pbp82`, and no row owns `review/helper.ts`.

## What the fix changed, row by row

- Rows: 190 to 191. New: `pbp19`. None removed. No wave, Pri, Kind, % or "Can run on" changed on an old row.
- Status changed on 9 rows: `pbp01`, `pbp02`, `pbp07`, `pbp12` (READY to queued); `pbp06` (READY to held); `pbp16` (queued to held); `pbp25`, `pbp28`, `pbp43` (a note added).
- After changed on 30 rows, 33 new ids, none removed. Every new id points to the same wave or an earlier one.
- Owns changed on 4 rows: `pbp35` (narrowed), `pbp38` and `pbp100` (files named), `pex61` (sample path named).
- The longest After chain went from 23 rows to 25.

## For the merge

`git merge-tree --write-tree origin/main oracle/plbplan` prints only the tree `75f6161be717d423bdd3ddb844c7fa4893bdfa54`, with no conflict lines. **Clean** against main at 7cf1cff0. The branch adds five files (the plan, three hand-overs, the round 1 report) and changes none.

Two side notes for other merges, not about this plan's text:
- `oracle/pex04` and `oracle/pex05-fix1-a1` conflict in `ops/tools/opscheck.py` and its test. Whichever merges second needs a hand merge.
- `oracle/pex16` and `origin/oracle/pex10-finder-mac` both change `services/discovery/src/discovery/cli.py`. A trial merge is clean.

## Not checked

- Only the fix was read as text. Sections 1 to 6 and the rows the fix did not touch were read by script only (ids, waves, Owns, After, status), plus the rows named in the findings.
- Owns that say "tests", "a migration", "fixtures", "a job entry", "a Gaps tab in admin" or "settings" cannot be compared. Finding 1 lists the three hidden pairs I could prove from main; there may be more. One likely case: `pbp93`'s new alert needs a row in `services/notify/src/catalogue.ts` and a template, which `pbp100` and `pbp102` own, and its Owns names neither.
- Round 1's minors 5 to 10 were not looked at again, except where the fix touched them (minor 6, in finding 3).
- Whether `pbp74` may be built before decision 41 is answered. The plan does not say what "queued (decision N)" means; 10 queued rows carry such a mark.
- The `pui` rows named in After were not looked up.
- No test suite, install or GitHub Action was run. `validate`, git read commands and five throwaway scripts (order and overlap; before and after the fix; Owns words; the `ops/` trial; READY files against branches) are the only things run. The scripts are outside the repo and are not kept.
- No web page was opened and no site's terms were read.
