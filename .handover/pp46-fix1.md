Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 2: the Swahili vulgar verb "tomba" is now matched as a stem (prefixes and endings), and the mother insult has the "mamako / mamayako / mama yako" forms after "kuma" and "kuma ya". Major 1: an automatic hold is released on edit only while its report is `open` with no `decided_by` (query in updateTake and update in releaseAutoHide). Tests added for both.
Files changed: services/trust/src/abuse.ts, services/trust/test/abuse.test.ts, services/trust/README.md, apps/api/src/modules/takes/shared.ts, apps/api/src/modules/takes/takes.ts, apps/api/src/modules/takes/README.md, apps/api/src/modules/takes/test/text-hold.test.ts
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/trust test`: abuse tests all pass; the package run shows "Test Files 1 failed | 4 passed (5), Tests 1 failed | 68 passed (69)". The one failure is `test/cost-map.test.ts`, which runs a script that needs `zod` in services/agents, missing in this cloud checkout. It is outside my files and not caused by this change.
- `pnpm --filter @tonightly/trust typecheck`: pass. `lint`: pass.
- `pnpm --filter @tonightly/api lint`: pass.
- `pnpm --filter @tonightly/api typecheck`: fails on missing `postgres` and `@tonightly/geo` and `@tonightly/huddle-engine` (no dist, packages not installed here), in files I did not touch. I filtered its output: no error in takes/shared.ts, takes/takes.ts or text-hold.test.ts. I did not run the geo and huddle-engine build.
Database tests for the server gate (not run here, no database): apps/api/src/modules/takes/test/text-hold.test.ts (new test "a moderator's hide on the words report survives the author editing the words out"), takes.test.ts, social.test.ts, moderation.test.ts, supabase/tests/pp46_text_hold_test.sql, supabase/tests/b30_takes_test.sql
Self-check against the brief:
- Moderator's hide survives the edit: both queries now require status 'open' and decided_by null, so a report a moderator hid (reviewing, decided_by set) is neither counted as an open hold nor dismissed; new database test written, not run.
- Untouched automatic hold still released: those reports are open with no decided_by, so the existing "comes back at once" test and the phone tests in takes.test.ts take the same path; not run here.
- "nitakutomba", "nikutomba", "anatombwa", "wanatombana" and the old forms flagged: abuse.test.ts, passes.
- "kuma ya mamako", "kuma mamako", "kuma mamayako", "kuma mama yako" flagged: abuse.test.ts, passes.
- Innocent words ("tombo", "tombs", "kuma" alone) and the fixture Takes not flagged: abuse.test.ts, passes.
Known limits: the stem also matches bare "tombe" (French "tombe"); judged rare in reviews. Swahili and Sheng forms still want a native speaker's check (noted in services/trust/README.md). Findings 3 to 9 left alone, as the brief says.
What is left or risky: the database test and the existing hold tests must pass at the server gate. A moderator's decision other than hide on the words report (for example dismiss) is unchanged.

## Founder said
nothing
