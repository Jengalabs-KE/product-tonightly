# plg3k rev1 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/plg3k-rev1-a1-ctcwi1
Reviewed: origin/oracle/plg3k at ab47539 (diff from 801de84d)

## Result

Report: `.review/plg3k-r1.md`. Findings 8: blockers 0, majors 2, minors 4, lows 2. Verdict: fix needed.

- Major 1: a member's Can't removes the place only from the winner rule. Everyone else still sees the place, votes
  on it and may see it lead (list views, guest card, totals, votes accepted).
- Major 2: Keep on a guest's Can't alone shows no line on the decided card. The "Done when" line is not met, and the
  test was bent round it with an extra member's Can't.
- Minors: a wrong answer when Can't hits a limit-breaking or kept place; taking back a claim leaves the note; notes
  are not swept after 30 days; the guest's Can't answer and "my Can't" are not shown back.

Round 1 was earned: "Done when" with a test per edge case, tests, typecheck and lint pasted, and a self-check with
known limits are all in the build hand-over.

## Tests

Tests: 5 checks run, all pass; 4 database checks not run.
- `pnpm --filter @tonightly/contracts exec vitest run test/cant.test.ts test/guests.test.ts`: pass, 16 passed.
- `apps/api`: `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts`: pass, 10 passed.
- `pnpm --filter @tonightly/contracts typecheck`, `lint`: clean.
- `pnpm --filter @tonightly/api typecheck`, `lint`: clean.
- Set-up: `pnpm install --frozen-lockfile --ignore-scripts`, then built `@tonightly/huddle-engine` and
  `@tonightly/geo` (route-table could not resolve the engine without its build output).
- Not run, needs the database: `apps/api/test/contract/plans-cant.test.ts`,
  `supabase/tests/plg3k_organiser_note_test.sql`, `supabase/tests/001_coverage_test.sql`, and applying
  `supabase/migrations/20261210120000_plg3k_01_organiser_note.sql`.

## Notes

- Report only; no code was changed.
- Every "Look for" item is answered under "Answers to Look for" in the report.

## Founder said

(nothing)
