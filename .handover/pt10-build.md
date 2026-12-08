Status: finished
Model and effort I ran as: Opus 5.5, medium

What I did: "Delete my account" now calls POST /me/account-deletion and "Download my data" now calls GET /me/data-export; neither says "opens soon".
Delete shows the server's date (dueBy, else the Nairobi day of deleteAt) and clears the phone even when sign-out answers 401. Download hands over the whole zip (phone: share sheet, cache copy deleted after; web: browser download).
The request list and "within 7 days" are gone; the route table is checked against the privacy contract; the preview server and the database test use the real routes.

Files changed:
- apps/mobile/src/features/settings/Data.tsx
- apps/mobile/src/features/settings/__tests__/data.test.tsx (new)
- apps/mobile/src/features/me/data/routes.ts
- apps/mobile/src/features/me/data/types.ts
- apps/mobile/src/features/me/data/caller.ts
- apps/mobile/src/features/me/data/saveExport.ts (new)
- apps/mobile/src/features/me/data/saveExport.web.ts (new)
- apps/mobile/src/features/me/__tests__/b17Fake.ts, rules.test.ts, screens.test.tsx, reskin.test.tsx, __snapshots__/reskin.test.tsx.snap, saveExport.test.ts (new), b17.integration.test.ts
- apps/mobile/src/features/me/dev/preview-b17.mjs, walk-b17.mjs; dev/standins.ts deleted (it faked the old /me/delete; nothing uses it now)
- .handover/pt10-build.md

Wiring files touched: apps/mobile/package.json (adds "expo-sharing": "~58.0.24", Expo's own free package, same SDK line), pnpm-lock.yaml (that one package). apps/mobile/src/shell/session.ts: not touched (signOut already swallows a 401 and clears the phone; the screen also catches).

Tests run and result:
- `pnpm --filter @tonightly/mobile exec vitest run src/features/me src/features/settings`: pass
  "Test Files  5 passed (5)" / "Tests  137 passed (137)"
- Other suites that share the changed fake (`src/shell/__tests__/shell-walk.test.tsx src/features/takes/__tests__/didYouGo.test.tsx src/features/seen`): pass, "Test Files  4 passed (4)" / "Tests  44 passed (44)"
- `pnpm --filter @tonightly/mobile typecheck` (tsc --noEmit && tsc -p tsconfig.node.json, which covers the integration test): pass, no errors
- `pnpm --filter @tonightly/mobile lint`: pass, no findings
- apps/api not changed, so its typecheck and lint were not needed.
- Setup note: this fresh container needed `pnpm install --frozen-lockfile` (ends with ERR_PNPM_IGNORED_BUILDS for esbuild/sharp build scripts; harmless here) and `pnpm --filter "./packages/**" --if-present build` before the mobile tests could resolve @tonightly/analytics and @tonightly/fixtures.
- No known failure met in the files run (the plan-sheet test the store branch mentions is outside these folders; not run).

Database tests for the server gate:
- apps/api/test/contract/privacy.test.ts (unchanged)
- `pnpm --filter @tonightly/mobile test:api` (apps/mobile/src/features/me/__tests__/b17.integration.test.ts changed: deletes through POST /me/account-deletion via the app's caller, checks a 202 DeletionStatus with dueBy, and that GET /me/data-export gives a whole zip named plansy-data-YYYY-MM-DD.zip)

Self-check against the brief:
- Confirming deletion sends POST /me/account-deletion with confirm "DELETE" and the chosen keepTakes: data.test.tsx "sends POST … (off by default)" asserts body {confirm:"DELETE", keepTakes:false}; "keeps the Takes when asked" asserts keepTakes:true; screens.test.tsx keeps its own check too.
- A 202 shows the closing screen with the server's date and clears the phone, also when sign-out answers 401: "a 202 shows the server's date…" — the fake answers 401 on every non-privacy route after deletion (as the API does), the test sees one 401'd POST /auth/sign-out, state signedOut, stored session gone, text "deleted by Wed 16 Dec" from dueBy; "without dueBy…" checks the deleteAt fallback.
- A failed request shows an error, keeps the person signed in, never says "opens soon": "a failed request…" (500 → "That didn't work on our side…", signedIn, no sign-out call, no "opens soon"); "a route the API does not answer…" (404 → ordinary message, no "opens soon").
- Nothing is sent until DELETE is typed; a double tap sends once: "nothing is sent until DELETE is typed; a double tap sends once" (empty, "DELET", "DELETE please" send nothing; two taps on DELETE send exactly one POST).
- "Download my data" fetches /me/data-export with the token and hands over the zip: "one tap fetches /me/data-export with the token…" (Authorization equals the session's Bearer token; saveExport gets the exact bytes and the API's file name). saveExport.test.ts fakes expo-file-system and expo-sharing: zip written to cache, share sheet opened with application/zip, copy deleted after; web version starts a browser download and revokes the link.
- Rate limit and failure show plain messages; no half-written file is shared: data.test.tsx rate (429 → "…Try again in 20 minutes."), server failure, cut-short body (content-length mismatch → "The download didn't finish. Try again."), no network — saveExport never called in each; saveExport.test.ts: a failed write shares nothing and leaves no copy; a failed share sheet leaves no copy. The caller also refuses a body that does not start with the zip signature.
- The route entries match the server's privacy contract: rules.test.ts loops every `built` entry against takeRoutes + notifyRoutes + privacyRoutes (method, path, access), plus a data-rights test (zip file flag, 202 status, the app's body passes RequestDeletionBody, the fake's answer passes DeletionStatus, old route names gone) and a check that the page's "7 days" equals DELETION_GRACE_DAYS.
- The hand-over says Status: finished and is pushed: this file.

Known limits:
- Cancelling during the 7 days is only by contacting us (the page and closing screen say "email us through the privacy notice within 7 days"); the app does not offer cancel.
- Not tried on a real phone or simulator; the native file and share-sheet path is tested with the file API faked only.
- expo-sharing is a native module: phone builds need a fresh native build (local prebuild, free) before the share sheet works; the web build does not need it.
- On Android the cache copy is deleted as soon as the share sheet returns; a receiving app that reads the file later (some cloud uploads) could miss it. If that shows up on a real phone, keep the copy until the next app start instead.
- Words: page says "signed out on every phone at once", "After 7 days we delete…", "To change your mind in those 7 days, email us through the privacy notice", "Download my data" before you delete; matches the store page as described in the brief.

What is left or risky:
- Merge with mac/tonightly-store-readiness: `git merge-tree` shows ONE conflict, in apps/mobile/src/features/me/data/routes.ts. Cause: that branch deletes the three block rows right below the old delete row, and git flags edits on touching lines; it cannot be avoided while the delete row changes. Resolution: in both conflict blocks keep neither side's rows (this branch removed the three data rows and moved the new two up into a "B37 data rights (built)" section; that branch removed the three block rows), so the result has none of listDataRequests, requestDataExport, deleteAccount, listBlocks, blockUser, unblockUser. The snapshot file auto-merges.
- apps/mobile/src/features/me/README.md line 53 (outside my file list) still lists `GET /me/data-requests`, `POST /me/data-requests/export`, `POST /me/delete` as "Proposed (dev/standins.ts …)". Exact change: replace that row with "| `GET /me/data-export`, `POST /me/account-deletion` | B37 | Built and mounted (apps/api/src/modules/privacy) |".
- Database tests above not run here (no database in this session).

## Founder said
nothing
