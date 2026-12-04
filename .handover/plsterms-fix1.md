Status: finished
Model and effort I ran as: sonnet, medium
What I did: "Share the split" now asks for the rules first (guard with `sendAfterAgree: false`), so the rules sheet and "Before you share" never swap; "I agree" there only saves the yes and closes the sheet.
The gate now resets `asking` whenever the sheet is not open (effect on `open`) and when its sheet is removed from the screen while open (finding 2). `shareNow` stays gated, with `onAsk` closing the confirm sheet (account-switch case).
Tests written first: they failed on the old code (4 failed), pass now.

Files changed:
- apps/mobile/src/features/night/screens/SquareUp.tsx
- apps/mobile/src/features/rules-gate/useRulesGate.tsx
- apps/mobile/src/features/rules-gate/__tests__/squareUp.test.tsx
- apps/mobile/src/features/rules-gate/__tests__/gate.test.tsx
- .handover/plsterms-fix1.md
Wiring files touched: none

Tests run and result:
- pnpm install --frozen-lockfile --config.strict-dep-builds=false: pass
- build analytics, geo, fixtures, huddle-engine: pass (nothing committed from it)
- pnpm --filter @tonightly/mobile exec vitest run src/features/rules-gate src/features/night/__tests__/screens.test.tsx: pass. `Test Files  6 passed (6)` / `Tests  94 passed (94)`
- pnpm --filter @tonightly/mobile typecheck: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors)
- pnpm --filter @tonightly/mobile lint: pass (`eslint .`, no output after fixing one react-hooks/refs error in my first draft)
- Database tests: not run (no database change).

Self-check against the brief:
- First share with no yes: squareUp.test "the first tap on Share the split shows only the rules..." (rules sheet shown, `confirm-split` absent, no post, no Square up). Failed before the fix.
- "I agree": test "I agree closes the rules and opens no other sheet..." (closes, no confirm sheet, nothing sent; next "Share the split" opens "Before you share"; double tap on "Share in the plan chat" gives one post and one Square up shown). Failed before the fix.
- "Not now": test keeps total and number, sends nothing, next tap asks again.
- Already said yes: test goes straight to "Before you share", no rules sheet.
- No yes for the account signed in now (session switched with confirm sheet open): test, nothing made or posted.
- Sheet gone without either button: gate.test "a sheet that goes away with neither button..." (next tap asks again, a double tap asks once and sends once). Also gate.test for `sendAfterAgree: false`.
- No existing test weakened. Changed expectations, all in squareUp.test.tsx "sharing the split" block: the old three tests (first share asks at "Share in the plan chat"; "I agree" sends once; yes goes straight to share) were replaced by the four share-path tests above, because the ask now happens at "Share the split" and "I agree" no longer sends. The "posting it again" tests and all other tests are unchanged. `withPorts` got an optional session argument.

Known limits:
- Not tried on a real iPhone. Someone must check the first-share flow on one: first tap on "Share the split" shows the rules, "I agree", tap again, "Before you share" opens, share posts.
- jsdom cannot show the Modal swap problem, so the fix is by design (no two sheets swap on the normal path), not proven on a phone.
- Rare path left as is: if another account signs in while "Before you share" is open and has not said yes, the confirm sheet closes and the rules sheet opens in the same render (the original swap). It sends nothing unless they agree; after "I agree" it sends once, as the other send paths do.

What is left or risky: review findings 3 to 6 (signed-out agree, sheet wording, store checklist scope, rules version) are left, not part of this fix.

## Founder said
nothing
