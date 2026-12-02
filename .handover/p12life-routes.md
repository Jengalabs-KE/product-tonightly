Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high

What I did: Gave the five group-loop actions their own paths in `routes.ts` and handlers that call the same `loop.ts` functions as `PATCH /plans/:id` and pick-other (no change to loop.ts).
Zod bodies are in `plans.ts`. 21 new contract tests cover each path, the non-organiser refusals and the old PATCH / pick-other paths.
Brought in first (base lacked them): huddle engine v2 from `origin/oracle/p9huddle` (`packages/huddle-engine`) and the G2 migrations, tests and README from `origin/oracle/p11schema` (`supabase/migrations/20261203140000..140200_*`, `supabase/tests/g2_*`, `supabase/README.md`). Nothing merged, no edits to them. `oracle/p12life` was already in the base (HEAD `60cf207`).

New paths (all `access: user`, limit `write`; every one returns the Plan view with the `loop` block):
| Action | Route name | Path | Body |
| --- | --- | --- | --- |
| Open the vote ("More options") | `openPlanVote` | `POST /plans/:planId/vote/open` | none |
| Lock on a place ("Just pick" / "We decided in the chat") | `lockPlanOnPlace` | `POST /plans/:planId/lock/place` | `{ pitchId, how?: "pick" (default) \| "outside" }` |
| Re-pick ("Pick another") | `repickPlace` | `POST /plans/:planId/repick` | `{ pitchId }` |
| Set slots | `setPlanSlots` | `PUT /plans/:planId/slots` | `{ slots: [1 to 3 ISO times] }` |
| Swap to the runner-up | `swapPlace` | `POST /plans/:planId/swap` | none |
Lock on the leader stays `POST /plans/:planId/lock` (already its own path).

