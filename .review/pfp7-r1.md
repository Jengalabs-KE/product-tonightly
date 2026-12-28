# pfp7, review round 1: premium feel for Me, Seen, Takes, Activity, Settings and Plus on the phone

Reviewed commit: a1cdab5c1 (started from 27ffd33b4), alone and in a private join with today's main (c894e238b) and the blocking branch (944551a24). The join was not pushed.

Blockers: 0

Majors: 2

Minors: 9

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test on the join, with made-up people; none is committed. The repository is public, so triggers are in general words. Line numbers are those of the reviewed commit; paths are under `apps/mobile/src/features/` unless they start elsewhere.

## Majors

1. **[major] A choice that protects a person can look saved when it is not.** `settings/Privacy.tsx:56-60, 65, 87`; `settings/Account.tsx:79-80, 95`; `me/People.tsx:56-64`; `settings/ConsentsPage.tsx:97-110`. The cause is `me/data/sends.ts`: what is on its way lives in the page, and goes with it.
   - Trigger: a choice under "Who sees what", the under-18 switch, an unfollow, or a consent turned off, on a slow or failing connection.
   - **Refused after the page was left: told nowhere.** Tried. The hand-over lists this as a known limit. For a reaction or a read mark it is harmless. Here it is not: the person saw the choice taken, left, and goes on sharing what they closed. An unfollow counts too, because "Friends" means both follow each other.
   - **While it is on its way, nothing says so.** Tried. "Who sees what" is silent for the first 3 seconds, and its line says "Hidden: people find you only by a plan link." as a fact. The under-18 switch and the profile's follow button never say it, however long it takes. The calls have no time limit of their own. Only the consents page says "Saving…" at once, which is right.
   - **Opened again while a choice is on its way**, "Who sees what" reads the old answer and keeps it after the server took the new one. Tried: it went on showing the narrower choice when the wider one was saved. Rare, same cause.
   - Before this work the choice moved only when the server had it, so none of this could look saved.
   - Smallest fix: keep these few sends in one store outside the pages, which goes with the person (as `plan/data/told.ts` does for plan answers). The pages draw "Saving…" beside the choice from the first moment and read what is on its way from the store. A refusal is kept until it is read, and any page shows it. Say "Hidden" only when it is saved. The rest (reactions, votes, saves, read marks) can stay as it is.

2. **[major] A profile the server no longer gives stays on screen.** `me/People.tsx:93`, with `me/data/load.ts:87-92`.
   - Trigger: a profile seen before in this session, opened again after that person blocked the reader, hid themselves or deleted their account. The API answers "not found" in all three cases (`public.public_profiles`).
   - What happens: name, username, about and favourite food are drawn from memory and stay for as long as the page is open, with no word that anything is wrong. Tried. A first visit rightly says that there is no such person. The copy in memory is thrown away, but not the one on screen, and the page now shows an error only when it has nothing to draw. Main shows the error.
   - Their Takes do go: that list comes back empty.
   - Smallest fix, FIXTRY: in `load.ts`, on a 403 or 404 also empty what is on screen (`setHeld` to `data: null` for the same key). Every page then shows its own error line. Add a test for it.

## Minors

3. **[minor] The line about a failed turn-off is hidden when there is no connection.** `settings/Privacy.tsx:121-124, 152, 175` (Permissions). After a failed turn-off the page reads the consents again. When that fails too, the whole page becomes "We can't reach Plansy", and "We couldn't confirm that was saved" is not on it. Tried. It does not look saved, but the person is not told about their choice. Main kept the row and said why. Smallest fix: draw the line outside the loading and error branches, as the consents page does.

4. **[minor] Two consents turned off one after the other: the second one's success wipes the first one's refusal.** `settings/ConsentsPage.tsx:96, 108-109`. Tried. The first switch does go back to on, but the reason is gone. Smallest fix: one line per consent, or keep an error until it is read.

5. **[minor] A refresh while the next page loads can leave a gap in a list.** `activity/index.tsx:110`; `me/Profile.tsx:188`; `takes/PlaceTakes.tsx:49`. When new rows came in at the top, the late page is put under the newer list although it starts further down, so the rows in between are missing until the next refresh. Tried on Activity. BASE6 No row is repeated. The other way round, a page that was just added goes again, and the list does not load it by itself a second time (`me/data/pages.ts:56`), only by "Show more". Smallest fix: add the page only when the list still ends where that page starts, and otherwise drop it and forget that it was tried.

