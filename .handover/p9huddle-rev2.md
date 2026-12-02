# Hand-over: p9huddle rev2 (review round 2)

Status: finished
Model and effort: opus (Opus 5.5), high
Branch: claude/p9huddle-rev2-a1-2c2sba

## What I did

I reviewed the round-1 fix on `oracle/p9huddle`. The fix is commits `c7642f7..174b9fc`. I checked it against the G0 spec on `origin/oracle/p7spec` (`docs/product/04`). I then re-ran a set of attacks on the fixed code. The report is `.review/p9huddle-r2.md`.

## Result

- Round 2 found 14 items: 0 blockers, 0 majors, 12 minors and 2 lows.
- Verdict: **minors only**.
- Tests: pass.
- Both round-1 majors are fixed:
  - Picks become In votes when the vote opens. The spec's example (B 3, C 2) now gives B.
  - When everyone passes on every place, there is no winner and no lock on its own.
- New minors:
  - A place nobody voted on can still win, with 0 In, when everyone passed on the rest.
  - Fix1 took the re-pick ground away from a picker who tapped In on their own pick.
  - An old pick comes back as an In when the newer pick's place is removed by a Can't.
- The other 9 minors and 1 low left open from round 1 are carried in the report, so they reach OPEN-ITEMS.

## Checks run

- `packages/huddle-engine`: typecheck, lint and tests pass (174 tests).
- `apps/api` typecheck passes.
- `apps/mobile` typecheck passes, and its tests pass (395 tests).
- `apps/api` tests were not run. They need the Docker database, which this cloud session does not have.
- I ran 22 attack cases in a temporary test file, then deleted it. It was never committed.

## Files

- `.review/p9huddle-r2.md`
- `.handover/p9huddle-rev2.md`

## Founder said

(nothing)
