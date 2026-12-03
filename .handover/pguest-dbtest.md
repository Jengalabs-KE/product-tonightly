Status: finished
Model and effort I ran as: fable (claude-fable-5-2), medium
What I did: Copied the two guest-route files from `oracle/pguest-dbtest-a2` (commit 47767318), nothing else.
Ran them on a throw-away copy of `origin/main` (7cf1cff0) with an own database on the shared local Supabase server.
All tests passed first time; no code change was needed after the copy.

Files changed:
- apps/api/src/modules/guests/routes.ts
- apps/api/test/guests/guest-routes.test.ts
- .handover/pguest-dbtest.md (new)

Wiring files touched: none

Tests run and result (all in `.maincopy`, heavy commands through the heavy gate):
- `TEST_DB_NAME=tonightly_pguest_dbtest_a3 bash apps/api/scripts/test-db.sh`: pass.
  `Built tonightly_pguest_dbtest_a3 from 48 migrations.`
- `supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_pguest_dbtest_a3 supabase/tests/g2_group_loop_test.sql supabase/tests/g2_holds_approvals_test.sql`: pass.
  ```
  supabase/tests/g2_group_loop_test.sql ....... ok
  supabase/tests/g2_holds_approvals_test.sql .. ok
  All tests successful.
  Files=2, Tests=220,  1 wallclock secs
  Result: PASS
  ```
- `pnpm --filter @tonightly/api exec vitest run test/guests --reporter=verbose` (with `TEST_DB_NAME` and `TEST_DATABASE_URL` set to that database): pass.
  ```
  ✓ guest routes > join gives a token once; the card needs it for names; a wrong token is 401; an unknown link is 404
  ✓ guest routes > simple mode: In is the pick and moves; Out clears the pick and the guest stops counting
  ✓ guest routes > rename, a bad option and a locked plan
  ✓ guest routes > a withdrawn option is not shown and a vote on it is refused (r-c2 #2)
  ✓ guest routes > a party link code does not open the plan guest routes (r-c2 #3)
  ✓ guest routes > simple mode: Maybe or Pass on another option keeps the pick (r-c2 #4)
  ✓ test/guests/window.test.ts > windowOf > turns a Postgres range into ISO times
  Test Files  2 passed (2)
       Tests  7 passed (7)
  ```
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors, exit 0).
- `pnpm --filter @tonightly/api exec eslint src/modules/guests test/guests`: pass (no output, exit 0).
- Set-up: `pnpm install --frozen-lockfile --prefer-offline` ended with the known ERR_PNPM_IGNORED_BUILDS message
  (esbuild, sharp build scripts); the install itself completed. `pnpm --filter "@tonightly/api^..." build` built
  `packages/geo` and `packages/huddle-engine`.

Self-check against the brief:
- Only the listed files differ from `oracle/pguest`: `git diff --stat oracle/pguest` gives
  ```
   .handover/pguest-dbtest.md                |  6 ++++++
   apps/api/src/modules/guests/routes.ts     | 16 ++++++++++------
   apps/api/test/guests/guest-routes.test.ts | 27 +++++++++++++++++++++++++++
   3 files changed
  ```
  (the hand-over line count grows with this commit). Before the copy both code files on `oracle/pguest` equalled
  `origin/main` (empty `git diff --stat origin/main oracle/pguest -- <the two paths>`).
- Withdrawn options not shown, vote refused: test "(r-c2 #2)" passes on the real database.
- A party link does not open the plan guest routes: test "(r-c2 #3)" passes.
- Maybe or Pass keeps the pick: test "(r-c2 #4)" passes.
- G2 tables work: pgTAP 220 checks pass in the two files; `test/guests` 7 of 7.
- Typecheck and lint of the touched paths pass: output above.
- `.maincopy` and the test database are removed: `git worktree list` no longer lists `.maincopy`; `git status` is
  clean (no untracked files); `select count(*) from pg_database where datname = 'tonightly_pguest_dbtest_a3'` gives 0.
- Hand-over says `Status: finished` and is committed: this commit.

Known limits:
- The tests ran on `origin/main` (7cf1cff0) with the two files laid over it, not on this branch alone, because
  `oracle/pguest` lacks the G2 migrations. The fixes are not proven on `oracle/pguest` by itself.
- Check c3 (c2-1) stays partly open: the browser suite against the real API was not run here.
- Only the tests the brief names were run; not the full suite or the lean run.

What is left or risky: the browser suite against the real API (check c3, c2-1). Nothing else.

## Founder said
nothing (the only message typed in this session was the launch line: "Read
/home/ubuntu/Work/state/orchestrator-state/orchestrator/state/runs/pguest-dbtest-a3/brief.md and follow it exactly.",
3 Dec 2026)
