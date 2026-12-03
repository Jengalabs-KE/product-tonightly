# plg3r review, round 1: hand-over

Status: finished
Model and effort: opus, high

## What I did

- Reviewed `ad6fffae...96ca10c2` (oracle/plg3r against main). I checked it against the plg3r section of
  `plan/G3-PARTS.md` on oracle/g3split, against `plan/12` (T10, T12, 2.5, 2.7) and against `.handover/plg3r-build.md`.
- Report: `.review/plg3r-r1.md`. 10 findings: 0 blockers, 1 major, 7 minors, 2 lows. Verdict: fix needed.
- The major: re-open refuses from `booked`. The part says that, on a self-route `booked` plan, re-open first gives the
  cancel text for the table and then opens the vote. The builder's test asserts the opposite. The part's own test for
  this is missing.
- Cancel is otherwise to spec: every live state, every timer stopped, one `cancel` change, self-booking text returned,
  agent booking refused with nothing changed. Re-open from `locked` is to spec. D4 is one line.

## What ran

- Install: done. Built `@tonightly/geo` and `@tonightly/huddle-engine` directly, because turbo could not start child
  processes in this container.
- Typecheck of `@tonightly/contracts` and `@tonightly/api`: pass.
- `apps/api/test/contract/plans-cancel.test.ts`: not run to a result. I started a local database with every migration
  applied. All 17 tests then stopped in the shared sign-in helper before any plan code ran. Main's own sign-in tests fail
  the same way here, so this is the container's setup, not the change. I counted it as neither a pass nor a fail and read
  the tests closely instead. The builder's server run passed this file.
- GitHub Actions: none run, none changed. Nothing deployed or sent.

## Founder said

Nothing.
