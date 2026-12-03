Check: pguest targeted, after fixf (head 61e1ab5)
Reviewer: opus, high
Result: not clean

The fix did what it could without a database. Findings 2, 3 and 4 from check 2 are fixed in the code, and each has a new test. The merge with main brought in the G2 migration, so the code problem behind finding 1 is gone. But no test that touches the database has run yet: not the guest-route tests, not the three new tests, and not the browser suite against the real API. Check 2 said finding 1 closes only when those runs pass, so it stays open until the server runs them.

| Finding | Severity | Fixed / still open / new | Evidence (file:line or test output) |
|---|---|---|---|
| c2-1 G2 tables missing; guest-route test never run; no browser run against the real API | major | Still open (the run is all that is left) | The code part is fixed. The merge 3d8443a brings in `supabase/migrations/20261204130000_g2_01_group_loop.sql`. It adds `plan_guests` (line 105) with every column the handlers use: `kind`, `first_name`, `token_hash`, `they_know`, `state`, `joined_via`, `join_approved`, `answered_at`, `updated_at`. It adds `votes.guest_id` and `votes.kind` (lines 157–158), `via 'guest_page'` (line 159), `votes_pitch_guest_key` (line 168, which the Open-mode upsert needs), and `plans.mode` and `plans.shape` (lines 17–18). So the 500 on `/p/<code>` that check 2 described can no longer happen. What is still missing: `pnpm --filter api test:db` (with `apps/api/test/guests/guest-routes.test.ts`) and the guest Playwright suite against the real API have never run. The hand-over says "NOT RUN", and this Mac has no Docker either. |
| c2-2 withdrawn or replaced pitches shown and votable | major | Fixed (test written, not run) | `apps/api/src/modules/guests/routes.ts:75` (`and pi.status = 'active'` in the card query) and `:192` (`and status = 'active'` in the vote lookup). Test at `apps/api/test/guests/guest-routes.test.ts:72`: withdraws a pitch, expects the card to list only the other one, and expects a vote on the withdrawn one to get 400. `bad()` in `lib/errors.ts:17` gives that 400. `'withdrawn'` is a value the column allows (`b08_05_crews_plans.sql:177`). |
| c2-3 a party's link code opens the plan guest routes | minor | Fixed (test written, not run) | `routes.ts:42` `and p.kind = 'plan'`. Test at `guest-routes.test.ts:83`: switches the plan to `kind = 'party'` and expects 404 `link_gone`. No trigger or constraint blocks that update (checked in `b31_01_parties.sql`). |
| c2-4 Simple mode: Maybe or Pass on B wiped the pick on A | minor | Fixed (test written, not run) | `routes.ts:194–201`: the pick is cleared only for In; Maybe or Pass deletes only that option's row. Test at `guest-routes.test.ts:89`: In on A, then Maybe on B, expects `picked` to be `[true, false]`. |
| New: conflict markers committed in the merge | minor | Fixed in the same part | Merge commit 3d8443a committed `<<<<<<<`/`>>>>>>>` markers in `apps/api/src/app.ts` and `packages/contracts/src/routes.ts`, plus two sed backup files (`*-E`). The next commit, 3c18a3d, removes all of them. At the head there are no markers and no `-E` files (`git ls-files` shows none). Both import sets are kept (`app.ts:14–15`). Only an outside reader of the merge commit on its own would see the broken state. |
| New: in Simple mode, a Maybe or Pass is accepted but nothing is saved | low | New, low | `routes.ts:198–201`: Maybe or Pass deletes this option's row and saves nothing. The guest gets a normal card back, and `mine` stays null for that option. Check 2 allowed this ("clear the pick only when the value is In"). The page sends no Maybe or Pass in Simple mode, so no guest sees it today. |

## What I ran (Mac worktree, head 61e1ab5; this Mac has no Docker)

- `pnpm --filter "api^..." build`, then `pnpm --filter api typecheck`: exit 0, no errors. This also typechecks `test/`, so the three new tests compile.
- `pnpm --filter api exec eslint src/modules/guests test/guests src/app.ts`: exit 0, no output.
- `pnpm --filter @tonightly/contracts typecheck`: exit 0.
- `pnpm --filter @tonightly/contracts test`: `Test Files  2 passed (2)`, `Tests  11 passed (11)`.
- `pnpm --filter api exec vitest run --root test/guests window`: `Test Files  1 passed (1)`, `Tests  1 passed (1)`.
- NOT RUN: `pnpm --filter api test:db`, which includes `guest-routes.test.ts` and its three new tests. There is no Docker on this Mac.
- NOT RUN: the guest Playwright suite against the real API.

## Scope

- After the merge, the fix commits change only `apps/api/src/app.ts`, `apps/api/src/modules/guests/routes.ts`, `apps/api/test/guests/guest-routes.test.ts`, `packages/contracts/src/routes.ts` (the two `-E` backups deleted) and `.handover/pguest-fixf.md`. All are on the part's list.
- Commits carry no AI credit line, and no CI was run.

## What closes it

On the server, run `pnpm --filter api test:db` and get `guest-routes.test.ts` to pass, including the three new tests. Then run the guest Playwright suite against the real API. If both pass, c2-1 closes and pguest is clean.

Nilay must be told: this check leaves one major open (c2-1). What is left is a server test run, not a code change (decision 144).
