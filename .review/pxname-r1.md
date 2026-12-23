Round: 1
Findings: 7
Blockers: 0
Majors: 2
Minors: 5
Tests: pass

Reviewed: `origin/claude/pxname-fix-745ml6` at `e89bc1de1`, merged locally with `origin/main` at `bb73ac4fc` (clean merge, not pushed).
Reviewer: a fresh session that did not build this.
"Shown" means I made it happen on the local merge with made-up data. "Read" means code only. Line numbers are those of the merge.

## The musts

| Must | Result |
|---|---|
| A person stuck at the name step can leave, on web and phone | **Met.** Shown on both. On the phone a hanging line can still hold them there (finding 5). |
| Leaving signs them out cleanly, with nothing left for the next person | **Phone: met. Web: not met** when a second tab is open (finding 2). With one tab, nothing is left. |
| No path reaches the app signed in without what sign-up requires | **Not met on the phone** (finding 1). Met on the web for the pages that need an account. |

## Findings

1. [major] `apps/mobile/src/features/onboarding/screens/Code.tsx:72-77` and `apps/mobile/src/shell/Gate.tsx:20`. **On the phone, someone who left the name step and comes back with the same number skips the rest of sign-up.** They land on Tonight, signed in, with no name. If they came in through Sign in, they were never asked to accept the terms either. Closing and opening the app does not send them back. Shown for both doors, with the app's real services on a stand-in API. The cause: the number is no longer new, so the code screen sends the person to the name step only if plans or saves are still kept on the phone, and leaving has just cleared those. The start screen looks only at a mark that signing out removes. The gap was on main, but there it took an ended session or a new phone. This branch's button makes it an ordinary path. The web is right: it looks at the missing name itself.
   Fix: use the web's rule in both places. After the code, no name means the name step. At the start, signed in with no name means the name step, whatever the mark says. I tried this on a scratch copy and both doors then went to the name step, also after a restart. Two older tests in `screens.test.tsx` (lines 195 and 269) then fail, because their "returning account" has no name: give it one. Check also links that open the app: they do not pass the start screen, and I found no name check on that way in (read).
2. [major] `apps/web/src/consumer/lib/lazy-client.ts:24-30` with `apps/web/src/consumer/session/SessionProvider.tsx:149-160`. **On the web, a second open tab can undo the sign-out.** After 5 seconds on a slow line this tab says "signed out". If another tab was renewing the sign-in at that moment, its answer is then stored, and every tab is signed in again as the person who left. If the tab they used was closed, the API is never told about the sign-out at all. The next person at that browser is then in the first person's account. Shown in a real browser with two real tabs. The new guard is a counter inside one tab, so other tabs do not see it. On main the page waits, so it never says "signed out" too early. This also touches "Sign out" on Me, which has the same limit.
   Fix: in `SessionProvider.tsx`, when a renewal answers, read what is stored again before writing. If the sign-in it began with is no longer there, drop the answer and use what is stored. Do the same where a failed renewal hands back the old sign-in (line 160). I tried the first part on a scratch copy: both two-tab cases then stayed signed out, 72 session tests passed, and the first-screen check still passed (`0 over 300.0 KB`, biggest 300.0 KB). There is no room left on that page, so the counter in `lazy-client.ts` may have to go in exchange. Add a two-tab test. The file belongs to pxforget, so agree who makes the change.
3. [minor] `apps/web/src/consumer/session/SignIn.tsx:292-299`. **A double-click goes straight through the question.** "Clear them and use another number" appears in the exact place of the button just pressed. Shown in a real browser: one double-click, and the kept plan was gone. Keyboard focus is also lost at that moment, so a screen reader is told nothing. Fix: put "Keep them" first and move focus to it.
4. [minor] `apps/web/src/consumer/session/SignIn.tsx:107-110`. Leaving also forgets the friends' plans opened by link in this browser, and the guest's place on them. With only those kept, there is no line and no question. Shown. Clearing is right; not saying so is the gap. Fix: count opened links in `holds`, and name them in the line.
5. [minor] `apps/mobile/src/shell/session.ts:211`. On a hanging line the phone's "Use another number" waits, with both buttons off. Shown: still at the name step after 7 seconds. I found no time limit in the phone's code. The builder lists this as a known limit. Reopening the app does not help while the line hangs. Fix: the web's 5 second limit. The phone already drops a renewal that answers late, so it does not have finding 2's problem.
6. [minor] `apps/mobile/src/features/onboarding/screens/Code.tsx:69` and `apps/web/src/consumer/session/SignIn.tsx` (`verify`). With the terms ticked at the start, kept plans and saves move into the new account before the name step. Someone who then leaves is not told that they stay with that number. Read. Fix: one line at the name step when something moved.
7. [minor] Tests. The phone's "with a plan kept" test (`pf27fix.test.tsx`) uses stand-in services without the clearing step, so it never checks that the plan is gone. With the real services it is gone (shown). No test covers coming back with the same number, or a second tab. Fix: add these with findings 1 and 2.

## Older faults, not from this branch and not counted

- **Web, public pages.** An account with no name can still act on some, for example Save on a place (`PlaceActions.tsx:51`). The branch closed the invite page only, as asked. Read. The same "no name counts as signed out" rule would close the rest.
- **Web, terms.** People are asked to agree to the terms of use, and there is still no `/terms` page. Already in `STATUS.md`. Needed before launch.
- **Branch names.** Both this branch and the reviewed one name the AI vendor (decision 146). Rename at merge.

## What was right

- Web, one tab: after leaving, the browser's storage and cookies are empty, the number box is empty, and the API was told. Shown in a real browser.
- Web: a renewal that answers after the next person has signed in does not change who is signed in, and the late sign-out does not use the next person's sign-in. Shown.
- Phone, with the real services: the session, kept plans and the sign-up mark are gone, and the API has no live session. Leaving needs no agreement to the terms.
- API: a try that the hour limit refuses no longer uses up the day. The limits themselves are unchanged.
- Web invite page: an account with no name sees "Sign in to follow". A wrong code gives its advice once.

## Tests

- Web (consumer, session, sign-in, seen, signed-in Ask): `Test Files  25 passed (25)`, `Tests  379 passed (379)`.
- Phone (onboarding and shell): `Test Files  25 passed (25)`, `Tests  340 passed (340)`.
- API `test/auth`: `Test Files  4 passed (4)`, `Tests  83 passed (83)`.
- Type check of api, web and mobile: `Tasks:    9 successful, 9 total`. Lint of the changed files: clean.
- First-screen check: `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`
- The new tests fail on main's code, as they should: API `1 failed | 11 passed (12)`, phone `3 failed | 6 passed (9)`. I did not repeat this for the web tests.

The project's own database image could not be downloaded here. The API tests ran on a throwaway Postgres 16 with small stand-ins for the hosted parts and for one search data type, which sign-in does not use.

Not run: the full suite, the repository's own browser tests, and a real phone. How the phone's new buttons sit with the keyboard open is not checked.

Verdict: fix needed (findings 1 and 2)
