# Hand-over: pltod rev1 (review of fix1, round 1)

Status: finished
Model: Opus (opus), effort: high
Branch: claude/pltod-rev1-a1-6d00sf
Base: 765dcd6 (oracle/pltod)

## Result

Report: `.review/pltod-r1.md`. Round 1: 2 findings, both low; 0 blockers, 0 majors. Tests: pass. Verdict: minors only.
Under decision 144 a round with no blocker or major and `Tests: pass` ends review.

- fix1 is test-only: one test line in `apps/api/test/contract/wiring.test.ts` and one field in `apps/mobile/src/features/plan/__tests__/fakePlanApi.ts`.
- Both causes confirmed: the pre-fix API test fails at 04:30 Nairobi and the fixed one passes; the pre-fix mobile fake fails at 12:00 too (it lacked `usualDay`, required since e2b56e5).
- API wiring file: 16 of 16 at 04:30, 05:05 and 12:00 Nairobi (Node and Postgres clocks both faked). Mobile plan screens file: 15 of 15 at 04:30 and 12:00.
- Low 1: `apps/mobile/src/features/me/__tests__/b17Fake.ts:163` has the same stale crew shape (no `usualDay`); it does not fail today.
- Low 2: the lost "event later tonight" case at the API layer; still covered in packages/ranking tests.
- The "failed I've paid" flake is noted under `## Notes` in the report.

## How the runs were made

No Docker here, so: Postgres 16.16 with PostGIS 3.4.2, pgvector 0.8.7 and pgTAP from the PGDG apt repository; stand-in auth, realtime, storage and vault schemas; all 56 migrations. Postgres started by hand under libfaketime for each hour. The mobile file also needs `dist` builds of analytics, fixtures and ranking, not only huddle-engine and geo.

## Files changed

- .review/pltod-r1.md (new)
- .handover/pltod-rev1.md (new)

No code changed. Pre-fix test files were checked out only for two runs and restored.

## Founder said

(nothing)
