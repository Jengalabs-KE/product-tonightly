# pxparty2-fix2: the open web page of a party guest, the one extra repair (list 117)

Status: finished

Ran as: the model and effort the brief names (effort medium). The model's name is not written here, because the repository names no tool. No helpers were started. Started from 757c25bb0, joined with origin/main at 31dbdfcc9. Parties stay off; they are on in tests only. apps/api is not changed.

## What changed

Paths are under `apps/web/`.

- `app/(guest)/party/_components/GuestParty.tsx`: the one line in `letsIn` (finding 1); "the host" with a small "the" inside a sentence (finding 7).
- `app/(guest)/party/_tests/guest-truth.test.tsx`: the two rules of finding 1; "has begun" and "blocked" in the table; who gets the address is taken from the server's own rule (`seesDetails` in `read.ts`, and no block).
- `app/(guest)/party/_tests/guest-watch.test.tsx`: tests for findings 4 and 7.
- `test/ask-signed-in.test.tsx`: the tests that renew a sign-in wait until the page is so (finding 6). That is the named test and two more with the same short wait.
- `docs/OPEN-ITEMS.md`: rows for findings 2 and 3. `.review/pxparty2-r2.md`: copied in.

## Tests run

No workflow was run, and no test runs any more.

- Whole web app, once: `Test Files  234 passed (234)` / `Tests  3218 passed (3218)`. The `test` script then stopped in the size check's build on a type error in one new test. That was a type note only; it was added, and that file run again: `Test Files  1 passed (1)` / `Tests  98 passed (98)`.
- Size check, after that: `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`, `size exit 0`. No limit was changed.
- Types of the web app: `types exit 0`. Lint of the web app: `lint exit 0`.
- The table alone: `Test Files  1 passed (1)` / `Tests  6 passed (6)`. It crosses 36864 states; the server can give 9872.
- Database tests: none, no server change.

Red without its change, one change taken out at a time:

| Taken out | Result |
| --- | --- |
| Finding 1, the old `letsIn` line | `Tests  2 failed \| 4 passed (6)` (both kinds of host) |
| Finding 4, `&& !!code` | `Tests  1 failed \| 97 passed (98)` |
| Finding 7, the capital kept | `Tests  6 failed \| 92 passed (98)` |
| Finding 7, the thanks line only | `Tests  1 failed \| 97 passed (98)` |
| Finding 6, the reply to the renewal slowed by 60 ms, without the new wait in the named test | that test fails |

With the slowed reply and all three waits: `Tests  27 passed (27)`.

## Done when

- Finding 1 closed: yes.
- Finding 4 closed: yes, one test.
- Finding 5 closed: yes. "has begun" and "blocked" are in the table. The page needed no change for them.
- Finding 6 closed: yes.
- Finding 7 closed: yes.
- Counts in this file: yes. Pushed: yes. No test running: yes.

## Older tests

None is weaker. In the table, the host's "you let in" sentence now holds in fewer states, and the "Going or Maybe" sentence also holds for a host while somebody waits, as the report asks. Two rules gained the new states: the date line of a party that has begun, and the "link has expired" page of somebody blocked.

## Known limits

- The server in the tests is `read.ts` with a stand-in for the database; the block and the address rule of the database are copied into the stand-in.
- No real browser was opened in this repair.

## Left

- Findings 2 and 3: rows in `docs/OPEN-ITEMS.md`. Finding 2 must be fixed before parties are switched on.
