Status: finished
Model and effort I ran as: Sonnet 5.5, high
What I did: Ran the Mombasa dry run with data only (city pack, seed finder on 200 live venue sites, one Explore request for Sat 5 Dec). Nothing was published or enabled.
One check is RED: the brief's ingest test command fails on main (test runner fault, see "Tests"). The same 128 tests pass when the repo layout is mounted.
Files changed: .handover/pex62-build.md
Wiring files touched: none

## Results for Mombasa (4 Dec 2026)

| What | Count |
| --- | --- |
| Places | 6,103 from Overture (2026-11-18.0) and 441 from OpenStreetMap. Merged: 6,324 |
| Going-out places in the merged set | 1,585 (category not "other") |
| Things to do | **0**. No loader exists yet (see "What is left or risky") |
| Feeds found | **83** on 41 sites: 79 RSS, 3 Atom, 1 iCal. 39 of them are comment feeds |
| Event markup found | **0** schema.org event blocks, **0** event sitemaps |

Things-to-do candidates in open data (not things to do; they overlap and are not added up):
- 41 OpenStreetMap venues with a matching tag (14 attraction, 9 marketplace, 7 park, 4 cinema, 7 others). The city pull does not ask for sport or historic tags, so this is low.
- 369 Overture places in culture (138), wellness (135), getaways (71) and family (25). Many are not things to do.
- 151 Wikidata items with a map point in the box, of every type (settlements and power stations too). Sight-like types include 9 historic buildings, 4 cultural properties, 3 beaches, 2 forts, 2 parks.

## City pack dry run (pasted)

```
Shaped 441 named venues from OpenStreetMap 2026-12-04T10:19:04Z (mombasa)
  hospitality 162, food 150, drinks 42, culture 26, family 25, getaways 14, nightlife 10, wellness 7, events 5, business 0, other 0
Overture places in the box (mombasa)
  shaped             6,103
Match against overture-2026-11-18.0-mombasa.parquet (dry run)
  loaded               441
  matched              160
  new                  221
  unsure                60
Outside the box (not counted above)
  osm_outside            0
  overture_outside       0
Discovery config would be written to /out/would-be-config/mombasa.toml
Dry run: nothing written.
```

Overture by category: other 4,739, food 396, hospitality 396, culture 138, wellness 135, drinks 104, getaways 71, nightlife 65, events 34, family 25.
The `city load --dry-run` command ran with the container's network off. The two extracts were saved first (one Overture read, one Overpass request).

## Seed finder (200 sites, proposal mode)

Sites: 444 going-out places had a website. 28 social and 13 Google addresses were left out and 71 shared a host, leaving 332 hosts. I took 200 (events, nightlife, culture, drinks and food first).

```
Seed finder: 200 sites, 101 read, 99 skipped (0 social hosts refused, 2 Google hosts refused, 81 robots.txt unreadable).
Proposed: 83 feeds, 0 event blocks, 0 event sitemaps, 148 social handles (text only); 1 links to refused hosts dropped.
Proposal file: /seed/proposals.json (83 rows, all switched off). Nothing was enabled.
```

`enabled_sources` is empty. All 83 rows have `switch: off` and `approved: false`. 82 point to a path robots.txt allows, 1 to a path it disallows.

Why 99 were skipped (my reading of the proposal file):

| Cause | Sites |
| --- | --- |
| Host name does not resolve (checked just after the run). Dead websites | 57 |
| No answer to robots.txt, name resolves | 9 |
| robots.txt answered 403 | 7 |
| robots.txt answered 200 with a web page | 6 |
| robots.txt answered 522 or 421 | 2 |
| robots.txt really says no | 2 |
| Source stopped on a block (403 and the like) | 3 |
| Leads to Google (never fetched) | 2 |
| Page unreachable (404, 5xx, time-out) | 11 |

What the feeds are worth: little for events. Most are plain site news or comment feeds. One iCal feed (africanomadsartspace.com) is the clearest lead. Some proposals are not Mombasa venues at all (en.wikipedia.org, campdavid.com). I did not open any feed, by design.

## Explore request for Saturday (pasted)

This is **not** the live Explore. The database function and route are not built; only the rules in `packages/ranking/src/explore.ts` are. I fed those rules from a temporary script outside the repo with the Mombasa places. The score is a stand-in I made (Overture confidence, plus 0.2 if OpenStreetMap agrees, plus 0.2 if hours are known). The order says nothing about real ranking.

