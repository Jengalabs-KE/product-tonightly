# Hand-over: pex50, review round 1

Status: finished
Model: Opus 5.5 (opus), effort: high
Branch: claude/pex50-rev1-a1-xhf700

## What I did

I reviewed `oracle/pex50` (`fb84ca2a..6d17fef8`) against plan row `pex50` and doc 20 (`social_recent`, part 2 time windows, part 7 tables). The report is `.review/pex50-r1.md`. I changed no code.

## Result

- 14 findings: 0 blockers, 2 majors, 9 minors, 3 lows.
- Verdict: **fix needed.**
- Tests: pass. vitest 35 of 35; tsc and eslint clean. The set-up install stopped with `ERR_PNPM_IGNORED_BUILDS` (esbuild build scripts), but the tests ran.
- Both "Done when" lines are met. The switch-off line holds only for the new tool: the older level 3 vendor social pull in `finder/router.ts` is not behind the switch (finding 11, there before this diff).

## The two majors

1. The refresh is a paid step that does not book its cost first. There is no `skipped: budget` path. Fix: use `BudgetPort` from `finder/limits.ts`.
2. `isOptedOut` is optional, so takedowns and opt-outs are ignored if whoever wires the tool forgets it. Fix: make it required, and treat a failing check as opted out.

## For the orchestrator

- The round was earned. The build hand-over has a definition of done mapped to tests, its test output pasted, and known limits.
- Finding 10 is a real gap with no owning row. Doc 20 part 7 gives `pex50` the `social_posts` and `social_accounts` migration and the purge path, but the plan row narrowed the build to the tool alone. Something must own the migration, the database store, the purge path and the wiring before the switch goes on.

## Founder said

Nothing.
