# Review: pb7rev round 1 (Takes follow-ups, phone and web)

Reviewed: `oracle/pb7-takes` at `dfea672d727bd729712cb69ae216a89e93a18c3c` (head confirmed; it had not moved),
against its base `ae8eaeb5`: `git diff ae8eaeb...dfea672`, 12 files, +424 -40. Every changed source file was read in
full context (the containers, the shared hooks they call, and the API routes they hit: `PUT/DELETE
/takes/:id/reactions/:kind` answers the bare reaction summary, and `/me/seen` pages by offset, 20 items a page, Takes
and shared visits mixed, never the viewer's own Takes).
Reviewer: a fresh session that did not write this code.

Round: 1
Findings: 9
Blockers: 0
Majors: 2
1. [major] apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:189 (and :212, :226, :160; apps/mobile/src/features/takes/Feed.tsx:87, :106) Round 1 was not fully earned: the edge cases this change is about have no test. On web, all the new container logic is untested: More Takes merging without repeats and its error line, the one-call-per-Take reaction lock being released after a failed call, a failed delete leaving the card in place, and the place-name fill-in not bringing back a deleted card. On the phone, there is no test for a failed delete, a failed More Takes, or a page that repeats a Take already shown (the fake's page 1 never overlaps page 0). The builder lists "no component test, no browser DOM" as a minor, but that does not stop tests: `withReactions` already shows the pattern. Fix: move the merge (`loadMore`'s dedupe), the reaction lock and the name fill-in into plain functions in `_lib/feed.ts` and test them under node; on the phone, add tests where the fake fails `DELETE /takes/:id` and `GET /me/seen?page=1`, and where page 1 repeats a page-0 item.
2. [major] apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:100 and apps/mobile/src/features/takes/Feed.tsx:137 More Takes is missing when it is needed most. `/me/seen` mixes Takes and shared visits, 20 to a page. If page 0 holds no Takes but `nextPage` is set (friends who mostly share visits), both apps show "No Takes from friends yet" and no More Takes button, though friends do have older Takes: a wrong result. When a later page holds only visits, tapping More Takes spins and adds nothing. The empty state predates this change, but the new paging is what should cover it. Fix: when a page brings no new Takes and `nextPage` is set, fetch the next page straight away (with a cap, say 3 pages a tap). Show More Takes under the empty state too while `nextPage` is set. Test both.
3. [minor] apps/mobile/src/features/takes/Feed.tsx:95 `loadMore` writes through `friends.setData` and skips `useLoad`'s generation guard. Suppose a focus refetch of page 0 lands while page N is still loading: page N is then added to the fresh page 0, the pages between are skipped, and `nextPage` jumps ahead. And when the key changed (`d` is null after an account change), `if (!d) return page` makes one later page the whole feed. Fix: note the `friends.data` identity (or a counter that a reload bumps) when the call starts, and drop the answer if it changed or `d` is null.
4. [minor] apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:212 (chips at :123) While a Take's reaction call is out, more taps on its chips are dropped without a sign. Tap Yummy, then Helpful at once, and Helpful never happens. The chips do not look busy. Fix: mark that Take's chips busy or disabled while its call runs, or remember the last tap and send it after the first answer.
5. [minor] apps/mobile/src/features/takes/Feed.tsx:116 (Notice at :157) When a delete fails, `finally` closes the confirm sheet, and the error shows in the Notice under the whole list. With more than a few Takes that is off screen, so the person sees only that the card is still there. Fix: keep the sheet open on failure and show the error inside it, as the web menu does. Close it only on success.
6. [minor] apps/mobile/src/features/takes/Composer.tsx:366 `undo` never clears `error`. After a failed Undo and then a working one, the old "couldn't delete" line stays under the restored form (`error && !posted`). Fix: call `setError(null)` when `undo` starts, as the web composer does at Composer.tsx:166.
7. [minor] apps/web/app/(consumer)/takes/_components/Composer.tsx:172 The posted view now shows `We couldn't undo it: ${e.message}`. Here `e.message` is the server's own message, or `HTTP <status>` when the body is not JSON (compose.ts:171). That breaks the plain-error rule which the feed now follows. The text predates this change, but the change moved it into the new posted view. Fix: map the call's status to fixed plain sentences, as TakesFeed does.
8. [minor] apps/mobile/src/features/takes/Feed.tsx:129 The feed's error line is not cleared when the tab changes, so a More Takes or delete error from one tab still shows on the other. The web feed clears it (TakesFeed.tsx `onSeg`). Fix: add `setError(null)` to the segment `onChange`.
9. [minor] STATUS.md:3 Kit paperwork is missing (this alone is a minor): no builder brief, no definition of done with a test named per edge case, no `.handover`. The STATUS entry does cover the test and check runs (typecheck and lint on both apps, web 1,621 + 48 Takes + 11 Seen, mobile 1,657) and a self-check with known limits. Fix: next time, add a definition of done that names a test per edge case.

Tests: fail
Verdict: fix needed

About `Tests: fail`: no targeted test gave a result at dfea672, so none passed. This is not a failure caused by the
change. The one run that got a gate slot stopped before any test ran: in a fresh checkout, `@tonightly/ui-web` has no
`dist/` until the workspace packages are built. The build and the mobile run then waited about 45 minutes for a slot
and never got one. Two orphaned processes hold both gate locks (`sleep 9871176789`, PID 1176849, and `sleep
9871846763`, PID 1846801, parent PID 1, held for 2 h and 44 min when checked). They are not this session's, so they
were left alone. The commands and their output lines are in `.handover/pb7rev-rev1.md`. Round 2 should run the same
targeted set once the gate is free.

## Look for 5, point by point

- Deleting your own Take: checked. Phone and web delete the right Take, by id, only after a second tap. The web card is keyed by Take id, so the confirm state cannot pass to another card. The phone keeps one sheet with the Take in state. The list is right afterwards (filtered by id; the Yours tab shows no count; your own Takes never appear in Friends, because `/me/seen` leaves out the viewer). A failed delete is recoverable on both. Findings 5 and 1.
- More Takes: checked. Offset paging with dedupe by id: no repeats. A Take deleted between pages can be skipped, because offset paging is like that (no finding beyond 3). Double taps are blocked by `disabled` while busy. Errors show a plain line. At the end of the list the button goes. Races: findings 3 and 2. On web, a retry racing a page is safe, since the merge checks the base still exists.
- Reactions on web: checked. Friends-only kinds show only when already yours, and the server still enforces the mutual follow. The lock is released in `finally`. There is no optimistic state to roll back, because the API's answer is swapped in. Answers go only to their own Take (`withReactions` by id, tested). Finding 4.
- After posting: checked. No double post (a ref guards both apps, and the Post button is gone once posted). Undo brings back a usable form on both. On the phone, `editable`, `pointerEvents` and `aria-hidden` all follow `posted`, so they are released after Undo, and a failed post never sets them (tested). Findings 6 and 7.
- Web Yours place-name fill-in: checked. A late answer only maps over the rows there now, so it never brings back a deleted card or overwrites a newer load with anything but the same name. A failed lookup leaves the name blank. No finding (untested: finding 1).
- Privacy: checked. The menu shows only on `take.mine`. Friends rows come from `/me/seen`, which already applies each author's audience setting under row-level security. Nothing new shows a friends-only or private Take or its author. The test fake's new data is made up. No finding.
- Error lines: checked. The new feed lines are fixed plain sentences. The phone uses `sayError`. Finding 7, on the web composer's Undo line.
