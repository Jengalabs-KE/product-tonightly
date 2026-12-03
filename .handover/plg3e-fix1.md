# plg3e fix1 hand-over

Status: finished (the new tests were NOT run: no database in this session)
Model: sonnet, effort: medium

## What I did

Review round 1 major: the five walks were shape A only; plan/12 7.2 wants each row on each shape it applies to.

- `driver.ts`: `crew({ shape })` makes shape B (`pick_time`: one place, three slots) or C (`pick_both`), both in the
  open vote. New `Crew.shape`, `Crew.slots`, `Crew.works(who, slotIndex)` (the API has no route for a slot
  answer, so it writes the member's own `plan_slot_answers` row) and `slotTimes()`. `ApiWalk.share` now builds the
  walk with the Plan's shape. The header lists what the clock move does not shift (review finding 7, low).
- New `shapes-bc.test.ts`, on B and C: row 1 (early lock, T3), row 5 (nobody answers: K1 asks the organiser,
  K2 locks as `default_pick`; a friend's slot answer counts as a reply, so `deadline`), row 6 (only the organiser
  answers; Just pick), row 4 (C: place tie, fewer Pass wins; B: slot tie locks at K2), row 19 (C: nothing passes,
  no lock).
- Two recorded gaps as `it.fails`, both found by reading the code:
  1. Row 4, B and C: the engine decides the slot (`decideSlot`, tie goes to the earlier one), but `lockLoop` never
     writes the winning slot, so the table time stays the window start.
  2. Row 19, B: the one place is "decided" by `decidePlan`'s fixed place with no limit check, so a Plan locks on
     a place that breaks a friend's budget cap. A and C refuse.

## Test count lines

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/api typecheck`: pass.
- `eslint test/scenarios` in `apps/api`: pass.
- `vitest run test/scenarios`: NOT RUN (needs the Supabase Postgres container; no Docker here). So
  `shapes-bc.test.ts` and the changed driver are not counted as passed. Expected: 12 plain tests and 3 expected
  fails (two for gap 1, one for gap 2), plus the shape A files unchanged. Run it on the server first. If an
  `it.fails` turns out to pass, the gap is not real: flip it to a plain test.

## What is left

- Run the scenario suite on `jenga-cloud`; fix any assertion the engine reading got wrong (row 1 on B relies on
  "everyone in said In on the one place" raising the early prompt).
- Review minors 2 to 6 (not in this part's scope: "major only").
- Product questions: slot answers have no API route; gap 1 and 2 above need a build part.

## Founder said

(nothing yet)
