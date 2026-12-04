# plg47 rev2 hand-over (review, round 1)

Status: finished
Model: Opus 5.5, effort high. A fresh session, not the builder. No subagents.
Branch: claude/plg47-rev2-a1-dosyg9, started from origin/oracle/plg47 at 738208c0.

## What I did

- Read the old report (`.review/plg47-r1.md`, as on the branch at 738208c0) and the three hand-overs. Then reviewed the whole task, `git diff origin/main...origin/oracle/plg47` (merge base c49536da), against plan/12 1.0 to 1.10, 2.1 to 2.6, 3, 4, 5.2, 5.3 and 7.2 (G6). Reviewed the fix alone too (`git diff c06b7ed5 738208c0`).
- Wrote `.review/plg47-r1.md` anew, `Round: 1`, with my own findings.

## Result

- Round 1 earned: yes. The definition of done is in the brief. The builder's full test, lint and turbo lines are in `.handover/plg47-g6m.md`, with a self-check and known limits.
- Old majors:
  - 1 (hold inside 2 hours): fixed by fix1. The worked-example test covers 1pm, 4pm and 6:30pm.
  - 2 (hold sheet word for word): partly fixed, still open as a minor. Release builds hide the hold, and the stand-in `TNL-` code never leaves the phone. But the sheet calls the messages "drafts", and the G6 "word for word" line is not met.
  - 3 (walk-in card on `booked`): fixed by fix1.
  - 4 (web plan form): out of scope (part g6w).
- 19 findings: 0 blockers, 1 major, 15 minors, 3 lows.
  - The major: "Let Tilly pick" locks the plan on `places[0]` (even an unticked place) with no confirm after the pick, and the shared message neither names the place nor fits an RSVP plan ("Say if you're in and vote").
  - New minors include: "Yes, we went" is faked in release builds; "Book it" shows on `booking` and `booked` plans without a local record; "Did you go?" timing differs from K20; the time zone is fixed to Nairobi. Ten of the old minors and lows are still there.
- Verdict: fix needed.

## Test count lines

- `timeout 900 pnpm exec vitest run src/features/plan` (apps/mobile): `Test Files  5 passed (5)`, `Tests  126 passed (126)`.
- `timeout 900 pnpm --filter @tonightly/mobile typecheck`: exit 0.
- `src/features/party/__tests__/screens.test.tsx`:
  - On this branch: `Tests  3 failed | 7 passed (10)`.
  - On a clean `origin/main` (86ccbc8): `Tests  10 passed (10)`.
  - Main fixed these dated tests in 78b8872 (it pins the clock). The plan diff does not touch the party folder or the plan files it imports. Not caused by this task.
- Not run: lint, the full suite, the browser walk, Maestro. No CI.

## What is left

- A fix part for the major (finding 1). The minors can go in the same part.
- The hold sheet's word-for-word line (finding 2) needs shared templates (G4/G7, `packages/contracts`) before any live desk port. Keep it open in the tracker.

## Founder said

nothing
