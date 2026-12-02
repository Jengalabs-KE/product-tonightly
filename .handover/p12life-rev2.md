# Hand-over: p12life-rev2 (review round 2)

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high
Branch: oracle/p12life-rev2-a1 (server; committed, not pushed)
Reviewed: the fix since round 1 (`git diff fe25612..789d325`: `apps/api/src/worker/handlers.ts`, `apps/api/test/contract/plans-lifecycle.test.ts`, `.handover/p12life-fix2.md`), on `oracle/p12life` at 789d325.

## Result

Report: `.review/p12life-r2.md`. Round 2, 13 findings: 0 blockers, 0 majors. Verdict: minors only. Tests: pass.

- **r1 major 1 (K2 never locks): fixed, with a test.** `plan_lock_confirm` is now in `TIMER_JOBS` and runs `evaluatePlan` with the timer's expected version. The new test ticks the worker at K1 (Plan stays open, organiser gets `plan_lock_prompt`), then at K2 (Plan locks, `default_pick`). I removed the `TIMER_JOBS` line on a scratch copy and the test failed (`expected 'voting' to be 'locked'`), so it tests the fix.
- **r1 major 2 (full tests and lint on the final commit): not done by the builder, but the risk is closed.** I ran them myself (below). Logged as minor 1.
- What the fix could break: I checked that nothing else bumps `state_version` on a group-loop Plan without writing new timers (votes and new options do not bump it; mode, slots, deadline and re-open re-write the timers), so the K2 timer is not left stale in normal use. A late K1 timer after K2 locks by itself and the K2 timer then sees a closed Plan. When everyone passes, K2 only prompts, as the spec says. Nothing broken found.
- New: 3 lows (unused `lock_confirm` trigger, K2 `deadline` reason untested, vendor name in cloud branch names; that last one is the orchestrator's naming).
- Carried: r1 minors 3 to 10 and low 11 are untouched and listed again as 5 to 13, so they reach OPEN-ITEMS.md. Minor 5 (the open-vote line kept after a `default_pick` lock) now happens in normal use, since K2 really fires.

Done when: each lifecycle route has a contract test (except the head count, co-organiser and preview paths, finding 12); opening the vote turns picks into In votes, nobody counted twice (test); everyone passing gives no winner (test); a vote after lock is refused (test).
Build brief Rule lines (from the g3a brief): zero spend, yes; no GitHub Actions or workflow changes, yes; no personal data, yes; no AI credit in the fix commits, yes (but see finding 4 on branch names); G2 schema and huddle engine v2 not merged into this branch, yes; works against them, yes (suite passes on the integration copy).

## Checks that ran (server, every heavy command through the heavy gate)

Integration copy in a scratch worktree at 789d325 + `supabase/migrations` and `supabase/tests` from `oracle/p11schema` + `packages/huddle-engine` from `oracle/p9huddle`; nothing committed from it. Own database `tonightly_p12life_rev2` ("Built tonightly_p12life_rev2 from 43 migrations.").
- `pnpm install --frozen-lockfile`: pass. Workspace packages built with `pnpm --filter @tonightly/<pkg> run build` (geo, fixtures, analytics, huddle-engine, ranking).
- API `pnpm exec tsc --noEmit`: pass (exit 0, no errors).
- Full API suite, `pnpm exec vitest run` in apps/api:
  ```
  Test Files  15 passed (15)
       Tests  165 passed (165)
  ```
- `pnpm exec eslint .` in apps/api and in packages/contracts: exit 0, no findings.
- Mutation check of the new test (above): fails without the fix, passes with it.
- No CI run (rule 11).

## Next

No blocker or major, so review ends (normal build, round 2). The minors and lows go to OPEN-ITEMS.md. Merge order stays: p9huddle and p11schema first, then p12life; re-run the API suite on main after that.

## Founder said

nothing
