# Hand-over: pex20 rev4 (review round 4)

Status: finished
Model: opus, effort: high
Branch: claude/pex20-rev4-a1-akhsmb
Report: .review/pex20-r4.md

## Result

Verdict: clean. Findings: 0. Blockers: 0. Majors: 0. Tests: pass. Attacks: 32. Attacks that worked: 0.

- Round 3 major 1 is fixed. On a database with all 49 migrations applied, only the owner (`postgres`) can run
  `private.admin_remove_activity`. That rules out service_role, anon, authenticated, authenticator, PUBLIC, roles
  that inherit, and default privileges.
- Every caller still works without the grant. They are all `security definer` and owned by `postgres`: removal by
  item, by venue (through the place trigger), by domain, and the console's remove.
- The new assert in `001_coverage_test.sql` is real. With the grant put back, it fails.
- `rights.test.ts` is unchanged and passes, 100 of 100. With the grant put back, it fails.
- The database tests that fix3 left pending were run here: pg_prove on 7 files gave 1937 tests, all passing. The
  admin unit tests gave 22 of 22.

## How the scratch database was built

This is for whoever runs the next check. PostgreSQL 16 was on the container. PostGIS and pgTAP came from Ubuntu's
apt. pgvector 0.8.7 came from the PostgreSQL apt repository, because Ubuntu's 0.6 has no `sparsevec`. The database
had stand-in roles and schemas for the hosted platform, and all migrations were applied in name order. The server
ran on port 5183. No shared or live database was touched.

## Founder said

Nothing was said in this session.
