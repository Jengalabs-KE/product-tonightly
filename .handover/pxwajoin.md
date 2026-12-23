# PXWAJOIN: joining a plan by WhatsApp works again

Status: finished
Model and effort: opus, medium
Branch: `claude/whatsapp-join-headers-u10kri`, from `origin/main` at `1d047f8eb`. `main` has since moved to `b162f8a29`; not merged in.

## The fault

Since `4ea9f21b8` (pxguestself), `joinPlan` reads the guest tokens from the web request's headers. The WhatsApp side calls `joinPlan` inside the server, with no web request, so every JOIN crashed.

## What changed

- `apps/api/src/modules/whatsapp/call.ts`: the in-process call now hands over an empty web request in place of nothing. Any header a handler reads is simply not there. This covers every handler WhatsApp calls, not only the join. `joinPlan` itself is unchanged.
- `apps/api/src/modules/whatsapp/test/join.test.ts`: new, 5 tests.

The guest-is-also-a-member rules on WhatsApp:
- No guest token means no guest place is moved or asked about, whatever the name.
- Someone already on the plan is not added again. If they had said no, JOIN puts them back in.
- Someone who joined on WhatsApp and also holds a guest place in a browser is counted once when they say in that browser that it is theirs.
- Where the organiser lets people in, they still wait.

No migration. No contract change.

## Tests run

Made-up data, on the repo's local database stack, built from all 140 migrations.

Failed first, new tests on the old code: `Tests  5 failed (5)`. The whole WhatsApp suite on the old code, with an earlier version of the new file: `Tests  13 failed | 65 passed (78)`.

With the fix, each module with its own settings:
- whatsapp: `Test Files  2 failed | 7 passed (9)`, `Tests  2 failed | 76 passed (78)`. A second run: `Tests  1 failed | 77 passed (78)`. See "What still fails".
- whatsapp offline (with the real SQL): `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- ask: `Test Files  14 passed (14)`, `Tests  117 passed (117)`
- takes: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`

API:
- `test/guests` and `test/auth`: `Test Files  14 passed (14)`, `Tests  269 passed (269)`
- `test/contract/plan*`: `Test Files  27 passed (27)`, `Tests  491 passed (491)`
- API type check: clean. Lint of the whatsapp module: clean.

## What still fails, and whether pxguestself caused it

Two WhatsApp tests. Neither is from pxguestself: both fail the same way on the commit before it (`4ea9f21b8^`, fresh database, `Tests  2 failed | 71 passed (73)`).

1. `webhook.test.ts`, "stores each event once, sealed": `expected 2 to be 1`. Failed in every whole-suite run. It counts all waiting WhatsApp jobs in the database, not only its own. Alone on a fresh database the file passes (`Tests  7 passed (7)`), so it looks like a job left by an earlier file. It also fails without the new test file.
2. `order-and-crash.test.ts`, "keeps the delivery and cost rows": `expected +0 to be close to 0.0248`. Fails in some runs and passes in others. Cause not found.

## Done when

- A WhatsApp join works: yes.
- The guest-is-also-a-member rules hold: yes, new tests here and all of `guest-place.test.ts`.
- A test that fails first: yes, 5.
- All API module tests with their own settings: run. All pass but the two above.
- API plans, guest and auth tests and type checks: run, all pass.
- What still fails, and whether it fails without pxguestself: above.

## Known limits

- Not tried with a real WhatsApp message; the tests use the repo's stand-in for WhatsApp.
- Someone with a guest place in a browser who joins on WhatsApp counts twice until they open the plan in that browser, signed in, and say it is theirs. That is the pxguestself rule (only the browser's token proves the place), the same as joining in the app.
- Seen while reading, not changed and not tested: when a plan is a copy of one the person is already in, the join asks "Leave the first plan?". WhatsApp cannot ask that, and would tell them they wait to be let in.
- The full API suite and other packages were not run, as told.

## For the landing

- API only.
- Line for `STATUS.md`: "pxwajoin: joining a plan by WhatsApp works again (broken since pxguestself)."

## What is left

- The two older WhatsApp test failures above, as a small job of their own.
