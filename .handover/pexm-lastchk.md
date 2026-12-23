# pexm-lastchk: the one last check of the partner moved-time fix

Status: finished

Model and effort: the model the brief for pexm-lastchk names, effort high. The model name is left out of this file
under the rule against naming AI tools in pushed files.

## Founder said

(nothing)

## Result

0 blockers, 2 majors, 5 minors. Report: `.review/pexm-lastchk.md`.

The three majors of the last check are closed for the inputs it gave. Two cases beside them are open:

1. The fix broke this: an event that moves twice leaves its old time on show when another showing was once listed beside
   it. A few-line fix was tried on a scratch copy and works.
2. The fix left this open, and it is on main today: "same event" answered while both times are still in the feed leaves
   the old time on show.

Nobody can meet them now, because every feed that reaches this code is off.

## What changed

Two files on this branch: the report and this hand-over. No code. The merge with main was local and not pushed.
Main merged: 90af6932a381c10a05430816ee662af75d59a76f. Main later moved to 936f6ee3e: still no conflict, no shared file;
tests not run again.

## Tests run, on the merge

- Discovery, all files, database on: `149 passed in 14.49s`, `142 passed in 18.14s`,
  `424 passed, 14126 warnings in 49.16s`, `1178 passed, 1 skipped, 3766 warnings in 44.09s`
- Admin unit: `Tests 128 passed (128)`, `Tests 33 passed (33)`, `Tests 38 passed (38)`
- Admin database: `Tests 154 passed (154)`, `Tests 9 passed (9)`, `Tests 53 passed (53)`
- Admin type check and lint: both ended clean
- Admin browser flows: 10 of 13 pass, `4 passed`, `5 passed`. The 3 that fail also fail on plain main
- My own cases: `8 failed, 123 passed, 7 skipped in 87.91s`, all 8 under the two majors

## Done when

- Fix merged locally with main, merge not pushed: done.
- Each named major checked: done, all closed for their inputs.
- Whether the fix broke anything: done, one case (major 1).
- Faults already on main named: done, in the report.
- All tests and type checks of both changed packages: done. Discovery has no type checker set up.
- Main's sha and what landing needs: done, in the report.
- Partner source off, nothing switched on: done.

## Known limits

- The browser flows ran on the browser already on this machine, not the exact build the repository pins.
- Four of the five minors were taken from the earlier check, the job's hand-over and the code, not run again.
- The suggested fix for major 2 was not tried.
- My own test cases are not kept; the inputs are in the report. The local database and scratch copies are removed.

## Left

- The orchestrator chooses: land now with the two majors written down, or fix them first.
- Either way, fix both before a feed without ids goes on.
