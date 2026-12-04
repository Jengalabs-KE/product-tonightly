# Hand-over: plmn02 rev2 (review round 2, link-out visitor fix)

Status: finished
Model: opus, effort: high
Branch: claude/plmn02-rev2-a1-hdz5i0 (started from oracle/plmn02 at 8f79dd5). No earlier attempt's branch was merged.

## Result

Report: `.review/plmn02-r2.md`. Round 2 reviewed the fix diff e837b49e..7bf4449b. 3 findings: 0 blockers, 0 majors, 1 minor, 2 low. Tests: pass. Verdict: minors only. Review can end here.

- Round 1 major (signed-in person counted twice in one Nairobi day): fixed. Probes: Bearer taps at 2026-12-02T22:00Z and 2026-12-03T07:00Z count 1; a `v` minted one UTC day and used the next, with a Bearer tap on the same Nairobi day, counts 1; a New York listing counts once across UTC midnight and again on the next New York day.
- Round 1 finding 2 is fixed with it. The builder's reading of the second Done-when line (count 2) is correct: round 1's example times fall on two Nairobi days.
- Minor: no test refuses a truncated auth tag. Node accepts a 4-byte tag on its own (checked on Node v22), so the exact-length check at visitor.ts:47 is the only guard. The code is right today.
- Lows: the "any change fails" comment is too strong (harmless re-encodings are accepted); one test title says "count once" where half of it asserts 2.

## Checks run

- `pnpm install --frozen-lockfile`: ERR_PNPM_IGNORED_BUILDS exit 1 (as in round 1); packages installed.
- Built geo and huddle-engine.
- `TEST_DB_REUSE=1 pnpm exec vitest run test/contract/linkouts.test.ts`: 32 of 32 passed.
- `tsc --noEmit` (apps/api): no errors. `eslint` on the two files: clean.
- 8 throwaway probe tests plus a Node tag-length script: run, then removed. Not committed.
- `linkouts-db.test.ts`: NOT run (no database here).

## Founder said

Nothing.
