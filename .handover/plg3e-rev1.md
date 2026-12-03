# Hand-over: plg3e rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/plg3e-rev1-a1-riks2s (reviewed oracle/plg3e at 4fc15def)

Report: `.review/plg3e-r1.md`. 8 findings: 0 blockers, 1 major, 5 minors, 2 lows. Verdict: fix needed.

The major: every walk is shape A only. plan/12 7.2 says G10 tests each row on each shape it applies to, and rows 1, 4, 5, 6 and 19
also apply to shapes B and C, which the API serves. If the build brief limited this part to shape A, this drops to minor.

Round 1 was earned: the build hand-over has a self-check, a test per gap, and the test and lint results.
I confirmed builder findings 1, 4 and 5 in the code.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- Built `@tonightly/geo` and `@tonightly/huddle-engine` (turbo would not start here).
- `pnpm --filter @tonightly/api typecheck`: pass.
- `eslint test/scenarios` (apps/api): pass.
- Scenario tests (`vitest run test/scenarios`): NOT RUN. They need the Supabase Postgres container. This session has no Docker
  daemon. Not counted as passed.

No fixes made (report only). No GitHub Actions.

## Founder said

(nothing)
