# Review: pguest, round 2

Round: 2
Findings: 3
Blockers: 0
Majors: 1
1. [major] apps/web/app/(guest)/_lib/guest/contract.ts:8 Round 1 major 2 is still open, with no change: the guest-token API routes do not exist. `packages/contracts` and `apps/api` on `main` (3b27c12) have no `/guest/plans/*` routes, and no G3 branch builds them yet. In production every `/p/<code>` link still falls back to the earlier phone-and-code page, so no real guest sees v2. Nothing breaks, but the goal ("works on the real guest-token routes") is not met, and every check runs on the mock. This cannot be fixed inside `apps/web/app/(guest)/`. Fix (orchestrator or Nilay to decide): G3 builds the five routes to this contract, written into `packages/contracts` first; then a short follow-up part runs this page and its Playwright suite against the real API. Until then, record pguest as "built on the mock", not done.
2. [minor] apps/web/app/(guest)/_lib/guest/contract.ts:23 The fix hides an out guest's pick on screen only (Parts.tsx:70). The API still keeps the pick, and the contract does not say what "out" does to it. The mock leaves the pick out of the counts (mock.ts:71), but nothing tells G3 or the huddle engine (G1, "most picks wins") to do the same. If G3 keeps counting the pick, the "N in" line on that place and the winner both count a guest who said they can't come. Fix: add a rule to the contract comment: "answer out clears the guest's pick and their votes stop counting" (or "picked stays, but is not counted while out"), and have G3's contract test check it.
3. [low] apps/web/app/(guest)/_e2e/guest-v2.spec.ts:71 The new test ends by checking that "you-cant" is gone. That is also true because the "You're in" screen replaces the page, so it does not show the guest is back in. It still catches the bug (the tap on "I'm in, Saffron Yard" fails on the old code; I checked: 2 failed before the fix, 2 passed after). Fix: also expect `you-are-in`, and after "Done" expect the button "Your pick: Saffron Yard".
Tests: pass
Verdict: fix needed

## What was checked

Round 2 was earned (decision 144 (6)):
- Done when has a test per line: yes (checked in round 1, unchanged).
- Full tests and lint, with output, in the fix hand-over: yes. `.handover/pguest-fix1.md` pastes typecheck, lint, vitest (17 files, 184 tests), build and Playwright (22 passed).
- Self-check against the brief, with known limits: yes. It says plainly that major 2 is not fixed and why.

Round 1 findings:
- Major 1 (a guest who can't make it cannot come back on the same place): fixed with a test. `SimpleOptions` takes `out`; when the guest is out, no place shows as picked, so a tap sends "in". I put the old `Parts.tsx` and `GuestApp.tsx` back, rebuilt, and ran the new test: 2 failed (390 and 1440). With the fix: 2 passed.
- Major 2 (no real routes): not fixed, not fixable in this folder. Carried as finding 1.
- Minors 3 to 12: not touched by the fix (the fix brief covered only blockers and majors). They stay as recorded in round 1 and are not repeated here.

What the fix could have broken (probed in a browser at 390 px against the mock, port 5187, my own PID, stopped afterwards):
- Pick a place, say "I can't make it", reload: the "can't" note shows, no place is pressed or picked, no names are sent.
- Tap the same place: the "You're in" screen shows "Your pick: Saffron Yard". After "Done", the place shows "Your pick" again and "I can't make it" is back.
- Out again: both places offer "I'm in".
- The only other reader of `picked` (GuestApp.tsx:112) is used on the "You're in" screen only, when the guest is in, so the masked value does not matter there. The open vote does not use `SimpleOptions` and is unchanged.

Checks I ran on the branch as it is (3d8d0d2, cloud container):
- `pnpm install --frozen-lockfile`: done (only the "ignored build scripts" notice).
- `pnpm --filter "@tonightly/web^..." build`: pass.
- `pnpm typecheck` (apps/web): pass, no errors.
- `pnpm lint` (apps/web): pass, no output.
- `pnpm test` (apps/web): `Test Files 17 passed (17)`, `Tests 184 passed (184)`.
- `pnpm build` (apps/web): pass.
- `PW_CHROMIUM=<local Chromium> npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off`: `22 passed (12.4s)`.
- Only `apps/web` changed on this branch, so this is the full test scope for it. No CI (rule 11). No database tests: no package with a database changed.

Rules:
- The fix changed only its listed files (GuestApp.tsx, Parts.tsx, guest-v2.spec.ts, its hand-over). No `main` changes, no secrets, no personal data. Commits are by "Jenga Labs" with no AI credit line.
- The fix ran on Sonnet, medium. Rule 4 allows Sonnet for small fixes.
- plan/12 lists G5 with 3 review rounds, while the brief calls this a normal build (cap 2). The orchestrator should say which cap applies before deciding on a targeted check or round 3.
