# pxwasettings-chk hand-over

Status: finished
Model and effort: as the brief set them (effort high). The model's name stays out of the repository.

## What changed

- The pxwasettings branch at `c3b65b8fd` merged with `origin/main` at `b474be546`, pushed as `2bb6ffeeb`. **Clashes: none.**
- `.review/pxwasettings-chk.md`: the report. **0 blockers, 1 major, 6 minors. Tests: fail** (one test).
- No product file changed after the merge.

## Tests

```
apps/api WhatsApp, no stack            Test Files  6 passed (6)               Tests  53 passed (53)
apps/api WhatsApp database tests       Test Files  12 passed (12)             Tests  108 passed (108)
apps/api venue guard, routes, wiring   Test Files  3 passed (3)               Tests  91 passed (91)
apps/api 8 neighbour files             Test Files  1 failed | 7 passed (8)    Tests  1 failed | 182 passed (183)
services/whatsapp                      Test Files  30 passed (30)             Tests  882 passed (882)
services/notify                        Test Files  17 passed (17)             Tests  290 passed (290)
services/agents, cost map              Test Files  1 passed (1)               Tests  54 passed (54)
apps/web venue pages                   Test Files  8 passed (8)               Tests  76 passed (76)
apps/web legal links                   Test Files  1 passed (1)               Tests  10 passed (10)
tests/unit visible name                Test Files  1 passed (1)               Tests  5 passed (5)
infra/staging/test-staging.sh          exit 0, 223 ok, 0 FAIL
```

Type checks clean: `apps/api`, `services/whatsapp`, `apps/web`. Lint clean on the changed files.

## Done when

1. Merged locally with `origin/main`, pushed to this branch, each clash named: **done**, no clash.
2. The API refuses to start with `WA_WITH_API=1` and a required setting missing; no default left outside test folders: **yes**.
3. Without `WA_WITH_API` the API and venue pages work: **yes**, same as `main`. Pages checked signed out.
4. Compose hands the settings to the API, no secret value in the repository: **yes**.
5. The SQL query returns only a count and changes nothing: **yes**, run on a local database with made-up rows. See m1 for what it counts.
6. Report, commits and comments give no reason for the change: **yes**.
7. Tests of changed files and neighbours, type checks: **run**. One test fails, M1.
8. Report in `.review/pxwasettings-chk.md`: **done**.

## Known limits

- The full API and web suites were not run.
- Venue pages were not opened signed in, and the venue page's browser walk was not run.
- The query was not run on staging.

## What is left

- Fix M1 before landing: two lines in `apps/api/test/auth/tester-codes.test.ts`, written out in the report and tried.
- Decide which count is wanted (m1).
- m2 to m6 can follow.
