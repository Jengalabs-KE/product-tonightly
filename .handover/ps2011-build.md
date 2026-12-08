Status: finished
Model and effort I ran as: opus (claude-opus-5-5), medium
What I did: New migration with Data quality views by area row (coverage incl. photos, categories, events next 14 days,
items past max age; categories with Everyday apart; places per source) and the hand check (own tables, draw and record
actions). The /quality page shows all of it with the draw and record forms. Unit, Vitest database and pgTAP tests.

Files changed:
- supabase/migrations/20261209110000_ps2011_01_data_quality.sql (new)
- apps/admin/app/(console)/quality/page.tsx
- apps/admin/src/lib/handcheck.ts (new: draw shares, founder spread, pass rule, rates, shares without divide-by-zero)
- apps/admin/src/server/data.ts (qualityOverview, handCheck reads)
- apps/admin/test/unit/quality.test.tsx (new)
- apps/admin/test/db/quality.test.ts (new)
- supabase/tests/ps2011_data_quality_test.sql (new)
- apps/admin/README.md
- .handover/ps2011-build.md

Wiring files touched:
- apps/admin/src/contract/admin.ts (two actions: handCheck.draw, handCheck.record; curator, ops, founder)
- apps/admin/app/globals.css (.table-scroll so wide tables scroll in their box; Everyday column border)
- apps/admin/scripts/db-apply.sh (also applies *_ps2011_*.sql)
- apps/admin/scripts/db-unapply.sh and apps/admin/scripts/b08-suite.sh (drop the three new views, four private
  views and two tables; the two functions are admin_* so the existing loop drops them; b08-suite applies ps2011 with b21)
- apps/admin/test/db/harness.ts (applies the ps2011 migration after B21) and apps/admin/test/db/rights.test.ts
  (dummy inputs for the two new actions, so the role-gate loop covers them)
- Not touched: actions.ts and api/local.ts needed no change (the generic contract door and buildCall cover the new
  actions); seed.ts unchanged.

How areas map to the ten plan/18 rows: public.areas holds the nine launch areas (status 'draft' or 'checked',
priorities 1 to 9) and B11's ~79 leftover ward shapes (status 'open_data'). Rows = every non-open_data area of the
city, then one "_rest" row ("Rest of the Nairobi box"). A place whose area is a launch area keeps it; a place in an
open-data ward, or with no area but inside the city box (places.city_id set), counts under "_rest". Events take the
place's area, else the launch area covering venue_location (lowest priority wins), else "_rest". Takes take their
place's (or event's) area. Places outside every city box (no city_id) are not counted. The old view
admin_quality_by_area (all 88 area rows) is left as it was; the page no longer reads it.

Hand check design: own tables public.hand_check_runs / hand_check_items (RLS: staff read only; no write grants to app
roles); writes only through private.admin_hand_check_draw / _record (service key, admin_begin role check, audit log).
Nothing is written to public.spot_checks, so admin_source_stats and admin_spot_check (the breaker) cannot move.
Draw: live places, category not 'other', status not closed_permanently; equal shares across the city's rows; a short
area's share is shared out equally again (earlier rows take odd places); fewer in all → draws all, "short": true.
Founder's share: one in five rounded up (20 of 100), round-robin across areas. "passed" is a generated column
(all four yes). Answers can be corrected (each change audited); a new draw is a new run and never touches old ones.

Tests run and result:
- pnpm install --frozen-lockfile: packages installed ("Lockfile is up to date"), but the command exits with
  ERR_PNPM_IGNORED_BUILDS ("Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5").
  This is this container's pnpm 12 build-script policy, not this change (pnpm-lock.yaml untouched). The checks below ran.
- pnpm --filter @tonightly/admin typecheck: pass ("$ tsc --noEmit", no errors)
- pnpm --filter @tonightly/admin lint: pass ("$ eslint .", no errors)
- pnpm --filter @tonightly/admin test: pass
    Test Files  4 passed (4)
         Tests  56 passed (56)
  (18 of these are new, in test/unit/quality.test.tsx.)
- Extra smoke check (not a gate): applied the migration twice to a throwaway local Postgres 16 with stub tables
  (no PostGIS); views, draw (94 of 100 drawn and marked short; size 4 split 2/1/0/1, same as the TS rule; founder
  19 spread 8/4/7), record (one "no" fails; a missing answer is refused) all behaved. Server stopped and removed.

