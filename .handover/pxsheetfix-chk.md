# pxsheetfix-chk

Status: finished

Model and effort: as the brief sets them (effort high); not checked from inside the session.

## Result

Review of d69e2e082 against main: 0 blockers, 1 major, 4 minors. Report: `.review/pxsheetfix-r1.md`.

- **The major:** two tests in `apps/mobile/src/features/plus/__tests__/plus.test.tsx` pass on main and fail here. Their stored pictures do not know the strip's new test name. No person sees a difference. Fix: update four stored lines.
- The three repairs are right. The cause of the cut button was confirmed with the phone's own layout engine.

## What changed

Only this file and the report. No code.

## Tests run

- `packages/ui-native`, all: `Tests  1412 passed (1412)`
- Phone app, all, in three parts: `Tests  816 passed (816)`, `Tests  901 passed (901)`, `Tests  2 failed | 991 passed | 2 skipped (995)`
- `plus.test.tsx` alone: here `Tests  2 failed | 23 passed (25)`, on main `Tests  25 passed (25)`
- Types and lint of both packages: clean
- Seven repairs broken once each in a copy: each turned at least one test red
- A first start of the whole run was stopped, because the shared packages were not built yet. The run above is the one that counts.

## Done when

The brief has no "Done when" list; these are its points.

1. Cause, repair and what is left of the earlier one, every sheet and its focus: done, from the code, the layout engine and tests of my own.
2. Both kinds of sheet at 1, 1.5 and 2 times text: done for the sheet's frame in the layout engine; not on a phone, and not with each sheet's real words.
3. The words, switch on and off: done, 50 cases on both commits.
4. Changed tests compared, each repair broken once: done.
5. Whole run, types and lint: done. The failure was run alone here and on main.

## Known limits

- No phone, emulator or iPhone. What was seen on the emulator is from the other session's hand-over.
- Whether a sheet that opens over the keyboard is calm to look at was not seen by anyone, as far as the hand-over says.

## What is left

- The four stored lines (finding 1), then `plus.test.tsx` once.
- The minors, when someone is next in those files.
