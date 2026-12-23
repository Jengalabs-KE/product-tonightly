Round: 1
Findings: 8
Blockers: 0
Majors: 0

1. [minor] apps/web/src/consumer/plan/Pitches.tsx:127 The note says "You're in ... you stay in" to people who are not in. It looks at the pick, not at the person's answer. Seen in the browser with the real server: (a) most people 1, a friend joins and picks: the server keeps them as "invited", the seats card says "You're first in line", the note says "You're in."; (b) pick a place, then tap Maybe at the top: the note still says "You're in." The pick itself is saved right. Smallest fix: say "You're in." and "you stay in" only when `plan.myState === "in"`.
2. [minor] apps/web/src/consumer/plan/_tests/__snapshots__/views.test.tsx.snap Does not merge cleanly with today's origin/main (098a9d0b7 and later): a conflict in this one file. How to resolve: take main's copy of the file, then run `vitest run -u src/consumer/plan/_tests/views.test.tsx` in apps/web. Tried: exactly 4 snapshots are rewritten and all pass.
3. [minor] apps/web/src/consumer/plan/Pitches.tsx:71 An old error stays up after a later pick is saved. Input: tap place A, tap place B at once, A fails, B saves. B is marked, and "That didn't work on our side" is still shown. Smallest fix: `setError(null)` when the latest tap succeeds.
4. [low] apps/web/src/consumer/plan/Pitches.tsx:128 If the picked place is taken down, the note still says "Tap your pick again to take it back", but that place has no button. Picking another place works.
5. [low] apps/web/src/consumer/plan/_tests/simple-pick.test.tsx:89 The one-place test also passes on the old code: the page starts in swipe view, whose buttons the test does not look for. It proves nothing about the change. Fix: start in list view.
6. [low, was there before] apps/web/src/consumer/plan/Pitches.tsx:225 The full vote still offers In, Maybe and Pass on a "pick a time" plan (9 choices drawn), and `castLoopVote` refuses every one. The same holds while "join and pitch" runs, by reading `requireVoteOpen`. The order keeps the full vote unchanged, so this is for another job.
7. [low, was there before] tests/journey/support/steps.ts:11 `createAccount` does not work on main: it waits for a box the signed-out plans page no longer has. Confirmed: F6 stops there after 40 s. So F6 is red on a clean checkout until this one line is changed to `page.getByRole("link", { name: "Create account" }).filter({ visible: true }).first().click()`.
8. [low] apps/web/src/consumer/plan/Pitches.tsx:192 Stray spacing: `TRUST_WORD ={`. The change made it; lint does not mind.

## The order, point by point
- One clear choice per place, chosen one marked: done. "I'm in", then "Picked" with a tick. Looked at by eye at phone width and at 1280.
- Same words as guests: done. Button text and spoken names match `SimpleOptions` in the guest page. "This one works for me" is nowhere in the code, as the job says.
- Change in one tap, take back: done. Input: three fast taps in the browser leave one vote on the server, the last one. A failed take-back puts the mark back.
- Nothing the server refuses for its kind: done for Simply decide. The server still answers 409 to Maybe and Pass, and the page no longer offers them. See 6 for the full vote.
- Keyboard and screen reader, group named: done. Enter changes the pick and Space takes it back; focus stays; pressed state; group "Which works for you?". No real screen reader was used.
- Full vote unchanged: done. Three choices and the swipe switch are still drawn, and "pass" is still sent. The 4 changed snapshots use a Simply decide plan; no full-vote test was edited.
- Phone checked and reported: true, by reading. `Vote.tsx` never looks at the mode.
- F6 journey case passes: true with the one-line change in 7, as the job's hand-over says. Not true on a clean checkout.

## Tests run
- Job's branch, plan folder and two tests beside it, with 10 cases of my own: 18 files, 521 tests passed.
- The job's new test on the old code: 3 of 4 fail, as they should (see 5 for the fourth).
- Merged with main: 3 files, 303 tests passed, 4 snapshots updated. The merged web app builds.
- Type check and lint, web and tests, job's branch: 9 of 9 tasks.
- Browser, merged with main, with the one-line change in 7: F6 passed; 6 of 6 group journeys passed (full vote and Simply decide, groups of 1, 3 and 12); my own 2 cases passed. The other fault cases were not run.

Tests: pass
Verdict: minors only
