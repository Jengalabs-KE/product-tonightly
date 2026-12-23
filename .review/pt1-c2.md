Round: 2 (check of the first fix)
Findings: 6
Blockers: 0
Majors: 0
Minors: 6 (3 new, 3 still open from round 1)
Tests: pass (4 API tests fail, and the same 4 fail on plain main without this branch; see Tests)
Verdict: the major is closed. The branch needs main merged in with care before it lands (finding 1), because main moved during this check.

Reviewed: the first fix (0cefdb778), merged locally with `origin/main`. Two merges, neither pushed: c12aff4cd (main when this check began, clean, everything run) and 2331776c4 (four commits later, seven conflicts, the sign-in parts run again).

## The four questions

**Is the major closed? Yes, all three parts, checked on the real database and with the built server.**

- **Old sign-ins do not come back.** Someone signed in through the open door, the API was started with tester codes on, then started again with the open door on. The old sign-in and its renewal were both refused (401).
- **The older phone's notifications stop.** Its push row goes at the start.
- **Cancelling always stops push.** Old open-door sign-ins no longer count as live. If the person has a newer live code, their push stays.

**Can anyone sign in without a code that should be needed? No way in was found.** Six digits, a made-up invite code, another person's code, Google and Apple are all refused. So is a sign-in made by an API still on the old setting; the hourly clean-up then ends it for good. One function starts every app sign-in and one checks every token, and main has added no other since round 1.

**Is anyone signed out or locked out who should not be? No.** A tester with two phones stayed in on both through repeated starts and clean-ups, and after the switch was turned off again. Starts, sign-ins and cancels run together (26 at once) gave no error, no lock-up and no wrong result. The switch cannot be on in production. A tester can go without notifications for longer than the page says (finding 2).

**Does the page say what really happens? Yes, except for two sentences** (findings 2 and 3). Checked by running: the start, both switches on, database down, list, cancel, last day, and going back.

## Findings

