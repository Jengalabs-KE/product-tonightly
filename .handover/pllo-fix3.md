Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed both open majors in .review/pllo-c2.md, in apps/api/src/modules/linkouts/visitor.ts. The cookie now carries a signed "verified" flag (`id.exp.flag.sig`, flag inside the HMAC). `v` tokens and cookies use different signing domains (`linkout-vt|` and `linkout-c|`), so neither is valid as the other.
Files changed: apps/api/src/modules/linkouts/visitor.ts, apps/api/test/contract/linkouts.test.ts, .handover/pllo-fix3.md

| Finding | Change | Test (linkouts.test.ts) |
|---|---|---|
| 1 major: a `v` person's second tap was capped again | Cookie set from a valid `v` has flag 1 and is verified (no network cap). A cookie whose id equals a valid `v` id on the same tap is also verified, and an old flag-0 cookie is upgraded. | "25 `v` people on one IP, each with the cookie an earlier `v` tap set ... count in full on a second listing (with and without `v`)": 25 (old code: failed) |
| 2 major: a cookie value replayed as `?v=` skipped the cap | `v` is parsed with its own signing domain; a cookie value is never a valid `v`. A `v` token is also not a valid cookie. | "a cookie value replayed as `?v=` ... still count 21" (old: failed); "a `v` token is not a valid cookie value either" (old: failed) |

Tests run and result (raw):
- Before/after on the new tests, in memory (config without the database global setup): old visitor.ts `Tests  3 failed | 22 passed (25)`; fixed `Test Files  1 passed (1)  Tests  25 passed (25)` (all of linkouts.test.ts).
- apps/api `pnpm typecheck`: `$ tsc --noEmit` (no errors, exit 0). `pnpm lint`: `$ eslint .` (no output, pass).
- apps/api FULL `vitest run`: NOT possible here. There is no Docker daemon, so the database global setup fails ("Test Files no tests, Errors 1 error"). Run with the in-memory config, 14 database-backed files fail on the missing database (e.g. `Test Files` list shows sign-in 28 failed, worker 15 failed, linkouts-db 8 skipped); those fail on connection, not on this change. The in-memory linkouts file passes 25/25.
- packages/analytics `vitest run`: `Test Files  1 failed | 3 passed (4)  Tests  1 failed | 41 passed (42)`; the one failure is plan.test.ts "covers every event named in docs/product/18", known from earlier rounds; I did not touch that package.

Self-check against the brief:
- Each blocker and major has a fix and a test: both majors, table above, failing before and passing after.
- No file outside the list changed: only the three files above.
- Hand-over `Status: finished` and pushed: yes.
- No personal data: the cookie holds only a salted-hash id, an expiry, a flag and an HMAC.
- Zero spend: no new dependency.
Known limits: The database suite (incl. linkouts-db.test.ts) was not run; please run `test-db.sh` where Docker is. The store code is untouched and both fixes are before the store, so I expect it to pass. Old cookies in the wild (3 parts) stop being valid once: those visitors get a fresh cookie on their next tap, so one day's overlap may count once more. Minors 4, 5, 7, 8 from earlier rounds are untouched.
What is left or risky: the integrator still adds `mountLinkouts(app, deps)` to app.ts.

## Founder said
nothing
