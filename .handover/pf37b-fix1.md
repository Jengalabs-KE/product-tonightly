# pf37b-fix1: sign-in attempt limits, fix round

Status: finished
Ran as: Opus, medium effort asked for in the brief (the session cannot read back its own effort setting).

## What changed

Fixes for the review in `.review/pf37b-r1.md` (copied into this branch).

1. **Per-number attempt limit** (`apps/api/src/lib/limits.ts`): 30 an hour, was 15. The 5-try rule on each code and the cap on codes sent now always stop guessing first.
   **Cost to accept:** up to 30 guesses an hour at one number, not 15. The day's total does not change: the cap on codes sent in a day still sets it.
   The reserved test-number range keeps its own 15 an hour and 40 a day.
2. **Counting** (`apps/api/src/modules/auth/otp.ts`): a try is counted in the same transaction that finds and locks the live code, before the code is compared. The 429 is returned as an outcome, so the count is saved. No second connection is opened.
3. **One answer**: a wrong, used-up, expired or missing code all give status 400, `code_wrong` and the same words. The guest and venue web pages say "That code isn't right or has run out. Check the SMS, or send a new one." The phone app and the main web app show the API's words, so they needed no change. People no longer see how many tries are left. The error codes `code_expired` and `code_used_up` stay in the contracts for now, but sign-in no longer sends them.
4. **Tests added** (`apps/api/test/auth/security-t9.test.ts`): tries sent together, then the owner signs in; the other limits stop first and the owner signs in. Also: one answer for all four cases, and a right code works once.
5. **`.handover/pf37b.md`**: "Known limits" shortened.
6. **`apps/api/README.md`**: the sign-in line gives the new limit.

**Other sign-in and code limits looked through.** One had the same shape: the limits on asking for a code. Fixed the same way (small): the number's, the device's and the company-wide allowances are now counted together, and only when the code will be sent. No sizes changed. The Google and Apple sign-in, guest link, join code, venue claim code and WhatsApp limits count by account, by address or by code, so they were left alone.

One older test expected the 15 an hour limit. It now checks the 5 codes an hour and 5 tries each that apply first.

## Tests run

On a local database built from all 129 migrations. The full suite was not run, as the brief asks.

- `vitest run test/auth`: `Test Files  4 passed (4)`, `Tests  74 passed (74)`
- `vitest run test/guests`: `Test Files  6 passed (6)`, `Tests  74 passed (74)`
- `vitest run test/limits-pt38.test.ts test/guest-site-ip.test.ts test/pitches-group-limits.test.ts`: `Test Files  3 passed (3)`, `Tests  16 passed (16)`
- Web, the sign-in and nearby tests (`sign-in.test`, `consent.test`, `lib.test`): `Test Files  3 passed (3)`, `Tests  30 passed (30)`
- Typecheck in `apps/api` and `apps/web`: no errors.
- `eslint` on the API's auth module, `src/lib` and `test/auth`, and the two web sign-in files: no errors.

## Done when

- 1 [major] limit raised to 30, cost stated: done.
- 2 [major] counted inside the transaction, 429 saved, tested with tries sent together: done.
- 3 [minor] same status, error code and words: done.
- 4 [minor] two missing tests: done.
- 5 [minor] "Known limits" in `pf37b.md` shortened: done.
- Related limits looked through: done, one fixed.
- `test/auth`, `test/guests`, limit tests, typecheck and lint: run, all pass.

## Known limits

- The caps on codes sent to a number (5 an hour, 10 a day) are unchanged, and apply to everyone who asks.
- The web pages were not checked in a browser; only their words changed.

## What is left

- A second review, as this is sign-in.
- The merge session tests the merged result and adds the line to `STATUS.md`; it was left alone here to avoid clashes.
