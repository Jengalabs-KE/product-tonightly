Round: 1
Findings: 10
Blockers: 1
Majors: 2

# Review round 1: pex25 city pack

Reviewed: `oracle/pex25` at 83652b9 (build d3665583 plus fix1), against plan row `pex25`
(`plan/PLANSY-BUILD-PLAN-2026-12-03.md` on main) and the city settings in
`docs/product/20-explore-and-things-to-do.md` (part 2 and the data table). Reviewer: a fresh session that
did not write this code. Every SQL claim below was run on a local Supabase database, not read by eye.

## Findings

1. [blocker] supabase/migrations/20261206130000_pex_25_city_pack.sql:1
   The stamp `20261206130000` is already taken on main by `20261206130000_pltrend_01_trending_now.sql`.
   I put both files in one tree (main plus this migration) and ran `supabase db reset`. It stops with:
   `duplicate key value violates unique constraint "schema_migrations_pkey" ... Key (version)=(20261206130000) already exists`.
   So once merged, no database can be built from `supabase/migrations`, and the stamp also sorts before
   six migrations already on main.
   Fix: rename it at merge to the next free stamp after main's newest (`20261207121200`), that is
   `supabase/migrations/20261207121300_pex_25_city_pack.sql` (re-check that main has not moved on first).
   I ran the full reset on main with the file renamed to `20261207121300`: every migration applies, and the
   pgTAP file passes (15/15). `test_migration_shape` and
   `test_migration_refuses_overlap_and_orders_the_place_choice` in `services/ingest/tests/test_city.py` read
   the migration by its file name, so update that path in the same change.

2. [major] services/ingest/tonightly_ingest/city.py:380 (and the migration, line 96)
   A changed box is silently ignored. `city_pack_register` does `on conflict (slug) do nothing`, so
   running it again with a new box returns `created = false` and keeps the old box. I checked this: register
   `zz-move` with one box, then call again with a bigger box. The answer is `created = f`, and the stored
   box is still the first one. The command then prints "already in the database, left as it is" and loads
   places with the box from the city file.
   This is the normal path in the hand-over's own plan: register Mombasa as a draft, Nilay corrects the box
   on the map, sets `status = "live"`, then loads places. Every place in the new part of the box is loaded
   but gets no city (the place trigger uses the stale database box). Those places drop out of every
   city-scoped feed, search and Explore, and nothing says so.
   Fix: after registering, compare the stored box with the file's box. If they differ, refuse with one
   line ("the box in the database is ..., the city file says ...; nothing was written") and exit 2. Or let
   the function update the box of a city that is not launched (the overlap trigger still checks it) and
   refuse for a launched one. Add a test for each.

