# Hand-over: plg3x rev1 (review, round 1)

Status: finished
Model and effort: opus, high
Branch: claude/plg3x-rev1-a1-vvp3ng, from the tip of oracle/plg3x (166ca15d).

## What I did

I reviewed `git diff ad6fffae...166ca15d` (plg3x: hold offer, K8, head count after the lock, table lost T25). I judged it against `plan/G3-PARTS.md` on oracle/g3split (parts plg3x1 and plg3x2), `plan/12` (T22, T25, K1, K7, K8, 1.4, 2.3, rows 30 and 45) and `.handover/plg3x-build.md`. The report is `.review/plg3x-r1.md`.

Result: 11 findings, 0 blockers, 4 majors, 5 minors, 2 lows. Verdict: fix needed.

- Major 1: round 1 was not earned. None of the part's own contract tests has run anywhere, the builder's run or this one.
- Major 2: K8 can be got round. Moving the time window, confirming a window or setting slots recomputes K1 without the live hold, so the cutoff can pass K7.
- Major 3: the hold offer ignores the clock. A shape D plan keeps offering a hold after its K7 has passed.
- Major 4: walk-in places after a lost table go only to whoever called the route. No `plan_walkin_offer` row is written and nothing shows on the card, so the organiser never sees them after a member's "Problem at the door" or a G7/G8 call.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo build`: done (the API needs them).
- `pnpm --filter @tonightly/contracts typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors).
- `apps/api/test/contract/plans-booking-side.test.ts`: NOT RUN. It needs the Supabase Postgres stack. This container has no Docker daemon (`docker ps`: cannot reach `/var/run/docker.sock`) and no PostGIS. I read the test and the new SQL closely instead. Run it on jenga-cloud.

Nothing was fixed (report only). No CI was run. Nothing was bought, sent or deployed.

## Founder said

Nothing.
