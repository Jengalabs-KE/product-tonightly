Check: 2
Fixed: 1
Still open: 0
Tests: fail

# pdgmp, targeted check 2

Reviewer: a fresh session (opus, high) that did not write this code. Scope: the fix2 diff
`git diff fa54fdff 50e7fbdd`, the round 2 report and `.handover/pdgmp-fix2.md`. Report only.

## Verdict in one line

The product code is fixed: no public read returns a `google_maps_web` row, signed in or out. But the two
new database tests cannot pass as written. Their set-up inserts a `google_maps_web` row while that source
is still paused, and the database refuses it. The server gate will go red. That is why `Tests: fail`.

## The major (round 2 finding 1): fixed

- `apps/api/src/modules/places/routes.ts:107-109`: the `getPlace` credits query now reads
  `where place_id = $1 and source <> $2 order by source`, with `$2` = `NON_PUBLIC_SOURCE`
  (`apps/api/src/modules/places/public-sources.ts:6`, value `google_maps_web`). The query is the same for
  every caller: it runs as `deps.db.service(null, ...)`, so signed-in and signed-out callers get the same
  credits. The place row itself is read first as the caller (RLS), so a hidden place still gives 404.
- `apps/api/src/modules/ask/catalog.ts:281`: the catalog's `sources` sub-select adds
  `and s.source <> $n`. This is the only read of `place_sources` in the ask module.
- The SQL works on Postgres: both are postgres.js tagged templates, so the constant goes in as a bound
  parameter. `place_sources.source` is `text` (`supabase/migrations/20261129000000_schema_v0.sql:63`),
  so `text <> unknown-parameter` resolves to text. In `getPlace` the parameter order is placeId, then the
  source. In the catalog the condition sits inside the correlated `place_sources` sub-select, where it
  belongs, not in the outer `where`.

## Round 2 finding 2 (minor, same change): fixed

`array_agg(distinct s.source)` sorts the keys. Before, `google_maps_web` sorted ahead of `osm` and
`overture`, and `SOURCE_LABELS` has no entry for it, so the card said "Listing". It is now dropped
before the sort. A place with `osm` and `google_maps_web` rows gets "OpenStreetMap"; a place with only a
`google_maps_web` row gets an empty array, so the label falls to "Plansy listing"
(`catalog.ts:300`).

## Search for other public reads of place_sources

Commands run (from the repo root):

- `grep -rn place_sources` over the whole repo (Grep tool, node_modules left out): 66 files.
- `grep -n place_sources supabase/migrations/*.sql`
- `grep -rn "source_ids" supabase/migrations/ apps/api/src apps/web/src apps/mobile`
- `grep -rn "raw_facts\|google_maps_web" apps/api/src apps/web apps/mobile/src services/agents`
- Grep for `place_sources|credits` in `apps/`, `place_sources` in `packages/`, and `Sources:|.credits`
  in `apps/web`.

What they show:

- **API:** only two reads of `place_sources` in `apps/api/src`: `getPlace` and `DbCatalog.placesByIds`.
  Both are fixed.
- **Database rules:** RLS is on (`schema_v0.sql:202`). The only policy is
  `place_sources_staff_read ... using (private.is_staff())` (`20261130100200_b08_03_places.sql:377`).
  `anon` has no grant and no policy; `authenticated` app users get no rows unless they are staff.
  No view reads `place_sources`. The functions that touch it are the purge
  (`b08_09_data_jobs.sql:212,233,268`), retention sweeps (`raw_facts` blanking), admin removal
  (`b21_01_admin_actions.sql:121,189`), the source switch triggers (`b08_17`) and the pdgmp takedown
  (`20261209121000_pdgmp_google_maps_web.sql`). None returns rows to a visitor.
- **Derived copy on `places`:** `places.source_ids` is readable by everyone. The Google Maps job does
  not write it: `services/gmaps/tonightly_gmaps/load.py` writes only `place_sources`,
  `place_ratings_external` and `place_external_ids`, and no trigger copies `place_sources` into
  `source_ids`. The ratings and outside IDs already have restrictive policies against this source
  (migration section 5).
