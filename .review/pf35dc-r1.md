Round: 1
Findings: 8
Blockers: 0
Majors: 0

DRAFT: the browser run is still to come (the server is kept quiet). The verdict below is not final.

1. [minor] apps/web/src/consumer/plan/Pitches.tsx:127 The note says "You're in ... you stay in" to people who are not in. It looks at the pick, not at the person's answer. Input: a Simply decide plan, a saved pick, and `myState` "invited" (waiting in line on a full plan) or "maybe" (tapped Maybe after picking). Both print "You're in." The pick itself is right, and the seats card above shows the place in line. Smallest fix: say "You're in." and "you stay in" only when `plan.myState === "in"`.
2. [minor] apps/web/src/consumer/plan/_tests/__snapshots__/views.test.tsx.snap Does not merge cleanly with origin/main 098a9d0b7: a conflict in this one file. How to resolve: take main's copy of the file, then run `vitest run -u src/consumer/plan/_tests/views.test.tsx` in apps/web. Tried: exactly 4 snapshots are rewritten and all pass.
3. [minor] apps/web/src/consumer/plan/Pitches.tsx:71 An old error stays up after a later pick is saved. Input: tap place A, tap place B at once, A fails, B saves. B is marked, and "That didn't work on our side" is still shown. Smallest fix: `setError(null)` when the latest tap succeeds.
4. [low] apps/web/src/consumer/plan/Pitches.tsx:128 If the picked place is taken down, the note still says "Tap your pick again to take it back", but that place has no button. Picking another place works.
5. [low] apps/web/src/consumer/plan/_tests/simple-pick.test.tsx:89 The one-place test also passes on the old code: the page starts in swipe view, whose buttons the test does not look for. It proves nothing about the change. Fix: start in list view.
6. [low, was there before] apps/web/src/consumer/plan/Pitches.tsx:225 The full vote still offers In, Maybe and Pass on a "pick a time" plan (9 choices drawn), and `castLoopVote` refuses every one. The same holds while "join and pitch" runs, by reading `requireVoteOpen`. The order keeps the full vote unchanged, so this is for another job.
7. [low, was there before] tests/journey/support/steps.ts:11 By the job's hand-over `createAccount` no longer works on main, so F6 cannot pass on a clean checkout. main has not changed this file since. To be confirmed in the browser run.
8. [low] apps/web/src/consumer/plan/Pitches.tsx:192 Stray spacing: `TRUST_WORD ={`. The change made it; lint does not mind.

## The order, point by point
- One clear choice per place, chosen one marked: done. "I'm in", then "Picked" with a tick.
- Same words as guests: done. Button text and spoken names match `SimpleOptions` in the guest page. "This one works for me" is nowhere in the code, as the job says.
- Change in one tap, take back: done. Input: three fast taps go out one at a time, the last one wins; a failed take-back puts the mark back.
- Nothing the server refuses for its kind: done for Simply decide, by test and by reading `castLoopVote` and `clearVote`. See 6 for the full vote.
- Keyboard and screen reader, group named: real buttons, pressed state, group "Which works for you?", focus stays after a tap. No real screen reader was used.
- Full vote unchanged: done. Three choices and the swipe switch are still drawn, and "pass" is still sent. The 4 changed snapshots use a Simply decide plan.
- Phone checked and reported: true, by reading. `Vote.tsx` never looks at the mode.
- F6 journey case passes: NOT YET CHECKED by me.

## Tests run
- Job's branch, plan folder and two tests beside it, with 10 cases of my own: 18 files, 521 tests passed.
- The job's new test on the old code: 3 of 4 fail, as they should (see 5 for the fourth).
- Merged with main: 3 files, 303 tests passed, 4 snapshots updated.
- Type check and lint, web and tests, job's branch: 9 of 9 tasks.

Tests: pending (browser run)
Verdict: pending (browser run)
