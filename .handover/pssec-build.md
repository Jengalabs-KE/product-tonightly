Status: finished
Model and effort I ran as: opus, medium (Mac seat mac-sprint-pssec)
What I did: sign out everywhere (API route + web and phone button); sign-in and refresh accept an account inside its 7 deletion days (other routes still refuse it), 7-day wording restored; guest-link miss limit per address, GUEST_GATEWAY_SECRET wired on both staging services (production refuses to start without it); contacts consent withdrawal deletes matches; phone delete and download moved onto the real privacy routes (they called routes the API never served).
Files changed:
- apps/api/src/modules/auth/{accounts,otp,routes,sessions}.ts
- apps/api/src/modules/consents/routes.ts
- apps/api/src/modules/guests/routes.ts
- apps/api/src/modules/privacy/{README.md,routes.ts}
- apps/api/test/auth/security-t9.test.ts (new), apps/api/test/auth/staging-seed-signin.test.ts, apps/api/test/contract/privacy.test.ts
- apps/web/app/(consumer)/me/privacy/_parts/{DataRights,PrivacyScreen}.tsx, privacy-screen.test.tsx (new)
- apps/web/src/consumer/session/SignIn.tsx
- apps/mobile/src/features/settings/{Data,Home,Privacy}.tsx, rights.ts (new)
- apps/mobile/src/features/me/data/{routes,types}.ts
- apps/mobile/src/features/me/__tests__/{b17Fake.ts,rules.test.ts,screens.test.tsx,reskin.test.tsx,__snapshots__/reskin.test.tsx.snap}
- docs/ops/STAGING.md
Wiring files touched: apps/api/src/app.ts (start-up warnings), apps/api/src/config.ts (GUEST_GATEWAY_SECRET checks, configWarnings), apps/api/src/lib/limits.ts (GUEST_LINK_MISSES, RateLimiter.check), packages/contracts/src/auth.ts (Me.deleteAt, optional), packages/contracts/src/routes.ts (signOutEverywhere), infra/staging/compose.yaml, infra/staging/staging.env.example. No migration.

