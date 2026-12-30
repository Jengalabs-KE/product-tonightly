# pxtrue1-rev: check of pxtrue1, round 1 of 2

Status: finished

Ran as: opus, effort high. No helper sessions.
Branch: the one this session was given. Its name begins with a vendor's name (repo rule 8); it was not mine to change.

## In short

`3007f0d4a` may land: **yes**, together with the rows at the end of `.review/pxtrue1-r1.md`. Blockers 0. Majors 4, none from this work, all on `main` too. Minors 7.

**The booking switch must stay off until majors 1 to 3 are closed.** The work takes out the row that said so, and the new rows put it back.

## What changed

Two files only: `.review/pxtrue1-r1.md` and this one. No code. Fixes were tried in a throw-away copy.

## Tests run

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files  195 passed (195)`, `Tests  3121 passed \| 2 skipped (3123)` |
| Whole web app, once | `Test Files  233 passed (233)`, `Tests  3116 passed (3116)` |
| Web page size | `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/<id> at 299.8 KB`; `/me/privacy: 294.9 KB of 300.0 KB` |
| New phone tests on `main` | `Tests  35 failed \| 1 passed (36)` |
| One repair taken out at a time, phone | 16 of 19 red |
| The same, website | 3 of 3 red |
| Own probes: 27 states, two people, switch on and off | `Tests  108 passed (108)` |
| Types and lint | no errors |

Two starts do not count, both my own set-up: one phone run before the shared packages were built, and one web run called the wrong way.

## Done when

- **The report is pushed:** yes, `.review/pxtrue1-r1.md`.
- **No test runs any more:** yes, looked up.
- **Point 1, the table and the buttons:** done, all 27 states.
- **Point 2, contacts on the website:** done, closed.
- **Point 3, new tests red, older ones none weaker, both apps once:** done. Three repairs have no red test (minor 4).

## Known limits

Not on a real phone, not with the real API or a database. The server's rules were read, not run.

## What is left

- The one who lands it: put in the rows.
- The builder, or a next piece: majors 1 to 4. Fixes for 1 to 3 were tried and work.
- Round 2, if the builder changes anything.

## Founder said

Nothing in this session.
