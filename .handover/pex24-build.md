Status: started
Model and effort I ran as: fable, high

In progress, pushed early because of the kit check below. Not finished and not blocked.

What is done so far:
- `supabase/migrations/20261206121000_pex_02_dayparts.sql` is written. It applies after all 48 migrations on the
  branch on a local PostgreSQL 16 (pgTAP, PostGIS and pgvector installed in this session; small stand-ins for the
  Supabase schemas). 49 migrations applied, no error.

What is still to do (in this session, now):
- `supabase/tests/pex_dayparts_test.sql` (pgTAP), then run it on the local database.
- `services/ingest/tonightly_ingest/hours.py`, the `hours` command in `cli.py`, `services/ingest/tests/test_hours.py`.
- Ingest lint and pytest, the self-check, and the full hand-over.

## Founder said
- 2026-12-03 14:31 UTC, typed in this session (it reads as an automatic kit check, not Nilay's own words):
  "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished
  or blocked), then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the migration and this hand-over at once. I did not write
  `finished` or `blocked`, because neither is true yet: the work is under way and nothing blocks it. From here I
  commit and push after each file, so the branch never goes 10 minutes without a commit.
