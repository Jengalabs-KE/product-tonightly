Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), high
What I did: Built the admin "Data quality by source" page (`/quality/sources`): every plan/19 2.14 source (ten keys, four groups, and "not set up yet" for those with no row) plus the other sources, each with state, last data received, last recorded run, freshness (places 8 days, events 36 hours, trends 3 hours), rows stored, the existing `source.update` switch, and coverage by the ps2011 area rows.
Migration `20261209130000_pu2_01` adds two staff-only views and one helper; ps2011's work is copied in unchanged as the base commit.
Checked every read path for a paused source and wrote a database test for each; two paths still serve a paused source and are named as gaps below.

Files changed:
- Unchanged copies from ps2011 (first commit, copied from origin/oracle/ps2011, never merged): supabase/migrations/20261209110000_ps2011_01_data_quality.sql, supabase/tests/ps2011_data_quality_test.sql, apps/admin/src/lib/handcheck.ts, apps/admin/test/db/quality.test.ts, apps/admin/test/unit/quality.test.tsx, apps/admin/test/db/rights.test.ts, and ps2011's versions of the wiring files below. Main changed none of these files since ps2011 branched (main moved only CLAUDE.md, DECISIONS.md and plan/19), so the copy undoes nothing. Every copied path was inside my file list. I did not copy .handover/ps2011-build.md.
- New: supabase/migrations/20261209130000_pu2_01_source_quality.sql; apps/admin/app/(console)/quality/sources/page.tsx; apps/admin/src/lib/sourcequality.ts; apps/admin/test/unit/sourcequality.test.tsx; apps/admin/test/db/sourcequality.test.ts
- Changed: apps/admin/app/(console)/quality/page.tsx (a link to the new page; city choice now uses the shared `pickCity`, same rule as before), apps/admin/app/(console)/sources/page.tsx (a link; state text from the shared `sourceState`, same result), apps/admin/src/server/data.ts (`sourceQualityOverview` added), apps/admin/README.md

