# pladm2: claims browser tests on the Mac (4 Dec 2026)

Tested: `oracle/pladm2` at a3e14176.
Command: `pnpm --filter @tonightly/admin exec playwright test -c e2e/claims.config.ts`, admin dev server on 127.0.0.1:5186, local Supabase (db, auth, rest, mail, gateway).
Database: the shared local one, with `20261206150000_pladm2_01_claim_audit_read.sql` applied on top. Not a fresh database.

## Result: 2 passed, 2 failed

| Test | Result |
|---|---|
| a curator sees the oldest claim first, with its proof, never the contact | pass |
| rejecting needs a reason; the decision is in the audit trail | FAIL at claims.spec.ts:80 |
| approving needs a reason too, and a website claim needs its place | FAIL at claims.spec.ts:96 |
| a moderator cannot open claims | pass |

The first run is serial, so tests 3 and 4 were skipped after test 2 failed. They were then run on their own with `-g`.

## Why the two fail

The message "Claim rejected." / "Claim approved." never shows.
Reading the code: `decideClaim` revalidates the page, the status is no longer `pending`, so
`app/(console)/claims/[id]/page.tsx` removes `DecisionForm`, and the message lives inside that form.
The staff member sees "This claim is rejected. It cannot be decided again." and no confirmation.

The rejection itself worked: the screen showed status `rejected` and the audit row with role `curator`
and the reason. The approval also reached the database (audit row `admin.claim.verify` with its reason).
The assertions after each failed line (reload, audit trail, audit counts) did not run.

## Fix (not made here)

Show the confirmation outside the form (for example keep `DecisionForm` mounted and let it hide its
fields once decided), or change the two assertions if no message is wanted. Then run all 4 again.

## Left behind

Demo rows removed, the new policy and the local-only `admin.require_aal2` row taken out, the four
containers stopped again. Audit rows stay (append-only). The b21 functions re-applied by the test setup stay.