T9 and T10 audit (before -> what I did):
- Session expiry (member and guest): there, untested for refresh -> tests added (expired member, expired guest cannot refresh).
- Sign out everywhere: missing -> POST /auth/sign-out/everywhere (`signOutEverywhere`, returns {ended}), logged; buttons on web Me > Privacy and phone Settings > Signed-in phones.
- Rate limits on sign-in: there and tested (per number, device, IP, /48, company caps); a cross-address test for code guessing added.
- Rate limits on guest routes: there (route classes by address, joins per plan) but all guests share one bucket without the secret, and nothing stopped link-code guessing -> per-address miss limit (60 "link gone" an hour; past it every guest-link route answers 429, hits too) + tests.
- Guest link secret on both sites: code there, missing from staging -> wired (see below).
- Account deletion: there and tested, but re-sign-in inside 7 days answered "No such account" -> fixed; phone called a pending /me/delete route -> moved to /me/account-deletion.
- Download my data: web there and tested (privacy contract test, caller's rows only); phone called pending /me/data-requests -> now downloads the zip from /me/data-export and opens the share sheet.
- Consent for location: there and tested (start points need it; withdrawal clears them).
- Consent for contacts: consent recorded on phone, missing on web, withdrawal did nothing on the server -> web toggle added; withdrawal deletes contact_matches; `requireConsent()` helper in consents for any contacts use (no server route reads contacts yet).

Guest gateway secret, what I chose: compose feeds ONE variable to both the API and the web service, so the pair can never differ (no half-set pair possible). Production: the API refuses to start without it or with one under 32 characters. Staging: starts without it but logs a warning at start (every guest shares one bucket) so the sprint's staging deploys do not break; set it with `openssl rand -hex 32` in infra/staging/.env.staging.
grep: infra/staging/compose.yaml:27 `GUEST_GATEWAY_SECRET: ${GUEST_GATEWAY_SECRET:-}` (api + worker), compose.yaml:83 same (web); staging.env.example:31 `GUEST_GATEWAY_SECRET=`.

Tests run and result:
- `pnpm turbo run lint typecheck test --filter='...[origin/main]' --env-mode=loose` (TEST_DB_NAME=tonightly_pssec): 18 of 21 tasks pass. contracts 26/26, web 705/705 (42 files), notify 221/221, all typechecks pass.
  - mobile lint: 2 errors in my new rights.ts (require of optional native modules) -> fixed (eslint-disable as night/data/device.ts does), eslint now clean.
  - mobile test: 1 failed | 1210 passed — src/features/plan/__tests__/sheet.test.tsx "Message them on WhatsApp…": ALSO FAILS on the untouched base (oracle/pssec cee1baed). Not mine.
  - api test: 17 failed | 700 passed — 16 are in test/scenarios/shapes-bc.test.ts, contract/buzz.test.ts, plans-cancel.test.ts, plans-timers.test.ts and ALSO FAIL on the untouched base (16 failed there, clock-dependent: check-in window, K1/K2 timers). The 17th, plans-lifecycle "a pick is also I'm in", timed out at 30 s under load and passes alone (22/22).
- Touched API files alone: test/auth (incl. security-t9 14/14), contract/privacy, guest-site-ip, guests/*, contract/people, consent-switch, route-table: all pass (11 files, 134 tests after fixes).
- Phone: me/__tests__/screens 46/46, rules pass, reskin 31/31 (4 snapshots updated: Settings rows and the download page).
- Web: me/privacy privacy-screen.test 3/3.

Self-check against the brief:
- Sign out everywhere ends every session of the caller and nobody else's; old tokens refused: security-t9 "sign out everywhere" (2 users x 2 sessions; A's access + refresh refused, B's work).
- Expired member and guest sessions cannot refresh: security-t9 "session expiry".
- 429 past limits; two guests behind the site counted apart; wrong/missing secret can't choose an address: security-t9 "sign-in rate limits", "guest link guessing", "guest site shared secret".
- Compose and example carry GUEST_GATEWAY_SECRET for both services: grep above.
- Pending deletion: real code sign-in inside 7 days, cancel, other routes refuse, after deletion cannot: security-t9 "coming back while deletion is pending" + contract/privacy (now uses a real code sign-in).
- Download returns only the caller's rows: contract/privacy "is a zip of the caller's own data only" (passes).
- Contacts and location need consent; withdrawing stops use: people.test (location), security-t9 "contacts consent".
- Me shows deletion, download, consents and sign out everywhere on web and phone: web privacy-screen.test; phone screens.test (settings list, sessions sign-out-everywhere, delete, keep, download).
- No file outside the list: `git diff --name-only origin/main...HEAD` shows only listed paths.
- Hand-over says finished and is committed: this file.

Known limits:
- The guest-link miss limit is per address; without GUEST_GATEWAY_SECRET (staging today) all guests share the site's address, so 60 bad links in an hour from anyone would 429 every guest on staging. Production cannot start without the secret.
- No server route reads contacts yet; `requireConsent` must be called by the first one.
- Phone sign-in screens (features/auth, not mine) do not jump to Settings > Delete when `user.deleteAt` is set; Settings home shows a "Keep my account" notice instead, and web sign-in goes to /me/privacy.
- A pending-deletion person who opens other phone screens gets "signed out" errors there (by design every other route refuses them).

What is left or risky:
- Phone download uses `expo-sharing` if present; it is NOT in apps/mobile/package.json (not my file). Without it the zip is saved in the app cache and the person cannot easily reach it. Change needed: add `"expo-sharing"` (Expo SDK-matched version) to apps/mobile/package.json dependencies.
- Old pending phone routes (/me/delete, /me/data-requests*) stay in features/me/data/routes.ts unused; safe to delete later.
- Set GUEST_GATEWAY_SECRET in infra/staging/.env.staging on the server (Nilay or the deploy); until then staging logs the warning.
- Mac note: `flock` is not installed here; I used a perl flock(2) stand-in on /tmp/mac-heavy.lock (note in the shared notes folder).

## Founder said
nothing
