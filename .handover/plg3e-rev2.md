# Hand-over: plg3e rev2 (review, round 1, attempt 1)

Status: finished
Model: Opus 5.5 (opus), effort: high
Branch: claude/plg3e-rev2-a1-n2w1b6 (reviewed oracle/plg3e at bd6e7d51 against main 5f50a40d)

Report: `.review/plg3e-r1.md`, written anew as Round 1. 10 findings: 0 blockers, 2 majors, 8 minors.
Verdict: fix needed.

## The old major (shapes B and C): still open

fix1 walks shape C for rows 1, 4, 5, 6 and 19. On shape B, rows 1 and 6 are not walked: both tests cast a place
vote, and the API refuses every place vote on shape B (409, `apps/api/src/modules/votes/routes.ts:33`, also on main).
They fail on their first run. Row 1 on B also cannot reach `early_agree`: slot answers do not count as "everyone
in has voted". That is a product gap to record as `it.fails`.

fix1's two recorded gaps are both real (checked in the code, also on main):
1. No lock ever writes the winning slot (`lockLoop` never sets `agreed_window`). Wider than the test says: no slot
   result is applied, tie or not.
2. On shape B the fixed place is decided with no limit check. The `it.fails` fails for the right reason.

The driver's direct write to `plan_slot_answers` matches the table, but there is no route to match: on shape B a
friend cannot answer anything through the API.

## Majors

1. Rows 1 and 6 on shape B throw at the place vote (above).
2. fix1 ran none of its 16 new tests; its expected count is wrong (13 plain tests, not 12; at least 2 throw).
   Decision 144 (6) needs the test output in the hand-over.

Old minors 2 to 6 still hold; old 7 is fixed; old 8 noted again (fix1 also ran on Sonnet).

## What ran

- Install, the geo and huddle-engine builds, API typecheck, `eslint test/scenarios`: pass, on the tip and on a
  scratch trial merge with main (clean, not committed, removed).
- `vitest run test/scenarios`: NOT RUN. No Docker daemon here, so no Supabase Postgres. Not counted as passed.

No fixes made (report only). No GitHub Actions. Only `.review/plg3e-r1.md` and this file changed.

## Next

A fix part: rewrite the shape B walks for rows 1 and 6 (slot answers only; row 1 on B as `it.fails`), widen gap 1,
then run `vitest run test/scenarios` on `jenga-cloud` and paste the count lines.

## Founder said

(nothing)
