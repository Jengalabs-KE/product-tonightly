# pwalk2: walk 2 of 16 (web, first visit)

Status: finished

Report: `.review/pwalk2-r1.md`
Walked commit: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (branch `oracle/stack-1224a`)
Model and effort: as set in the brief. The exact name is in the final answer to the orchestrator, not in the repository.

Result: 0 blockers, 2 majors, 21 minors. 12 of 12 rows walked, 6 to walk again.

1. `/save-link`: "Sign in to save" loses the pasted link and the picked place.
2. `/ask`: with a saved Halal need, Tilly says the area has no food and does not say the need was used.

## Done when

- Every row has a result: yes, 12 of 12.
- Each row not walked has its reason: yes, there are none.
- The counts at the top agree with the table: yes, counted.
- Every process and database started is stopped: yes. API, web, the local database, its network and `dockerd`.

## Known limits

- None of the tasks named in table B is in the walked commit or on `origin/main`, so all six rows of B need another walk.
- The six pages that need sign-in, and `/me/plan` while signed in, were not seen at laptop width or in dark theme.
- The made-up places carry no diet marks, so a Halal ask is always empty here.
- Only the rules answered for Tilly. No model was used.
- No security or privacy fault was found on these pages.

## Set-up notes

- What worked: start `dockerd`, make the network by hand, `pnpm db:start`, build the packages, `e2e:db`, then the journey's API and `next start`. About 5 minutes in all.
- The API and the web also took `GUEST_GATEWAY_SECRET`, copied from `tests/journey/support/env.ts`.
- A second sign-in for one number within 30 seconds is refused. To go on at once, the rows in `rate_limits` were cleared in the local database.
- The commit was walked from a separate checkout, so this branch holds only the report, its pictures and this file.
- The assigned branch name goes against decision 146. It was kept because the brief allows pushes to the assigned branch only.

## What is left

- Fix the two majors, then walk those two pages again.
- Walk table B again once its tasks have landed.
