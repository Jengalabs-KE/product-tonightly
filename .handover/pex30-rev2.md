# Hand-over: pex30 rev2 (review round 2)

Status: finished
Model: opus, effort: high

## What I did

- Reviewed only the fix diff `git diff 30852911..1116ea73` from the tip of oracle/pex30 (1116ea73).
- Report: `.review/pex30-r2.md`. Findings 4: 0 blockers, 0 majors, 2 minors, 2 lows. Verdict: minors only.
- Round 1 major 1 (same row sent twice): fixed. Re-ran the round 1 attacks in both input orders; every case is the same both ways and fails closed.
- Round 1 major 2 (mix rule breaks where a reorder keeps it): fixed. Re-ran the round 1 examples; plus an exhaustive search for a valid order over 4,000 random lists (1 to 4 categories): no list breaks the rule when a valid order exists.
- The two minors: copies are not joined fail-closed on their times, so equal-score copies with different hours still depend on input order; and the whole-group count check can put lower-scored cards on page 1 ahead of higher ones, so the SQL half's cursor must follow the mixed order.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `vitest run test/explore.test.ts` in packages/ranking: 80 passed (80).
- `pnpm --filter @tonightly/ranking typecheck`: no errors, after building @tonightly/geo and @tonightly/fixtures.
- eslint on the two changed files: no errors.
- Not run: database tests (no database here; the diff has no SQL).
- No CI or GitHub Actions used.

## Founder said

(nothing)
