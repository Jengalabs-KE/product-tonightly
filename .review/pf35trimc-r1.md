Round: 1
Findings: 4
Blockers: 0
Majors: 0

1. [minor] apps/web/src/consumer/plan/PlanHome.tsx:12 Does not merge cleanly with today's origin/main (d826d8c9c): one conflict, in the import lines of this file. Main put the bill note in `LeaveBillNoteLazy`; this branch moved the leave sheet, note included, to `LeaveSheet.tsx`. How to resolve: keep this branch's four lines (`./kit` without `Sheet`, `./later`, the `IDecideInitial` type, `./Pitches` with `preloadPitchParts`) and drop main's four. Change nothing else: `IDecideHome.tsx` merges by itself and still uses `LeaveBillNoteLazy`. Tried: every number under "Tests run" marked "merged" is with exactly this.
2. [minor] apps/web/src/consumer/plan/later.tsx:16 When a part's code never arrives, nobody is told. Input, in a browser on the real build, with those files refused every time: "Leave this plan" tapped three times does nothing; "Swipe" leaves an empty space; an "I decide" plan stays on "Loading the plan" (28 s watched). No error is shown. Before this change the code came with the page, so these could not fail. It is rare: one failed download recovers by itself (see below). The likeliest real case, not tried: a page kept open over a new release, then a first tap on "Swipe". Smallest fix: when the fetch fails and the part is wanted, draw a short notice such as "This part didn't load. Reload the page."
3. [low] apps/web/src/consumer/plan/Pitches.tsx:22 The swipe view is fetched only at the tap on "Swipe", and nothing is drawn meanwhile. With 2.5 s added to the download, the space stayed empty for about 3 s. The other parts are fetched as soon as the page is up. Smallest fix: call `SwipeView.preload()` once the page is up, or pass `later` a loading line.
4. [low] apps/web/src/consumer/plan/Pitches.tsx:180 Stray spacing `TRUST_WORD ={`, finding 8 of the earlier review, is still there. The order did not ask for it.

## The order, point by point
- `origin/main` merged in a commit of its own, exactly 4 snapshots rewritten: done (0e3b27d19, 4 lines). Main has moved since; see 1.
- `/plans/[id]` at 299.0 KB or less: done. I measured 295.1 KB, merged with today's main (the job says 295.5 on its own tree).
- No other page over its limit: done. 61 screens measured, 0 over. The biggest is `/me` at 297.5 KB.
- Limit and check unchanged: done. No file in `apps/web/scripts` is touched.
- What a person sees and can do stays the same: done when the downloads work, and after one failed download. Not when a part never arrives; see 2.
- Earlier finding 1, "You're in" only for people who are in: done. Tried "maybe" and "invited" with a pick: no "You're in", no "you stay in". Someone who is in keeps the old words. Also seen in the browser for "in" and "maybe".
- Earlier finding 3, an old error goes away after a later pick is saved: done. The other way round is right too: first pick saves, second fails, then the first keeps the mark and the error shows until the next tap.
- A test for each, and they fail on the old code: true. Both new tests in `simple-pick.test.tsx` fail with the old `Pitches.tsx`; the other 4 pass there.
- No snapshot changed beyond the four: true. The trim commit changes none.
- The job says it did no browser walk: true, so I did one (below).

## Tried to break it
- Made-up API answers, phone width, real build. Leave, Pitch a spot and Swipe open on the first tap. After Escape the focus is back on "Leave this plan".
- Every later part refused once, then served: all open on the first tap, and the "I decide" page draws. So the retry works in the real build, not only in the job's test with a stand-in loader.
- "Leave this plan" tapped before its sheet has arrived: it opens when it arrives, takes the focus and gives it back.
- Three-place "Simply decide": pick one, then another; only the second is marked. Looked at by eye.
- No page errors in the healthy walks.

## Tests run
- Branch as it is: plan folder, 17 files, 523 tests passed.
- Merged: the same 17 files, 523 passed, no snapshot changed; my own 10 cases passed.
- Merged: web type check passed; lint of `plan` and `components` passed.
- Merged: first-screen check passed. I ran a copy with only its two port numbers changed, because another session held port 5188.
- Not run: the group journeys in `tests/journey`. The trim commit does not touch them, and the earlier review ran them. No real server or database was used in my walk.

Tests: pass
Verdict: minors only
