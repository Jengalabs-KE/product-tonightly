# plg3m3 review, round 1: hand-over

Status: finished
Model: opus, effort: high (fresh review session; it did not write this code)
Attempt 1. Branch: `claude/plg3m3-rev1-a1-r3pbnb`. Base: `oracle/plg3m3` at `cdcea36`.

## Result

Report: `.review/plg3m3-r1.md`. Verdict: **fix needed**. 13 findings: 0 blockers, 3 majors, 7 minors, 3 lows.

The three majors:
1. The part's "Done when" tests (`apps/api/test/contract/plans-repeat.test.ts`) have never run, either in the build session or here.
2. "Same as last time" has no route. `buildRepeatDraft` and `RepeatDraft` exist, but no app can reach them. The plan's file list for this part leaves out `packages/contracts/src/routes.ts`.
3. Two members can repeat the same Plan at once (for example, both tap the K23 prompt), so the Crew gets two live Plans for the same night.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then built `huddle-engine`, `geo` and `contracts`.
- `packages/contracts` `test/plans-repeat.test.ts`: 6 passed (6).
- `apps/api` `test/plans-repeat-time.test.ts` (with `TEST_DB_REUSE=1`): 11 passed (11).
- `apps/api` `test/route-table.test.ts test/coverage.test.ts`: 11 passed (11). This is an extra check that the contract changes still fit the route table.
- Typecheck of `@tonightly/api` and `@tonightly/contracts`: clean. ESLint on the changed and new files: clean.
- **Not run:** `apps/api/test/contract/plans-repeat.test.ts`. It needs the Supabase database, and this session has none (the Docker daemon is not running). I read it closely instead: it covers the plan's cases and is not weakened, but it must be run on jenga-cloud or the Mac.

No CI was run, no workflow was touched, and nothing was fixed (report only).

## Next

- Builder fix round: findings 3 to 6 and 9 to 10 are in this part's files. Run the contract file where Docker is (finding 1).
- Finding 2 (the route) and finding 7 (the engine penalty) need files outside this part's list: a small follow-up part, or a wider file list for the fix round.
- Finding 11: Nilay to confirm the preset ids `dinner`, `drinks` and `picked`.

## Founder said

(nothing typed by the founder in this session)
