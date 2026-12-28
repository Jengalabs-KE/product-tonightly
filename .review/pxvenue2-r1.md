Round: 1
Findings: 6 (1 from this change, 5 there before)
Blockers: 0
Majors: 2 (1 holds this landing, 1 was there before and is asleep today)
Minors: 4
Tests: fail (one web test, caused by this change)
Verdict: may it land: no, not yet. One small repair (finding 1), then yes.

Reviewed: the pxvenue2 branch at `bab57d981` on a private join with `origin/main` at `38d5ae279`, which was still the newest main when I finished. The join was clean and was not pushed.
Reviewer: a fresh session that did not write this code. Report only; nothing was fixed.

In short: all seven old findings are closed, in a real browser as well as in tests. The change makes neither old gap send more than before. But one web test outside the venue folder fails on the join and passes on main. The hand-over ran only the venue tests and three files beside them, so it did not see it.

"Played" means run in Chromium on the built site, one page at a time, against a made-up API with made-up data. Each played point was also run on plain main, to see what was there before.

## Blockers:

None.

## Majors:

1. [major, from this change, holds the landing] `apps/web/app/(venue)/_lib/draft.ts:18`. **The web tests go red.** `src/consumer/test/browserKeys.test.tsx:129` keeps a list of every storage key in the code. The key now starts from a constant, `tn.venue.claim.v1.`, which is not on that list.
   - Trigger: any full run of the web tests. Main: `7 passed (7)`. Join: `1 failed | 6 passed (7)`.
   - Nothing is wrong for a person using the page.
   - Smallest fix: keep the whole key as one text, as on main, and make the start from it: `const PREFIX = key("", "").slice(0, -1);`. Tried in a private copy: that test and the session and reload tests give `3 passed (3)`, `37 passed (37)`. The other way is to change the name on the test's list.

2. [major, there before, asleep today, does not hold this landing] `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx`, `submit`. **A claim sent in several calls can end under another account.** This is the first old gap; more under "The two old gaps".
   - Trigger: the account in the browser changes between two calls of one claim.
   - Smallest fix: keep the account a claim started with, and stop when it is no longer the one signed in.

## Minors:

3. [minor, there before] `apps/web/app/(venue)/_components/VenueArea.tsx:53` and `VenueHome.tsx:35`. **An open venue page stays as it was when the account changes in another tab.** This is the second old gap; more below.
   - Trigger: the account changes with no signed-out moment on the open page.
   - Smallest fix: `key={state.me.id}` on `Staff` and on `SignedInHome`, as this change does for the claim steps.

4. [minor, there before] `apps/web/app/(venue)/_lib/session.tsx`, `refresh`. **A late renewal is kept without looking at who is signed in by then.** It can put the earlier account back in the browser.
   - Trigger: a very slow renewal, and a sign-out or a change of account before its answer. Played, the same on main.
   - By reading, the API ends a session at sign-out, so the one put back stops at its next call. My made-up API does not do that.
   - Smallest fix: before keeping the answer, check that the stored session is still the one that was renewed. The main app's sign-in already does this.

5. [minor, there before] `apps/web/app/(venue)/_lib/session.tsx`, `retrying`. **The first try of a call is not tied to its account; only the second try is.** The comment there reads as if both were.
   - Trigger: the account changes while a call waits for its turn to renew. Played, the same on main. The time for it is very short.
   - Smallest fix: note the account when the call starts, and stop if the renewal brings back another.

6. [low, there before, better now] `apps/web/app/(venue)/_lib/session.tsx`, the effect that calls `clearDrafts`. **A tab that is outside the venue pages keeps its unsent claim after a sign-out elsewhere, until a venue page opens in it.** Then it goes (played). On main it stayed for good. No page shows it to the next person.
   - Smallest fix: none needed now. The cookie note should say it.

## The seven old findings

