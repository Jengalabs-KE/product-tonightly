# plmn05-fix1 hand-over

Status: finished (findings 4, 5 and 6 not done: the brief cuts them off)

Model: sonnet, effort: medium.

## What I did

- Finding 1 (fixed): `bookings-self-checkin.test.ts`. After the "another time" answer, the test now sets `requested_slot` to 10 minutes from now so the two times differ, and checks they differ. A route reading `requestedSlot` alone would now allow the check-in and the test fails. It also checks the reverse (confirmed inside the window, requested far away: allowed).
- Finding 2 (no longer true, left): `plans-guests.test.ts` on `main` reads `ApiCallError.code` and `.message`, and the raw body as `body.error.code`. Nothing to fix.
- Finding 3 (fixed): `plans-guests.test.ts`, three new tests: unticking "they know" undoes a claim (token gives 401, votes gone, chip stays In); a name chip claimed on a locked plan; a guest id from another plan gives 404 on `they-know`, `claim`, `approve` and delete, and the other plan's guest is untouched.
- Finding 7 (fixed in the README): `bookings/self/README.md` now states the In rule, the 60-minute-before to 4-hour-after window, the closed-plan rule, and the 403 and 409 cases.

## Files changed

- apps/api/test/contract/bookings-self-checkin.test.ts
- apps/api/test/contract/plans-guests.test.ts
- apps/api/src/modules/bookings/self/README.md
- .handover/plmn05-fix1.md

## Tests run

- Typecheck: `pnpm --filter api exec tsc --noEmit`. No errors in the changed test files. The package shows other errors in `services/notify/src/service.ts` (missing types from a partial install in this session); not mine, not touched.
- Database tests (`test:db`): not run. No database in this session. The new and changed tests are unrun against a database.

## Self-check

- No file outside the list changed. No migration, no workflow change.

## Known limits

- The new tests have never run against a database. If one fails at first run, the likely cause is a guess about response shape (for example `claimed.card.you`).

## What is left or risky

- Finding 4 (`sc-04.test.ts:26-103`, open-vote not walked on the API), finding 5 (`shapes-bc.test.ts:143-169`, gap 1 slot tie wording) and finding 6 (`shapes-bc.test.ts:105-126`, title "a tie on the place and on the ...") are cut off mid-sentence in the brief, and the review file `plg3e-r1.md` is not in the repo. I did not guess the fix. Send the full text and they can be done.
- `packages/contracts/src/bookings.ts:11` still says "any approved member". The file is outside this part's list, so it is not changed. Needs a one-line change in a part that may touch it: "a member who is In, from 60 minutes before the table time to 4 hours after it, not on a closed plan".

## Blocked on

- Nothing blocking the finished findings.

## Founder said

(nothing)
