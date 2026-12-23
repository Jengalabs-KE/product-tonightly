# pxleftshare-fix1: no name of a deleted friend stays in the bill message

Status: finished
Model and effort: opus, medium
Branch: `claude/pxleftshare-fix1-fx4r75`. It holds `claude/pxleftshare-bill-split-6nl8bs` (at `59b846efb`) merged with `origin/main` at `f8a1fbb11`. No conflicts.
Notes for the merge:
- The branch name breaks decision 146. This session was assigned it and may push nowhere else; rename it on landing.
- The database step is still `20261224020400`, changed in place because it never landed. `main` already has `20261224020600`. A database that has run `020600` needs the out-of-order option (`--include-all`) or a new number. The two steps do not touch the same functions, and a fresh database builds with both.

## What changed for people

- **The major.** A friend is in a bill as "Bri" from the link, makes an account as "Brenda", then deletes it. The bill message in the plan chat now says "Someone who left KSh 2,000". The same holds for anyone who changed their name before or after the message was posted.
- **Found on the way.** A friend can be in one bill twice: by the link and as a member. The part from the link kept its name after deletion. Both parts now stay, and both names go.
- **Minor 2.** The payer is no longer told to ask for money the person said they sent. The note says "They said they paid it. Check if it arrived, then confirm it or let them off." With parts of both kinds it says how much was marked as paid. Web and phone.
- **Minor 3.** The delete page (web and phone, also the phone's waiting page) says: "Your part of a shared bill stays for the others, without your name." So do the privacy notice (marked as a draft for the advocate) and `docs/product/12`.
- **Minor 4.** A reminder sent at the same moment no longer stops that night's deletion.

## How

- Each member's part keeps the first names it went by (`square_up_shares.names`): the name when the bill was made, the name as a guest, and later names. They have one use: taking them out of the message. The apps lose the right to read that column, and the API does not send it. The names go with the account, or with the plan.
- `square_up_guest_shares.member_id` marks a guest's part that belongs to a member who has a part of their own.
- If somebody else on the bill has the same name and the same amount, their entry stays.
- `squareUpShare` takes the person's account before the bill when it sends a reminder.
- Row 21 of `docs/legal/19-tester-privacy-check.md` is corrected.

## Tests run

Only the changed files' tests, those beside them, and what the brief names. The task line asks for all tests of each changed package; the brief's test rule says not to run full suites even then.

- Database, 8 files (001, 003, 006, 012, pf37a, pfgdel, pt3a, pxleftshare): `Files=8, Tests=2229` `Result: PASS`
- API, `pxleftshare.test.ts` through the real nightly job: `Test Files  1 passed (1)` `Tests  8 passed (8)`
- API guest-place, my-data, pxbill, ps34-bill-split, wiring2: `Test Files  5 passed (5)` `Tests  110 passed (110)`
- API privacy and route table: `Test Files  3 passed (3)` `Tests  28 passed (28)`
- API WhatsApp: `Test Files  10 passed (10)` `Tests  82 passed (82)`
- API WhatsApp, offline: `Test Files  3 passed | 1 skipped (4)` `Tests  20 passed | 9 skipped (29)`
- Web, night, privacy and square up: `Test Files  11 passed (11)` `Tests  146 passed (146)`
- Phone, night and settings, on the latest merge: `Test Files  11 passed (11)` `Tests  226 passed (226)`
- Type checks: api, web, mobile exit 0. Lint on the changed areas: exit 0.
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.`

The reminder test fails when its fix is taken out, and passes with it. The last merge from `main` changed phone files and hand-overs only, so only the phone checks were run again after it.

## Done when

- Merge current `origin/main`: done.
- The major: done, with a test for the guest's name, for renames and for being in the bill twice.
- The three minors: done.
- All tests of each changed package: not done in full, see above. For the merge session.
- API WhatsApp tests, type checks: done, all pass. Database tests: the 8 files named above, not all.

## Known limits

- Names in words people typed themselves stay in the chat.
- A bill made before this lands knows only the name of today. If the person joined by the link or changed their name before that, the old name can stay.
- A guest whose place the organiser removed, or whose link was reset, and who then makes an account cannot be matched to their old part. Its name stays, as before.
- If the person is in the message under a name, and somebody else with the same amount has that name too, the two entries cannot be told apart. One of them changes to "Someone who left".
- A guest who deletes their data (pfgdel) is matched against members' names of today. If a member with the same amount was posted under the same name and has renamed since, that member's entry goes from the message too. The bill itself is right. This was so before.
- `/me` has 0.2 KB left under the first-screen limit. This work did not add to it.
- The screens were checked by tests, not by eye.

## What is left

- A second check of this branch, then the merge session with the full suites.
- For the advocate: the new sentence in the privacy notice.
- For Nilay, still open from the first hand-over: should a guest's part stay in the bill too when they delete their data?
- `STATUS.md` is not touched, to avoid a clash; the landing session adds the line.
