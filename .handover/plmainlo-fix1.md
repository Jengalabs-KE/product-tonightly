Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium (as set by the brief)

What I did: reproduced the 3 failures, fixed the test to mint `v` tokens at the app's clock, added checks that the app accepts (or refuses) them. No product code changed.

Which side was wrong and why: the TEST (a time bomb). It froze the app clock at 2026-12-02T18:00Z but called `mintVisitorToken(deps, id)` with no time, so expiry was real now + 24 h. `validExp` in `visitor.ts` refuses an expiry more than 48 h after the app's `now`, so once real time passed about 2026-12-03T18:00Z every such token was refused and each tap became a made-up visitor under the 20-per-network cap.
Evidence: before the change, run on 2026-12-04: "expected 7 to be 6", "expected 21 to be 30", "expected 21 to be 25" (3 failed). After only the test change: all pass, including new assertions that the response cookie carries the token's own id with flag "1" (accepted). Production uses one real clock on both sides, so it is not affected by this.

Files changed: apps/api/test/contract/linkouts.test.ts; .handover/plmainlo-fix1.md
Wiring files touched: none

Tests run and result:
Command (from apps/api, via `pnpm -C apps/api`): TEST_DB_REUSE=1 TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/plmainlo_test heavy -- pnpm -C apps/api exec vitest run test/contract/linkouts.test.ts test/contract/linkouts-db.test.ts
- Before: FAIL. "Test Files 2 failed (2); Tests 3 failed | 22 passed (25)" (linkouts-db did not load: @tonightly/huddle-engine not built)
- After building: PASS. "Test Files 2 passed (2); Tests 33 passed (33)"
Typecheck: not run (nothing under src/ changed).
Set-up, not test failures: built the API's workspace packages with `heavy -- pnpm turbo run build --filter=@tonightly/api^...`. The first test run also triggered pnpm's automatic install, which ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp) before vitest ran; it changed no tracked file.
Database plmainlo_test was built from 49 migrations and dropped afterwards.

Self-check against the brief:
- linkouts.test.ts passes, none removed or skipped, no count loosened: yes, 25 tests as before; every expected count is unchanged; assertions only added.
- No dependence on the real date for `v` tokens: every valid token goes through `vFor`, which uses the app's `clock`. Acceptance is asserted (own id, flag "1"). The expired token stays expired (1 Dec) and is now asserted refused (flag "0", different id). The "`v` is not a cookie value" test now also shows the same token is accepted as `?v=`.
- linkouts-db.test.ts passes: yes, part of the 33.
- Which side was wrong, with evidence: above.
- Status finished and committed: this file.

Other dates checked (from reading the code): no other time bomb found. Signed-in tokens are signed and verified on the real clock. Cookies are set and read on the app clock. Both stores prune old rows relative to the click's day, so the fixed days in linkouts-db.test.ts do not depend on today.

Known limits: I did not run the suite under a faked system date.

What is left or risky:
- Minor: in linkouts-db.test.ts, "4 people on one IP count 4" would also pass if all `v` tokens were refused (4 new visitors count 4). It uses the real clock so it is correct today; not changed.
- Note: I found no caller of `mintVisitorToken` in apps/ or packages/ outside tests; only the module exports it. Whether the app is meant to be sending `v` yet is for the orchestrator to check.
- My first commit attempt carried a session-link line and was refused by the permission check. That line is against decision 146; I committed without it.

## Founder said
nothing
