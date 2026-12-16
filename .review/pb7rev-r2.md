# Review: pb7rev round 2 (Takes follow-ups, fix1)

Reviewed: `oracle/pb7-takes` at `5a30e3e4`, fix diff only: `git diff dfea672d 5a30e3e4` (7 files, +362 -47). Every
changed file was read in full at 5a30e3e4, plus the hooks the phone feed leans on (`useLoad`, `sayError`,
`messageFor`). Reviewer: a fresh session that wrote no part of pb7-takes or fix1.

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:198 and apps/mobile/src/features/takes/Feed.tsx:119 More Takes now replaces the whole friends list with a merge built from the list as it was at the tap (`v` on web, `have` on the phone). Round 1 merged into the list as it is when the answer lands. So a reaction made while More Takes is loading is undone on screen when the pages land: tap Yummy on a card, its count and chip go on, then More Takes lands and puts them back off. The server has the reaction, so the next tap sends "on" again and the count looks wrong until a reload. A tap now reads up to 3 pages, so the window is longer than before. fix1 lists this as a known limit, but it is new in fix1, on web and phone. Fix: have the read return only the new rows and `next`, and add them to the current list in the setter, filtered by id (as round 1 did).
2. [minor] apps/mobile/src/features/takes/Feed.tsx:117 Round 1's minor 3 is now worse. The answer to More Takes still skips `useLoad`'s generation guard, and it now replaces the whole list instead of adding one page. If a focus refetch lands while More Takes is out, the fresh page 0 is thrown away for the old list. If the signed-in account changes meanwhile, `useLoad` clears the list, and the late answer then puts the old account's whole friends feed (pages 0 to N) on screen under the new account, not just one page as before. It stays until the next load. Fix: note `friends.data` (or a counter that each load bumps) when the tap starts, and drop the answer if it changed or the list is now empty; with finding 1's fix, add only the new items to the current list.
3. [low] apps/mobile/src/features/takes/__tests__/pb7takes.test.tsx:158 (and :172) The failed More Takes and failed delete tests check the error with `/went wrong|try again|couldn/i`. That also matches the fake's raw server text "Something went wrong.", so they would pass if the phone showed the server's message instead of a plain sentence. Today `messageFor` gives "That didn't work on our side. Try again in a moment." for a 500, so the result is right. Fix: assert that exact sentence.
Tests: pass
Verdict: minors only

## Round 1 majors

**Major 1 (untested edge cases): fixed.**
- Web: the container logic now runs through plain functions in `_lib/feed.ts`, and `TakesFeed.tsx` calls them (read at
  5a30e3e4: `readFriendsPages` for the first load, `moreFriends` in `loadMore`, `idLock` in `react`, `deleteThenDrop`
  in `remove`, `withName` in the name fill-in). Tests in `feed.test.tsx`: "adds no Take already shown", "a page that
  only repeats Takes reads on", "a failed More Takes gives the plain error line and keeps the rows", "the reaction
  lock … is released after a failed call", "a failed delete leaves the card in place", "a late place name fills in the
  card that is there, and does not bring back a deleted one".
- Phone (`pb7takes.test.tsx`): "a failed delete leaves the card in place and shows the error" (fake answers 500 to
  `DELETE /takes/:id`, the Take stays on the server and on screen), "a failed More Takes shows the error and keeps
  page 0" (500 on `GET /me/seen?page=1`), "a page 1 that repeats a page-0 Take shows it once".
- These three phone tests also pass on the pre-fix code: the behaviour was already right, it was only untested. That is
  what round 1 asked for. See finding 3 on how loosely they check the error line.

**Major 2 (an empty friends page hides More Takes): fixed, web and phone.**
- Both apps read on past pages with no new Takes, up to 3 pages a load or tap, and show More Takes under the empty
  state while a next page is set.
- Web tests: "page 0 with no Takes and a next page reads on to the first Takes", "stops at 3 pages a go and next ends
  at the last page read", "stops when the pages run out", "a tap on More Takes whose next page holds only visits reads
  on and adds the later Takes", "the empty state shows More Takes while a next page is set, and not when it is not".
- Phone tests: "page 0 with only visits and a next page loads on to the Takes", "after the cap with only visits, More
  Takes shows under the empty state and reads on", "a tap on More Takes whose next page holds only visits reads on to
  the later Takes".
- Re-run case: I put the pre-fix `Feed.tsx` and `TakesFeed.tsx` (from dfea672d) back in a scratch checkout and ran the
  new tests. The three phone major-2 tests fail ("Unable to find an element by: [data-testid="takes-card-…0001"]"), and
  the web empty-state test fails ("expected '… No Takes from friends yet …' to contain 'More Takes'"). With the fixed
  files restored, all pass. So the tests catch the bug.

## Tests

Run on a detached checkout of `oracle/pb7-takes` at `5a30e3e4`, private TMPDIR, each under `timeout 900`. None hung.
`pnpm install --frozen-lockfile`, then the web and phone workspace packages built with `pnpm -r --filter
"@tonightly/web^..." --filter "@tonightly/mobile^..." run build` (round 1's "no dist" stop; `turbo run build` gave
"Exec format error" in this container, so pnpm ran the builds directly).

- web Takes (`vitest run --config "app/(consumer)/takes/vitest.config.ts"`): pass. "Test Files 3 passed (3) / Tests 61 passed (61)"
- web Seen (`vitest run --config "app/(consumer)/seen/vitest.config.ts"`): pass. "Test Files 1 passed (1) / Tests 11 passed (11)"
- mobile (`vitest run src/features/takes/__tests__ src/features/me/__tests__/seen.test.tsx`): pass. "Test Files 5 passed (5) / Tests 53 passed (53)"
- typecheck web (`tsc --noEmit`): pass, exit 0
- typecheck mobile (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, exit 0
- kit tests: not run. They are not in this brief's test list, and this repo has no `orchestrator/tests/run-all.sh`, so
  os-core was not attached.
