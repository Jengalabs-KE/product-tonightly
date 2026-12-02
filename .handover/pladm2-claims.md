Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), effort high
What I did: The claims screen was already built and merged on oracle/b44v (part b44v-claims). I took it over by copying its files onto this branch (`git checkout origin/oracle/b44v -- <paths>`, committed with this session's own trailer) and re-ran the checks: list oldest first with proof, detail page, approve and reject each need a reason, claims role only, contact sealed.
I wrote no new screen code: the b44v version already meets every "Done when" line, and the gaps left are in shared files I may not touch (see "What is left").

Files changed (all copied unchanged from oracle/b44v 98edc62):
- apps/admin/app/(console)/claims/page.tsx, [id]/page.tsx, model.ts, data.ts, actions.ts, DecisionForm.tsx
- apps/admin/test/claims/claims.test.tsx, claims.db.test.ts, vitest.config.ts
- apps/admin/e2e/claims.spec.ts, claims.config.ts
- .handover/pladm2-claims.md

Tests run and result:
- pnpm install --frozen-lockfile: pass (only the "ignored build scripts" notice).
- pnpm --filter @tonightly/admin typecheck (tsc --noEmit): pass, no output.
- pnpm --filter @tonightly/admin lint (eslint .): pass, no output.
- pnpm --filter @tonightly/admin test: `Test Files 2 passed (2) / Tests 21 passed (21)` (the shared unit suite; it does not include test/claims).
- pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit: `Test Files 1 passed (1) / Tests 22 passed (22)`.
- NOT RUN: the 4 database tests (claims.db.test.ts, needs the local Supabase stack) and the 4 browser tests (e2e/claims.config.ts, needs the stack, the seed and port 5186). This cloud container has no Docker daemon (`docker ps` fails: no socket) and its Postgres 16 has no PostGIS or pgvector (apt cannot find the package), so the migrations cannot be applied. Run both on the server or the Mac before merging; treat them as unrun.

Self-check against the brief:
- Pending claims list oldest first with their proof: unit tests "sorts oldest first and keeps equal times in a fixed order", "asks the database for pending claims in created_at order", "shows each pending claim, oldest first, with its proof" (renders the page, checks row order, document count, venue link) and "the detail shows the proof: method, venue link and document names". Browser test 1 repeats it (unrun).
- Approve and reject each need a reason and write an audit row: unit group "approve and reject each need a reason" (blank, spaces and 2-character reasons are refused before anything is sent; a valid reason sends claim.decide with it). The audit row is written by the database function admin_claim_decide (admin.claim.verify / admin.claim.reject): db tests "reject writes one audit row with the reason" and "approve writes one audit row with the reason the screen sends", and browser test 2 (unrun).
- Staff without the claims role cannot decide: unit tests "curator, ops and founder may open claims; moderator and a member may not", "the list and the detail are closed to them too", "every claims entry point asks for the claims screen", "the shared door refuses a role without the claim action (moderator)". Db test "a moderator, a plain member and a suspended curator are refused and nothing is written" and browser test 4 (unrun).
- The claimant's contact is never shown: unit tests "no column the claims screens read is a sealed one", "the view copies named fields only...", "the list and the detail pages never print a contact, even when the row carries one", "the reads send the named columns and never ask for every column". Db test "reading the screens' columns as a curator returns no contact" and browser test 1 (unrun).
- Tests cover each line above: names as listed.
- The audit trail on the detail: unit test "shows the decision, the role and the reason".

Known limits:
- Db and browser tests unrun here (above). The unit tests mock the database client and the shared claim.decide door, so they prove what the screen sends and shows, not what the database does.
- "Approve needs a reason" is enforced by this screen's server action only. The shared contract (`claim.decide`) and the SQL function still accept an approval with no reason, so the generic admin action path can skip it.
- Claim documents are listed by file name only; staff cannot open them from the console.
- The shared vitest config does not include test/claims, so `pnpm test` skips them; use the own config command above.
- This branch is based on main, which does not yet have oracle/b44v; the claims files do not depend on anything else from b44v (typecheck and lint pass on main's base).

What is left or risky (lines needed in shared files, which I did not touch):
1. apps/admin/src/contract/admin.ts lines 101-107 (`claim.decide`): add a refine so approve needs a reason too.
2. supabase/migrations/20261202170000_b21_01_admin_actions.sql lines 961-974 (`admin_claim_decide`, verify branch): `reason := private.admin_need_reason(p_reason)`; the existing db test test/db/actions.test.ts (lines 80, 86, 95) approves with no reason and would need one.
3. apps/admin/vitest.config.ts: include test/claims/**/*.test.{ts,tsx} (and the .db. file in the db project) plus esbuild jsx automatic and a package.json script; then test/claims/vitest.config.ts can go. e2e/playwright.config.ts has testDir ./specs, so the claims spec runs via e2e/claims.config.ts until moved.
4. apps/admin/src/server/data.ts lines 261-271 (`claimList`) and src/lib/columns.ts lines 20-21: now unused by the claims screens.
5. A staff-only way to open claim documents (signed link from the API, or a storage read policy for staff on the venue-claims bucket).
6. Run the 4 db tests and 4 browser tests on the server (Docker) before merge.

Blocked on (only if blocked): n/a

## Founder said
nothing
