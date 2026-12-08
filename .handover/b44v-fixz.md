Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), medium
What I did: Applied the signed-link patch by writing its files (Open button per claim document, server action, service-key helper, database function with audit row).
Migration named 20261208130000_b44v_03_claim_document_access.sql; newest on origin/main is 20261208123000, so it sorts after.
Added a claim-page test for one Open button per document; the coverage test needed no change (the function is revoked from authenticated).
Files changed: apps/admin/app/(console)/claims/DocumentOpen.tsx (new), claims/[id]/page.tsx, claims/actions.ts, apps/admin/src/server/claim-documents.ts (new), apps/admin/src/server/env.ts, apps/admin/.env.example, supabase/migrations/20261208130000_b44v_03_claim_document_access.sql (new), apps/admin/test/claims/documents.test.ts (new), documents.db.test.ts (new), claims.test.tsx, apps/admin/test/unit/contract.test.ts
Wiring files touched: apps/admin/.env.example (empty SUPABASE_SERVICE_ROLE_KEY= line, server only). supabase/tests/001_coverage_test.sql: unchanged.
Tests run and result:
- pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit: pass, "Test Files 2 passed (2) / Tests 27 passed (27)"
- pnpm --filter @tonightly/admin test: pass, "Test Files 2 passed (2) / Tests 21 passed (21)"
- pnpm --filter @tonightly/admin typecheck: pass (tsc --noEmit, no output)
- pnpm --filter @tonightly/admin lint: pass (eslint ., no output)
Database tests owed:
- pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project db (documents.db.test.ts; also proves the migration applies)
- all migrations apply in order on a fresh local stack, and supabase/tests/001_coverage_test.sql passes
- admin browser tests (need the access gateway and a mail server): not run
Self-check against the brief:
- Curator/ops/founder get a 120 s link and an audit row: unit test documents.test.ts pass; db test owed.
- Moderator, member and a path from another claim are refused, nothing signed: unit test pass (database refusal and out-of-list index); db test owed.
- No service key: nothing signed, message names the key: unit test pass.
- Claim page shows an Open button per document: claims.test.tsx pass.
- Service key named only in env.ts and claim-documents.ts, both server-only: contract.test.ts pass.
- Migration sorts after newest on oracle/b44v (20261205140100) and origin/main (20261208123000): checked with ls-tree.
- Only listed files changed: git diff --stat checked; only listed paths plus this hand-over.
- Hand-over lists owed tests, pushed.
Known limits: Database function and storage signing are not run against a real database or bucket. The Open button redirects to the signed link in the same tab.
What is left or risky: the console server needs SUPABASE_SERVICE_ROLE_KEY at deploy, which Nilay sets. Without it the Open button shows a message and nothing is signed.

## Founder said
nothing
