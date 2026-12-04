Status: finished
Model and effort I ran as: sonnet, high
What I did: Added the migration that keeps `taste_profiles.personalisation` equal to the latest `personalisation` consent, whoever writes, with a backfill.
Tested it on private databases (new `consent-switch.test.ts`) and gave consent rows to the older tests that set the copy without one.
Two gaps outside this part need an owner: friends' and own-history signals in For You, and `GET /places?near=` (see "What is left or risky", 1 and 2).

Files changed:
- supabase/migrations/20261207120500_pex_07_consent_switch.sql (new)
- apps/api/test/contract/consent-switch.test.ts (new)
- packages/ranking/test/db/setup.ts (gives the fixture people their own consent rows)
- packages/ranking/test/db/feeds.test.ts (one consent row)
- services/notify/test/db/producers.test.ts (consent rows for the two opted-in people)
- services/warehouse/tests/test_integration.py (a "no" consent row in place of a direct write to the copy)
- .handover/pex31-build2.md (new)

No assertion was changed or removed.

Wiring files touched: supabase/migrations/20261207120500_pex_07_consent_switch.sql only. `consents/**`, `places/discovery.ts` and `ask/catalog.ts` are unchanged. `syncPersonalisationCopy` stays; it does not conflict.

What the migration does:
- `private.personalisation_on(person)`: the latest answer (`at desc, created_at desc`); no row is false. No execute right for anon, authenticated or service_role. (The parameter is `person` because `user` is a reserved word.)
- Trigger on `taste_profiles` (insert and update): sets the copy from the consent, whatever the writer sent.
- Trigger on `consents` (insert, `personalisation` only): updates the person's profile if there is one.
- A short per-person lock, so a new profile and a "no" made at the same moment cannot miss each other.
- One-time backfill. When it is applied, everyone without a stored yes becomes non-personal.

`modules/ask/catalog.ts`: checked. It passes no viewer position to ranking (the `lat`/`lng` there are area centre points), so nothing to gate.

`ranking.explore()`: checked. `packages/ranking/src/explore.ts` is pure rules. There is no database read and no `GET /explore` route, so I built neither.

