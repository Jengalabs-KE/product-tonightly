Round: 2
Findings: 2
Blockers: 0
Majors: 0

Part: plmin1 fix2, the fix diff `a6d69948..78a38423` (card.ts, close.ts, tests/unit/plmin1-fix1.test.ts).
Reviewer: fresh session, sonnet, medium. I did not write this code. Hand-overs read: plmin1-fix1, plmin1-fix2.

## Round 1 major (finding 1: lint never run, typecheck had 66 errors)

**Fixed.** After `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and building geo and huddle-engine:
`apps/api` `tsc --noEmit` exits 0 with no output; eslint on card.ts, close.ts, guests-admin.ts exits 0; eslint on
`tests/unit/plmin1-fix1.test.ts` exits 0. fix2 pastes these lines too.

## Findings

1. [minor] apps/api/src/modules/plans/card.ts:98 After a reset on a `happened` plan, a claimed name has `token_hash`
   null but `joined_via = 'name_chip'`. The card says "joined here", but the claim route (`guests/routes.ts:304`)
   tests `token_hash is not null`, so the chip can be taken again. Not a regression: the old card said "added by".
   Both reads are defensible. Suggested fix: none now; if wanted, also treat a reset name as unclaimed in the claim
   route, or note this as intended.
2. [minor] apps/api/src/modules/plans/close.ts:149 `Date.parse(askedDeadline)` of an unparseable string gives NaN. NaN
   passes `cutoff <= now + 60_000` (false), and the update then writes an invalid date. The new "too soon" branch does
   not cover it. It was like this before the diff, and the contract probably validates the field, so it is not made
   worse. Suggested fix: reject `Number.isNaN(cutoff)` with the "at least a minute" message.

## Verdicts on the named findings

- **3 (claimed name after reset, happened plan): holds.** The card SQL is `token_hash is not null or joined_via =
  'name_chip'`. `unclaim` (guests-admin.ts:51) sets `joined_via = 'added_by_organiser'` and clears the token, so an
  unclaimed name reverts to "added by". Light guests are a separate `kind`, and `name_chip` is written only by the claim
  route (`guests/routes.ts:307`). A named guest never claimed has `joined_via` `added_by_organiser`, so it stays "added
  by". The head-count split follows the line. The new test checks query text on a fake database; I read the SQL itself.
  See finding 1 for the one oddity.
- **4 (too soon): holds.** With no asked deadline, `cutoff <= now + 60s` leads to "too soon". With an asked deadline,
  "too soon" is given only when `latest <= now + 60s`. A bad asked deadline when there is room (`latest` more than a
  minute away) gets the "at least a minute" words, not "too soon". Boundary: a cutoff of exactly `now + 60s` is refused
  (`<=`), as before; `latest` of exactly `now + 60s` gives "too soon". Both tests assert the exact message.
- **6 (handled_by left null on a drop): holds.** `handled_by` is a nullable column. `g4_desk_guard` allows `open` to
  `dropped` with `handled_by` left out of the compared fields, and sets `handled_at` itself, which the check on line 127
  needs. Both tests assert no `handled_by` in the update.
- **8 (test comment and message check): holds.** The comment now says to build geo and huddle-engine first. The "no room
  left" test asserts `/deadline must be at least a minute/`.
- Finding 2 reworded TODO: accurate (type exists, `later` flag in catalogue.ts). Left on purpose, not counted.
- Left on purpose, not worsened: 5, 7, 9, 10, and an asked deadline silently moved earlier (now a code comment).

## Rules

No secrets, personal data, hard-coded paths, workflow changes, or `main` changes in the diff. No vendor name in the diff.

## Test runs

- `cd tests && npx vitest run unit/plmin1-fix1.test.ts`: pass, 1 file, 11 tests passed.
- `cd apps/api && npx tsc --noEmit`: pass.
- eslint on the three source files and on the test file: pass.
- Not run: database contract tests (`plans-guests`, `plans-card`, `plans-cancel`); this session has no Docker. By
  reading, none of them expects "handled_by" on a drop or the old "claimed" test, and their fixtures insert named
  guests with no token and no `name_chip`, so their lines do not change.

Tests: pass
Verdict: minors only
