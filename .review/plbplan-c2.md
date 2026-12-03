# Targeted check: plbplan, after round 2 (the Plansy build plan)

Check: 2
Fixed: 1
Still open: 1
Tests: pass

Verdict: the round 2 major is fixed in all three places, (a), (b) and (c). The fix opened one new gap of the same kind: `pbp70`'s web "Why this place" row now owns `apps/web/app/(consumer)/plans/`, and the UI lane's web booking rows `pui25` (and `pui40` in the newer UI plan) own `apps/web/app/(consumer)/plans/[planId]/_booking/` and its page. No After path joins them. That is counted as 1 major under "Still open". Fix needed: one small edit to `pbp70` (finding 1 below).

What I read: `.handover/plbplan-fix2.md`, finding 1 of `.review/plbplan-r2.md`, and `git diff ac79ba37 a574d1d1 -- plan/` (6 lines in the plan). Line numbers are lines of `plan/PLANSY-BUILD-PLAN-2026-12-03.md` at a574d1d1. Branches were fetched on 4 Dec; `origin/main` is at 85061070.

## The three places of round 2's major

| Place | Now | Evidence |
| --- | --- | --- |
| (a) `ops/tools/opscheck.py` and `ops/tools/tests/test_opscheck.py` | **Fixed** | `pex05` (line 775) owns both files and has After "pex02, pex04 merged". `pbp19` (line 795) has After "pex04 merged, pex05 merged", status "gated: `pex04` and `pex05` merges". The in-flight line (757) names `pex05` and says "Merge `pex04` first, then `pex05`". Owners of `opscheck.py` by script: `pex04`, `pex05`, `pbp19`, `pex17`; every pair has an After path: `pex04` -> `pex05` -> `pbp19` -> `pex17` (`pex17` also after `pex04` directly). Owners of the test file: `pex05` -> `pbp19`. The fix hand-over's chain is true |
| (b) `services/agents/src/booking/reply.ts` | **Fixed** | `pbp82` (line 918) names its five call sites and has After "pbp08, pbp74, pbp81, pbp91, the booking agent merged". Owners of `reply.ts` outside wave 6: `pbp81`, `pbp91`, `pbp82`, `pbp83`, `pbp84`; every pair is ordered: `pbp81` -> `pbp91` -> `pbp82` -> `pbp83` -> `pbp84`. The other four call sites: `finder/classify.ts` and `finder/extract.ts`: `pex44` -> `pbp82` -> `pbp83`; `plan/manager.ts`: `pbp84` -> `pbp85` -> `pbp65` with `pbp82` before `pbp84`; `review/helper.ts`: `pbp82` only (and wave 6 `pbp132`, `pbp139`, which own "settings" and a runbook; `pbp132` comes after `pbp82`). On main today the call sites are still exactly these five (`git grep "task: '"` below), including the booking agent part 1 merged at 85061070 |
| (c) `apps/web/app/(consumer)/ask/` | **Fixed** | `pbp70` (line 906) names `apps/web/app/(consumer)/ask/` and has `pbp61` in After. Owners: `pex43`, `pbp61`, `pbp70`; chain `pex42` -> `pex43` -> `pbp61` -> `pbp70`. The fix hand-over's chain is true |

## What the fix broke

