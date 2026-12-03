Status: finished
Model and effort I ran as: opus, high (Mac seat; the brief was written for the cloud)
Verdict: minors only. Round 1: 4 findings, 0 blockers, 0 majors (3 minors, 1 low). Report: `.review/plg3v2-r1.md`.
Reviewed tip: 01aeb58b on oracle/plg3v2. Branch: oracle/plg3v2-rev1-mac, pushed.

What ran (Mac, load-gated, targeted only):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false --filter @tonightly/api...`, then `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo build`: done.
- `pnpm --filter @tonightly/contracts test`: Test Files 2 passed (2); Tests 12 passed (12).
- `pnpm --filter @tonightly/contracts typecheck`: clean.
- `apps/api` `tsc --noEmit`: no error in `apps/api/src` (so none in `card.ts`, `loop.ts`, `read.ts`). 60 errors remain, all in `services/agents`, `services/notify` and `packages/ranking`: they cannot find `zod`, `postgres` and `@tonightly/geo` because the Mac install was filtered to the api's own dependencies. An environment gap, not the change; the builder's full install had api typecheck clean.
- `apps/api` tests `test/contract/plans-card.test.ts`, `test/contract/plans-lifecycle.test.ts`, `test/privacy/no-leak.test.ts`, `test/route-table.test.ts`: pending (server DB). The vitest global setup runs `scripts/test-db.sh` (needs the Supabase test database); no `supabase start` on the Mac. The builder ran all four on a stand-in Postgres (43 of 43); run them once on the server before merge.
- Lint: not run here (the builder's lint was clean; no lint-sensitive change found in reading).
Open items: findings 1 to 4 (the "then {organiser} locks" line, the pre-existing member names in `readPlanView` for invited callers, the one-pending-reply hint, named guests after "they know").

## Founder said
(nothing this session)
