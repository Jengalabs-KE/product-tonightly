# pxrows2-fix1

Status: finished

Model and effort: as set in the brief (effort: medium). Not named here, as the repository is public and names no AI tool.
Started from main at 37d60549e, with 5c3ea1f75 merged in. Main had not moved when the code was done.

## The join

Only `docs/OPEN-ITEMS.md` conflicted. The nine "pfp7 round 2" rows and the `pxtermt` row are gone, the "pxrows round 2" rows stay.
`.review/pxrows2-r1.md` is copied in.

## What changed (phone app only; a commit for each)

Tests are in `apps/mobile/src/features/me/__tests__/`, unless another place is named.

| Finding | Change | Test |
| --- | --- | --- |
| 1, 2, 3 | An open Tilly page reads the answer again after a withdrawal, whatever became of it, when the page comes back into view, and when the app comes to the front. A yes from before does not count until the answer is in. A question waits, then goes out once, or the person is asked. A slow answer is told after a second; after 15 seconds without one the person is asked. | `tillyStaysOpen.test.tsx`, 10 tests: lost (through the real Permissions page), saved, refused, late, no answer and no read, page opened on the way, turned on again, turned off elsewhere, slow, "Not now" that was not saved |
| 4 | The card's buttons are busy while a withdrawal is on its way. | "takes no answer while a withdrawal is on its way" |
| Found on the way | "We couldn't save your answer" was never shown, because the card stood in its place. Now it is above the card. | "says when the answer could not be saved" |
| 5 | The shelf of picks is read again once turning them off is settled. | `takenBack.test.tsx`, "the picks, once the withdrawal is settled" |
| 6 | A saved choice that takes a warning line away reads again. | "a choice whose older try landed last" |
| 7 a, b | The next comments add nothing after a block or a deleted Take; a refresh from before it is asked for again. | "rows that a block or a deleted Take took away do not come back" |
| 7 c | A few lines, so done: the Takes on a place's or event's page and the friends' row on Today are read again. | the same group |
| 8 | A new Take uses `useConsents`. The phone's place is not read while location is being turned off, and a place read at that moment is not sent. | "the visit check of a new Take" |
| 9 | A place, or a yes to location, from before a sign-out is not used after it. | "a place asked for before the person left" (the place; the yes has no test of its own) |
| 10 | Only our own API's refusal is told as "That wasn't saved", on the kept choices and on every page that uses `notSaved`. No technical message. | "an error that is not from our API" |
| 11 | A renewed session keeps an account change saved meanwhile. | `src/shell/__tests__/session.test.ts` |
| 12 | A 500 row for an unfollow and for "I'm under 18". | `keptChoices.test.tsx` |

## Red without its change

Each change was taken out and its tests were run: all went red, but for two that only guard: the picks after a lost answer, and the words for our own refusal.
For finding 12 the rule for 500 and up was taken out: both new rows went red.

## Older tests touched (no assertion changed, none skipped)

- Four refusals now answer 400, not 500, because they expect "That wasn't saved" (three in `premiumFeel`, one in `goneFromScreen`). This is finding 10.
- Four stand-ins for the router in the Tilly tests got `useFocusEffect`, which the page now uses.

## Tests run

The whole phone app once, `vitest run`, nothing beside it, on the last code commit:

    Test Files  189 passed (189)
         Tests  2964 passed | 2 skipped (2966)

Then side by side:

    services/agents, the two cost-map test files   Test Files  2 passed (2)   Tests  61 passed (61)
    apps/mobile types (both tsconfigs)             exit 0
    apps/mobile lint (eslint .)                    exit 0

No database step and no GitHub Actions. No test runs any more.
The shared packages were built by hand, one by one: `turbo` does not start its commands in this container.

## Does the server check the permission itself? (looked at only, by reading; nothing changed there)

| Permission | Does the server look at it? |
| --- | --- |
| Tilly | No. It records the answer, but neither a question nor the help with a Take's words reads it. The permission is held by the phone alone. |
| Location | Mostly yes: the feeds, search, Today, a plan's start point and the visit check of a Take all read the latest answer. The plain place list, which the phone falls back to, does not. |
| Personal picks | Yes: the feeds and search, Today's personal rows, saved tastes and the alerts all follow the latest answer. The shelf of picks has no server side yet; its route must do the same. |

The smallest place to refuse, without locking an older build out:

- **Tilly, a question:** `apps/api/src/modules/ask/stream.ts`, beside the check for a paused Tilly, before the words are read or a voice note is listened to. Read the latest answer with `readConsent`; after a recorded no, send the same kind of `error` line as a pause does. Every build already draws that line.
- **Tilly, a Take's words:** `takeDraft` in `apps/api/src/modules/ask/routes.ts`, with `readConsent` in the same way, and delete a waiting voice note as the pause does.
- **Only a recorded no refuses.** No answer goes through, as `refuseAfterNo` does elsewhere: the website and older builds may never have asked. Do not compare the version of the words. Signed out there is nothing recorded, so the phone stays the only check.
- **First the website:** its list of permissions has no Tilly line. Somebody who said no on the phone would be refused there too, so the message must say where to turn it on.
- **Location, the plain place list:** `searchPlaces` in `apps/api/src/modules/places/routes.ts`. It cannot tell the phone's place from a picked area. Add an optional `pointFrom`, as the feeds have, and leave the point out after a no when it says `device`. Older builds send nothing there and go on working.

## Words for the owner

New:

- Tilly, while a question waits: "Checking if Tilly may answer. Your question waits until we know."

Changed, or in a new place:

- After a server error, a lost connection or an answer that is not ours, on reactions, votes on comments, saves, Activity and notification switches: "We couldn't confirm that was saved." in place of "That wasn't saved."
- An answer that is not ours: "Something went wrong. Try again in a moment." in place of a technical message, on every page.
- The visit check while location is being turned off: "You can still post; the Take just won't say Visited."
- Tilly's card: "We couldn't save your answer. Check your connection and try again." It was written before, but never seen.

## Done when

- Every finding closed with its test, or named as left: yes, 1 to 12 with 7 c. None left. The yes to location in finding 9 has no test of its own.
- Counts in the hand-over: above.
- Pushed, and no test running: yes.

## Known limits

- Nothing was looked at on a phone, a simulator or a browser. The review's list "Needs a real phone" still stands, with Tilly's waiting line added.
- After a withdrawal that got no answer, the server's word counts. If it still has the yes, a question goes out; if the withdrawal lands later, the page reads again.
- Tilly's page reads the answer each time it comes back into view: one small call more, and a question asked at that moment waits for it.
- Between the tap and the save, the shelf can still show what it read with the old yes. No real picks are in it today.
- The assigned branch's name does not follow the naming rule in the repository's rules file. It was used as assigned; rename when landing.
- `STATUS.md` was not touched: the orchestrator lands the work and other open work changes that file.

## What is left

- Landing, by the orchestrator, and the phone check.
- One new row in `docs/OPEN-ITEMS.md`: "pxrows2-fix1, server check".
