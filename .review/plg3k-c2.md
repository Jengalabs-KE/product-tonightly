Check: 2
Fixed: 1
Still open: 1
Tests: fail

Draft, written from reading the fix before any test run. Tests not run yet, so "fail" stands until they pass.

Read: `git diff 4111f572 0ac0b616` (decide.ts, types.ts, loop.ts, open.test.ts, plans-cant.test.ts),
`.handover/plg3k-fix2.md`, `.review/plg3k-r2.md`, the `plan_cants` table and its guard trigger
(`supabase/migrations/20261204130000_g2_01_group_loop.sql:202-248`) and `overrideCant` in `cant.ts`.

Round 2 major (removal order taken from a guest flag): fixed as reported. A guest flag no longer sets a place's
place in the queue (decide.ts:155-168).

Still open (same rule, organiser's Remove jumps the queue): the removal time is the min of the first member Can't
and the Remove time, even when the organiser kept that member Can't. Being checked through `applyStep1` next.