3. [major] docs/product/20-explore-and-things-to-do.md:564 (spec), no code for it on the branch
   The spec gives pex25 the city settings that Explore needs: `cities.weekend` (the weekend days and start
   time, line 564; "Weekend rule per city", line 173) and a new `city_holidays` table filled from the
   warehouse calendar (lines 172, 565, 773). It also names the migration as
   `20261206122000_pex_03_city_settings.sql` (line 539). The build adds neither. The city file has a time
   zone but no weekend rule and no holidays. Neither hand-over mentions the gap. Without it, the weekend
   window cannot move for a public holiday (spec Ask 4: "Friday is Christmas, so your weekend starts
   Thursday evening"). A city whose weekend is Friday and Saturday would also need a new release, which
   the spec rules out.
   The plan row's own text ("one command loads any city ...") does not list these, so the plan and the spec
   disagree. Fix: either build the weekend rule and `city_holidays` here (column, table with row-level
   rules: public read, service write; Kenya's holidays; weekend in the city file and in the register
   function), or record that they move to another row (pex30 depends on them) and update the spec. That
   choice is the orchestrator's or Nilay's, but it must not stay silent.

4. [minor] supabase/migrations/20261206130000_pex_25_city_pack.sql:21 and :43
   The box check and the place-to-city choice use geography (great-circle edges). The ingest command and
   the city file use a flat latitude/longitude box. The edges do not agree, more so away from the
   equator. I tried two made-up cases:
   - A real neighbour is refused. Box A is 50 to 51 N, 0 to 4 E. Box B is 51.001 to 52 N, 1.9 to 2.1 E.
     On the map they have a 0.001 degree gap (about 110 m), but registering B fails with "overlaps or
     touches".
   - A real overlap is missed. Box C is 60 to 61 N, 11.9 to 12.1 E. Box D is 60.995 to 62 N, 10 to 14 E.
     On the map they overlap by 0.005 degrees (about 550 m), but both register. The point (12.0, 60.998)
     is inside both file boxes, yet only C's database box covers it. Places that the D command loads in
     that strip get city C or no city.
   For Nairobi and Mombasa (near the equator) the difference is about a metre, so no launch city is
   affected today. "Built to work worldwide" is the reason to fix it now.
   Fix: compare in flat terms, the same as Python: `extensions.st_intersects(c.bbox::extensions.geometry,
   new.bbox::extensions.geometry)` in the trigger and `st_covers(c.bbox::extensions.geometry,
   new.location::extensions.geometry)` in `place_set_city_area`. Add the two cases above to pgTAP.

5. [minor] supabase/migrations/20261206130000_pex_25_city_pack.sql:99
   Places already in the database inside a new city's box keep `city_id = null`. The place trigger runs
   only `before insert`, and registering a city fills nothing in. I checked this: a test place at
   (39.66, -4.06) inserted before Mombasa is registered still has no city afterwards. Places from other
   collectors (vendor import, discovery) that arrive before the city do not show up in it. The OSM and
   Overture refresh does not fix them either, because it updates rows and does not insert them.
   Fix: when `created` is true, set `city_id` (and `area_id`) on places with `city_id is null` inside the
   new box, under `tonightly.recompute` as the areas migration does. Add a pgTAP case.

6. [minor] services/ingest/tonightly_ingest/city.py:90-94
   The city file check accepts time zone names that Postgres does not know. Python's `ZoneInfo` accepts
   `localtime`, `posixrules` and `Factory`, but `pg_timezone_names` has no `localtime` or `posixrules`. The
   register function then raises 22023. `cmd_load` catches only `ExclusionViolation`, so the person sees a
   Python traceback instead of one line. Nothing is written, because registering is the first write.
   Fix: refuse names that are not `Area/City` or `Etc/...` or `UTC` in `parse_pack`, and catch
   `psycopg.errors.InvalidParameterValue` beside `ExclusionViolation` with the same one-line message.

7. [minor] services/ingest/tonightly_ingest/city.py:374-386
   A live run with input files writes in three separate steps: it registers the city and commits, writes
   the config file, then loads places in another transaction. If the place load fails (bad extract,
   `osm` source paused, database drop), the city row and the config stay, no places are loaded, and the
   person sees a traceback. Running it again does finish the job safely (registering does nothing, the
   config is kept, places are upserted), so no data is lost.
   Fix: catch the load error and print one line: "City registered and config written; places not loaded:
   <reason>. Run the same command again." Or shape and check both extracts before registering, so a bad
   file is refused before anything is written. Add a test where `_load_places` raises.

8. [minor] services/ingest/tonightly_ingest/city.py:84 and :156
   The city name is only checked for being non-empty. A name with a line break escapes the header comment
   of the "empty" config. I tried `name = "Zed\nsneaky = \"added by the name\"\n#"`: the written file
   parses with an extra top-level key `sneaky`. The same trick can add a `[[sources]]` table, so the
   "empty" config would switch a source on. Separately, a name with a character outside the basic plane
   (an emoji) is written as a surrogate pair (`🎉`), which TOML refuses, so the discovery loader
   cannot read the file. City files are hand-written and reviewed, so this is a forged-input case.
   Fix: refuse control characters in `name` in `parse_pack` (and in the register function), and write
   TOML strings with `json.dumps(value, ensure_ascii=False)` so no surrogate escapes appear.

9. [minor] services/ingest/Dockerfile (not changed by the branch)
   The worker image copies `tonightly_ingest`, `tests` and `pyproject.toml` but not `config/`. So
   `--city mombasa` (by id) fails inside the image with "no city file at ...". The build hand-over lists
   this as open (item 5). It still blocks "one command loads any city" on the server, so it should not be
   lost. Fix: add `COPY config ./config` in the next fix part, with the Dockerfile on its file list.

10. [low] supabase/tests/pex_city_pack_test.sql:5
    The pgTAP file does not test two things the build hand-over asked for (its item 2): that `anon` and
    `authenticated` cannot call `private.city_pack_register`, and that the Nairobi row is unchanged after a
    call with its slug. I checked both by hand and they hold. `anon` and `authenticated` have no execute
    right on either function and no insert or update right on `public.cities`. Only `service_role` can
    call the function. A call with slug `nairobi` and a different box returns `created = f` and leaves
    Nairobi's box and `launched = true` as they were. Also, a box that crosses the 180th meridian (west >
    east) is refused. No city on the plan needs one, but the message could say why.
    Fix: add `ok(not has_function_privilege('anon', ...))`, the same for `authenticated`, and an `is()` on
    Nairobi's box after the call.

