Status: blocked
Model and effort I ran as: opus, medium
What I did: checked the Needs list (Step 1). Two needs fail, so I stopped before building, as the brief says.
Files changed: .handover/pt39-build.md
Wiring files touched: none
Tests run and result: none (nothing built)
Database tests for the server gate: none (nothing built)
Self-check against the brief: not reached; stopped at Step 1.
Known limits: not reached.
What is left or risky: the whole build (Steps 2 to 6). Unblock first, then rerun this part.

Blocked on (only if blocked):
1. The v3 files are not on my starting branch. `oracle/pt39` (9c124f40) has no `design/prototype-v3/`.
   They are on `origin/main` only (landed in b86e9f51 "Land pv3"). `oracle/pt39` must be brought up to
   `main`. I did not merge it myself.
2. Nothing in the repo shows Nilay approved v3. I looked on `origin/main` (after `git fetch origin main`):
   - `DECISIONS.md`: the only prototype approval is #41, for v2 (2 Dec). No entry for v3.
   - `STATUS.md`: no mention of v3 or its approval.
   - `design/prototype-v3/README.md`: says v3 is "for the design and UX review rounds, then for Nilay by
     Friday night, 11 Dec". No approval line. Its open question 6 (T39) is still open, with the safe
     default "counts only, no names, until row 3.4 decides".
   - `plan/19` says P4 builds "what Nilay approved in v3", gated on "Nilay approves v3".
3. Also worth knowing before the rerun: the v3 README says under Known limits that "T39 vote hiding ...
   [is] not drawn". So even once approved, v3 has no drawing of the switch or the hidden state. The
   brief's goal says "as drawn in v3". A rerun needs either a v3 drawing of T39 (row 3.4) or a line in
   the brief saying how the switch and the "votes are hidden until the vote closes" state should look.

## Founder said
nothing
