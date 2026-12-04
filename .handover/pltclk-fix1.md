Status: finished
Model and effort I ran as: sonnet, medium
What I did: Approvals test now reads the database clock (`clock_timestamp()`) just before and after `createApproval` and asserts the expiry lies in [before + 30 min, after + 30 min].
`sign-in.test.ts` left unchanged on purpose: its `expiresAt` is the access token's expiry, not the database's (evidence below).
No helper file was needed.
Files changed: apps/api/test/contract/places-approvals-system.test.ts, .handover/pltclk-fix1.md. No migration.
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/api typecheck`: the script fails in this cloud session, but not because of my change. `@tonightly/huddle-engine`, `@tonightly/geo` and `postgres` are not installed here (pnpm said "Ignored build scripts: esbuild"), so there are many unrelated TS2307 / TS7006 errors in src/ and services/. `pnpm --filter @tonightly/api exec tsc --noEmit 2>&1 | grep -E "places-approvals-system|sign-in"` printed nothing, so there are no errors in the changed or reviewed test files.
- `pnpm exec eslint apps/api/test/contract/places-approvals-system.test.ts`: pass, no output.
Not run, needs the database:
`TEST_DB_REUSE=1 TEST_DATABASE_URL=<test db> timeout 900 pnpm --filter @tonightly/api exec vitest run test/contract/places-approvals-system.test.ts test/auth/sign-in.test.ts`
(a) Shift the runner clock: in the approvals test temporarily add `vi.spyOn(Date, "now").mockReturnValue(Date.now() - 1000)` (import `vi`). Old assertion would fail by about 1 s; the new one doesn't read `Date.now()`, so it passes. Same shift for sign-in: it passes before and after because its expiry comes from the API process clock (see below). Not committed.
(b) In `apps/api/src/modules/approvals/routes.ts` change `venue_message` minutes from 30 to 31, run the approvals test: it must fail on the `toBeLessThanOrEqual(after + 30 * 60_000)` line. Then restore (`git checkout apps/api/src/modules/approvals/routes.ts`). Never committed.
Self-check against the brief:
- Clock 1 s behind: approvals test no longer reads the runner clock (diff); proof (a) not run here. sign-in: the value is the access token's expiry, computed in the API process from `Date.now()`; the database clock plays no part.
- Wrong window still fails: lower and upper bounds are tight to the database clock; proof (b) not run here.
- No other assertion weakened: the diff changes one assertion, replaced by two stricter ones.
- Typecheck and lint: see above. Both test files "not run, needs the database".
Known limits: Typecheck could not run clean in this container (dependencies not built). Lower bound relies on transaction `now()` being at or after the "before" read, which holds because the read happens first.
What is left or risky: nothing. Evidence for sign-in: `sessions.ts` `issue()` returns `expiresAt` = the earlier of `access.expiresAt` (from `signAccessToken`, `Math.floor(Date.now()/1000) + cfg.accessTokenSeconds`, `tokens.ts:18-28`) and the session end (`now() + memberSessionDays` days from the database). The 900 s access expiry is always the earlier, so the value is the API process's clock; the test's upper bound has no database skew. Note it can still be off by under 1 s from floor rounding, which only makes the value smaller, so the check stays safe.

## Founder said
nothing
