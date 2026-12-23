# pfw1-fix1

Status: finished

22 Dec 2026. Ran as: the model set in the brief, effort medium. (Model names are left out of committed files; the model is given in the session's reply.) No helpers were started. Nilay typed nothing in this session.

## What changed

The work branch holds `origin/main` (76cfb9e5c) merged with pfw1 (e0ec8de99), then the fixes. `design/MOTION.md` is main's, whole. The only other conflict was the plan views snapshot: it is main's, with one line regenerated for the swipe card's new style.

### 1. Major: booking page over the first screen limit. Closed

`/plans/[planId]/booking`: **303.2 KB before, 236.7 KB after** (limit 300).

The cause was not the motion code. The booking screen loaded every request and answer schema with the page. Every other page loads them with its first call to the server. `selfBookingCalls.ts` now does the same. The screen shows "Loading" until that call answers, as before, so a person sees no difference.

All 58 first screens pass. No other page moved by more than 0.1 KB. The next biggest are a plan (290.2 KB, was 290.1) and a venue (290.1 KB, unchanged).

### 2. Minor: swiped vote lost on reload or close. Closed

`Huddle.tsx` also sends the waiting vote on `pagehide`. That alone was not enough for signed-in people: the browser drops an ordinary request when the page closes. So `lib/lazy-client.ts` now marks changes (not reads, not bodies over 8,000 characters) to outlive the page. Guest pages already did this.

Tests: `packages/ui-web/test/drag.test.tsx` (sent on pagehide, once), `apps/web/src/consumer/test/lazy-client.test.ts` (a vote is kept alive, a read is not).

### 3. Minor: keyboard or screen reader press kept the older choice. Closed

A click or key press outside the card now sends the waiting vote first, as a finger press already did. So the button press comes after the swipe. Tests in `drag.test.tsx`: click, key press, and that the card's own clicks and keys do not hurry the vote.

### Also: old sign-in labels. Changed

`e2e/support.ts` now uses "Mobile number" and "Six-digit code". The browser tests were not run.

## Tests run

```
packages/ui-web   Test Files  17 passed (17)     Tests  1341 passed (1341)   typecheck 0  lint 0
apps/web          Test Files  109 passed (109)   Tests  1793 passed (1793)   typecheck 0  lint 0
apps/web          node scripts/first-screen-check.mjs --all   Budget kept.
```

No database tests: nothing there changed.

## Done when

- Booking page at least 4 KB lighter, with margin, limit unchanged: yes, 66.5 KB lighter.
- Nothing a person sees changes: yes for the booking page, by reading the code. It was not looked at in a browser.
- Pagehide sends the waiting vote: yes, tested.
- Captured click and keydown outside the card send it: yes, tested.
- Tests for 2 and 3: yes.
- ui-web and web tests, typecheck, first screen check: all pass, above.

## Known limits

- The reload and close case was tested with a made-up `pagehide` event, not by closing a real browser.
- A vote can still be lost on close if the sign-in token is within a minute of ending (it is renewed first).
- On guest pages, a second vote for a spot still waits for the first to be saved. Closing the page in that moment loses the second.

## What is left

Nothing for this brief. Landing is the orchestrator's.
