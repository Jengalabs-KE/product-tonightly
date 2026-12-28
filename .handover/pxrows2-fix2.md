# pxrows2-fix2

Status: finished

Model and effort: as set in the brief (effort: medium). Not named here, as the repository is public and names no AI tool.
Started from `claude/pxrows2-fix1-pci4de` (9b1aa537b). Main is still 37d60549e, also when the work was done, so there was nothing to join.
`.review/pxrows2-r2.md` is copied in.

## What changed (phone app only; a commit for each finding)

New tests are in `apps/mobile/src/features/me/__tests__/tillyLate.test.tsx` (22), unless another place is named.

| Finding | State | Change | Test |
| --- | --- | --- | --- |
| 1 (major) | closed | An "Allow" counts only when no newer withdrawal was saved, was lost or is on its way. When that withdrawal is refused, the "Allow" counts. | "an Allow that is answered after Tilly was turned off": saved, saved with the answer lost, on its way (then refused), and the real Ask and Permissions pages |
| 2 | closed, as decided | After a withdrawal that nobody confirmed, a yes from the server means "ask again", on every Tilly page, until a new yes is saved on the card or in Permissions. So the person is asked once. A refused withdrawal goes on as before. | "a withdrawal that nobody confirmed", 5 tests |
| 3 | closed | "Not now" is a kept choice: it counts at once, goes on when the page is closed, and leaves the usual line when it was not saved. | "a Not now on Tilly's card", 2 tests |
| 4 | closed | "Allow" is given up after the same 15 seconds as other choices, and the buttons come back. | "an Allow that gets no answer", 2 tests |
| 5 | closed, a to c | The line uses the words of `notSaved`, and goes when a yes comes in. | "the line about an Allow that was not saved", 4 tests |
| 6 | closed | The check for another person comes first. The next person's card is not busy with the first one's answer either. | "somebody else signs in while an answer is on its way" |
| 7 | closed | Offline, the page says so and keeps the question. Back online it reads the answer, then sends or asks. | "a Tilly page without a connection" |
| 8 | closed | While a question waits for that read, the Ask page and the Tilly sheet take no second one. Typed words stay in the field. | "two questions asked while the answer is read", both pages |
| 9 | closed | A closed page drops the question that waits. The yes itself is kept. | "a Tilly page closed while Allow is on its way" |
| 10 | closed | A 4xx with no body, or with somebody else's JSON, is told as "We couldn't confirm that was saved". | `takenBack.test.tsx`, "a 408 with …", 2 tests. One more only guards: our own refusal with a new code keeps its words. |
| 11 | closed, a and b | After the phone has written a renewed session, the change saved meanwhile, or the new sign-in, stays. If the old copy landed last on the phone, the present one is written again. | `src/shell/__tests__/session.test.ts`, 2 tests |

None of 3, 5, 7, 8 and 9 got larger than about 30 lines (the largest, 7, adds 18).

One step more than the report for finding 1: a yes can also reach the server after the withdrawal, because it was slow or was given up. The server then keeps the yes. Such a withdrawal is treated as in finding 2: the person is asked again. Two of the tests above cover it.

## Other places in features/ask where a late answer sets what the page believes

| Place | Found |
| --- | --- |
| The read of the permission (`useAiGate.tsx`, `read`) | Right: an older read is dropped, and a withdrawal on its way wins. |
| "Not now" on the card | Now a kept choice, so a late answer cannot undo anything newer. |
| "Turn on" in Permissions (outside the folder, same permission) | The page reads the server again after it. It now also ends the "ask again" of finding 2. |
| A question already sent (`runAsk`, both pages) | It is not stopped by a withdrawal in the moment before it leaves the phone, while the session is being renewed. New row in the list. |
| The microphone (`onConsent` in `AskScreen.tsx`, `micConsent.ts`) | It takes a yes that was not saved, or that comes after another sign-in, and does not hear of a withdrawal. Voice is not switched on and nothing records, so nothing goes out today. New row: before voice. |
| Asks left, saved hearts, links, posters, feedback | They set no permission. Links and posters on the sheet drop an answer once their card is closed. |

This was done by reading; the two new faults were not tried.

## Red without its change

Each new test was run with its change taken out, and went red. These only guard, and were green without the last change of their commit: "refused by the server: the yes goes on counting", "and reaches the server after a withdrawal" (held already by finding 2's change), and our own refusal with a new code.
For findings 5 c, 6, 7 and 9 the single lines were also taken out alone: red.

## Older tests touched

- `tillyStaysOpen.test.tsx`, "says when the answer could not be saved": it looked for the old words, which finding 5 changes. It now looks for the whole new line, so it asks for more than before.
- `harness.tsx` got one more kind of answer (`other`), and `onePersonStores.test.ts` lists the two new stores, both thrown away when the person leaves.
- No other assertion changed. None was skipped or taken out.

## Tests run

The whole phone app once, `vitest run`, nothing beside it, on the last code commit:

    Test Files  190 passed (190)
         Tests  2991 passed | 2 skipped (2993)

Then, one after the other:

    services/agents, the two cost-map test files   Test Files  2 passed (2)   Tests  61 passed (61)
    apps/mobile types (both tsconfigs)             exit 0
    apps/mobile lint (eslint .)                    exit 0

No database step and no GitHub Actions. No test runs any more.
The shared packages were built by hand, one by one, for the tests.

## Words for the owner

New:

- Tilly, offline, while a question waits: "You're offline. Your question waits until you're back online."

Changed, on Tilly's card, in place of "We couldn't save your answer. Check your connection and try again.":

- Refused by our server: "That wasn't saved." and the server's reason.
- A server error: "We couldn't confirm that was saved. That didn't work on our side. Try again in a moment."
- No connection, or the answer was lost: "We couldn't confirm that was saved. We can't reach Plansy right now. Check your connection and try again."
- No answer in 15 seconds: "We couldn't confirm that was saved. Something went wrong. Try again in a moment."

Known words in a new place:

- After a "Not now" that was not saved: "We couldn't confirm that was saved: turning off Tilly, the AI helper." and why.

## Done when

- Every finding closed with its test, or named as left: yes, 1 to 11. None left.
- Counts in the hand-over: above.
- Pushed, and no test running: yes.

## Known limits

- Nothing was looked at on a phone, a simulator or a browser. The reviews' lists "needs a real phone" still stand; add the offline line.
- "Ask again" after an unconfirmed withdrawal is held in memory. When the app is closed and opened again, the server's word counts, as for every kept choice.
- Tilly turned on again on the website or on another phone, after an unconfirmed withdrawal here: this phone still asks once.
- A phone that says it is online but reaches nothing: the person is asked, as before. The offline line follows the phone's own word.
- On the Tilly sheet, a question that waits offline shows its line beside the sheet's own "You're offline".
- The server still does not check this permission itself (row "pxrows2-fix1, server check").
- The assigned branch's name does not follow the naming rule in the repository's rules file. It was used as assigned; rename when landing.
- `STATUS.md` was not touched: the orchestrator lands the work and other open work changes that file.

## What is left

- Review round 3 of 3, landing by the orchestrator, and the phone check.
- `docs/OPEN-ITEMS.md`: the row "pxrows2-fix1, server check" stays, and there are three new ones, all "pxrows2-fix2": a question on its way, the microphone before voice, and a saved account while somebody else signs in.
