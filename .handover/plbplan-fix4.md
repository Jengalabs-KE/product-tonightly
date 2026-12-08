Status: finished
Model and effort I ran as: sonnet, medium
What I did: Took main's plan file (`git checkout origin/main -- plan/...`), then edited only the `pbp70` row (copied from `88de417e`, no merge or cherry-pick). The web part now owns `apps/web/app/(consumer)/plans/[planId]/_booking/` (reasons row inside the `pui25`/`pui40` screens) and the After adds `pui23`, `pui25`, `pui40`.
Files changed: plan/PLANSY-BUILD-PLAN-2026-12-03.md, .handover/plbplan-fix4.md
Wiring files touched: none
Tests run and result:
- `python3 ops/tools/opscheck.py validate`: pass ("OK: 8 data files checked, 0 problem(s)")
- `git diff origin/main -- plan/PLANSY-BUILD-PLAN-2026-12-03.md`: exactly the `pbp70` row (1 insertion, 1 deletion)
- `git grep -n -E "pui(23|25|40)" HEAD -- plan/PLANSY-BUILD-PLAN-2026-12-03.md`: line 906, the `pbp70` row only
- `git diff --name-only origin/oracle/plbplan HEAD`: `.handover/plbplan-fix4.md`, `plan/PLANSY-BUILD-PLAN-2026-12-03.md`
Database tests owed: none
Self-check against the brief:
- `pbp70` After has `pui23`, `pui25`, `pui40`: the git grep above shows them on line 906.
- Names `apps/web/app/(consumer)/plans/[planId]/_booking/`, not the whole `plans/` folder: the row now reads "`apps/web/app/(consumer)/plans/[planId]/_booking/` (reasons row; the web booking screens are built by `pui25` and `pui40`, which own this folder and `plans/[planId]/page.tsx`, so this row only adds the reasons row inside them)".
- Main's newer rows kept: the diff against main is the `pbp70` row alone. I compared fix2's six changed lines (ac79ba37 to a574d1d1) with main. Five are identical. `pex05` (131.05) is newer in main (carries Nilay's 4 Dec words "Accept ~71 rows" and "Yes, add bars and clubs"), so I kept main's.
- No After id missing, no cycle. In the UI plan on `origin/oracle/puiplan`, rows 133.19 to 133.23 and 133.25, 133.40 exist. Chain: `pui19` -> `pui20` -> `pui21` -> `pui22` -> `pui23`; `pui25` after `pui20`, `pui02`; `pui40` after `pui23`, `pui25`; `pbp70` after `pui19`, `pui22`, `pui23`, `pui25`, `pui40` and pbp69, pbp54, pbp60, pbp61. The UI plan never names `pbp70`. Rows after `pbp70` are `pbp71` and `pbp80`. So every owner of the web `_booking/` folder (`pui25`, `pui40`) and of the phone `plan/booking/` folder (`pui19` to `pui23`) comes before `pbp70`.
- Only the plan file and hand-over changed: the name-only diff above.
- Pushed: see `git log origin/claude/plbplan-fix4-a1-mcfami -1`.
Known limits: The `pui` ids resolve only in the UI plan on `origin/oracle/puiplan`, not on main. I did not run the pbp column-by-column After parse with a script; the cycle check was by hand on the rows named. Note for the merge: a later merge with main may show a conflict on the plan file. This branch's copy (main's plus the one `pbp70` row) is the one to keep.
What is left or risky: nothing. A targeted check follows.

## Founder said
nothing
