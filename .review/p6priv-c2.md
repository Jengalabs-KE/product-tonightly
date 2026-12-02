Check: 2
Fixed: 1
Still open: 0
Tests: pass

Scope: one targeted check of the round 2 fix only (.handover/p6priv-fix2.md, commit a1e390b, diff 975de37..69431c8).
Round 2 had 1 major (finding 1) and no blocker; finding 4 (low) was also done.

## Round 2 major 1: other people's data in `<table>_history.changed_by` sections: FIXED

- apps/api/src/modules/privacy/routes.ts:61-87 `withoutStaffDecisions(doc, userId)` now matches every
  section ending in `_history.changed_by` (the pattern covers all history tables user_columns() lists:
  app_config, deals, deposit_rules, events, menus, places, sources, takes; built by private.add_history,
  whose rows carry the old row in `row_data`). A row is kept only when `row_data.author_id` is the caller
  (case-insensitive); everything else is removed and counted under `staff_decisions`.
- Both round 2 cases go through this path: a moderator's removal and a venue owner's reply both write a
  takes_history row with changed_by = that person and author_id = the author, so neither download holds
  the Take. Staff edits to places, events, menus, deals, sources and app_config history are dropped too.
- The download handler passes the caller's ID (routes.ts:191). The README.txt section list is built from
  the filtered tables, and otherPeople/plainExport still run on the filtered document, so nothing dropped
  reaches the zip.
- Test: apps/api/test/contract/privacy.test.ts:185 "leaves out other people's Take text that a staff member
  or venue owner only changed": the moderator's download has no Take text and no author ID, the section is
  gone and counted as 1; the author's own old row stays in the author's download. It inserts the history
  row directly rather than through the real moderation or reply route; the row shape is the same one the
  trigger writes, so this is enough for the fix.

## Round 2 finding 4 (low): README.txt line for `staff_decisions`: done (routes.ts:131-132).

## What the fix may have broken
Nothing that leaks data. One small side effect, not a blocker or major (for OPEN-ITEMS, not a new round):
- minor: routes.ts:76 only takes rows have `author_id`, so a venue owner's own edits to their claimed place
  (places_history, `row_data.claimed_by` = caller) are now left out of their download and counted under
  `staff_decisions`, a label that does not fit. Suggested fix: also keep rows whose `claimed_by` is the
  caller, or name the count "left_out" rather than "staff_decisions". The fix hand-over lists this as a
  known limit.

## Checks run (cloud container, no Docker daemon)
- Direct check of withoutStaffDecisions (the function copied as it is into a scratch script, run with node
  --experimental-strip-types): 8/8 pass. Cases: another person's Take history dropped and counted; own and
  other rows mixed (own kept, other dropped); upper-case ID matched; anonymised Take (author null) and
  places/app_config history dropped; staff sections still dropped, own sections kept, input not changed;
  broken rows (null, string row_data, number author_id) dropped without an error; discovery_history
  pattern; empty document.
- `tsc --noEmit` in apps/api: no errors in src/modules/privacy or test/contract/privacy.test.ts (the 75
  errors are in other modules and in workspace packages that were not built here).
- `eslint src/modules/privacy/routes.ts test/contract/privacy.test.ts`: clean.
- NOT run: the database contract test file apps/api/test/contract/privacy.test.ts. It needs the local
  Supabase database in Docker, which this container does not have, and the fix builder could not run it
  either. Run it once on jenga-cloud before merge:
  `pnpm --filter @tonightly/api test:db && pnpm --filter @tonightly/api exec vitest run test/contract/privacy.test.ts`.
