# pxsplit2: second check (of fix 1)

Round: 2 of 2, the last
Blockers: 0
Majors: 0
Minors: 1
Low: 1
Tests: pass

Verdict: clean. Both majors from the first check are closed. It can land once the merge conflict in finding 1 is settled as written there.

Checked: `origin/claude/pxsplit2-fix1-evnx9n` at `4509843e5`, merged locally with `origin/main` at `232fbb6a3f03c4120b76525ebd4f7a6dc6a7df6d`. The merge was not pushed. Main had not moved when the check ended.

## Findings

1. [minor] The merge with main has a conflict in three files, and one helper is left with no user. Main has since removed the plan page's own calculator (`301ab5beb`, "squareup: into stack d"). It never read the shared split and could name the wrong person to pay. The fix branch still edits it.
   - Landing: keep main's removal of all three files: `apps/web/src/consumer/plan/SquareUp.tsx`, `apps/web/src/consumer/plan/squareup-people.ts` and `apps/web/src/consumer/plan/_tests/square-up-guests.test.tsx`. Everything else merges by itself. All results below are from a merge settled this way.
   - After that, `handCountLeftOut` in `packages/contracts/src/split-words.ts:45` is used by its own test only. Smallest fix: delete it and its test, in the landing or later. It does no harm if it stays.
   - Nothing is lost for people. The one Square up page that is left has the head count notice and the "no organiser" words.
2. [low] `supabase/migrations/20261224020700_pxsplit2_01_deletion_lock_order.sql` now has a lower number than main's newest, `20261224060300`. Give it a higher one at landing, as the hand-over says. No other file on main replaces the same function, so its place in the order is free. All 153 migrations ran in order on an empty database.

## The first check's findings

| Finding | Result |
| --- | --- |
| 1, major: a guest told "no organiser" when there is one | Closed. The answer now says yes or no, and both guest pages use it. Checked on the database with the name kept off the link: payer deleted, payer left, organiser asked to be deleted but still there, organiser with no first name. All say there is an organiser. Once the organiser is really gone, it says so. |
| 2, major: a test that fails with main merged in | Closed. `Tests  11 passed (11)`, three runs in a row. |
| 3, minor: one clash stops the whole night's deletions | Closed. See "The nightly deletion" below. |
| 4, minor: the head count notice does not follow who is picked | Closed on web and phone. The calculator part is gone with the calculator. |
| 5, low: conflict in `squareup/routes.ts` | Closed. That file merges by itself now. |

## The hidden organiser name

It was not found in any guest answer that was read.

- Four guest answers were read in full (the plan, the bill, the guest's own data, the album). Three more were tried and refused (link preview, limits, place search), so what they hold was not seen; the place search was refused because the check's request was incomplete. The fix changes only the bill's answer.
- They were read as a guest with a part in the bill, a guest without one, and someone with only the link. This was done in ten plan states, from "bill open" to "payer and organiser both gone".
- None held the organiser's name or account ID, or the payer's account ID.
- The new answer is only yes or no. It is sent only when the person who paid is gone, and only to a guest with a part in the bill. A guest without a part gets nothing.
- When the hidden organiser is the one who paid, the bill still gives no name.

## The nightly deletion

Five due accounts a round, with other writers holding the same accounts in mixed order.

| Load | Before pxsplit2 | Before fix 1 | With fix 1 |
| --- | --- | --- | --- |
| One batch at the same moment, 10 rounds | 7 rounds complete, 3 left one account | 4 complete, 6 deleted nobody | 10 complete |
| One writer coming back often, 8 rounds | 6 complete, 2 left some | 6 complete, 2 deleted nobody | 8 complete |
| Three writers that never stop, 5 rounds | 0 complete, 1 to 4 of 5 deleted | 4 complete, 1 deleted nobody | 1 complete, the others 1 to 3 of 5 deleted |

- The last row is far heavier than anything the app does. Even there the run always deleted someone, logged the rest and left them for the next night.
- The wait is short: about 1.2 seconds after one clash, under 9 seconds in the worst round.

## Money

- No sum was changed by the fix.
- An odd bill of KSh 10,003 by four was read before and after the payer went. The parts still add up to the total.

## Each fix has a test that catches it

Each fix was undone in turn on the merge. The named tests failed, then the code was put back.

- Organiser yes or no: 1 failed (`ps34-bill-split`).
- Deletion function as it was before the fix: 5 failed (`pxbill-square-up`).
- Head count by who is picked: contracts 1, web 1 and phone 1 failed.
- The guest page's use of the answer: 1 failed (`guest-square-up`).

## Tests, on the merge

- API (`pxbill-square-up`, `ps34-bill-split`, `pxleftshare`): `Test Files  3 passed (3)` `Tests  30 passed (30)`
- API (`wiring2`, `route-table`, `guest-place`): `Test Files  3 passed (3)` `Tests  78 passed (78)`
- API (`consent-save-race`, `my-data`, `listings`): `Test Files  3 passed (3)` `Tests  76 passed (76)`
- API, three more runs each of `pxbill-square-up` and `ps34-bill-split`: `Tests  11 passed (11)` every time
- Web (`night`, `(guest)`, `consumer/plan`, `pf27`, `next-config`): `Test Files  73 passed (73)` `Tests  1275 passed (1275)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  230 passed (230)`
- Contracts, all: `Test Files  28 passed (28)` `Tests  365 passed (365)`
- Database (001, 006, 012, pf37a, pt3a, pxleftshare): `Files=6, Tests=2119` `Result: PASS`
- Type check of contracts, api, web and mobile: exit 0. Lint of the 18 changed code files: exit 0.

Not run: the full suites, the web build and its first-screen size check, a real browser, a real phone.

## For the landing

- Settle finding 1 as written, and give the migration its number (finding 2).
- Put the API out before the web, as the fix's hand-over says. Until then a guest on a plan with no organiser is told to ask the organiser, as on main today.
- Public repository: no key, real person, real number or site address in the change. The names and numbers in the tests are made up.
