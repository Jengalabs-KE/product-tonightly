# pt41 rev2: hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pt41-rev2-a1-7wujzu (from origin/oracle/pt41 at 3e5ac954)
Report: .review/pt41-r2.md (9 findings: 0 blockers, 0 majors, 6 minors, 3 lows; Tests: pass; Verdict: minors only)

## Round 1 blockers and majors

- Finding 1 (blocker, WebP chunk length read as a signed number): fixed. Both the RIFF size and the chunk length are now read as unsigned, and a chunk that does not move forward is refused. I ran my own seeded mutation run of 60,000 jpg, png and webp files (byte flips, top-bit and zero length fields, cuts, repeated slices, random tails): no throw other than ImageMetaError, no hang (slowest file 1.9 ms), heap growth 2 MB. Hand-made cases (the 24-byte file, top-bit RIFF size, zero length, odd length with and without padding, a RIFF size too small, 1,000 empty chunks, a top-bit PNG length, 100 KB of JPEG fill bytes and of scan data) were each refused or stripped in 1 ms or less.
- Finding 2 (blocker, no Storage origin in the web CSP): fixed in code. `connect-src` and `img-src` both get the origin of `NEXT_PUBLIC_STORAGE_ORIGIN`, or else of `NEXT_PUBLIC_SUPABASE_URL`; a path or trailing slash is cut to the origin, and an empty or invalid value falls back. It only works if that origin matches the API's `SUPABASE_URL`, which builds the signed links; no document says so, and the bucket CORS is a project setting (report finding 6).
- Finding 3 (major, shared migration version): fixed. `git log --all --name-only -- "supabase/migrations/20261208140100*"` after a full fetch shows only the two pt41 commits. The new scenario test passes.
- Finding 4 (major, nobody in a photo could act, staff could not target it): fixed. Members, guests and the phone can report; reports go to the takedown queue on the 24-hour clock; staff can hide (`held_at`), reject or correct (shown again) and remove (`path` cleared, file queued). The two redefined functions are the same as the latest on `origin/main` (pex_01_activities; main has no newer definition), plus the album branch only; their grants carry over (same signatures) and both keep `security definer` and `search_path = ''`. Auth holds: another plan's photo is 404, a removed member and a stranger get 404, a switched-off link and a bare code are refused, and the web guest route checks cross-site and uses the lax cookie. A hidden photo is not listed to anyone, guests included; read links already handed out last up to one hour (READ_LINK_SECONDS). What is left: staff decide without seeing the photo, the forged upper-case id, report spam and three smaller items (report findings 1 to 5, 7, 8).

Can the 24-hour rule be met? Yes, mechanically: hide and remove work on the clock. But staff only see "Album photo <id prefix>", with no reason, so any decision is blind, and the screens' "A person will look at it" is not true yet (report finding 2).

## Tests run (targeted, each wrapped in `timeout 900`)

- `pnpm install --frozen-lockfile`: exit 1 on ignored build scripts (esbuild, sharp), packages linked.
- `pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`: done.
- contracts `vitest run`: Test Files  5 passed (5) / Tests  34 passed (34)
- web `vitest run test/next-config.test.ts "app/(guest)" "app/(consumer)/night"`: Test Files  19 passed (19) / Tests  243 passed (243)
- mobile `vitest run src/features/night`: Test Files  8 passed (8) / Tests  134 passed (134)
- admin `vitest run test/unit`: Test Files  3 passed (3) / Tests  39 passed (39)
- api `TEST_DB_REUSE=1 vitest run test/route-table.test.ts test/coverage.test.ts`: Test Files  2 passed (2) / Tests  13 passed (13)
- extra: tests `vitest run scenarios/pt41-migration-name.test.ts`: Test Files  1 passed (1) / Tests  2 passed (2)
- extra: my own fuzz script (scratch, not committed), results above.

Could not run: the database cases in `apps/api/test/contract/album.test.ts`, `supabase/tests` and `apps/admin/test/db` (no database here). Read closely instead: the `staff_roles (user_id, role)` insert is fine (the other columns have defaults), but the stranger case expects 403 where the code gives 404, so it will fail at the gate (report finding 1). The migration has not been applied anywhere.

## Founder said

Nothing so far in this session.
