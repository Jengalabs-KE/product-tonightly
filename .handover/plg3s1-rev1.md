# plg3s1 review, round 1: hand-over

Status: finished
Model: opus, effort high
Branch: oracle/plg3s1-rev1-a1 (worktree ~/Work/state/wt/plg3s1-rev1-a1). Committed, not pushed (the session brief says the orchestrator reads this folder).
Reviewed: oracle/plg3s1 at 4536ea19 against main 77790df9

## Result

Report: `.review/plg3s1-r1.md`. Verdict: **minors only**. 5 findings: 0 blockers, 0 majors, 2 minors, 3 lows. Tests: pass.

- Minor 1: a member who says Out through `setMyState` keeps their slot taps, and the taps count again when they come back In. `putAvailability` with `cant` clears them, and so does a guest's Out.
- Minor 2: the lock can pick a slot that has already started. `decideSlot` has no "now", and `setSlots` accepts slots before the proposed window.
- Lows: the "A tie, 0 each" line when nobody tapped; the guest tests' "five routes" comments and link-off lists; a `claude/...` branch name in the build hand-over and merge commit.

The earned check (decision 144 (6)) passed.

## What ran

All on my own database `tonightly_plg3s1_rev1` (built by `apps/api/scripts/test-db.sh`, 48 migrations, dropped afterwards). Every heavy command went through the heavy-test gate.
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm turbo run build --filter=@tonightly/api^...`: 2 successful.
- `apps/api/test/contract/plans-slots.test.ts`: 19 passed (19).
- `packages/contracts/test/guests.test.ts`: 5 passed (5).
- Typecheck of `@tonightly/api` and `@tonightly/contracts`: clean. Lint of both: clean.
- Extra, the older tests over the changed code: `test/guests`, `plans-lifecycle`, `plans`, `privacy/no-leak`, `coverage`, `route-table`: 8 files, 64 passed (64).
- Not run: the full API suite and the turbo diff run (the brief says never the full suite). No GitHub Actions.

## Founder said

(nothing)
