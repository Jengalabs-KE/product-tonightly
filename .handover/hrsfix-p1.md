# hrsfix-p1: plain OpenStreetMap hours, and "Not known" for unread days

Status: finished

Run: hrsfix-p1-a1. Model: Sonnet 5.6 (claude-sonnet-5-6). Effort: high. Branch: `oracle/hrsfix-p1-a1`. Not pushed.

## Founder said
(nothing)

## What changed
1. **OpenStreetMap reader** (`osm.parse_hours`, commit 38d16720e): times with no days ("08:00-22:00") now mean
   every day. Also two spans, past midnight, and "08:00-22:00; Su off". It is read only as the first rule: after a
   rule with days it would wipe that rule, so it is refused.
2. **Where the difference was lost:** in `venue_crawl/facts.py`. A day the site said was closed and a day we could
   not read both ended up as a missing key, and the screens show a missing key as "Closed".
3. **Fix, with no database change** (commits 5794dbfe1 and 44c91be94):
   - Venue websites now store all seven days: times, `[]` when the site says closed, `null` when not read.
   - A missing key still means closed, so OpenStreetMap, venue claims and fixtures behave as before.
   - Web and phone show `null` as "Not known". No "Open now" or "Closed now" for an unread day, and "Closed now"
     names no next opening past an unread day. Before 6am an unread day before also gives no open or closed line.
   - Web search-engine data leaves out opening hours for a week with an unread day.
   - The "fewer days never replace more" rule now counts days read (closed counts, `null` does not).
   - schema.org `opens` and `closes` both `00:00`, with no dates, is now read as closed.

## Choices to check
- A site that lists only Monday to Saturday now shows Sunday as "Not known", not "Closed".
- "Closed on Mondays" (the word before the day) is still not read, so that day shows "Not known".

## Still treats an unread day as not open (not in this part)
- Search, feeds and the "open now" filter (database functions), the plan engine and Tilly (`apps/api`,
  `services/agents`). Same as before this change. Telling "not known" from "closed" there needs a change to
  `ranking.week_ranges` (a database change) and to those readers.
- The venue's own hours editor (`apps/api` venue `weekOf`) shows an unread day as closed. If the venue saves or
  confirms the week, it is recorded as closed. Same as before.
- A phone build made before this change shows `null` as "Closed". Ship the app and web before the `venue_site`
  source is switched on (it is paused today).

## Tests
Run through the heavy gate.
- Ingest: `test_osm.py`, `test_hours.py`, `test_osm_load.py`: 42 passed, on a private database.
- Venue crawl: `test_facts.py`, `test_load.py`, `test_cli.py`, `test_db.py`: all passed, on the same database.
  It was built from the migrations, only made-up rows, rolled back, and dropped afterwards.
- Web: `lib.test.ts`, `place-checked.test.ts`: 29 passed. Phone: `words.test.ts`: 23 passed.
- Lint and typecheck for web and mobile: passed.
- New tests against the old source: ingest 2 failed, venue crawl 8 failed, web 1 failed, phone 1 failed.

## Not done
- Nothing was loaded into the shared or staging database. The 164 venues get their hours at the first fill
  (PF16), or with the `hours` command; the count is pf44's and was not re-counted.
- No screen walk on a phone or browser. `STATUS.md` not touched (not in this part's files).
