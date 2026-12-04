Status: blocked
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: Brought the branch up to origin/main (599bc093), checked the Needs files, read the table, the loader and the spec. Found that the first "Done when" line cannot be met as written. No code written.
Files changed: .handover/pex21-build.md
Wiring files touched: none
Tests run and result: none run (no code changed)
Self-check against the brief:
- "At least 12 kinds, each with the credit": cannot be true (see Blocked on).
- "A second run changes nothing": not built.
- "Each tag maps to one kind and to its day parts": not built.
- "Matched to a place, kept with none otherwise": not built.
- "Lint and tests pass": not run.
- "Status: finished and pushed": no. Status is blocked; committed, not pushed (server session).
Known limits: nothing was downloaded, so the reach of the real Nairobi extract is worked out from the download query, not counted from data.
What is left or risky: the whole build. Notes for it are below.

## Blocked on (only if blocked)

**The brief asks for at least 12 kinds. The table allows 10.**
- `supabase/migrations/20261207121100_pex_01_activities.sql:27-31` lists ten kinds in `activities.kinds`.
- Lines 117-128: a trigger refuses any other kind.
- `supabase/tests/pex_activities_test.sql:78` checks that there are ten. `docs/product/20-explore-and-things-to-do.md`, "The ten kinds", says the same.
- Adding kinds needs a migration, which is off limits here.
- The same "12 kinds" line is in the build plan row 131.21.

**The existing download reaches about 8 of the 10.**
- `services/ingest/tonightly_ingest/osm.py:139-149` asks only for the values in `osm.TAGS` (amenity, leisure, tourism).
- It does not ask for `sport=*` or `tourism=viewpoint`, so there is no clear tag for "Views and sundowners" or "Classes and making".
- `osm.py` is off limits, and the brief says this part does not change the loader's behaviour.

## Questions (a short answer unblocks the build)

1. **What should "12 kinds" mean?**
   - (a, recommended) At least 12 different map tags (museum, cinema, park and so on), covering at least 8 of the ten kinds.
   - (b) At least 8 of the ten kinds, with no count of tags.
   - (c) Really 12 stored kinds: a separate part adds two kinds by migration and changes the spec.
2. **May `activities.py` send its own map query** for `sport=*`, viewpoints and class venues? It would be one more cached request to the same free service.
   - (a, recommended) Yes. `osm.py` stays unchanged.
   - (b) No. Those kinds come from our own list (`pex22`).
3. **Are loaded rows shown or hidden?** The spec says an open-data row with no hours and no day parts stays hidden. The brief gives every tag day parts, so no row would lack them.
   - (a, recommended) Mapped hours that we can read: live. No hours: day parts from the type, but hidden until a person or a source confirms.
   - (b) All live.
4. **What is the title?** The spec says "our own words, never copied".
   - (a, recommended) The mapped name, which is a fact ("Nairobi National Museum").
   - (b) A phrase we compose ("Visit <name>").

## Notes for the next attempt (checked in the code, no answer needed)

- The Needs file `20261206120000_pex_01_activities.sql` is on main as `20261207121100_pex_01_activities.sql`. Same table. `pex22`'s brief names the old file too.
- **Takedown risk.** Removing a thing to do deletes its source links (`admin_remove_activity`), so a loader that finds rows by map link would load it again. Set the row's id from the map ID (a fixed UUID made from `osm:node/123`). The removed row keeps its id, so a rerun finds it and leaves it alone. Test this.
- `activities.area_id` is required and comes from the area outlines. A point outside every outline cannot be stored: skip it and count it.
- The database hides a thing to do with no source link, so every row needs an `activity_sources` row (source `osm`, the openstreetmap.org link) and its `activity_field_values`.
- Place match: places loaded by the OSM step already carry the map ID (`place_external_ids`, system `osm`).
- A paused or opted-out `osm` source must stop the run, as `osm.load_osm` does.

## Founder said
nothing
