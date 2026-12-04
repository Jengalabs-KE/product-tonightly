Status: finished
Model and effort I ran as: opus, high
What I did: a money review, round 1, of Square up in the API (routes, tables, contract, tests), the Square up maths and its two app copies, and the rest of services/payments, at main 801de84.
  Each earlier fix (B1 to B3, M1 to M10) was checked against its test, the 16 open minors were re-rated, and every caller outside the package was listed. The report is .review/plpayfx-r1.md. Nothing was fixed.
Verdict: fix needed (Findings: 16, Blockers: 0, Majors: 1, minors 10, low 5)
Tests run and result:
  timeout 900 pnpm --filter @tonightly/payments test: pass. "Test Files  6 passed (6)", "Tests  190 passed (190)", the same as the README's 190 in 6 files (run at 2de7710a; main adds a seventh file, cost-map.test.ts)
  timeout 900 pnpm --filter @tonightly/payments typecheck: pass (tsc --noEmit, no errors)
  timeout 900 pnpm --filter @tonightly/payments lint: pass (eslint ., no errors)
  pnpm install --frozen-lockfile exited 1 only because pnpm refused the esbuild and sharp build scripts; the packages were installed.
  The API contract tests were read, not run (they need a database).
What is left or risky: the one major is in the Square up API. If the collector leaves the Plan, is removed or deletes their account, the open Square up can never close, and their M-Pesa number stays readable by the Plan. On deletion, getSquareUp also answers 500. Fixing it needs a new migration (delete_account) and the API's database tests on the server.
  Not read in full: refund-policy.ts (the 9.4 table was not re-checked row by row), reconcile.ts, rules.ts, split-deposit.ts, provider.ts, mock-provider.ts, types.ts, and daraja/refunds/rules tests beyond their names (listed in the report's "Not checked").

## Founder said
nothing
