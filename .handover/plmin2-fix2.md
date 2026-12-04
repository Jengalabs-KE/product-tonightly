Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed both majors (tests package typecheck; new tests for the four untested fixes and the `/out` wiring) and minors 4, 5, 6, 7, 8.
Files changed: apps/api/src/modules/ask/suggest.ts, apps/api/src/modules/linkouts/index.ts, apps/api/src/modules/linkouts/contract.ts, apps/api/src/modules/ask/test/tilly-picks-rules.test.ts (new), apps/api/test/contract/linkouts.test.ts, apps/api/test/contract/linkouts-db.test.ts, tests/unit/linkouts-minor.test.ts
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/tests exec vitest run unit/linkouts-minor.test.ts`: pass, `Tests  8 passed (8)`.
- `apps/api/test/contract/linkouts.test.ts` (memory store, no database; run with a scratch config that skips the database global setup): pass, `Tests  31 passed (31)` (was 29; two new `/out` wiring tests).
- `pnpm --filter @tonightly/tests run typecheck`: pass (no errors). `pnpm --filter @tonightly/api run typecheck`: pass (no errors).
- `npx eslint` on all 7 changed files: pass, no output.
- NOT RUN: no database (no Docker). Each still typechecks, for the batched server gate:
  - apps/api/src/modules/ask/test/tilly-picks-rules.test.ts (out member 404; friend after K3 409 plan_closed and organiser still gets picks; friend before K3 gets picks; Simple mode friend 403 and with suggest_another 200; rsvp and pick_time friend 409)
  - apps/api/test/contract/linkouts-db.test.ts new cases: suspended staff 403 and deleted staff 401; lock_timeout still 302 with no count.
Self-check against the brief:
- Both packages typecheck clean: both typechecks pass.
- `out` member 404, friend after K3 409 and organiser picks, Simple 403 and rsvp/pick_time 409: written in tilly-picks-rules.test.ts, not run (no database).
- Suspended staff 403, deleted refused (401): written, not run. Count that times out still 302: written (holds the advisory lock in a second session), not run.
- `/out` HEAD or preview agent: 302, `x-robots-tag`, no count; a person is counted: run, pass.
- In-app agent (`[LinkedInApp]`, `[Pinterest/iOS]`) counted, named preview agents not counted: run, pass.
- Comments for findings 6 and 8 reworded (index.ts "What is stored" says the network HMAC and the 20-visitor cap are for signed-out taps only; contract.ts summary says only a person's tap is counted, not previews, crawlers, prefetch or HEAD): read and match.
Known limits: the database tests above are not run here; the K3 test sets `settings.custom_deadline` and a past `deadline` to force K3, and the Simple/rsvp/pick_time tests assume createPlan takes `mode`, `shape` and `options` (typechecks) and that `suggest_another` is stored in `plans.settings`, as createPitch reads it. If the server run shows a setup problem, it is in the test setup, not the code.
What is left or risky:
- Finding 3 (original finding 6, catalog search limit/planId/city tests): LEFT. The client slices to the limit, so a limit test that can fail needs a call to `ranking.search` without the client; not quick, not written.
- Finding 9 (K3 check runs after the search in `savePicks`): LEFT as the brief says. A friend after K3 whose picks are all not live gets "nothing fits" instead of "Suggestions are closed".
- Minor 5: Nilay may want Tilly's picks exempt from the host-only rules. `savePicks` now refuses a friend in Simple mode without `suggest_another` (403) and in `rsvp`/`pick_time` shapes (409), as `createPitch` does, so a friend in Simple mode can no longer ask for Tilly's picks at all. If he wants friends to still see picks there, remove the block in suggest.ts (marked "Same host-only rules as createPitch").
- Suspended staff now gets 403 on a valid session; before it was 401.

## Founder said
nothing
