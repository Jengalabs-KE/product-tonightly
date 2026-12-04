# Hand-over: pltclk, review round 1

Status: finished
Model: opus, effort: high

Reviewed: `origin/oracle/pltclk` at 3a6b577 (forked from main at 801de84d).
Report: `.review/pltclk-r1.md`. 3 findings: 0 blockers, 0 majors, 2 minors, 1 low. Verdict: minors only.

## What I found
- The approvals test is correct. `before <= now() <= after` holds, because the insert's transaction starts after the `before` read returns and commits before the `after` read. Cutting microseconds off is monotone, so the bounds cannot flake. A 29- or 31-minute window fails.
- The sign-in evidence holds. The value is the access token's expiry, made with `Date.now()` inside the test process (`helpers.ts:137`), so it is the runner's own clock. The database session end is 60 days later.
- Minors: proof (a) is not exact (no placement given, and it freezes `Date.now`); the sign-in half of proof (a) proves nothing.
- Low: the orchestrator's merge commit message names a vendor-named branch (rule 8).

## What ran
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/api typecheck`: failed until `@tonightly/geo` and `@tonightly/huddle-engine` were built (`pnpm --filter "@tonightly/api^..." run build`), then clean.
- `pnpm exec eslint apps/api/test/contract/places-approvals-system.test.ts`: clean.
- Not run, needs the database: `places-approvals-system.test.ts`, `sign-in.test.ts`, proofs (a) and (b).

Files changed: `.review/pltclk-r1.md`, `.handover/pltclk-rev1.md`.

## Founder said
(nothing)
