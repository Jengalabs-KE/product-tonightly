# pwfix-resend: a send whose answer was lost is made once

Status: finished

Model: the one the brief set, effort medium. Start: `origin/oracle/stack-1224d` at `7debf0ce3`.

## What changed

A chat message or a new plan sent again after a lost answer is now the same one (pwalk3 M1 and M2).

- The web page gives each send an id of its own. A second try keeps it. Changed words, or a changed plan, get a new one (`apps/web/src/consumer/plan/sendId.ts`, `Chat.tsx`, `NewPlan.tsx`).
- The chat shows the line once, also when it had already read it back.
- `postMessage` and `createPlan` take an optional `clientId`. The server answers a repeat with what it already made. The id counts only for the person who sent it (for a message, only in that plan).
- Older clients send no id and work as before.
- Database step: `supabase/migrations/20261224060400_pwfix_resend_01_client_ids.sql` (a `client_id` column and a unique index on `plan_messages` and on `plans`).

**Release order:** database step, then API, then web. An API without this change refuses a body with `clientId`.

## Tests run (the full suite was not run)

Failed first:

- `apps/api/test/contract/resend.test.ts`, before the handlers changed: `Tests  7 failed | 4 passed (11)`. The 4 that passed guard older clients and other people.
- `apps/web/src/consumer/plan/_tests/resend.test.tsx`, before the pages changed: `Tests  5 failed (5)`.

After:

- API, 13 files (resend, plans, plans-list, plans-from-request, plans-repeat, plans-handover, plans-i-decide, plans-cancel, privacy, wiring, web-plan, my-data, route-table): `Test Files  13 passed (13)`, `Tests  213 passed (213)`.
- Web, plan views and `chatMine`, `pf27`, `pf27fix`: `Test Files  28 passed (28)`, `Tests  740 passed (740)`.
- Contracts, all (the changed package): `Test Files  27 passed (27)`, `Tests  362 passed (362)`.
- Database, 001 coverage, 009 plan privacy, 012 deletion: `Files=3, Tests=1981`, `Result: PASS`.
- Type checks pass: contracts, API, web, mobile.
- Lint on the changed API and web files: no findings.
- Web first-screen check: `62 measured, 0 over 300.0 KB; biggest /plans/… at 297.4 KB` (297.2 KB before this change).

## Done when

- M1, a message sent again is not a second one: done.
- M2, a new plan sent again is not a second one: done.
- Id made by the client, honoured by the server: done.
- Older clients keep working: done, tested.
- New database step numbered from 20261224090000: done. Renumbered 20261224060400 in the joined work (stack-e).
- A test that failed first for each: done.
- Tests of changed files and neighbours: done.
- Type checks: done.
- Web first-screen check: passes, 2.6 KB to spare on the plan page.
- This hand-over: done.

## Known limits

- The phone app sends no id yet, so it can still send twice. The same holds for the split message on the night page.
- The id lives in the open page. After a reload or Back, a second try is a new one.
- A second try still counts towards the hourly limits. At the 10th plan in an hour it is refused, though the plan was made.
- If the person changes the words or the plan before trying again, it is a new one.
- If a new plan is handed to another organiser before the second try, that try makes another plan.
- Not walked by hand in a browser with a cut answer. The page tests stand in for that. Web e2e was not run.

## Left

- The same id from the phone app.
- pwalk3 M3, M4 and the minors: not part of this task.
