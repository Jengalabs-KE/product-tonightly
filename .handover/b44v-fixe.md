Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed both r3 majors: the admin seed's venue takedown row, and a claims-role signed link to claim documents (database check + audit, server-side signing, Open button).
Files changed: apps/admin/scripts/seed.ts; supabase/migrations/20261204100200_b44v_03_claim_document_access.sql; apps/admin/src/server/{env.ts,claim-documents.ts}; apps/admin/.env.example (outside list, one comment + one empty variable line, for the new setting); apps/admin/app/(console)/claims/{actions.ts,DocumentOpen.tsx,[id]/page.tsx}; apps/admin/test/claims/{documents.test.ts,documents.db.test.ts}; apps/admin/test/unit/contract.test.ts; .handover/b44v-fixe.md

| Finding | Change | Test |
|---|---|---|
| Major 1: seed row fails takedown_requests_venue_shape | seed.ts: the "venue" takedown now sets place_id venues[2], requested_by a seeded person, venue_kind 'remove_event' | Ran `pnpm exec tsx scripts/seed.ts` on a fresh DB with every migration: "Seeded: ... 4 takedowns"; row check: `venue_page | t | remove_event` |
| Major 2: staff cannot open claim documents | Function public.staff_claim_document_open(actor, claim, path) (service role only; checks curator/ops/founder, path in claim's evidence_paths, writes audit `admin.claim.document_open`). Server `openClaimDocument` signs a 120 s link with the service key (server only); action `openDocument`; Open button per document on the claim page. The page does not hide documents. | test/claims/documents.db.test.ts (4: role gets path and audit row; foreign path refused and not logged; authenticated token cannot call; moderator/member refused) and documents.test.ts (4: checks then signs claim's own path with 120 s; refused role signs nothing; bad index touches nothing; no key signs nothing) |

Tests run and result (all through the heavy gate, own DB built with test-db.sh, since dropped):
- claims config (unit + db): Test Files 4 passed (4), Tests 34 passed (34)
- apps/admin vitest run (unit + db): Test Files 6 passed (6), Tests 120 passed (120)
- pnpm --filter @tonightly/admin typecheck: pass (tsc, no errors)
- eslint on changed admin paths: clean
- Not run: admin browser tests (e2e needs the access gateway and mail server), pgTAP, API and web suites (no change in those packages).
Self-check against the brief:
- Each major has a fix and a test: table above.
- No file outside the list: only .env.example (one commented setting for the new service-key variable) is off the list; the brief's list is silent on it. Check with `git diff --stat`.
- Status finished, committed (not pushed: server, per brief).
Known limits: The contract test "the console never holds the service key" now allows the key in exactly two server files (env.ts, claim-documents.ts), each server-only; that is a deliberate change of an earlier rule that the review asked for. Needs SUPABASE_SERVICE_ROLE_KEY on the console server; without it the Open button says so. Browser click-through of Open not run. Minors 3-5 and lows left as the brief says.
What is left or risky: Nilay sets SUPABASE_SERVICE_ROLE_KEY for the console server at deploy. Minor 4 (curators see "No decision yet.") still open.

## Founder said
nothing
