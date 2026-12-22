# pf37b-rev: review of the sign-in attempt limits, round 1

Status: finished
Ran as: the model and high effort set in the brief. The model is named in the session's closing message, not here, because no AI tool may be named in this repository.

## What changed

- `.review/pf37b-r1.md`: the review. No blockers, 2 majors, 3 minors. Verdict: fix needed.
- No product code changed. The local merge and the extra checks were not pushed.

## Tests run

On the merged code, with local databases built from all 128 migrations.

- `vitest run test/auth` (sign-in):
  `Test Files  4 passed (4)`
  `Tests  69 passed (69)`
- `vitest run test/guests test/limits-pt38.test.ts test/guest-site-ip.test.ts test/pitches-group-limits.test.ts` (guest and limits):
  `Test Files  9 passed (9)`
  `Tests  90 passed (90)`
- `tsc --noEmit` in `apps/api`: exit 0. `eslint` on the changed folders: exit 0.
- Extra checks of my own, on the merged code and on main: findings 1 and 2 were confirmed this way.

## Done when

- Can a stranger still block someone's sign-in by this route: checked. Yes, in part (findings 1 and 2).
- Can codes be guessed more often than before: checked. No.
- Does the answer give anything away: checked. Nothing about accounts; a little more about live codes (finding 3).
- Other users of these limits: checked, no change.
- Sign-in, guest and limit tests and typecheck: run, all pass.
- `.review/pf37b-r1.md` written, with no steps to repeat the fault: done.

## Known limits

- Times were measured on one local machine, 40 tries per case. They show no difference by account; they are not a load test.
- Main moved to d77526244 during the review. It does not touch the sign-in or limit files, and the merge is still clean, but the tests ran on 76cfb9e5c.
- The full API suite was not run, as the brief asks only for the sign-in, guest and limit tests.

## What is left

- A fix round for findings 1 and 2, then a second review.
- A decision on finding 1: up to 30 guesses an hour at one number, not 15, with the day's total unchanged.
- A separate task for the related limit named at the end of the review.
