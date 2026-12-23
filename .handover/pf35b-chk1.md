# pf35b-chk1: check of fix 1 (from "It's on" to a booked table)

Status: finished

Run as: the model on the brief's Model line, effort high (model names are not written into repo files). No helpers or sub-sessions.

## Result

**Ready to land. Blockers 0, majors 0, minors 3.** The report is `.review/pf35b-c1.md`.

- Checked `organizer-booking-flow-merge-pb6ni5` at `1d868742e`, merged locally with `main` at `f58ce8595618f53070db215cbc946f4d01a6e902`. Not pushed.
- The major is closed. When a tap saves nothing, the reason shows beside the buttons, with the new number in it.
- The six minors of round 1 are closed.
- New minors: on small phones the reason can be hidden when the page is scrolled to its very bottom (`main` is worse there); "They already said yes" stays on when the time moves; no test for a place or time that moves just before the tap.

## What changed

Two files on this branch: this one and `.review/pf35b-c1.md`. No code.

## Tests run

On the merge.

```
Web:            Test Files  160 passed (160)
                Tests  2540 passed (2540)
First screens:  63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB. Budget kept.
Agents:         Test Files  51 passed (51)
                Tests  2377 passed (2377)
Tests package:  Test Files  1 failed | 25 passed (26)
                Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
Journey:        18 passed (1.7m)
API, 12 files:  Test Files  12 passed (12)
                Tests  203 passed (203)
```

Type checks of web, agents and tests: clean. Lint of the changed folders: clean.

The one failure, `tests/unit/visible-name.test.ts`, is the same on `main`, with the same six lines. A first run of the tests package also had two time-outs while the local database was starting. They passed when run again without that.

## Done when

- **The major is closed:** yes, shown in a real browser.
- **Nothing broke:** yes, nothing found.
- **Tests of each changed package (web, agents, tests):** run whole. One failure, also on `main`.
- **Type checks:** pass.
- **First-screen check:** pass.
- **The sha of `main`:** in the report and above.
- **Report only, counts and "Tests:" at the top:** yes.

## Known limits

- Not run: the rest of the API's tests (no API file changed), the phone app, a real phone, Safari, GitHub Actions.
- The small-phone table uses a made-up refusal. The two-table refusal itself was also tried with two real bookings on the test database.

## What is left

- The orchestrator lands the branch. The three minors can wait for a later task.
