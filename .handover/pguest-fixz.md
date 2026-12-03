Status: finished
Model and effort I ran as: fable (claude-fable-5-2), medium
What I did: Ran the guest page `/p/<code>` in a browser against the real API and a real database, with a new
repeatable Playwright spec and seed. The run found one major: on a locked or RSVP plan a guest could not join,
say in or out, or add a name. Fixed in the guest routes, with tests that fail before and pass after.

Files changed:
- apps/api/src/modules/guests/routes.ts (the fix)
- apps/api/test/guests/guest-routes.test.ts (2 new tests, 1 changed)
- apps/api/test/guests/e2e-seed.ts (new: seed for the browser run)
- apps/web/app/(guest)/_e2e/real-api.playwright.config.ts (new)
- apps/web/app/(guest)/_e2e/guest-real.e2e.ts (new: the spec; how to run it is at its top)
- packages/contracts/src/guests.ts (comment only: when a plan takes what)
- .handover/pguest-fixz.md (new)

Wiring files touched: none

## What the run found

| # | Level | What | Fixed | Test |
| --- | --- | --- | --- | --- |
| 1 | major | On the real API a locked plan refused a guest's join, in or out and name (409 `plan_closed`). The page's "It's on" and "You're invited" screens have only those buttons, so they did nothing. An RSVP plan (shape D) is locked from the start, so its guest link never worked. The mock allowed all three, which is why the mock suite never saw it. Members may already answer after a lock (`setMyState`). | Yes. Join, in or out and name are taken while the plan is gathering, voting, locked, booking or booked. Votes are still taken only while it is open. After `happened` nothing changes. "Out" on a decided plan no longer deletes the guest's pick (the votes are the plan's record). | Browser: the two "RSVP plan" tests in `guest-real.e2e.ts` (2 failed before, pass after). API: "a locked plan still takes in or out, a name and a new guest..." and "an RSVP plan is locked from the start..." (2 failed before with `This plan is decided. Answers are closed.`, pass after). |
| 2 | low, not fixed | Options given in one call ("use these 3") share one creation time, so the API orders them by id, not in the organiser's order. The order is stable and the same for guests and members (every list uses `created_at, id`). The fix is in `apps/api/src/modules/plans/routes.ts` or the pitches table (a position), both outside my files. | No | The spec checks options by name, not by letter. |
| 3 | risk, not fixed, for the check to judge | Every guest call reaches the API from the web server's address, so all guests share one rate-limit bucket (`read` 600 a minute, `write` and `vote` 120 a minute, `apps/api/src/lib/limits.ts`). An open page reads 4 times a minute, so about 150 open guest pages, or one noisy caller of `/guest-api/<code>`, fills it; then every guest sees "We can't open this right now" for up to a minute. Found by reading, not by the run (the run stayed far under the limits). A fix needs a decision: the web passes the guest's address on and the API trusts it only from the web server (`apps/api/src/lib/http.ts`, config, deploy settings; outside my files). I judged it not a blocker for a small pilot. | No | none |

No blocker was found. Everything else the spec covers worked on the real API first time.

Tests run and result (all on a throw-away copy of `origin/main` 7cf1cff0 with this branch's files laid over it;
heavy commands through the heavy gate):
- Database: `TEST_DB_NAME=tonightly_pguest_fixz_a1 bash apps/api/scripts/test-db.sh`: `Built tonightly_pguest_fixz_a1 from 48 migrations.`
  It is a database of its own on the shared local Supabase Postgres container (Docker is on this server, so no
  stand-ins were needed). Differences from hosted Supabase: the `auth`, `realtime` and `storage` schemas are copied
  as structure only, and no Auth, Realtime or Storage service runs. The guest routes use none of them.
- New real-API spec, 390 and 1440 wide: `npx playwright test -c "app/(guest)/_e2e/real-api.playwright.config.ts"` in `apps/web`: pass.
  ```
  ✓  19 [desktop-1440] › ... › an unknown code shows the link-gone page (299ms)
  ✓  20 [desktop-1440] › ... › a wrong token shows the message and no plan data; starting again opens the plan (574ms)
  20 passed (25.4s)
  ```
  The API ran as `tsx src/server.ts` on port 5183 and the built web app (`next start`) on 5184, mock off.
