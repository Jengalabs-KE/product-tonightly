# plmn14-fix1 hand-over

Status: finished
Model and effort: sonnet, medium

## What I did
- Finding 2 (second change used up the friend's reminder): fixed in `services/notify/src/policy.ts` (`planCapHold`). A change gets the extra slot only if no change was counted yet; a second change counts against the plain cap and is held as `limit`. Test written first (failed), now passes.
- Finding 1 (co-organiser cap): not done. It needs the plan owner to settle the co-organiser's cap, and `facts.ts` has no co-organiser to read (the plan facts hold only `isOrganiser`; the co-organiser column came with a later migration). Nothing writes to a co-organiser yet (plg3h).
- Finding 3 (in-app type and the master push switch): still true on main, but not done. The fix is one line in `policy.ts` (for `inApp` types use `pushOn(own)` instead of `pushAllowedByPrefs`). It breaks two existing tests that are outside my list: `services/notify/test/plan-cap.test.ts:238` ("a person who turned the type off does not get it at all") and `services/notify/test/policy.test.ts:219` ("the master switch off: type_off, for every type but sign-in codes"). Both expect `type_off` from the master switch for in-app types. They need to change with the fix, so I backed the fix out.

## Files changed
- services/notify/src/policy.ts
- tests/unit/notify-plmn14-fix1.test.ts (new)
- .handover/plmn14-fix1.md

## Tests run
- `pnpm vitest run` in services/notify: Tests 220 passed (220)
- `pnpm typecheck` in services/notify: clean
- `pnpm vitest run unit/notify-plmn14-fix1.test.ts` in tests: Tests 3 passed (3)
- Not run: database tests, no GitHub Actions.

## Self-check
- Only listed paths changed. Finding 2 fixed with a test; 1 and 3 named below.

## Known limits
- The new tests live in `tests/unit` (the only test path on my list), not next to the other notify tests.

## What is left or risky
- Finding 1: the plan owner decides the co-organiser's cap (friend's or organiser's), then `facts.ts` reads the co-organiser and a test builds a real one.
- Finding 3: a part that may touch `services/notify/test/plan-cap.test.ts` and `policy.test.ts` should apply the one-line change above and update the two tests (expect `no_channel` for in-app types when only the master push switch is off; `type_off` when the type's own switch is off). Muted crews already suppress earlier in `decide`.

## Blocked on
- Nothing blocking; items above need a founder decision or files outside the list.

## Founder said
(nothing)
