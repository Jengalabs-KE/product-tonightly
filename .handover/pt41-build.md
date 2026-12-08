Status: finished
Model and effort I ran as: Opus 5.5, medium

What I did: Each plan that has happened now has a shared photo album. Members (API, web night page, phone night screen) and joined guests (guest web page, by their own guest token) can add photos with a consent tick, see each other's, and remove their own; the organiser can remove any photo. Location data is stripped in the browser or on the phone, and again on the server before any photo is listed. The guest page of a happened plan now offers "Plan your own night", which goes to `/plans/new` (it asks for sign-in first).

Files changed:
- supabase/migrations/20261208140000_pt41_01_plan_album.sql (new: `plan_album_photos`, trigger, `storage_deletions_due`, `plan-albums` bucket)
- supabase/tests/pt41_plan_album_test.sql (new), supabase/tests/001_coverage_test.sql (adds `plan_album_photos` to the service-only list)
- packages/contracts/src/album.ts (new), packages/contracts/src/image-meta.ts (new), packages/contracts/src/index.ts, packages/contracts/src/routes.ts
- packages/contracts/test/image-fixtures.ts (new), packages/contracts/test/image-meta.test.ts (new)
- apps/api/src/modules/night/album.ts (new, its own routes file), apps/api/src/modules/guests/routes.ts (exports `loadPlan`, `loadGuest`, `PlanRow`, `GuestRow`; no logic changed), apps/api/src/modules/system/uploads.ts (`ALBUM_BUCKET`), apps/api/src/lib/providers.ts (Storage `download` and `upload`), apps/api/src/app.ts, apps/api/src/worker/handlers.ts
- apps/api/test/contract/album.test.ts (new)
- apps/web/app/(guest)/_lib/guest/album.ts, album-flow.ts, album-client.ts (new); apps/web/app/(guest)/_components/guest/Album.tsx (new); apps/web/app/(guest)/_components/guest/GuestApp.tsx; apps/web/app/(guest)/guest-api/[code]/album/route.ts and [code]/album/[photoId]/route.ts (new); apps/web/app/(guest)/_tests/album.test.ts (new)
- apps/web/app/(consumer)/night/_night/Album.tsx (new), NightView.tsx (an `album` slot), NightPage.tsx; apps/web/app/(consumer)/night/_tests/album.test.tsx (new), squareup.test.tsx (album routes added to the allowed route list)
- apps/mobile/src/features/night/data/album.ts (new), ui/Album.tsx (new), screens/Night.tsx (one line plus the import); __tests__/album.test.tsx (new), screens.test.tsx (two pt41 cases), noPayments.test.ts (album routes added to the allowed route list)
- .handover/pt41-build.md

Wiring files touched: apps/api/src/app.ts (one handler line and its import), apps/api/src/lib/providers.ts (optional `download` and `upload` on StorageClient; MemoryStorage keeps objects for tests), apps/api/src/worker/handlers.ts (`plan_album_photos: "plan-albums"` in BUCKET_BY_TABLE), packages/contracts/src/routes.ts and index.ts (register the album routes and exports), supabase/migrations/20261208140000_pt41_01_plan_album.sql. Shared files that pt42 also edits, kept small: apps/api/src/modules/guests/routes.ts (four `export` keywords only), NightView.tsx (an optional `album` prop and one line under Afterwards), NightPage.tsx (one prop and an import), mobile Night.tsx (one line under "After" and an import), GuestApp.tsx (the happened-plan heading, the album and "Plan your own night" in ItsOn, and the `code` prop).

Tests run and result:
- `pnpm install --frozen-lockfile`: dependencies installed, then pnpm stops with "Ignored build scripts: esbuild, sharp". This happens in this container before any change of mine. I built the workspace packages directly with `pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`.
- `pnpm turbo run lint typecheck --filter=...`: turbo cannot start its tasks here ("Exec format error (os error 8)"), also on untouched packages. So I ran each package's own scripts instead:
  - packages/contracts: typecheck pass, lint pass
  - apps/api: typecheck pass, lint pass
  - apps/web: typecheck pass, lint pass
  - apps/mobile: typecheck pass (both tsconfigs), lint pass
- packages/contracts `npx vitest run`: `Test Files  4 passed (4)` / `Tests  31 passed (31)`
- apps/api, no database (`TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts`): `Test Files  2 passed (2)` / `Tests  13 passed (13)`
- apps/web `npx vitest run "app/(guest)" "app/(consumer)/night"`: `Test Files  18 passed (18)` / `Tests  237 passed (237)`
- apps/mobile `npx vitest run src/features/night`: `Test Files  8 passed (8)` / `Tests  132 passed (132)`

