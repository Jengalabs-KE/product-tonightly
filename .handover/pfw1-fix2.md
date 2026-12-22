# pfw1-fix2

Status: finished

22 Dec 2026. Ran as: the model set in the brief, effort medium. (Model names are left out of committed files; the model is given in the session's reply.) No helpers were started. Nilay typed nothing in this session.

The branch starts from pfw1-fix1 (65c82e9e3), which already held all of `origin/main` (76cfb9e5c), so the merge had nothing to do. The round 2 check is copied to `.review/pfw1-c1.md`.

## What changed

### 1. Major: leaving during the sign-in renewal signed the person out. Closed

`apps/web/src/consumer/lib/lazy-client.ts`: the renewal is no longer kept alive after the page closes. The same goes for three other calls that use up a code or token and hand back a session: the text-message code, Google and Apple sign-in. All other small changes, the vote included, are still kept alive.

The venue pages use this same client for their renewal, so they are fixed too. Their second caller (`(venue)/_lib/client.ts`) never kept anything alive.

Tried in Chromium with the real API, a test database and 150 ms added to each reply. The page was left during the renewal and opened again 11 seconds later:

| Page left | this branch | old behaviour put back |
| --- | --- | --- |
| 60 ms into the renewal | signed in | signed out |
| 100 ms into the renewal | signed in | signed out |

### 2. Minor: a round vote button pressed while the card is leaving. Closed

`packages/ui-web/src/components/Huddle.tsx`: pressing one of the card's own round buttons drops the swipe's vote and brings the card back. The press is then the vote for the place on the screen.

One difference from the check's suggestion: this happens when the press starts, not at the click. Otherwise the card could finish leaving between the two, and the click would still land on the next place. Side effect: if a finger lands on a button and slides off, the swipe's vote is dropped too. The card is back on the screen, so the person sees it still needs a vote.

### 3. Minor: the shared sign-in helper. Closed

`e2e/support.ts` uses the new heading, ticks the terms, presses "Next", skips the taste step and goes on. The group plan test now signs in three people and passes 6 of its 7 steps, both ways of voting included. See "What is left" for the seventh.

### 4. Minor: a swiped vote on the fallback guest page. Closed

`(guest)/_lib/api.ts`: only `castVote` is kept alive there. The renewal is not.

### 5. Minor: switching app straight after a swipe. Closed

`Huddle.tsx` also sends the waiting vote when the page becomes hidden.

## Tests run

```
packages/ui-web        Test Files  17 passed (17)     Tests  1346 passed (1346)   typecheck 0  lint 0
apps/web               Test Files  109 passed (109)   Tests  1798 passed (1798)   typecheck 0  lint 0
guest browser tests    58 passed (37.2s)
first-screen-check     Budget kept.   /plans/[id] 290.4 KB of 300 (was 290.2)
group plan browser     6 passed, 1 failed (1.5m)
leaving mid-renewal    4 passed (throwaway test, not committed)
```

New tests: `lazy-client.test.ts` (4), `drag.test.tsx` (5), `session.test.ts` (1).

## Done when

- 1, renewal passed through unchanged, with a test, venue client checked: yes.
- 2, the press is the vote for that place: yes, tested with a pointer, a plain click and the space bar.
- 3, helper fixed and group plan test run: yes. That test does not fully pass (below).
- 4 and 5: yes, a few lines each, tested.
- `/plans/[id]` under 300 KB: yes, 9.6 KB left.
- ui-web and web tests, typecheck, lint, guest browser tests: all pass.

## Known limits

- 2, 4 and 5 were tested with made-up browser events, not on a real phone.
- The renewal can still be lost if the page closes after the server has swapped the token but before the answer arrives. Main has the same gap.
- The main guest page keeps "join" alive (`(guest)/_lib/guest/client.ts`, already on main), and its answer carries a guest token shown once. By reading: leaving at that moment could lose the token. Left as it is, because an existing test asks for it.

## What is left

- The last group plan step fails on the Square up screen. The test looks for "Work it out"; the "Square up" link now opens the newer screen, which has "Share the split". The screen and its links are the same as on main, so this work did not cause it. The test step needs rewriting; it was outside this brief.
- `scripts/db-start.sh` failed on first use here: when its Docker network does not exist yet, it tries to remove it. Making the network by hand got past it. Not changed.
- Land as one squashed commit: an older merge commit inside the branch names a vendor (decision 146).
