Status: blocked
Model and effort I ran as: Sonnet, medium
What I did: Fixed major 2 (offer alerts now also obey the "New events at places you like" switch). Major 1 needs src/jobs.ts and src/index.ts, which are outside my file list, so I did not touch them.
Files changed: services/notify/src/producers/saved-place.ts, services/notify/test/db/al-producers.test.ts, .handover/plalerts-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 major (producers not wired) | NOT fixed: needs jobs.ts:52,54 and index.ts changes (three lines listed at top of src/producers/index.ts) plus a job test | none |
| 2 major (deal_alert opt-out) | saved-place.ts: an offer is skipped if the event switch, master switch or consent says no, then its own row is checked too | new database test "event alerts switched off means no offer alert either" (test/db/al-producers.test.ts) |
| 3-8 minor/low | not touched (brief: majors only) | - |

Tests run and result:
- pnpm --filter ./services/notify typecheck: pass
- pnpm --filter ./services/notify test: Test Files 6 passed (6), Tests 159 passed (159)
- Database tests: NOT run. No local Supabase stack in this container, so the new database test has not been run. Please run vitest.db.config.ts on the Mac or server.
- Lint: not run.
Self-check against the brief:
- Each blocker and major has a fix and a test: NO. Major 2 yes (test written, not run); major 1 blocked on scope.
- No file outside the list changed: true, see git diff --stat (only the files above).
- Hand-over says finished: no, it says blocked.
Known limits: new DB test unrun; lint unrun.
What is left or risky: major 1. Needs a part whose file list includes services/notify/src/jobs.ts and services/notify/src/index.ts; until then no producer reaches a person.
Blocked on: finding 1 fix is outside "Files this part may touch" (jobs.ts, index.ts).

## Founder said
nothing
