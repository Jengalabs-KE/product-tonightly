# pxleftshare-chk: hand-over

Status: finished
Kind: first review of `claude/pxleftshare-bill-split-6nl8bs` at `59b846efb` (money and deletion)
Model and effort: as set in the brief, effort high. The model name is left out because these files may not name AI tools.
Branch: `claude/pxleftshare-chk-review-uiqgv9`. The name breaks decision 146; this session was assigned it. Rename it on landing.

## Result

Blockers 0, majors 1, minors 3. The report is `.review/pxleftshare-chk.md`.

- **Major:** a friend who joined by the link, then made an account under another first name, still has their name and amount in the bill message in the plan chat after deleting the account. `main` has the same leftover, so landing this makes nothing worse. The fix is small.
- **Minors:** the payer is told to ask for money the person said they had sent; the delete page does not say the part of a bill stays; a reminder sent at the same moment can put the deletion off by one night (already on `main`).

## What changed

Only two files: this one and the report. No product code.

## Tests run

Merged locally with `origin/main` at `1a34c5bd438a3c882160a0659b633ad677c3f336`, not pushed. Every count line is in the report. In short:

- Database: `Files=71, Tests=5680` `Result: PASS`
- API, in three parts: `Tests  614 passed | 1 expected fail (615)`, `Tests  1 failed | 623 passed | 9 expected fail (633)`, `Tests  652 passed (652)`
- API modules with their own settings (9 of 9): all passed
- Contracts: `Tests  357 passed (357)`
- Web: `Test Files  159 passed (159)` `Tests  2498 passed (2498)`; first screens: 63 measured, 0 over
- Phone, in three parts: `Tests  579 passed (579)`, `Tests  1 failed | 723 passed (724)`, `Tests  794 passed | 2 skipped (796)`
- Type checks and lint of contracts, api, web and mobile: exit 0

The one API failure and the one phone failure also happen on `main` alone. This branch did not cause them.

## Done when

- Branch and its hand-over read, the deletion step checked: done.
- The part stays with its amount: confirmed.
- None of their personal data: confirmed for the bill, its parts and the saved split. Not for the bill message, see the major.
- Database step is `20261224020400`: confirmed.
- Merged locally with `origin/main`, not pushed, sha given: done.
- Tests of each changed package, all API module tests with their own settings, type checks: done.
- Report only, counts and "Tests:" at the top, no steps to abuse anything: done.

## Known limits

- Main moved during the review. Web tests and type checks were run again on the new merge. The other packages' files did not change, so their results are from the first merge.
- The two failing tests look as if they depend on the time of day. That was not proven.
- The screens were not looked at in a browser or on a phone.

## What is left

- A fix round for the major, and the minors if wanted, then a second review.
- Someone to fix the two tests that fail on `main`: `apps/api/test/contract/plans-late-close.test.ts` and `apps/mobile/src/ui/__tests__/screens.test.tsx`.
