# PXSTALETESTS: visible-name test and meetup test

Status: finished

Model: the one the brief set (model names are kept out of the repository). Effort: medium.

## What changed

Tests only. No product code, migration or setting changed. No database step.

1. `tests/unit/visible-name.test.ts`: six lines added nothing a person reads. Each is allowed in its own file only,
   and only as written. All were checked at their line and at their uses:

| File | Name | Why it may stay |
|---|---|---|
| mobile `plan/data/remindSheet.ts` | `tonightly.plan.remind-sheet.<account>` | key in the phone's store |
| mobile `shell/leaving.ts` | `tonightly.leaving` | key in the phone's store |
| mobile `shell/push.ts` | `tonightly.push`, `tonightly.push-stop` | keys in the phone's store |
| web `session/SessionProvider.tsx` | `tonightly.web.answers` | browser key, already allowed in SignIn.tsx |
| web `session/browserKeys.ts` | the pattern `^(tn\|tonightly\|plansy)\.` | picks which keys to clear at sign-out |

   `shell/phoneKeys.ts` lists the phone keys for clearing. It puts its own descriptions beside them, not on screen.
   Renaming a key would lose what people have saved, so none was renamed.

2. `services/scrapers/meetup/tests/test_gate.py`:
   - `test_purge_source_before_the_first_run_stops_it` now expects `purged_sources() == {"scrape:meetup"}`.
     The purge makes the source row on purpose. The other assertions are unchanged. Its note is updated.
   - New `test_takedown_row_alone_stops_it`. The old test was the only one there for "a takedown row and no
     source row". Since the purge now makes the row, this test removes it and checks the gate still stops.

## Failing runs first (origin/main at 232fbb6a3)

```
visible-name:  1 failed | 4 passed (5), six hits, the six lines above
meetup:        FAILED tests/test_gate.py::test_purge_source_before_the_first_run_stops_it
               assert {'scrape:meetup'} == set()
```

## Tests run after

```
visible-name:                       Test Files  1 passed (1); Tests  5 passed (5)
meetup (all of its tests):          77 passed, 1 skipped
meetup test_gate.py:                21 passed
  with the takedown-row check removed from gate.py for one run (not committed):
                                    1 failed (the new test), 20 passed
typecheck, @tonightly/tests:        tsc --noEmit, exit 0 (after building its three workspace packages)
lint, @tonightly/tests:             eslint, no findings
ruff on test_gate.py:               2 findings (I001, ISC004), both also on main's unchanged file; left as they are
```

The skipped meetup test needs `DISCOVERY_TEST_DATABASE_URL`. No full suite, journeys or database tests.

## Done when

| Line of the brief | State |
|---|---|
| Start from current origin/main | Done: 232fbb6a3. |
| Fix the visible-name test; check each allowed name may be shown | Done: all are storage keys or the clearing pattern. |
| Fix the out-of-date meetup test | Done. |
| Never skip, delete or weaken a test | Held. One test added. |
| Run tests and type checks of what changed; show the failing run first | Done: above. |

## Known limits

- `pnpm turbo run typecheck` would not start here (`Exec format error`), so the package scripts were run directly.
- meetup has no Python type check configured.

## What is left

Land the branch. The other faults in pxmainreds (1, 3, 4) are not part of this task.

## Founder said

Nothing typed in this session.
