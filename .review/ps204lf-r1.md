# Review: ps204lf, round 1

Reviewer: a fresh session, Opus 5.5, effort high. Scope: `git diff f467cc59...origin/oracle/ps204lf` (head 57716fc5):
one grant in `supabase/migrations/20261209120000_ps204_place_photos.sql:132`, one check in
`supabase/tests/ps204_place_photos_test.sql:107`, and the build hand-over.

Round: 1
Findings: 1
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261209110000_ps2011_01_data_quality.sql:77 and :105 (on origin/main, not on this branch) The ps2011 data-quality counts (`with_photos`, `photos_over_90d`) count every `place_photos` row. Once ps204 lands, a removed venue photo keeps its row (removed_at set, file gone), so the counts will include photos the place page never shows. Fix at landing, in a small migration after ps204: count only rows with `removed_at is null` (and, for venue rows, a consent record), the same filter as the `place_photos_read` policy.
Tests: pass
Verdict: minors only

## Was round 1 earned (decision 144 (6))

Yes, on all three points.
- The build brief's "Done when" names a test for each edge case (copied in the review brief): 8 of 8 from zero, the
  "venue photos" roles, "refuses a wrong type" for the 400s, "the place photo list" and `photo-consent.test.ts`.
- `.handover/ps204lf-build.md` pastes the failing run before (5 failed, 3 passed of 8) and the passing run after
  (8 of 8), the other touched tests with counts, `pnpm lint` and `pnpm typecheck` in apps/api (exit 0), and the
  ps204 database test (53 tests, PASS).
- The self-check goes point by point through "Done when", and the known limits are listed.

## Look for 1 to 4

1. Does what the goal says, nothing extra: yes. Two lines of SQL and one database check. No API code, no contract test
   changed.
2. Bugs: none found in the change. The cause is right: b08_14 line 6 revokes execute on all `private` functions, and
   ps204 line 130 revokes from public, so `service_role` (the role `apps/api/src/lib/db.ts:25` switches to) had no
   right. `apps/api/src/modules/places/photos.ts:58` (`mayManage`) is called by all three venue routes, so a real
   project would have answered 500 on every upload, add and remove, as the builder says.
3. Tests: run here, all pass (counts below). The new check at `ps204_place_photos_test.sql:107` fails if the grant goes
   missing again.
4. Rules: no secrets, no personal data, no hard-coded paths; nothing on `main`; commit messages name no AI tool.

## Look for 5, point by point

- **Is the grant the narrowest right fix?** Yes. The b08_14 rule keeps internal helpers (trigger functions, audit
  switches) from the service key, and grants by name what the API needs. This is a read-only `stable` check that
  returns one boolean from `venue_staff` and `venue_claims`, which the service key can read anyway, so a leaked key
  gains nothing. The same pattern is already used for `private.party_address_for` (b31 test line 35),
  `private.place_vendor_ratings` (b27 test line 36) and, on main, `private.pp46_auto_notice_text`. Checked in the
  built database: `service_role` t, `anon` f, `authenticated` f, `public` f
  (`has_function_privilege` on `private.can_manage_place_photos(uuid, uuid)`). The three ps204 trigger functions stay
  without a service grant, as they should.
- **A second missing right of the same kind?** None found. Every ps204 call path:
  - venue add/remove/upload (`photos.ts:70-123`, as `service_role`): `private.can_manage_place_photos` (now granted),
    `private.log(text, text, text, jsonb)` (granted, b08_14 line 41; checked t), `public.places`,
    `public.upload_links`, `public.place_photos` (table-level rights through the default privileges; new columns are
    covered), `pg_advisory_xact_lock` (built-in).
  - the place photo list (`photos.ts:26-54`, as `anon`): the new columns `consent_kind, consent_at, page_url,
    removed_at` are granted (migration line 147; b08_21 made this table column-granted); the older columns keep
    b08_21's grant; `take_media` and `takes` have table-level select for anon (b08_07 line 346), so `share_consent`
    and `place_copy_path` are readable; `private.audience_allows`, `place_is_live` and `source_readable` are granted to
    anon (b08_14 lines 11-14). This path swallows errors into an empty list, so a missing right would hide photos
    silently, but `place-photos.test.ts:53` and `:132` assert non-empty lists and pass.
  - Take photo copies (`apps/api/src/modules/system/uploads.ts:142-165`, as `service_role`): `take_media`, `takes`,
    `storage_deletions` (table-level, no policy needed for the service key).
  - The worker: ps204 adds no worker call; queued deletions go through the existing `storage_deletions` path.
- **Do 001_coverage and the other rights tests still hold?** Yes. 001 lists only what `authenticated` may call
  (`001_coverage_test.sql:90-99`); the new grant is to `service_role` only. Run here: PASS (below).
- **Safe to correct the migration in place?** Yes. `git merge-base --is-ancestor f467cc59 origin/main` is false, and no
  ps204 file is on `origin/main`. No hosted or staging database applies these migrations (STATUS.md names only local
  databases); the API tests rebuild from zero. A local stack on the server that applied the old version needs a
  `supabase db reset`, which the builder already notes.
- **Against current origin/main (81b66480)?** No newer migration revokes the grant: the only later one,
  `20261212090000_pp46_01_text_hold.sql:25-26`, revokes and grants its own function by name, and `ps2011` (line
  360-368) and `pdmus` (line 131-134) do the same before ps204's timestamp. No name or order clash: ps204
  (`20261209120000`) sorts after main's `20261209112100` and before `20261212090000`. One meaning clash: finding 1.
  (Seen but outside this task: main's head commit says "Merge main into oracle/pt41lf (conflict markers left in)";
  whoever lands ps204 should look before merging.)
- **Any test weakened, skipped or deleted?** No. The diff only adds one assertion; the contract test file is unchanged
  (`git diff f467cc59...origin/oracle/ps204lf -- apps` is empty).

## Tests run here (branch as it is, local Supabase in Docker, databases rebuilt from zero, no TEST_DB_REUSE)

- `npx vitest run test/contract/place-photos.test.ts`: `Test Files 1 passed (1)`, `Tests 8 passed (8)`.
- `npx vitest run test/place-photo-list.test.ts test/coverage.test.ts`: `Test Files 2 passed (2)`, `Tests 12 passed (12)`.
- `npx vitest run --config src/modules/takes/vitest.config.ts photo-consent`: `Test Files 1 passed (1)`, `Tests 8 passed (8)`.
- `npx supabase test db supabase/tests/ps204_place_photos_test.sql supabase/tests/001_coverage_test.sql`:
  both `ok`, `Files=2, Tests=1616`, `Result: PASS`.

Set-up notes for the next person in a cloud session: `pnpm db:start` failed once because the network was missing
(created it by hand with the same localhost bind); `pnpm turbo run build` cannot spawn here, so the API's packages
were built with `pnpm -r --filter "@tonightly/api^..." run build`.
