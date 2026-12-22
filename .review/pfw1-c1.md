# pfw1-chk: check of the web motion fix (round 2)

Round: 2
Findings: 5
Blockers: 0
Majors: 1

Reviewed: `pfw1-fix1-vote-labels-zvx6wi` at `65c82e9e3`, on a local merge with `origin/main` at `76cfb9e5c` (not pushed).
Reviewer: a session that did not write this code. Report only; nothing was fixed on any branch.
`.review/pfw1-r1.md` is not in the repo, so round 1's findings are taken from the brief.

In short: the booking page is well under the limit, and a swiped vote now survives closing the page. But the change that saves the vote also signs some people out (finding 1). It needs a one-line fix before landing.

## Round 1 findings

| Round 1 | State |
| --- | --- |
| Major: booking page over 300 KB | **Closed.** 299.3 KB on main, 236.6 KB merged. |
| Minor: swiped vote lost on reload | **Closed** on the plan page. In a real browser, reload, closed tab and leaving for another page each sent the vote; on main all three lost it. Still open on the guest fallback page (finding 4). |
| Minor: a button press just after a swipe keeps the older choice | **Not closed.** The older choice is still kept, and the press now goes to the next place (finding 2). |
| Minor: `design/MOTION.md` conflicts with main | **Closed.** It is main's file, unchanged. |
| Minor: old labels in the browser specs | **Not closed.** Two labels were fixed; sign-in still stops at the next step (finding 3). |

## Findings

1. **[major] `apps/web/src/consumer/lib/lazy-client.ts:8-9`. Leaving a page while the sign-in is being renewed can now sign the person out.**
   - Why: every change is now kept alive after the page closes. That includes the sign-in renewal, whose token works once. The server swaps the token, the closed page never stores the new one, and the old one ends the session after 10 seconds (`apps/api/src/modules/auth/sessions.ts:12, 100-107`).
   - Trigger: come back after 15 minutes or more, so the page renews the sign-in as it opens. Within the first moment tap a card (a full page load, `packages/ui-web/src/components/Cards.tsx:16`), reload, or close the tab. The person must then sign in again by SMS.
   - Seen in the browser, with 150 ms added to each reply:

     | Page left | main | merged |
     | --- | --- | --- |
     | 40 ms into the renewal | signed in | **signed out** |
     | 100 ms into the renewal | signed in | **signed out** |
     | 250 ms into the renewal | signed out | signed out |
     | closed at 60 ms, back 11 s later | signed in | **signed out** |

   - Main already has the late part of this gap. The fix opens the early part too: connecting, and the browser's cross-site check. A slower line makes that part longer.
   - By reading, the venue pages get it too (`apps/web/app/(venue)/_lib/session.tsx:97` uses the same client).
   - Smallest fix: leave the renewal as it was. In `outlivesPage`, also pass `init` through unchanged when `String(url).endsWith("/auth/refresh")`, and add a test. Tried in a throwaway copy: the three new cases stay signed in, and the vote still survives closing.

2. **[minor] `packages/ui-web/src/components/Huddle.tsx:111-112`, with `Pitches.tsx:130` and the guest `VoteCard.tsx:128`. A vote button pressed while the card is still leaving votes on the next place, which the person has not seen.**
   - Why: the press first sends the swipe's vote. The page then redraws, and the same button now belongs to the next place.
   - Trigger: swipe Saffron Yard to In, then press Pass within 350 ms. The card on screen and the button both still say Saffron Yard. Saved: Saffron Yard In, Blue Door Bar Pass. The same with a mouse, a touch and a screen reader press. On main the next card is already showing at that moment.
   - Why the tests miss it: `drag.test.tsx` presses a separate button that does not change place.
   - Minor because the window is 350 ms and votes can be changed in List.
   - Smallest fix: a click on one of the card's own round buttons drops the waiting vote and puts the card back, so the press is the vote for that place. Ignore `pointerdown` and `keydown` on those buttons. Tried in a throwaway copy: Saffron Yard Pass, nothing on Blue Door Bar; the 30 drag tests still pass.

