Status: finished
Model and effort I ran as: sonnet, medium
What I did: took the "refuse yes" way. When the fork needs approval and the person is in the first Plan, "yes" now fails with 409 `conflict` and a plain message; nothing changes and no join request is filed.
Why this way: no column shows that this person said "yes" for this request, and there is no migration, so leaving inside `approveMember` could not be shown to be safe.
Files changed: apps/api/src/modules/plans/fork.ts, apps/api/test/contract/plans-fork.test.ts, packages/contracts/src/plans.ts (doc comments only)
Wiring files touched: packages/contracts/src/plans.ts (comments only). routes.ts needed no change: `joinPlan` already passes `!approved` to `leaveFirstGate`.
Tests run and result (local Postgres 16 with PostGIS, pgvector 0.8 built from source, stand-in auth/realtime/storage/vault schemas, all migrations applied; TEST_DATABASE_URL overridden, TEST_DB_REUSE=1):
- `npx vitest run test/contract/plans-fork.test.ts test/contract/plans.test.ts`: pass. "Test Files 2 passed (2), Tests 27 passed (27)". Without the fix the new case fails ("expected 409 conflict, but the call succeeded").
- `pnpm --filter @tonightly/contracts test`: pass. "Test Files 2 passed (2), Tests 12 passed (12)".
- `pnpm --filter @tonightly/api typecheck` and `lint`; `pnpm --filter @tonightly/contracts typecheck` and `lint`: all pass, no errors.
Self-check against the brief:
- Approval on, in first Plan, "yes", organiser declines: still in first Plan. True because "yes" never changes anything; the new test checks both Plans' membership rows after "yes" (twice). The person never has a fork row, so there is nothing to decline.
- Approval on, "yes", never answered: same, still in first Plan (same test; no fork row, no request).
- Never in neither Plan after "yes": true, "yes" is refused before any delete. I built the refusal path, not approve, so no `afterMemberLeaves` call is added; the existing no-approval "yes" tests still cover it.
- Nobody leaves the first Plan without answering "yes": with approval on, no answer returns the question and "no" returns 409; both checked as unchanged in the new test. The question still comes after every other refusal.
- Fork without approval unchanged: the existing "yes" and "no" cases pass.
- Typecheck, lint, touched tests pass: see above.
- Hand-over finished and pushed.
Known limits: a person still in the first Plan cannot ask to join a fork that needs approval. They must leave the first Plan by hand first, or the fork's organiser switches approval off. The question still carries `approvalNeeded: true`, so the app can say so before they answer. Someone who is not in the first Plan can still ask and wait for approval (tested).
What is left or risky: the WhatsApp adapter and the app wording for the new 409 are separate (not in my file list). The test database is local and not in the repo.

## Founder said
nothing
