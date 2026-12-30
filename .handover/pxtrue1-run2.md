Status: finished

Commit run: ac16815624227259c0d5d14afd71c6df66fca42a

## Counts
Part 1/4: Built tonightly_api_test from 171 migrations.
     Test Files  46 passed (46)
          Tests  663 passed (663)
       Duration  266.21s
Part 2/4: Built tonightly_api_test from 171 migrations.
     Test Files  46 passed (46)
          Tests  626 passed | 5 expected fail (631)
       Duration  226.33s
Part 3/4: Built tonightly_api_test from 171 migrations.
     Test Files  46 passed (46)
          Tests  777 passed | 4 expected fail (781)
       Duration  258.20s
Part 4/4: Built tonightly_api_test from 171 migrations.
     Test Files  45 passed (45)
          Tests  629 passed (629)
       Duration  222.95s

All four parts: 183 test files passed; 2695 tests passed, 9 expected fail, 0 failed (2704).
Types (apps/api, tsc --noEmit): exit 0, no output.
Lint (apps/api, eslint .): exit 0, no output.

## Model and effort
Model: the one set in the task brief (not written here). Effort: low.

## What changed
No code. Only this file. The checkout of the commit stayed clean.

## Tests run
The four parts of the apps/api tests above, types and lint of apps/api. Nothing else. No file was run a second time, as none was red.

## Done when
- Every count line is in this file: yes.
- It is pushed: yes, on the assigned branch.
- No test runs any more: yes (process check after the last part).

## Set-up notes and known limits
- Shared packages: `pnpm turbo run build --filter='@tonightly/api^...'` could not start its build commands here ("Exec format error"). The same builds were run with `pnpm --filter '@tonightly/api^...' run build`: geo and huddle-engine built.
- `pnpm db:start` stopped on its network check in this container. The network it wants (bound to 127.0.0.1) was created by hand, then `pnpm db:start` ran as written.
- Each part rebuilt its own database through the tests' own global set-up.
- The assigned branch name does not use the prefix the repository's rules give for cloud sessions; the brief's assigned branch was used.

## Left to do
Nothing in this task.
