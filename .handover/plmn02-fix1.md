# plmn02-fix1 hand-over

Status: finished
Model: sonnet, effort: medium

## What I did
- Finding 1 (still true on main): the id inside a `v` token was a hash of the account with no day, the same for ever. Fixed in `visitor.ts`: the id is now a keyed hash of the UTC day and the account (`accountId`), used for both `v` minting and the Bearer path. The id changes every day, so a link seen in history or logs cannot be followed over time. "Never copy a `v` id into a cookie": already true on main. /out sets no cookie and ignores cookies, so nothing to change.
- Finding 2 (still true): not done. The fix is a clean-up job for old `linkout_seen` rows (or a shorter hold), which needs a store/database change outside my file list. Left.
- Finding 3 (still true): not done. A `v` link opened by a friend counts as the sharer. Telling the two apart needs a cookie or a login, which is a product decision (and `linkouts.test.ts:272` records the current rule as intended). Left for Nilay.

## Files changed
- apps/api/src/modules/linkouts/visitor.ts
- .handover/plmn02-fix1.md

## Tests run
- Typecheck (`pnpm exec tsc --noEmit` in apps/api): 0 errors in linkouts files. Other errors exist from workspace packages not built here (`@tonightly/huddle-engine`, `@tonightly/geo`); they are not from this change.
- `vitest run test/contract/linkouts.test.ts`: NOT run. Its global setup runs `scripts/test-db.sh`, which needs Docker and a database; this session has none.
- No new test added: the test files (`apps/api/test/...`) are outside the files this part may touch, and `tests/**` at the repo root holds no linkouts tests.

## Self-check
- Findings fixed or named: yes (1 fixed; 2 and 3 named with why).
- Only listed files changed: yes.
- Hand-over pushed: yes.

## Known limits
- The day in the id is the UTC day at mint. A token minted just before UTC midnight and used just after gives a different id from the same person's Bearer id that day, so that person could count twice in that window. Small, and the app mints a fresh token when one lapses.
- The existing linkouts tests were not run; they should still pass (they mint ids with the same function), but please run them on the server.

## What is left or risky
- Finding 2: retention/clean-up of `linkout_seen` (needs database or job work).
- Finding 3: undercounting on shared `v` links (needs a founder decision).

## Blocked on
Nothing for the part itself. Database tests need the server.

## Founder said
(nothing)
