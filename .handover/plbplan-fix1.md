Status: finished
Model and effort I ran as: fable, medium
What I did: Copied the plan from `oracle/plansy-bplan-plan-mac` (tip 761e128, as reviewed) and fixed the 4 majors of review round 1 in the plan text, one commit each.
Added one small row, `pbp19` (the id was unused), and 23 After entries; no code, no decision answered.
The plan now has 191 rows and 10 READY rows (was 190 and 15); every count in the plan says so.

Files changed:
- `plan/PLANSY-BUILD-PLAN-2026-12-03.md` (copied, then edited)
- `.handover/plansy-bplan-plan.md` (copied; one note added above its READY list, the rest left as written)
- `.handover/plbplan-fix1.md` (this file)

Wiring files touched: none

Not pushed: the brief's first paragraph says this session commits and never pushes; the orchestrator reads the folder. Branch: `oracle/plbplan-fix1-a1`. Commits carry no trailer (decision 146).

Tests run and result:

1. The Step 3 script: **pass.** It is a throwaway, outside the repo: `/tmp/claude-1001/s/155479224437/scratchpad/queuecheck.py`. It parses every 13-column row of section 7, joins the fuller Owns of the plan of record (27974f3) for `pex` rows, and reads short paths (`cli.py`, `booking/reply.ts`) against the path before them. On the plan as copied it found the review's pairs and more (104 pairs, 5 CSV rows). On the fixed plan:

```
Plan: working copy; rows parsed: 191

1. After ids that do not exist: 0

2. Cycles: 0

3a. READY rows that share an owned path: 0
3b. Pairs outside wave 6 with no After path either way that own the same file or folder: 0

4. READY rows: 10 (pbp03 pbp04 pbp05 pbp08 pbp09 pbp10 pbp11 pex16 pex18 pex61); their % sum: 3.2

5. Rows that own a CSV under ops/ (outside a tests folder):
    pex04 [in check: 68 rows, all off, ] ops/sources/event-feeds.csv | After: none | opscheck.py change in: pex04
    pex05 [in check: unverified first p] ops/activities/nairobi.csv | After: pex02 | NO registering change (row is in check on its branch, not READY or queued: for its own check)
    pbp01 [queued] ops/sources/source-register.csv | After: pbp19 | opscheck.py change in: pbp19, pex04
    pbp06 [held: decision 4] ops/events/weekly-programmes.csv | After: pbp19 | opscheck.py change in: pbp19, pex04
    pbp07 [queued] ops/goodfor/lexicon.csv | After: pbp19 | opscheck.py change in: pbp19, pex04
    pbp12 [queued] ops/tools/copylint-words.csv | After: pbp19 | opscheck.py change in: pbp19, pex04
    pbp16 [held: decision 4] ops/goodfor/nairobi-seed.csv | After: pbp07, pbp05, pbp19 | opscheck.py change in: pbp19, pex04
    pex63 [queued] ops/sources/sources.csv | After: pex52 | already in SPECS on main
    pex80 [held: decision 1] ops/sources/sources.csv | After: pex12 | already in SPECS on main

6. Rows per wave: {1: 25, 2: 28, 3: 32, 4: 52, 5: 33, 6: 21}; total 191: 58 pex and 133 pbp
   % sum: all 74.1; wave 6 6.0
   Rows that wait for a later wave (review minor 6, not part of this fix): [('pbp27', 2, 'pex30', 3), ('pbp30', 2, 'pex60', 5)]
   Rows outside wave 6 that wait for a held row: [('pbp25', 'pbp06'), ('pbp28', 'pbp06'), ('pbp43', 'pbp16')]

RESULT: PASS
```

2. `grep -c '| READY |$' plan/PLANSY-BUILD-PLAN-2026-12-03.md`: **pass.** Prints `10`; the plan states 10 (summary, the Status line of section 7, the Size line).

3. `python3 ops/tools/opscheck.py validate`: **pass.** `OK: 8 data files checked, 0 problem(s)`

