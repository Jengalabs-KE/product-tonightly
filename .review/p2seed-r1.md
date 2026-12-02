Round: 1
Findings: 6
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/auth/otp.ts:141 With the switch on, seeded sign-in also opens accounts that already exist, including ones with a staff or founder role. Staging does not require STAFF_GATEWAY_SECRET (config.ts only requires it in production), so anyone who can reach the staging API and knows a staff member's staging number gets their staff tools with no code. Decision 44 accepts "any phone number", so this is Nilay's call. Suggested fix: in seeded mode keep the real code step for accounts that hold a staff role, or have checkConfig refuse staging with the switch on and no STAFF_GATEWAY_SECRET.
2. [minor] apps/api/src/config.ts:2 The file says every variable has a line in apps/api/.env.example, but STAGING_SEED_SIGNIN is only in the root .env.example. Add the same line to apps/api/.env.example.
3. [minor] apps/web/src/consumer/session/SignIn.tsx:1 Decision 44 says "with no code step", but the web and mobile sign-in screens still ask for a code and cannot tell the switch is on. Testers have to know to type any 6 digits. The builder listed this as a known limit. Suggested fix: a follow-up part that skips the code screen on staging builds, or tells testers in the staging release notes to type 000000.
4. [minor] apps/api/src/modules/auth/otp.ts:35 In seeded mode the only limits are per IP (start 30 an hour, verify 60 an hour). The company-wide caps are skipped, so many IPs can create as many staging accounts as they like. No SMS cost, but the staging database can be flooded. Suggested fix: keep a company-wide hourly cap on new seeded accounts.
5. [low] apps/api/test/auth/staging-seed-signin.test.ts:131 "does nothing outside staging even when set to 'on'" only calls verify with no start. It does not show that start still sends a real SMS and makes a code in test/local with the switch on. Suggested fix: call start, assert one SMS was sent, then show a wrong code gets code_wrong.
6. [low] commit 69ca34c (merge into oracle/p2seed) The merge subject names the branch "claude/p2seed-build-a1-9rltmc", which puts the AI vendor's name in a commit message (CLAUDE.md rule 8, decision 146). This merge was made by the orchestrator, not the builder. Suggested fix: name the part, not the branch, in orchestrator merge messages.
Tests: pass
Verdict: minors only
Attacks: 24
Attacks that worked: 0

## Notes

Round 1 earned (decision 144 (6)): yes. The brief's Done when has a test per line (quoted in the review brief). The builder ran typecheck, lint and the full API suite and pasted the result (208 of 208). The self-check against the brief and its known limits are in .handover/p2seed-build.md.

Checks I ran on the branch (cloud container, local Supabase database in Docker, test database copied from the migrated template):
- `pnpm --filter @tonightly/api typecheck`: pass (after building @tonightly/geo and @tonightly/huddle-engine, which the API imports from dist)
- `pnpm --filter @tonightly/api lint`: pass
- `pnpm --filter @tonightly/api test` (full suite): `Test Files 20 passed (20)`, `Tests 208 passed (208)`
- Note: this container had TEST_DATABASE_URL pointed at an unrelated database; with it pointed at the local test database everything passes.

Done when, line by line:
- Off by default (test): holds. "is off by default", "is off for any value but exactly 'on'", "is off by default: a made-up code does not sign in".
- Any number signs in on staging when on (test): holds. "signs in any number on staging with no code, seeding the account on first use", "signs in a number outside the SMS countries on staging".
- Production with the switch set refuses to start (test): holds. "production with the switch set refuses to start, with a clear message". Every entry point (server.ts, server-main.ts, worker.ts, whatsapp server-main.ts and worker-main.ts) calls loadConfig at the top, before it listens.
- Tests cover each line, names in the hand-over: holds.
- The change does what the goal says and nothing extra. The old demo-secret refusal is unchanged.

Attacks on the production guard and the switch (none got past as a blocker or major):
1. production + "on": refused. 2. production + "ON", "true", "1": refused. 3. production + " on": refused. 4. production + tab/newline around "on": refused. 5. production + "false": refused. 6. production + spaces only: starts, switch off (safe). 7. TONIGHTLY_ENV "Production" + on: refused, env unknown. 8. " production": refused. 9. "prod": refused. 10. TONIGHTLY_ENV unset + on: local, switch inactive. 11. "Staging" + on: refused. 12. staging + "on\n": switch off. 13. a production config built in code with the flag: checkConfig refuses. 14. test env + on through the API: real code still needed. 15. worker and WhatsApp entry points: all go through loadConfig. 16. server-main spreads config for the notify worker: env kept, nothing changes. 17. seeded start to a number outside the SMS countries: no SMS, no cost. 18. seeded start never calls the SMS provider. 19. seeded verify with a code that is not 6 digits: refused by the contract. 20. seeded verify for a suspended account: still refused. 21. seeded verify with a guest name: guest made and marked. 22. second seeded sign-in: same account, no second mark. 23. staging takeover of a staff account with no gateway secret: works, but inside decision 44; filed as finding 1 (minor). 24. many seeded accounts from many IPs: works on staging only; filed as finding 4 (minor).
