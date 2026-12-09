Status: finished
Model and effort I ran as: sonnet, high
What I did: Found why the route case of `pitches-candidates.test.ts` gets `nothing_fits`: the test, not the code. Added one line to the test so the route's runtime knows the area the test makes. No product code changed.
Cause: `apps/api/test/pitches-candidates.test.ts:109` (route test). The route uses the shared Ask runtime built in `beforeAll`. Its `DbCatalog` keeps the area list for 10 minutes (`apps/api/src/modules/ask/catalog.ts:186`). The test makes a new area after that, so the route's search does not know the area and finds 0 cards (counted: Explore reply 0 cards, 0 pickable, 0 ranked, so `nothing_fits`; no error was thrown, so lead 1 was not it). The other three cases make a fresh `DbCatalog` and pass. Fix: `env.rebuild(...)` after seeding, so the route's catalog reads the areas again.
Not the cause: ps13 and the other changes on main. The same failure shows on the branch alone and on the merge with main, and the fix works on both.

Files changed:
- apps/api/test/pitches-candidates.test.ts (one `env.rebuild` line and a 2-line comment)
- .handover/pbp64lf-build.md

Wiring files touched: none

Tests run and result:
- Before the fix, on the branch alone: `npx vitest run test/pitches-candidates.test.ts` in apps/api: FAIL. `× through POST /plans/:planId/tilly-picks ...  Error: expected picks, got nothing_fits   Tests 1 failed | 3 passed (4)`
- Before the fix, on the scratch merge with main 0d9fafc6 (69 migrations): FAIL, the same line: `Tests 1 failed | 3 passed (4)`
- After the fix, on the branch (apps/api): `npx vitest run test/pitches-candidates.test.ts test/pitches-group-limits.test.ts test/picks-wiring.test.ts`: pass. `Test Files 3 passed (3)  Tests 11 passed (11)`
- After the fix, on the scratch merge with main (the fix merged into it, 69 migrations): same three files: pass. `Test Files 3 passed (3)  Tests 11 passed (11)`
- services/agents: `npx vitest run test/suggest-explore.test.ts`: pass. `Test Files 1 passed (1)  Tests 20 passed (20)`
- apps/api `pnpm lint`: clean. `pnpm typecheck`: clean.

Self-check against the brief:
- On the merge with current main every case in `pitches-candidates.test.ts` passes: the 4 cases pass in the scratch merge (`Tests 11 passed` with the two other files).
- The same file passes on my own branch: yes, above.
- The cause is named with file and line, and the failing run before and the passing run after are pasted: yes, above.
- Picks still come only from the Explore reply, none ended, no private limit shown: the privacy, "only cards from the reply" and "nothing ended" checks in the test are unchanged. `suggest-explore.test.ts` passes.
- The route still uses the Explore port: `picks-wiring.test.ts` passes. `routes.ts` is not touched.
- No debug logging is left: `git diff 432894cc..HEAD` shows only this hand-over and the 3-line test change. I used temporary `console.error` lines in `agent.ts` and removed them with `git checkout` before committing. (`origin/oracle/pbp64` does not exist as a remote branch here, so I used the base commit 432894cc.)
- The hand-over says Status: finished and is pushed.

Known limits:
- The test fix does not change the 10-minute area cache in the shipped catalog. In real use a brand-new area may not be found by the route for up to 10 minutes. This is existing behaviour and out of this part's scope. If Nilay wants new areas to appear at once, `catalog.ts` would need a short fix (clear the cache when an area is not found).
- Environment notes for the next person on this server: `pnpm db:start` needed the Docker network made by hand first (`docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 supabase_network_tonightly`), `turbo` does not run on this machine (Exec format error), and `packages/geo` and `packages/huddle-engine` need `pnpm build` inside each before the API tests can load them.

What is left or risky: nothing for the landing. The route test now passes on the merge with main, so pbp64 can land.
Blocked on: nothing

## Founder said
nothing
