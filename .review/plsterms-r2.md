# plsterms review, round 2

Round 1's major (rules sheet and "Before you share" swapping on a first share): FIXED for every normal path. It is not proven on a real iPhone (none here; jsdom cannot show Modal swaps), so it is fixed by design.

## Traces
- First share, no yes: "Share the split" (`review`, SquareUp.tsx:140) calls `guard(() => setConfirm(true), { sendAfterAgree: false })`. The rules sheet is the only sheet open; "Before you share" is not open. No swap.
- "I agree": stores the yes, closes the rules sheet, returns before `p.send()` (useRulesGate.tsx:94). Nothing opens in the same render. The person taps "Share the split" again, the stored yes is found, `setConfirm(true)` opens "Before you share". One sheet at a time.
- "Not now": clears pending and `asking`, closes. Nothing sent, typed text is untouched (it lives in Setup state).
- Already accepted: `guard` runs `setConfirm(true)` directly, then `share` -> `guard(shareNow)` finds the yes and shares. No rules sheet.
- "Post it again": untouched code path (`guard(postAgainNow)`, default `sendAfterAgree` true). Behaviour unchanged.
- Double taps: `asking` is set before the first await, so a second "Share the split" returns. `shareNow` is still guarded by `sharing.current`. No double send found.
- Send with no yes: `share` always goes through `guard`, so an account with no yes cannot reach `shareNow`.
- Other four gated sends (createTake, updateTake, createTakeComment, PlanHome postMessage) pass no `sendAfterAgree`, so it defaults to true: same as before. The `open` effect and `SheetHost` only reset `asking` when the sheet is closed or removed, which cannot hide a live ask.

## Findings
1. [minor] apps/mobile/src/features/night/screens/SquareUp.tsx:148 The path the fix hand-over names is still open: if another account is signed in while "Before you share" is open and has no yes, `share` closes the confirm sheet (`onAsk`) and opens the rules sheet in the same render. This is the same Modal swap as round 1's major, so on iOS the rules sheet may never show and `asking` stays true until the screen goes away. Judged minor: it needs an account change on the phone while this screen stays mounted, which is not normal use, and it sends nothing (no money, no post). Suggested fix: in `share`, if the yes is missing, close "Before you share" first and ask on the next tick (or send the person back to "Share the split" with a short message), instead of using `onAsk` to swap sheets.
2. [low] apps/mobile/src/features/rules-gate/__tests__/squareUp.test.tsx (account-switch test, last test of the "sharing the split" block) The test checks the rules sheet shows and nothing is posted, but not that "Before you share" closed (`confirmOpen()` false) and not that "I agree" in that case posts once. That behaviour has no test. Suggested fix: add those two expectations.

## Other checks
- The old three tests of the block were replaced by five (first tap, Not now, I agree, already yes, account switch). Every old behaviour is covered, plus the sheet-gone and `sendAfterAgree: false` tests in gate.test.tsx. The one hole is finding 2.
- Rules (CLAUDE.md): no secrets, personal data, hard-coded paths or `main` changes in the fix diff. No AI vendor mention.

Tests run: vitest (rules-gate, night screens, didYouGo, me screens) 8 files, 150 tests passed; typecheck pass; lint pass. No real iPhone check was possible here: a known limit, not a finding.

Round: 2
Findings: 2
Blockers: 0
Majors: 0
1. [minor] apps/mobile/src/features/night/screens/SquareUp.tsx:148 Account change with "Before you share" open still swaps the confirm sheet for the rules sheet in one render; ask first on a tick or send the person back to "Share the split".
2. [low] apps/mobile/src/features/rules-gate/__tests__/squareUp.test.tsx account-switch test does not check that the confirm sheet closed or that "I agree" posts once; add both.
Tests: pass
Verdict: minors only
