# pui13 review round 1: hand-over

Status: finished
Model: opus. Effort: high.
Reviewed: origin/oracle/pui13 at 898df4864fea7f3569b8683ca61a44d5f7dfe054 (fork point from main e5260c04).
Report: `.review/pui13-r1.md`.

## Result

Findings: 10. Blockers: 0. Majors: 4. Verdict: fix needed. Tests: pass.

The majors:
1. The build brief's "Done when" is "0.4" (the row's size), so it has no test per edge case. The builder used the row's test column instead.
2. With no port given (main until pex35), every build, release included, shows the made-up fixture on Today: fake venues, a "Verified" seal, a made-up Google rating and "2 friends are going". The repo's own rule (`ask/model/useTilly.ts`) is that the app never shows made-up places unless a fixture flag is set.
3. The personalisation consent is read once. After a withdrawal in Settings, Today (a tab that stays mounted) keeps showing personal reasons until restart or pull to refresh. `location.ts` re-reads on focus for exactly this rule.
4. After Not for me from the Why sheet, the port is told at 5 seconds but the card keeps an Undo button. A later Undo brings the card back on screen while it stays hidden for the next load.

Also 2 minors (See more does not set Explore to Tonight yet; the off line says "Turn on in Why this?" but the sheet has no switch) and 4 lows.

## What ran

In `apps/mobile`:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`; built analytics, fixtures, geo, huddle-engine.
- `vitest run src/features/tonight/__tests__/tillyPicks.test.tsx`: `Tests  51 passed (51)`.
- `pnpm typecheck`: pass.
- `eslint src/features/tonight`: pass.
- Not run: the shots script (needs a browser and internet). Full suite not run (not required).

No code changed. Only the report and this hand-over were written.

## Founder said

(nothing during this session)
