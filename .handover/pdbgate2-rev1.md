# Hand-over: pdbgate2 review, round 1

Status: finished
Model: opus. Effort: high.
Branch: claude/pdbgate2-rev1-a1-buxkcq

Review of `oracle/pdbgate2` (tip 53b60444) against `main`. Report: `.review/pdbgate2-r1.md`.
Result: 4 findings, all minor. No blocker, no major. Tests: pass. Verdict: minors only.

## Look for, item by item

1. Done when and targets: hold. Every target and item has rows with counts. Ingest shows 0 skipped. pltrend's three
   migrations apply after main's 52. The migration report has its `git ls-tree` lines. Only the two files differ.
   Round 1 was earned: the brief has a "Done when", the builder recorded counts and failure lines, and the known
   limits are listed. The builder did not check its work line by line against "Done when".
2. Wrong claims: the failure causes (015 job count, "Let Tilly pick" timers) are right, and the suites and counts
   check out. Findings 2 and 3: "pladmin passed" did not test pladmin's own change, and the API rows do not show
   which database they used (`TEST_DATABASE_URL`).
3. Migration report: recomputed, and right for 4 Dec. It misses one clash, plsblock_02 against main's
   `20261205150000` (finding 4).
4. Merge advice: pltrend was tested alone, which the summary does not say, and pltrend and pladmin conflict in
   `apps/admin/test/db/rights.test.ts` (finding 1).
5. Rules: hold. No code, tests or main changed. Only local test credentials. No personal data.

## Checks

Ran:
- the diff file list
- the migration `git diff` and `git ls-tree` checks over all `origin/oracle/*` refs, now and as of the run
- `git merge-tree` of pltrend and pladmin
- the conflict-marker grep
- ranking `test/trending.test.ts` (27 passed)
- admin unit `trending.test.tsx` (16 passed)
- the ingest suite with no database (77 tests: 57 passed, 20 skipped)

Could not run: any database test. There is no database container in this cloud session, and the brief says not
to repeat the database runs. I could not check the supabase CLI's `--remote` flag (the binary is not in the
install).

## Founder said

(nothing)
