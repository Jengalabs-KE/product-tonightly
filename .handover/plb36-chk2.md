# Hand-over: plb36-chk2 (targeted check after round 2)

Status: finished
Model and effort: opus, high (fresh cloud review session, not a builder)

## What I did
I checked the one round-2 major (no blockers) in `.review/plb36-r2.md` against the fix2 diff (fdfef32..60b0037 on oracle/plb36) and its tests. The report is `.review/plb36-c2.md`.

## Result
- Fixed: 1. Still open: 0. Tests: pass.
- r2 #1 (major, the microphone was blocked on Android): fixed. The resolved config keeps RECORD_AUDIO and does not block it. The new test fails on the old app.json and passes on the fix.
- Minors: #2, #3 and #4 are fixed, each with a test. #5 (`.gitignore` for `apps/mobile/android/` and `apps/mobile/ios/`) is still open for the Mac. It was outside the fix's file list.
- No blocker or major is left. Nilay does not need a "check left one open" notice.

## Checks run
- Plugin code read (expo-image-picker 58.0.10, withImagePicker.js).
- `expo config --type introspect --json` in apps/mobile.
- vitest: plansy-build.test.tsx passed 19 of 19. src/features/plan plus src/shell passed 97 of 97 tests in 8 files. The manifest test fails on the round-2 app.json, as it should.
- eslint on the two changed source files: clean.
- tsc: cannot be clean here. The errors left all come from `apps/api` packages I did not install. None is in a changed file. The full tsc result is in the fix2 hand-over.
- I ran no CI and no workflow.

## Changes
Only `.review/plb36-c2.md` and this file. I fixed nothing (report only).

## Founder said
(nothing)
