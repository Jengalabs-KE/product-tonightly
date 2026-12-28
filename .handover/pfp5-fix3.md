# pfp5-fix3: plan screens, small repair after the third check

Status: finished

Ran as: the model the brief names (model), effort medium. No helper sessions.

App files are under `apps/mobile/src/features/plan/`. New tests: `__tests__/pfp5fix3.test.tsx` (7).

## The merge

The start line of this hand-over was pushed first, on origin/main 38d5ae279. The fix 2 branch was then merged into it at ff248bbac, which is 51850e07 plus its finished hand-over. So this branch holds all of main and all of fix 2, with no history rewritten. `.review/pfp5-r3.md` is copied in unchanged.

| File in conflict | Chosen |
|---|---|
| `booking/PlanForm.tsx` | Imports only: both sides kept |
| `booking/Sheet.tsx` | Imports only: both sides kept |
| `screens/Booking.tsx` | Imports: both. In the cancel sheet: main's rule (no cancel button for a table Tilly booked while booking is off), with this branch's "sending" line above it |
| `screens/Result.tsx` | Main's way to know if Tilly books (`useTillyAsks`) and its words. This branch's reveal, so main's old timer and rising moon are out, with `NoteLine` and `everyoneWhoVoted` |
| `ui/__tests__/segmented.test.tsx` | This branch's: main's tests plus the spend tabs test |
| `ui/index.tsx` | This branch's wider digits (0.64), and main's `tileColumns` kept. Tiles with digits in their words now count a little wider too |
| `packages/ui-native/src/v2/sheetFrame.tsx` | Main's, whole. The kit is the same as on main |

## What changed

- **Major 1, a refused yes to a new time.** If the plan already held the same answer at the tap and the server itself refused, the refusal is told, and a later read does not take it away. `data/usePlan.ts`.
- **Major 2, an older answer over a newer one.** A time answer that had to wait is not sent if a newer one was made since, on this page or on one opened again. `data/usePlan.ts`, `screens/PlanHome.tsx`. Both are the review's diff as given.
- **Minor 1.** After 3 seconds without an answer the page says "Still sending…": under the time buttons, under "Time agreed", and in the row of the person being let in. It goes with the answer. On a phone it is also spoken. `ui/stillSending.tsx`.
- **Minor 4.** More than a line or two (each page keeps its own reason), so it is a row.
- **Minors 2, 3, 4 and 5.** Rows in `docs/OPEN-ITEMS.md`.
- **Minor 6, the counts.** The last commit of fix 2 had already filled in "API_COUNTS" with its own counts. Those stay, and the review's counts stand in a row below, marked as the third check's.
- `README.md` of the plan folder: one line on the above.

No voting rule changed. No existing test was changed.

## Tests run

| What | Count lines |
|---|---|
| Plan folder, `src/ui`, `onePersonStores`, `sheetRoom`, first half | Test Files 15 passed (15), Tests 282 passed (282) |
| The same, second half, first run | Test Files 1 failed, 13 passed (14), Tests 1 failed, 181 passed, 2 skipped (184) |
| The same, second half, run again | Test Files 14 passed (14), Tests 182 passed, 2 skipped (184) |
| New tests on the old code | Tests 7 failed (7) |
| New tests on the new code | Tests 7 passed (7) |
| The merge alone, before the fixes, same set | Test Files 14 and 14 passed, Tests 281 passed, and 176 passed, 2 skipped (178) |
| Types: app and its node config | no errors |
| Lint: plan folder, `src/ui`, `src/shell/__tests__` | no errors |

**The one failure:** `premiumFeel.test.tsx`, "a person to add is a row that answers and ticks". It waits up to a second for a colour to change, while two test runs shared the machine. The file by itself then passed 3 times of 3 with this change, and 3 of 3 with the people page as it was before. It looks like timing, not this change, but it may show up again on a busy machine.

The two skipped only make pictures, and were skipped before. Not run: the full suite, the kit's tests (the kit is the same as main) and the API's tests. The API change comes from fix 2, and merged without a conflict.

## Done when

- **Two majors, one test each, fails before and passes now, page open and page left:** yes, four tests.
- **Minor 1 with a test:** yes, three tests: time answer, "Time agreed", "Let in".
- **Minor 4 a line or two, else a row; minors 2, 3 and 5 rows:** rows, all four.
- **Counts of the review put in, with whose they are:** yes, beside the counts already there.
- **Plan folder, onePersonStores, ui and sheetRoom tests, types and lint green:** yes, the second half on its second run.

## Known limits

- With no answer at all, the old state still comes back only after up to 30 seconds. "Still sending…" shows until then, also while the plan is read after the 15 second limit.
- If the server refuses for its own trouble (an error on its side) and the plan already held the same answer, the page says it wasn't saved. That is true of the try, though the answer in the plan is the same.
- An answer already on its way when a newer one is sent from a page opened again can't be called back. Which one stands is then up to the order they reach the server.
- "Still sending…" was not drawn on small phones with the largest text, nor heard on a phone.

## What is left

- The API's plan tests on the merged result, by the merge session.
- The phone checks listed in `.review/pfp5-r3.md`. Number 11 now has the words "Still sending…".
- `STATUS.md` was not edited. Suggested line: "Premium feel P5 (plan screens): the two majors of the third check repaired on the branch; ready to land."
