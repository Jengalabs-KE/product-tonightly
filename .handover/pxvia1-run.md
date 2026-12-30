# pxvia1-run

Status: finished
Commit under test: c2b64ecd52ffccb5e2c7d1b49c7881ba1e368061 (detached checkout; head checked before the first run)
Ran as: sonnet, effort low

## Counts

### Part 1
| Run | Result |
|---|---|
| apps/web, `vitest run` | Test Files 242 passed (242); Tests 3250 passed (3250); exit 0 |
| apps/mobile, `vitest run` | Test Files 200 passed (200); Tests 3131 passed, 2 skipped (3133); exit 0 |
| API, part 1 of 4 (`vitest run --shard=1/4`), fresh database from 171 migrations | Test Files 46 passed (46); Tests 663 passed (663); exit 0 |
| API, part 2 of 4, fresh database | Test Files 46 passed (46); Tests 626 passed, 5 expected fail (631); exit 0 |
| API, part 3 of 4, fresh database | Test Files 46 passed (46); Tests 773 passed, 4 expected fail (777); exit 0 |
| API, part 4 of 4, fresh database | Test Files 45 passed (45); Tests 629 passed (629); exit 0 |

### Part 2
| Run | Result |
|---|---|
| `supabase test db`, database reset first and built from 171 migrations | Files=81, Tests=6051; All tests successful; Result: PASS; exit 0 |

### Part 3
| Run | Result |
|---|---|
| Types (`typecheck`): apps/web, apps/mobile, apps/api, packages/contracts | exit 0, all four |
| Lint (`lint`): the same four | exit 0, all four |
| packages/contracts, `vitest run` | Test Files 30 passed (30); Tests 379 passed (379); exit 0 |
| Web build (`build`) | exit 0 |
| Size check (`first-screen-check.mjs`) | First screens: 67 measured, 0 over 300.0 KB; biggest /plans/… at 299.7 KB; exit 0 |
| services/agents, the two cost-map test files | Test Files 2 passed (2); Tests 61 passed (61); exit 0 |

## Red tests
None. No test file was run a second time.

## What changed
No code. Only this file. The checkout under test had no changed files at the end.

## Set-up notes
- Shared packages: `pnpm install --frozen-lockfile`, then each package's `build` with `pnpm -r`. The task runner (`turbo run build`) could not start a child process here ("Exec format error"), so it was not used.
- uv 0.9.5 (the version the workflow file pins), Python 3.12.3 for the event reader.
- Database: `pnpm db:start`. The start script stopped on a network that did not exist yet, so the network was first made by hand with the same local-only setting the script uses.
- The first registry refused the pgTAP runner image (data limit); the command line tool then took the same version from its second registry.
- API parts: four (`--shard=1/4` to `4/4`), as in the last run of this work. 46 + 46 + 46 + 45 = 183 files, which is every API test file under `apps/api/test`.
- No workflow was run. The local database and Docker are stopped.

## Done when
- Every count line is in this file: yes.
- It is pushed: yes.
- No test runs any more: yes.

## Known limits
- The size check measures pages with no database, as it always does.
- Only the runs the task lists were made: no browser run, no real phone, no other package's tests.
- The biggest first screen is 0.3 KB under the limit.

## Left to do
Nothing in this task. Nothing was judged or repaired.
