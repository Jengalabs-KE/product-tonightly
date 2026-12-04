Round: 1
Findings: 3
Blockers: 0
Majors: 0

Reviewed: `git diff 24bdd68d...ac714b35` (oracle/plmainlo against main): `apps/api/test/contract/linkouts.test.ts` and `.handover/plmainlo-fix1.md`. Read against `apps/api/src/modules/linkouts/visitor.ts`.

Was it earned (decision 144 (6)): yes, with one gap. The builder's brief has a "Done when" list, and the hand-over checks each line. It pastes the before and after count lines of both linkouts test files. Lint and typecheck were not run. The builder's brief asked for typecheck only if `src/` changed, and did not ask for lint. That gap is finding 1. This review ran both to close it (see Tests).

What the change does: the old test froze the app clock at 2 Dec 2026 18:00Z but minted `v` tokens on the real clock. `validExp` refuses an expiry more than 48 hours past the app's `now`, so from about 3 Dec 18:00Z every such token was refused. Each tap then counted as a made-up visitor under the 20-per-network cap, which gave 7, 21 and 21 instead of 6, 30 and 25. The fix mints every token meant to be valid at the app clock (`vFor`). Each such test now also checks that the token was really accepted: the response cookie carries the token's own id with flag "1". This is the right fix. No product code changed, no test was removed or skipped, and every expected count is the same as before. The expired-token test now checks that the token is refused (flag "0", a different id). The "`v` is not a cookie value" test gains a control showing the same token works as `?v=`. That makes both tests stronger. I traced each new check through `identify()`, and each holds for the reason its comment gives.

1. [minor] .handover/plmainlo-fix1.md:16 Lint and typecheck of `apps/api` are not in the hand-over. The changed file is a TypeScript test file under `apps/api`, so both apply to it. The builder followed their brief, which asked for typecheck only if `src/` changed. Suggested fix: run `pnpm --filter @tonightly/api lint` and `typecheck`, and paste the results in the hand-over. This review ran both: see Tests.
2. [low] apps/api/test/contract/linkouts.test.ts:272 `const jar =(await` lost the space before `(`. It is a stray whitespace change on a line that otherwise did not change. Suggested fix: put the space back (`const jar = (await`).
3. [minor] apps/api/test/contract/linkouts-db.test.ts:134 (not changed here; the builder flagged it too) "4 people on one IP count 4" would still pass if every `v` token were refused, because 4 made-up visitors also count 4 under the cap of 20. Today the test is correct, since both sides use the real clock, but it does not prove the tokens are accepted. Suggested fix, in a later part: check the response cookie's flag, as linkouts.test.ts now does, or use more than 20 people.

Not findings, noted for the orchestrator: no code in `apps/` or `packages/` calls `mintVisitorToken` outside tests, so the app does not send `v` yet. That is product scope, not this fix. Production signs and checks the token on the same real clock, so the bug was only in the test.

What this review ran (on ac714b35, from this folder):
- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (esbuild and sharp builds await approval, as before; no tracked file changed).
- `timeout 900 heavy -- pnpm -C apps/api exec vitest run test/contract/linkouts.test.ts`: "Test Files 1 passed (1); Tests 25 passed (25)". The test was run on 4 Dec 2026, after the date when the old test began to fail.
- `timeout 900 heavy -- pnpm --filter @tonightly/api typecheck`: the first run failed only because `@tonightly/huddle-engine` and `@tonightly/geo` were not built (set-up). After `heavy -- pnpm turbo run build --filter=@tonightly/api^...`, `tsc --noEmit` passed with no errors.
- `timeout 900 pnpm -C apps/api exec eslint test/contract/linkouts.test.ts`: no problems (exit 0). This does not catch finding 2.
- Not run: `test/contract/linkouts-db.test.ts`. It is not in this diff, and it needs a database. The builder's pasted run (33 of 33 passed) covers it.

Tests: pass
Verdict: minors only