1. [minor, new, do before landing] apps/web/src/consumer/session/SignIn.tsx:174 (main's line) Main now conflicts with this branch in seven files. Six are import lines or test helpers; the sign-in page needs thought. What to do:
   - **Sign-in page.** Main now blanks the API's reason for a wrong code, because its own help text says the same. A tester does not see that help text, so they would read only "That code didn't work." This line merges **without a conflict mark**, and keeping the branch's side of the marked lines hides the message for texted codes too. Fix: blank the reason only when it is not an invite code, and keep main's `error !== null`. `invite.test.tsx` catches the first mistake (1 failed); I did not check that a test catches the second.
   - **Bill note.** Main added the same late-loading file under another name. Keep main's `LeaveBillNoteLazy.tsx` and delete the branch's `LeaveBillNoteLater.tsx`.
   - **Plan page weight.** It is at the limit: over by a hair with main at d826d8c9c (the web test command fails then), and just inside with main at 2331776c4. Measure it again after the merge.
   - The other conflicts are import lines and test helpers: keep both sides.

   Merged this way, all the checks below passed.
2. [minor, new] docs/ops/TESTER-CODES.md:11, apps/mobile/src/features/plan/screens/PlanHome.tsx:148 The page says lost notifications "come back when the tester signs in and opens a plan". Opening a plan does not do it. The phone registers for push only when the person **makes** a plan, **joins** one with a code, or turns on "Ask if I got home". Until then they get no notifications and nothing tells them. It also happens to a tester who signs out, is still out at the hourly clean-up, and signs in again. From reading the phone code; the missing push row was measured. Fix: correct the sentence now. Later, register the phone again after every sign-in if the person already said yes.
3. [low, new] docs/ops/TESTER-CODES.md:52 The page says notifications stop within about an hour of a code's last day. That is true only while tester codes are on. After going back, the person is still signed out on that day, but the push row stays until the general 90-day clean-up (measured). Fix: add "while the switch is on", and tell staff to cancel the codes before going back if push must stop.
4. [minor, open from round 1, finding 3] apps/api/src/modules/auth/testers.ts:55 The limits are still checked only after waiting for the shared lock. The risk is small. Not changed by this fix.
5. [low, open from round 1, finding 7] apps/web/src/consumer/session/SignIn.tsx The number screen still promises a texted code. Needs one line from Nilay.
6. [low, open from round 1, finding 8] apps/api/src/tester-codes.ts:24 `make` with no answer to the phone number prompt still ends with success and makes nothing (run again: exit 0).

Closed from round 1: 1 (the major), 2 (the merge) and 6 (push after the last day, while the switch is on). 4 and 5 are now said on the page, with no code change. That is enough for the test group.

## Did the fix break anything?

No. The start-up step takes well under a second, does nothing when the switch is off, and changes nothing on a second run. If the database is down, the API stops with exit 1, as the page says. It also stops on a database without its tables.

## Tests, merged with main at c12aff4cd

- API, real database, three parts: `Test Files  44 passed (44)`, `Tests  506 passed | 1 expected fail (507)`; `Test Files  44 passed (44)`, `Tests  509 passed | 9 expected fail (518)`; `Test Files  1 failed | 42 passed (43)`, `Tests  1 failed | 575 passed (576)`
- API modules with their own test set-up: Takes `Tests  134 passed (134)`; consents `Tests  31 passed (31)`; seen `Tests  20 passed (20)`; Ask `Tests  1 failed | 116 passed (117)`; WhatsApp `Tests  2 failed | 71 passed (73)`
- Database: `Files=66, Tests=5440`, `Result: PASS`
- Console: `Test Files  14 passed (14)`, `Tests  110 passed (110)`
- Web, two halves: `Test Files  63 passed (63)`, `Tests  1081 passed (1081)`; `Test Files  63 passed (63)`, `Tests  1021 passed (1021)`
- Phone: `Test Files  121 passed (121)`, `Tests  1910 passed | 2 skipped (1912)`
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`
- `infra/staging/test-staging.sh`: 148 ok, 0 FAIL
- Type checks of API, web, console, phone and contracts: no errors. Lint of the changed API folders: clean.
- Web page sizes: `61 measured, 0 over 300.0 KB`; the plan page is 299.9 KB.
- Six probes of my own, not committed: `Tests  6 passed (6)`

**Merged again with main at 2331776c4, conflicts resolved as in finding 1:**

- API sign-in, staff, worker, privacy and route table: `Test Files  13 passed (13)`, `Tests  191 passed (191)`
- Web, all: `Test Files  135 passed (135)`, `Tests  2169 passed (2169)`
- Phone, onboarding, session and settings: `Test Files  29 passed (29)`, `Tests  372 passed (372)`
- My six probes: `Tests  6 passed (6)`. Type checks of API, web and phone: no errors.
- Web page sizes: `62 measured, 0 over 300.0 KB`; the plan page shows 300.0 KB. Main alone: 299.9 KB.

One phone test (`pf27fix.test.tsx`, "Plans says it could not tell") failed once with main at d826d8c9c while everything ran together. Alone it passed 3 times of 3, with and without this branch.

**The 4 failures are main's, not this branch's.** Each was run again on plain `origin/main` (c12aff4cd) and failed there too:

- `test/cost-map.test.ts`: the cost map check takes `apps/api/src/lib/limits.ts` for a file that makes outside calls. Fails every time.
- `ask/test/level1.test.ts`, "with every free host at its limit": failed every time here.
- `whatsapp/test/webhook.test.ts` and `whatsapp/test/order-and-crash.test.ts`: one test each, on and off, on both main and the merge.

They need their own small task.

## Not checked

- Main after 2331776c4. It moved again (e75d7fa89) as this was written.
- The live server, a real phone, a browser run, and a push message really sent.
- The two phone tests that need a running API (they are outside the normal phone run).
- A token used straight on the database service, past the API. Such a token lasts 15 minutes at most, as with any sign-out. The fix does not change this.