| Old finding | Closed? | What I tried |
| --- | --- | --- |
| 1. Unsent claim left in the tab | yes | Played: sign out; sign out with the API down; typing while the sign-out is on its way; sign out in another tab; a session refused for good, with no loop; a session past its end; another account in the same tab, and in another tab. The claim was gone each time and the next person started at step one. On main it stayed. |
| 2. Three tag names | yes | Played: all three read well on the listing. |
| 3. Reload onto the terms with no link | yes | Played: the number leaves the listing, and a claim by link has no link. Both go back to "How will you prove it". |
| 4. Arrows with Alt, Ctrl, Cmd | yes | Played on the choice cards and the sidebar: left alone. Plain arrows, Home and End still work. The sidebar's Left and Right with a held key were sent by script, so the browser itself did not go back. |
| 5. Five breaks not noticed | yes | I made each break again: 2, 2, 1, 3 and 1 tests fail, the same as in the hand-over. |
| 6. Down then Up at once | yes | Played with slowed page loads: page and focus agree for Down Up, Right Left, Down Up Down, Down Down Up, and two quick clicks. Main fails two of these. "Stay" with unsaved changes asks once and keeps the focus. |
| 7. Refused call tried as another account | yes | Played: not tried again, and the next person stays signed in. Main did try again. The first try is finding 5 above. |

## The two old gaps

**A claim sent in several calls.** Yes, one person's text can reach another person's account. Played with the venue terms set to final in a private copy: the first person's link was filed as a claim under the second account. The first name went to the right account. If the account signs out and nobody signs in, the later call goes out with no account and nothing is filed.
- How serious: major once claims can be sent, because a claim is how a person gets a venue. It needs a change of account within one short exchange, and our team still checks a claim by link.
- Today it cannot happen. The venue terms are not final, so the page has no send button and the API refuses a new claim (by reading).
- Is it worse now? No, the same call goes out on main. One difference: the second person's page now shows step one until a reload, where main showed the waiting claim at once.
- Close it before the venue terms are made final.

**An open page not reloaded when another tab changes the account.** Yes, but only within one venue's team, and only if the second person presses the button.
- Second person not on the venue's team: they see the first person's unsaved text on the screen. The API refuses the save and the reply (its answer is made up here).
- Second person on the same team: the first person's text can be saved, or posted as a public reply, under the second account.
- The first account's list on "Your venues" also stays on screen.
- How serious: minor. A normal sign-out clears the page (played).
- Is it worse now? No. Main does exactly the same.

## Does the same person lose more than before?

No, except as the hand-over says (a session that runs out in the middle of a claim starts it again). Played, all kept: a reload at the method step, the terms with the tick, the opt-in and the waiting step; a token renewed here or in another tab; a reload with the API down.

Tests: fail

On the join, no GitHub Actions:

- All web tests: `Test Files  1 failed | 227 passed (228)`, `Tests  1 failed | 2985 passed (2986)`. The one is finding 1.
- Venue tests alone, one worker: `Test Files  23 passed (23)`, `Tests  178 passed (178)`
- Type check of `apps/web` (`tsc --noEmit`): clean. Lint of the venue folder: clean.
- First-screen check: `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.3 KB.`
- Browser: every point I had an expected answer for came out as expected on the join. Two of my own script's steps were wrong in the first run; I repaired them and ran them again.

Not checked:

- `_e2e/f10.mjs`: not run. It needs the real API with a local database and sends to it. I used my own script with a made-up API instead.
- The claim by WhatsApp code after it is sent, and the claim by documents (not open yet).
- A real phone, Safari, Firefox and a screen reader.
- The browser's own "back" on a held key: only that the page leaves the key alone.
- Findings 2 to 5 against the real API.

Verdict: may it land: **no**, until finding 1 is repaired. It is one or two lines. After it, run the web tests once; if they are green, yes, with no new review round. Findings 2 to 6 were there before and do not hold it.

## Rows for docs/OPEN-ITEMS.md

Finding 1 has no row: it is repaired before landing.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxvenue2 round 1, #2 | apps/web/app/(venue)/_components/claim/ClaimFlow.tsx (`submit`) | A claim sent in several calls is not tied to the account it started with. Cannot happen while the venue terms are not final. Close it before they are made final. | major |
| pxvenue2 round 1, #3 | apps/web/app/(venue)/_components/VenueArea.tsx:53; VenueHome.tsx:35 | An open venue page is not drawn again when the account changes in another tab. The API still decides each save. | minor |
| pxvenue2 round 1, #4 | apps/web/app/(venue)/_lib/session.tsx (`refresh`) | A late renewal is kept without checking that the same session is still stored. | minor |
| pxvenue2 round 1, #5 | apps/web/app/(venue)/_lib/session.tsx (`retrying`) | The first try of a call is not tied to the account that made it; only the second try is. | minor |
| pxvenue2 round 1, #6 | docs/legal/06-cookie-note.md | The note does not name the unsent claim in the tab's session storage, or say when it goes. | low |
