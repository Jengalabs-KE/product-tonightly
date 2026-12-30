# pxwalk8: small findings of the phone, first open and sign-up walk

Status: finished

Model and effort: the model the brief set, effort high. (The model's name is left out: this repository is public and its files name no AI tool.) No helpers or sub-sessions.

Walk: `.review/pwalk8-r1.md`. Started from `origin/main` at `e3e7d0d6f`.

## The ten minor findings, on today's code

| # | Finding, in short | State on today's code | Since | Test that holds it |
| --- | --- | --- | --- | --- |
| 1 | Save and Skip for food needs do not weigh the same | Closed already | `1a22d8721`, on main through `1a38d57fb` | `onboarding/__tests__/screens.test.tsx`, "Save and Skip have the same look" |
| 2 | The big headline is in a stand-in face | Was open. Mended on Welcome and "You're set". One part left, as a row | this piece | `walkSmall.test.tsx`, "the big headlines" (2) |
| 3 | "Saved, with your yes" before a second need is saved | Closed already | `435643091` | `screens.test.tsx`, "a second food need is saved as it is tapped, and 'Saved' waits for it" |
| 4 | "Change it any time in Me" leads to the wrong page | Was open. Mended | this piece | `walkSmall.test.tsx`, "the taste page says where in Me..."; `me/__tests__/pb6.test.tsx`, "Interests has its own row..." |
| 5 | Closing half-way repeats a step | Was open. Mended | this piece | `walkSmall.test.tsx`, "sign-up closed half-way" (2) |
| 6 | Big text does not fit the spend control | Closed already (not seen on a real phone) | `7501a5ebf` | `ui/__tests__/segmented.test.tsx`, "the spend tabs, 390 wide with text at 1.5..." |
| 7 | A very long first name is cut | Closed already | `1a22d8721` | `screens.test.tsx`, "a long name in the title may break..." |
| 8 | A save that did not move is not mentioned | The page says so already. It was still not tried again at the next opening: mended | `1a22d8721`; the retry, this piece | `screens.test.tsx`, "Moved says which saves did not move..."; `walkSmall.test.tsx`, "a save that did not move" |
| 9 | "Too many tries" after one try | Was open. Mended | this piece | `walkSmall.test.tsx`, "a code asked for again at once" |
| 10 | After five wrong tries the right code is "not right" | Closed already | `1a22d8721` | `screens.test.tsx`, "after five refused codes the page asks for a new one" |

Counts: 10 looked at. 5 were closed already (1, 3, 6, 7, 10). 5 were still open in full or in part (2, 4, 5, 8, 9), and all 5 are mended. 0 no longer true. 1 row left (the rest of 2).

## What changed

- 2: the two headlines use the kit's `large-title` style (the phone's own face, same size, a little less bold). The display style names a face the app does not hold.
- 4: the Me tab has an "Interests" row, and the food row is named for what it opens.
- 5: the sign-up page on screen is noted with the answers already kept on the phone (`onboarding/step.ts`); the start screen opens there. The food and limits page is noted as "limits", so the phone's store never names food needs.
- 8: at opening, saves still on the phone are tried again, only for an account that has its name and has answered the terms.
- 9: a refusal for the number a code has just gone to, inside its wait, goes on to the code page. What is sent to the server is unchanged.
- `docs/OPEN-ITEMS.md`: the walk's one row is gone; one row is back, for the display face (needs a font package or file).

How a yes is asked, saved or taken back is unchanged.

## Words changed, for the owner

| Where | Before | After |
| --- | --- | --- |
| Taste page, lead line | Pick a few. Change it any time in Me. | Pick a few. Change it any time in Me, Interests. |
| Me tab, food row | Taste and food needs | Food needs |
| Me tab, new row above it | (none) | Interests |

## Tests run

The new tests: 8 (7 in `walkSmall.test.tsx`, 1 in `pb6.test.tsx`). Each was run red before its change. The Welcome headline test first failed for a wrong reason (it drew the page without a headline); it was mended and run again on the old line: `AssertionError: expected 'Figtree' not to contain 'Figtree'`, `Tests  1 failed | 6 skipped (7)`.

Older tests: three stored pictures updated (`me` and `onboarding` reskin, and `plus`, which draws the Me tab). Their differences are only the new row and the words above. No assertion was removed or loosened.

Whole phone app, first run, on `be10e9e50`, red:

    Test Files  1 failed | 194 passed (195)
         Tests  1 failed | 3092 passed | 2 skipped (3095)

Cause: this piece's step note stored the word "needs", which a privacy test forbids in the phone's store. That test reads the store early, so lighter runs had passed. The stored word was changed, the test was not, and the new step test now checks for the word after the note is written.

Whole phone app, alone, on `10d88da36`:

    Test Files  195 passed (195)
         Tests  3093 passed | 2 skipped (3095)

Types (`pnpm typecheck`, phone app): exit 0. Lint (`pnpm lint`, phone app): exit 0.

Not run: database and API tests, web and other packages (no file of theirs changed). Nothing was tried on a real phone, and the web build was not walked again.

## Done when

- The table and the counts are here: done.
- Every finding is closed or has its row: done.
- Pushed: done, on the branch assigned to this piece.
- No test still runs: done.

## Known limits

- 9 holds while the app stays open. Closed and opened inside the wait, a second ask still says "Too many tries".
- 5: a link tapped part-way through sign-up still opens the taste pick, as before (link handling not changed). The last page, opened again after closing, no longer lists what moved; it says the account is ready.
- 8: the retry is for saves. A plan that did not move has its own button on Plans. A save whose place is delisted before the retry is dropped with no message.
- The walk's three majors were outside this piece and were not looked at again.

## What is left

- The one row in `docs/OPEN-ITEMS.md`: the brand's display face.
- To land: the orchestrator's work (the merge message should not quote this branch's name, decision 146). No file here is one a held branch changes, apart from `docs/OPEN-ITEMS.md`.