Also: a search of the plan for the AI vendor's names finds nothing.

Findings:

- **Major 1 (ops CSVs): fixed with one small row.** New row `pbp19`, wave 1, Pri 135.019, 0.2%. It owns `ops/tools/opscheck.py` (the unknown-CSV rule only) and `ops/tools/tests/test_opscheck.py`. It adds a second list of CSVs that are checked by their own row and names the five files. A listed file may be missing; any other CSV still fails. Its own clash with `pex04`: After "pex04 merged", status "gated: `pex04` merge". `pbp01`, `pbp06`, `pbp07`, `pbp12` and `pbp16` have `pbp19` in After, so `pbp01`, `pbp07` and `pbp12` are now "queued", not READY. `pex17` also edits `opscheck.py`, so it has `pbp19` in After too. `pex61` stays READY: its sample list is now named `ops/tools/tests/fixtures/coverage-sample.csv`, inside a tests folder that `validate` already skips. The in-flight table has a new line for the `pex04` merge.
- **Major 2 (venue pages): `pbp06` and `pbp16` are held behind decision 4.** Status "held: decision 4" on both. Each row says why, and its done line gains "the terms link with the date they were read". The source table (section 2c) now says "Ask Nilay (decision 4). Held: `pbp06`", not "Clear". Decision 4's "Waits" column names both rows and says what the answer should cover. The decision is not answered. `pbp25`, `pbp28` and `pbp43` say in their status that they wait for it. The "what a user sees soonest" line no longer promises the 150 places before the decision.
- **Major 3 (doc 20): `pbp02` waits.** After "pex03 clean", status "queued". The row says doc `21` cites doc `20` for the windows, reason codes and consent map and defines none again. `pbp13` now reviews it against doc `20`. The in-flight table names `pbp02` under `pex02-fix1`.
- **Major 4 (shared files): an After between every pair.** New After entries: `pbp39`+`pbp32`; `pbp119`+`pbp39`; `pbp43`+`pbp23`; `pbp56`+`pbp55`; `pbp60`+`pbp56`; `pbp61`+`pbp57`; `pbp65`+`pbp63`, `pbp85`; `pbp66`+`pbp78`; `pbp67`+`pbp73`; `pbp70`+`pbp60`; `pbp75`+`pbp73`; `pbp80`+`pbp70`; `pbp83`+`pbp91`; `pbp84`+`pbp83`; `pbp85`+`pbp84`; `pbp87`+`pbp86`; `pbp89`+`pbp75`; `pex49`+`pbp76`, `pbp88`, `pbp89`; `pbp101`+`pbp55`; `pbp102`+`pbp100`; `pbp104`+`pbp60`; `pbp105`+`pbp58`; `pbp117`+`pbp104`. Files named instead of an After: `pbp38` (the trending route is `apps/api/src/modules/places/trending.ts`, not all of `apps/api`), `pbp100` (`catalogue.ts` and `templates.ts` named), `pbp35` (see below). Section 7 has a new rule line: "One row at a time per file".
  - The script found pairs the review did not list; they are fixed too: `pbp35` owned all of `apps/mobile` and `apps/web`; `pbp38` owned all of `apps/api`; `pbp58`/`pbp105` (`takes/`); `pbp55`/`pbp101` (`tonight/`); `pbp93` against the `ask/` rows; `pbp104` and `pbp117` against the phone Explore rows.
  - `pbp35` is narrowed to the job (`trendingJob.ts`). Its screen part ("no screen has Nairobi in code") moved to `pbp55` (phone) and `pbp57` (web), which already own those folders.
- Minors 5 to 10: not in this part.

