# Hand-over: plg3i rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), effort high
Branch: claude/plg3i-rev2-a1-iolwrf

What I did: reviewed the round 1 fix on `oracle/plg3i` (29d4ccf..70a755a) as a fresh session. Report: `.review/plg3i-r2.md`.

Result: 4 findings, 0 blockers, 1 major. Verdict: fix needed. Tests: fail (not shown to pass).
- Round 1 major 1 (database tests not run): still open. It is the one major this round. No Docker daemon here either.
- Round 1 major 2 (guest "We're here" with no time guard): fixed. The guard runs under the plan row lock, refuses with 409 and changes nothing. It opens 2 hours before the table time and has no closing limit.
- New minors: the guest "not in" and "not approved" test cases are now also refused by the night guard, so they no longer prove their own rule; and on "when?" plans (shapes B and C) the table time is the window start, not the winning slot.
- New low: the plan-date fallback and the "let through" branch cannot be reached from a shared link.

Tests run here (each under `timeout 900`):
- `apps/api/test/night-window.test.ts` with `TEST_DB_REUSE=1`: pass (7 tests).
- `packages/contracts/test/guests.test.ts`: pass (8 tests).
- Database files: not run (no Docker). They are named in the report.

What is left: run the database test files on jenga-cloud (commands are in `.handover/plg3i-fix1.md`). Then fix the minor test isolation in `guest-routes.test.ts` if wanted.

Note: `pnpm install` stopped at the end with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts), but the packages installed and vitest ran. Nothing was committed from the install.

## Founder said

(nothing in this session)
