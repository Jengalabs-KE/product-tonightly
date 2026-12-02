Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the three majors (drain in the shipped build, upload route and body as the phone sends them, signed read links for Take photos), plus minor 6 (upload cap lock, sign before write) on a line I changed.
Files changed: apps/api/scripts/build.mjs, apps/api/scripts/entries.mjs, apps/api/scripts/entries.d.mts, apps/api/src/server-main.ts, apps/api/src/modules/system/uploads.ts, apps/api/src/modules/takes/contract.ts, apps/api/src/modules/takes/views.ts, packages/contracts/src/night.ts, apps/api/test/fix1-wire.test.ts, apps/api/test/contract/fix1-read-links.test.ts, apps/api/test/contract/wiring2.test.ts, apps/api/test/route-table.test.ts, .handover/p1wire-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 major: drain not in deploy | build.mjs now builds dist/server.js from src/server-main.ts (the API plus the notify worker), so `start` (unchanged) runs the drain. server-main also mounts WhatsApp once if WA_WITH_API=1, so one process can have both. | test/fix1-wire.test.ts: bundles ENTRIES and checks dist/server.js holds `notify.drain` and the worker; notify handler table has `notify.drain`; `start` is `node dist/server.js` |
| 2 major: upload route | Route is now `POST /me/uploads` with `{purpose: take_photo/take_voice/profile_photo, contentType, bytes}`; answers `{uploadUrl, method:"PUT", headers, path, expiresAt}` (+bucket, maxBytes). take_voice gets a 400 pointing to Ask's own route. Too-big file: 400. | fix1-wire.test.ts (phone body parses, old body does not); wiring2.test.ts "the phone's exact request works" (201, PUT link, old `/uploads` 404, 400s) |
| 3 major: no read links | `SupabaseUploadSigner.signRead` (POST /object/sign, 1 hour). Take views now return `photos[].url` and `author.photoUrl`, signed only inside `decorate`, which runs on Takes the viewer may already see. | fix1-wire.test.ts (signing call, null on failure/odd path); contract/fix1-read-links.test.ts (viewer gets links; stranger to a friends-only Take gets 404, empty list, and no link is signed; follower gets links) |
| 6 minor (line changed) | Link is signed first, then count and insert under `pg_advisory_xact_lock` | wiring2.test.ts "daily cap holds for parallel calls, failed signing costs nothing" |

Tests run and result:
- pnpm --filter @tonightly/api typecheck: pass (after building the huddle-engine and geo packages, which this fresh container had not built).
- pnpm --filter @tonightly/api lint: pass.
- pnpm --filter @tonightly/contracts test: pass, `Tests 8 passed (8)`; typecheck clean.
- Database-free: `TEST_DB_REUSE=1 vitest run test/fix1-wire.test.ts test/route-table.test.ts`: `Test Files 2 passed (2)`, `Tests 14 passed (14)`.
- pnpm --filter @tonightly/api test (the full run): NOT RUN here. This container has no Docker or Supabase stack, and its Postgres 16 has no PostGIS or pgvector, so the database tests (wiring2, fix1-read-links) could not run. They are written but unproven.

Self-check against the brief:
- Each major has a fix and a test: see the table. Database-free tests were run and pass; the database tests (upload route end to end, read links with privacy, cap) need the stack and have not been run.
- No file outside the list changed: `git diff --stat` shows only files listed above (scripts/entries.* sit under apps/api/scripts/**).
- Hand-over says finished and is pushed.

Known limits:
- The database tests have not been run (no stack here). Reviewer or the Mac must run `pnpm --filter @tonightly/api test`.
- Read links cover Take photos and the author photo in Take views. Profile photos from `GET /me`, crews and plans (modules users, auth, crews, plans) still return only `photoPath`. Those modules are outside my file list; they can call `readSignerFor` and `signedRead` from system/uploads.ts the same way. The phone builds addresses from a public base, so it needs a small change to use `url`; I did not touch apps/mobile.
- Comment authors' avatars (takes/social.ts) are not signed.
- The WhatsApp-only entry (modules/whatsapp/server-main.ts) still has no drain; use `WA_WITH_API=1` with dist/server.js instead, and do not run both on one port.
- Minors 4, 5, 7 and lows 8, 9 left alone (not on lines I changed).

What is left or risky: running the database tests; mobile adopting `url`; signing profile photos in the other modules.
Blocked on: nothing

## Founder said
nothing
