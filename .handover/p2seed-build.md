Status: finished
Model and effort I ran as: opus, medium

What I did: Added STAGING_SEED_SIGNIN (off unless exactly "on"; works only when TONIGHTLY_ENV=staging). When on, /auth/otp/start sends no SMS and makes no code, and /auth/otp/verify accepts any 6 digits, makes the account on first use and marks it in the audit log as a staging test account. The API refuses to start if the variable is set at all in production; the demo-secret refusal is untouched.

Files changed:
- apps/api/src/config.ts (switch, `seedSignInActive()`, production refusal in `loadConfig` and `checkConfig`)
- apps/api/src/modules/auth/otp.ts (seeded path in `startOtp` and `verifyOtp`)
- apps/api/src/runtime.ts (warns in the log at start when the switch is on, or set but ignored)
- apps/api/test/auth/staging-seed-signin.test.ts (new, 10 tests)
- .env.example (STAGING_SEED_SIGNIN line)
- .handover/p2seed-build.md

Tests run and result (cloud container; local Supabase db started with Docker, test db built with TEST_DB_FROM_TEMPLATE=1, TEST_DATABASE_URL pointed at the local test db):
- pnpm install --frozen-lockfile: pass
- pnpm --filter @tonightly/api typecheck (`tsc --noEmit`): pass, no errors
- pnpm --filter @tonightly/api lint (`eslint .`): pass, no problems
- pnpm --filter @tonightly/api test (full suite):
  ```
   Test Files  20 passed (20)
        Tests  208 passed (208)
  ```
- New file alone plus the old sign-in tests (test/auth/): `Test Files 2 passed (2)`, `Tests 39 passed (39)`
- Base failures: none.

Self-check against the brief:
- Off by default: tests "is off by default", "is off for any value but exactly 'on'" (unset, "", "ON", "true", "1", " on" all off), "is off by default: a made-up code does not sign in" (API: wrong code still gets code_wrong / code_expired), and "does nothing outside staging even when set to 'on'" (test env with the switch on still needs the real code).
- Any number signs in on staging when on: tests "signs in any number on staging with no code, seeding the account on first use" (no SMS sent, no code row, any 6 digits sign in, new member account, audit row `auth.staging_seed_account` with stagingTestAccount=true, second sign-in finds the same account and adds no second mark) and "signs in a number outside the SMS countries on staging" (+44 7700 900xxx fictional range).
- Production with the switch set refuses to start: test "production with the switch set refuses to start, with a clear message" (loadConfig throws the message for "on" and for any other value such as "ON", "true", "1", "off"; checkConfig also refuses a code-built config). Every entry point (server.ts, server-main.ts, worker.ts, whatsapp mains) calls loadConfig before starting. Test "production without the switch starts, and the demo-secret refusal is unchanged" checks the old refusal text is the same for staging and production.
- Tests cover each line: names above, all in apps/api/test/auth/staging-seed-signin.test.ts.
- Hand-over says Status: finished and is pushed: this file.

Known limits:
- The API contract still has two calls (start, then verify with a 6-digit code). The server needs no real code, but the apps still show the code screen. For a true "no code step" the web and mobile sign-in screens must, when staging seeded sign-in is on, call verify straight after start with any 6 digits (for example 000000). That is app work outside this part's files; the API does not tell the app the switch is on (the start response shape is fixed by @tonightly/contracts).
- "Marked as a staging test account" is an audit_log row (action `auth.staging_seed_account`, detail stagingTestAccount=true), not a column on users: a schema change was outside this part's files. To list them: `select target_id from public.audit_log where action = 'auth.staging_seed_account'`.
- In seeded mode the start call still counts per IP (30 an hour) and verify per IP (60 an hour) and per number (15 an hour); a whole team on one office IP could hit the start limit. The SMS country list and the company-wide SMS caps are skipped, since no SMS goes out.
- STAGING_SEED_SIGNIN is documented in the root .env.example only; apps/api/.env.example (which config.ts says lists every variable) was outside this part's files, so it lacks the line.
- Suspended accounts are still refused, and a production-only check on the fake +254000 range is unchanged.

What is left or risky: the app-side auto-verify (see Known limits). Turning the switch on lets anyone who reaches the staging API sign in as any number, including taking over another tester's staging account by typing their number: keep staging test-only with no real user data.

## Founder said
nothing
