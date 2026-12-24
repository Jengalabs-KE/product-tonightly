# pxbookterms-fix1

Status: finished
Model: the one the brief set (its name is left out of the repository). Effort: medium
Branch: `pxbookterms-fix1-rrwpgd` (the name the session was given), from `origin/pxbookterms-chk-review-d61sqm` (fa763c5ef). Merging `origin/main` changed nothing: it was already in.

## What changed (M1 of `.review/pxbookterms-chk.md`)

While the venue terms are a draft:

- "Get a new code" on a claim from before (`POST /venue-claims/:claimId/code`) stores `terms_version = 'none'` and `booking_optin = false`. The route stays open, so the claim can still finish.
- The WhatsApp reply takes "they asked for booking requests" from the claim row, so it still says the line. Requests stay off.

Once the terms are final, a new code carries the claim's version and wish, as before.

Files: `apps/api/src/modules/whatsapp/routes.ts`, `adapters.ts`, `test/venue-terms.test.ts`. No database change. No legal words written.

Minors N1, N2 and N3: not fixed. N1 changes the claim request's contract and N2 needs the venue's WhatsApp state on the claim page, so neither is a line or two. N3 is the founder's call.

## Tests run

The full suite was not run, as the brief says.

Failed first, before the fix (`venue-terms.test.ts`): `Tests  1 failed | 8 passed (9)`. It found `VT-1` and `booking_optin = true`.

After the fix:

- API, WhatsApp module on its own database: `Test Files  12 passed (12)`, `Tests  108 passed (108)`
- Database (SQL) test `supabase/tests/b22_whatsapp_test.sql`: `Files=1, Tests=111`, `Result: PASS`
- Type check, API (`tsc --noEmit`): no errors. Lint on the three changed files: no findings.

## Done when

- M1 fixed as written: yes.
- A test that failed first: yes.
- A minor only if a line or two: none was.
- No legal words: yes.
- Tests of changed files and neighbours, database tests of changed packages, type check: yes, above.

## Known limits

- A code made during the draft and used after the terms turn final does not turn requests on. The venue turns them on from its page. N2 (the card may say they are on) covers this case too.
- A code already made with `VT-1` through this route before the fix stays in the table until it is used, replaced or expires. It turns nothing on while the terms are a draft. The read-only query in `.handover/pxbookterms.md` lists such rows. No data was changed.

## What is left

- N1 to N3 of the check report.
- The merge session tests the merged result.
