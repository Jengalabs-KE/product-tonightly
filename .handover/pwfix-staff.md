# pwfix-staff: hand-over

Status: finished

Task: blockers B1 and B2 of the staff walk (`.review/pwalk14-r1.md` on `claude/pwalk14-product-tonightly-msppa8`). 23 Dec 2026.
Base: `origin/main` at `dfcf13d55`. Branch: `claude/api-console-actions-n97k8w`.
Ran as: the model named in the brief, effort medium.
Next: a check by a session that did not write this.

## Founder said

Nothing typed in this session.

## How many actions were missing

**39.** The console asks for 39 actions through its main door; the API knew none of them. It knew only the 8 collection and 3 tester actions.
With Trending's list, decision and "Run now" moved to the same door, the API now runs 42 more actions, 53 in all.

## What changed

- **B1.** The API runs every console action: queue, places, events, series, claims, reports, takedowns, pauses, bookings, cost, sources, opt-outs, switches, hand check, staff roles, area advisories and editorial picks. They are in `apps/api/src/modules/admin/console.ts`. This closes the gap named in `.handover/idecide-phone.md`, reports included.
- **Same checks as the local stand-in.** Each action calls the same database function. The API checks the sign-in, the second factor, the role and the input. The database checks the role again and writes the audit record in the same step.
- **B2.** The console now reads and decides Trending, and presses "Run now", through the staff actions, which take the console's sign-in. The API's older `/staff/trending` routes are not changed.
- **Two more faults on the same path, found and fixed:**
  - The console did not send the staff gateway header for these actions. A server with a gateway would have refused them all.
  - A report's version is compared to the microsecond, and the API's database driver cuts times to the millisecond. Times now travel as text.
- **They cannot drift apart again.** A test fails if the console has an action the API lacks, or if roles, input or database function differ.
- No database step. The queue editor component is not touched.
- Papers: `STATUS.md`, `apps/admin/README.md`, `docs/ops/STAGING.md`.

## Tests that failed first

The new tests against the old code:

- API, `test/admin`: `Tests  96 failed | 25 passed (121)`. Example: `queue.take: Unknown action.`
- Console against the real API route: `Tests  3 failed | 3 passed (6)`.
- Console, Trending page: `Tests  7 failed | 9 passed (16)`.

## Tests run

- API, `test/admin`: `Test Files  4 passed (4)`, `Tests  121 passed (121)`.
- API neighbours (Trending, its job, the route table, weekly): `Test Files  6 passed (6)`, `Tests  67 passed (67)`.
- API, `test/contract/admin-actions`: `Test Files  1 passed (1)`, `Tests  13 passed (13)`.
- Console, unit: `Test Files  17 passed (17)`, `Tests  159 passed (159)`.
- Console, database: `Test Files  9 passed (9)`, `Tests  242 passed (242)`.
- Console, collections, unit: `Test Files  4 passed (4)`, `Tests  42 passed (42)`.
- Console, claims: `Test Files  2 passed (2)`, `Tests  42 passed (42)`.
- Type checks of API and console: clean. Lint of the changed code folders: clean. The API builds.
- Not run: the rest of the API tests, collections database tests, and the browser tests. No page was walked in a browser with the API on.

## Done when

The brief has no "done when" list. Its lines:

| Line | Result |
| --- | --- |
| Fix B1 | Done |
| Fix B2 | Done |
| Say how many actions were missing | 39 |
| Every action keeps the role check | Done. For each one, every wrong role is refused by the API, and by the database on its own |
| Every action keeps the audit record | Done. Each one was run on a real database, and its record names the right person. Reading the Trending list and "Run now" write none, as before |
| Queue editor component not changed | Not touched |
| Each fix has a test that failed first | Done |
| Tests of changed files and neighbours, type checks | Done |
| Other faults left to their own tasks | Left |

## Known limits

- **Put the API and the console live together.** A new console with an old API gets "Unknown action." on Trending.
- "Run now" leaves no audit record. It had none before.
- The API still needs `ADMIN_AUTH_URL` and `ADMIN_AUTH_ANON_KEY`; without them staff actions stay closed.
- Staging still cannot run the console, for the reason in `docs/ops/STAGING.md`, step 5 of "Staff actions".
- The walk's majors and minors are as they were (M1 to M9, N1 to N37).

## Left

- The independent check, best with a browser walk with `ADMIN_API_URL` set.