6. **[minor] After a block, the lists underneath still draw that person's rows until they are read again.** `me/data/client.ts:20-23` empties the memory, not the pages that are open under this one. Tried on the join. On the way back the rows are there for a moment. If that read fails they stay, under "We couldn't refresh this" (BASE8). The same goes for a deleted Take. Smallest fix: give the memory a number that goes up when it is emptied, and let `useLoad` drop what it holds when the number changed.

7. **[minor] An unfollow empties the memory at the tap, not when it is saved, and not the tapped cards.** `me/People.tsx:65-68`. Tried: a feed read while the unfollow is on its way is kept after it, and a card that was tapped earlier is drawn again on its page until the server says no. The hand-over says that all of it goes. Smallest fix: call both `forgetLoads` and `forgetTapped` in `ok` as well.

8. **[minor] The line for a refused tap can be far off screen.** `seen/Feed.tsx:121`; `takes/Feed.tsx:236`; `takes/PlaceTakes.tsx:85`; `me/Profile.tsx:320` (at the end of the list); `activity/index.tsx:222` (at its top). In a long list a reaction, a removal or a read mark just goes back, with no reason in sight. By reading. Smallest fix: the bottom of the screen, as this work already does on Notifications and "Who sees what".

9. **[minor] Four pages say nothing when a refresh fails.** `me/People.tsx:93, 112` (profile and their Takes), `:176` (Followers, Following), `:206` (Crews), and `plus/index.tsx:182`. They keep the old rows, which is right, but without the "We couldn't refresh this" line that the other lists show and the hand-over promises. By reading. Smallest fix: add the same line.

10. **[minor, tests] Some promises have no test.** TESTGAP

11. **[minor, by listening only] Activity is no longer a list for a screen reader.** `activity/index.tsx:188`. The stored picture lost "list" and "list item" and gained two headings. The hand-over says so. The headings do carry the two groups. Fine to land; listen to it on a phone.

## The six points

| Point | Result |
| --- | --- |
| 1. Change first, then send | Holds while the page is open: refused, two taps in a row and two at once all end on what the server has, and the newest tap wins. A consent turned off says "Saving…" and goes back when refused. A consent is never shown as given early. Not good enough for protecting choices: finding 1. Also 3, 4 and 8. |
| 2. What is kept in memory | Sign-out, a new account and the under-18 answer: gone, and each key carries the account (`shell/__tests__/onePersonStores.test.ts` lists the new stores). A Take that is gone or refused shows its error, not the old copy (tried). Not good enough: findings 2, 6 and 7. |
| 3. Lists | No repeated row. The empty states are kept. A return reads as far as before, up to 20 pages. Back from a pushed page pops, and goes to Me when opened by a link. Gap: finding 5. |
| 4. Swipes | A saved row needs a second tap on Remove; a full swipe does not remove. The row still has its Remove button. Mark as read also happens on opening the row and with "Mark all read". Both swipe actions are given to a screen reader on the row itself. Reduced Motion: the star only fades, the switch moves at once; swipe and shared pictures follow the kit. By reading. |
| 5. Older tests and stored pictures | None weakened. Every changed older file has as many checks as before or more, and nothing is skipped. The two Me tests that changed now go through the pushed page and also check the address. The Activity test checks the order of the rows, which is as strict. The pictures changed only by the lists' own names, the swipe action, the headings and the press fill. SAMPLE |
| 6. The join | Green: see Tests. |

## The join with the blocking branch

It joins with one conflict in code, one leftover line, and one conflict in a document. The two lines in the hand-over are right and are enough for the code.

1. `takes/TakeView.tsx`, before the loading line. Keep both, in this order:

       if (blockedOn === takeId) return <Screen testID="take-blocked"><PageHeader title="Take" /><Notice tone="success">{BLOCKED_WORDS}</Notice></Screen>;
       if (take.loading) return <TakeComing takeId={takeId} />;

2. `me/People.tsx`, in `UserProfile`: delete `const [busy, setBusy] = useState(false);`.
3. `docs/OPEN-ITEMS.md`: the blocking branch and today's main both add rows at the end. Keep both. This is between those two, not from this work.

Both ways to block, from a profile and from a Take, go through `useB17`, so the memory is emptied each time. The blocked Take's page and profile show the "Blocked" words and nothing of the person's Takes. What is left is finding 6 for the one who blocks, and finding 2 for the one who is blocked. Finding 2 weighs more once blocking is live, so fix it before the two are on main together.

