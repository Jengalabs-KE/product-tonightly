# Hand-over: plmin1, review round 1

Status: finished
Model: opus (Opus 5.5), effort: high

Reviewed `oracle/plmin1` at a6d6994850a99b7179188e6102a0a5a237121ce5 against `main`. The report is in
`.review/plmin1-r1.md`.

Result: 10 findings: 0 blockers, 1 major, 3 minors, 6 lows. Tests pass. Verdict: fix needed.

- The major is about evidence, not code. The builder's hand-over has no lint run, and its typecheck was not clean. I
  ran both here and both pass, so the next round can close it with a hand-over update alone.
- Minor: the TODO for "keep or cancel?" says to wait for plg3n1, but plg3n1 is already merged. The notification type
  exists.
- Minor: on a plan that is over, the new reset clears a claimed name's token. The card then shows that person as
  "added by" the organiser again.
- Minor: re-open in the last 16 minutes before the table gives a deadline message even when no deadline was asked.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then a build of geo and huddle-engine. Turbo
  cannot start a process in this container.
- `tests/unit/plmin1-fix1.test.ts`: `Tests 9 passed (9)`. With main's three source files: `8 failed | 1 passed (9)`.
  The files were restored afterwards.
- `apps/api` `tsc --noEmit`: pass. `eslint` on the three source files and the test file: pass.
- Not run: the database contract tests (plans-guests, plans-card, plans-cancel). This session has no database.

## Founder said

(nothing)
