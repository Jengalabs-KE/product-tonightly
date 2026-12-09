Round: 2
Reviewed: `oracle/plmin3` at 34ae1858, fix diff `af7adce6..34ae1858` (windows.ts, windows.test.ts), plus the fix1 and fix2 hand-overs
Reviewer: Sonnet, effort medium (a fresh session; did not write this code)
Findings: 2
Blockers: 0
Majors: 0

1. [low] apps/web/src/consumer/test/windows.test.ts:108 The new Now test pins only 02:00 on Sunday. The brief's other edges (00:00, 01:00, 04:59, 05:00, a month end such as 1 Dec 02:00 giving "Mon 30 Nov") have no case. The code is main's own and is correct for them (`windows.ts:182` subtracts `dayStartHour` hours from the range start, so 00:00 to 04:59 name the day before and 05:00 names the same day, as `explore.ts:520` does via `today`), so this is only a gap in the pin. Suggested fix: add two cases (04:59 and 05:00) and one month-end case when someone next touches this file.
2. [low] docs/OPEN-ITEMS.md (no line for original finding 11, option (a), overlapping events). Left on purpose: the file was off the fix part's list, as the brief says. Listed here as open. Suggested fix: the orchestrator or the next part adds the line with the Saturday-market test case.

## Round 1 findings, one by one

- Finding 1 (major, lint not run, typecheck reported failing): FIXED. After the install and `pnpm --filter "@tonightly/web^..." run build`, `pnpm --filter @tonightly/web typecheck`, `pnpm --filter @tonightly/web lint` and `pnpm --filter @tonightly/tests typecheck` all exit 0 with no errors printed. The earlier failure was unbuilt packages, as round 1 said.
- Finding 2 (minor, Now label calendar day vs city day): FIXED. `git diff origin/main -- apps/web/src/consumer/lib/windows.ts` is empty, so the file equals main's. The web label (range start minus `dayStartHour`, 05:00) and the reply's label (`explore.ts:520`, `today` is the city day) give the same day: 00:00, 01:00 and 04:59 name the day before, 05:00 names the same day, and over a month end the same subtraction crosses the month, as the reply's city-day count does. The new test pins the spec (`docs/product/20-explore-and-things-to-do.md:143`, `packages/ranking/test/explore.test.ts:243`). The removed assertions were the ones for the wrong behaviour plus two that `tonight` and 12:00 cases still cover elsewhere in the file; nothing was weakened beyond that.
- Finding 3 (low, finding 8 record): HOLDS. fix2 records original finding 8 as already fixed, with its test at `tilly-shortcut.test.ts:72-80`.
- Finding 4 (low, OPEN-ITEMS path): HOLDS. fix2 names `docs/OPEN-ITEMS.md` for original finding 11 and says someone with access must add the line. The line is still missing (finding 2 above).
- Finding 5 (merge commit subject): left on purpose, not counted.

## The fix diff

- Does what each finding needed and nothing extra: yes. One line of code goes back to main's; the test drops fix1's wrong expectations and adds one for the spec.
- New bugs: none found. No weakened test.
- Rules: no secrets, personal data or hard-coded paths in the diff; `main` untouched; no workflow change.

## Tests run

Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `pnpm --filter "@tonightly/web^..." run build`: both done.
- `cd apps/web && npx vitest run src/consumer/test/windows.test.ts`: "Test Files 1 passed (1)", "Tests 18 passed (18)".
- `cd tests && npx vitest run unit/plmin3-fix1.test.ts`: "Test Files 1 passed (1)", "Tests 2 passed (2)".
- `pnpm --filter @tonightly/web typecheck`: exit 0.
- `pnpm --filter @tonightly/web lint`: exit 0, no output.
- `pnpm --filter @tonightly/tests typecheck`: exit 0.
- Not run: database and browser tests (none apply).

Tests: pass
Verdict: minors only
