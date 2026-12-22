# pf37b: sign-in attempt limits

Status: finished
Ran as: Opus, medium effort asked for in the brief (the session cannot read back its own effort setting).

## What changed

Sign-in attempt limits count live codes only.

- `apps/api/src/modules/auth/otp.ts`: the per-number attempt limit is counted when the number has a live code. The code that was counted is the one that is then checked.
- `apps/api/src/lib/limits.ts`: a comment on that limit. No limit's size changed.
- `apps/api/test/auth/security-t9.test.ts`: the per-number test now asks for a fresh code each time one dies, because the limit counts live codes only. Two new tests: the number's owner signs in after earlier tries with no live code, and the per-address limit still counts those tries.

Not changed: the per-code limit (5 wrong tries), the per-address limit, and every limit on the reserved test-number range, which answers to a fixed code and so always counts. The staging-only seeded sign-in uses no codes, so only its per-address limit applies.

## Tests run

On a local database built from all 128 migrations. The full suite was not run, as the brief asks.

- `vitest run test/auth` (sign-in):
  `Test Files  4 passed (4)`
  `Tests  69 passed (69)`
- `vitest run test/guests test/limits-pt38.test.ts test/guest-site-ip.test.ts test/pitches-group-limits.test.ts` (guest and limits):
  `Test Files  9 passed (9)`
  `Tests  90 passed (90)`
- `pnpm typecheck` in `apps/api`: passed, no errors.
- `eslint` on the changed folders: passed, no errors.

## Done when

- Per-number limit counts only when a live code exists: done.
- Per-code limit kept: done, tested ("gives 5 tries, then the code is dead").
- Per-address limit kept: done, tested.
- Test for tries with no live code, then the owner signs in: done.
- Existing limits still hold: done, tested.
- Sign-in, guest and limit API tests and typecheck: run, all pass.

## Known limits

- The per-number code request limit can still be used up.
- The per-number attempt limit still applies while a code is live, as the brief asks.

## What is left

- The merge session tests the merged result and adds the line to `STATUS.md`; it was left alone here to avoid clashes with other sessions.
