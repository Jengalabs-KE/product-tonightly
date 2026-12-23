# pwfix-claims

Status: finished (database tests written, not run)

Branch: `mac/pwfix-claims`, from `origin/claude/api-console-actions-n97k8w` at `dac814c17` (pwfix-staff, finished), which holds main at `dfcf13d55`. Land pwfix-staff first, or this branch with it inside.
Model: Opus.

## What changed
- A check on the claims page (security fix, details held back). It is in the console, the API and the database.
- The claims list and the claim say whether a code came back.
- "I checked this another way" on the claim: it goes with a reason, and both are kept in the audit trail and shown there.
- A refused decision keeps the reason, the place ID and the tick that were typed.
- Documents on a claim: the page says they cannot be opened here and what to do. There is no storage bucket or upload route for them yet, so there is no file to open.
- Database step `20261224060000_pwfix_claims_01_code_answer.sql`: a staff-only view `admin_claim_codes` and one more input on the claim decision. Safe to run again. Put it in before the API and the console: both use it.

## Tests
- Failed first, then passed: 11 in `apps/admin/test/claims/claims.test.tsx`, 4 in `apps/api/src/modules/whatsapp/test-offline/claim-decision.test.ts`.
- Now: claims 45 of 45; admin unit 159 of 159; WhatsApp tests without a database 28 passed, 9 skipped (they need a database); admin and API contracts agree 5 of 5.
- Type checks clean for the console and the API (the API against this branch's own packages). Lint clean on the changed files.

## Done when
- Honest words on the claim and in the list: done.
- The server's own check in both staff decision routes: done. The API one is tested; the database one is written and not run.
- Proof documents (M5): said plainly, not opened.

## Not run: for the merge session
This was a light run with no database and no browser.
- `apps/admin`: `vitest run -c test/claims/vitest.config.ts --project db` and `vitest run --project db` (`claims.db.test.ts` has four new tests; `actions.test.ts` changed).
- `apps/api`: `test/admin/console-actions.test.ts` (changed), `test/contract/listings.test.ts`, and `vitest run --config src/modules/whatsapp/vitest.config.ts`.
- The migration has not been applied to any database.
- `apps/admin/e2e/claims.spec.ts` and a look at the page.

## Limits
- Used codes are deleted 30 days after they end, so an old decided claim can say there is no record of its code. The audit trail still says how it was decided.
