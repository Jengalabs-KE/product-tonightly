Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed review findings 2, 3, 4, 6 and 8 with tests. Built geo and huddle-engine, then ran typecheck and eslint clean (closes the major).
Files changed: apps/api/src/modules/plans/card.ts, apps/api/src/modules/plans/close.ts, tests/unit/plmin1-fix1.test.ts, .handover/plmin1-fix2.md
Wiring files touched: none
Tests run and result:
- `cd tests && npx vitest run unit/plmin1-fix1.test.ts`: pass. "Test Files 1 passed (1) / Tests 11 passed (11)".
- `cd apps/api && npx tsc --noEmit`: pass, no output, exit 0 (after building geo and huddle-engine).
- `cd apps/api && npx eslint src/modules/plans/card.ts src/modules/plans/close.ts src/modules/plans/guests-admin.ts`: pass, no output, exit 0.
- `cd tests && npx eslint unit/plmin1-fix1.test.ts`: pass, no output, exit 0.
- Database contract tests (plans-guests, plans-card, plans-cancel): not run: no database.
Self-check against the brief:
- Clean typecheck and eslint pasted: yes, above.
- Claimed name after reset on a happened plan: card.ts now treats `token_hash is not null or joined_via = 'name_chip'` as claimed; new test "a claimed name stays claimed after a reset..." checks the query text and the "joined here" line. It fails without the change.
- Too-soon re-open: message "The table is too soon to open the vote again." with and without an asked deadline; new test covers both.
- Dropped desk request has no handled_by: `dropDeskRequests` no longer sets it; re-open and cancel tests assert no `handled_by` in the update.
- TODO reworded in close.ts: "The type `plan_keep_or_cancel` exists (plg3n1); send it and clear `later` in services/notify/src/catalogue.ts." Finding 5 is LEFT, not fixed. The notification is not sent.
- "No room is left" test checks the message (/deadline must be at least a minute/).
- Test comment says geo and huddle-engine must be built first.
Known limits:
- An asked deadline later than the cap (table time minus the K2 gap) is silently moved earlier. Left as is, now noted in a comment in close.ts.
- Findings 5, 7, 9, 10: left, as the brief says.
- Tests use a scripted fake database; the claimed-name test checks the query text, not a real database.
What is left or risky: the database contract tests have not run (batched server gate follows).

## Founder said
nothing