Wiring files touched (pu2, on top of ps2011's):
- apps/admin/src/components/Nav.tsx (a "Data quality by source" line under Data quality; it carries `data-subpage`, not `data-screen`, so the e2e screen list is unchanged; the main entry is not highlighted while on the sub page)
- apps/admin/scripts/db-apply.sh, db-unapply.sh, b08-suite.sh (the pu2 migration is applied; its two views are dropped before ps2011's; the helper is `private.admin_*` so the existing drop loop removes it)
- apps/admin/test/db/harness.ts (`pu2Migrations()` applied after ps2011)
- Not touched: apps/admin/src/contract/admin.ts and apps/admin/app/globals.css (only ps2011's copy; no new action was needed because the page reuses `source.update`).

Tests run and result:
- pnpm install --frozen-lockfile: packages installed; exit ERR_PNPM_IGNORED_BUILDS ("Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5"), the container's policy. Went on.
- pnpm --filter @tonightly/admin typecheck: pass ("$ tsc --noEmit", no errors)
- pnpm --filter @tonightly/admin lint: pass ("$ eslint .", no errors)
- pnpm --filter @tonightly/admin test: pass. "Test Files 5 passed (5) / Tests 86 passed (86)" (56 were ps2011's and the older ones; 30 are new, in test/unit/sourcequality.test.tsx).
- Extra smoke check (not a gate): applied the pu2 migration twice to a throwaway local Postgres 16 with stub tables (no PostGIS, no Supabase); `admin_source_quality` counted rows and the newest time across tables, including the optional TikTok and Instagram trend tables when present, and the last run; `admin_source_quality_areas` counted a live event in its area and a buzz item from the last 7 days, and left out one 9 days old. Server stopped and removed.

Database tests owed (server gate; need the local Supabase stack at 127.0.0.1:54422):
- apps/admin/test/db/sourcequality.test.ts, run: `pnpm --filter @tonightly/admin test:db -- test/db/sourcequality.test.ts`
  - per source: a source that stored nothing has zero rows, no time, no run; every seeded source has a row
  - per source: a source that stored rows shows the count and the newest time
  - per source: the newest time is the newest across tables (photo 5 hours old, event sighting 2 hours old gives 2 hours)
  - per source: the last run is the newest `discovery_runs` row and a source with none has none (nothing made up)
  - per source: a paused source keeps its row, count and time and says paused
  - the optional pdig and pdttc tables are read only where they exist (helper returns zero where they do not)
  - per area: live events from a source are counted in the event's city and area; a hidden event is not
  - per area: buzz items of the last 7 days are counted, one 8 days old is not; a source with nothing has no row (the page fills zeros)
  - rights: only curator, ops and founder read both views; not a moderator, a member or a suspended account
  - rights: with the second factor required, aal1 reads nothing and aal2 reads
  - rights: signed-in users cannot call the helper function
  - rights: curator and ops can pause through `source.update`; turning back on is refused for both and works for the founder
  - paused source, one test per read path: places (a field only the paused source gave is cleared and returns when turned on); ratings, review excerpts and photos (the reader no longer sees them; a photo with no source stays); trend counts (new rows refused, and the hourly buzz refresh no longer counts them); a paused vendor source's places are hidden (B27)
  - two tests that write down the gaps as they are today (see "What is left or risky"): a place only a paused non-vendor source gave keeps its name and stays live; events a paused source found stay on the public list. If either gap is closed later, these two tests must be changed.
- Also needed at the gate: `apps/admin/test/db/quality.test.ts` and `apps/admin/test/db/rights.test.ts` (ps2011's, still owed, run: `pnpm --filter @tonightly/admin test:db`), `supabase/tests/ps2011_data_quality_test.sql` (`supabase test db`), and `apps/admin/scripts/b08-suite.sh` (confirms the two migrations add no B08 failures).
- The whole database project in one go: `pnpm --filter @tonightly/admin test:db`. The new file was written without a database and may need small fixes (for example the buzz refresh test assumes a 5-mention hashtag row gives the event a `ranking.buzz` row; the excerpt and rating tests set a city switch in `app_config` inside the rolled-back transaction).

Self-check against the brief:
- Every 2.14 source shows, including one with no row yet: `KNOWN_SOURCES` lists ten keys in four groups; unit tests "every 2.14 source has a row, including the ones with no database row" (builder) and "every 2.14 source shows, including the ones with no row yet" (page: google_maps_web shows "not set up yet" and has no form).
- Each source with a row has its kill switch through `source.update`; turning back on stays founder-only: page unit tests "a source with a row has its switch" and "turning back on is the founder's" (curator, ops, curator+ops see no "Turn back on" and no form for a paused source; the founder does). The action and its rights are the existing ones (no second switch). Database test owed: actions.test.ts already covers the rights; my "any staff role may pause" test adds ops and curator.
- Turning a source off stops its data showing on every read path, or the path is named as a gap: database tests owed, one per path (places, ratings, excerpts, photos, trend counts, vendor places). Gaps named: events, and a place's required fields (name, category, location).
- Last data received, freshness and coverage by area show per source; never stored, paused and stale are told apart: unit tests "freshness at each limit" (exactly at the limit is fresh, a minute past is stale, for places, events and trends), "nothing stored is never", "paused or opted out says so", and the page test "never stored, paused and stale are told apart". Database view tests owed.
- A source with nothing in an area shows zero or "none", never a divide error or missing row: unit tests "one count per area row ... zero where it has nothing", "a cell with zero says none", and the page test with no NaN, Infinity or undefined, ten cells per source.
- Only curator, ops and founder with a second factor can read the new views: same `private.is_staff` check as ps2011; database rights tests owed (listed above).
- ps2011's by-area page and tests still pass and nothing of it is written twice: ps2011's 56 tests pass unchanged beside the new 30. The by-area page, `qualityOverview` and `admin_quality_area_sources` are reused, not copied (the new page reads places per source from ps2011's view). The one shared piece, the city choice, is now `pickCity` in `sourcequality.ts`, used by both pages.
- The hand-over says Status: finished, lists "Database tests owed", and is pushed: yes.

Known limits:
- No database test was run (no database in this session). The migration was smoke-tested on plain Postgres 16 with stub tables only.
- A true "last run": the scraper jobs (plan/19 2.12) keep their run record in a file on the server, which the console cannot read. The page shows "last data received" (the newest row the source stored, in any table that records a source) and the newest `public.discovery_runs` row, labelled "last run recorded", or "none recorded". For a true last run each job must write one `discovery_runs` row per run: `source_id` (the `public.sources` id), `started_at`, and `finished_at` when the run ends, with `fetched`, `new_count`, `changed`, `errors`. Today no job is known to write there, so "none recorded" is expected.
- The source keys of the 2.14 list: `google_maps_web` (pdgmp, paused row), `tiktok_creative_center` (pdttc, created by the job on first use) and `ig:trends` (pdig) come from those branches; the event-site keys (`jsonld:seeds`, `luma:nairobi`, `ticketing:ticketsasa|mookh|quicket`, `ical:venues`, `rss:organisers`) are the discovery source IDs of services/discovery (ps205, ps206). I assumed the discovery writer gives each its `public.sources` row under the same key. If a job names its row differently, it shows as "not set up yet" and its real row shows under "Other sources" with no stale limit; fix the key in `KNOWN_SOURCES`.
- Pdgmp and pdttc store their data in tables that are not on main yet (`ranking.tiktok_trend_counts`) or in the generic tables. The helper `private.admin_source_extra_newest` reads the pdttc and pdig trend tables only where `to_regclass` finds them, so the migration applies on main today.
- Rows stored counts every table that records a source in one view; on the full Nairobi load (about half a million field values) each page load scans `place_field_values` once. Fine for a staff page; a stored summary can replace it if slow.
- Freshness uses the newest row of any kind a source stored, against the limit for the kind the source is listed as. A source that gives both places and events is listed under one kind.
- Opt-out changes (and undoing one) are not offered here; the page points to /sources for them. Only the pause switch is on this page.
- A label already computed from a paused source's buzz counts disappears at the next hourly refresh (`ranking.refresh_buzz`), not at once.

What is left or risky:
- Gap 1 (events): `events_read` only checks `listing_status = 'live'`, so pausing a source does not hide the events it found; only a purge does. Closing it needs a row-level policy change plus a helper the public roles may call (and an update to the pinned grant list in supabase/tests/001_coverage_test.sql). That is a policy, not a view or function, so I left it and named it. Founder decision: should an event vanish when all its sources are paused?
- Gap 2 (places): pausing a non-vendor source clears the fields only that source gave (phone, hours and so on) but keeps a place's name, category and location, so a place only that source gave stays live. Vendor sources are the exception (B27 hides those). `private.source_pause_changed` passes "do not hide" on purpose; changing it also needs a way to show places again on unpause.
- The two gap tests in test/db/sourcequality.test.ts pass today only because the gaps exist.
- The three scraper jobs are off by design (paused rows, config off, clearance); expect "never" and "not set up yet" on the page until they run.
- A look at the page on staging with real data.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
