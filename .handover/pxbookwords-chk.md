# pxbookwords-chk

Status: finished

Effort: high. The model is the one the brief set; it is not named in this repository.

Result: fix needed. 0 blockers, 2 majors, 8 minors. The review is in `.review/pxbookwords-r1.md`.

## Read first

1. Major: the booking step of a plan still voting says "The plan books once the Huddle has a winner." With the switch off nothing books.
2. Major: a decided place with no number. The result says the message and the call script are written; the panel then has neither, and only Close. On main too.
3. The cut button: the 8 points are safe and end a cut of up to one pixel. They probably do not explain a cut that a person could see. That needs a look on an Android phone.
4. The test-mode variable is in no build file or script. Variables kept with the build service can't be seen from here: look there once before the friends build.

## What changed

Only two files: this one and `.review/pxbookwords-r1.md`. No code.

## Tests run

Whole run, once, in a clean copy of exactly 7b69d5b4643b1f2979ad3998f6efaba8bbab0aa8:
- Phone app, part 1: `Test Files  89 passed (89)`, `Tests  1247 passed (1247)`
- Phone app, part 2: `Test Files  88 passed (88)`, `Tests  1444 passed | 2 skipped (1446)`
- `packages/ui-native`: `Test Files  31 passed (31)`, `Tests  1409 passed (1409)`
- Types and lint of both: exit 0, four times.

A first start of this run was stopped and is not counted: the shared packages were not built yet, so its files could not load.

My own checks, not kept in the repository:
- The walk, on this commit and on main: `Tests  24 passed (24)` each. Switch on: 106 states, all the same.
- 30 breaks of the new guards: 24 went red, 6 stayed green (finding 8). A first round of these was thrown away: a saved copy of the code hid the breaks.
- The sheet's boxes in the phone's layout engine: 8,640 cases. The tiles' words in the real font: no word breaks.

## Done when

- Point 1, the walk with the switch off: done. Findings 1, 2, 7, 9 and 10.
- Point 2, switch on as on main, sending left alone: done, no difference found.
- Point 3, sheets, tiles, keyboard, the cut button, the test-mode variable: done, from code, layout engine and font. Findings 3, 4 and 5.
- Point 4, changed tests and breaking each guard: done. Finding 8.
- Point 5, whole run with types and lint: done, no failure, so nothing was run again on main.

## Known limits

- Nothing was tried on a phone.
- The walk with the switch on used a port that says it is live, not the real live route with its server calls. The files of that route are unchanged.
- The keyboard numbers of finding 4 assume a keyboard of 42% of the screen's height.
- Finding 5 (iPhone) was read from the code only.

## Left

- The two majors, for the builder.
- A look on an Android phone at "Join with a code" with the keyboard up, at normal and larger text.
