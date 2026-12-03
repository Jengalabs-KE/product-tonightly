# plsdemo-build hand-over

Status: finished

Model and effort: sonnet, high. Task plsdemo, part build, attempt 1.
Branch: claude/plsdemo-build-a1-gos81b (base d172d01).

## What I did

A store reviewer can sign in with one fixed phone number and one fixed code, and finds a lived-in app.

- **Settings.** `REVIEWER_LOGIN_PHONE` and `REVIEWER_LOGIN_CODE`. Both empty means off. One alone, a number outside the fixture range (`+254 000 ...`), or a weak code (not 6 digits, a run, a repeat) stops the API from starting. A config built in code is held to the same rules.
- **Sign-in.** For exactly that number the API stores the fixed code as a normal `auth_codes` row and sends no SMS. Verification is the unchanged code path, so 5 tries, 5-minute expiry, one code per 30 seconds, 5 codes an hour and 15 attempts an hour per number, 30 requests an hour per IP and 10 an hour per device all apply. Any other number is unchanged. In production the fixture range is still refused, except for the reviewer number.
- **No privileged account.** Even with the right code, the reviewer number is refused (403) if the account holds a staff role, a venue staff row, a pending or verified venue claim, or a claimed place.
- **Seed.** `apps/api/scripts/seed-reviewer.ts`: five made-up friends (`demo_` handles, no phone, no email), a crew, eight "Demo ..." places, three plans (voting, locked, happened) with members, pitches and votes, ten friends' reviews, visits, saves. Fixed IDs plus upserts. One transaction. Needs `--confirm` on staging and production. Refuses an account with a staff or venue role, or one being deleted.
- **Guide.** `docs/ops/reviewer-login.md`: switch on and off, run the seed, text for the store review notes, what to decide before seeding production.

## Files changed

- `apps/api/src/config.ts`: new setting, parsing, checks, `reviewerCodeFor`
- `apps/api/src/modules/auth/accounts.ts`: `holdsPrivilegedRole`
- `apps/api/src/modules/auth/otp.ts`: reviewer start path, production exception, guard on verify
- `apps/api/scripts/seed-reviewer.ts` (new)
- `apps/api/test/auth/reviewer-login.test.ts` (new, 22 tests)
- `apps/api/test/auth/reviewer-seed.test.ts` (new, 14 tests)
- `.env.example`, `apps/api/.env.example`: the two setting names, nothing after them
- `docs/ops/reviewer-login.md` (new)
- `.handover/plsdemo-build.md`

Nothing outside the allowed list was changed.

## Tests run

Database used: a throwaway Postgres 16 on 127.0.0.1:54422 that I built in this container, with the repo's 48 migrations applied. The Supabase-managed parts (roles, `auth`, `realtime`, `storage`, `vault`) are my own stand-ins, because there is no Docker here. So this is a real database but not the real Supabase stack.

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/api typecheck`: clean. `pnpm --filter @tonightly/api lint`: clean.
- Auth tests (`test/auth`, final code, run twice in a row on the same database to prove they can be run again): both runs print `Test Files  4 passed (4)` and `Tests  75 passed (75)`. That is the 39 existing plus 36 new (22 in `reviewer-login`, 14 in `reviewer-seed`). The seed test file clears the demo world before and after itself; an earlier version failed on a second run against the same database, and I fixed that.
- Full API suite on a freshly built database (run just before the seed-test clean-up edit, which touches only `reviewer-seed.test.ts`; that file passes in the auth runs above): `Test Files  3 failed | 27 passed (30)` / `Tests  5 failed | 341 passed (346)`.
- The 5 failures are in `test/contract/linkouts.test.ts` (3), `test/integration/plan-flow.test.ts` (1) and `test/parties/privacy.test.ts` (1). I ran those same three files on an untouched checkout of the base commit on a fresh database: the same 5 fail the same way (`Tests 5 failed | 28 passed (33)`). So this change did not cause them. I did not find the cause. The plan-flow one reads `realtime.messages`, which my stand-in `realtime.send` never fills, so it is probably the stand-in. I do not know about the other four. Not counted as passed.
- Not run as asked: `pnpm turbo run lint typecheck test --filter=@tonightly/api`. Turbo cannot start the package manager in this container ("Exec format error"). I ran the same lint, typecheck and test scripts through `pnpm --filter` instead, and built the three workspace packages the API imports (`contracts`, `geo`, `huddle-engine`) by hand first.
- Not run: `apps/api/scripts/test-db.sh` (needs the Docker stack `supabase_db_tonightly`). I used `TEST_DB_REUSE=1` with my own database.
- Not run anywhere real: the seed against staging or production, and a real device sign-in. Nothing was deployed.

## Self-check against "Done when"

- **With the settings unset, the fixed code is refused (test).** Done. `reviewer-login.test.ts`: config is off in every environment; `with the settings unset, the fixed code is refused` (a normal SMS goes out and the fixed code gives `code_wrong`; with no code opened it gives `code_expired`); production still refuses the fixture range.
- **The fixed code works only for the fixed number (test).** Done. `works only for the fixed number...`, `a number next to the reviewer's is an ordinary number`, and `reviewerCodeFor` checks. A local spelling of the same number is the same number.
- **Wrong tries are limited like any code (test).** Done. 5 tries then dead (even for the right code), 5-minute expiry, 30-second and hourly start limits, per-IP cap, and a cap of 15 attempts an hour per number after which even the right code gets a 429.
- **The reviewer account has no staff or venue role (test).** Done. After the seed and after signing in with the fixed code, the account has no staff role, venue staff row, claim or claimed place, and a staff route gives 403. Also tested: if any of those is added, sign-in with the fixed code gives 403 and the seed refuses. A real staff member signing in with an ordinary SMS code is not held back.
- **The seed holds no real name or number and runs twice cleanly (test).** Done. Tests check the made-up markers (`demo_`, "Demo ...", "(demo)"), that the file has no phone number, email address or web address, and that the crew has no phone or email stored. Run twice and a third time a week later: every row count is the same, no second account is made, dates move on. Changes made by a reviewer (renamed plan, deleted review, changed vote) are put back. The seeded world also reads back through the real API (`listCrews`, `listPlans`, `getPlan`, place Takes, my Takes, Saved).
- **Hand-over says `Status: finished` and is pushed.** This file.

