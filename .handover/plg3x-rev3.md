# Hand-over: plg3x rev3 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/plg3x-rev3-a1-2h0ati (based on origin/oracle/plg3x 4c1767e)
Report: `.review/plg3x-r1.md` (Round 1, 11 findings: 0 blockers, 2 majors, 7 minors, 2 lows; Tests: fail; Verdict: fix needed)

## What I did
- Read the earlier report, the build, fix1 and rev1 hand-overs, and the whole diff `origin/main...origin/oracle/plg3x`.
- Checked the 4 old majors against fix1:
  - 1 (tests never run): fixed. fix1 ran 62 of 62 on a hand-made Postgres with the real migrations.
  - 2 (K8 got round by moving the time): still open. The cap reaches the timers, the stored deadline and the view, but not the engine's lock decision (`lockStep` uses `cutoffOf(plan)` with no hold). With a live hold, the capped K1 and K2 timers fire and do nothing. The plan never locks before the hold's confirm-by. I confirmed this with a scratch script against the built engine.
  - 3 (hold offer ignored the clock): fixed. Leaving out the 09:00 to 21:00 check at viewing time is acceptable.
  - 4 (walk-ins only for the caller): still open. The place ids are only in the notification payload, which no route returns, and the plan view does not carry them.
- Merge with main: content conflicts in `plans/loop.ts` and `contracts/src/plans.ts`. Both sides only add lines, so the fix is to keep both. Main's notify catalogue does not know `plan_table_lost` or `plan_walkin_offer`, so the worker marks those rows `failed`. `oracle/plg3n1` adds both types and must be merged first.
- Old minors 6 to 9 and lows 10 to 11 still hold. New minor: "Problem at the door" after someone checked in leaves the booking `completed`.

## Tests run
- typecheck (contracts, api): pass. lint (contracts, api): pass.
- `route-table` and `coverage`: pass, 11 of 11.
- `plans-booking-side`, `plans-lifecycle` and `bookings-self`: NOT RUN. There is no Docker and no PostGIS or pgvector here, and the connection was refused. Details are in the report.

## Left for the fixer
- Majors 1 and 2 in the report, each with a test.
- Merge order: `oracle/plg3n1` goes to main before this part.

## Founder said
nothing