## Checked and fine

- **Nairobi's output is unchanged.** `test_nairobi_output_unchanged` passes. I also ran main's own
  `python -m tonightly_ingest.cli osm --area nairobi --dry-run` on today's `origin/main` and compared it
  with `tests/fixtures/city/nairobi-osm-dry-run.expected.txt`: byte-for-byte identical.
- **The Mombasa dry run prints counts:** 5 OSM venues by category, 4 Overture places, matched 3 / new 1 /
  unsure 1, 1 + 1 outside the box, then "Dry run: nothing written." No config folder is created.
- **The empty discovery config loads with the real loader.** I rendered Mombasa's config and loaded it with
  `discovery.config.load_city`: 0 sources, `zero_spend = True`, default rules, `partnership_words = []`.
- **The overlap trigger.** Partial overlap, box inside, box around, shared edge (meridian), direct insert
  and a box moved onto another city are all refused (pgTAP). A same-slug rerun is not an error. The new
  trigger skips rows with no box, so main's other tests that insert boxless cities are not affected.
- **The place choice is deterministic** (`order by c.slug`, pgTAP case passes).
- **Running it twice:** registering again changes nothing (`created = false`, same id) and the config file
  is never overwritten. Loading places again moves `last_seen` and `fetched_at`, as the Nairobi steps
  already do by design.
- **Grants and row-level rules.** No table is added. Both functions are `security definer` with
  `search_path = ''`. Execute is revoked from `public`, `anon` and `authenticated`. `service_role` can call
  the register function and has schema usage on `private` (checked by calling it as `service_role`).
  `public.cities` keeps its existing read-only policy for `anon` and `authenticated`.
- **Data rules (repo rules 1 and 2):** OpenStreetMap and Overture saved extracts only; no network in the
  dry run (tested); no scraping; OSM's ODbL notice and Overture's source and licence fields are kept in
  the fixtures. Every fixture venue is named "Fixture ..." with example.com links and 000 phones, so
  there is no personal data. No spend: the new config has all money caps at 0 and `zero_spend = true`.

## Migration stamp

It must be renamed at merge. Main's newest is `20261207121200_pladm2_01_claim_audit_read.sql`, so the next
free stamp is `20261207121300`: `20261207121300_pex_25_city_pack.sql`. This is not just tidiness: the
current stamp is a duplicate (finding 1). Tested: main plus the renamed file resets cleanly and the pgTAP
file passes.

## Tests run

- `cd services/ingest && python -m pytest -q -p no:cacheprovider tests/test_city.py`: `32 passed in 0.70s`
- `ruff check --no-cache tonightly_ingest/city.py tests/test_city.py`: `All checks passed!`
- `pnpm db:start` (via `scripts/db-start.sh`), `pnpm exec supabase db reset` on the branch: applies cleanly.
- `pnpm exec supabase test db supabase/tests/pex_city_pack_test.sql` on the branch:
  `Files=1, Tests=15 ... Result: PASS`
- Main plus this migration (stamp unchanged): `supabase db reset` FAILS with a duplicate key in
  `schema_migrations` (finding 1).
- Main plus this migration renamed to `20261207121300`: reset passes; pgTAP `Files=1, Tests=15 ... Result: PASS`.
- My own edge-case SQL, made-up cities, all rolled back: findings 2, 4, 5, 6 and 10 above.
- No GitHub Actions run.

Tests: pass
Verdict: fix needed
