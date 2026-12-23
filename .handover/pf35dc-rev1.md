# pf35dc-rev1: independent check, round 1

Status: started (paused: waiting for "go on" before the browser run)
Model: opus (Opus 5.6), effort high
Branch: oracle/pf35dc-rev1-a1

## Where it stands
- Draft report: `.review/pf35dc-r1.md`. So far no blocker and no major. The verdict is not final.
- Done: reading, unit tests, the new test on the old code, a trial merge with main, type check and lint.
- Not done: the browser run (F6, the group journeys that use the changed `memberVote`, and my own cases for a full plan, Maybe after a pick, and fast taps). It waited 10 minutes for a slot, never started, and is not queued.

## Next, after "go on"
1. From the merged copy, through the gate: `tests/journey/run.sh --workers=2 -g "F6|REV"`, then the group journeys with `JOURNEY_SKIP_BUILD=1`.
2. F6 once with `REV_ORIG=1`, to confirm that `createAccount` is broken on main.
3. Finish the report, clean up, set the status to finished.

## To clean up at the end
- Throwaway worktrees `old` and `merged` in `~/Work/run/pf35dc-rev1-a1`.
- Database `tonightly_pf35dc_journey`, if the browser run has made it. The run uses ports 5188 and 5189.

## Founder said
- 2026-12-23, read at 04:54 (signed "Orchestrator"): "Orchestrator: the kit update runs its full tests soon and needs a quiet server. Let a test, build or browser run that is going now end, then start no new one until I write "go on" (about 40 minutes). Read, write code and commit in the meantime; if you are only waiting for a test, wait. Finish and hand over if your tests are already done."
  - What changed because of it: no new test, build or browser run is started until "go on".
