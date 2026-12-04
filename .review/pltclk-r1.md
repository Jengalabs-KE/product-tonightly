Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] .handover/pltclk-fix1.md:16 Proof (a) is not exact. It does not say where to put the `vi.spyOn(Date, "now")` line, and `mockReturnValue(Date.now() - 1000)` freezes the clock at one value for the rest of the file. The API runs in the same process as the test (`apps/api/test/helpers.ts:137`, `env.app.request`), so a frozen `Date.now` also moves the API's own clock (token signing and checking). Placed before `beforeAll`, it could break sign-in for the test users. Suggested fix: write the exact lines and where they go: `const real = Date.now.bind(Date); const spy = vi.spyOn(Date, "now").mockImplementation(() => real() - 1000);` just before `const before = await dbNow();`, then `spy.mockRestore();` after the last expiry `expect`, with `vi` added to the vitest import.
2. [minor] .handover/pltclk-fix1.md:16,26 The sign-in part of proof (a) proves nothing. With `Date.now` shifted in the same process, the token expiry and the test's `Date.now()` move together, so the test passes by design. The real evidence is in the code, and it holds (see "Sign-in evidence" below). The hand-over also calls it "the API process clock" without saying that this is the runner's own clock. Suggested fix: drop the shift claim for sign-in and point at `helpers.ts:137` (the API runs in the runner's process) plus `sessions.ts:35-37` and `tokens.ts:18-19`.
3. [low] merge commit 3a6b577 The merge message names a `claude/...` branch. Repo rule 8 (decision 146) says no vendor name in commits or branch names. The orchestrator made this commit and named the branch, not the builder. Suggested fix: the orchestrator's merge message should name the part only (for example `Merge part pltclk-fix1 into oracle/pltclk`). The rename at merge to main is already planned.
Tests: pass
Verdict: minors only

## Reviewed
- Commit reviewed: `origin/oracle/pltclk` at 3a6b577 (3a6b5771b036089ef53640fb33022f14080c1911), forked from `origin/main` at 801de84d.
- Diff: `apps/api/test/contract/places-approvals-system.test.ts` (one assertion replaced by two) and `.handover/pltclk-fix1.md`. No product code, no migration, no workflow file, no `main` change.

## Was round 1 earned
- The fix brief has "Done when" lines with a proof for each case: yes.
- The builder ran lint and typecheck and wrote down the result: lint yes ("no output"); typecheck described but not pasted (it failed in the cloud on unbuilt packages; the builder filtered for the changed files). Checked again below.
- Self-check and known limits: present.
- Both database test files named "not run, needs the database": yes.

## Approvals assertion: why the bounds cannot flake
- The insert (`apps/api/src/modules/approvals/routes.ts:21-27`) runs inside `sql.begin` (`apps/api/src/lib/db.ts:23-24`), so `now()` is the start time of that transaction.
- `before` is read with `clock_timestamp()` and its result has come back before the call starts, so the transaction starts later: `before <= now()`. `after` is read once the call has committed and returned: `now() <= after`. All three readings come from the same Postgres server clock. `env.admin` is the same pool as `deps.db` (`helpers.ts:58-73`).
- Rounding: both values go through the same postgres.js `new Date(text)` parse, which cuts microseconds off (checked in Node: `10:00:00.123999` becomes `.123Z`). Cutting off is monotone, and 30 minutes is a whole number of milliseconds, so `trunc(before) + 30 min <= trunc(now() + 30 min) <= trunc(after) + 30 min` always holds. `isoReq` (`db.ts:84-85`) and `Date.parse` keep milliseconds exactly.
- Strictness: the old check had only an upper bound, against the runner's clock. The new upper bound (`after + 30 min`) is as tight, and there is now a lower bound too. A 29-minute window fails the lower bound; a 31-minute window fails the upper bound unless the call takes over a minute. Nothing else in either file changed.

## Sign-in evidence
- `issue` (`apps/api/src/modules/auth/sessions.ts:32-41`) returns the earlier of `access.expiresAt` and the database session end.
- `access.expiresAt` is `Math.floor(Date.now()/1000) + accessTokenSeconds` (`tokens.ts:18-19`). The test sets no `ACCESS_TOKEN_SECONDS`, so it is 900 (`config.ts:81`). The config only allows 60-3600 (`config.ts:124`).
- The session end is `now() + memberSessionDays` days (default 60, `sessions.ts:20`), far later, so the access expiry is always the earlier one.
- The API runs inside the test process (`helpers.ts:137`), so that `Date.now()` is the runner's own clock, rounded down. `expiresAt - Date.now() <= 900000` cannot be moved by the database clock. Leaving `sign-in.test.ts` unchanged is right.

## The fix's "Done when", judged
- Runner clock 1 s behind the database's, both tests pass: met in design (the approvals check reads only the database clock; sign-in never uses the database's value). Proof (a) is written down but not exact (findings 1 and 2). It runs on the server.
- A 31-minute window still fails the approvals test: met. Proof (b) is exact (`routes.ts` `venue_message` 30 to 31, the `toBeLessThanOrEqual(after + 30 * 60_000)` line fails, then `git checkout` the file). It runs on the server.
- No other assertion weakened: met (the diff changes one line into two stricter ones).
- Typecheck and lint of the changed files clean, both database tests named not run: met. Once `@tonightly/geo` and `@tonightly/huddle-engine` are built, the whole API typecheck is clean, so the builder's cloud failure was only the unbuilt packages, as it said.
- Hand-over lists every changed file, says `Status: finished`, pushed: met.

## Checks run
Install: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, done (esbuild and sharp build scripts left unapproved).

Typecheck before building any package: `timeout 900 pnpm --filter @tonightly/api typecheck` failed, last lines:
```
src/modules/plans/tilly-pick.ts(22,89): error TS2307: Cannot find module '@tonightly/huddle-engine' or its corresponding type declarations.
src/modules/plans/timers.ts(18,20): error TS2307: Cannot find module '@tonightly/huddle-engine' or its corresponding type declarations.
../../packages/ranking/src/client.ts(1,43): error TS2307: Cannot find module '@tonightly/geo' or its corresponding type declarations.
[ELIFECYCLE] Command failed with exit code 2.
```
Build the API's workspace dependencies: `timeout 900 pnpm --filter "@tonightly/api^..." run build`
```
Scope: 3 of 24 workspace projects
packages/geo build$ tsc -p tsconfig.build.json
packages/huddle-engine build$ tsc -p tsconfig.build.json
packages/geo build: Done
packages/huddle-engine build: Done
```
Typecheck again: `timeout 900 pnpm --filter @tonightly/api typecheck`: pass
```
$ tsc --noEmit
```
Lint: `timeout 900 pnpm exec eslint apps/api/test/contract/places-approvals-system.test.ts`: pass, no output.

Not run, needs the database: `apps/api/test/contract/places-approvals-system.test.ts`, `apps/api/test/auth/sign-in.test.ts`, and proofs (a) and (b). Not counted as passed; the server database gate runs them.
