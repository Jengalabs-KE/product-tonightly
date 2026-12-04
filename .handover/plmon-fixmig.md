Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Renamed the buzz tracking-plan migration to 20261207100000_b46_04_buzz_tracking_plan.sql (git mv) so it sorts after main's newest (20261206121200).
Replaced its generated block with the output of `plan:sql`: it now holds the pilot events and the three buzz events. A short header comment was added.
Files changed: supabase/migrations/20261203140000_b46_04_buzz_tracking_plan.sql (removed), supabase/migrations/20261207100000_b46_04_buzz_tracking_plan.sql (new), .handover/plmon-fixmig.md
Wiring files touched: supabase/migrations/20261203140000_b46_04_buzz_tracking_plan.sql (the rename source only; nothing else names it, apart from old hand-overs and reviews, left as they are)
Tests run and result:
- Before the change: `pnpm --filter @tonightly/analytics test`: FAIL, "Tests 1 failed | 101 passed (102)". The failing test was "the newest migration that sets the plan holds exactly this plan". The old block lacked the pilot events.
- After: `pnpm --filter @tonightly/analytics test`: pass, "Test Files 4 passed (4) / Tests 102 passed (102)".
- `pnpm --filter @tonightly/analytics lint` and `... typecheck` run directly: both pass (eslint . and tsc --noEmit, no errors).
- `pnpm turbo run lint typecheck test --filter=@tonightly/analytics`: could NOT run here. Turbo fails with "unable to spawn child process: Exec format error (os error 8)" (the turbo binary does not run on this container). It fails the same way with my change stashed, so it is an environment fault, not the change. I ran the three tasks directly instead (above).
- `bash infra/monitoring/test.sh` (after `git fetch origin oracle/p2stage`): "Result: 39 passed, 0 failed". Parts 1 and 2 ran. Part 3 (real Supabase image) was skipped: it needs the container and there is no Docker daemon here.
- Database test `supabase/tests/g3_pilot_events_test.sql`: NOT run. There is no Docker daemon and no Postgres server here; I did not install one.
Self-check against the brief:
- Old file gone, new file sorts last: `git diff --stat` shows the rename. Newest on origin/main is 20261206121200_g3_01_pilot_events.sql; mine is 20261207100000, later. It is not 20261205140000 or 20261205160000. Main has nothing at or after 20261207100000.
- Block equals trackingPlanSql(): plan.test.ts passes; a diff of the block against `plan:sql` output printed nothing.
- Buzz events: plan.test.ts "covers every event named in docs/product/18" passes. The new file has buzz_label_shown, buzz_sheet_opened and buzz_source_tapped (lines 23 to 25 of the block).
- Pilot events and lock reasons kept: `diff` of g3_01's block against the new block shows only 3 added lines (22a23,25), the three buzz events. So the nine pilot events and the eleven plan_locked.how words are unchanged from g3_01.
- Typecheck and monitoring test pass (see above; typecheck was run directly, not through turbo).
- Files outside the list: `git diff --stat origin/oracle/plmon` shows only the migration rename and this hand-over.
Known limits: The turbo command and the database test could not run here (see above). The `ls supabase/migrations` listing was not pasted; the diff stat and main's tree listing were used instead.
What is left or risky: plan.ts needs no change. The Mac merge seat should run turbo and `supabase/tests/g3_pilot_events_test.sql` where Docker exists. Old reviews and hand-overs still name the old file name (left as they are).

## Founder said
nothing
