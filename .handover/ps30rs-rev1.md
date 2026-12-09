# Hand-over: ps30rs rev1 (review round 1)

Status: finished
Model and effort: opus, high
Started: 2026-12-09 02:43 UTC

## What I did

Reviewed `oracle/ps30rs` (`1474c66`) against base `e96c908d`. Report: `.review/ps30rs-r1.md`.

- The build removes only the three conflict marker lines from `dummy()` in `apps/admin/test/db/rights.test.ts`. Compared with both merge parents (`f09daa6` ps30, `0d9fafc` main): nothing lost or doubled; each of `advisory.raise`, `advisory.lift`, `handCheck.draw`, `handCheck.record` appears once.
- Repo-wide marker search: no output.
- The contract (`apps/admin/src/contract/admin.ts`) holds all four actions; the SQL function names and argument orders match.
- By reading, the four role gates give `forbidden` to the wrong roles and `not_found` to the allowed ones. The harness's re-applied B21 and ps2011 files do not drop or revoke the ps30 functions.

## Result

Round: 1. Findings: 1 (minor). Blockers: 0. Majors: 0.
Tests: fail, only because there is no database here. Typecheck pass, lint pass, db test not run (`ECONNREFUSED 127.0.0.1:54422`, no Docker daemon).
Verdict: minors only.

Finding 1 (minor, was already on the ps30 side before the merge): `apps/admin/test/db/harness.ts:80` does not load the ps30 advisory migration, so the advisory cases pass only on a local stack where it is already loaded.

## Left for the server

Run `pnpm --filter @tonightly/admin exec vitest run --project db test/db/rights.test.ts` on a local stack that has `supabase/migrations/20261209093000_ps30_advisory.sql` loaded, before the merge.

Note: the brief's context pack names `b86e9f51` as the main parent; the real second parent of `e96c908d` is `0d9fafc`. I reviewed against the real parents.

## Founder said

Nothing. Nilay typed nothing in this session.
