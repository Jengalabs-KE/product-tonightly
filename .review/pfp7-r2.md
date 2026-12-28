# pfp7, review round 2 (the last): the repair of the privacy choices on the phone

Reviewed commit: 8fcd80c0f, against a1cdab5c1. It holds main 59f903ab8, which is still the newest main, so no other join was needed.

Blockers: 0

Majors: 0

Minors: 8

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test with made-up people; none is committed. The repository is public, so triggers are in general words. Paths are under `apps/mobile/src/features/` unless they start elsewhere.

Both majors of round 1 are closed. What is left needs two things to go wrong at once, or errs on the careful side. Finding 1 is one line and is worth taking along.

## Minors

1. **[minor] A withdrawal waits for another one that is on its way.** `settings/choices.ts:35-43`. All consents share one queue.
   - Trigger: two or more permissions turned off one after the other on a slow connection.
   - What happens: the second is not sent until the first is answered, up to 15 seconds for each one ahead of it. Until then the server still has the yes, and Tilly still reads it as a yes. Closed or signed out in that time, the second is never sent. The row honestly says "Saving…". On main, Permissions sends each one in its own tap. Tried.
   - Smallest fix, tried: `queue: type` in `withdraw`. Each consent is its own record, so they need no shared order.

2. **[minor] A server error is told as "That wasn't saved" when nobody can know.** `me/data/choices.ts:85`.
   - Trigger: a choice, and an error from something between the phone and the server, or an answer that was cut off, after the server saved it.
   - My judgement: for a narrower choice this is harmless, the person only tries again. For a wider one it is the wrong way round: the line says that the wider choice was not saved, while it is in force. The fresh read does put the page right, so only someone who left the page is misled. Tried.
   - Smallest fix, tried: say "That wasn't saved" only for an answer from 400 to 499, and "We couldn't confirm that was saved" for the rest. Four tests refuse with a 500 and expect the first wording; let them refuse with a 4xx.

3. **[minor] The line is not on Today, Explore, or the other pages with their own frame.** `apps/mobile/src/shell/Screen.tsx:108-113`.
   - Trigger: a choice refused after the person went on to one of these pages.
   - It is not lost: the next page that uses `Screen` shows it (tried from Today). Someone who stays on these pages and then closes the app is never told. Better than main, which never tells it. The hand-over names this limit, but Today and Explore are two of the five tabs.
   - Smallest fix: draw `Lost` on those two tabs as well.

4. **[minor] An older read can undo a saved "I'm under 18" on the phone.** `settings/Account.tsx:89`.
   - Trigger: a refusal, then a second try that is saved before the read that followed the refusal has come back.
   - What happens: the switch shows the old answer, and the phone uses it, until the account is read again. The server has the right one. Tried. The profile and the consents are safe from this.
   - Smallest fix, tried: use what was read only when the signed-in state has not changed since the read set out.

5. **[minor] After a choice was given up, an older one can still land last.** `me/data/choices.ts:118-126, 130-140`.
   - Trigger: a choice without an answer for 15 seconds, then a newer one that is saved, then the older one reaches the server after all.
   - If the older one's answer comes back, the page says so and reads again, which is right. If that answer is lost too, the page goes on showing the newer choice while the server has the older one. Tried. This is the one case I found where a page can claim a protection that is not there. It needs four things in a row.
   - The other way round: a late answer that comes while the newer choice is on its way leaves "We couldn't confirm that was saved" standing after the newer one is saved. A needless warning, until OK. Tried.
   - The same for the food details: deleted without an answer, then edited and saved, then the deletion lands. The rows rightly say "None saved", but "Saved. We'll filter places with this." stays under them. Tried.
   - Smallest fix, the first two tried: read again also when a given-up call fails and something newer was chosen; take the line away when the newest choice is saved. For the food details: clear the page's own note when the consent changes.

6. **[minor] A page of a list that was asked for before a block can bring the blocked person's rows back.** `seen/Feed.tsx:47-52`; `activity/index.tsx:107-112`; `me/Profile.tsx:185-190`; `takes/PlaceTakes.tsx:45-51`; `takes/Feed.tsx` (the "More Takes" page).
   - Trigger: the next page of a list is still on its way while the person blocks someone and comes back. The list ends at the same place again, so the late page is added. Tried on Seen. It goes at the next refresh.
   - Smallest fix: remember `timesRemoved()` when the page is asked for, and drop the page if the number has changed.

