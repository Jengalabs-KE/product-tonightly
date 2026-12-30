# pxwalk11: the small findings of the phone night walk

Status: finished.

- Model: the one set in the task brief (not named in this public file). Effort: high, as the brief set.
- Start: `origin/main` at `e3e7d0d6f`.
- The walk: `.review/pwalk11-r1.md`, its 7 minor findings. "Still open" and "closed" were judged by reading today's code.

## The table

| # | Finding, in short | On today's code, before this work | Now | Held by |
| --- | --- | --- | --- | --- |
| 1 | The night card still asks how a place was after the person said they did not go | still open | **left**: the card is in `night/screens/Night.tsx`, which held piece `a7d190229` changes | row in `docs/OPEN-ITEMS.md` |
| 2 | A plan that was called off still asks for the trip time | still open | **left**: the same file, the same held piece | row in `docs/OPEN-ITEMS.md` |
| 3 | A plan not saved on the phone, Plansy unreachable: "That didn't work on our side" | still open | **mended** | `night/__tests__/screens.test.tsx`, "a plan not saved on this phone says Plansy can't be reached…" |
| 4 | After "It hasn't arrived" the friend is not told why they are asked to pay again | closed since `ff90cbe02` | not built again | same file, "the payer sees the reason after "It hasn't arrived" (pwfix7)" |
| 5 | All settled, and the page still says to tap a name once the money is in | closed since `ff90cbe02` | not built again | same file, "a settled bill has no waiting line (pwfix7)" |
| 6 | Activity opened offline: "Try again" brings the list back, not the notice from our team, and its error stays | still open | **mended** | `activity/__tests__/pb7.test.tsx`, "opened with no connection: Try again brings back…" |
| 7 | "Home safe?" switched on after the night ended gives a first check time already gone | still open | **mended** | `night/__tests__/screens.test.tsx`, "switched on after the night has ended…" and "once the first check has passed…" |

Counts: 7 findings. Closed before this work: 2 (#4, #5). Mended now: 3 (#3, #6, #7). Left with a row: 2 (#1, #2). No longer true: 0. No decision, database step or new package was needed for the three mends.

## What changed

- `apps/mobile/src/features/night/ui/parts.tsx`: when the phone has internet but Plansy does not answer, the three night screens (the plan card, Square up, Home safe) say so, with "Try again". An error the server itself returned reads as before.
- `apps/mobile/src/features/activity/index.tsx`: the list's "Try again" also reads our notices again.
- `apps/mobile/src/features/night/screens/HomeSafe.tsx`:
  - Switched on after the chosen time, the first check is now, with the second 30 minutes later. Before, the time was in the past, and more than an hour late the screen also said at once "You didn't answer the check".
  - Times already gone are no longer offered as choices. The one already chosen stays in view.
  - Once the first check time has passed, the line under the switch says it in the past.
- `apps/mobile/src/features/night/README.md`: one sentence for the late switch-on.
- `docs/OPEN-ITEMS.md`: the walk's one row is out; two rows are in.

**For the owner, one choice made here:** switched on after the night has ended, the check asks straight away. If another moment is wanted (say 30 minutes later), it is a one-line change.

## Changed words

| Where | Before | After |
| --- | --- | --- |
| Night screens, plan not saved on the phone, Plansy unreachable | "Something went wrong" / "That didn't work on our side. Try again in a moment." | "We can't reach Plansy right now, and this plan wasn't saved on this phone yet. Check your connection and try again." Button: "Try again" |
| Home safe, within 30 minutes of the first check time | "First check at {time}." | "The first check is now. We ask once more at {time}." |
| Home safe, later than that | "First check at {time}." | "The first check was at {time}." |

"First check at {time}." is unchanged while the time is still ahead.

## Tests run

Phone app only, web rendering, made-up data.

The two changed test files with the change:

```
 Test Files  2 passed (2)
      Tests  124 passed (124)
```

The new tests with the three source changes taken out (all four red), then put back:

```
 Test Files  2 failed (2)
      Tests  4 failed | 120 skipped (124)
```

Whole phone app, first run, nothing beside it: **red**.

```
 Test Files  1 failed | 193 passed (194)
      Tests  1 failed | 3088 passed | 2 skipped (3091)
```

Cause: mine. `onePersonStores.test.ts` lists every value kept outside a page, and I had added one (a constant for the unreachable words). It is now worked out inside the component; the test file is unchanged. After that:

```
 Test Files  11 passed (11)
      Tests  265 passed (265)
```

(`onePersonStores.test.ts`, `features/night`, `features/activity`.)

Whole phone app, second run, on the final source, nothing beside it: **one red**.

```
 Test Files  1 failed | 193 passed (194)
      Tests  1 failed | 3088 passed | 2 skipped (3091)
```

Red: `plan/__tests__/premiumFeel.test.tsx`, "a person to add is a row that answers and ticks". It passed in the first whole run. None of the changed files is used by that screen.

Cause shown with a temporary probe (deleted, not committed): the test can press a row that is on screen but not yet listening. Pressed the instant the row appeared, then again:

```
PROBE same element: true; before rgba(23, 24, 28, 0); 1.5 s after the early press rgba(23, 24, 28, 0); 0.3 s after a second press rgba(23, 24, 28, 0.07)
```

So the first press is lost and the same press a moment later shows. `.handover/pxshaky.md` records the same second cause for another press test. The probe's own run also reported one `requestAnimationFrame is not defined` as it closed; its test passed. The file alone afterwards, three times:

```
      Tests  30 passed (30)
      Tests  30 passed (30)
      Tests  30 passed (30)
```

There is no whole run with zero red on the final source.

Types (`tsc --noEmit && tsc -p tsconfig.node.json`): exit 0. Lint (`eslint .`): exit 0.

No test is running any more (checked in the process list).

## Done when

- The table and the counts are here: yes.
- Every finding is closed or has its row: yes (5 closed, 2 rows).
- Pushed: yes.
- No test runs any more: yes.

## Known limits

- Not run: a browser walk, a real phone, the phone app's database tests (`*.integration.test.ts`), other packages' tests, GitHub Actions.
- Seen in the code, not one of the walk's findings, not changed: in Square up, when the plan card opens from the phone but the bill itself can't be read, an unreachable Plansy with internet on still reads "That didn't work on our side".
- `premiumFeel.test.tsx` can still go red for the cause above. It belongs to the plan screens, so it was not changed.

## What is left, and for whoever lands this

- Findings 1 and 2, once held piece `a7d190229` is in: both are small changes in `Night.tsx`.
- `main` moved by one commit (`31dbdfcc9`) during this work. The only clash is in `docs/OPEN-ITEMS.md`, where it edits the line next to this walk's row: keep both changes.
- The branch is the one the session was assigned. Its name does not follow the repository's branch naming rule (decision 146), so land the commits under another name.
- `STATUS.md` was not changed: it is outside this task's files.
