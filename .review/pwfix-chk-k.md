# pwfix-chk-k: check of the New plan fix (pwfix-phonenewplan)

| | Count |
| --- | --- |
| Blockers | 0 |
| Majors | 0 |
| Minors | 5 |

Tests: pass

**Ready to land.** M6, M7, M8 and M10 of `pwalk10-r1.md` are closed. Nothing else broke. No product code was changed in this check. Not walked in a browser or on a real phone.

## The merge

`origin/claude/pwfix-phonenewplan-tn1e7e` (`aca6825`) was merged with `origin/claude/pwfix-chk-h-review-a59f90` (`7960584`, the six other phone fixes). The merge is on this branch at `907643d`. It holds `origin/oracle/stack-1224d-land` as it stands (`232fbb6`).

**One clash: `plan/README.md`.** Both sides had changed two lines that sit together. Kept: the booking line of pwfix-phonebooking (bookings are on the server now) and the people line of pwfix-phonenewplan (recent people who follow you). No code clashed.

Three files that Git joined by itself were read by hand and are right: `plan/screens/NewPlan.tsx` (day words after midnight, and the closing time), `plan/__tests__/fakePlanApi.ts` and `plan/__tests__/screens.test.tsx`.

## Are the majors closed?

| Major | Closed | How it was checked |
| --- | --- | --- |
| M6, closing time already past | Yes | Every minute of a day, 12 occasions, three days and three start times: 96,808 cases. None gives a time that is past or too soon. The shortest vote is over 15 minutes. The rule gives the same time as the server's rule in every case. On the real API, plans starting in 31 to 200 minutes were taken and kept the closing time the phone showed, for both ways to decide. |
| M7, people offered, then refused | Yes | The phone's own list was run on the real API with made-up people. It offered the one who follows the organiser. It left out a stranger, someone the organiser follows who does not follow back, and someone who blocked the organiser. The person offered was taken, both in a new plan and in one already made. A refusal shows on the sheet, also after the people-limit sheet. |
| M8, Tilly's picks promised | Yes | No switch on New plan, and the plan is sent with picks off, as the web does. The pitch page shows the section only when there are picks, also for older plans. |
| M10, saving a crew promised | Yes | The words are gone from the Crews tab, "Who's coming" and the Crews page under Me. What they say now is true. |

The fix's 13 new tests were also run on the old code: 12 fail there. The other checks that a follower is still offered.

## Blockers

None.

## Majors

None new. **Still open from pwfix-chk-h:** with Tilly's live booking switched on, a request that never went out is shown as sent. No build switches it on today. This fix does not touch it.

## Minors

Files are under `apps/mobile/src/features/`.

1. `plan/screens/NewPlan.tsx:285`. Pick someone under "Recent people" with no crew, and the page still says "Just you for now". The person is in the plan once it is made. M7 named these words too. Fix: say "You and 1 other".
2. `seen/FindFriends.tsx:88`, and on the web `apps/web/app/(consumer)/seen/_components/SeenPages.tsx:233`. **Old, not from this fix.** "Start a plan or a crew: the people in it show up here to follow." Nobody can start a crew. The same kind of promise as M10. Fix: "Start a plan: the people in it show up here to follow."
3. `plan/data/people.ts:27`. A crew member who joined by link is still offered on "Add people", and the server refuses them. The sheet says why, but not who, and nobody else picked is added. The hand-over names this one. The phone cannot tell, because the API does not say who joined by link. Fix: the API sends it.
4. `plan/screens/NewPlan.tsx:91`. **Old, not from this fix.** The page takes the time once, when it opens. Left open past the suggested closing time (about 15 to 30 minutes at short notice), "Next: invite" is refused with "The deadline is already over." Fix: take the time again when the app comes back and on the tap.
5. `plan/README.md:18`. The New plan row still lists Tilly's picks. Fix: take the words out.

Not counted: "1 hour before" can still give a time that is too soon. That is the person's own choice, and the page says so.

## Tests

On the merged code. Only changed files and their neighbours; the full suite was not run.

| What | Result |
| --- | --- |
| Phone: plan, me, onboarding, night, party, alerts, plus, place, shell | `Test Files  76 passed (76)`, `Tests  1151 passed \| 2 skipped (1153)` |
| Phone: ask, thing, seen, settings, tonight | `Test Files  29 passed (29)`, `Tests  512 passed (512)` |
| API on a local database: phone plan, plans from an Ask, engine paths | `Test Files  3 passed (3)`, `Tests  44 passed (44)` |
| Phone rules on the real API (made for this check, not kept) | `Test Files  1 passed (1)`, `Tests  11 passed (11)` |
| Closing-time sweep, picked follower, refusal after the limit sheet (made for this check, not kept) | `Tests  3 passed (3)` |
| Type checks: phone, API, contracts | no errors |
| Lint: phone plan and me folders | no messages |