7. **[minor] A 403 or 404 that is not ours empties the page.** `me/data/load.ts:99-103`.
   - Trigger: something between the phone and the server answers a refresh with its own page.
   - What happens: the rows, the memory of that page and every tapped card go, and the page shows an error with "Try again". The next good read brings the rows back; the place in a long list is lost. Nothing the person typed is lost. Tried. It is the safe side, but the session code already treats such answers as not ours (`apps/mobile/src/shell/session.ts`, the refresh).
   - Smallest fix, tried: leave out the codes `unavailable` and `internal`, which the client gives to answers that are not from our API.

8. **[minor] Find friends and an invite draw an unfollow on its way as done.** `seen/FindFriends.tsx:83`; `seen/Invite.tsx:50`.
   - Trigger: an unfollow on its way, and one of these pages opened.
   - What happens: "Follow" is offered with no "Saving…". A refusal is told on the page all the same. Tried on Find friends; the invite by reading. The profile and the people lists do say it.
   - Smallest fix: "Saving…" there too while something is on its way.

## The six points

| Point | Result |
| --- | --- |
| 1. Finding 1 | **Closed.** See the table below. |
| 2. While it is on its way off | One withdrawal alone: not longer than before. It goes out in the tap, as before, and is now given up after 15 seconds. Until the server has it, Tilly, Explore's location and the picks read the server's yes, as before. Several in a row: longer than on main, finding 1. If the person goes to Explore before it is saved, that tab uses the old answer until it is shown again or the app comes back to the front; main has the same. Notifications no longer lists the phone in that time, which is better than before. A small extra would be to let these readers ask `wantedNow` first, as Notifications does; one open item. |
| 3. Finding 2 | **Closed** on every page that uses the reader. A profile, a Take, comments, Following, Crews, Seen, Takes, your Takes, Saved, Activity and a person's Takes each show their own error and no old rows (tried or by the new tests). Me shows a dash for its counts. No flash on the way back: pages that are not in view let go of their rows at the block itself. Left: findings 6 and 7. |
| 4. The new store | Order: right, four taps in a row land in order and the last one stands (tried). Two pages open at once both follow (tried). Follows from Find friends, Followers and an invite share one order per person. 15 seconds: works, and the next choice goes out. A send that waits for ever: findings 1 and 5. |
| 5. The tests | Twelve changes of my choice taken out one at a time: twelve times red. Older tests: none weakened, none skipped. |
| 6. The whole phone app | Green, see Tests. |

### My own cases on finding 1

| Case | Result |
| --- | --- |
| Refused, or no network | The line shows, and the choice is drawn as the server has it. |
| Never answered | "Saving…", then the line after 15 seconds. No "Off", "Hidden" or "Deleted". |
| Answered late | The line goes and the page shows the truth. |
| Two at once, a changed mind | Right, apart from the wait in finding 1. |
| Page left and opened again | Draws what is on its way. The line stays from page to page until OK. |
| App in the background | By reading: a cut connection or the time limit gives the line, a late answer puts it right. |
| Signed out, then signed in again | No line, no "Saving…", and nothing more is sent. A call never goes out in another person's name (by reading). |
| A session that ends by itself | By reading: the line goes with it, so the person is not told. The page shows the truth at the next sign-in. |

**Does a screen ever say that something protects when it does not?** Only in the chain of finding 5, and by the wrong words of finding 2.

**Can a line be missed, stay for ever, or name another person's choice?** Missed: finding 3, or the app closed. For ever: no, OK takes it away. Another person's: no.

### The minors of round 1

| Finding | State |
| --- | --- |
| 3 no connection hides the line | Closed. |
| 4 one success wipes another's reason | Closed. |
| 5 a gap in a list | Closed on the four lists it named. |
| 6 rows underneath after a block | Closed, apart from finding 6 above. |
| 7 the memory at an unfollow | Closed. |
| 8 the reason far off screen | Closed. |
| 9 no line after a failed refresh | Closed. |
| 10 promises with no test | Closed. |
| 11 Activity for a screen reader | Open; the row is in `docs/OPEN-ITEMS.md`. |

### Red without its change

Each alone, in a copy, against the two new test files (54 tests): "Hidden" only when saved; the line after a refusal; the 15 seconds; the order in a queue; nothing sent after sign-out; the rows gone at a 403 or 404; the rows underneath gone at a block; the memory emptied when an unfollow is saved; the name's answer keeping the under-18 answer; no gap in Activity; Notifications not listing the phone; the "from before" line on a profile. All twelve went red.

Older tests that this repair changed: `premiumFeel.test.tsx` is stricter in the face test, and the "Follow back" test only gained an answer for the new fresh read. `harness.tsx` empties every store instead of one, which is stricter. The other changed files came in with the blocking work and only add checks.

## Tests: pass

