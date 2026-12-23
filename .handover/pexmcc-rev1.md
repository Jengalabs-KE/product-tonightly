# Hand-over: pexmcc-rev1 (review of pexmcc, round 1)

Status: started (paused for order 39: no heavy command until "go on")
Model: Opus 5.6, effort high
Branch: oracle/pexmcc-rev1-a1 (commit only, nothing pushed)

## Founder said

Typed in this window, 23 Dec 2026, 07:14 EAT (signed "Orchestrator"):

> Orchestrator, order 39: please start no new tests, builds or other heavy commands until I write 'go on' (about 25 minutes). Let a running one finish. Reading, writing and committing may go on; do not end your session for this and do not report untested work as finished.

What changed because of it: no test is started until "go on". Nothing of mine was running when it came.

## Where it stands

Done, with results:
- The job's 28 new tests: all fail on the old code (399468e2c), all pass on a trial merge with main (c74a453c4).
- Trial merge: new and matching files `279 passed`; ten files beside the change `321 passed`; admin `21 passed`,
  types and lint clean (from the build cache).
- My own 30 cases on the trial merge: `12 failed, 18 passed`. On the old code: `13 failed, 17 passed`.

Not done yet (waits for "go on"):
- One failing case (a time typed in "Edit and publish") may be caused by my test setup. To be run again.
- One failing case depends on random ids. To be repeated on both versions.
- The smallest fixes for the report have not been tried.
- The report `.review/pexmcc-r1.md` is not written, so there is no verdict yet.

## Findings so far (not final)

Seen in the first run of my cases:
- "Same event" leaves the old time on show when both times were listed together in one read before the old one went.
  This worked on the old code (399468e2c), so the fix for finding 1 broke it.
- One approved event and one unanswered (or rejected) event, then a read with only a new time: approving the new time
  replaces the approved event, not the nearest one.
- Two approved events, one moves: the card can suggest the other one, and Merge then hides the moved event. It depends
  on random ids, so it is to be repeated.
- Smaller: a daily show whose feed lists only the next night is taken for a moved time; staff hide the old listing
  first and the new one gets no ticket link; finding 5 of the last check is still there, as the job says.

Main moved to c12aff4cd: none of its changes touch these files, and the branch still merges cleanly.
Ready to run after "go on": my cases on the trial merge, the old code and a scratch copy with the smallest fixes.

## To clean up at the end
Databases `tonightly_pexmcc_rev1`, `tonightly_pexmcc_rev1b`, `tonightly_pexmcc_rev1c`.
