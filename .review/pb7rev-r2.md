# Review: pb7rev round 2 (Takes follow-ups, fix1)

Reviewed: `oracle/pb7-takes` at `5a30e3e4`, fix diff only: `git diff dfea672d 5a30e3e4` (7 files, +362 -47). Every
changed file was read in full at 5a30e3e4, plus the hooks the phone feed leans on (`useLoad`, `sayError`,
`messageFor`). Reviewer: a fresh session that wrote no part of pb7-takes or fix1.

DRAFT: tests are still running. Verdict and test lines follow.

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:198 and apps/mobile/src/features/takes/Feed.tsx:119 More Takes now replaces the whole friends list with a merge built from the list as it was at the tap (`v` on web, `have` on the phone). Round 1 merged into the list as it is when the answer lands. So a reaction made while More Takes is loading is undone on screen when the pages land: tap Yummy on a card, its count and chip go on, then More Takes lands and puts them back off. The server has the reaction, so the next tap sends "on" again and the count looks wrong until a reload. A tap now reads up to 3 pages, so the window is longer than before. fix1 lists this as a known limit, but it is new in fix1 on web and phone. Fix: have the read return only the new rows and `next`, and add them to the current list in the setter, filtered by id (as round 1 did).
2. [minor] apps/mobile/src/features/takes/Feed.tsx:117 Round 1's minor 3 is now worse. The answer to More Takes still skips `useLoad`'s generation guard, and it now replaces the whole list instead of adding one page. If a focus refetch lands while More Takes is out, the fresh page 0 is thrown away for the old list. If the signed-in account changes meanwhile, `useLoad` clears the list, and the late answer then puts the old account's whole friends feed (pages 0 to N) on screen under the new account, not just one page as before. It stays until the next load. Fix: note `friends.data` (or a counter that each load bumps) when the tap starts, and drop the answer if it changed or the list is now empty; with finding 1's fix, add only the new items to the current list.
3. [low] apps/mobile/src/features/takes/__tests__/pb7takes.test.tsx:158 (and :172) The failed More Takes and failed delete tests check the error with `/went wrong|try again|couldn/i`. That also matches the fake's raw server text "Something went wrong.", so they would pass if the phone showed the server's message instead of a plain sentence. Today `messageFor` gives "That didn't work on our side. Try again in a moment." for a 500, so the result is right. Fix: assert that exact sentence.

## Round 1 majors

- Major 1 (untested edge cases): see below once tests ran.
- Major 2 (an empty friends page hides More Takes): see below once tests ran.
