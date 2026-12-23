# PXTHATSME: a guest who joins can open the plan

Status: finished

Ran as: the model and effort the brief set (effort: medium).

## The problem

A guest voted from the plan link, made an account and said "That's me". Their vote moved to them and kept
where it was made (`guest_page`). The reply for "my votes" did not allow that word, so the server answered 500
and the plan did not open, on web and phone.

## What changed

- `packages/contracts/src/plans.ts`: "my votes" may now say `guest_page`. Sending a vote may not: that list is unchanged.
- `apps/api/src/modules/votes/routes.ts`: the type of a stored vote says the same.
- No data change and no migration. The fix is on the read, so votes already moved read too.
- The web and phone apps never look at this word, so they need no change.
- New tests: `apps/api/test/guests/guest-votes-read.test.ts` and `packages/contracts/test/my-votes.test.ts`.
- Two older WhatsApp tests failed on main in every whole run here (pxwajoin left them as a small job). Tests only:
  - `order-and-crash.test.ts` read the newest budget day. `review-fixes.test.ts` moves its clock 25 hours on and
    leaves a later day in the same database. It now reads the gateway's own day.
  - `webhook.test.ts` counted every waiting job in the database. It now counts its own event's job.

Main was merged in on the way (pxwajoin, `41ff0ef42`). I had found the same WhatsApp join crash; main's fix is the one kept.

## Tests run

New API test before the fix: `Tests  4 failed | 1 passed (5)` (each a 500). After: `Tests  5 passed (5)`.

After the fix, each on a fresh copy of the database:

- guests (`test/guests`), on the merged result: `Test Files  10 passed (10)`, `Tests  152 passed (152)`
- auth (`test/auth`): `Test Files  5 passed (5)`, `Tests  122 passed (122)`
- plans, votes, pitches, plan flow and privacy, in two halves: `Test Files  20 passed (20)`, `Tests  290 passed (290)` and `Test Files  20 passed (20)`, `Tests  328 passed (328)`
- contracts, on the merged result: `Test Files  26 passed (26)`, `Tests  356 passed (356)`

API modules with their own settings:

- whatsapp, on the merged result: `Test Files  9 passed (9)`, `Tests  78 passed (78)`. Merged main without the two test fixes: `Tests  2 failed | 76 passed (78)`
- whatsapp/test-offline, with the real-database part on: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- ask: `Test Files  14 passed (14)`, `Tests  117 passed (117)`
- takes: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`

Type checks pass: api, contracts, web, mobile. Lint passes: api, contracts.
The auth, plans and other module runs were before main was merged in; that merge changed only WhatsApp code.

## Done when

- Votes already moved also read: yes.
- Guest votes, the move, then reading the plan, while voting is open: yes, on a simple plan and an open vote.
- The same after it is decided: yes, with the result.
- Join by plan code with "Yes, that's me": yes, in both states.
- API plans, guest and auth tests, all API module tests (WhatsApp too), contracts tests, type checks: run, all pass.

## Known limits

- Checked through the API with the reads the web and phone plan screens make. Not clicked through in a browser or on a phone.
- The full API suite was not run, per the brief.
- Two things seen and left alone. `scripts/db-start.sh` stops on the newer Docker here when its network does not
  exist yet. `services/whatsapp` does not build (`pnpm run build`): a file in `src` imports one from `evals`.

## What is left

- The merge session tests the merged result and lands the branch. The server needs a deploy for members to see the fix.
