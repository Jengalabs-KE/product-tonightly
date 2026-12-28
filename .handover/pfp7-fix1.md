# pfp7-fix1: the repair of round 1

Status: finished

Ran as: the model set in the brief (not named here, by the repo's rule), effort medium. No helper sessions.

Branch: the one assigned to this session. It starts from a1cdab5c1 and has c21119746 (the blocking work) and today's main (59f903ab8) joined in. The code that was tested is commit 74b5f9dbd; after it only this file changed.

## The join

By the exact lines of the report: both lines in `takes/TakeView.tsx`, the unused line out of `me/People.tsx`. In `docs/OPEN-ITEMS.md` the rows of both sides are kept. The report is copied in as `.review/pfp7-r1.md`.

## What changed

Paths are under `apps/mobile/src/features/` unless they start elsewhere.

**Finding 1, choices that protect a person.** They are now kept in one store outside the pages, `me/data/choices.ts`: who sees what, "I'm under 18", a follow or an unfollow, a consent or a permission turned off, and "Delete all" of the food details. It goes with the person at sign-out and with a new account.

- "Saving…" stands beside the choice from the tap. "Hidden", "Off" and "Deleted" are said only when the server has it.
- A page opened again draws what is on its way. The server's answer is put into every open page, also over a read that set out before the save.
- A choice that was not saved leaves a line at the bottom of every page that uses the shell's `Screen`, until the person taps OK. The choice is drawn as the server has it, after a fresh read.
- "That wasn't saved: …" is said when the server refused. "We couldn't confirm that was saved: …" is said with no network, with no answer, and for every consent.

| Case | What happens |
| --- | --- |
| Two choices at once | Each has its own "Saving…" and its own line. One that is saved does not wipe the other's reason. |
| The same choice twice | Sent once. |
| A changed mind | Sent after the first one. The newest one stands, and only that one may say that it was refused. |
| A call that never answers | Given up after 15 seconds, as a plan's vote is: the line, a fresh read, and the next choice goes out. If the answer comes later, the page reads again and the line goes. If something newer was chosen meanwhile, the line says that it could not be confirmed. |
| The app closed on the way | Nothing is kept on the phone. The next start shows what the server has: the new choice if it arrived, the old one if not. No line says that it did not arrive. |
| Signed out on the way | What waits its turn is not sent, and nothing is shown to the next person. |
| Name and the under-18 switch saved together | The name's answer does not bring the old switch back. |

Two things follow from this. Follows from Find friends, Followers and an invite go through the same store, so an unfollow always lands after an earlier follow of the same person. Notifications does not put this phone on the list while the yes is being taken back.

**Finding 2.** `me/data/load.ts`: on a 403 or a 404 what is on screen goes too, on every page that uses the reader, and what was tapped is forgotten. The page's own error shows. A person who was blocked sees what a first visit shows.

**The minors.**

| Finding | State |
| --- | --- |
| 3 no connection hides the line | Closed: the line is outside the page's own error. |
| 4 a success wipes another's refusal | Closed: one line per choice. |
| 5 a gap in a list | Closed for Activity, your Takes, a place's Takes and Seen: a late page is added only where the list still ends. |
| 6 rows underneath after a block | Closed: pages that are not in view let go of their rows at a block or a deleted Take, and read again when they come back. |
| 7 the memory at an unfollow | Closed: emptied at the tap and again when it is saved, with the tapped cards. A read that set out earlier is not kept. |
| 8 the reason far off screen | Closed: at the bottom of the screen, on all five pages. |
| 9 no line after a failed refresh | Closed on the profile, their Takes, Followers, Following, Crews and the Plansy plan. |
| 10 promises with no test | Closed. The face test now looks before any answer can have come. |
| 11 Activity for a screen reader | Open, one row in `docs/OPEN-ITEMS.md`. |

## Tests

New: `me/__tests__/keptChoices.test.tsx` (finding 1, also 3 and 4) and `me/__tests__/goneFromScreen.test.tsx` (finding 2, the memory, 5 to 9). The new stores are on the list in `shell/__tests__/onePersonStores.test.ts`, with two checks that they go with the person.

Each red without its change: 26 changes were taken out one at a time, in a copy, against the two new files and `premiumFeel.test.tsx`. 26 times red; the untouched copy was green (72 passed). The "from before" line on other pages (finding 9) and the place of the reason (finding 8) have tests, but were not among the 26.

Older tests that changed, none weakened:

- The face test (finding 10): stricter.
- "Follow back … a refusal": the made-up server now also answers the fresh read after the refusal, with no such follow. The checks are the same.
- The shared harness starts each test with every store empty, and can hold one exact path and drop a connection.

Run at the end on the joined result, node 22, four cores. The whole phone app, `vitest run` in four parts, two parts at a time with two workers each, with nothing else running:

    Part 1   Test Files  47 passed (47)    Tests  649 passed (649)
    Part 2   Test Files  47 passed (47)    Tests  665 passed (665)
    Part 3   Test Files  46 passed (46)    Tests  821 passed (821)
    Part 4   Test Files  46 passed (46)    Tests  758 passed | 2 skipped (760)

That is 186 files, 2893 tests passed, 2 skipped, none failed. The two skips were there before.

    apps/mobile types (both tsconfigs)            exit 0
    apps/mobile lint (eslint .)                   exit 0
    services/agents, the two cost-map test files  Test Files  2 passed (2)     Tests  61 passed (61)

Not run: database tests, the web app, packages/ui-native (this work does not touch them). GitHub Actions were not run.

## Done when

- Findings 1 and 2 are closed with tests: yes.
- The counts are in this file: yes.
- It is pushed: yes.
- No test runs any more: yes.
- No change outside apps/mobile, docs, .handover and .review except by the merge: yes.

## Known limits

- The app closed while a choice is on its way: see the table. The person is not told, but the page shows the truth.
- The line shows on pages that use the shell's `Screen`. A page with its own frame does not show it; the next one that uses `Screen` does.
- After a server error (5xx) the line says "That wasn't saved", as before. The fresh read then shows what the server really has.
- Pages that decide by a consent outside Settings (Tilly, Explore, picks) read the server's answer, as before. They do not look at what is on its way.
- A block or an unblock still waits for the server on its own sheet, as the blocking work built it.
- Nothing was looked at on a phone. The list in the report under "Needs a real phone" still holds, and the line at the bottom of the screen is new on it, above all on pages with a tab bar.

## What is left

- The last check of this work.
- The phone check.