Tests run and result (all heavy runs through the gate; private databases, since dropped):
- `pnpm install --frozen-lockfile`: packages installed (1192); exits non-zero only with `ERR_PNPM_IGNORED_BUILDS`.
- `pnpm --filter @tonightly/api run typecheck`: pass. `pnpm --filter @tonightly/api run lint`: pass.
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/consents/vitest.config.ts`: pass. `Test Files 1 passed (1)` / `Tests 16 passed (16)`
- `... vitest run test/contract/consent-switch.test.ts`: pass. `Tests 9 passed (9)`
  - With the two triggers dropped: `Tests 7 failed | 2 passed (9)`, so the tests depend on the migration. The 2 that still pass cover function rights and the location gate.
- `pnpm --filter @tonightly/api test` (whole suite): `Test Files 1 failed | 29 passed (30)` / `Tests 3 failed | 333 passed (336)`
  - The 3 failures are base failures in `test/contract/linkouts.test.ts` ("count 4 (not 1)": expected 6, got 7; two "count in full" cases: 21 of 30 and 21 of 25). That file uses no database (in-memory store), and `git diff 35ae8c08` is empty for `apps/api/src`, `packages/analytics` and the test file. Not counted, not fixed.
- `pnpm --filter @tonightly/ranking run test`: `Tests 165 passed (165)`. `test:db`: `Tests 43 passed (43)` (before the consent rows: 2 failed, 41 passed). Typecheck and lint: pass.
- `run-sql-tests.sh` (ranking sql-tests): `total 130 checks, 0 failed`.
- `run-sql-tests.sh supabase/tests`: `total 2667 checks, 1 failed`. 005 purge drill 72 pass, 012 deletion 47 pass, 001 coverage 1464 pass.
  - The 1 failure is base: `015_b09_api_test.sql` #14 "the service key makes an account anchor". Same result with my migration's triggers and functions removed.
- notify `test:db`: `Tests 70 passed (70)` (before the consent rows: 1 failed). Typecheck and lint: pass.
- warehouse (existing image, nothing installed): `63 passed` (before the consent row: 1 failed, 62 passed). Lint: `All checks passed!`
- No GitHub Actions.

Self-check against the brief:
- No answer is off: test "no answer is off, whatever the writer asked for".
- A direct write cannot undo a "no": test "a direct write cannot undo a no, the onboarding save included" (insert, update, as service_role, onboarding save on a new and an existing profile).
- A consent row without the API updates the copy; latest wins: test "a consent row written without the API ...".
- Another consent type never touches the copy: test "another consent type never touches the copy" (all seven, copy and `updated_at` unchanged).
- Backfill: test "the backfill sets old rows from the latest answers" runs the migration's own statement on stale rows with the profile trigger off.
- No reading another person's answer: test "nobody can read another person's answer ..." (permission denied as authenticated and anon).
- Same moment: test "an answer and a profile made at the same moment still agree" (three orders, two connections).
- Very next For You after "no" is the non-personal order: test "no gives the non-personal order at once ..." compares ids and scores with the signed-out reply. **Only for a person with no follows, saves, visits or home area**; see 1 below.
- Location off gives no distance: test "search and the feed". "No distance" means nothing measured from the person: the cards still carry `distance_km` from the city centre, marked `from: "city"`.
- Deletion and purge: API privacy tests pass in the whole-suite run; SQL 005 and 012 pass.
- Existing API and ranking database tests pass: runs above (apart from the two base failures).
- Only listed files changed: `git diff --stat 35ae8c08` before this final hand-over commit:
  ```
  .handover/pex31-build2.md                          |   5 +
  apps/api/test/contract/consent-switch.test.ts      | 345 +++++++++++++++++++++
  packages/ranking/test/db/feeds.test.ts             |   1 +
  packages/ranking/test/db/setup.ts                  |  15 +
  services/notify/test/db/producers.test.ts          |   3 +
  services/warehouse/tests/test_integration.py       |   4 +-
  .../20261207120500_pex_07_consent_switch.sql       |  67 ++++
  7 files changed, 439 insertions(+), 1 deletion(-)
  ```
- Open items listed: below.

Known limits:
- Ranking still reads the copy, not the function. The database keeps them equal.
- Two answers written in one transaction have the same `at` and `created_at`, so which is "latest" is not defined. The API writes one per request.
- The 7-year retention delete of old consent rows does not update the copy until the profile is next written.
- A transaction that updates a profile and then inserts that person's answer could deadlock with a simultaneous answer (the database stops one of them). No code does this today.

What is left or risky:
1. **Other personal signals still move For You after a "no"** (high; the spec says friends weigh 0). Measured with a throwaway test on four equal places: with nothing on file the order equals signed out; the person's own save moved that place from 0.492 to 0.462 (first to last); a friend's shared visit moved a place from 0.492 to 0.542 (last to first). In the current `ranking.feed` (`20261205130000_plfeeds_event_collections.sql`) these are not gated: `mine` (own saves, visits, Takes; lines 45-52), `bubble` (friends; lines 53-66) and the followed-owner boost on lists (line 153). A home area also still sets the travel origin. Exact change, in a new migration that replaces `ranking.feed`: gate those three on `private.personalisation_on(c.viewer)` (not on `c.personal`, which is also false for a "yes" with an empty profile). The spec's table gives "friends weigh 0" to `pex32`; I did not rewrite the feed here.
2. **`GET /places?near=` gives `distance_m` without the location consent** (high). `apps/api/src/modules/places/routes.ts`, `searchPlaces` (lines 65-81), not in my files. The phone's Explore sends the device position there (`apps/mobile/src/features/explore/hub/feeds.ts:109` and `:181`). It needs a decision first: the web sends city and area centres in the same `near` field, so gating it blindly would break area browsing. Either the contract says which kind of point it is (then `gateWhere` on device points only), or the apps send a device point only with consent.
3. `services/notify/src/producers.ts` (about line 234) and `producers/saved-place.ts` (about line 52) still treat "no answer" as yes for people with no taste profile. Change both `coalesce(..., true)` there to `false`.
4. `supabase/migrations/20261130120000_b32_warehouse.sql:409`: `wh_export.users.personalisation_on` is `coalesce(t.personalisation, true)`, so a person with no profile reads as on, even after a "no". A new migration should read the latest `consents` row instead (no row: false).
5. `packages/ranking/scripts/load-fixtures.ts` loads profiles but no consents, so a preview or scale load now has personalisation off for everyone. Exact change: after the `taste_profiles` load, insert `t.consents` rows of type `personalisation` (`id, user_id, type, granted, wording_version, surface`, `on conflict (id) do nothing`). The test set-up does this for the tests only. `services/warehouse/fixtures/load_world.py` already loads consents and needs no change.
6. `pex35`: the Explore read of `private.personalisation_on` and the `near_me` fallback to `city` with its "Location is off" line. Call the function from inside a security-definer SQL function; the API's role has no execute right on it.
7. `pex32`: delete affinity and seen-history rows on withdrawal (those tables do not exist yet).
8. For Nilay: should a signed-out visitor's position also need a stored consent? Today the device's own location prompt is the consent for that one request.

Blocked on (only if blocked): n/a

## Founder said
nothing
