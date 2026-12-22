Round: 3
Findings: 3
Blockers: 0
Majors: 0

Checked: `claude/idecide-fix2-1mt5r0` at `29122da8`, merged locally (not pushed) into `origin/main` at `e6318315`. No conflict.
Reviewer: a session that did not write this code. Made-up data only. Line numbers are those of the fix branch.

## Findings

1. [minor] `apps/api/src/modules/plans/night.ts:275`. **One member call still changes the count after the end.** The answer to "Still coming?" on a plan that was on does not check the end time. A member's "no" is saved after the end and takes them off the count (2 in, then 1), on a page that says no more answers can come in. The guest's version of the same call is closed. It was there before this fix; round 2 did not list it.
   - Rated minor as in rounds 1 and 2: same rule, members only, one person's own answer. No screen for "I decide" plans offers it after the end.
   - Smallest fix: `requireTime(row, row.aEnd ?? row.wEnd)` after the status check in `answerStillComingAs`, and one line in the "after its time" test, on a plan that is on.

2. [minor] `apps/api/src/modules/plans/routes.ts:555`. **A time answer from an old page still counts for the new time.** `putAvailability` takes no `rev`, so "Works for me" on a phone that still shows the old time moves that person from "said yes before the change" to "in". The phone app also sends no `rev` with a vote yet (`apps/mobile/src/features/plan/data/outbox.ts:99` and `:151`), so an offline vote does the same. The hand-over names both as known limits.
   - Smallest fix: give `putAvailability` the same optional `rev` and `requireSeen` check, and send `rev` from the phone app for both in its next build. An offline vote must keep the `rev` from the moment of the tap.

3. [minor] `apps/web/app/(guest)/_og/i-decide-card.tsx:31`. **A Hebrew name is drawn back to front.** The letters are right but run left to right, so the name cannot be read. Round 2 said Hebrew drew correctly; that was wrong. It was there before this fix. The words beside the picture and the page itself are not affected.
   - Smallest fix: take Hebrew out of the list in `NO_TYPE`, so the name is left out, as for Amharic. Move the Hebrew example in the test to the other list.

## Round 2 findings, one by one

1. Major, the bill one screen down: **closed.** In the built page the amount ends at 518 px and the number to pay at 578 on 360, 375 and 390 wide phones (screens 640, 667 and 844 high), and at 584 and 624 on 768 and 1440 wide. On 320 x 568 the amount is on the first screen and the number to pay runs 30 px past it. One `.pg`, no blank extra screen, no sideways scroll, light and dark looked at. On a plan that is still on, the bill sits under the answer buttons. The words are now "This one is over. Answers are closed."; a stranger, or a guest on a plan that was never on, still reads that there is nothing left to answer.
2. Minor, members after the end: **closed for `castVote`, `putAvailability` and `takePlanSeat`,** on an open plan and on one that was on. A vote with an old `rev` gets 409. Findings 1 and 2 are what is left.
3. Minor, Arabic organiser's name: **closed.** The place's name stays. A short Arabic name is drawn; one the library cannot set is left out alone.
4. Minor, Amharic as empty boxes: **closed,** for the place and the organiser. Khmer, and a name part Latin and part Amharic, are left out too. Hindi, Russian and Vietnamese draw. Hebrew is finding 3.
5. Minor, words on when the link ends: **closed.** All three places say the same, and it is what the API does.

## Did the fix break anything near it?

No.
- **Ordinary plans:** the new end-time and `rev` checks act only on "I decide" plans. Seen on the real API, on a group-loop plan and on an older kind of plan, both past their time: a vote and a time answer are saved as before, and a `rev` sent along is ignored.
- **Offline votes from the phone app:** a vote with no `rev` is accepted as before. After the end the API answers 409, which the app treats as final: it drops the vote, tells the person and does not retry.
- **WhatsApp votes:** "over" reaches the bot as "closed", which it already handles.

## Landing

**With main: no conflict today.** `main` already holds pfw5 and pfjobs.

**With other unlanded web work.** None of these is a reason to wait. Whichever lands second settles it:
- **`claude/pfw1-fix2-jssvws` (also trims the booking page):** one conflict, the import line in `apps/web/src/consumer/plan/selfBookingCalls.ts`. Use `import { ApiCallError, type selfBookingRoutes } from "@tonightly/contracts";`. Keep pfw1's `await import(...)` inside `callSelf`, and keep this branch's last line, which re-exports from `selfBookingPhase`. I tried this: types clean, tests pass, booking page 236.5 KB, all pages within the limit.
- **`claude/pf20-fix2-ygybux`:** in the place page, `places/[placeId]/[[...slug]]/page.tsx`, keep all three names in the import: `iDecideOn, isPlaceStale, takesPlansyBookings`. Its other conflicts are with main, not with this branch. Not run.
- **`claude/pf27-fix1-h4hrmz`:** in `plans/new/page.tsx` keep its `signedOut` and this branch's `askOn={iDecideOn(process.env)}`. In `NewPlan.tsx` keep both props, `askOn` and `keep`. Not run.
- **`claude/first-screen-perf-300kb-k2t6kz` and `claude/pf26-fix1-1hcr6z`:** they conflict in `first-screen-check.mjs`. Main has a later version of that file, so keep main's with this branch's two additions, `rev: "1"` and `I_DECIDE: "on"`.

## Tests

Tests: pass

On the fix + main at `e6318315`:
- API, "I decide", seats and hidden votes, vote keys, own-vote totals, slots: `Test Files 5 passed (5)`, `Tests 68 passed (68)`
- API, `test/guests` and `plans-guests`: `Test Files 7 passed (7)`, `Tests 91 passed (91)`
- API, `plans`, timers, lifecycle, restore, cancel, move: `Test Files 6 passed (6)`, `Tests 106 passed (106)`
- Contracts: `Test Files 22 passed (22)`, `Tests 317 passed (317)`
- Web: `Test Files 107 passed (107)`, `Tests 1899 passed (1899)`
- Typecheck, contracts, API and web: clean
- Browser, guest page: phone `30 passed (25.9s)`, laptop `30 passed (25.8s)`
- Browser, "I decide" on the real API, phone and laptop, light and dark: `4 passed (49.5s)`
- `First screens: 60 measured, 0 over 300.0 KB; biggest /venues/0eb3c8b6-1a39-5abb-9b4f-63f852d68398 at 291.3 KB.`

On that plus `claude/pfw1-fix2-jssvws`, settled as above:
- Web typecheck: clean. Plan, sign-in and "I decide" web tests: `Test Files 14 passed (14)`, `Tests 510 passed (510)`. First-screen check: passed.

The bill in the browser used a made-up bill reply, as the branch's own test does. Not run: lint, the rest of the API suite, the phone app's tests, the `tests` package.

Verdict: ready to land. No blocker and no major. The three minors can follow.
