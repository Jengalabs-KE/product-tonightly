# Hand-over: pdgmp, targeted check 2

Status: finished
Model and effort: opus, high (fresh review session; did not write this code)

## Result

Report: `.review/pdgmp-c2.md`. Fixed: 1. Still open: 0. Tests: fail.

- The round 2 major is fixed in the code. `getPlace` credits (`apps/api/src/modules/places/routes.ts:107-109`)
  and the ask catalog sources (`apps/api/src/modules/ask/catalog.ts:281`) both leave out `google_maps_web`,
  for signed-in and signed-out callers alike. The SQL is sound on Postgres.
- Search for other public reads of `place_sources`: none. RLS lets only staff read it; no view or
  public function returns it; web and mobile get credits only through `getPlace`; the job does not
  write `places.source_ids`. Commands are listed in the report.
- The minor label bug is fixed: `osm` now labels "OpenStreetMap", a place with only a Google row says
  "Plansy listing".
- New finding, needs a fix before merge: the two new database tests
  (`apps/api/test/contract/places-approvals-system.test.ts:43-48`,
  `apps/api/src/modules/ask/test/source-label.test.ts:18-22`) insert a `google_maps_web` row while that
  source is paused (the pdgmp migration adds it paused). The `place_sources_source_switch` trigger
  refuses it with error 55000, so both tests throw at set-up, with or without the fix, and the server
  gate goes red. Fix idea: un-pause the source inside each test and pause it again after, as
  `supabase/tests/pdgmp_google_maps_web_test.sql:29` does.

## Tests

- `pnpm install ...` and `pnpm --filter '@tonightly/api^...' build`: pass.
- `test/public-sources.test.ts`: "Tests 2 passed (2)". With the pre-fix files: "Tests 2 failed (2)".
- Owed (server gate, no Postgres here): the contract test and the ask source-label test. By reading,
  both are expected to fail at set-up (above).

## Files changed

- `.review/pdgmp-c2.md` (new)
- `.handover/pdgmp-chk2.md` (new)

## Founder said

Nothing. Nilay typed nothing in this session.
