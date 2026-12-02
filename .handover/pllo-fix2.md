Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the one major (finding 1): the per-network cap of 20 now applies only to visitors anyone can make up (cookie and new visitors). Signed-in (Bearer) and signed `v` ids return `networkKey: null`, so a crowd of real people on one IP is counted in full.
Also changed, because the same lines in visitor.ts changed: minor 2 (order is Bearer, cookie, then `v`), minor 3 (a valid `v` with no cookie sets `lo_v`), minor 6 (network key uses a /48 for IPv6). Minors 4, 5, 7 and 8 are not touched (not on lines I changed).
Files changed: apps/api/src/modules/linkouts/visitor.ts, apps/api/test/contract/linkouts.test.ts, apps/api/test/contract/linkouts-db.test.ts, .handover/pllo-fix2.md

| Finding | Change | Test |
|---|---|---|
| 1 major: cap hit real accounts | `identify` returns `networkKey: null` for Bearer and `v` ids; cap kept for cookie and new visitors | linkouts.test.ts: "30 `v` people and 30 signed-in people on one IP count 30 each" (was 21; failed before, passes after); "20 cookie-less taps ... share one count" (50 taps -> 21, and 21 -> 22 -> 23 other-network checks); linkouts-db.test.ts (database store): 30 signIn accounts on one IP -> 30, 30 cookie-less taps from one IP -> 21. The old test that asserted 50 `v` people -> 21 is replaced. |
| 2 minor: `v` before cookie | order Bearer, cookie, `v` | "friends with their own cookies on a shared `v` link count separately" (sharer + 3 friends = 4, was 1) |
| 3 minor: `v` tap set no cookie | `lo_v` set with the `v` id when no valid cookie | same test: a `v` tap then a plain tap from that cookie jar counts 1 |
| 6 minor: IPv6 /64 | `ipKey(ip, 48)` | "IPv6 networks are capped per /48": 30 different /64s in one /48 -> 21 (was 30) |

Not fixed (not blockers or majors, not on lines I changed): 4 (requireStaff checks account), 5 (known visitor on a second network at cap), 7 (move linkouts.sql into supabase/migrations with the app.ts line; integrator step), 8 (low: retention delete comment). Note for the integrator: add `mountLinkouts(app, deps)` to app.ts and move linkouts.sql into supabase/migrations as one step.
Note: finding 3 and the Bearer path: a Bearer-only caller gets no cookie (no change from before).

Tests run and result:
- pnpm install --frozen-lockfile: pass.
- apps/api `tsc --noEmit`: pass (needed packages/geo and packages/huddle-engine built first: `pnpm run build` in each; their dist is not committed). `eslint .`: pass.
- apps/api FULL `vitest run` with the local Supabase stack and database (TEST_DB_FROM_TEMPLATE=1 test-db.sh, TEST_DATABASE_URL unset): Test Files 16 passed (16), Tests 178 passed (178). Includes linkouts.test.ts and linkouts-db.test.ts.
- Before/after: with the old visitor.ts the new tests failed (3 failed | 19 passed); with the fix 22 passed.
- packages/analytics `tsc --noEmit` and `eslint .`: pass. `vitest run`: Test Files 1 failed | 3 passed (4), Tests 1 failed | 41 passed (42). The one failure is plan.test.ts "covers every event named in docs/product/18", the same one found on main in round 2; I did not touch packages/analytics.

Self-check against the brief:
- Each blocker and major has a fix and a test: there was one major (finding 1); table above; failed before and passes after, in memory and database stores.
- No file outside the list changed: `git diff --stat 40522bd..HEAD` shows only the four files above.
- Hand-over says Status: finished and is pushed: yes.
- No personal data: nothing stored changed; verified ids are still salted hashes, and `network_hash` is null for them.
- Zero spend: no new dependency or service (local Docker and Supabase only).
Known limits: A stolen or shared valid `v` link is counted once per id, and `v` ids are uncapped by design: someone with a valid account can still make up more accounts (that is the sign-up limit's job, not this module's). Minors 4, 5, 7, 8 remain open for the next round or the merge.
What is left or risky: Minors 4, 5, 7, 8 as above; round 1 item 8 (wiring) still open for the integrator.

## Founder said
nothing
