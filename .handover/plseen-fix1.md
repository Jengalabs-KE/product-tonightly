Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the only major (finding 1): Seen's page query now keeps only Takes and visits whose place, or event and its venue, is listing_status = 'live'. Added a test.
Files changed: apps/api/src/modules/seen/feed.ts, apps/api/src/modules/seen/test/seen.test.ts, .handover/plseen-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 major, takedowns shown | feed.ts page query: `exists` live place, or live event with live venue, for both takes (k) and visits (v), before the limit | seen.test.ts "Seen feed: takedowns": a removed place Take, a hidden place visit and a removed event Take show first, then drop out after the status change. A live Take stays. |
| 2-13 (minor/low) | Not changed, as the brief says (none sits on a line I changed). | n/a |

Tests run and result:
- `npx tsc --noEmit` in apps/api: no errors in modules/seen. The package has existing errors elsewhere (plans, ranking: `@tonightly/huddle-engine` and `@tonightly/geo` not built here).
- Seen vitest: NOT RUN. This container has no Docker or Postgres (docker socket missing), so the DB tests cannot start. Run on the server: `npx vitest run --config src/modules/seen/vitest.config.ts` from apps/api.
Self-check against the brief:
- Each blocker/major has a fix and a test: there were 0 blockers and 1 major; fix and test are in the table. The test is written but not run.
- No file outside the list changed: `git diff --stat` shows only the two seen files plus this hand-over.
- Hand-over says finished and is pushed.
Known limits: The new test has not been run (no DB here). The takedown filter uses the `public.places` and `public.events` tables directly. Minors 2-13 are left open.
What is left or risky: Run the Seen DB tests on the server before merge. Merge checklist items from finding 7 still apply.

## Founder said
nothing
