# Check: plansy-bplan plan, check 1

Date: 4 Dec 2026
Kind: independent check (one targeted pass, not a full review)
Under check: `plan/PLANSY-BUILD-PLAN-2026-12-03.md` on `oracle/plansy-bplan-plan-mac` (HEAD `5453d579`)
Findings checked: the 6 majors of `.review/plansy-bplan-plan-mac-r1.md` and finding 1 of `.review/plbplan-r2.md`
Checked against: `origin/main` at `b9018383` (fetched 4 Dec), all 487 other `origin` branch tips
Verdict: **CLEAN** (7 of 7 fixed; no new blocker or major in the READY rows)

Line numbers are lines of the plan file.

## The seven majors

| Finding | Result | Evidence |
| --- | --- | --- |
| r1 major 1: two plan copies, the reviewed one is on `oracle/plbplan` | FIXED | `git merge-base --is-ancestor origin/oracle/plbplan HEAD` prints yes (tip `a574d1d1`). The plan on this branch differs from the plbplan copy by 5 changed lines only (READY count 10 to 9, `pex16`, `plwa`). The plan is not on `origin/main` yet, so one copy reaches main. 191 rows parsed |
| r1 major 2: READY rows add `ops/` CSVs that `validate` refuses, no owner for `opscheck.py` | FIXED | No READY row names an `ops/` CSV outside a tests folder: the only `ops/` paths in the 9 are `ops/coverage/README.md`, `ops/tools/coverage.py` and `ops/tools/tests/fixtures/coverage-sample.csv` (line 937). `opscheck.py` line 346 skips any path with `/tests/`. `pbp01`, `pbp06`, `pbp07`, `pbp12`, `pbp16` all have `pbp19` in After; `pbp19` (After `pex04 merged, pex05 merged`, gated) owns `opscheck.py`. The `opscheck.py` owners pex04, pex05, pbp19, pex17 form one chain (script: every pair has an After path). `validate` on a copy of main's `ops/`: `OK: 8 data files checked, 0 problem(s)`, exit 0 |
| r1 major 3: `pex16` READY but already built | FIXED | `pex16` (line 809) status "in review: built on `oracle/pex16`, review round 1 found 1 major; not startable". `grep -n '\| READY \|$'` gives 9 rows and `pex16` is not one. Lines 36, 740, 998 say 9 (no "15" or "10" left). `git ls-remote origin` shows `oracle/pex16`. Residual (minor): Owns still lists only `extract.py`, `budget.py`, tests; the branch also changes `cli.py`, `config.py`, `schedule.py` (`git diff --name-only origin/main...origin/oracle/pex16`), which r1 asked to add. It matters only when `pex16` merges, and no READY row owns those files |
| r1 major 4: `pbp06`, `pbp16` read venue pages on sites with unread terms | FIXED | `pbp06` (line 782) and `pbp16` (line 792) status "held: decision 4". Source table line 172 says "Ask Nilay (decision 4). Held: `pbp06`". Decision 4 (line 1013) is unanswered and its Waits column is filled. Neither row is READY. The 9 READY rows read no venue or source site. `pbp04` and `pbp05` read owners' own terms and pricing pages and public Meta terms, logged out, to record facts only; no site content is taken |
| r1 major 5: `pbp02` built on unmerged doc 20 | FIXED | `pbp02` (line 778): After "pex03 clean", status queued, not READY. `pbp13` checks against doc `20` ("none defined twice"). In-flight table line 759 names `pbp02` under `pex02-fix1` |
| r1 major 6: later rows share files with no After path | FIXED | Script over all 191 rows (After graph closed over ancestors, exact backticked paths). `trending.ts`: the `packages/ranking/src/trending.ts` owners are `pbp32` (After `pltrend` merged), `pbp39` (After `pex15, pbp32`), `pbp119` (After `pex24, pbp48, pbp39`): ordered. `pbp38` and `pbp102` name other `trending.ts` files. `ask/store.ts`: `pbp73`, `pbp75` (After `pbp74, pbp73`), `pbp89` (After `pbp86, pbp75`): ordered. Admin `cost/`: `pbp86`, `pbp87` (After `pbp73, pbp86`): ordered. `booking/reply.ts`: `pbp81`, `pbp91`, `pbp82`, `pbp83`, all pairs ordered. Web ask folder `apps/web/app/(consumer)/ask/`: `pex43` then `pbp70`, ordered. Rule added at line 733 ("Two rows that own the same file or folder always have an After path"). Exact same-path pairs with no path: only `cli.py` (`pex10` with `pbp23` and `pbp43`, bare name; `pex10` is already building, `pbp23` waits for `pex25`) and `services/agents/` (`pbp132` with `pbp139`, both held, wave 6). None is a READY row |
| r2 finding 1: `opscheck.py` shared by pex04, pex05, pbp19 with no order; `pbp82` and `pbp70` shared-file places | FIXED | `opscheck.py` and its test: pex04 (After none), pex05, pbp19, pex17 in one chain (see major 2). `pex05` Owns names `opscheck.py` (checked by script). The `booking/reply.ts`, `classify.ts`, `extract.ts`, `plan/manager.ts` and web ask folder places are ordered (script, above) |

