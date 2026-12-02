Round: 2
Findings: 10
Blockers: 0
Majors: 0
1. [minor] packages/contracts/src/night.ts:126 The phone's Take voice note request (`POST /me/uploads` with `purpose: take_voice, contentType: audio/m4a`, apps/mobile/src/features/takes/Composer.tsx:186) now gets a plain 400 "Check the body.", because the image-only contentType check runs before the handler's Ask pointer (uploads.ts:113). Before the fix the phone got the 404 it treats as "Voice notes open soon"; now the composer shows an error. The promised "400 that points to Ask" never reaches the phone. Fix: answer `take_voice` before the content-type check (for example, accept audio types for that purpose only), and agree with the mobile lane that voice goes to /ask/voice-uploads and /ask/take-drafts. Test with the phone's exact body.
2. [minor] apps/api/src/modules/takes/views.ts:128 Profile photos get a read link only as the author of a Take. GET /me, crews, plans, the night, "people you planned with" and comment authors (takes/social.ts) still return only `photoPath` from a private bucket. No phone screen draws an avatar from `photoPath` today, so nothing shows broken yet. Fix: sign with `signedRead` in those views, under each view's own visibility rule.
3. [minor] apps/mobile/src/features/takes/photos.ts:2 The phone still builds photo addresses from EXPO_PUBLIC_TAKES_PHOTO_BASE and ignores the new `photos[].url`, so Take photos will not show in the app until the mobile lane reads `url`. This is outside this branch's files. Fix: a mobile change to prefer `url`; put it on OPEN-ITEMS for the mobile lane.
4. [minor] apps/api/src/modules/takes/views.ts:131 Every Take view makes one Storage call per photo and per author, with no cache and no batching. An anonymous `listPlaceTakes` of 50 Takes can make about 350 calls, each with a 10 s timeout, so a slow Storage slows every Take list. Fix: use Storage's batch sign (`POST /object/sign/<bucket>` with `paths`) and/or cache each link for most of its hour.
5. [minor] apps/api/src/modules/squareup/routes.ts:129 (round 1 #4, still open) A split still accepts an approved member who said "out" or never answered, and sends them a `squareup_request`. Fix as in round 1.
6. [minor] apps/api/src/modules/night/routes.ts:17 (round 1 #5, still open) A member who said "out" can still tap "We're here" and "Did you go?". Fix as in round 1.
7. [minor] supabase/migrations/20261204120000_b42_01_night_squareup_storage.sql:46 (round 1 #7, still open) Nothing checks `upload_links` when a photo is attached. A Take with a path in your own folder that was never uploaded is accepted (my probe: 201, and its `url` comes back null). Fix as in round 1, or drop the claim from the comment.
8. [low] apps/api/src/modules/system/uploads.ts:120 Over the daily cap, every refused call still asks Storage to sign a link first (it now signs before counting). The link is never returned, so nothing leaks, but each refused call costs a Storage call. Fix: a cheap count before signing, then the locked recount as now.
9. [low] apps/api/test/route-table.test.ts:48 (round 1 #8, still open) The module scan still finds handlers by file name only.
10. [low] apps/api/src/modules/ask/test/helpers.ts:34 (round 1 #9, still open) The Ask test helper still mounts Ask a second time. The Ask suite now passes (33 of 33).
Tests: pass
Attacks: 24
Attacks that worked: 0
Verdict: minors only

## Round 1 majors: are they fixed?
- Major 1 (notify drain not in the shipped build): FIXED. `node scripts/build.mjs` now builds dist/server.js from src/server-main.ts. I ran the built `node dist/server.js` (port 5183, scratch database) and pushed the schedules due. All six notify jobs ran: notify.drain, receipts, reminders, review_nudges, alerts and thursday_ideas each reached `done`, under heartbeat `worker-<pid>-notify`. With `WA_WITH_API=1` the built file starts and answers /health. The worker claims only the job kinds it has handlers for (worker.ts:92), so the notify worker and dist/worker.js do not take each other's jobs.
- Major 2 (upload route does not match the phone): FIXED for photos. `POST /me/uploads` with the phone's body `{purpose, contentType, bytes}` gives 201 and `{uploadUrl, method: "PUT", headers, path, expiresAt}`, the phone's `Upload` type. The old `/uploads` gives 404. Voice notes are the gap in finding 1.
- Major 3 (no signed read links for private photos): FIXED for Take photos, which was the case the finding showed. Tested end to end against real local Supabase Storage: get the link, PUT a JPEG (200), create a Take, then the viewer's `photos[0].url` returns 200 with the same bytes. A stranger to a friends-only Take gets 404, an empty list and no signed link; a follower gets the link. The rest (profile photos in other views; the phone reading `url`) is in findings 2 and 3, and neither breaks a screen today.
- Minor 6 (upload cap race): FIXED. 80 parallel calls gave 60 links (201) and 20 refusals (429), with 60 rows; it was 61 in round 1.

## What ran (cloud container: dockerd, local Supabase stack via scripts/db-start.sh; the test database is a pg_dump copy of the migrated `postgres` database)
- pnpm --filter @tonightly/api typecheck: pass (tsc --noEmit, exit 0).
- pnpm --filter @tonightly/api lint: pass (eslint ., exit 0).
- pnpm --filter @tonightly/api test (full run, TEST_DB_REUSE=1): pass. `Test Files 19 passed (19)`, `Tests 198 passed (198)`. This includes wiring2.test.ts and fix1-read-links.test.ts, the database tests the fix1 builder could not run.
- pnpm --filter @tonightly/contracts test: pass (8 of 8); its typecheck is clean.
- Takes suite (src/modules/takes/vitest.config.ts): 83 of 83 pass. Ask suite (src/modules/ask/vitest.config.ts): 33 of 33 pass.
- node scripts/build.mjs: builds dist/server.js (from server-main.ts) and dist/worker.js; dist/server.js holds `notify.drain`.

## Attacks (24; a throwaway probe test with the real Supabase upload signer, deleted after)
Held: the built server runs the drain (1); the WhatsApp mount in the same process starts (2); the worker cannot take another worker's job kinds (3); upload, then read through the signed link (4); a public read of the private bucket (400) (5); reusing a one-time upload link (400) (6); a read link's token used for another path (400) (7); a never-uploaded path gives `url: null`, not an error (8); a stranger gets a friends-only Take (404) (9); a stranger lists them (0) (10); a signed-out visitor lists them (0) (11); a follower gets a link (12); 3 MB into avatars past the 2 MB limit (400) (13); SVG through a JPEG link (400) (14); HTML through a JPEG link (400) (15); bytes 0, -1, 1.5, "10" or missing (400 each) (16 to 20); 80 parallel calls against the cap of 60 (60 given) (21); another person's folder as your profile photo (400) (22); every caller of `decorate` reads rows through the audience rule first (code read) (23); the phone's voice request (a confusing 400, finding 1, minor) (24).

## Process notes
- The fix1 builder did not run the full API tests: that container had no database stack, and the hand-over says so plainly. I ran the full suite here, and it passes.
- Rules: no secrets (the service key in tests is a placeholder), no personal data, no hard-coded paths, no change to `main`, no workflow change. The new code spends nothing: signing uses the project's own Storage.
