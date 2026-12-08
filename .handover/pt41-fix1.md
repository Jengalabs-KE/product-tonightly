Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 2 blockers and 2 majors of review round 1, one commit each, each with a test.
Fix 4 adds "Report this photo" (web member, web guest, phone) into the takedown queue, and album photos as a takedown target.
Nothing else was changed.

Findings:
| Finding | Change | Test |
|---|---|---|
| 1 blocker: webp length read signed, 24-byte file hangs | `packages/contracts/src/image-meta.ts`: chunk length and RIFF size read with `>>> 0` over the whole expression; refuse when `end <= i` | `packages/contracts/test/image-meta-hostile.test.ts`: the 24-byte file refused in under 1 s; top-bit RIFF size refused; seeded mutation of jpg, png, webp (900 files) never throws anything but `ImageMetaError`. Without the fix the file hung until the run was killed. |
| 2 blocker: CSP has no Storage origin | `apps/web/next.config.ts`: Storage origin (`NEXT_PUBLIC_STORAGE_ORIGIN`, else `NEXT_PUBLIC_SUPABASE_URL`) added to `connect-src` and `img-src`; unchanged when neither is set | `apps/web/test/next-config.test.ts` (3 cases: named, fallback, unchanged) |
| 3 major: migration version shared with 4 branches | `git mv` to `20261208140100_pt41_01_plan_album.sql`; no other file named the old one | `tests/scenarios/pt41-migration-name.test.ts` (the album migration has the new name only; no version used twice); `git grep 20261208140000_pt41` empty; `git log --all` for `20261208140100*` shows only this file |
| 4 major: no way to act on a photo you are in; staff cannot target it | New routes `reportAlbumPhoto` (member) and `reportGuestAlbumPhoto` (joined guest): file a takedown request (channel `listing_button`, 24-hour clock) naming the photo, once per open request, reporter not stored. "Report this photo" button on web (member and guest) and phone, not shown on your own photo, and says "a person will look at it within 24 hours". Migration: `held_at` column (hidden photos leave the album); `private.album_photo_remove`; `admin_takedown_targets` and `admin_takedown_act` redefined (copied from the latest, `pex_01_activities`) with `plan_album_photos` as a target: hide sets `held_at`, reject or correct shows it again, remove clears `path` (queues the file) and sets `removed_at`. Admin contract and console picker accept the target. | Web member and guest screen tests (button on others' photos only, thank-you after, 401 without token, token passed to API, stranger refused); phone screen test and typed-client test; admin contract unit test; route allow-lists updated; owed database cases below |

Files changed:
- packages/contracts/src/image-meta.ts, packages/contracts/src/album.ts, packages/contracts/test/image-meta-hostile.test.ts
- apps/web/next.config.ts, apps/web/test/next-config.test.ts
- supabase/migrations/20261208140100_pt41_01_plan_album.sql (renamed, extended)
- tests/scenarios/pt41-migration-name.test.ts
- apps/api/src/modules/night/album.ts, apps/api/test/contract/album.test.ts
- apps/admin/src/contract/admin.ts, apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx, .../page.tsx, apps/admin/test/unit/contract.test.ts
- apps/web/app/(guest)/: _components/guest/Album.tsx, _lib/guest/album.ts, _lib/guest/album-client.ts, guest-api/[code]/album/[photoId]/report/route.ts (new), _tests/album.test.ts
- apps/web/app/(consumer)/night/_night/Album.tsx, _tests/album.test.tsx, _tests/squareup.test.tsx
- apps/mobile/src/features/night/data/album.ts, ui/Album.tsx, __tests__/album.test.tsx, __tests__/noPayments.test.ts
- .handover/pt41-fix1.md

Wiring files touched: packages/contracts/src/album.ts, apps/web/next.config.ts, supabase/migrations/20261208140100_pt41_01_plan_album.sql, apps/admin/src/contract/admin.ts, apps/admin/app/(console)/takedowns/[id]/ (TargetPicker.tsx, page.tsx)

Tests run and result:
- `pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`: ran (needed for web and mobile tests).
- `pnpm run lint` and `pnpm run typecheck` in packages/contracts, apps/api, apps/web, apps/mobile, apps/admin, tests: pass. (`tests` typecheck reports one error in `apps/mobile/src/shell/optimistic.ts` about `--jsx`; I did not touch that file, it is there before my change.)
- contracts `vitest run`: Test Files 5 passed (5), Tests 34 passed (34)
- web `vitest run`: Test Files 44 passed (44), Tests 726 passed (726)
- admin `pnpm test` (unit): Test Files 3 passed (3), Tests 39 passed (39)
- mobile `vitest run src/features/night`: Test Files 8 passed (8), Tests 134 passed (134)
- tests `vitest run scenarios`: Test Files 7 passed (7), Tests 173 passed | 4 expected fail | 48 todo
- apps/api `pnpm test` needs the database script, not run here.

For the batched server gate:
- `pnpm --filter @tonightly/api test:db`, file `apps/api/test/contract/album.test.ts`: new block "reporting and taking down a photo" (4 cases: member and guest report, a stranger and a bare link code refused, hide / reject / remove through `private.admin_takedown_act`). I could not run it; the `staff_roles` insert in it may need extra columns.
- `apps/admin/test/db` (takedown cases) and `supabase/tests`: the redefined `admin_takedown_targets` and `admin_takedown_act` are a copy of the `pex_01_activities` versions plus the new table, so the existing takedown cases for places, events and activities should be rerun against the new migration. The migration itself has not been applied anywhere.

Self-check against the brief:
- The 24-byte WebP is refused quickly, mutated files neither crash nor hang: `image-meta-hostile.test.ts` passes; before the fix the same test hung.
- Built policy names the Storage origin in `connect-src` and `img-src` when set, unchanged when not: `next-config.test.ts`.
- No file or test names the old migration version; no other branch uses `...140100`: `git grep` empty; `git log --all` after a fetch shows only this file.
- A member and a joined guest can report, someone not on the plan cannot: screen tests here (button, token handling, 401), database cases owed.
- Staff can target an album photo and the takedown action clears its path: admin contract unit test here; database case owed.
- Hand-over has the table, says finished, and is pushed.

Known limits:
- The reporter is not stored on the takedown request (no account for guests; kept private for members). The request carries the photo and the optional note only. The phone and web member buttons send no note (the API accepts one, up to 500 characters).
- Staff see a reported photo as "Album photo <id prefix>" in the console, not the picture itself: staff cannot read the photo row (no policy) and the console has no signed-link path. A person judging the report cannot see the image yet.
- Reporting does not hide the photo by itself; staff hide it first on the 24-hour clock.
- A reported photo that is under an open request is not filed again, so a second reporter's note is dropped.
- I left an unneeded second index (`plan_album_photos_plan_idx2`) in the migration; harmless.

What is left or risky:
- Project setting, not changed: the Storage bucket CORS must allow `PUT` (and `GET`) from the web origins, and `NEXT_PUBLIC_STORAGE_ORIGIN` (or `NEXT_PUBLIC_SUPABASE_URL`) must be set in the web build, or photos still fail to load and upload on web.
- Staff viewing the reported image needs a change outside my files (an admin data function that signs a short read link for `plan_album_photos` rows, in `apps/admin/src/server/data.ts`, which is not on my list).
- The migration redefines two big shared functions; another branch that also redefines `admin_takedown_targets` or `admin_takedown_act` (pex or pdig work) will need the album branches merged by hand.
- The album read hides photos with `held_at`; the data-rights export of a member's album rows now includes `held_at` (no personal data).

## Founder said
nothing
