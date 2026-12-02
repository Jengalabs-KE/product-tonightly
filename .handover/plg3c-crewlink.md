Status: finished
Model and effort I ran as: sonnet, high

What I did: Added the Crew invite link: the owner makes, reads, turns off and remakes it, and a signed-in member joins by it (`POST /crews/join`). One new add-only migration holds every code ever made (one live per Crew), API-only.
Joining uses the Crew's existing cap (`MAX_CREW` = 40, now defined in `link.ts` and imported by `routes.ts`), takes turns with the owner through a lock on the Crew row, and adds nobody twice.

Files changed:
- apps/api/src/modules/crews/link.ts (new: the five handlers, `MAX_CREW`)
- apps/api/src/modules/crews/routes.ts (imports `MAX_CREW`, spreads `crewLinkHandlers`)
- packages/contracts/src/crews.ts (link and join shapes)
- packages/contracts/src/routes.ts (5 routes: getCrewLink, makeCrewLink, turnOffCrewLink, remakeCrewLink, joinCrewByLink)
- supabase/migrations/20261204130000_crewlink_01_invite_link.sql (new)
- supabase/tests/crewlink_01_test.sql (new)
- apps/api/test/contract/crews-link.test.ts (new)
- .handover/plg3c-crewlink.md

Tests run and result:
No Docker in this cloud session, so I built the test database on the container's own Postgres 16 (PostGIS, pgvector 0.8, pgTAP installed free from apt/PGDG; small stand-ins for the Supabase auth, realtime, storage and vault schemas, kept outside the repo). All 44 migrations, mine included, applied cleanly. `test-db.sh` was not used (it needs the Supabase container); I ran vitest with `TEST_DB_REUSE=1 TEST_DATABASE_URL=...`.
- `pnpm --filter @tonightly/contracts typecheck`: pass (no errors)
- `pnpm --filter @tonightly/contracts test`: pass: `Test Files 1 passed (1) / Tests 8 passed (8)`
- `pnpm --filter @tonightly/contracts lint`: pass (eslint, no output)
- `pnpm --filter @tonightly/api typecheck`: pass (no errors; needed `pnpm --filter @tonightly/huddle-engine build` and `@tonightly/geo build` first, because turbo's binary fails here with "Exec format error")
- `pnpm --filter @tonightly/api lint`: pass (eslint, no output)
- API full run (`vitest run`): `Test Files 3 failed | 17 passed (20) / Tests 3 failed | 205 passed (208)`. The 3 failures are not mine and fail the same without my change (I put the three base files back and re-ran the two I could, with the same two failures). All three come from my stand-in Supabase schemas:
  - `plan-flow.test.ts` "goes from create to locked at the deadline, with a web guest": expects Realtime messages; my stand-in `realtime.send` does nothing.
  - `parties/privacy.test.ts` "the address and the guest list never leak": reads party rows as a signed-in role under the stand-in's role set-up.
  - `wiring2.test.ts` "the buckets are private...": `storage.buckets` does not exist in the stand-in.
- My own file: `crews-link.test.ts` + `crews.test.ts`: `Test Files 2 passed (2) / Tests 11 passed (11)`. `route-table.test.ts` and `coverage.test.ts` (every route has a handler and a test call) pass with the 5 new routes.
- I broke the "turned-off code never works" rule on purpose (dropped the `revoked_at is null` test in the join query): the "turned-off link refuses" test went red, then I restored it.
- pgTAP `supabase/tests/crewlink_01_test.sql` (psql, local DB): `1..25`, 25 ok, 0 not ok.
- pgTAP `006_data_rights_retention_test.sql`: `1..70`, 0 not ok (a new table pointing at `users` did not break account deletion).
- pgTAP `001_coverage_test.sql`: `1..1400`, 1 failed: test 11 "service-only tables are not granted to anyone". It already failed on base: its list lacks `plan_night` and `upload_links` (B42). My table `crew_invite_links` is a third extra record there (see "What is left").
- `turbo run ... --filter='...[origin/main]'` could not run (turbo "Exec format error"), so I ran the package commands above directly.

Self-check against the brief:
- The owner makes a link and a signed-in person joins by it: test "the owner makes a link and a signed-in person joins by it". It checks a code of 10 to 32 URL-safe characters, that making it twice returns the same live code, that the joiner becomes a `member`, and that the Crew shows in their list with 2 members. Also "joining needs sign-in, and a full account": no token gives 401, a web guest gives 403.
- A turned-off link refuses, and remaking gives a new code: test "a turned-off link refuses, and remaking gives a new code". Turn off gives 404 on join and `link: null`; making again and remaking each give a new code; all three codes differ; the older ones give 404; the database keeps all three rows with only the last live. pgTAP checks a turned-off row can never be turned on again, its time cannot move, a code cannot change, and an old code cannot be made again. Also "remaking a Crew that has no link just makes one".
- A non-owner cannot make or turn off the link: test "a non-owner cannot see, make, turn off or remake the link". A member gets 403 on all four calls, a stranger gets 404 (they do not learn the Crew exists), and the live code is unchanged afterwards. pgTAP checks owner, member, stranger and visitor cannot read or write the table straight from the database.
- A full crew refuses a join: test "a full Crew refuses a join, and the last seat goes to only one of two people". At 39 of 40, two people join at the same moment: exactly one gets in (409 for the other); at 40 a new person gets 409 "This Crew is full (40 people)." and the count stays 40. Someone already in is not turned away.
- Joining twice does not add twice: test "joining twice does not add twice, even at the same moment". Second join returns `alreadyMember: true`; four joins at once add one row; the owner opening their own link adds nothing.
- Your tests cover each line above: yes, names above. Extra tests: unknown, badly shaped and deleted-Crew codes (404/400/404), a blocked person (both directions) gets the same 404 as an expired link, the next owner controls the link after the owner leaves.
- The hand-over says `Status: finished` and is pushed: this file.

Known limits:
- Database tests ran on a stand-in Supabase (no Docker here), not the real Supabase stack. The 3 API failures above come from the stand-in. The Mac or server should run `pnpm db:start`, `pnpm --filter @tonightly/api test:db` and the full API tests once to confirm.
- Joining is for full accounts only (`access: "member"`); a web guest gets 403, as with creating or adding to a Crew.
- Anyone signed in who holds the code can join (that is what a link is, same as Plan links); the owner's choice to turn it off or remake it is the control. The owner is not told when someone joins, and there is no preview route (the app shows the Crew after joining). Both can be added later if wanted.
- Join is limited to 30 tries an hour per person (own limiter, like the Plan keycode); a code has 10 characters (about 58 bits).
- A blocked pair is checked against the Crew's owner only, as when an owner adds someone by hand. Joining skips the "people you know" rule on purpose: the link is the invitation.
- The cap is the existing `MAX_CREW` = 40 (the brief said 30 only if none existed).

What is left or risky:
- `supabase/tests/001_coverage_test.sql` (outside my files) has a list of API-only tables in test 11. It needs `'crew_invite_links'` added (and it already needs `plan_night` and `upload_links` from B42). I did not touch it. If the Mac prefers the B42 style (row rules on, no revoke), say so: the table works either way, but my pgTAP test expects a 42501 refusal.
- Nothing else.

Blocked on (only if blocked): n/a

## Founder said
nothing
