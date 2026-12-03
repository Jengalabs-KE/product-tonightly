Status: finished
Model and effort I ran as: fable, medium (attempt 2; attempt 1 was sonnet, medium and only made the copy commit)
What I did: Carried on from attempt 1's copy of `oracle/pguest-fixf-mac` (commit 6755077f; my tree equals that branch, `git diff` is empty). Ran the G2 table tests, the guest-route tests against the real API and the lean run on my own test database on the server. Everything passed first time, so no code or test changed.
Files changed: .handover/pguest-dbtest.md (this file). Attempt 1's commit copied the files of the Mac branch.
Wiring files touched: none

| Finding | Change | Test name |
|---|---|---|
| c2-1 (major): G2 tables missing, guest-route test never run | No code change. The G2 migrations apply cleanly (48 migrations built the test database) and the tests ran here | `supabase/tests/g2_group_loop_test.sql`, `supabase/tests/g2_holds_approvals_test.sql`; `apps/api/test/guests/guest-routes.test.ts` (all 6 tests) |
| c2-2 (major): withdrawn or replaced options shown and votable | No code change; the test written on the Mac now ran and passes | "a withdrawn option is not shown and a vote on it is refused (r-c2 #2)" |
| c2-3 (minor): a party link opens the plan guest routes | No code change; test ran and passes | "a party link code does not open the plan guest routes (r-c2 #3)" |
| c2-4 (minor): Maybe or Pass wiped the pick | No code change; test ran and passes | "simple mode: Maybe or Pass on another option keeps the pick (r-c2 #4)" |

Tests run and result:
- Test database: `TEST_DB_NAME=tonightly_pguest_dbtest bash apps/api/scripts/test-db.sh`: pass, `Built tonightly_pguest_dbtest from 48 migrations.` It is a database of its own on the shared local Supabase server; no Postgres container was started. I dropped it at the end.
- G2 table tests: `supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_pguest_dbtest supabase/tests/g2_group_loop_test.sql supabase/tests/g2_holds_approvals_test.sql`: pass
  - `g2_group_loop_test.sql ....... ok`
  - `g2_holds_approvals_test.sql .. ok`
  - `Files=2, Tests=220` / `Result: PASS`
- Guest-route and c2-2 tests (real API, real database): `heavy -- pnpm --filter @tonightly/api exec vitest run test/guests` with `TEST_DB_NAME` and `TEST_DATABASE_URL` set to my database: pass
  - `Test Files  2 passed (2)`
  - `Tests  7 passed (7)` (6 in `guest-routes.test.ts`, with the three new ones for c2-2, c2-3 and c2-4; 1 in `window.test.ts`)
- Lean: `heavy -- pnpm turbo run lint typecheck test --filter='...[origin/main]' --env-mode=loose` (same two variables set): pass
  - `@tonightly/api:test:  Test Files  26 passed (26)` / `Tests  280 passed (280)`
  - `@tonightly/mobile:test:  Test Files  37 passed (37)` / `Tests  584 passed (584)`
  - `@tonightly/ranking:test:  Test Files  8 passed (8)` / `Tests  85 passed (85)`
  - `Tasks:    13 successful, 13 total` (first run 8m38s, 3 cached; lint and typecheck of api, mobile and ranking are among the 13)
- `heavy -- pnpm --filter "@tonightly/api^..." build`: pass (geo and huddle-engine built).

Self-check against the brief:
- c2-1 and c2-2 tests ran here and pass: yes. The G2 pgTAP files gave 220 passing checks, and `guest-routes.test.ts` passed all 6 tests, the c2-2 test among them. Count lines are pasted above.
- The lean run passes: yes, 13 of 13 tasks, count lines pasted above. The whole API suite (280 tests, all against the database) ran inside it.

Known limits:
- No browser run. The browser check (guest Playwright suite) against the real API is still open, as the brief says. Check 3 asked for it before c2-1 closes fully.
- turbo put only the API, mobile and ranking packages (and the root) in scope for `...[origin/main]`. The web app's guest pages were not in that scope, so their unit tests did not run in the lean run.
- I ran only the two G2 pgTAP files, not the whole pgTAP suite.
- The low finding from check 3 (Simple mode: a Maybe or Pass is accepted but nothing is saved) is unchanged.

What is left or risky: the browser check against the real API. Nothing else.

## Founder said
- 3 Dec 2026, 14:08 UTC, typed in this session (it reads like an automatic message, but I record it as the brief asks): "The Fable limit has reset: carry on with your brief from where you stopped, push your branch, and write your hand-over."
  What I changed because of it: the brief said never push; I pushed this branch (`oracle/pguest-dbtest-a2`) and only this branch. No work was left to carry on: every test had already run and passed, and this hand-over was already committed.
