Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Added the three good-for functions (admin_goodfor_decide, admin_goodfor_list, admin_goodfor_sample) to the service-key list in the rights test.
The list is now used in the expectation and in the "must exist" check. Text is the same as in the brief.
Files changed: apps/admin/test/db/rights.test.ts (6 lines added, 1 changed), .handover/ps29rs-fix1.md
Wiring files touched: none
Tests run and result:
- pnpm install --frozen-lockfile: exit 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), as expected; libraries installed
- fixtures build: pass
- test-db.sh with TEST_DB_NAME=ps29rs_api: pass ("Built ps29rs_api from 70 migrations.")
- vitest run --project db test/db/rights.test.ts: pass, "Test Files 1 passed (1), Tests 38 passed (38)"
- admin typecheck (tsc --noEmit): pass, no errors
- eslint test/db/rights.test.ts: pass, no output
- drop database ps29rs_api: DROP DATABASE
Self-check against the brief:
- Three good-for functions in the allowed list and must exist: yes, the "app roles can call no admin function" case passes (38/38).
- App roles still call no admin function; no other function added: the diff only has the three brief edits in rights.test.ts.
- Whole rights.test.ts passes on my own database: 38 passed.
- Typecheck and lint pass: yes.
- Database dropped: DROP DATABASE.
- Hand-over committed with Status: finished.
Known limits: none
What is left or risky: nothing. No commit was pushed.

## Founder said
nothing
