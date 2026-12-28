# pfp5-fix2: plan screens, fix round 2

Status: finished

Ran as: the model the brief names, effort medium. No helper sessions.

Branch: the one assigned to this session, started from the first fix round at 3aa19c043. origin/main (4db071e55) was already in it, so there was nothing to merge. `.review/pfp5-r2.md` is copied in from the check branch.

App files are under `apps/mobile/src/features/plan/`. New tests: `__tests__/pfp5fix2.test.tsx` (23).

## The major: a kept line says "wasn't saved" only when that is so

- **Newest try only.** Every try gets a number (`data/told.ts`), per account, plan and change. An older try that gives up late says nothing. A new try clears the line at the tap, for votes too.
- **The plan is asked first.** After a refusal or the limit the plan is read, and the line is told only if the plan does not hold the change. If it does, the page treats the change as done.
- **If that read fails:** "We couldn't check if your time answer was saved." with the reason. The next read that works takes the line away, or turns it into "wasn't saved".
- **Any later read** of the plan that shows the change also takes the line away.

### Every place that calls `ask` or `tell`

"Newest try" is always per account and plan. Every line is also cleared by tapping it away, by the person leaving the app, and by a read that shows the plan holds the change.

| Change | Where | Who may tell | Cleared when | What the plan is asked |
|---|---|---|---|---|
| Time answer (`time`) | `screens/PlanHome.tsx` | Newest try, counted from the tap | A new time answer; a late yes to the newest | Is my answer this one? For "Another time", also the same hours. If only the answers can't be read, nobody knows |
| Confirm this time (`confirm`) | `screens/PlanHome.tsx` | Newest try | A new try; a late yes | Is the agreed time this one? |
| Let in (`in:<person>`) | `screens/Members.tsx` | Newest try for that person | A new try for that person; a late yes | Is that person let in? |
| Undo (`undo:<pitch>`) | `screens/Pitch.tsx` | Newest try for that pitch | A new try for that pitch; a late yes | Is the pitch gone from the list? |
| Pitch (`pitch:<place>`) | `screens/Pitch.tsx` | Newest try for that place | A new try for that place | Is the place in the list, pitched by me? |
| Vote (`vote:<pitch>`) | `data/usePlan.ts` `vote` | Newest vote for that place | A new vote for that place | Is my vote for it this one (or none, if taken back)? |
| Vote made offline (`vote:<pitch>`) | `data/usePlan.ts` `flush` | Only if no newer vote for that place was made | As above | As above |

`tell` is called in three places, all in `data/usePlan.ts`: `ask`, `vote` and `flush`.

Votes are kept per place, not one for the whole plan. With one for all, a vote for a second place would have wiped an unread refusal about the first. The line now names the place: "Your vote for X wasn't saved."

A refusal that comes because the plan has just closed used to leave the page together with its block. It is now kept and shown.

## The minors

| Minor | Done |
|---|---|
| 1. Two people let in, one late yes | The reason is kept per change (`ui/reasons.ts`), on the people, pitch and plan pages |
| 2. Undo twice | The pitch is gone after the read, so it counts as done |
| 3. Same place pitched twice | It is in the list and mine, so nothing is said |
| 4. Notice written twice (server) | `approveMember` in `apps/api/src/modules/plans/routes.ts` writes "you're in" only if the person was not in yet. The answer is the same, so old phone builds go on working |
| 5 and 6. The line | It stands under the title, in the part that scrolls, with an x of 44 by 44. The whole line takes the tap, as before. The "vote is waiting" notice stays beside the buttons |
| 7. Shared reason | Said once, after all the lines that share it |
| 8. Digits | Counted as 0.64 (`apps/mobile/src/ui/index.tsx`), tested with the real spend tabs |
| 9. Left from round 1 | A new word stays in the search box; results are marked as busy; Reduce Motion has a test |

## Drawn at 320 by 568, text 2, 48 points kept

The real pages, in a desktop browser, with made-up people. 18 drawings: no line, one, two, and two with one shared reason, light and some dark.

| Page | Room to scroll in: no line | One line | Two lines | Button ends at |
|---|---|---|---|---|
| Plan | 369 | 369 | 369 | 508 |
| Vote | 375 | 375 | 375 | 508 |
| People | 369 | 369 | 369 | 508 |

The phone's own strip starts at 520, so every button is clear of it. The x measured 44 by 44 each time, and a tap near its edge cleared the line. The drawing tool was not committed.

## Tests run

| What | Count lines |
|---|---|
| Plan folder | Test Files 19 passed (19), Tests 318 passed, 2 skipped (320) |
| `onePersonStores`, app tests named in `.handover/pfp5.md`, `ui/__tests__` (shared tabs), `sheetRoom`, onboarding, night | Test Files 44 passed (44), Tests 797 passed (797) |
| Ask from any page | Test Files 1 passed (1), Tests 43 passed (43) |
| API: `plans.test.ts` | Test Files 1 passed (1), Tests 10 passed (10) |
| API: all plan contract tests and `guest-place` | Test Files 32 passed (32), Tests 623 passed (623) |
| API, counts of the third check (`.review/pfp5-r3.md`), not of this session | Plan contract tests: Test Files 16 passed (16), Tests 280 passed (280), and Test Files 15 passed (15), Tests 302 passed (302). All guest tests and the other plan and pitch tests: Test Files 26 passed (26), Tests 372 passed (372) |
| Type check: app, app's node config, API | no errors |
| Lint: plan folder, `ui`, the changed store test; API plans and its test | no errors |

The two skipped tests were skipped before. The full suite and GitHub Actions were not run.

## Done when

- **Each has a test that failed before and passes now:** yes, with one exception. On the old app code 21 of the 23 new plan tests fail, and so does the spend tabs test. The two that pass there are the Reduce Motion test, which was only missing, and the one where a later read confirms "wasn't saved", which the old code always said. The new server check fails on the old server code (2 notices, not 1).
- **Each of the five ways, with the page left and come back:** yes.
- **Round 1 tests as they were, and green:** yes, `pfp5fix1.test.tsx` was not touched.
- **Tests, type check and lint green:** yes, counts above.
- **Changes to test helpers:** `fakePlanApi.ts` can lose an answer after the server has done the work, and refuses a second Undo as the real server does. `onePersonStores.test.ts` gained four lines and lost none.

## Known limits

- With no answer at all from the server, the old state comes back after up to 30 seconds, not 15: the limit, then the wait for the read. A next time answer tapped before the limit goes at 15; one tapped during that read waits for it.
- A page opened again shows a kept line until its first read lands. If the change was saved in between, the line can stand for that moment.
- A line that comes while the page is scrolled down is above what is seen, as it now scrolls with the page.
- With text at 2 on a 320 wide phone, the plan page's title has almost no room beside "Closes in…", and the vote page's two buttons are cramped. Neither was changed here.
- The booking page still shows no kept line, as before.
- `scripts/db-start.sh` stopped at first in this session's container, as it tried to remove a network that did not exist. Making the network by hand first got past it. The script was not changed.

## What is left

- The last check, and the phone checks listed in the second review.
- `STATUS.md` was not edited. Suggested line: "Premium feel P5 (plan screens): fix round 2 done on its branch; waiting for the last check."
