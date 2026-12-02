Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed major 2 (a venue that opted out can no longer be added or published; the database refuses it, the screen says so). Major 1 (e2e never run) could not be fixed here: no Docker, no local Supabase auth or mail.
Files changed:
- apps/admin/src/collections/sql/b21_02_collections.sql (9 lines)
- apps/admin/test/collections/collections.db.test.ts (3 new tests)
- apps/admin/app/(console)/collections/[id]/page.tsx (one sentence)
- .handover/pladmin-fix1.md

| Finding | Change | Test |
|---|---|---|
| 2 [major] opted-out venue added and published | `admin_collection_problems` now says "the venue opted out" for: a `venue_messaging_optins` row with `opted_out_at` set or `paused`; a `discovery_optouts` row (`place_ids` by id, `venues` by name); a `source_optouts` row (scope `venue`, by id or name). Add and publish both use it. Screen text under the add form says the database checks this and takedowns. | 3 new db tests ("adding a venue: opt-outs"): STOP and paused; discovery by id and by name plus source list; publish refuses a member that opted out later, by name. Run without the SQL change: 3 failed. With it: 43 of 43 pass. |
| 1 [major] e2e never run | NOT fixed: needs Docker + local Supabase stack. | none; see What is left |

Tests run and result (local Postgres 16 + PostGIS + pgvector, all migrations except B25/B46 loaded, with stand-ins for auth, vault, realtime, `ranking.norm`):
- pnpm install --frozen-lockfile: pass
- pnpm --filter @tonightly/admin typecheck: pass (no errors)
- pnpm --filter @tonightly/admin lint: pass (no errors)
- admin test: Test Files 2 passed, Tests 21 passed
- admin test:db: Test Files 4 passed, Tests 99 passed
- vitest -c test/collections/vitest.config.ts --project unit: Test Files 3 passed, Tests 33 passed
- same config --project db: Test Files 2 passed, Tests 43 passed (was 40)
- Playwright e2e (F-11, clear-60, collections-publish.spec.ts): NOT RUN

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: major 2 yes (tests above, red before, green after). Major 1: no. It needs a machine with Docker; I did not fake output. There were no blockers.
- No file outside the list changed: `git diff --stat` shows only the four files above, all inside the allowed paths.
- Hand-over says finished and is pushed: yes, but finished with major 1 open, so a re-review will still raise it until someone runs the e2e on jenga-cloud.
Known limits:
- The name match for `venues` and `source_optouts` is an exact case-insensitive match on the place name; a differently spelled opt-out is not caught.
- The screen's TypeScript preview does not know about opt-outs (like takedowns, only the database checks); the screen shows the database's sentence on refusal.
- Minors 3 to 7 were not touched (brief: majors only).
What is left or risky:
- Run on jenga-cloud with local Supabase and `pnpm dev` on 5186: `pnpm --filter @tonightly/admin e2e` and the collections-publish spec; paste the output in the hand-over.
- The integrator must still copy b21_02_collections.sql into supabase/migrations (now including the opt-out check) and the other integrator items from the curate hand-over.

## Founder said
nothing
