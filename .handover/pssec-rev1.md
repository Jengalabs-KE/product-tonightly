# Hand-over: pssec, review round 1

Status: finished
Model and effort: Opus 5.5, effort high (cloud session)
Branch: claude/pssec-rev1-a1-w3ioyd, started from origin/oracle/pssec 5840fec3
Report: `.review/pssec-r1.md`: 9 findings, 0 blockers, 2 majors, Tests: pass, Verdict: fix needed

## Round 1 earned? (decision 144 (6)): yes

1. The build brief had a "Done when" with a test per case: yes (copied in this review's brief; each line names a test).
2. `.handover/pssec-build.md` has the touched tests' results: yes, as count lines per file (security-t9 14/14, privacy-screen 3/3, me screens 46/46, reskin 31/31, 134 API tests in 11 files), not raw pasted output. Enough for round 1.
3. Self-check and known limits: yes, both present.

## Build "Done when", line by line

- Sign out everywhere ends every session of the caller and nobody else's; old tokens refused: **holds for the API** (security-t9 passes here). But the other phones keep getting push (finding 1, major), and old access tokens still work on PostgREST for up to 15 minutes (finding 4b, minor).
- An expired member session and an expired guest session cannot refresh: **holds** (security-t9 "session expiry").
- Sign-in and guest routes answer 429 past their limit; two guests behind the site counted apart; a wrong or missing secret cannot choose an address: **holds** (security-t9). The guessing limit can be got round through the preview routes (finding 5, minor), and on staging without the secret one person can lock out every guest (finding 6, minor).
- Staging compose and the example carry GUEST_GATEWAY_SECRET for both services: **holds** (compose.yaml api/worker anchor and web service; staging.env.example). Production refuses an empty value, including `${GUEST_GATEWAY_SECRET:-}` (empty string becomes null in config.ts). The secret is not logged, and the web sends it only to API_URL.
- Pending deletion: sign in again inside 7 days and cancel; other routes refuse; after deletion they cannot: **holds on the API** (security-t9, privacy contract). The 7-day edge is consistent (`deleted_at > now()` for sign-in, refresh and loadMe; `<= now()` refused for phone, Google and Apple). A suspended account is still refused. Gaps: the staff link-out route (finding 3), direct PostgREST (finding 4a), and the phone does not take the person to "Keep my account" (finding 7).
- Download my data returns only the caller's rows: **holds** (contract/privacy passes).
- Contacts and location need a recorded consent; withdrawing stops use: **holds**. The phone reads contacts only after a recorded yes (plan/screens/Members.tsx); withdrawal deletes only the caller's own `contact_matches`; no server route reads contacts yet.
- Me shows deletion, download, consents and sign out everywhere on web and phone: **web holds; phone download does not work** (finding 2, major). Phone deletion has the DELETE confirm step and shows errors, and the old pending routes are no longer called (only left as unused definitions).
- No file outside the build's list changed: **holds** (`git diff --name-only origin/main...origin/oracle/pssec`).

## Other checks

- Merge with today's main: `git merge-tree` merges cleanly. main has no changes since the base in guests, auth, lib, consents, privacy, infra/staging or the web guest backend. There are no new token binders and no new link-code routes.
- Tests would fail with the new checks removed: yes for the miss limit, the secret, sign out everywhere, pending sign-in, the production start check and contacts withdrawal. `requireConsent` is tested but nothing calls it yet.
- CLAUDE.md: no secrets or personal data (only made-up numbers and documentation IPs); no hard-coded paths; no `main` change; no workflow change.

## Tests run (this session, Linux container)

- `pnpm install --frozen-lockfile`: done.
- `pnpm --filter "@tonightly/mobile^..." build`: exit 0.
- `pnpm turbo run lint typecheck --filter=…`: turbo could not spawn its tasks here ("Exec format error (os error 8)", an environment problem). I ran the same scripts through pnpm instead:
  - lint, 4 packages: `packages/contracts lint: Done`, `apps/api lint: Done`, `apps/web lint: Done`, `apps/mobile lint: Done`, exit 0.
  - typecheck: contracts, api and mobile `Done`. Web first failed with 203 errors because `@tonightly/ui-web` was not built. After `pnpm --filter "@tonightly/web^..." build`, web typecheck: exit 0, 0 errors.
- `pnpm --filter @tonightly/web exec vitest run privacy-screen`: `Test Files 1 passed (1)`, `Tests 3 passed (3)`.
- `pnpm --filter @tonightly/mobile exec vitest run src/features/me`: `Test Files 3 passed (3)`, `Tests 119 passed (119)`.
- API, with a local Supabase database (I started dockerd and ran `scripts/db-start.sh` with the unneeded services excluded; ports on 127.0.0.1):
  `vitest run test/auth test/contract/privacy.test.ts test/guests test/guest-site-ip.test.ts`:
  `Built tonightly_api_test from 65 migrations.`, `Test Files 8 passed (8)`, `Tests 107 passed (107)`.

## Founder said

(nothing)
