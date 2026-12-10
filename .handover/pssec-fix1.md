Status: finished
Model and effort I ran as: sonnet, medium
What I did: Sign out everywhere and requesting account deletion now delete the account's `public.devices` rows in the same transaction. Phone "Download my data" checks the share sheet first, answers with a web-pointing error when it is missing, and deletes the cached zip after the share sheet closes and on every sign-out. Added `expo-sharing` (~58.0.24, the version Expo 58 bundles).
Files changed: apps/api/src/modules/auth/routes.ts, apps/api/src/modules/privacy/routes.ts, apps/api/test/auth/security-t9.test.ts, apps/mobile/src/features/settings/rights.ts, apps/mobile/src/features/settings/Data.tsx, apps/mobile/src/shell/session.ts, apps/mobile/src/features/me/__tests__/screens.test.tsx, apps/mobile/src/shell/__tests__/session.test.ts, apps/mobile/package.json, pnpm-lock.yaml, .handover/pssec-fix1.md
Wiring files touched: apps/mobile/src/shell/session.ts, apps/mobile/package.json, pnpm-lock.yaml
Tests run and result:
- apps/mobile `vitest run src/features/me/__tests__ src/shell/__tests__/session.test.ts`: pass. "Test Files  4 passed (4) / Tests  140 passed (140)"
- apps/mobile `tsc --noEmit` and eslint on the changed files: clean (no output).
- `pnpm install --frozen-lockfile`: passes (only the known ignored-build-scripts notice for esbuild and sharp).
- apps/api `test/auth/security-t9.test.ts` and `test/contract/privacy.test.ts`: NOT RUN. No Docker daemon or Postgres in this container. Server commands: `pnpm --filter @tonightly/api test:db` then in apps/api `pnpm vitest run test/auth/security-t9.test.ts test/contract/privacy.test.ts`. The new API tests were written but have never run; a typo is possible, so run them first.
- services/notify: not changed, not run.
Findings:
1. Fixed. `signOutEverywhere` and `requestAccountDeletion` delete the caller's device rows in the same transaction. Tests in security-t9: tokens removed for the caller only; a phone that signs in again registers a new token (registerDevice upserts on push_token); deletion request removes tokens, another account's untouched. Notify was not changed.
2. Fixed. Tests in me/screens.test.tsx: share sheet opens and the zip is deleted after; sharing missing or unavailable gives a "website" error, no "Saved on this phone", nothing fetched; share sheet failing deletes the zip; 429 leaves no file; `removeExportFiles` only removes plansy-data-*.zip. session.test.ts: the cleanup runs on sign-out and when the API ends the session. `SessionStore.clear()` is the single place every sign-out path goes through (Settings, Sign out everywhere, deletion), so one call covers them.
3 to 9: left (not mine).
Self-check against the brief:
- Notify has no device after Sign out everywhere: coded and tested in security-t9 (not run, no DB).
- Deletion request does the same: same file (not run).
- Another account's devices untouched: asserted in both new API tests (not run).
- Phone signs in again and registers again: tested (not run).
- Share sheet opens when available: mobile test, passes.
- Sharing unavailable gives a web error, never "saved": mobile test, passes. The "saved" outcome no longer exists.
- Cached zip deleted after the share sheet and on sign-out: mobile tests, pass.
- expo-sharing in package.json and the lockfile: frozen install passes.
Known limits: The API tests have not run. The phone does not remove its own `public.devices` row on a plain single-device sign-out (only Sign out everywhere and deletion do); that is outside this brief. Cleanup lists the cache folder and removes any file named plansy-data-*.zip. To run the mobile tests here I built the workspace packages (fixtures, ranking, ui-web, analytics) into their ignored dist folders; nothing of that is committed.
What is left or risky: Adding `expo-sharing` is a native module, so the app needs a new native build (EAS or dev build) before the share sheet works on a phone; an OTA update is not enough. Until then the screen shows the web-pointing error. No file outside the allowed list needed a change (no app.json plugin entry is needed for expo-sharing on SDK 58, as far as I know; check on the first native build). Findings 3 to 9 of `.review/pssec-r1.md` are left.

## Founder said
nothing