Database tests owed (server gate; need the local Supabase stack):
- apps/admin/test/db/quality.test.ts, run: pnpm --filter @tonightly/admin test:db -- test/db/quality.test.ts
  - coverage by area: Nairobi has ten rows (nine launch areas, then the rest of the box)
  - coverage by area: counts hours, contact, photos, categories, events in 14 days and items past their age, per area
  - coverage by area: an area with no places is a row of zeros, not a missing row
  - coverage by area: live places by category, with Everyday flagged apart
  - coverage by area: live places by source
  - the hand check: draws going-out places spread across areas by the shared rule; fewer than asked draws them all and says so
  - the hand check: the database shares a draw out the same way as the page's rule
  - the hand check: Nairobi: 100 places (or all there are), ten rows, the founder's 20 spread across areas
  - the hand check: records four answers; a place passes only when all four are yes; all four are needed
  - the hand check: a new draw never overwrites an earlier run's places or answers
  - the hand check: an unknown city or a sample size out of range is refused
  - rights: curator, ops and founder can draw and record; a moderator, a member and a suspended curator cannot
  - rights: only curator, ops and founder read the views and the hand check; not a moderator, a member or a suspended account
  - rights: with the second factor required, an aal1 token reads nothing and an aal2 token reads
  - rights: signed-in users cannot write the hand-check tables or call the actions directly
  - the source breaker is not moved by the hand check: drawing and recording failures leaves spot checks and source stats as they were
- apps/admin/test/db/rights.test.ts (changed: the role-gate loop now includes handCheck.draw and handCheck.record;
  the "service key can call only the actions" check covers the two new functions), run:
  pnpm --filter @tonightly/admin test:db -- test/db/rights.test.ts
- apps/admin/test/db/harness.ts (changed: applies ps2011) — every db test file; run: pnpm --filter @tonightly/admin test:db
- supabase/tests/ps2011_data_quality_test.sql (pgTAP: ten rows; readers; draw/record doors; spot_checks unchanged),
  run: supabase test db (after a reset). It does not match b08-suite.sh's ^[0-9] file filter, so run it with supabase test db.
- apps/admin/scripts/b08-suite.sh: re-run to confirm the ps2011 migration adds no B08 failures.

Self-check against the brief:
- Page shows per area hours, phone or website, photos, categories and events in next 14 days: yes; unit test
  "shows every area row with hours, phone or website, photos, categories and events in the next 14 days" (fixture rows,
  checks the CBD cells); database view test owed ("counts hours, contact, photos, ...").
- An area with no places shows zero or "none", never a divide error or missing row: shareOf() returns "none" for a zero
  whole; unit tests "shares never divide by zero" and "an area with no places shows none and zeros, not NaN"; the view
  starts from the area rows with left joins and coalesce (database test "a row of zeros" owed; smoke check showed
  Karen and an empty city as zero rows).
- Items past their maximum age counted by area: view columns events_past_start, takes_over_90d, photos_over_90d; page
  table "Past their maximum age"; database test owed (the "counts ... items past their age" test).
- Draw takes 100 going-out places spread across areas; short areas shared out; fewer than 100 draws all and says so:
  unit tests in "the draw shares 100 places across the ten area rows" (6 tests); database tests owed (3 draw tests,
  incl. a cross-check that SQL and TS give the same shares); page says which areas are short and when fewer were drawn.
- Pass only with all four yes; mark 9 in 10 per area and overall; "provisional" while any unchecked: unit tests
  "a place passes only when all four answers are yes", "9 in 10 is the mark; ...", "per area and overall", and the
  page test "a run in progress is provisional, with a pass mark per area and overall".
- Only curator, ops and founder with a second factor can see or record; not a moderator or suspended account: views
  and table policies use private.is_staff (role, active account, aal2 unless the local-only switch is set); actions use
  admin_begin (role, active account) and, like every admin action, the console/API refuse a token without aal2
  (runAction requireMfa). Database rights tests owed (4 tests above, plus rights.test.ts loop).
- Hand-check results do not change the source breaker: separate tables, no write to spot_checks; database test owed
  ("drawing and recording failures leaves spot checks and source stats as they were") and pgTAP check.
- Hand-over says Status: finished, lists "Database tests owed", and is pushed: yes.

Known limits:
- Database tests were written but not run here (no database in this session); they may need small fixes at the gate
  (e.g. if a place insert in the test city trips a trigger I could not see run).
- Second factor for the two actions is enforced in the console/API (as for every admin action), not inside the SQL
  function; the SQL checks role and active account.
- Maximum ages are fixed in the view (events at start, Takes and photos 90 days); not read from app_config yet. The app
  side of T25 (hiding aged items) is a later step, as the brief says.
- "Going out" = any of the ten top-level categories (category <> 'other'); "business" counts as going out, as in the
  product taxonomy. Places marked closed_permanently are left out of the draw.
- The founder's share is marked ("Founder" on the page, founder_pick in the table), not locked: any curator, ops or
  founder can record it. I did not name the founder in code or on screen (it says "Founder").
- hand_check_items.place_id cascades on a hard place delete, so a purged place leaves its run; normal removal is a
  status change and keeps it.
- The sources table counts outside IDs, place_sources, the sources of stored field values, and venue claims; a place
  counts once per source. It reads place_field_values in full, which may be slow on a very large city; fine at 58k.
- Per-city: the page shows one city at a time (?city=slug, Nairobi by default).

What is left or risky: the owed database tests at the server gate; a look at the page on staging with real Nairobi
data (plan/18 "Run it on staging in P2 step 2.11").

## Founder said
nothing