For the batched server gate (written, not run here: they need the database):
- `pnpm --filter @tonightly/api test:db -- test/contract/album.test.ts`: the API contract cases (add and see, who may not, not happened or called off, refused uploads and limits, the GPS strip at "done", remove and the deletion queue, export and account deletion, no Storage)
- `supabase/tests/pt41_plan_album_test.sql` (pgTAP, through the repo's usual supabase test runner): row security, the table's checks, the deletion queue on remove, guest removal and account deletion, and download my data
- `supabase/tests/001_coverage_test.sql`: now expects `plan_album_photos` to be granted to no app role
- `apps/api/test/coverage.test.ts` also passes without the database; it confirms every album route is called by a test

Self-check against the brief:
- A member and a joined guest of a happened plan can add a photo and see the others' photos: the API case "a member and a joined guest … each add a photo and see the other's" (server gate). Screen tests with a fake API: web guest `album.test.ts` and consumer `album.test.tsx` render both kinds of photo; mobile `album.test.tsx` renders and adds.
- Share code only, a guest of another plan, a removed member, a switched-off link: neither list nor add. One API case covers all four (401 `guest_token_invalid`, 404, 404 `link_gone`), and a removed guest's token also answers 401. The web routes answer 401 without the cookie and never call the API (web test).
- A plan that has not happened, or was called off, has no album: API case (409 `conflict`; a cancelled plan's guest link stays 404 `link_gone`). Screen tests: the web night page (booked, locked, cancelled), the guest page (open, locked) and the mobile night screen (booked: no album, and the album is never requested).
- An upload with no consent tick, over a limit, too big, or not jpg, png or webp is refused: API cases for each (400, 409, 400, 400), plus a file whose bytes are not the image type it claimed, which is refused at "done" and its row and file are dropped. The browser flow and the phone port refuse the same cases before asking for a link.
- A served photo carries no location metadata: the fixture JPEG, PNG and WebP files carry made-up GPS tags (EXIF GPS IFD, XMP, PNG text, an MPF block, a block between scans, trailing data). The stripper tests (contracts) show all of it goes. The API case shows the stored file has none after "done". The web flow tests show the bytes sent have none.
- A removed photo stops being listed and its file is queued for deletion: API case and SQL test. The worker deletes the file from `plan-albums` (BUCKET_BY_TABLE).
- Account deletion removes that person's photos, and download my data includes them: API case and SQL test. `user_id` is a foreign key to users, so `private.user_columns()` picks it up for both.
- The new table has row security: the SQL test and the 001 coverage list (server gate).
- The guest page of a happened plan shows "Plan your own night" and the link works; an open plan's page is unchanged: web guest tests (the link is `/plans/new`, the page file exists and asks for sign-in; open and locked pages show neither the album nor the link).
- No Storage configured: the album says "Photos are not switched on here yet." with no crash. Covered by the API case (`switchedOn: false`, add answers 503), the web panel test, the mobile component test and the mobile night-screen test.
- This hand-over lists the database tests owed, says `Status: finished`, and is pushed.

How location data is stripped and enforced (step 2.3):
- Phone: the photo is re-drawn with expo-image-manipulator as a new JPEG before upload, the same way Takes do. Only pixels survive.
- Web: the photo is re-drawn on a canvas, where the browser can. Then `stripImageMeta` (packages/contracts/src/image-meta.ts) runs on the bytes in every case, before upload.
- Server, enforced: a photo is listed only once it is "ready". Only the "done" route sets ready. "Done" fetches the uploaded object with the service key and checks that its first bytes match the type that was asked for. It then removes every metadata block that can hold a place: JPEG APP1, APP3 to APP13 and APP15, MPF in APP2, comments, blocks between scans and trailing data; PNG ancillary chunks other than the visual ones; WebP EXIF and XMP chunks and their flags. If anything was removed, it writes the clean file back over the upload. Read links are signed only for ready photos. A file that cannot be parsed is refused, and its row and file are dropped.
- What could still get round it:
  1. The server's check assumes a Supabase signed upload link cannot overwrite an object that already exists. That is the default, and the API never asks for upsert, but I could not test it against real Storage here. If someone overwrote the file after "done", the new file would not be checked.
  2. Location written into the pixels themselves (a screenshot of a map, a visible street sign) is not metadata, so it stays.
  3. Unknown or vendor metadata inside a block we keep (the ICC colour profile, PNG gamma or pixel size) stays. None of these is known to hold a place.
  4. An upload that is never finished stays in the private bucket, never readable, until the next add on that plan clears unfinished uploads older than 2 hours (`ALBUM_PENDING_MINUTES`), or the plan or account is deleted.

Known limits:
- Named limits in `packages/contracts/src/album.ts`, `ALBUM_LIMITS`: 20 photos per person per album, 200 per album, 5 MB per photo, and 40 upload links per person per album per day (removed photos count).
- Phone uploads are always JPEG after the re-draw. A web photo the browser cannot re-draw keeps its original type, and the strip drops its EXIF orientation tag, so it may show sideways.
- Guests with only the link (who never joined) see "Plan your own night" but no album. A happened plan takes no new joins, so they cannot add photos.
- A member's photos stay after the organiser removes that member (they were shared while the member was on the plan). A guest's photos go when the organiser removes the guest (cascade). Staff takedowns of album photos have no tool yet: the organiser or the person who added a photo can remove it, and staff can clear `path` in SQL, which queues the file for deletion.
- There is no paging. An album returns up to 200 photos, each with a signed read link that lasts an hour.

What is left or risky:
- **The web's Content-Security-Policy will block album photos in a real browser.** `apps/web/next.config.ts` allows `img-src` and `connect-src` only for the site itself, the API and the map tiles. The signed Storage links (images, and the upload PUT) are on the Supabase project origin. That file is outside this part's list, so I did not change it. The integrator needs to add the Storage origin (for example a `NEXT_PUBLIC_STORAGE_ORIGIN` env) to both `img-src` and `connect-src`. Until then, on web the album lists photos, but they do not load and uploads fail with "The photo didn't upload". The phone is not affected.
- The bucket's CORS must allow PUT from the web origins for browser uploads (a Supabase project setting).
- The turbo and install problems in this container (above) are environment issues, not caused by this change.

## Founder said
nothing
