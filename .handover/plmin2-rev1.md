# Hand-over: plmin2 rev1 (review, round 1)

Status: finished
Model: Opus 5.5, effort: high

## What was reviewed

`oracle/plmin2` at 2dbdde28 (diff `origin/main...2dbdde28`, forked from main at 801de84d), and the part hand-over `.handover/plmin2-fix1.md`.

## Result

Report: `.review/plmin2-r1.md`. 9 findings: 0 blockers, 2 majors, 3 minors, 4 lows. Tests: fail. Verdict: fix needed.

- Major 1: fixes 4, 5, 10 and 11 have no test at all, and fix 12 is tested only through its helper; the build's "Done when" line "each code fix has a test that failed before" is not met.
- Major 2: the new `tests/unit/linkouts-minor.test.ts` imports `hono`, which the tests package does not depend on, so `@tonightly/tests` typecheck fails (TS2307). The build ran no lint and no clean typecheck.
- Minors: finding 6's new limit test cannot fail (the client slices to the limit); the bot pattern also catches real people in LinkedIn, Pinterest and X in-app browsers; finding 5's Simple-mode half is not fixed or named.
- The code of fixes 4, 5, 9, 10, 11 and 13 is otherwise right against the SQL and the existing rules.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`; built `@tonightly/huddle-engine`, `@tonightly/geo`, `@tonightly/contracts` (turbo could not spawn here, so `pnpm --filter ... run build`).
- `tests/unit/linkouts-minor.test.ts`: 6 passed (6).
- `apps/api/src/modules/ask/test/catalog-search.test.ts`: not run, no Docker daemon or Supabase database in this container.
- `@tonightly/api` typecheck: pass. `@tonightly/tests` typecheck: fail, 1 error (major 2). eslint on all six changed files: pass.

## Notes

- The first commit of this hand-over carried the full model id on its model line; it was shortened in this version. No force-push, so the earlier text stays in that commit.
- No files outside `.review/plmin2-r1.md` and this hand-over were changed or committed.

## Founder said

(nothing)
