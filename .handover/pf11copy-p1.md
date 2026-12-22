# pf11copy-p1 hand-over

Status: finished
Model: sonnet (claude-sonnet-5-6), effort medium
origin/main: 94c1f241db0c2be9a5e4f303a13243e473af3767

## Result
All 48 migrations that staging lacks ran on a copy. None failed, no rows lost. Staging was only read; the copy is deleted.
Report: `.handover/pf11copy-staging-migrations.md`.

## For the next person
- The staging checkout was at `3d4154c7`; it needs main before a deploy.
- `20261213130000_pt27_save_source_link.sql` has its own begin/commit (worked, but not atomic with its "applied" record).
- Not tested: the app on the new schema, and `deploy.sh rollback --restore-db`.

## Founder said
(nothing)
