# stack-1224d-fix

Status: finished

Model and effort: the model the brief set, medium effort.
Start: `origin/oracle/stack-1224d` at `7debf0ce3`. Branch: `claude/booking-words-db-step-x1l6jx` (the one this session was given).

## What changed

1. Web night page (`apps/web/app/(consumer)/night/_night/NightView.tsx`): the booking block shows the venue's or
   event's booking note again, under the booking words. With a note and no booking, the words are
   "No table is booked." (the "message or call the venue yourself" sentence is left out). Hidden when called off.
2. Its test (`night/_tests/night.test.tsx`): the first assertion uses a plan with no booking. Added checks:
   the note stays on a booked plan and is gone when the plan is called off (place and event).
3. `supabase/migrations/20261224060100_pxcons2_01_consent_order.sql`: safe to run twice. The new column, the
   backfill and the counter run once, in one block. The index lines use `if not exists` / `if exists`. The
   warehouse view is left alone once it orders by `seq`, so its "changed" time does not move.

## Tests run

| What | Count line |
| --- | --- |
| Web night page tests, including the one that failed (`vitest run "app/(consumer)/night"`) | `Test Files 7 passed (7)` / `Tests 129 passed (129)` |
| apps/api consent database tests (`vitest run consent`) | `Test Files 4 passed (4)` / `Tests 40 passed (40)` |
| apps/api consent unit run (`src/modules/consents/vitest.config.ts`) | `Test Files 1 passed (1)` / `Tests 31 passed (31)` |
| apps/api WhatsApp database tests (`src/modules/whatsapp/vitest.config.ts`) | `Test Files 10 passed (10)` / `Tests 88 passed (88)` |
| pgTAP, the 11 files that mention consents (001, 002, 003, 006, 007, 012, b22_whatsapp, pex_affinity, ps2013, ps204, pt41) | `Files=11, Tests=2584` / `Result: PASS` |
| Web type check (`tsc --noEmit`) | no errors |
| Lint of the night page folder | no errors |
| Web first-screen check | `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/… at 297.2 KB.` |

Database step, run twice; a full dump (schema, data and the warehouse view's rows) after each run:

| Database | Result |
| --- | --- |
| Fresh: all steps before this one, no data, then the step twice | both runs ok; dumps identical (65735 lines) |
| Updated: the same with made-up answers already in it, then the step twice | both runs ok; dumps identical (65746 lines); order by time kept (`1:false,2:true,3:true`); next number 4 |
| All 152 steps, made-up answers, then this step twice more | both runs ok; dumps identical (65868 lines) |

The full suite was not run (brief: only the diff).

## Done when

- Booking note back on the web night page with the new words: done.
- Hidden when called off: done, tested.
- First assertion uses a plan with no booking: done.
- Database step safe to run twice, no data change on the second run: done, shown above.
- Failing test, night page tests, step twice on fresh and updated, consent and WhatsApp database tests, web type
  check, first-screen check: all run and pass.

## Known limits

- The second run prints two "already exists / does not exist, skipping" notices.
- The step's view guard looks for `seq` in the view's definition. A later step that rewrites the view must keep
  ordering consents by `seq`.
- The phone's night screen was not changed or checked; it has its own booking block.
- The other three failures in the review (ranking test data, ranking rights checks, admin un-apply) were already
  on main and are untouched.

## Left

Nothing for this task. Landing is the merge session's job.
