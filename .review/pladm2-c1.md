Round: 2
Findings: 2
Blockers: 0
Majors: 1
1. [major] .review/pladm2-r2.md:5 (finding 1 there) is still open: tests not earned. On the real stack only the 4 browser tests have run, at a3e14176 (before fix3): 2 passed, 2 failed (branch oracle/pladm2-mac-tests, .review/pladm2-mac-tests.md at 5a1a5ca4). fix3 (afd2c62d) targets exactly those two failures but no browser run of it exists, and I found no run of the claims db project (9) or the admin db suite (99) on a real stack. Suggested fix: on a fresh database built from this branch, run the commands in r2 finding 1 (expect db 9, admin test:db 99, browser 4) and paste the counts.
2. [low] .review/pladm2-mac-tests.md The Mac browser result is on oracle/pladm2-mac-tests only, not on oracle/pladm2, so the branch to be merged carries no record of the failures fix3 answers. Suggested fix: bring that file onto the task branch with the re-run result.
Tests: pass
Verdict: fix needed

Checked: `git diff 4ca5a799..afd2c62d`, tip afd2c62d.

Earlier blockers and majors
- r2 major 1 (tests not earned): still open, see finding 1. No earlier blockers.

The fix in the diff (confirmation lost after a decision), judged by reading
- Cause: the page replaced `DecisionForm` with a paragraph once the status changed, which dropped the action state.
- Now `DecisionForm` is always rendered at the same place in the tree and only receives a new `status`, so its state should survive the refresh after `revalidatePath`. The siblings before it do not change in number.
- A decided claim shows no form, button or reason box. A reload shows no confirmation. A refused decision on a pending claim still shows its error.
- This matches what the browser spec asserts (e2e/claims.spec.ts: message visible, then reload, then no `claim-decision`). Not proven in a browser.
- No new data is read or shown; no server, database or migration change. Nothing extra in the diff beyond the fix, its tests and the round 2 report text.
- The new unit tests assert real output and weaken no existing test.
- The minors and lows of round 2 are untouched by this diff.

Tests (Mac, 4 Dec, branch at afd2c62d plus this part's own files)
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (esbuild and sharp builds not approved, expected).
- `pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit`: Test Files 1 passed (1) / Tests 32 passed (32).
- `pnpm --filter @tonightly/admin typecheck`: pass (tsc --noEmit, no output).
- NOT RUN: the claims db project, admin test:db and the 4 browser tests (this part runs no local database or browser stack).
