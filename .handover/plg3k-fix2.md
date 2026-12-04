Status: finished
Model and effort I ran as: sonnet, medium
What I did: Removals are now ordered by the first member Can't on a place, or the time of the organiser's Remove (`plan_cants.overridden_at`, read in loop.ts), whichever is first. A guest flag no longer moves a place up the queue (it is only a fallback for a "remove" with no time).
Two engine tests added (red first, then green). One stale API test expectation corrected, and the stray `const s =await` tidied.
Files changed: packages/huddle-engine/src/v2/decide.ts, packages/huddle-engine/src/v2/types.ts, apps/api/src/modules/plans/loop.ts, packages/huddle-engine/test/v2/open.test.ts, apps/api/test/contract/plans-cant.test.ts, .handover/plg3k-fix2.md
Wiring files touched: decide.ts, types.ts (new optional `Cant.removedAt`), loop.ts (passes `overridden_at` as `removedAt` when the override is "remove"). No migration. plan.ts and the API cant.ts needed no change.
Tests run and result:
- `pnpm --filter @tonightly/huddle-engine exec vitest run test/v2`: pass, 6 files, 79 tests.
- `TEST_DB_REUSE=1 npx vitest run test/contract/plans-cant.test.ts` (apps/api, real Postgres 16 + PostGIS + pgvector, all migrations applied): pass, 18 of 18. Before my fix, the floor test failed with `removed: true` (the major); after it, `removed: false`, list A and C, one organiser note.
- `pnpm --filter @tonightly/contracts exec vitest run test/cant.test.ts test/guests.test.ts`: pass, 2 files, 16 tests.
- typecheck and lint of @tonightly/huddle-engine and @tonightly/api: pass, no output.
Self-check against the brief:
- Guest flags C; b's Can't on A kept; c's Can't removes B; organiser's later Can't on C does not remove C or put B back: done (engine test "a later member Can't never puts back a place already removed", and the API floor test).
- An organiser's Remove after another removal does not jump the queue because of an older guest flag: done (engine test "the organiser's Remove goes in the queue at its own time").
- A member Can't that came before another still goes first; floor of 2 holds: done (existing test "the floor of 2 holds" plus the two new ones, all pass).
- API floor case passes: done (18 of 18).
- Hand-over pushed: yes.
Known limits:
- Every row of a place carries the Remove time (the override is written on all rows of the pitch), so a place flagged only by guests and then removed is ordered by the Remove time. If the organiser changes Remove to Keep, no stale time is used (only "remove" sets it).
- "Move your Can't" does not exist: a second Can't is refused, so `created_at` is already the time of the current Can't.
- Fix for `plans-cant.test.ts` line 178: it expected "1 person" for a member plus a guest Can't with Keep; the engine counts members plus guests (review r2, major 2), so it now expects "2 people". This was failing before my change.
- Set-up notes: the cloud box had no Docker. I ran Postgres 16 from `/var/tmp/pgtest` (not the scratch folder: the `postgres` user could not reach it) on port 54422, with stand-in auth/storage/realtime/vault schemas. Nothing of the set-up is committed. I also built the `geo` and `huddle-engine` packages, because the API reads their `dist`.
What is left or risky: nothing for this part. The fresh targeted check follows (not my job).

## Founder said
nothing
