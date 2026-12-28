# pxrows-fix1: the repair of round 1

Status: finished

Model and effort: as set in the brief (effort medium). The name is left out because this repository is public.

Started from `origin/main` at `e15619795` (still the newest main at the end), joined with `origin/claude/pxrows-test-fixes-mv3abj` at `bb3d5d5c5`. In the one conflict, `docs/OPEN-ITEMS.md`, the rows of both sides stay but for the two the round 1 work closed. The check report is copied to `.review/pxrows-r1.md`.

## What changed

| Finding | Change | Test (red without the change) |
|---|---|---|
| Major 1 | A saved answer is kept also when its page has gone, so the page opened again shows it. | first answer and changed answer, page left, opened again, then the reply |
| Major 2 | The three new in-memory values are on the list. | `onePersonStores.test.ts` |
| Minor 3 | A read that a saved change overtook is made again, so a lost reply is judged by a fresh copy. | reply lost, another change saved |
| Minor 4 | The refusal of a second quick yes is told also when the page was left. | second of two quick yeses, page left |
| Minor 5 | On a plan with no version, "couldn't check" goes once the plan is read and shows the answer. | same answer, no connection, then read |
| Minor 6 | A slow read no longer takes a saved vote off the page. | old read after a saved vote |
| Minor 7 | The log search leaves out the two hashes and the time only. | see below |
| Minor 8 | JOIN counts nobody in on a plan with no time whose day has passed, or one still open after its time. | 3 message service and 3 API, red first |
| Minor 9 | Web: no "Ask in the plan" line on a called-off or ended plan. | 2 web, red first |

`docs/OPEN-ITEMS.md`: the guest pitches row is in. No rows were added for findings 3 to 9, as they are closed. No open row on main beyond those already taken out matched this work.

### The read loop in the report's diff

As written it could go on: every saved change, or a later read landing first, made it read again, with no limit. On a slow line with a person tapping it need not end. It now:

- reads again only when a change was saved after the read set out (a later read that landed first is simply used);
- shows the held copy, with what was saved, before reading again;
- stops after three reads and answers "not read". The page keeps the saved copy and a later read catches up.

Test: "a plan that keeps being changed while it is read is not read without end".

## Tests

No GitHub Actions. The database was a throwaway local Postgres 16 with small stand-ins for the hosted parts (no container images could be fetched), with the vector extension 0.8.0 built from its public package. Run the database tests again on the real stack when landing.

    whole phone app            Test Files  187 passed (187)            Tests  2907 passed | 2 skipped (2909)
    web, consumer pages        Test Files  138 passed (138)            Tests  2139 passed (2139)
    services/whatsapp          Test Files  30 passed (30)              Tests  917 passed (917)
    API WhatsApp, database     Test Files  12 passed (12)              Tests  127 passed (127)
    API WhatsApp, offline      Test Files  5 passed | 1 skipped (6)    Tests  43 passed | 10 skipped (53)
    cost map                   Test Files  2 passed (2)                Tests  61 passed (61)

Types (phone and its node config, web, message service, API): no errors. Lint of the changed code files: no errors.

- The place page test M3-13 was green.
- After the whole phone run one line of `pxrows.test.tsx` was changed for a type error. That file and the list test were run again (`Tests  32 passed (32)`), with types. The whole run was not repeated.
- API WhatsApp, database: one run on an already used database gave `Tests  4 failed | 123 passed (127)`, all in `order-and-crash.test.ts`. On a freshly built database: 127 passed, the line above. The cause was not looked into.

Red without the change:

    plan page and list    Tests  8 failed | 24 passed (32)
    message service       Tests  3 failed | 38 passed (41)
    API join, database    Tests  3 failed | 8 passed (11)
    web square up         Tests  2 failed | 43 passed (45)

Redaction test: with a made-up number put into a log row, `not ok 35 - no log line holds the words` (have 1, want 0). As committed, run 200 times: `green=200 red=0`. Only that file of the database test files was run.

## Done when

- Every finding closed with its test, or named as left: yes, all closed, none left.
- Counts in this file: yes.
- Pushed: yes.
- No test running: yes. The local database is stopped.

## Known limits

- Nothing was tried on a real phone.
- When changes keep being saved through three reads, a lost reply at that moment is told as "couldn't check".
- A plan with no time is over at midnight in its city. A night that runs past midnight with no time set takes no new JOIN after that.
- A plan still open after its time takes no new JOIN, also if its organiser means to move it later. WhatsApp stays off.
- The limits of the round 1 hand-over (`.handover/pxrows.md`) on the shaky night screen test and the side database scripts still stand.
- The branch name given to this session does not follow the repository's rule for branch names. Rename it when landing.

## What is left

Nothing from this task. A short second check of `data/usePlan.ts`, as the report asks.
