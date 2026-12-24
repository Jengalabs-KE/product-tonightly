# pxwasettings-chk: WhatsApp settings are required, no defaults

Round: 1
Findings: 7
Blockers: 0
Majors: 1
Minors: 6
Tests: fail

Checked: the pxwasettings branch (`pxwasettings-config-gvkkfr`) at `c3b65b8fd`, merged with `origin/main` at `b474be546`.
The merge is on this branch at `2bb6ffeeb`. No product file was changed after it.
Checker: a fresh session that did not write the code. Made-up data only, on a local throw-away database.

**Verdict: the settings work as asked. One test in the API suite now fails. Fix it (two lines, tried), then land.**

## The merge

**Clashes: none.** `main` had not moved since the branch started.

## The questions asked

| Question | Answer |
| --- | --- |
| Does the API refuse to start with `WA_WITH_API=1` and a required setting missing? | **Yes.** Shown on the built `dist/server.js` that staging runs. See the table below. |
| Is any default left for either setting outside test folders? | **No.** Searched the whole repository, and the built file. The simulator makes random ones for each run. |
| Without `WA_WITH_API`, does the API work? | **Yes.** It starts with neither setting and answers. The WhatsApp routes are not there, as on `main`. |
| Do the venue pages work? | **Yes.** Six venue pages opened in a browser, signed out, against this API and against `main`'s: same status, same text, no page errors. The venue page tests pass. |
| Does compose hand the settings to the API? | **Yes, to the API only.** `docker compose config` shows all four there, none on the worker, web or front door. |
| Is a secret value in the repository? | **No.** Compose, the example file and the guide hold names only. Test values are made up and in test folders. |
| Does the SQL query return only a count and change nothing? | **Yes.** It ran inside a read-only transaction and gave one number, `2`, for 2 phone claims and 1 email claim. The rows and the database's write position were the same before and after. See m1 for what it counts. |
| Do the report, commits and comments give no reason? | **Yes.** Read in full: both commits, the hand-over, `STATUS.md`, every comment and the guide. |

The built API, `TONIGHTLY_ENV=staging` unless named:

| `WA_WITH_API` | Pepper | Vault key | Result |
| --- | --- | --- | --- |
| not set, or empty | missing | missing | Runs. Venue claim route 404 |
| `1` | missing | missing | Stops, names both |
| `1` | set | missing | Stops, names the vault key |
| `1` | missing | set | Stops, names the pepper |
| `1` | set | set | Runs. Venue claim route 401 (sign in first) |
| `1`, local | missing | missing | Stops, names both |
| `1`, with `WA_ENABLED=1` | set | set | Stops, names the next WhatsApp setting it needs |

No value is printed in any of these logs.

## Major

**M1. A test in the API suite now fails.** `apps/api/test/auth/tester-codes.test.ts:313`, the case for `src/modules/whatsapp/server-main.ts`. It starts that file with neither setting, so the API stops. On `main` the file passes, 39 of 39. Here it is 38 of 39.

- The product is right; the test needs the made-up settings. The builder's hand-over doesn't list this file as run.
- Fix, tried in a scratch copy (39 of 39 pass): add `import { WA_TEST_KEYS } from "../wa-keys";` and put `...WA_TEST_KEYS` at the end of the `env` on line 318.

## Minors

- **m1. The query counts claims from the site's form only.** It is right for that. Nothing in that column is written with either of the two settings, so its answer says nothing about rows that are. Decide which count is wanted before using the number.
- **m2. A missing setting takes the staging API down, not only WhatsApp.** The API container stops and restarts over and over, and the web and worker wait for it. `deploy.sh` doesn't check first, as the builder says. Fix: check both when `WA_WITH_API=1`, as it does for `GUEST_GATEWAY_SECRET`.
- **m3. The claim code link would open a made-up number on staging.** With `WA_WITH_API=1` and `WA_ENABLED=0`, `WA_DISPLAY_NUMBER` still falls back to `15550100000`, and compose doesn't pass it. New claims are refused while the venue terms are a draft, so few people can reach it today. Fix before the terms are final. It is not one of the two required settings.
- **m4. The run commands in the module's guide no longer work as written.** `apps/api/src/modules/whatsapp/README.md:69` and `:70` start the API and the worker with neither setting. Add the two names.
- **m5. The test that looks for values can miss one.** It reads four folders, line by line. A value kept in a constant and used on a later line passes it. The start-up tests catch a plain fallback, so the risk is small.
- **m6. The builder's hand-over and both branch names break decision 146.** Reword line 4 of `.handover/pxwasettings.md` and land under a clean name.

## Do the new tests catch a step back?

Tried in a scratch copy:

| Change put back | Result |
| --- | --- |
| A fallback for the vault key in the API | 7 of 14 fail |
| A vault key in `testConfig()` | 2 of 14 fail |
| A value in the compose file | 1 of 14 fails, and `test-staging.sh` fails |
| A value kept in a constant, used only for an odd `WA_ENABLED` | All pass (m5) |

## Tests

```
apps/api WhatsApp, no stack, with a real Postgres     Test Files  6 passed (6)               Tests  53 passed (53)
apps/api WhatsApp database tests (not run before)     Test Files  12 passed (12)             Tests  108 passed (108)
apps/api venue guard, route table, wiring             Test Files  3 passed (3)               Tests  91 passed (91)
apps/api 8 more files that use the WhatsApp module    Test Files  1 failed | 7 passed (8)    Tests  1 failed | 182 passed (183)
services/whatsapp                                     Test Files  30 passed (30)             Tests  882 passed (882)
services/notify                                       Test Files  17 passed (17)             Tests  290 passed (290)
services/agents, cost map                             Test Files  1 passed (1)               Tests  54 passed (54)
apps/web venue pages                                  Test Files  8 passed (8)               Tests  76 passed (76)
apps/web legal links                                  Test Files  1 passed (1)               Tests  10 passed (10)
tests/unit visible name                               Test Files  1 passed (1)               Tests  5 passed (5)
infra/staging/test-staging.sh                         exit 0, 223 ok, 0 FAIL
Type checks: apps/api, services/whatsapp, apps/web    exit 0 each
Lint: changed API and web files, services/whatsapp    exit 0 each
Simulator                                             All checks passed.
```

- The one failure is M1.
- The full API and web suites were not run.
- The venue pages were not opened signed in. `_e2e/harness.ts` starts and serves its pages; its browser walk (`f10.mjs`) was not run.
- `scripts/db-start.sh` fails with the Docker version here when its network doesn't exist yet. It is old and not from this work. I made the network by hand.