On 8fcd80c0f, node 22, four cores. The whole phone app once, `vitest run` in four parts, two at a time with two workers each, with nothing else running:

    Part 1   Test Files  47 passed (47)    Tests  649 passed (649)
    Part 2   Test Files  47 passed (47)    Tests  665 passed (665)
    Part 3   Test Files  46 passed (46)    Tests  821 passed (821)
    Part 4   Test Files  46 passed (46)    Tests  758 passed | 2 skipped (760)

That is 186 files, 2893 tests passed, 2 skipped (the same two as before), none failed.

    apps/mobile types (both tsconfigs)            exit 0
    apps/mobile lint (eslint .)                   exit 0
    packages/ui-native, vitest run                Test Files  34 passed (34)   Tests  1433 passed (1433)
    services/agents, the two cost-map test files  Test Files  2 passed (2)     Tests  61 passed (61)

The fixes tried for findings 1, 4, 5 and 7 together: types clean, and the two new files, the settings tests and my own cases for the lists stay green (116 passed).

## Needs a real phone:

Nothing was looked at on a phone, a simulator or a browser. The list of round 1 still holds. New:

- The line at the bottom: above the tab bar, with large text, with two or three lines at once, with the keyboard open, and behind an open sheet.
- Whether VoiceOver and TalkBack read the line when it comes, and find OK.
- "Saving…" beside the chips on a narrow phone.
- The app sent to the background with a choice on its way, on both systems.
- A choice on a really slow connection, and the moment at 15 seconds.

## Not checked:

- The API with a real database. What the server does with a withdrawal was read in its code, not run.
- The web app.
- The blocking work itself: its own reviews cover it. Only the phone files that both touch were looked at.
- `turbo` was not used; the packages were built with their own build command.

## Verdict:

May it land: **yes.** Both majors are closed, all tests are green, and main has not moved. Finding 1 is one line and can go along or follow next. The rest are open items. The phone check still has to be done.

## Ready rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pfp7 round 2, #1 | `.review/pfp7-r2.md`; apps/mobile/src/features/settings/choices.ts:35-43 | Several permissions turned off in a row wait for each other, up to 15 seconds each; the app closed meanwhile, the later ones are never sent. Fix: `queue: type`. | minor |
| pfp7 round 2, #2 | `.review/pfp7-r2.md`; apps/mobile/src/features/me/data/choices.ts:85 | After a server error the line says "That wasn't saved" though the server may have it. Fix: say so only for 400 to 499, otherwise "We couldn't confirm". | minor |
| pfp7 round 2, #3 | `.review/pfp7-r2.md`; apps/mobile/src/shell/Screen.tsx:108-113 | The line about a choice that was not saved is not on Today, Explore and other pages with their own frame. Fix: draw it on those two tabs. | minor |
| pfp7 round 2, #4 | `.review/pfp7-r2.md`; apps/mobile/src/features/settings/Account.tsx:89 | An older read can put back the old "I'm under 18" on the phone after a newer one was saved. Fix: drop the read when the signed-in state has changed since. | minor |
| pfp7 round 2, #5 | `.review/pfp7-r2.md`; apps/mobile/src/features/me/data/choices.ts:118-140; settings/Privacy.tsx:209 | A given-up choice that lands after a newer one, with its answer lost, is not noticed; a late answer can leave a needless warning; an old "Saved" note can stay after food details are deleted. Fix: read again on a late failure, drop the line when the newest is saved, clear the note. | minor |
| pfp7 round 2, #6 | `.review/pfp7-r2.md`; apps/mobile/src/features/seen/Feed.tsx:47-52, and the same in activity, me/Profile, takes/PlaceTakes, takes/Feed | A next page asked for before a block can add the blocked person's rows afterwards, until the next refresh. Fix: drop it when `timesRemoved()` has changed. | minor |
| pfp7 round 2, #7 | `.review/pfp7-r2.md`; apps/mobile/src/features/me/data/load.ts:99 | A 403 or 404 that does not come from our API empties the page. Fix: leave out the codes `unavailable` and `internal`. | minor |
| pfp7 round 2, #8 | `.review/pfp7-r2.md`; apps/mobile/src/features/seen/FindFriends.tsx:83; seen/Invite.tsx:50 | An unfollow on its way is drawn as done there. Fix: "Saving…", as on the profile. | minor |
| pfp7 round 2, point 2 | `.review/pfp7-r2.md`; apps/mobile/src/features/ask/aiConsent.ts:32; explore/hub/location.ts:144; tonight/picks/usePersonalised.ts:41 | Tilly, Explore's location and the picks still read a yes while it is being taken back (main too). Fix: ask `wantedNow` first, as Notifications does. | minor |