- Existing mock suite: `GUEST_E2E_PORT=5180 npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off`:
  first run `1 failed, 21 passed` (the page-weight test at 390: 641,333 bytes against its 614,400 line); the same
  test alone 3 times at each width: `6 passed`; the whole suite twice over: `44 passed (36.5s)`. See known limits.
  Port 5180 because another session's server holds 5186 and the config would have reused it.
- `pnpm --filter @tonightly/api exec vitest run test/guests --reporter=verbose` on that database: pass.
  ```
  Test Files  2 passed (2)
       Tests  9 passed (9)
  ```
  Before the fix, same command, new tests with the old routes: `Tests  2 failed | 7 passed (9)`.
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors).
- eslint of the touched paths: `@tonightly/api` `src/modules/guests test/guests`, `@tonightly/web` the two new
  `_e2e` files, `@tonightly/contracts` `src/guests.ts`: pass (no output). Also `pnpm --filter @tonightly/web typecheck`: pass.

Self-check against the brief:
- The guest page joins and votes through the real API in both modes, and the vote survives a reload: yes. Tests
  "Simple mode: a stranger sees the plan, joins with one tap, and the pick survives a reload" and "Open mode: In,
  Maybe and Pass are saved on each tap and survive a reload". Each also reads the API directly with the guest's
  token and finds the same pick or votes.
- A withdrawn pitch is not shown and an unknown code shows the link-gone page: yes. The seed withdraws one option
  on each plan; the page source does not contain its name. "an unknown code shows the link-gone page" passes.
- The existing mock guest suite still passes: yes, with the one flaky weight check noted below.
- The guest API tests pass on a database with the G2 migrations: yes, 9 of 9 (7 before, plus 2 new).
- Each blocker or major the run found is fixed with a test: yes, one major, the table above.
- No file outside the list changed and no stand-in or `.maincopy` is committed: yes. `git diff --stat origin/oracle/pguest HEAD`
  lists only the 7 files above; `git status` is clean; `.maincopy` and the database are removed
  (`select count(*) from pg_database where datname = 'tonightly_pguest_fixz_a1'` gives 0); no server of mine is left running.
- The hand-over says `Status: finished`, says how far behind `main`: `origin/oracle/pguest` is 52 commits behind
  `origin/main` and 26 ahead (`git rev-list --left-right --count origin/main...origin/oracle/pguest`). Committed,
  not pushed: the launch line says the orchestrator reads this folder and this session never pushes.

Known limits:
- Everything ran on `origin/main` plus this branch's files, not on this branch alone (it lacks the G2 migrations).
  The files to lay over `main` are now six: the two guest-route files, `e2e-seed.ts`, the two new `_e2e` files and
  `packages/contracts/src/guests.ts` (same as `main` but for the comment).
- The mock suite's page-weight check failed once in five runs at 390 wide on the `main` copy (641 KB against a
  600 KB uncompressed line), and passed the other four. I changed no page code. The page on `main` sits close to
  that line; I did not loosen the test.
- A plan locked by a real vote was tested through the API tests (status set in the database, as the earlier tests
  do), not in the browser. The browser run covers the locked state with an RSVP plan made through `createPlan`.
- The real-API spec needs the local database stack and a built web app; it is not part of any automatic run.
- Not covered in the browser on the real API: a plan that is full, a link switched off, approval needed, time
  slots (shapes B and C, which the page does not have yet).
- The mock joins a guest as "invited"; the real API joins them as "in". The page ends in the same state either
  way, because every first tap is a join followed by an answer or a vote.

What is left or risky: findings 2 and 3 in the table (both outside my files; 3 needs a decision before a public
launch). The targeted check should look at finding 1's rule (answers until `happened`) since it changes what the
contract comment said. Nothing else.

## Founder said
nothing (the only message typed in this session was the launch line: "Read
/home/ubuntu/Work/state/orchestrator-state/orchestrator/state/runs/pguest-fixz-a1/brief.md and follow it exactly.",
3 Dec 2026)
