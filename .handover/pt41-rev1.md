# pt41 rev1 hand-over (review round 1)

Status: finished
Model: opus. Effort: high.
Branch: claude/pt41-rev1-a1-759ojt, from origin/oracle/pt41 (2b28ed9b). Report: `.review/pt41-r1.md`.

Verdict: fix needed. 9 findings: 2 blockers, 2 majors, 2 minors, 3 lows. Tests: pass (targeted only).

## Was round 1 earned (decision 144 (6))

1. Build brief "Done when" with a test per edge case: yes. Each line maps to a named case in `apps/api/test/contract/album.test.ts` (11 cases), `supabase/tests/pt41_plan_album_test.sql`, and the web and phone screen tests.
2. `.handover/pt41-build.md` pastes test output for what the diff touches: yes, count lines for contracts, api (no database), web and mobile. Typecheck and lint are reported as "pass" per package, not as pasted output. Not a finding.
3. Self-check and known limits: yes, both present, plus a "What is left or risky" section that names the CSP problem.

Round 1 was earned.

## Build "Done when", line by line

- A member and a joined guest of a happened plan can add a photo and see the others': holds in the API and on the phone. On web it does not work: finding 2 (CSP blocks the Storage links).
- Share code only, a guest of another plan, a removed member, a switched-off link can neither list nor add: holds. `asGuest` needs the plan's own guest token (`loadGuest` matches plan id and token hash), `asMember` needs an approved member row, `loadPlan` answers 404 for a switched-off link. Every photo query is scoped to the checked plan, so a photo id from another plan answers 404. The web guest routes take the token from the cookie and refuse cross-site writes.
- A plan that has not happened, or was called off, has no album: holds (409 for members, 404 `link_gone` for guests of a cancelled plan; the screens show no album).
- No consent tick, over a limit, too big, or not jpg, png or webp is refused: holds (`consent: z.literal(true)`, limits counted under the plan row lock, size checked at link and at "done", type sniffed at "done"). See findings 5 and 8 for edge cases.
- A served photo carries no location metadata: holds for real camera files, but a hostile WebP crashes the server's strip (finding 1, blocker). Forged files can hide data in kept blocks (finding 7).
- A removed photo stops being listed and its file is queued; account deletion removes that person's photos; download my data includes them: holds (path cleared fires the queue trigger, `plan-albums` in BUCKET_BY_TABLE, `user_id` foreign key feeds `private.user_columns()`). Orphan files after a refusal or remove: finding 5.
- The new table has row security: holds (enabled, no policy, no grants: the foundation's default privileges revoke them; 001 coverage lists it as service-only).
- The guest page of a happened plan shows "Plan your own night" and the link works; an open plan's page is unchanged: holds (happened counts as decided, so it goes to ItsOn; the link is `/plans/new`).
- No Storage configured: the album says photos are not switched on, no crash: holds.

## Look-for items

1. CSP: confirmed. `connect-src` and `img-src` in `apps/web/next.config.ts` do not name the Storage origin. Blocker (finding 2), fix named.
2. Migration version 20261208140000 is shared with pt42, pdig, ps11 and pdgtr branches. Major (finding 3).
3. Security: guest token checks hold on all four guest routes; photo ids cannot cross plans; web guest routes refuse cross-site POST and DELETE; limits hold under parallel adds (plan row lock, unfinished uploads counted). Signed upload links: finding 5. Memory on download: bounded by the bucket's 5 MB limit, the read is not streamed; not a finding.
4. Metadata strip: random-mutation fuzz found the WebP infinite loop (finding 1). With that line fixed in a scratch copy, 60,000 mutated files ran with no crash or hang. Forged hiding places: finding 7.
5. Deletion: removed member and guest-after-reset cases are finding 6; takedowns are finding 4. Cancelled plan: no album. Plan deletion and account deletion cascade and queue each file.
6. pt42: trial merge conflicts in three test files only (finding 9).

## Tests run (targeted, each wrapped in `timeout 900`)

- `pnpm install --frozen-lockfile`: linked, then stopped on "Ignored build scripts: esbuild, sharp" (known in this container). Then `pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`: done.
- `pnpm --filter @tonightly/contracts exec vitest run`: `Test Files  4 passed (4)` / `Tests  31 passed (31)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts test/coverage.test.ts`: `Test Files  2 passed (2)` / `Tests  13 passed (13)`
- `pnpm --filter @tonightly/web exec vitest run "app/(guest)" "app/(consumer)/night"`: `Test Files  18 passed (18)` / `Tests  237 passed (237)`
- `pnpm --filter @tonightly/mobile exec vitest run src/features/night`: `Test Files  8 passed (8)` / `Tests  132 passed (132)`
- Own check, not in the repo: a scratch script fed hostile and 60,000 randomly mutated jpg, png and webp files to a copy of `image-meta.ts`. It ran out of memory on the WebP length bug (finding 1).

Could not run: the database tests (`apps/api/test/contract/album.test.ts`, `supabase/tests/pt41_plan_album_test.sql`, `001_coverage_test.sql`). There is no database here; they gate later on the server. Not counted as run. Real Storage behaviour (overwrite of a used upload link, bucket CORS) was not testable here.

## Founder said

Nothing.
