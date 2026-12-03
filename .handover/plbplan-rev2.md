# Hand-over: plbplan rev2 (review round 2 of the Plansy build plan)

Status: finished

Model: fable. Effort: high.
Branch: oracle/plbplan-rev2-a1 (commits only, no push: the brief's first paragraph says this session never pushes and the orchestrator reads this folder).

## Founder said

Nothing. Nilay did not type in this session.

## Result

Report: `.review/plbplan-r2.md`. Round 2. 6 findings: 0 blockers, 1 major, 4 minors, 1 low. Tests: pass. Verdict: **fix needed** (one small major).

Round 1's four majors:

- Major 1 (CSVs under `ops/`): fixed. `pbp19` is buildable; a trial on a copy of `ops/` gave the four results its done line asks for.
- Major 2 (venue pages): fixed. `pbp06` and `pbp16` are held for decision 4; the decision is not answered.
- Major 3 (doc 20): fixed. `pbp02` waits for `pex03` clean; `pbp13` reviews against doc `20`.
- Major 4 (shared files): fixed for every path the rows name (0 pairs by my own script). Three pairs are left that hide in words. That is the one major.

The major (finding 1): the plan now says two rows that own the same file "always" have an After path. Three places break that:

1. `ops/tools/opscheck.py` and its test: the `pex05` fix branch now edits them too (after this fix was written). `pbp19` waits only for the `pex04` merge. `oracle/pex04` and `oracle/pex05-fix1-a1` already conflict in both files.
2. `services/agents/src/booking/reply.ts`: `pbp82` ("one line at each call site") against `pbp81` and `pbp91`.
3. `apps/web/app/(consumer)/ask/`: `pbp70` ("the same on web") against `pex43` and `pbp61`.

The fix is about five small edits to the plan text; the report names each.

Minors: `pex16` is marked READY but is already built on `oracle/pex16` (so 9 can start, not 10); some new After entries make rows wait longer than they need (the hand-off chain now sits behind `pbp74` and decision 41); `pbp25`, `pbp28` and `pbp43` wait for decision 4 though their code does not need it; three things `pbp19`'s brief must say.

## Tests run

- `grep -c '| READY |$' plan/PLANSY-BUILD-PLAN-2026-12-03.md`: 10.
- `timeout 900 python3 ops/tools/opscheck.py validate`: `OK: 8 data files checked, 0 problem(s)`.
- My order and overlap script: 191 rows, 0 missing ids, 0 cycles, 0 overlaps, 10 READY.
- `git merge-tree --write-tree origin/main oracle/plbplan`: clean.

## What I changed

Only `.review/plbplan-r2.md` and this file. The plan was not changed. No push, no merge, no test suite, no GitHub Action.

## For whoever merges other lanes

- `oracle/pex04` and `oracle/pex05-fix1-a1` conflict in `ops/tools/opscheck.py` and `ops/tools/tests/test_opscheck.py`. The second to merge needs a hand merge.
- `oracle/pex16` and `origin/oracle/pex10-finder-mac` both change the discovery `cli.py`; a trial merge is clean.

## Not done

- Round 1's minors 5 to 10 were not looked at again (the brief says so).
- Owns that name no file ("tests", "a migration", "a job entry") cannot be compared; more hidden pairs may exist. The report's "Not checked" lists this.
