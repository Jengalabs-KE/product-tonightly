# Hand-over: b46buzz rev2 (review round 2)

Status: finished
Model and effort I ran as: opus, high
Branch: the assigned review branch (cloud session); reviewed `origin/oracle/b46buzz` at 99f1741

## What I did

I reviewed the fix for round 1 (part fix1) against `.review/b46buzz-r1.md`. Report: `.review/b46buzz-r2.md`.

- Round 1, major 1 (the hourly run dropped signals seen again after the start of the hour): **fixed**. I re-ran round 1's attack and it holds.
- Round 1, major 2 (a table right on `ranking.buzz_runs`, against the B25 rule): **fixed**. `b25_001` passes 14 of 14, and no role holds any right on the table.
- New in this round: 3 minors, 0 blockers, 0 majors.
  1. New test case 4b fails when the suite runs between 22:00 and 23:59 UTC, because the re-sighting falls on the next Nairobi day.
  2. The migration comment and docs/product/19 promise a retry gives exactly the same labels. Counts that grow after the hour, and late-written signals, still change a retry. The labels do not blink off.
  3. The new filter in `refresh_buzz` cannot use the `observed_at` index, so the hourly job reads the whole table every run.
- Round 1 minors 3 to 10 are untouched and still open.
- Tests: pass. Verdict: minors only. Under decision 144 this ends review; the minors go to OPEN-ITEMS.md.

## Tests I ran (full output summary in the report)

ranking pgTAP 130/130; ranking `test:db` 39/39; ranking unit 85/85; typecheck and lint exit 0 for ranking, ui-web and ui-native; ui-web 294/294; ui-native 348/348; warehouse unit 49 passed; warehouse buzz tests against the database 11 passed; ruff clean; `supabase/tests` 2317 checks with one failure from my auth stub, the same on the pre-fix schema. No CI (rule 11).

Local set-up only (nothing in the repo): Postgres 16 in the container, with pgvector 0.8.7 from the PostgreSQL apt repository (my first try, building pgvector from source, was refused by the permission check). Supabase roles and schemas were stubbed, as in round 1.

## Founder said

(nothing)