```
request: {"city":"mombasa","window":"day","date":"2026-12-05","kinds":["place","event","activity"],"limit":20}
window: Sat 5 Dec, 06:00 to 05:00 | day parts: morning, afternoon, sundowner, evening, late
candidates: 1585 (places only; events 0, things to do 0)
candidates with hours: 6
cards returned: 20 | left out: {"hours":1}
left out by half: day {"hours":1} | night {"hours":3}
mix rule breaks: 0
```

Sample: the first 10 cards. "Day" is 06:00 to 17:00, "night" is 17:00 to 05:00. A place with unknown hours is not removed, so it shows in both.

1. MNKafe. Food, cafe. Day and night. Saturday 09:00-23:00.
   Sources: Overture Maps 2026-11-18.0 id 54d6e38e-d6bc-41cd-b1a4-c7f595c91d06 (CDLA-Permissive-2.0; Overture Maps Foundation); https://www.openstreetmap.org/way/1212995454 (ODbL 1.0, © OpenStreetMap contributors)
2. Moonshine Beach Bar. Nightlife, lounge. Day and night. Saturday 11:00-02:00.
   Sources: Overture id ef801492-afde-4ae9-ae2f-3a4539e6313f (CDLA-Permissive-2.0); https://www.openstreetmap.org/way/1235483499 (ODbL 1.0)
3. Cafesserie Mombasa. Food, coffee shop. Day and night. Hours not known.
   Sources: Overture id b6af9578-5b77-4596-8f9e-2f560ee0c199 (CDLA-Permissive-2.0); https://www.openstreetmap.org/node/4426356089 (ODbL 1.0)
4. Nyali Golf and Country Club. Wellness, golf course. Day and night. Hours not known.
   Sources: Overture id ffb48709-d914-4f2a-9b70-d8b28718e138 (CDLA-Permissive-2.0); https://www.openstreetmap.org/way/98709722 (ODbL 1.0)
5. Severin Sea Lodge. Hotel. Day and night. Hours not known.
   Sources: Overture id 3ddda470-b4ae-423b-8964-0c60c31be08c (CDLA-Permissive-2.0); https://www.openstreetmap.org/way/409070087 (ODbL 1.0)
6. Mikaye Restaurant. Food, African. Day and night. Hours not known.
   Sources: Overture id 8d85a34f-36b8-4887-ad3f-6dd4fdb38706 (CDLA-Permissive-2.0); https://www.openstreetmap.org/node/1315247568 (ODbL 1.0)
7. Merry Villa Hotel and Apartments. Hotel. Day and night. Hours not known.
   Sources: Overture id 72a8cf82-62a3-4c49-8d71-ae1661c1c9b0 (CDLA-Permissive-2.0); https://www.openstreetmap.org/node/10100987763 (ODbL 1.0)
8. Nyali Cinemax. Culture, drive-in theatre. Day and night. Hours not known.
   Sources: Overture id 2a5ea978-2dff-40d0-9ce1-302d30339fff (CDLA-Permissive-2.0); https://www.openstreetmap.org/node/977639973 (ODbL 1.0)
9. Pawenzi Ventures Serviced Apartments - Room 1346598801. Lodging. Day and night. Hours not known.
   Sources: Overture id 76e1121d-38d8-4939-bc68-08c7208da36d (CDLA-Permissive-2.0); https://www.openstreetmap.org/node/6799470762 (ODbL 1.0)
10. Azul Margarita Hotel. Hotel. Day and night. Hours not known.
    Sources: Overture id 8cc331ff-b39b-42a0-aebd-ae8ee4e0e5be (CDLA-Permissive-2.0); https://www.openstreetmap.org/node/6799470781 (ODbL 1.0)

All Overture ids above are from release 2026-11-18.0 and credit "Overture Maps Foundation". All OpenStreetMap links credit "© OpenStreetMap contributors".

What a user would see: no events, and a Saturday list with hotels near the top and almost no opening hours. Mombasa is not ready to show.

## Nothing was published (before and after)

Shared local database on the server (`postgres`). Before at 13:08, after at 14:26 (Nairobi time). I wrote nothing to it.