3. **[minor] `apps/web/src/consumer/e2e/support.ts:59-61`. The shared sign-in helper still fails, so the group plan browser test cannot start.**
   - Trigger: run `signIn()`. It waits for "What should your crew call you?" and times out. The page says "What should friends call you?" (`SignIn.tsx:212`).
   - After that it would fail again: a new account must tick the terms, and the button is "Next", not "Continue". Taste and food steps follow.
   - Smallest fix: use the new heading, tick the terms, press "Next", and go through or past the later steps. Then run the group plan test once.

4. **[minor] `apps/web/app/(guest)/_lib/api.ts:26`. On the guest fallback page a swiped vote is still lost on reload.** The hand-over says guest pages already keep changes alive. That is true of the main guest page, which has no swipe card. The fallback page (`PlanApp`) has the swipe card and sends through this file, which does not. By reading, not run. It shows only when the API has no guest routes.
   - Smallest fix: keep `castVote` alive there, and not the renewal (finding 1).

5. **[minor] `Huddle.tsx:117`. Swiping and then switching app at once may still lose the vote on a phone.** Phones often do not send `pagehide` when an app is swiped away. By reading, not tried on a phone.
   - Smallest fix: also send the waiting vote on `visibilitychange` when the page becomes hidden.

## Did the fix break anything near it?

- **What is loaded later:** only the booking page's request and answer checks. Sheets, the swipe card, the page fade and the fonts are not loaded later; they are in the first load.
- **Booking page:** start, record a call, "Yes", "Confirmed by you" all work, with no page errors. With the late files blocked it shows "Try again", and that recovers, the same as main.
- **Sheet:** opens, follows a drag, a short drag goes back, a long drag closes, Escape closes, focus returns, and reopening while it closes stays open.
- **Page fade:** plays once on a page change, and the new page starts at its top.
- **Fonts:** Privacy page shift 0.0001, was 0.0161 on main.

## With pfw5 (Huddle and guest pages)

They hold together. This work changes no guest file. The press rules in both give the same scale and dim. The guest browser tests normally run with motion reduced, so I also ran them with motion on: all pass.

## Merge

No conflict today: the branch already holds all of main, so it can land as it is once finding 1 is fixed. If main moves first:

- `design/MOTION.md`: take main's.
- `views.test.tsx.snap`: take main's, then regenerate it. Only the swipe card's style line should change.

Land it as one squashed commit. A merge commit inside the branch (`fd11ccb38`) names a vendor in its message (decision 146).

## Page sizes (limit 300 KB)

| Page | main | merged |
| --- | --- | --- |
| Booking | 299.3 | 236.6 |
| A plan (now the biggest) | 285.8 | 290.2 |
| A venue | 289.0 | 290.1 |
| Explore | 283.9 | 287.0 |
| Guest plan `/p/` | 268.6 | 269.6 |
| Guest party | 219.4 | 220.5 |
| Home | 233.4 | 236.6 |
| Sign in | 209.4 | 212.4 |

The ten groups that follow have 9.8 KB left on the plan page.

## Tests

On the merge:

```
packages/ui-web        Test Files  17 passed (17)     Tests  1341 passed (1341)
apps/web               Test Files  109 passed (109)   Tests  1793 passed (1793)
typecheck              ui-web exit 0, apps/web exit 0
lint                   ui-web exit 0, apps/web exit 0
guest browser tests    58 passed (33.3s)
same, motion on        58 passed (36.0s)
first-screen-check     58 measured, Budget kept, exit 0
shared sign-in helper  1 failed (finding 3)
```

The vote, sign-in, booking, sheet and fade checks ran in Chromium on the built app, against a made-up API with the real renewal and cross-site rules.

Not run: the consumer browser specs (they need a database), database tests, Safari, a real phone, a real screen reader.

Tests: pass
Verdict: not ready. Fix finding 1 (one line and a test), then land. Findings 2 and 3 were round 1 minors that are not closed; both are small and worth doing in the same pass. 4 and 5 can go to the open list.
