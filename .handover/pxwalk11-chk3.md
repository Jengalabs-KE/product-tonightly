# pxwalk11-chk3: short check of the one extra repair of Home safe

Status: finished

Model and effort: the ones the brief sets (effort high), no helpers. The name is left out because this repository does not name tools.
Reviewed: `ea25ada4a`. Report: `.review/pxwalk11-r3.md`.

## Founder said

Nothing typed in this session beyond the brief.

## Result

May it land: **no** as it stands. **Yes** once finding 1 is mended (tried, two files) and finding 2 is accepted.

- Findings 1 to 4 of round 2 are closed, each by its own trigger.
- Major 1, new: after "Turn on", the card goes on saying "Your phone will alert you for this check" when no alert will come. The fix was tried and is green. It is not in any branch.
- Major 2, by the brief's rule on the join: with the check on, buttons lower on the page stand 44 to 164 lower than on `bc79aedbf`. The hand-over of the repair says that none moved. "Call 999", "Call 112", "I'm home", "Not yet" and the switch are where they were, and no tap lands on the wrong button. No change is advised: it is a choice to accept.
- 3 minors. Rows for `docs/OPEN-ITEMS.md` are ready in the report.

## What changed

Two files: the report and this hand-over. No code. The driver and the tried fix stayed outside the repository.

## Tests run

On `ea25ada4a`, only what the points need:

```
night, all files (3 runs)
 Test Files  1 passed (1)    Tests  165 passed (165)
 Test Files  2 passed (2)    Tests  30 passed (30)
 Test Files  8 passed (8)    Tests  160 passed | 47 skipped (207)
plan pages, all files (3 runs)
 Test Files  10 passed (10)  Tests  237 passed (237)
 Test Files  10 passed (10)  Tests  342 passed (342)
 Test Files  10 passed (10)  Tests  159 passed | 2 skipped (161)
activity (pb7), one-person stores, plan nightWay
 Test Files  3 passed (3)    Tests  53 passed (53)
```

With the tried fix, night screens and orders: `Tests  181 passed (181)`.
The page driven: 600 orders of taps, 7,312 comparisons. Types and lint of the touched parts: exit 0.
Browser: 18 pages on each version, at 320 and 393 wide.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. No server runs either.

## Known limits

No real phone. Large letters, other widths and dark were not measured. `main` was read, not driven. The whole phone app was not run in one piece.

## What is left

For the orchestrator: take the fix of finding 1, settle finding 2, and put the rows in.
