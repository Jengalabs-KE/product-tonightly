Status: finished
Model: sonnet, effort: medium

## What I did
- Finding 4 (fixture phone): fixed. `collections.db.test.ts` now uses `fakePhone("venue", 1)` from `@tonightly/fixtures`, not `+254700000000`.
- Finding 1 (opt-outs in preview): partly fixed.
  - `VenueFacts` in `rules.ts` has a new optional `opted_out` flag. When true, `venueProblems` adds "the venue opted out", in the same position as the database sentence.
  - The parity test now builds two opted-out venues (opt-out list, and STOP message) and reads `opted_out` from the database for every venue, so the TypeScript and SQL sentences are compared.
  - Not done: the reader (`apps/admin/src/collections/data.ts`, `VENUE_COLS`) does not yet fill `opted_out`. That file is not on my list, and the flag needs a database call per member. Until the reader sets it, the screen still shows "Ready to publish" for an opted-out member and publish is refused by the database.
- Findings 2 and 3 (approve with no reason via `claim.decide`): not done. They are the same bug. The fix needs a new migration (`private.admin_need_reason` in the verify branch) and edits to `test/db/actions.test.ts` and `test/db/rights.test.ts`. All are outside my list, and migrations are barred. A refine in `contract/admin.ts` alone would break those tests, so I made no change.
- Finding 5 (harness not self-contained on the shared database): not done. The finding text in the brief is cut off ("...on the shared"), so I cannot tell what it asks for. Need the full text.

## Files changed
- apps/admin/src/collections/rules.ts
- apps/admin/test/collections/collections.db.test.ts
- .handover/plmn01-fix1.md

## Tests run
- Typecheck (`tsc --noEmit` in apps/admin): clean, no output.
- `vitest run -c test/collections/vitest.config.ts --project unit`: Test Files 3 passed (3), Tests 33 passed (33).
- `--project db`: NOT RUN. It needs the local database on 127.0.0.1:54422, which this session lacks (2 files failed to connect, 45 tests skipped). The new parity cases and the fakePhone change are therefore unverified against a database.

## Self-check
- No file outside the list changed. No migration, no workflow change.
- Two findings (2/3) and finding 5 are left, with reasons above. Finding 1 needs one follow-up in `data.ts`.

## Known limits
- The parity test takes `opted_out` from the same SQL helpers the database uses, so it checks the sentence and its order, not the opt-out matching rules (the existing opt-out tests cover those).

## What is left or risky
- Finding 1: fill `opted_out` in `data.ts` (needs an RPC or view that returns it).
- Findings 2/3: refine for `verify` in `contract/admin.ts`, a new migration, and reason added in `test/db/actions.test.ts` and `test/db/rights.test.ts`.
- Finding 5: needs the full finding text.
- Run the db project on the server before merge.

## Blocked on
Nothing for what was done.

## Founder said
(nothing typed in this session)
