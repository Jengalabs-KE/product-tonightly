# Hand-over: g10scen rev2 (review round 2)

Status: finished
Model: opus. Effort: high.
Branch: claude/g10scen-rev2-a1-fa4xww (based on oracle/g10scen at 34b1db4)

## What I did

I read only the round 1 fix (b6d5008, merged as 34b1db4) against the round 1 report, ran the tests, and probed the walk oracle and the turbo wiring. Report: `.review/g10scen-r2.md`.

## Result

- 5 findings: 0 blockers, 1 major, 3 minors, 1 low. Verdict: fix needed. Tests: pass, with the outside-branch failures named in the report notes.
- The major is round 1's major, still open. The scenario tests now run from packages/fixtures. But the lean merge check never selects that package for an engine or scenario change. Turbo's cache of fixtures#test ignores those files, so a deliberately failing scenario test was replayed as "203 passed". The fix needs files outside the fix part's list: tests/vitest.config.ts, tests/tsconfig.json and tests/package.json.
- Round 1 findings 2 to 10 are fixed, each with a test. The four `it.fails` tests fail on their assertions, so they are real.
- New minors in the fix:
  - The walk does not release a hold on re-open, move or swap, as plan/12 T10, 2.3 and 2.5 require.
  - The walk's clock can pass an armed timer without firing it. The new K14 walks do this.
  - The README's wiring text is wrong.

## Next (decision 144)

- If this is a normal build (2 rounds), round 2 was the last round. The major then gets one fix and ONE targeted check, written to `.review/g10scen-c1.md`.
- Nilay must be told only if round 2 finds a blocker. It found none.
- The minors go to OPEN-ITEMS.md.

## Founder said

Nothing was said in this session.
