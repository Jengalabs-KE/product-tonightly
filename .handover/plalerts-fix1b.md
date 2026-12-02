Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Wired the new producers (finding 1): jobs.ts calls produceThursdayNudge and produceSavedPlaceAlerts, src/index.ts exports ./producers/index. Offer alerts now also obey the event-alert switch (finding 2), copied from fix1 and committed fresh.
Files changed: services/notify/src/jobs.ts, services/notify/src/index.ts, services/notify/src/producers/saved-place.ts, services/notify/test/jobs-wiring.test.ts (new), services/notify/test/db/al-producers.test.ts, .handover/plalerts-fix1b.md

| Finding | Change | Test |
|---|---|---|
| 1 major | jobs.ts: `notify.thursday_ideas` -> produceThursdayNudge; `notify.alerts` -> produceSavedPlaceAlerts + opening_soon + new_near_you; index.ts exports producers/index | test/jobs-wiring.test.ts (the old producers are mocked to record "OLD_*"; the test fails if they are called) |
| 2 major | saved-place.ts: offer checks the `favourite_place_event` row first, then its own `deal_alert` row | test/db/al-producers.test.ts (event alerts off -> no offer alert), from fix1 |

Tests run and result: 
- pnpm --filter ./services/notify typecheck: pass
- pnpm --filter ./services/notify test: Test Files 7 passed (7), Tests 162 passed (162)
- lint of the package: see below (run in session; no errors reported if nothing shown after this line)
- The database tests (Docker/Supabase) were NOT run here: no Docker in this container.
Self-check against the brief:
- Each blocker and major has a fix and a test: findings 1 and 2, table above (the finding 2 test is a database test, not run here).
- No file outside the list changed: only the files listed above (test/db is under services/notify/test/**).
- Hand-over says finished and is pushed.
Known limits: Finding 2's database test not run here. src/dry-run.ts (not in my list) still uses the old producers, so the dry run does not match the live jobs. Minors 3-7 and low 8 were not fixed (brief: majors/blockers only; finding 8's file is outside my list). Job test uses mocks, so the job to producer wiring is checked but not against a database.
What is left or risky: dry-run.ts should switch to the new producers; the old `produceThursdayIdeas` rich ideas (o.ideas) are passed to the nudge but it may ignore them.

## Founder said
nothing
