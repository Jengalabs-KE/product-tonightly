# Hand-over: plslist rev2 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/plslist-rev2-a1-x5xhqz, from oracle/plslist at 7cebf437. Main read at 5f50a40d.

## What I did

- Reviewed `docs/store/listing.md` and `tests/unit/store-listing.test.ts` against the brief, the code on the branch and current `origin/main`.
- Wrote `.review/plslist-r1.md` anew: Round 1, 12 findings, 0 blockers, 1 major, 9 minors, 2 lows. Verdict: fix needed. Tests: pass.
- Old majors: 1, 2 and 4 fixed; 3 still open in part (name, title and keywords are not checked, all-caps and "Label:" lines are skipped, and one row keyword clears a whole sentence). Ten false lines passed the test on a scratch copy, which was restored and not committed.
- Main has moved: the app ID, a privacy labels draft, the app privacy page and the icon landed on main, so rows 9, 11, 18, 19 and 22 and blocker 8 are stale (finding 4).
- Report only. Nothing fixed, submitted, uploaded or signed up for.

## What ran

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `timeout 900 pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts`: `Test Files  1 passed (1)`, `Tests  67 passed (67)`.
- `timeout 900 pnpm --filter @tonightly/tests lint`: exit 0, no output.
- `timeout 900 pnpm --filter @tonightly/tests typecheck`: exit 0, no output.
- No full suite and no GitHub Actions.

## Next

- A fix round for finding 1 (the major), then round 2. The minors can go to OPEN-ITEMS.md.

## Founder said

Nothing.