| Count | Before | After |
| --- | --- | --- |
| places_live | 57890 | 57890 |
| places_all | 57890 | 57890 |
| events_live | 64 | 64 |
| events_all | 64 | 64 |
| sources_all | 11 | 11 |
| sources_enabled (not paused, not opted out) | 11 | 11 |
| cities_all | 1 | 1 |
| cities_launched | 1 | 1 |
| mombasa_city_rows | 0 | 0 |

- This database has no `activities` table (before and after), so there is no live things-to-do count. It is behind main's migrations.
- Repo source switches: `enabled = true` lines in `services/discovery/config/cities/nairobi.toml`: 0. The sha256 of that file and of the three `ops/sources` CSVs is the same before and after.
- Staging was not touched or read.

## Tests run and result

1. `bash services/ingest/bin/run.sh --pytest` (through the heavy gate): **FAIL, exit 2**.
```
tests/test_city.py:23: in <module>
    REPO = HERE.parents[2]
E   IndexError: 2
ERROR tests/test_city.py - IndexError: 2
1 error in 1.67s
```
Cause: `bin/run.sh` mounts only `services/ingest` into the container. `test_city.py` (from pex25) reads files from the repo root, which is not there. pytest stops at collection, so no test runs. This branch differs from `origin/main` only by this hand-over, so main has the same fault. I did not fix it (no code changes allowed).

2. Same image and suite, with `services/` and `supabase/migrations/` mounted read-only (through the heavy gate): **PASS**.
```
128 passed in 9.94s
```
Both runs pointed at my own throwaway database built from this branch's 62 migrations (`tonightly_pex62`, dropped afterwards), not the shared one.

3. City pack dry run and seed finder: both exit 0, counts pasted above.

## Self-check against the brief

| Done when | How I know |
| --- | --- |
| Counts of places, things to do, feeds and markup | In "Results for Mombasa": 6,324 merged, 0, 83, 0 |
| 10 Explore results for Saturday, each with sources | In "Explore request": 10 rows, each with a "Sources" line. From the rules only, with a stand-in score |
| Before and after counts are equal | Table above: every row matches |
| No code or config changed | `git status` clean before this file; `git diff --stat origin/main` lists only `.handover/pex62-build.md` |
| Nairobi's ingest suite still passes | **Not met with the brief's command** (red, runner fault). The 128 tests pass with the repo layout mounted |
| Status finished and committed | This file. Committed, not pushed (visible server session) |

## Known limits

- The Explore result is rules only, with a made-up score. No database scorer, areas, travel or personal data.
- Only 6 of 1,585 going-out places have usable opening hours.
- The Mombasa box is still a draft (`status = "draft"`); Nilay has not checked it on the map. Some websites are clearly for places elsewhere.
- Open-data websites are often wrong: dead names, a wiki, a mail host, directories and reseller pages.
- The seed finder reads one page per site, so feeds or markup on inner "events" pages are missed.
- The seed finder and the Overpass pull send the repo's own bot names, which include the product name. My Wikidata query used a generic name.
- The seed finder and city dry run were light and ran outside the heavy gate; both test runs went through it.
- Raw output (extracts, site list, proposal file, social handles) is in `/tmp/claude-1001/s/497491562078/scratchpad/` (`data/`, `seed/`). It is not committed and a reboot or cleanup can remove it.
- To run the seed finder I installed `tzdata` and `trafilatura==2.4.0` into that temporary folder (free, from PyPI).

## What is left or risky

1. **Fix the ingest test command** (`services/ingest/bin/run.sh` or `tests/test_city.py`). Mount the repo root read-only, or skip the repo-file tests when it is absent. `pnpm` test for `@tonightly/ingest` uses the same command.
2. **Things to do have no loader.** There is no `services/ingest/tonightly_ingest/activities.py` (`pex21`) or `wiki.py` (`pex23`).
3. **Explore has no database function or route.** Only `explore.ts` is in the tree; the migration `…_pex_04_explore.sql` named in doc 20 is not (`pex30`, `pex35`).
4. **Seed finder wording misleads** (`fetch.py`): a robots.txt that gets no answer is reported as "disallowed by robots.txt" and counted as unreadable. A dead domain should say so.
5. **Drop comment feeds** before any approval (`pex11`).
6. **A real Mombasa launch needs events and hours** from other sources; open map data alone gives neither.

## Founder said
nothing
