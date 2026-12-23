# pf35trim-p1

Status: finished

Model: Sonnet 5.6, effort medium.

## Result
The first screen of `/plans/[id]` on the web is 295.5 KB (limit 300, target 299.0). On the merged tree before the change it was 300.4 KB. Nothing was removed from the page: some parts now load just after it.

## What changed
- `origin/main` merged in a commit of its own. The known snapshot conflict: main's copy, then `vitest run -u`; 4 snapshots rewritten.
- New `plan/later.tsx`: fetches a part once the page is up, and tries again on the next redraw if the fetch fails.
- Loaded this way: the "I decide" page (`IDecideHome`, with its send sheet), the "Pitch a spot" sheet (`PitchSearch.tsx`), the swipe view (`SwipeView.tsx`), the leave / call-off sheet (`LeaveSheet.tsx`).
- An "I decide" plan shows "Loading the plan" until its part arrives. The fetch starts while the plan is being read.
- Review finding 1: "You're in" and "you stay in" show only when the person's answer is "in". Test added.
- Review finding 3: an old error is cleared when a later pick is saved. Test added.
- Tests: `views.tsx` fetches the later parts before drawing; new `later.test.tsx`. No snapshot changed after the merge.

## Checks
- Plan tests (`src/consumer/plan`): 16 files, 519 passed. After that run `later.test.tsx` was added; it passed with `kit-only.test.ts` (2 files, 93 passed).
- Web typecheck and lint: passed, after the last edit.
- First-screen check, before (merged tree): `/plans/[id]` 300.4 KB. Some others: `/` 239.9, `/activity` 293.6, `/ask` 263.0, `/plans/new` 287.3, booking 240.1, square-up 239.6, `/plans/ask` 238.8.
- First-screen check, after: 61 screens measured, 0 over 300.0 KB; biggest is `/me` at 297.7 KB. `/plans/[id]` 295.5 KB (same measuring code, run on the check's build).
- Not done: no browser walk. The later loading was not tried by tapping in a real browser.

## Found, not done (outside this part's files)
The plan page still downloads the schema library (zod, a 32 KB file) on its first screen. Likely cause: small text helpers such as `comingText` sit in the same module as schemas (`packages/contracts/src/coming.ts`; `plans.ts` may do the same). The booking page does without it and is 240 KB. Moving the helpers into modules without zod, as `api-error.ts` does, could free about 30 KB or more. Not tried.
`/me` is at 297.7 KB, so it is the next page near the limit.

## Orchestrator notes
Order 39 (no new heavy commands until "go on") arrived after the last check had finished. Nothing was started after it.

## Founder said
