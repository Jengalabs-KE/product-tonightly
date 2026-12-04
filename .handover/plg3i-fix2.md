Status: finished
Model and effort I ran as: sonnet, medium
What I did: Built a stand-in Postgres 16 (PostGIS, pgvector 0.8.0, fake auth/storage/realtime/vault schemas, all 61 migrations) and ran every Step 3 file one at a time; all pass.
Step 5: `guest-routes.test.ts` now moves the table time to 1 hour ahead for the "not in" and "not approved" guests before they tap, so only their own rule can refuse them.
No product code changed; no real failure found.
Files changed: apps/api/test/guests/guest-routes.test.ts, .handover/plg3i-fix2.md
Wiring files touched: none
Tests run and result (each `TEST_DB_REUSE=1 npx vitest run <file>`, in apps/api):
- test/guests/guest-routes.test.ts: pass. Tests 16 passed (16) (before and after Step 5)
- test/contract/plans-happened.test.ts: pass. Tests 17 passed (17)
- test/contract/bookings-self.test.ts: pass. Tests 23 passed (23)
- test/contract/bookings-self-checkin.test.ts: pass. Tests 20 passed (20)
- test/contract/wiring2.test.ts: pass. Tests 19 passed (19). First run on my DB had 1 failed | 18 passed: "relation storage.buckets does not exist". Cause was my stand-in (no storage tables), not the task. I added the tables, rebuilt, and it passed.
- test/contract/night-homesafe.test.ts: pass. Tests 7 passed (7)
- test/contract/plans-lifecycle.test.ts: pass. Tests 22 passed (22)
- test/scenarios/shipped-app.test.ts: pass. Tests 2 passed | 1 expected fail (3)
- test/scenarios/sc-01.test.ts: pass. Tests 4 passed | 2 expected fail (6)
- test/scenarios/sc-04.test.ts: pass. Tests 4 passed | 1 expected fail (5)
- test/scenarios/sc-05.test.ts: pass. Tests 3 passed | 2 expected fail (5)
- test/scenarios/sc-06.test.ts: pass. Tests 2 passed | 1 expected fail (3)
- test/scenarios/sc-19.test.ts: pass. Tests 2 passed | 2 expected fail (4)
- test/scenarios/shapes-bc.test.ts: pass. Tests 12 passed | 4 expected fail (16)
- test/night-window.test.ts: pass. Tests 7 passed (7)
- `pnpm --filter @tonightly/api typecheck`: pass. `lint`: pass.
(All files except wiring2 ran on the first DB build; wiring2 and guest-routes ran on the rebuilt one. The other files were not re-run after the rebuild, since the only change was adding the storage tables.)
Self-check against the brief:
- Every Step 3 file has run, count lines above: yes.
- Each passes: yes, none red, so no `main` comparison was needed.
- Guard cases (409 before window and changes nothing; works from 2 hours before): pass in guest-routes.test.ts ("is refused before the night opens..." and "is open from 2 hours before...").
- "Not in" and "not approved" now set table time to 1 hour ahead, inside the window, so only their own rule can refuse: done, test passes.
Known limits: The database was a stand-in, not Supabase: stand-in auth.users/uid/jwt, storage.buckets/objects, realtime.messages/send/topic (send does nothing), and vault tables and create_secret; PostGIS and pgvector were real. `tonightly_b24` was not needed by any of these files. Realtime broadcast and Supabase storage behaviour are not covered.
What is left or risky: nothing. The "expected fail" counts are the scenario files' own known-gap markers, not failures.

## Founder said
nothing
