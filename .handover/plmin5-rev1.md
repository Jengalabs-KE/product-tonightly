# Hand-over: plmin5 rev1 (review round 1)

Status: finished
Model: opus, effort: high

Reviewed `origin/oracle/plmin5` at `eefed85` (part fix1, commit `822b64b`) against `origin/main`.
Report: `.review/plmin5-r1.md`. It has 7 findings: 0 blockers, 1 major, 4 minors, 2 lows. Tests pass. Verdict: fix needed.

- The major is about the record, not the code. The fix1 hand-over leaves out lint and does not paste the typecheck output. I ran both and both are clean, so the fix is to add them to the hand-over.
- Minors:
  - Finding 9's sliding area screen is only partly held: the greedy mix breaks it where a clean order exists.
  - A `limitsHit` of `"{}"` (an empty Postgres array as text) is read as a hit.
  - Input order still decides between equal-score copies, against the module's own promise.
  - `display` cleaning can be got round with class instances or deep nesting.

## What ran
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then built `@tonightly/geo` and `@tonightly/fixtures` for the typecheck.
- `vitest run test/explore.test.ts` (in packages/ranking): 91 passed (91).
- `pnpm --filter @tonightly/ranking typecheck`: clean.
- `eslint src/explore.ts test/explore.test.ts`: clean.
- Extra: `vitest run test/affinity.test.ts`: 34 passed (34). It calls the changed function. It runs in under a second and needs no database.
- The new test file against the old `explore.ts`, in a scratch checkout of `main` outside the repo: 13 failed, 78 passed. That confirms each new test fails before the fix.
- Not run: `test/db/affinity.test.ts` (needs a database).
- Probe scripts lived only in the scratch folder. Nothing outside my two files was changed or committed.

## Founder said

(nothing)
