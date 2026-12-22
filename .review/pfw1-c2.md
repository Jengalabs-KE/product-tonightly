# pfw1-c2: check of the second web motion fix (round 3)

Round: 3
Findings: 2
Blockers: 0
Majors: 0

Reviewed: `pfw1-fix2-jssvws` at `ec8db4db3`, on a local merge with `origin/main` at `e63183157` (not pushed).
Reviewer: a session that did not write this code. Report only; nothing was fixed on any branch.

In short: the major is closed and so are the four minors. The fix broke nothing near it. It can land.

## Round 2 findings

| Round 2 | State |
| --- | --- |
| 1. Major: leaving during the sign-in renewal signed the person out | **Closed.** Left or closed early in the renewal, the person stays signed in, on the main pages and the venue pages. |
| 2. Minor: a round vote button pressed while the card is leaving voted on the next place | **Closed.** The press is now the vote for the place on the screen, and the only one saved. |
| 3. Minor: the shared sign-in helper failed | **Closed.** It signs in three people. The group plan test passes 6 of 7 steps; the seventh is finding 2 below. |
| 4. Minor: the fallback guest page lost a swiped vote on reload | **Closed.** The vote is saved. The renewal there is still not kept alive. |
| 5. Minor: switching app straight after a swipe | **Closed**, tested with a made-up "page hidden" event. The vote goes once, not twice. Not tried on a phone. |

### How the major was checked

The built app ran in Chromium against the real API and a test database. The renewal was slowed to 2 seconds, so leaving always came before it was sent. The page was opened again after 15 seconds.

| Case | Result |
| --- | --- |
| Left, or tab closed, soon after the renewal started (6 runs) | signed in, all 6 |
| Venue page left the same way | signed in |
| Same, with the old "kept alive" behaviour put back (2 runs) | signed out, both |
| Page not left | signed in |

By reading: four calls in the contract return a session (renewal, text-message code, Google, Apple). The fix leaves out exactly those four. The vote and other small changes are still kept alive.

### How the votes were checked

Swipe the first place to In, then act before the card has left. Saved votes were read back from the API.

| Then | Main plan page | Fallback guest page |
| --- | --- | --- |
| Press Pass with a mouse | first place: Pass | first place: Pass |
| Press Pass by touch | first place: Pass | first place: Pass |
| Hold Pass for 400 ms | first place: Pass | not run |
| Pass with Enter, Space, or a click with no pointer | first place: Pass | not run |
| Reload | first place: In | first place: In |
| Page hidden | first place: In, sent once | not run |
| Open the List tab | first place: In | not run |
| Nothing | first place: In | first place: In |

With Reduce Motion on, the next card shows at once, so Pass is for that next place. That is right. No page errors in any run.

## Findings

1. **[minor] `packages/ui-web/src/components/Huddle.tsx:117-123`. A press on a round button that never becomes a click drops the swipe's vote.**
   - Trigger: swipe to In, touch a round button before the card has left, then slide off it. By reading, a page scroll that starts on the button, or a right click, does the same.
   - Seen in the browser: nothing is saved, and the card comes back to the middle.
   - Minor because the window is about 350 ms and the card is back on the screen, still asking for a vote. The hand-over says so too.
   - Smallest fix: remember the dropped vote, and send it if the press ends with no click on that button. Leaving it as it is would also be fine.

2. **[minor] `apps/web/src/consumer/e2e/specs/f04-group-plan.spec.ts:137`. The last group plan step still fails.**
   - Trigger: run the group plan test. It waits for "Work it out" on Square up and times out.
   - Not caused by this work: it changes no Square up file. The test step is out of date.
   - Smallest fix: rewrite that step for the newer Square up screen, in a separate piece of work.

## Already on main, not counted

- If the page closes after the API has swapped the sign-in token but before the answer arrives, the person can still be signed out. This fix goes back to main's behaviour; it does not close that part.
- The main guest page keeps "join" alive, and its answer is shown once. This work does not touch it.

## Merge

No conflict today. The branch merges cleanly with `e63183157`; the one new commit on main touches only data jobs. If main moves first:

- `design/MOTION.md`: take main's.
- `views.test.tsx.snap`: take main's, then regenerate it. Only the swipe card's style line should change.

Land it as one squashed commit with a new message. An older merge commit inside the branch names a vendor (decision 146).

## Page sizes (limit 300 KB)

58 first screens measured, none over. The biggest is `/plans/[id]` at 290.4 KB, up 0.2 KB from round 2. The ten later groups have 9.6 KB left on that page.

## Tests

On the merge:

```
packages/ui-web        Test Files  17 passed (17)     Tests  1346 passed (1346)
apps/web               Test Files  109 passed (109)   Tests  1798 passed (1798)
typecheck              ui-web exit 0, apps/web exit 0
lint                   ui-web exit 0, apps/web exit 0
guest browser tests    58 passed (35.5s)
first-screen-check     58 measured, 0 over 300.0 KB, exit 0
group plan browser     1 failed, 6 passed (1.4m)   (finding 2)
```

The first guest browser run failed to start because this machine has a different browser version. It passed when pointed at the installed one.

Not run: Safari, a real phone, a real screen reader, the other consumer browser specs, the API's database tests (no API code changed).

Tests: pass (every suite the brief asked for; the extra group plan test fails its last step, finding 2)
Verdict: ready to land. No blockers or majors. Both minors can go to the open list.
