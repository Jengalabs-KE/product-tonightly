Status: finished
Model and effort I ran as: sonnet, medium
What I did: Checked the 14 findings against main (the listed files are the same on main as at my base). Fixed the ones that are still true and fit the file list; named the rest below.
Files changed: apps/api/src/modules/ask/suggest.ts, apps/api/src/modules/ask/test/catalog-search.test.ts, apps/api/src/modules/linkouts/contract.ts, apps/api/src/modules/linkouts/index.ts, apps/api/src/modules/linkouts/pg-store.ts, tests/unit/linkouts-minor.test.ts (new), .handover/plmin2-fix1.md. No migration.
Wiring files touched: none

## Finding by finding
1. already fixed: `guestClientIp` / `callerIp` (http.ts) take the guest site's address under `GUEST_GATEWAY_SECRET`, and the class limits key on it (test: apps/api/test/guest-site-ip.test.ts, not mine). Whether the web page sends the header is outside this part.
2. already fixed: `searchOpenFirst` searches with `openAt` first, so open places are found at any rank.
3. already fixed: same function, second search without `openAt` keeps places with unknown hours.
4. fixed: `planForPicks` now requires `state <> 'out'` (404), and `searchOpenFirst` maps P0002 and 42501 to 404. No test: the ask tests need the database (see limits).
5. fixed: `savePicks` refuses with 409 `plan_closed` for a caller who is not organiser or co-organiser once `suggestionsCloseAt` has passed. No test (database). A founder who wants the concierge exempt from K3 should say so; then remove that block.
6. partly fixed: added a limit test across place and event together. Still left: `planId` (allergy leaves out a place) and city tests, which need plan set-up I could not run here.
7. left: needs the area id in the request contract (places/consents contract files, outside my list) and a spec note.
8. fixed: contract.ts comments now match the code (redirect has no `response`, so `mountRoutes` cannot take the table as is; bad ids answer 404). The "deeper link" line no longer exists in the file.
9. fixed: `LinkOutQuery` has `to: z.undefined().optional()`, not strict, so `utm_*` and `fbclid` still pass. Test in tests/unit/linkouts-minor.test.ts (fails before: `to` was accepted).
10. fixed: `requireStaff` joins `users` and refuses deleted and suspended accounts. No test: the staff-read tests live in apps/api/test (outside my list) and `linkouts-db` needs the database.
11. fixed: the count sets `lock_timeout` 500 ms and `statement_timeout` 1500 ms inside its transaction; on a timeout the error is caught and the tap still redirects. No test (database).
12. fixed: HEAD, prefetch and known preview or crawler agents are redirected but not counted; the redirect sends `x-robots-tag: noindex, nofollow`. `countsAsPerson` tested in tests/unit/linkouts-minor.test.ts.
13. fixed: the "What is stored" paragraph now describes visitor.ts (Bearer, `v`, keyed hash; no cookie; no raw IP or user agent) and says "today and the two days before".
14. partly fixed: words and rule now agree in index.ts and pg-store.ts. Left: the daily clean-up job (needs a scheduled job or wiring outside my files), the row in docs/legal/08-record-of-processing.md, and the matching words in linkouts.sql (outside my list).

Tests run and result:
- `TEST_DB_REUSE=1 npx vitest run test/contract/linkouts.test.ts` (apps/api): pass, 29 passed (29).
- `npx vitest run unit/linkouts-minor.test.ts` (tests): pass, 6 passed (6). It first failed (1 failed) with `to: z.undefined()` alone, which showed the key must be optional; fixed.
- `pnpm --filter @tonightly/api typecheck`: fails in this container with errors in many files, including mine, all from workspace packages that are not built here (`@tonightly/huddle-engine`, `@tonightly/geo` not found). I saw no error about my new lines.
- ask/catalog-search.test.ts and other database tests: not run, no Docker or test database in this container.

Self-check against the brief:
- Every finding has a line above.
- Code fixes with a test that failed before: 9 and 12 (tests/unit). Fixes 4, 5, 10, 11 and the limit test have no run test, because they need the database; named above.
- No existing test weakened. Only listed files changed.

Known limits: the database-backed fixes (4, 5, 10, 11) and the new limit test are untested here. The new limit test may pass even without the fix (the client may cut to the limit), as finding 6 itself warned.
What is left or risky: 7, 14 (job, record-of-processing row, linkouts.sql), 6 (planId and city tests). Fix 5 changes who can use Tilly's picks after K3: the founder may want the concierge exempt. Bot list in fix 12 is a regex and may need tuning.

## Founder said
nothing
