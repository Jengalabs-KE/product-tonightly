# Hand-over: pguest2 chkm (targeted check 3 of the merge-marker fix, fixm3)

Status: finished
Model: opus, effort: high
Branch: claude/pguest2-chkm-a1-8g6lts (base oracle/pguest2 at 103e1d4)

## Founder said

(nothing; Nilay did not type in this session)

## What I did

- Reviewed only the fixm3 diff (`git diff 0dabf925 103e1d4c`): routes.ts, guest-rules.test.ts and
  contracts/guests.ts. Compared it with main's side (`16c15746`) and pguest2's side (`982d750`, which I
  confirmed is `0dabf925^1`).
- Report: `.review/pguest2-c3.md`. Check: 3, Fixed: 1, Still open: 0, Tests: pass.

## Result

- The merge is resolved correctly. No marker is left. Main's `resetPlanLink`, name chips, `claimGuestName`
  and the named-guest "out" refusal survive. pguest2's rule survives: a decided group-loop plan takes a late
  join, in, out and a name, a happened plan takes none, and votes stay closed. The page, mock and fake API
  agree. The 201 test change is right. Nothing was deleted or skipped.
- Findings: 3 minor, 2 low. No blocker, no major.
  1. `LATE_JOIN` is a dead switch: `takesIn` now equals `takesAnswers`, so false closes nothing.
  2. The contract still says no route lets the organiser approve a guest. The same on both sides before the merge.
  3. The guest web page has no name chips or claim call, so a named person can be counted twice. Main's
     page has the same gap: later work.
  4. (low) The contract says "all five routes"; there are six.
  5. (low) The contract's decided-plan line does not say a claimed name cannot answer out.

## Tests

- contracts: 3 files, 23 tests pass.
- guest web unit tests: 11 files, 126 tests pass. I built `@tonightly/ui-web` and `@tonightly/fixtures`
  first; without them 2 suites could not load.
- API guest tests: not run. There is no PostGIS, no pgvector and no Docker daemon here. I relied on the
  fix's server result (52 passed).

## Next

- The orchestrator can collect this part. The minor findings are for a later build part. None blocks the
  merge.
