# pxleftshare-chk2: hand-over

Status: finished
Kind: second review, of `claude/pxleftshare-fix1-fx4r75` at `4ccc19727` (money and deletion)
Model and effort: as set in the brief, effort high. The model name is left out because these files may not name AI tools.
Branch: `claude/pxleftshare-chk2-review-k2yxwf`. The name breaks decision 146; this session was assigned it. Rename it on landing.

## Result

Blockers 0, majors 0, minors 4. The report is `.review/pxleftshare-chk2.md`.

- The major and the three minors of round 1 are fixed.
- The money adds up in every case tried.
- **For Nilay:** a name the organiser typed stays in the bill, also when that friend made an account and deleted it. That follows the written rule for guests, but the delete page says "without your name". If "no name anywhere" has no exception, fix this before landing (finding 1).
- The other minors: two rare cases where a name stays in the bill message; a person who is still there can lose their name in the message; an old guest ID stays in the saved split.

## What changed

Only two files: this one and the report. No product code. The merge was not pushed.

## Tests run

Merged locally with `origin/main` at `f58ce8595618f53070db215cbc946f4d01a6e902`. Every count line is in the report. In short:

- Database: `Files=72, Tests=5718` `Result: PASS`
- API, in three parts: `Tests  616 passed | 1 expected fail (617)`, `Tests  1 failed | 625 passed | 9 expected fail (635)`, `Tests  666 passed (666)`
- API WhatsApp: `Tests  82 passed (82)`; offline: `Tests  20 passed | 9 skipped (29)`
- The other seven API modules with their own settings: all passed
- Contracts: `Tests  357 passed (357)`
- Web, in two parts: `Tests  1256 passed (1256)`, `Tests  1242 passed (1242)`; first screens: 63 measured, 0 over
- Phone, in three parts: `Tests  576 passed (576)`, `Tests  1 failed | 736 passed (737)`, `Tests  801 passed | 2 skipped (803)`; against the real API: `Tests  5 passed (5)`
- Type checks of contracts, api, web and mobile: exit 0

The one API failure and the one phone failure also happen on `main` alone. This branch did not cause them.

## Done when

- Last check and the fix's hand-over read: done.
- Merged locally with `origin/main`, not pushed, sha given: done.
- No name of a deleted person stays anywhere: confirmed on the normal routes. Exceptions: a name the organiser typed (finding 1) and two rare cases (finding 2).
- The money still adds up: confirmed.
- Nothing else broke: confirmed.
- Tests of each changed package, API WhatsApp tests, database tests, type checks: done.
- Report only, counts and "Tests:" at the top, no steps to abuse anything: done.

## Known limits

- The two failing tests were not looked into. They need their own fix.
- The screens were not looked at in a browser or on a phone.
- Lint ran on contracts in full and on the changed files of api, web and mobile only.

## What is left

- Nilay's answer on finding 1.
- The landing session: the database step `20261224020400` is older than two steps already on `main`. It needs the out-of-order option or a new number. Applied late it worked and gave the same structure.
- Minors 2 to 4, if wanted.
- Someone to fix the two tests that fail on `main`: `apps/api/test/contract/plans-late-close.test.ts` and `apps/mobile/src/ui/__tests__/screens.test.tsx`.
