Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied the 46 files of fix1 (claude/pstore-fix1-a1-2kddgw) onto this branch in one commit. Added `ai_assistant` to `ConsentType` in `packages/contracts/src/people.ts` (item A). Renamed the tracking-plan migration to version 20261209150500 (item B).
Files changed: the 46 fix1 files (see commit "copy fix1 files"), `packages/contracts/src/people.ts` (+1 line), `supabase/migrations/20261209150000_store_02_tracking_plan.sql` renamed to `supabase/migrations/20261209150500_store_02_tracking_plan.sql`, `.handover/pstore-fix1a.md`.
Wiring files touched: `packages/contracts/src/people.ts` (one line), `supabase/migrations/**` (rename).
Tests run and result:
- `pnpm --filter @tonightly/analytics test`: pass. Test Files 5 passed (5), Tests 124 passed (124)
- `pnpm --filter @tonightly/contracts test`: pass. Test Files 3 passed (3), Tests 26 passed (26)
- api `route-table.test.ts`, `coverage.test.ts`: pass. `store-review-signin.test.ts`: the 7 cases that need a database fail here (no database in this session), the other 17 tests across the three files pass. Total: Test Files 1 failed | 2 passed (3), Tests 7 failed | 17 passed (24). The 7 failing are the "store review sign-in (API)" cases; these are the owed DB tests below.
- mobile `src/features/ask` and `src/features/me`: pass. Test Files 15 passed (15), Tests 441 passed (441)
- site `tests/app-privacy.test.ts` (run with `node --test --experimental-strip-types`, as the site's own `test` script does): pass. tests 8, pass 8, fail 0
- typecheck and lint of api, mobile, site, contracts, analytics: pass (no errors).
Findings:
1. `ai_assistant` consent: plan.ts change plus migration `20261209150500_store_02_tracking_plan.sql`; `packages/analytics/test/plan.test.ts` passes.
2. Blocking: no block code on this branch; the seven files equal main except the one `ai_assistant` line; `route-table.test.ts` passes; STORE-READINESS rule 2 says plsblock lands first.
3. Site and legal wording: "not connected yet" caveats restored; `app-privacy.test.ts` passes.
4. `STORE_REVIEW_UNTIL` guard: config cases in `store-review-signin.test.ts` pass (the DB cases did not run).
5. Tilly Settings line names Brave Search; `me` reskin snapshot test passes.
Landing: plsblock first; whichever whole tracking-plan migration lands second must regenerate its plan to hold both changes, for example oracle/pbp96m (its `20261209130000_pbp96_01_tracking_plan.sql`); this branch now stands for the mac branch mac/tonightly-store-readiness. Our migration version is 20261209150500: `git log --all --name-only -- 'supabase/migrations/2026120915*'` after fetch showed only 20261209150000 used (by ps2010-fix2 venue_hours and our old name), so 150500 is free.
Database tests owed: in `apps/api`: `pnpm exec vitest run test/auth/store-review-signin.test.ts test/auth/staging-seed-signin.test.ts` (also applies both `store_` migrations).
Self-check against the brief:
- Seven block files: `git diff origin/main... --stat` on the seven paths shows only `packages/contracts/src/people.ts | 1 +`.
- `ConsentType` accepts `ai_assistant`; mobile and contracts typecheck pass.
- Newest tracking-plan migration holds the plan: plan.test.ts passes; version unused by other pushed branches (git log --all command above).
- API mounts no block route: route-table test passes.
- STORE-READINESS: grep for "hides blocked" returns nothing; rule 2 says plsblock lands first.
- Site/legal: app-privacy test passes.
- STORE_REVIEW_UNTIL guard, Brave Search line: tests above pass.
Known limits: The workspace packages (huddle-engine, geo, analytics, fixtures, ranking) had to be built before tests could run; build output is not committed. DB cases of store-review-signin not run here. Known failing `plan/__tests__/sheet.test.tsx` was not in the run.
What is left or risky: nothing beyond the owed database tests and landing order above.

## Founder said
nothing
