# pxtrue1-chk2

Status: finished
Ran as: opus, effort high
Kind: review, round 2 of 2. Report only.

## Result

May `a7d190229` land: **yes**, with the rows of the report in `docs/OPEN-ITEMS.md`. Blockers 0, majors 3, minors 7. The booking switch must stay off until the three majors are closed.

- Majors 1 to 4 and minors 1 to 6 of round 1 are closed.
- Majors left, none of which people meet today: an offer that changes under the finger (`main` too); "Let's re-plan." while our desk has the request (from this work); "Booking request sent." for an own booking (`main` too, switch on only).

## What changed

Two files: `.review/pxtrue1-r2.md` and this one. No product code.

## Tests run

| What | Count |
| --- | --- |
| Whole phone app, once, with nothing beside it | `Test Files  197 passed (197)`, `Tests  3335 passed \| 2 skipped (3337)`, `Duration 500.00s` |
| API, two files on a throw-away database | `Test Files  2 passed (2)`, `Tests  90 passed (90)` |
| New phone tests on the start code, six files | `Tests  91 failed \| 233 passed (324)` (red is right here) |
| New API tests on the start code, one file | `Tests  2 failed \| 50 passed (52)` (red is right here) |
| One change taken out at a time | 18 runs; 17 red, 1 not, which has no effect (in the report) |
| The four small fixes tried, plan and night tests | `Tests  1 failed \| 873 passed \| 2 skipped (876)`; the one red is an older test with the old words in it |
| What the phone says, printed | 352 cases in four places. The rows of the desk and of a changed plan with the switch off were run twice, as my first set-up left the server's note out |

## Done when

- Report pushed: yes, `.review/pxtrue1-r2.md`.
- No test runs any more: yes. The throw-away copies and the database are gone.

1. Points of round 1 by their triggers: done.
2. Every state, organiser and friend, switch on and off, all places, words for a screen reader: done.
3. Late reads, taps during a read, a changing offer, a lost line: done.
4. Switch untouched, list of what people can notice: done.
5. New tests red without their change, older ones none weaker, whole phone app once: done.

## Known limits

Made-up data and servers. Not on a real phone, with a real screen reader or on the real server. Types and lint not run again.

## What is left

For the orchestrator: land it with the rows. Then a small repair for the three majors before the switch goes on.