1. [major] plan line 906 (`pbp70`), against the UI plan rows `pui25` and `pui40`. The fix chose `apps/web/app/(consumer)/plans/` for `pbp70`'s web "Why this place" row (its own known limit). Inside this plan no other row owns that folder. But the web booking screens that row must sit on are built by the UI lane, and those rows own the same folder:
   - UI plan of record (`design/PLANSY-UI-EXPLORE-2026-12-03.md` at 82ac5498, copied from `oracle/tonightly-ui-plan-mac`, the source line 19 names): `pui25` "Web booking: the sheet as a 560 dialog ..., the tracker and the options on the plan page", Owns `apps/web/app/(consumer)/plans/[planId]/_booking/`, After `pui19`, `pui20`, `pui23`.
   - Newer UI plan (`oracle/puiplan` at 8840861a): `pui25` (web booking part 1) owns `plans/[planId]/_booking/` and `plans/[planId]/page.tsx`, After `pui20`, `pui02`; `pui40` (web booking part 2: "booked and the pass", the options) owns the same two paths, After `pui23`, `pui25`.
   - `pbp70`'s After names `pui19` and `pui22`. Both are phone-only rows (`apps/mobile/src/features/plan/...`). Neither `pui25` nor `pui40` is before them, and nothing puts `pbp70` before either. So no After path joins `pbp70` to `pui25` or `pui40`.
   - Real case: once `pbp69` and `pui22` are done, `pbp70` can start while `pui25` is building the web booking dialog in the same folder, or before it has started. Then the web "Booking details, Booked, It's on" screens do not exist yet, and `pbp70` either builds its own web booking screen (a second copy of `pui25`'s work) or leaves its web half undone. The plan's rule at line 733 ("two rows that own the same file or folder always have an After path between them") is broken again, by the same kind of path round 2 found.
   - Fix: add `pui25` (and `pui40`, if the newer UI plan is the one of record) to `pbp70`'s After, and name the web place as `apps/web/app/(consumer)/plans/[planId]/_booking/` (reasons row). The UI lane line in the in-flight table (line 763) already lists `pbp70`, so it needs no change.

Seen, not counted (it was there before the fix and the fix did not touch it): on the phone, `pbp70` owns `apps/mobile/src/features/plan/booking/` for "the alternates after a decline", and `pui23` ("When it doesn't work ... the next pick and its reasons") owns `apps/mobile/src/features/plan/booking/Options.tsx`. `pui23` comes after `pui20` (plan of record) or `pui22` (newer plan), not before `pbp70`. The same edit can add `pui23` to `pbp70`'s After.

## The six things the brief asked

1. **(a), (b), (c) fixed?** Yes, all three, by following the After chains in the table (above).
2. **The fix broke nothing else in the table.** 191 rows; every After id exists; 0 cycles; 0 unordered shared paths outside wave 6, with paths named in words for the changed rows read in (the five call sites, the web folders, short names like `ask/` taken against the row's first full path). No row waits for a later wave or a held row that did not before: the list is the same before and after the fix (`pbp25`, `pbp28`, `pbp43` on held rows; `pbp27`, `pbp30` on a later wave, all from earlier rounds). All new After ids are wave 1 to wave 1 (`pex05` on `pex04`, `pbp19` on `pex05`) or wave 4 to wave 4 (`pbp82` on `pbp81` and `pbp91`, `pbp70` on `pbp61`). No order is wrong. The one gap is with the UI lane's rows, which the table script cannot see (finding 1).
3. **Statements agree with the rows.** READY: 10 by count, unchanged; the line 36 count is right. Line 741 ("waits for the `pex04` and `pex05` merges") matches `pbp19`. Line 739's status words: `pbp19` "gated" waits for branches to merge, as the words say. In-flight line 757 matches `pex05`, `pbp19`, `pex17` and the five CSV rows. `pbp19`'s status names both merges. `pbp82`'s status ("gated: `p10b29` merge, then `pbp81` and `pbp91` (same file)") matches its After; `pbp81` is itself gated on the same merge and `pbp91` comes after `pbp81`.
4. **`apps/web/app/(consumer)/plans/` for `pbp70`.** It clashes with `pui25` (and `pui40`), with no After path: finding 1. A side note: on main `apps/web/app/(consumer)/plans/` holds only thin route pages (`page.tsx`, `[planId]/page.tsx`, `new/`, `square-up/`); the plan screens are in `apps/web/src/consumer/plan/`, and the web Ask cards are in `apps/web/src/consumer/components/`. No row in this plan owns those `src/` folders, and `pex43`, `pbp61`, `pbp70` are ordered among themselves, so this is not a second clash; it is a reason to name the `_booking/` folder exactly.
5. **`pex05` waiting for the `pex04` merge.** Sound. Each branch merges cleanly into main alone; together they conflict in `opscheck.py` and its test (trial below), so one must go first and the second needs a hand merge. `pex04` is nearer: fix 2 done (`oracle/pex04` at fec64ee8, 23:57 on 3 Dec), a targeted check next. `pex05` (`oracle/pex05` at 36aa5e15) had round 2 with 2 blockers and 3 majors, partly waiting on questions for Nilay. So "`pex04` first, then `pex05`" matches the branches and delays nothing that could merge sooner. It also makes `pex22` ("pex05 merged") wait for `pex04` through `pex05`; that is wave 2 after wave 1, not wrong.
6. **No decision answered, no scope added, no file outside the plan and the hand-over.** `git diff --stat ac79ba37 a574d1d1`: the plan (12 lines, 6 rows changed) and `.handover/plbplan-fix2.md` only. No decision row changed. `pbp70`'s web part was already in the row as "the same on web"; naming folders adds no work.

## Small points (not counted)

- [low] line 774: `oracle/pex04` also edits `ops/tools/tests/test_opscheck.py` (65 lines), but `pex04`'s Owns names only `opscheck.py`. The order is still right: `pex04` comes before `pex05` and `pbp19`, the other owners.
- [for information] Status words the fix did not touch are now old: `pex04` says "68 rows, `oracle/pex04-seeds1-mac`" (the branch is `oracle/pex04`, 69 rows, fix 2 done); `pex05` says "unverified first pass, `oracle/pex05-list-mac`" (now `oracle/pex05`, round 2 done). Line 760 says the booking agent `p10b29` is "in review", but "Booking agent part 1 ... (B29)" merged into main at 85061070 (00:10 on 4 Dec, after this fix). Whether that counts as "the booking agent merged" for the six gated rows is for the next plan update.

## Tests run

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 8 data files checked, 0 problem(s)

$ python3 -I c2check.py <worktree> a574d1d1 <paths>     (my own script, outside the repo; not kept)
rev a574d1d1: rows 191
unknown After ids: []
cycles: []
unordered shared pairs (not wave 6): 0
owners of ops/tools/opscheck.py: ['pex04', 'pex05', 'pbp19', 'pex17']      every pair ordered
owners of ops/tools/tests/test_opscheck.py: ['pex05', 'pbp19']             ordered
owners of services/agents/src/booking/reply.ts: ['pbp81', 'pbp82', 'pbp83', 'pbp84', 'pbp91', 'pbp132', 'pbp139']
    all pairs ordered except pairs with wave 6 rows pbp132 and pbp139 (left out by the rule)
owners of apps/web/app/(consumer)/ask/: ['pex43', 'pbp61', 'pbp70']       every pair ordered
owners of apps/web/app/(consumer)/plans/: ['pbp70']
waits on a held row or a later wave: pbp25, pbp27, pbp28, pbp30, pbp43   (same list at ac79ba37)
READY 10

$ git grep -n -E "task: ?['\"]" origin/main -- services/agents/src
services/agents/src/booking/reply.ts:93:    task: 'booking.read_reply',
services/agents/src/finder/classify.ts:40:    task: 'finder.classify',
services/agents/src/finder/extract.ts:54:    task: 'finder.extract',
services/agents/src/plan/manager.ts:354:        task: 'plan.read_message',
services/agents/src/review/helper.ts:149:        task: 'review.draft',

$ git merge-tree --write-tree --name-only origin/main oracle/pex04      clean (tree only)
$ git merge-tree --write-tree --name-only origin/main oracle/pex05      clean (tree only)
$ git merge-tree --write-tree --name-only oracle/pex04 oracle/pex05
CONFLICT (content): Merge conflict in ops/tools/opscheck.py
CONFLICT (content): Merge conflict in ops/tools/tests/test_opscheck.py

$ git grep (UI plan rows, at 82ac5498 and oracle/puiplan)
82ac5498   pui25  Owns apps/web/app/(consumer)/plans/[planId]/_booking/                        After pui19, pui20, pui23
puiplan    pui25  Owns plans/[planId]/_booking/ (new), plans/[planId]/page.tsx (mount)          After pui20, pui02
puiplan    pui40  Owns plans/[planId]/_booking/ (from pui25), plans/[planId]/page.tsx (mount)   After pui23, pui25
both       pui19, pui22: phone files only
```

The same script on the plan before the fix (ac79ba37) gives 191 rows, 0 missing ids, 0 cycles, the same five waits, READY 10, and shows the three gaps of round 2: `opscheck.py` with no `pex05`, `reply.ts` with `pbp82` missing, the web Ask folder with no `pbp70`.

## Not checked

- Round 2's minors and low (out of scope).
- Rows the fix did not touch, beyond what the script reads.
- Other `pui` rows against `pbp` rows, apart from those that own the web `plans/` folder and the phone booking folder.
- No test suite, install or GitHub Action was run. Only `validate`, git read commands and one throwaway script.