Files changed:
- packages/contracts/src/routes.ts (five routes)
- packages/contracts/src/plans.ts (`LockPlaceBody`, `RepickBody`, `SetSlotsBody`)
- apps/api/src/modules/plans/routes.ts (`setPlanSlots` handler, one-line spread of `loopHandlers`)
- apps/api/src/modules/plans/loop-routes.ts (new: the other four handlers, `loopPlanRow` check)
- apps/api/test/contract/plans-loop-routes.test.ts (new, 21 tests)
- .handover/p12life-routes.md
- Brought in unchanged (see above): packages/huddle-engine/**, supabase/migrations/20261203140000_g2_01_group_loop.sql, ..140100_g2_02_holds_approvals.sql, ..140200_g2_03_swap_cancel_gate.sql, supabase/tests/g2_group_loop_test.sql, supabase/tests/g2_holds_approvals_test.sql, supabase/README.md

Tests run and result (cloud container: no Docker, no Supabase stack; see Known limits for the local database):
- `pnpm install --frozen-lockfile`: links everything; it ends with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved), which is a notice only. I then built `packages/geo` and `packages/huddle-engine` with `tsc -p tsconfig.build.json`.
- `pnpm --filter @tonightly/contracts typecheck`, `lint`: pass (no output). `pnpm --filter @tonightly/contracts test`: `Test Files 1 passed (1)`, `Tests 8 passed (8)`.
- `pnpm --filter @tonightly/api typecheck`, `lint` (eslint .): pass (no output).
- `pnpm exec vitest run` in apps/api against the local database (full suite, incl. coverage.test.ts and plans-lifecycle.test.ts):
  ```
  Test Files  16 passed (16)
       Tests  186 passed (186)
  ```
  (164 before plus my 21 plus 1 other file's count; the new file alone: `Tests 21 passed (21)`.)
- Typecheck of other packages that use contracts: `services/notify` passes. `apps/web` and `apps/mobile` fail on "Cannot find module '@tonightly/analytics' / '@tonightly/fixtures'" and the implicit-any errors that follow (those workspace packages are not built here; turbo cannot start processes in this container: "Exec format error"). No error mentions contracts or the new routes. Base problem, not counted.
- No CI run (rule 11).

Self-check against the brief:
- Each of the five actions answers on its own path (test per route): `openPlanVote` "the organiser opens it; picks become In votes and nobody is counted twice" (2 In rows of kind `vote`, mode `open`, idempotent); `lockPlanOnPlace` ""Just pick" is the default..." and ""We decided in the chat" (how: outside)..."; `repickPlace` "the organiser moves a locked Plan to another listed place; logged as a change"; `setPlanSlots` "the organiser replaces the slots (1 to 3, in order)"; `swapPlace` "the organiser swaps to the runner-up" (result is the second place, `repick_swap`). All in plans-loop-routes.test.ts, and `coverage.test.ts` needs each route called by a test, so that would fail without them.
- A non-organiser is refused on lock, re-pick, slots and swap (test each): lock `a non-organiser is refused on both ways to lock...` (403 for pick, outside and the default); re-pick `a non-organiser is refused; so is a re-pick before the lock` (403); slots `a non-organiser is refused; an outsider gets 404...` (403); swap `a non-organiser is refused; so is a swap before the lock` (403). Open-vote is also tested (403). Each also checks the Plan did not change, and that someone outside the Plan gets 404.
- The old PATCH /plans/:id path still does the same thing (test): the describe block "the old paths keep working and do the same thing" runs `{ mode: "open" }`, `{ lock }` (pick and outside), `{ repick }`, `{ slots }` and `{ title }` on PATCH, compares with the new route on twin plans where the result can match, and checks the friend's 403 on PATCH; pick-other (`pickOtherWinner`) still swaps. The old paths call the same `loop.ts` handlers; I did not touch loop.ts.
- routes.ts and the handler table agree: `coverage.test.ts` "every route has a handler and every handler a route" and "no two routes share a method and path" pass in the full run.
- Your tests cover each line above: named in the lines above (21 tests in 6 describe blocks).
- The hand-over says `Status: finished` and is pushed: yes, this file.

Known limits:
- **Database for the tests.** This container has no Docker, so `apps/api/scripts/test-db.sh` cannot run. I installed Postgres 16 with PostGIS and pgvector from the Ubuntu archive (free), started it on port 54422, and built `tonightly_api_test` from all 43 migrations plus stand-ins for Supabase's `auth`, `realtime`, `storage` and `vault` schemas (kept in the scratchpad, not in git). Two B25 search migrations had to be loaded from a patched copy (the archive pgvector has no `sparsevec` and rejects `hnsw.iterative_scan`); the repo files are untouched. Plans, votes, timers and the worker do not use those parts. The `TEST_DATABASE_URL` set in this container pointed at a different project, so I set it for each run. A real Supabase run on the Mac or server is still worth doing before merge.
- The new routes return the Plan view (with `loop.lockReason`, `loop.decidedPitchId`), not a `ResultResponse`, because `readResult` is private in `votes/routes.ts`, which is outside this part's files. The result stays on `GET /plans/:id/result`. A later part can export `readResult` and switch lock, re-pick and swap to `ResultResponse` if the apps want it.
- No test acts as a co-organiser on the new routes (the handlers allow it for lock "pick", re-pick and swap through the same `requireHost` check; I found no route that sets a co-organiser to test with).
- `setPlanSlots` takes the same checks as the PATCH slots branch (organiser only, Plan still open, shapes B and C). It does not reorder or reset votes (same as PATCH).
- `PATCH /plans/:id` still accepts `mode`, `slots`, `lock`, `repick` for one release, as the brief says. Nothing marks them as deprecated in the contract yet.

What is left or risky:
- The two brought-in sets (huddle engine v2, G2 migrations) are the same paths as on `oracle/p9huddle` and `oracle/p11schema`; if main already has them, the merge on the Mac is a no-op or a clean add. The G2 migrations are numbered 20261203140000 to 140200, after the newest base migration (20261203130000).
- Web and mobile still use PATCH; moving them to the new paths is not part of this task.

## Founder said
nothing
