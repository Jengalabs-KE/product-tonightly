Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), effort high
What I did: Rebuilt the X4 claims screen: the list shows pending claims oldest first with a proof summary; a new detail page (`/claims/[id]`) shows who, the venue, the proof (method, venue link, document names) and the audit trail; approve and reject both need a reason through one claims-only server action that checks the claims role.
The claimant's contact stays sealed: the screens read their own named column list (no contact column, no `select *`), copy fields by name, and the detail says "Sealed".
Unit tests, a database test and a browser test are written; the unit tests pass here. The database and browser tests could not run in this container (no Docker or Supabase stack), see Known limits.

Files changed:
- apps/admin/app/(console)/claims/page.tsx (list, rewritten)
- apps/admin/app/(console)/claims/[id]/page.tsx (detail, new)
- apps/admin/app/(console)/claims/model.ts (columns, view model, oldest-first sort, decision form checks; new)
- apps/admin/app/(console)/claims/data.ts (reads as the staff member; new)
- apps/admin/app/(console)/claims/actions.ts (the decision server action; new)
- apps/admin/app/(console)/claims/DecisionForm.tsx (approve/reject form; new)
- apps/admin/test/claims/claims.test.tsx (22 unit tests), claims.db.test.ts (4 database tests), vitest.config.ts (own config)
- apps/admin/e2e/claims.spec.ts, e2e/claims.config.ts (4 browser tests, own config)
- .handover/b44v-claims.md

Tests run and result:
- pnpm install --frozen-lockfile: pass (only the "ignored build scripts" notice).
- pnpm --filter @tonightly/admin typecheck: pass (tsc --noEmit, no output).
- pnpm --filter @tonightly/admin lint: pass (eslint ., no output).
- pnpm --filter @tonightly/admin test (the shared unit suite): `Test Files 2 passed (2) / Tests 21 passed (21)`.
- pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit: `Test Files 1 passed (1) / Tests 22 passed (22)`.
- pnpm --filter @tonightly/admin build: pass (the route table lists /claims and /claims/[id]).
- NOT RUN here: the 4 database tests (`--project db`, needs the local Supabase stack at 127.0.0.1:54422) and the 4 browser tests (`playwright test -c e2e/claims.config.ts`, needs the stack, the seed and port 5186). This container has no Docker, and its Postgres has no PostGIS or pgvector, so the migrations cannot be applied. Run both on the server or the Mac before merging. They mirror patterns in test/db/actions.test.ts and e2e/support.ts, but treat them as unrun.

Self-check against the brief:
- Pending claims list oldest first with their proof: unit tests "sorts oldest first...", "asks the database for pending claims in created_at order" (query is `order created_at asc`, then id) and "shows each pending claim, oldest first, with its proof" (renders the page, checks row order, "2 documents", "venue link"); "the detail shows the proof" checks method, link and document names. Browser test 1 repeats it. Documents show as file names only (the storage folder, which names the claimant, is cut off).
- Approve and reject each need a reason and write an audit row: unit tests "verify/reject without a reason is refused before anything is sent" (blank, spaces, 2 characters) and "verify/reject with a reason sends claim.decide with that reason". The audit row is written by the database function `admin_claim_decide` (`admin.claim.verify` / `admin.claim.reject`, detail holds the reason and staff role); the database tests "reject writes one audit row with the reason" and "approve writes one audit row..." check it, and browser test 3 counts the rows. Those two layers are unrun here (see above).
- Staff without the claims role cannot decide: unit tests for moderator and no role (`decideClaim` throws not-found, `runAction` is never called), for the list and detail pages (nothing is read), for every entry point calling `requireStaff("claims")`, and for the shared door (`runAction` as a moderator returns `forbidden`). Database test: moderator, member and suspended curator are refused with `forbidden`, the claim stays pending, no audit row. Browser test 4: a moderator gets 404 on both routes and has no Claims link.
- The claimant's contact is never shown: unit tests check the column list against `FORBIDDEN_COLUMNS` (and `contact`, `user_id`, `*`), that `toClaimView` copies named fields only, and that the rendered list and detail contain none of a planted contact (the row carries one on purpose). The shared contract test that scans app code for sealed columns still passes. Database test reads the screens' columns as a curator and finds no contact keys. Browser test 1 checks the page source for a seeded sealed value.
- Tests cover each line above, with the names given.

Known limits:
- Database and browser tests are unrun (above). The unit tests mock the database client and the shared `claim.decide` door, so they prove what this screen sends and shows, not what the database does.
- "Approve needs a reason" is enforced by this screen's action only. The shared contract (`claim.decide`, reason optional unless reject) and the SQL function still accept an approval with no reason, so the generic `runAdminAction("claim.decide", ...)` path can skip it. Closing that needs two shared lines (see "What is left").
- Documents are listed by name; staff cannot open them from the console (the files are in the private `venue-claims` bucket and the console has no storage read path or signed-link route).
- The detail's audit trail depends on the staff role being allowed to read `audit_log`; a role that cannot sees "No decision yet" rather than an error. Not checked against the real policy here.
- The shared vitest config only includes test/unit and test/db, so `pnpm test` does not run test/claims; use the own config command above.

What is left or risky (lines needed in shared files, which I did not touch):
1. `apps/admin/src/contract/admin.ts` lines 101-107 (`claim.decide`): add `.refine((v) => v.reason !== undefined, ...)` so approve needs a reason too (today only reject does).
2. `supabase/migrations/20261202170000_b21_01_admin_actions.sql` lines 961-974 (`admin_claim_decide`, verify branch): `reason := private.admin_need_reason(p_reason)` instead of `reason := p_reason`; then the database refuses an approval without a reason too. The existing db test (`test/db/actions.test.ts` lines 80, 86, 95) approves with no reason and would need a reason added.
3. `apps/admin/vitest.config.ts`: add `test/claims/**/*.test.{ts,tsx}` (and the `.db.` file to the db project) and `esbuild: { jsx: "automatic" }`, plus a package.json script, so `pnpm test` and `pnpm test:db` run the claims tests; then `test/claims/vitest.config.ts` can go. `apps/admin/e2e/playwright.config.ts` has `testDir: ./specs`, so the claims browser spec runs via `e2e/claims.config.ts` until it is moved.
4. `apps/admin/src/server/data.ts` lines 261-271 (`claimList`) and `src/lib/columns.ts` line 20-21 (`venue_claims` without `evidence_paths`) are now unused by the claims screens; remove or keep as the integrator likes.
5. A way to open claim documents (a staff-only signed link from B09, or a storage read policy for staff on `venue-claims`).

Blocked on (only if blocked): n/a

## Founder said
nothing
