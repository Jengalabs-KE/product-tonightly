# pvai-rev hand-over

Status: finished

Model: opus. Effort: high.

Task: first review of PVAI (AI spend cap and opted-out addresses). Report only.

## Result
Not clean: 1 blocker, 1 major, 7 minors. The report is `.review/pvai-r1.md`.

- Blocker: an opted-out address with a backslash, a space, an accent or a query after a slash is still read. The reader checks a different spelling from the one staff typed.
- Major: a Take draft whose model call fails is charged nothing, so trying again passes the budget.
- Both are on `main` too. The branch makes nothing worse than `main`.

## What changed
Only `.review/pvai-r1.md` and this file. No product code. The local merge was not pushed.

## Tests run
On the pvai branch merged with `origin/main` f4032ee60:

- API, Ask module, run in six parts:
  - `Test Files  4 passed (4)` / `Tests  9 passed (9)`
  - `Test Files  1 passed (1)` / `Tests  33 passed (33)`
  - `Test Files  1 failed | 1 passed (2)` / `Tests  1 failed | 16 passed (17)`
  - `Test Files  2 passed (2)` / `Tests  9 passed (9)`
  - `Test Files  2 passed (2)` / `Tests  24 passed (24)`
  - `Test Files  2 passed (2)` / `Tests  8 passed (8)`
- The one failure is in `level1.test.ts` and is the same on `main` alone: `Tests  1 failed | 17 passed (18)`
- Agents, whole suite in two halves: `Tests  1717 passed (1717)` and `Tests  447 passed (447)`
- `tsc --noEmit` clean in `apps/api` and `services/agents`. ESLint clean on the changed files.

## Done when
- Reviewed merged with `origin/main`, merge not pushed: yes.
- Speech-to-text estimate and the minimum billed seconds: checked, correct.
- Retries counted against the budget: checked. Correct in the adapter, not for Take drafts (finding 2).
- Opt-out addresses with pattern signs: checked. `_` and `%` correct, others not (finding 1).
- A settle error hiding the step's own error: checked. Correct in `paid.ts` once the step runs. Two places left (findings 3 and 4).
- Must, a budget is never passed by a retry: not fully met (finding 2).
- Must, an opted-out address is never read: not met (finding 1).
- Diff tests and type checks run: yes.
- Report with counts and the Tests line at the top: yes.

## Known limits
- The database was a throwaway local Postgres 16 with stand-ins for the hosted parts, not the hosted Postgres.
- The rest of the API suite and the database test packages were not run. No real host was called.
- Finding 4 was read in the code, not run.

## What is left
A fix round for findings 1 and 2, then a second review. Findings 4, 5 and 9 are in files this task's builder was told not to touch or did not own, so each needs an owner.
