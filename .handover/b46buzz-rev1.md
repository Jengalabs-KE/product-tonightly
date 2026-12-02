# Hand-over: b46buzz rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5 (opus), effort high
Branch: claude/b46buzz-rev1-a1-sj4m13 (cloud session)

## What I did

I reviewed `origin/oracle/b46buzz` (0f5b23e) against `main` at 66a47eb25: step 3 of B46 buzz (hourly job, discovery writer, label and sheet). Steps 1 and 2 were already on `main`. I reported only and fixed nothing. The report is `.review/b46buzz-r1.md`.

Result: 10 findings, 0 blockers, 2 majors, 6 minors, 2 lows. Tests: fail. Verdict: fix needed.

The two majors:
1. Pinning the hourly run to the start of the hour drops any signal seen again after the hour began. `record_buzz` moves the row's `observed_at` forward, and `refresh_buzz` drops rows newer than `as_of`. I reproduced it: retrying the same hour after a ticket page was checked again turns Selling fast off (labels 1 to 0).
2. `grant select on ranking.buzz_runs to service_role` fails `b25_001_rights_test.sql` check 3 (no rights on ranking tables). The builder did not run the package's full database tests.

## How I tested

This is a cloud container with no Docker. I ran a local Postgres 16 with stubbed Supabase roles and schemas, pgvector 0.8.7 (unpacked from the PGDG package; it has `sparsevec`) and pgTAP, so every migration applied. Unit, typecheck, lint, buzz vitest configs, ranking `test:db`, ranking pgTAP, `supabase/tests` (compared with and without the new migration) and the warehouse buzz tests (unit and against the database) are all listed with counts in the report. The test database is outside the repo, and I stopped the Postgres server I started. No CI was run.

## Left for the next step

- The builder fixes findings 1 and 2. The minors and lows go to OPEN-ITEMS.md if round 2 finds no blocker or major. This is a normal build, so the cap is 2 rounds.
- Before merge, on jenga-cloud: the full ranking `test:sql` and `test:db`, and the warehouse integration suite on the fixture world.

## Founder said

(nothing)