Self-check against the brief:
- No READY or queued row can add an `ops/` CSV without the registering change before it: true. Part 5 of the script lists every such row; each new CSV has `pbp19` in After and `pbp19` names the file.
- `pbp06` and `pbp16` held behind decision 4: true. Both rows end "held: decision 4" (plan lines 782 and 792):
  - `pbp06`: "… **Not started before decision 4:** nobody has read these venues' terms, so by section 2a each is "Ask Nilay", not "Clear" | `ops/events/weekly-programmes.csv`, a section in `ops/events/README.md` | pbp19 | lookup | mac | 60 rows with … robots.txt "allowed", and the terms link with the date they were read; … `validate` passes | 0.4 | held: decision 4 |"
  - `pbp16`: "… **Not started before decision 4**, for the same reason as `pbp06` | `ops/goodfor/nairobi-seed.csv` | pbp07, pbp05, pbp19 | lookup | mac | 150 rows, each with … the terms link with the date they were read; … `validate` passes | 0.5 | held: decision 4 |"
- `pbp02` no longer depends silently on doc 20: true (plan lines 778 and 789):
  - `pbp02`: "… It builds on the Explore spec, doc `20` (`pex02`): doc `21` cites doc `20` for the shared windows, the reason-code scheme and the consent map, defines none of them a second time, and adds only what is new for trending and good-for | `docs/product/21-trending-and-good-for.md` | pex03 clean | deep | mac | … nothing doc `20` owns is defined twice; … | 0.5 | queued |"
  - `pbp13`: "Review the trending and good-for spec against doc `20` (the same windows, reason codes and consent map, none defined twice), rule 1, the privacy pack, doc `19`, the hard limits and section 5d | `.review/pbp02-r1.md` | pbp02 | review | mac | No blocker or major left open; no clash with doc `20`; fixes are in the doc | 0.2 | queued |"
- No two rows outside wave 6 with no After path share a file or folder: true. Script parts 3a and 3b are 0.
- Every After id exists and there is no cycle: true. Script parts 1 and 2.
- Counts agree: true. grep gives 10; the script gives 25, 28, 32, 52, 33, 21 and 191 (58 `pex`, 133 `pbp`). The summary, the Ids line, the Status line and the Size line say the same. The 10 READY rows sum to 3.2%, "about 3".
- Rules kept: no row switches on a ticketing reader or makes a real Meta or TikTok call. The 10 READY rows need no key, account, money, database, unmerged work or open decision. Used ids are unchanged; the one new row is `pbp19`.
- Hand-over says finished: this file. Committed, not pushed (see above).

Known limits:
- READY fell from 15 to 10. Three of the five (`pbp01`, `pbp07`, `pbp12`) come back as soon as `pex04` merges and `pbp19` (0.2%) is built. I did not find a way to keep them startable that does not edit `opscheck.py` beside `pex04`.
- `pex05` (in check on its branch) adds `ops/activities/nairobi.csv` and no registering change, as the review's side note says. It is in flight, so I left its row alone. Its own check must add the `SPECS` entry, or the file can join `pbp19`'s list.
- The script reads paths in backticks only. Owns that say "tests", "a migration" or "fixtures" cannot be compared, as in the review.
- The script picks the ordering; it cannot tell whether two rows that share a folder would really touch the same lines. Where a folder is shared I added an After, which is safe but makes some chains longer than they may need to be.
- `pex49`'s After changed from the plan of record (it gained `pbp76`, `pbp88`, `pbp89`). The row says why. `pex17` gained `pbp19`.

What is left or risky:
- Three queued rows now wait for decision 4 through `pbp06` and `pbp16`: `pbp25` (load the programmes), `pbp28` (the fixture city night) and `pbp43` (good-for from map data and the seed). `pbp43`'s map-data half needs no decision; splitting it would free that half. I did not split it: that is a plan change beyond the four majors.
- The longer chains: the phone Explore rows now run one after another (`pex41`, `pbp55`, `pbp56`, `pbp60`, `pbp104`, `pbp117`), and `pbp65` (re-plan) now waits for the `p10b29` merge through `pbp85`. The gap loop `pex49` now comes after the cost rows that share its folder.
- Two wave 2 rows still wait for later waves (minor 6), and minors 5 and 7 to 10 are open.

## Founder said
nothing
