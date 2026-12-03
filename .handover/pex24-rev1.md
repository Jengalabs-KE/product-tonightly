# pex24 review, round 1: hand-over

Status: finished

Model: fable. Effort: high.

Reviewed: `git diff 761daea1...origin/oracle/pex24` (build collected at 7cd69414). Report: `.review/pex24-r1.md`.
I reported only. I changed no build file.

## Result

- Verdict: fix needed. 8 findings: 0 blockers, 1 major, 3 minors, 4 lows.
- Tests: pass, on the server's real stack (Postgres 17.12 Supabase image, Python 3.12 container). The builder could not run these two routes; they now have run.
- The build does what the goal says. Day parts come out right for every spec case I tried. No bad `hours` value broke a write. Rights and row rules are as they should be.

## The one major

A city or country row that names only some day parts wipes the others, and the settings check accepts it
(migration :103 and :125). `{"day_parts": {"sundowner": {...}}}` on `city:nairobi` leaves every place and event in
Nairobi with sundowner or nothing after the next refresh. `{"day_parts": {}}` leaves them with nothing.
I checked both on the database.

Severity is my call. I set it major because the build promises that a bad setting is refused, and the most
likely mistake (overriding one part for one city) gets through with a city-wide wrong result. The fix is small:
refuse a `day_parts` object that lacks any of the five names, or merge it one level deeper.

## Was round 1 earned

Yes, with two notes.

- Definition of done with a test per edge case: there. Three gaps (finding 4): country scope, city change, a malformed `hours` written to a row.
- Test and lint output in the build hand-over: the result lines are pasted, not the full output. Enough to check against.
- What the missing container and Docker runs left unproven: Postgres 17 and Python 3.12. Both now pass here.
- One number in the build hand-over does not hold on the server: "a full refresh took 3.5 seconds on 12,000 places". Here the same statement took 80 seconds for 20,000 places with hours and 5,000 events (finding 2).
- Self-check and known limits: there, and honest.

## Tests I ran (count lines)

All on a throwaway database, `tonightly_pex24r1`, built by `apps/api/scripts/test-db.sh` on the shared Supabase container, and dropped at the end.

- All migrations in order: `Built tonightly_pex24r1 from 49 migrations.`
- `bash services/ingest/bin/run.sh --lint` (the repo's container route): `All checks passed!`
- `bash services/ingest/bin/run.sh --pytest tests/test_hours.py` with the database: `19 passed in 1.81s` (none skipped)
- `supabase test db` on `pex_dayparts_test.sql` and `001_coverage_test.sql`: `Files=2, Tests=1554` and `Result: PASS`
- Not run: the repo-wide suites, `pnpm turbo`, GitHub Actions (rule 11).

## Probes I ran by hand (same throwaway database)

- 37 malformed or odd `hours` values inserted into `places`: no error; unreadable ones give empty day parts.
- `country:KE` row: read, and wins over global. Change of `city_id`: day parts follow.
- Events: end at `infinity` gives all five; exactly 24 hours gives all five; autumn and spring clock changes in London come out right; an unknown zone with no city gives an empty list. Start at `infinity`: error (finding 3).
- Removed place: removal empties its day parts; a later write cannot bring hours or day parts back.
- Rights: `anon` reads the two columns; `anon` and `authenticated` cannot call the functions or write. All 13 functions have an empty `search_path`; only the three trigger functions run as owner, and nobody may call them.
- Trigger order on `places` before update: `places_b27_keep_vendor_off`, `places_keep_removed`, `places_touch`, `places_zz_day_parts`. As the build says.
- Backfill side effects, measured: one history row per changed place and event, `updated_at` moved on each, each queued for search re-indexing. As the build's known limits say.

## Not findings, but worth knowing

- A place that opens at 04:00 or earlier for the morning (a bakery, 04:00 to 10:00) is listed as late on the day before. This follows the spec's rule ("00:00 to 05:00 counts as late of the day before"). A product choice, not a build fault.
- Outside this part: staff approval of a discovery or vendor place copies the candidate's hours as they are (`supabase/migrations/20261202170000_b21_01_admin_actions.sql:372`). Discovery sends a list of strings such as "Mon 9 AM to 5 PM". No reader understands that shape (search, the API and day parts all treat it as unknown hours), so those places get no day parts and stay out of Explore. The vendor bulk-fill will hit this. It needs its own fix in the approval or discovery path.
- The `hours` command will find nothing to do on today's data: the shared database has 57,890 places, none with hours and none joined to a map record. The OSM loader already writes hours it can parse. The command matters only after a pause and un-pause of the OSM source, or if the parser improves.
- A nightlife place with no subcategory gets morning from all-day hours. The type rules match on subcategory only. This is the build's stated choice.

## Founder said

Nothing. Nilay typed nothing in this session.
(Six automatic "say what you are doing" nudges arrived from the app while I worked. They are not Nilay's words. I answered each with one line and went on.)
