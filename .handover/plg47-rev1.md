# Hand-over: plg47 rev1 (review round 1)

Status: finished
Model and effort: opus, effort high (fresh review session, not the builder)
Branch base: oracle/plg47 at ca014d6

## Result

Report: `.review/plg47-r1.md`. Verdict: fix needed. 16 findings: 0 blockers, 4 majors, 10 minors, 2 lows.

Majors:
1. The hold is offered inside 2 hours of the table (K6/K7). Checked with a probe on plan/12's worked example.
2. The hold sheet's "word for word" messages and its `PLS-` reference are made on the phone. The server uses `TNL-` codes and other wording, and the confirm text reads as a request.
3. The walk-in card ("No table yet") shows on `booked` plans whenever the phone has no local booking record (every friend's phone).
4. The goal includes web, but the web plan pages are unchanged and the hand-over does not say who builds them.

Round 1 was earned: the hand-over has a definition of done, the test lines and a self-check.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.
- `pnpm --filter "@tonightly/mobile^..." build`: pass.
- `pnpm exec vitest run src/features/plan` (apps/mobile): 5 files, 124 tests passed.
- `pnpm --filter @tonightly/mobile typecheck`: pass.
- Not run: lint, the full suite, the browser walk and Maestro (they need the API, a database and a simulator).
- No CI was run.

## Founder said

Nothing.
