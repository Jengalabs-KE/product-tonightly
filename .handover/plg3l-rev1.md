# plg3l rev1 hand-over

Status: finished
Model: opus, effort: high
Part: plg3l, review round 1, attempt 1
Base: oracle/plg3l at 37842f05 (diff against main at 77790df9)

## What I did

Reviewed `oracle/plg3l` against part 16 of `plan/G3-PARTS.md` (on `oracle/g3split`), plan/12 1.5 and `.handover/plg3l-build.md`. Report only, no fixes. The report is `.review/plg3l-r1.md`.

Result: 12 findings, 0 blockers, 5 majors. Verdict: fix needed.

The majors, in short:
1. The two database tests of the limit rule seed every place at the same price, so they would fail (the 4-of-6 test and the "adding a place asks" test) and two others pass for the wrong reason.
2. The organiser's count never reaches the app (`readPlanView` passes no viewer; the `PlanLoop` contract has no field). Needs a follow-up part allowed to touch `read.ts` and `packages/contracts/src/plans.ts`.
3. The private ask is never delivered: `plan_limit_check` is not in plg3n1's notify catalogue, so notify marks it failed.
4. No ask when a cap is set after the list is built (`putNeeds` does not call `askLimitChecks`). Same follow-up as 2.
5. After a swap the API returns `replacedPitchId: null` and sets status `withdrawn` instead of `replaced`.

Also noted: the part was built without its two dependencies merged (plg3t, plg3n1); merging plg3t will conflict in `addLoopPitch` and `loop.ts`.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo build`: done.
- `pnpm --filter @tonightly/api typecheck`: clean.
- `pnpm --filter @tonightly/api lint`: clean.
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/contract/plans-list.test.ts -t "pure"`: Tests 10 passed | 9 skipped (19).

## Not run

- The 9 database tests in `apps/api/test/contract/plans-list.test.ts` and all of `apps/api/test/contract/plans-lifecycle.test.ts`. No database here: Docker is installed but its daemon is not running. A try at the lifecycle file failed on `connect ECONNREFUSED 127.0.0.1:5432` for all 17 tests, which is "not run", not a code failure. Read closely instead (finding 1). They need a run on `jenga-cloud`.
- No GitHub Actions were run or touched.

## Founder said

(nothing; no message from the founder arrived in this session)