## The 9 READY rows

`grep -n '| READY |$'` gives 9: `pbp03`, `pbp04`, `pbp05`, `pbp08`, `pbp09`, `pbp10`, `pbp11`, `pex18`, `pex61` (lines 779, 780, 781, 784, 785, 786, 787, 811, 937).

- No unmerged dependency: every After is "none" (`pex61`: "none (reads a file, not the database)").
- `validate` refusal: none, see major 2.
- Terms: none reads a site whose terms are unread, see major 4.
- Not already built: no `oracle/<row>` branch exists for any of the 9 (`git ls-remote origin`). A scan of the diff of all 487 other branch tips against `origin/main` for the paths the 9 own found no hit. None of the new files exists on main. The files they build on exist on main (`guardrails/cost.ts`, `bakeoff/sets/venue-replies.ts`, `adapters/__init__.py`, `eval/suites/run-suites.ts`).
- Shared owns-paths: among the READY rows and every non-wave-6 row, none shares a path without an After path. The only unordered shares are with held wave 6 folder rows (`pbp131`, `pbp139`, `pbp141`), which the brief leaves out.

## Other checks

- One plan copy: `git merge-base --is-ancestor origin/oracle/plbplan HEAD` yes. `plan/PLANSY-BUILD-PLAN-2026-12-03.md` is absent from `origin/main`.
- Lines added vs `origin/main` (`git diff origin/main...HEAD -U0`): no vendor name from the brief's list. Commit messages: one merge commit from the other branch (`a574d1d1`) has a source branch name in its subject that names the vendor. It is history from the other branch, not a line this branch adds. Nilay may want to know before the merge to main (decision 146).
- Row count 191 (58 `pex`, 133 `pbp`); no After id missing.

## New findings

No new blocker or major in the READY rows. Minors, for the record only:

1. Line 809: add `cli.py`, `config.py`, `schedule.py` to `pex16`'s Owns before it merges (`pbp21` owns `schedule.py`; `pex10` and `pbp23` own `cli.py`).
2. `cli.py` by bare name is shared by `pex10`, `pbp23`, `pbp43` and (on its branch) `pex16`; `pex10` and `pbp23` have no After path. Name the full path in Owns and order them.
3. `pbp08`'s test fails on the next merge that adds a model task (r1 minor 11); not yet in the row.

## Tests run

```
$ git merge-base --is-ancestor origin/oracle/plbplan HEAD && echo yes
yes
$ grep -c '| READY |$' plan/PLANSY-BUILD-PLAN-2026-12-03.md
9
$ git archive origin/main ops | tar -x -C <scratch>; python3 ops/tools/opscheck.py validate
OK: 8 data files checked, 0 problem(s)        (exit 0)
$ python3 <my own script, outside the repo> (rows, After closure, exact-path pairs)
191 rows; missing After ids: []; READY 9
exact same-path pairs with no After path: cli.py (pex10, pbp23), cli.py (pex10, pbp43), services/agents/ (pbp132, pbp139: held)
$ for each of 487 origin branch tips: git diff --name-only origin/main...<tip> -- <paths the 9 own>
(no output)
$ git diff origin/main...HEAD -U0 | grep -i -E '<vendor names>' (added lines)
(no output)
```
