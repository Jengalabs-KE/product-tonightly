# pxparty3: a guest who asks for more places than are left hears how many are left

Status: finished

Ran as: sonnet, effort medium. Started from 55539472e. Parties stay off: no switch, notice, message, database step or new package.

## What changed

- `apps/api/src/modules/parties/routes.ts`
  - `rsvpParty`: with places left but too few, the refusal keeps the code `plan_full` and says how many are left. "Full" only at none left. Counted in the same transaction, behind the same lock.
  - A guest who keeps or lowers the places they have is no longer refused when the host has since set the limit below who is coming.
  - `decidePartyGuest` (the host lets a guest in): the same, in words for the host.
- The number is in the sentence only. The house's error shape has no field for a number, so none was added.
- Web guest page: no code change. It shows the server's sentence as it comes, by link and on a second answer. A test now holds that.
- Phone app: no code change. It sends no RSVP of its own. Where the host lets a guest in, it shows the server's sentence after the guest's name. A test now holds that.
- A member answers on the same page and route as a guest by link. With approval on, a guest who is not yet let in is not counted and not refused (as before); the host hears the count when letting in. A guest already let in is counted on a second answer.
- A guest learns no name. The number of places left, with the count the page already shows, tells the host's limit; the task asks for the number.
- `docs/OPEN-ITEMS.md`: the closed row is out; two rows added.

## Changed words, for the owner

| Who reads it | Before | Now |
| --- | --- | --- |
| Guest, too few places | This party is full. | Only 1 place is left. / Only 2 places are left. |
| Guest who already has places and asks for more | This party is full. | Only 1 more place is left. / Only 2 more places are left. |
| Guest, none left | This party is full. | unchanged |
| Host letting in, too few places | The party is full. | Only 1 place is left, and they need 3. |
| Host letting in, none left | The party is full. | unchanged |

## Tests run

API, `vitest run test/parties`, database built fresh by the run (171 migrations):

    Test Files  5 passed (5)
          Tests  79 passed (79)

Web, party tests:

    Test Files  7 passed (7)
          Tests  158 passed (158)

Phone, `vitest run src/features/party`:

    Test Files  6 passed (6)
          Tests  91 passed (91)

Types (`typecheck`) for api, web and mobile: passed. Lint of the changed files in all three: passed.

Red without their change:
- The 4 new API tests with the old routes file: `Tests  4 failed | 30 passed (34)`.
- Two answers at once, with the party's lock taken out: `Tests  1 failed | 33 skipped (34)` (both answers got through).
- The 2 new web tests, with the page made to say "full" itself (thrown away after): `Tests  2 failed | 98 skipped (100)`.
- The new phone test, likewise: `Tests  1 failed | 41 skipped (42)`.

No older test was changed.

## Done when

- 1 closed with tests: yes.
- 2 closed with tests: yes (looked at; no code change needed).
- Counts in this file: yes.
- Pushed, and no test running: yes.

## Known limits

- No browser or phone was opened; pages were tested in the test setup only.
- The phone test uses the made-up API of the app's tests.
- The branch this session was assigned does not follow the repository's branch naming rule. It was used as assigned.

## What is left

- The two new rows in `docs/OPEN-ITEMS.md`.
- Landing, by the orchestrator. `main` has moved one commit past the starting point.
