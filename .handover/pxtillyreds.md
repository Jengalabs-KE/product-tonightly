# pxtillyreds

Status: finished

## Would a person in the friends' test meet it?

No. The product is right and only the test's fake database was out of date. "Let Tilly pick" works as before when staff have paused nothing.

One condition, already recorded by pwfix-pause: migration `20261224070300_pwfix_pause_01_agent_pauses_on.sql` must be applied before the new API starts. Without it, "Let Tilly pick" fails for people.

Ran as: the model the brief set, effort medium.

## Cause

Commit `bd7c3143f` ("stack-g 3", the pwfix-pause work) made "Let Tilly pick" ask `private.agent_pauses_on` whether staff have paused picks. The advisory tests' fake database did not answer that read and returned no rows, so the two tests stopped with a TypeError. The real function always returns one row. pwfix-pause did not run the advisory tests.

Checked: with `tilly-pick.ts` as it was before that commit, the module passed 39 of 39.

## What changed

`apps/api/src/modules/advisory/test/fake.ts`: the fake now answers the pause read with "nothing paused". No test was loosened or skipped. No product code changed.

## Tests run

Advisory module (`pnpm exec vitest run --config src/modules/advisory/vitest.config.ts`, from `apps/api`):

```
Before:  Test Files  1 failed | 2 passed (3)   Tests  2 failed | 37 passed (39)
After:   Test Files  3 passed (3)              Tests  39 passed (39)
```

Type check (`apps/api`): passes. Lint on `src/modules/advisory`: passes. Only the advisory tests use the fake. The full suite and database tests were not run.

## Done when

- Which commit made them red: `bd7c3143f`.
- Test or product wrong: the test (its fake database).
- Fixed without loosening or skipping: yes.
- Advisory module tests and neighbours: 39 passed.
- Type check: passes.
- Hand-over: this file.

## Known limits

- The pause itself is not tested here; `apps/api/src/modules/ask/test/pause.test.ts` covers it and was not run.
- The assigned branch name does not follow the repository's `cloud/tonightly-<task>` rule. Rename it when merging.

## What is left

Landing by the orchestrator.