- **Web and mobile:** no direct database read of `place_sources`. They show credits only from the
  `getPlace` response: web place page (`apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:204`),
  web night card (`apps/web/app/(consumer)/night/_night/card.ts:108`), guest "It's on" page
  (`apps/web/app/(guest)/_components/plan/ItsOn.tsx:152`), venue portal
  (`apps/web/app/(venue)/_lib/server.ts:22`), mobile place screen
  (`apps/mobile/src/features/place/PlaceScreen.tsx:165`) and mobile night card
  (`apps/mobile/src/features/night/data/useNight.ts:124`). All are fixed through `getPlace`.
- **Services and packages:** `services/ingest`, `services/vendor-import` and `services/gmaps` write or
  purge it as pipeline jobs; `packages/fixtures` seeds it. No public read.

## New finding: the two database tests fail at set-up [needs a fix before merge]

- `apps/api/test/contract/places-approvals-system.test.ts:43-48` (new test "a google_maps_web source
  row gives no credit, signed in or out") and `apps/api/src/modules/ask/test/source-label.test.ts:18-22`
  both insert a `place_sources` row with `source = 'google_maps_web'` through `env.admin.sql`.
- The pdgmp migration adds that source **paused**
  (`20261209121000_pdgmp_google_maps_web.sql:10-14`, `paused = true`). The API test database runs every
  migration (`apps/api/scripts/test-db.sh`, last loop), so it is paused there too.
- The `place_sources_source_switch` trigger (`20261130101600_b08_17_review_source_switch.sql:99-100`,
  function `private.sources_accept_writes`, lines 77-92) raises error 55000 "source google_maps_web is
  paused" on any insert from a paused source. Triggers fire for the `postgres` login too, and nothing in
  `apps/api/test` or `apps/api/src` un-pauses the source or sets `session_replication_role`.
- The repo's own pgTAP test shows the rule: `supabase/tests/pdgmp_google_maps_web_test.sql:21-29`
  expects the paused source to refuse writes, then runs `update public.sources set paused = false`
  before it inserts its `place_sources` row.
- Result: both tests throw at the insert, before any assertion. They fail with and without the fix, so
  they prove nothing. The contract file is an existing suite, so the server gate goes red.
- Severity: the product result is right, so this is not a wrong result for users. It does mean the
  "with an API contract test" part of the round 2 ask is not met, and the part cannot merge green.
  Fix (for the fixer, not done here): un-pause `google_maps_web` inside each test before the insert
  and pause it again after (or in `afterAll`), as the pgTAP test does.

## Tests

Run in this cloud session (no Docker daemon, no Postgres):

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done ("Done in 7.2s").
- `pnpm --filter '@tonightly/api^...' build`: pass (geo and huddle-engine built).
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/public-sources.test.ts`:
  pass, "Test Files 1 passed (1)", "Tests 2 passed (2)".
- Same test with the pre-fix `routes.ts` and `catalog.ts` (checked out from `fa54fdff` for one run,
  then restored; working tree clean after): "Test Files 1 failed (1)", "Tests 2 failed (2)", both on
  `leavesOut(...)` being false. So this test fails without the fix and passes with it.

Owed (server gate, need Postgres), not run here:

- `timeout 900 pnpm --filter @tonightly/api exec vitest run test/contract/places-approvals-system.test.ts`
- `timeout 900 pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/source-label.test.ts`

By reading their SQL (see "New finding" above), both new tests will throw 55000 at their
`google_maps_web` insert, so these two runs are expected to fail. `Tests: fail` stands for that, not for
a run here: the one test that ran passed.

## Other checks

- Existing assertions: the contract file diff only adds one test; the existing credit test at
  `places-approvals-system.test.ts:29-38` is unchanged. Nothing is weakened.
- Other sources: `overture`, `osm`, `venue`, `partner`, `user`, `google` credits and labels are
  unchanged; the filter removes only the one key.
- A place with only a `google_maps_web` row: `getPlace` returns `credits: []`. The web place page then
  shows nothing; the mobile place screen shows "Source not recorded"
  (`PlaceScreen.tsx:224`). That is honest and leaks nothing.
- Finding 3 (low, `services/gmaps/README.md`) left on purpose, not counted.
