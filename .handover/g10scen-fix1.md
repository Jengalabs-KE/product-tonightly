Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed the review's one major and the nine minors/lows, all inside the allowed files. Walk oracle fixed (attempt clearing, T23 rules, take-over step, crew-night hold register); three wrong scripts corrected; engine/spec differences written as `it.fails`; shape D walks added; README corrected.
Files changed: tests/scenarios/{README.md, catalogue.test.ts, shape-d.test.ts (new), sc-01-10, sc-11-20, sc-21-30, sc-31-45 .test.ts, harness/walk.ts, harness/rows.ts}; packages/fixtures/vitest.config.ts; .handover/g10scen-fix1.md

| # | Finding | Change | Test |
|---|---|---|---|
| 1 major | No check runs the 45 tests | `packages/fixtures/vitest.config.ts` now includes `../../tests/scenarios/**/*.test.ts`, so `pnpm test` there (and turbo's test for fixtures and dependents) runs them. The asked-for fix (`tests/vitest.config.ts` include + `tests/tsconfig.json` include) is outside my file list, so I did NOT make it. | `cd packages/fixtures && pnpm test`: 8 files, 203 passed, 4 expected fail, 48 todo (before: 5 files of scenario tests were never run there) |
| 2 | Rows 6, 19, 20 engine differs, README says none | `it.fails` for row 6 (whose pick), row 19 (which setting to loosen), row 20 (K1 prompt, K2 lock); README "Findings for builders" 3 and 4 added, line 99 text corrected, rows.ts `now` text updated | 4 `it.fails` (they go red the day G1/G3 fix it) |
| 3 | Walk refuses a legal swap-then-book | Attempt cleared on any step that leaves `booking` | catalogue: "swap, then book again is legal", "every step that leaves booking clears the attempt" |
| 4 | T23 with no hold / open to booked | T23 needs a hold; booked only from locked | catalogue: "T23 is refused with no hold armed..." |
| 5 | Timers unchecked, 3 wrong scripts | Row 9: K14 from `k14StillOnAt` (undefined for a late confirm, none armed) plus an early-confirm walk; row 28: no K12 inside 2h, asserted with `K.K12.noneWithinTableMs`; row 37: deletion moved to the day before, asserted before the table. Spec gap sent as `it.todo` naming the G0 owner | SC-9, SC-28, SC-37 |
| 6 | Row 36 cannot fail | `HoldRegister` (crew-night) in the walk; second plan's T22 now throws. README names G2, G8 | SC-36 two walks, catalogue hold-release test |
| 7 | Row 27 tests another rule | Test renamed to "set-up check (not the swap rule)"; swap rule is an `it.todo` naming G3, G5; rows.ts text updated | SC-27 |
| 8 | Row 34 no take-over | New step T7t (withdraws, then self route) | SC-34 take-over walk and no-attempt refusal |
| 9 | Shape D / README text | README corrected (B and C in row 3, D in row 44); new `shape-d.test.ts` walks rows 9, 13, 28 to 41 on shape D | shape-d.test.ts (17 tests) |
| 10 | Row 26 count unchecked | `it.todo` naming G6/G1; README and rows.ts updated | SC-26 |

Tests run and result:
- `pnpm vitest run tests/scenarios`: pass. Test Files 6 passed (6); Tests 166 passed | 4 expected fail | 48 todo (218)
- `cd packages/fixtures && pnpm test`: pass. Test Files 8 passed (8); Tests 203 passed | 4 expected fail | 48 todo (255)
- `pnpm lint` in tests and in packages/fixtures: clean. `pnpm typecheck` in packages/fixtures: clean. `tsc --noEmit -p tests/scenarios/tsconfig.json`: clean.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: there were no blockers and one major; see table. The major is only partly met (see Known limits).
- No file outside the list changed: `git diff --stat` shows only tests/scenarios/**, packages/fixtures/vitest.config.ts, .handover/.
- Hand-over says finished and is pushed: yes.

Known limits:
- Major 1 is fixed by a route inside my file list, not the one the review asked for. Fixtures' `pnpm test` runs the scenarios, but a change to only the huddle engine does not select the fixtures package in `turbo --filter='...[origin/main]'`. The proper wiring needs two lines outside my list: add "scenarios/**/*.test.ts" to `include` in tests/vitest.config.ts, and "scenarios" to `include` in tests/tsconfig.json. Someone with that file list should do it (then the fixtures include can go, or stay).
- The walk still does not know which K applies when; scripts take times from the engine and assert.
- The 4 `it.fails` tests are findings for builders; the row 37 timing question is for the G0 owner.
- Shape B/C walks remain only in row 3.

What is left or risky: the two-line wiring above.

## Founder said
nothing