## Things worth knowing

- **Bug the tests caught in my own seed:** `occasion` must be `night_out`; the API's contract check turned a bad value into a 500. Fixed. A second bug: with a new reviewer account and plans already in place (a deleted or rotated account), the new organiser was not a plan member and the votes failed. Fixed (organiser and owner are put back; authors are repointed). Both have tests.
- **TEST_DATABASE_URL in this container points at a different project's database** (`transport_os_test` on 127.0.0.1:5432), not ours. I did not use it on purpose. Two of my earliest runs did hit it by accident, before I noticed: they failed at the first role switch (`role "service_role" does not exist`), before any query on our tables got through, and a few test lines that run `delete`/`insert` on tables like `public.rate_limits` would have errored there too because those tables should not exist in a transport database. I could not verify that without reading that database, which I should not. From then on every run pinned `TEST_DATABASE_URL` to my own database. Someone who owns that database may want to look.
- **Container changes (not in the repo):** I installed `postgresql-16-postgis-3` and `postgresql-server-dev-16` with apt, built pgvector 0.8.0 from its public source (Ubuntu's 0.6.0 lacks `sparsevec`), and kept my database in `/var/tmp/plsdemo-pgdata`. I stopped and started only the Postgres I started, by PID.

## Known limits

- **Seeding production makes the "Demo ..." places live for real users in Nairobi.** The guide has a one-line SQL to hide them and says so. Whether to seed production or point the stores at staging is Nilay's decision (see "Decide before you seed production").
- **A fumbling reviewer can lock the number for up to an hour** (limits are the same as any number, on purpose). Anyone who knows the number can trigger that too. The review-notes text asks the reviewer to enter the code once.
- **The fixed code is a shared secret.** Guessing is bounded to 15 tries an hour per number.
- **A reviewer's own reviews are public by default.**
- **Rotating the number leaves the old demo account behind.** The new account is made without the `reviewer_demo` handle. Tested.
- The seed's data shapes were checked against this repo's migrations and the API's contracts on my stand-in database. I have not run it on the real Supabase stack.

## What is left

- Nilay chooses the number and the code and puts them in the host's secret store (never in git).
- Run the seed on the chosen environment with `--confirm`, after Nilay says yes, and decide about production demo places.
- Fill in the store review notes with the number and code (text is in the guide).
- Review round 1 follows (decision 144). Ask the reviewer to run the full API suite on the real Supabase stack, where the 5 unrelated failures may well pass.

## Founder said

Nothing typed by Nilay in this session as of 2026-12-03 22:12 UTC. I changed nothing because of him.
