Status: finished
Model and effort I ran as: Sonnet 5.5, low
What I did: Organiser guest routes (list, add, "they know", undo claim, approve, remove, reset link), the name chip claim,
and a late "I'm in" on a decided plan. Contracts, route table and tests. No screens, no migration.
Files changed:
- apps/api/src/modules/plans/guests-admin.ts (new)
- apps/api/src/modules/guests/routes.ts
- apps/api/src/modules/plans/routes.ts
- packages/contracts/src/guests.ts
- packages/contracts/src/routes.ts
- packages/contracts/test/guests.test.ts
- apps/api/test/contract/plans-guests.test.ts (new)
- apps/api/test/guests/guest-rules.test.ts
Wiring files touched: apps/api/src/modules/plans/routes.ts (import and one spread line), packages/contracts/src/routes.ts

Tests run and result:
- tsc --noEmit, packages/contracts and apps/api (after building geo and huddle-engine): pass
- eslint, packages/contracts and apps/api (src, test): pass
- packages/contracts `npx vitest run`: 2 files, 13 tests passed
- apps/api `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts test/guests/window.test.ts`:
  3 files, 12 tests passed
- DB tests pending (server). NOT RUN: test/contract/plans-guests.test.ts, test/contract/plans-lifecycle.test.ts,
  test/guests/guest-routes.test.ts, test/guests/guest-rules.test.ts. Reason: no database on this Mac by its load rules.
  So the new SQL has never run.

Existing tests changed: guest-rules.test.ts "a locked dinner plan ..." no longer expects a join to be refused.
Rule: plan/12 1.4, a late joiner may say "I'm in" after the lock. Vote, answer "out" and name are still refused.

Self-check against the brief (code written and tests written; DB tests not yet run):
- Named guest counts, "+1 guest" until "they know": added as state in; existing card query (plans-guests.test.ts)
- Organiser only: every admin route goes through requireOrganiser; member/co 403, outsider 404 (plans-guests.test.ts)
- Remove removes votes: foreign key cascade (plans-guests.test.ts)
- Reset refuses old tokens: new link code and link_reset_at (plans-guests.test.ts)
- Approved guest counts: approveGuest (plans-guests.test.ts)
- Chips, claim puts in, second claim refused, undo ends token: claimGuestName, undoGuestClaim (guest-rules.test.ts)
- Late "I'm in", vote closed, limits apply: takesIn in guests/routes.ts (guest-rules.test.ts)
- "We're here": NOT DONE. The brief's G3 review note puts it out of scope (plg3i owns it).
- Existing guest tests: not run (database).

Choices made:
- joinGuestPlan still refuses approval-needed plans: nothing tells the organiser someone is waiting. approveGuest works
  for rows already held. A name claim is refused on such plans too, and no chips show, so approval cannot be got round.
- Reset also changes the link code (so the old link stops working) and frees claimed names. The guest date check now
  applies to light guests only, because a named row is older than its claim.
- Decision D5 (light guest joins a decided plan): built as plan/12 1.4; turn off with LATE_JOIN in guests/routes.ts.
- listPlanGuests was added so the organiser has ids and can see claims.

Known limits:
- The claim has no hourly limit of its own beyond the "write" limit; it adds no row.
- A removed light guest can join again from the link (there is no guest removal list).
- Light guests left behind by a reset still count until the organiser removes them.

What is left or risky:
- plans/loop.ts (not in my files) maps every kind='named' guest to named_guest, which the winner rule does not count.
  A claimed name's picks show in totals but may not count in the decision. Change needed in loadLoop: select
  `token_hash is not null as claimed` and use kind "light_guest" when kind='light' or claimed.
- TODO(plg3n2): notify the organiser when someone joins from a name chip.
- plans.keycode and member joins by the old link code: a reset changes link_code for members too (they need the new
  link). keycode is not reset.
- The web guest page does not show chips yet and its contract.ts comment does not list the claim route.

## Founder said
nothing
