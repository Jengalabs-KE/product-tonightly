# Hand-over: plself2 rev1 (review round 1)

Status: finished
Model and effort: opus (Opus 5.5), high

Result: `.review/plself2-r1.md`. 7 findings: 0 blockers, 0 majors, 3 minors, 4 lows. Verdict: minors only.

What I reviewed: `git diff 12413b1a...919cba1c` (oracle/plself2). 13 of its 16 code files are already identical on `origin/main`. The real follow-up is 3 files: `bookings/self/routes.ts` (check-in needs the person to be In, the time to be from 60 minutes before the table to 4 hours after, and the plan to be open), the new `bookings-self-checkin.test.ts` (20 tests) and 3 set-up lines in `bookings-self.test.ts`. I read them against plan/12 T11, K20 and row 40. Round 1 was earned: the definition of done, the self-check (`.handover/plself2-checkin2.md` on `oracle/plself2-checkin2-mac`) and the pasted full test run (`.handover/plself2-dbtest.md`, run A: 330 of 330 API, 2667 of 2667 pgTAP) are all there.

The minors, in short:
1. The README and the contract header still say "any approved member" may check in.
2. The test for "the window follows the confirmed time" does not tell the two times apart: the answer sets both to the same value.
3. After the 4-hour close, nothing in the API moves the plan to `happened` or closes the booking. "Did you go?" does not reach T11, and T17 is not built.

What ran:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- Built `@tonightly/huddle-engine` and `@tonightly/geo`: done.
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/contracts typecheck`: pass (`$ tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/api lint`: pass. `pnpm --filter @tonightly/contracts lint`: pass.

Not run, so not counted as passed: `approvals-standing.test.ts`, `bookings-self-checkin.test.ts`, `bookings-self.test.ts` (`bookings-self-helpers.ts` is a helper, not a test) and `supabase/tests/g4_self_booking_test.sql`. They need Postgres with PostGIS and pgvector. This container has Postgres 16 without them and no Docker daemon. No GitHub Actions were run.

Files written: `.review/plself2-r1.md`, `.handover/plself2-rev1.md`. Nothing else changed.

## Founder said

Nothing during this session.
