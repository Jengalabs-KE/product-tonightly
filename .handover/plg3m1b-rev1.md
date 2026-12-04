# Hand-over: plg3m1b review round 1

Status: finished

Model and effort: opus (Opus 5.5), high. Fresh reviewer session; I did not write this code.

## What I did
- Reviewed `git diff e5260c0...origin/oracle/plg3m1b` (move route, contracts, tests) and `.handover/plg3m1b-build.md` against plan/12 T13 and 2.5 and the design in the brief.
- Checked round 1 was earned (decision 144 (6)): "Done when" has a test per line, the builder pasted test, typecheck and lint output, and the self-check lists known limits. Yes on all three.
- Built a test database and ran only the diff's tests: all pass (API 34 of 34, contracts 23 of 23).
- Confirmed the major finding with a throwaway probe test on the test database (deleted, not committed).

## Result
Report: `.review/plg3m1b-r1.md`. Findings 8: blockers 0, majors 1, minors 6, low 1. Tests: pass. Verdict: fix needed.

The major: after a move, K1 is still worked out from the Plan's `created_at`. An open Plan made on an earlier day and moved to tonight (after 12:00 local) gets a cutoff already in the past and no K1 or K2 timer, so it never prompts or locks on its own. The builder's note that this is "the same as creating a plan that close to the time" is wrong: a new Plan gets a future cutoff.

Minors, in short: `venueSaid: "yes"` is not tied to the text the venue saw; the booking's table time snaps to the window start; K4 and K13 are not sent again for the new day (`timers.ts`, off limits); a date move is told as "The place changed"; `planDate` may match the UTC date; a window that already started is accepted and can move a booking into the past. Low: named guests stay `in` with no word to the organiser.

## Test database (kept outside the repo)
Postgres 16 cluster `rev` on port 54422, database `tonightly_api_test`; PostGIS from apt; pgvector 0.8.0 built from the PGXN source (GitHub source is blocked in this session); stand-in roles and `auth`, `realtime`, `storage`, `vault` schemas written for this run; 59 migrations applied in order. `@tonightly/geo` and `@tonightly/huddle-engine` built first (`dist` missing on a fresh clone). `pnpm install --frozen-lockfile` warns about ignored build scripts (esbuild, sharp); the tests ran anyway.

## Next
A fix round for finding 1 (and the minors the orchestrator wants), then review round 2.

## Founder said

(nothing in this session)
