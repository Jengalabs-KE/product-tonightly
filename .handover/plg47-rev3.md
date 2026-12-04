# Hand-over: plg47 rev3 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/plg47-rev3-a1-v3on4p (from origin/oracle/plg47 at 0aee6ee)
Report: `.review/plg47-r2.md`

## Result

- Round 2. Findings: 6. Blockers: 0. Majors: 1. Tests: pass. Verdict: fix needed.
- The earlier major (round 1, "Let Tilly pick" locks an unseen place and the message hides it) is fixed:
  - Tilly picks only a ticked place.
  - A confirm tap comes before `createPlan`.
  - Step 3 shares "At <place>. Say if you're in." with no vote wording.
  - Each part has a test, and each test fails on the old code.
- The new major is a separate defect. fix2 did not cause it.
  - What happens: a "Let Tilly pick" plan is locked at creation. Members shows its link, code, share and "add people" only on open plans. So after step 3 the plan can never be shared or added to again. "Skip sharing for now" makes this a real path.
  - fix2's "Known limits" describes it wrongly.
- Minors:
  - Header back during a slow `createPlan` can lead to a step 3 message that lists every ticked place.
  - A double tap on confirm can make two plans.
  - A Tilly plan is stored as `organiser_pick`, not `concierge_pick`.
- Lows: test gaps, and a duplicate copy key with a "chooses" caption.

## Checks run (on 0aee6ee5)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `pnpm --filter "@tonightly/mobile^..." build`: exit 0.
- `timeout 900 pnpm --filter @tonightly/mobile exec vitest run src/features/plan`: `Test Files  5 passed (5)`, `Tests  130 passed (130)`.
- `timeout 900 pnpm --filter @tonightly/mobile typecheck`: exit 0, 0 errors. fix2's 36 errors did not reproduce, so none comes from its diff.
- Not run: lint, the full suite, database tests, the browser walk and Maestro. No CI.

## Files changed

- `.review/plg47-r2.md` (new)
- `.handover/plg47-rev3.md` (new)

## Founder said

Nothing.
