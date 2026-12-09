Check: 2
Fixed: 1
Still open: 0
Tests: pass
1. Round 2 major (organiser takedown crashed on Postgres: `job.py:173` ran SQL `payload like ?` on a `jsonb` column): fixed. `services/scrapers/meetup/src/scrape_meetup/job.py:171-184` no longer puts the payload in SQL. It reads `id, payload` of rows not taken down (the same query `Store.takedown` already runs) and matches in Python with `norm_url` and `_under_url`, then calls `store.takedown(url=...)` only when a stored visible item matches. Checked on a local Postgres 16 with a `jsonb` payload: the old SQL raises, the new code hides the right event with no error.

# Targeted check of pdmtp fix2 (after review round 2)

Reviewer: fresh session, opus, effort high. Read only the fix diff `5894f13..c40e4e3` and the code it calls.

## The four questions

1. **Does the new query run on Postgres?** Yes.
   - SQL: `select id, payload from discovery_items where visibility != 'taken_down'`. Both columns exist (`supabase/migrations/20261130101100_b08_12_b02_discovery.sql:30,42`). No placeholders, no operator on `jsonb`. `Store.takedown` already sends the same query.
   - Payload type: `discovery/db.py` registers a text loader for `json` and `jsonb`, so on Postgres the payload arrives as `str`, like on SQLite. The probe confirmed this: `pg_typeof = jsonb`, Python type `str`. The fix also accepts a `dict` (`isinstance(p, (str, bytes))`). That branch is not needed today but does no harm.
   - Null payload: the column is `not null`. A source purge leaves `payload = '{}'`. The probe included a `'{}'` row: no crash (`p.get(...)` returns None and `sources` defaults to `[]`).
   - A missing link field is fine: `.get` is used throughout, including `s.get("url")`, and falsy links are skipped.
   - A JSON `null` payload or a non-dict `sources` entry would crash. The column cannot hold SQL null, and `Store.takedown` reads payloads the same way (strictly: `s["url"]`), so this is no new exposure.
2. **Is a stored event of an opted-out organiser hidden, with no crash, on the first and later runs?** Yes. On the first run that drops the organiser's page, `_hide_blocked` finds the stored item by its link and takes it down. The takedown also adds the page URL to the opt-out list, so later runs drop the page at the fetcher and do nothing more. The probe's later run left the state unchanged and added no takedown record (2 → 2). The SQLite organiser test (`test_records.py::test_organiser_takedown_stops_new_events_and_hides_the_stored_one_when_read_again`) passes. A dry run still returns first: the probe and `test_dry_run_changes_nothing` show no change and no opt-out.
3. **Is the match right (events/12 against events/123)?** Yes. It uses `_under_url(link, target)`, which means equal or under the target on a `/` boundary, the same rule `Store.takedown(url=...)` uses. Probe: events/12 hidden, events/123 left pending. `test_event_12_does_not_hide_event_123` passes. Because both sides go through `norm_url`, a trailing slash and host letter case no longer matter.
4. **Does the test cover the change?** Yes.
   - I ran the new `tests/test_hide_blocked.py` against the pre-fix `job.py` (commit 5894f13, scratch worktree). Two tests fail there: `test_hide_blocked_sends_no_like_on_payload` (`assert not True`: the `like` on payload was sent) and `test_trailing_slash_difference_still_hides[...12-...12/]` (`'pending' == 'taken_down'`). All pass on the fix.
   - The owed Postgres test, `test_organiser_path_on_postgres_hides_stored_event_without_error`, looks sound on reading. It uses the same `connect_postgres` + `no_commit` + rollback pattern as `services/discovery/tests/conftest.py`, runs the job twice around an organiser takedown, and checks the Book Swap is taken down. It is weaker than the SQLite organiser test: on Postgres it does not check that the other event stays visible or that a third run is clean. It was **not run**: it needs the full Supabase migrations (PostGIS `geography`, the writer role), and this container has Postgres 16 without PostGIS. It is still owed to the server gate.

## Evidence

Requested tests, in `services/scrapers/meetup` on the code of `origin/oracle/pdmtp` (c40e4e3):

```
$ timeout 900 uv run pytest tests/test_hide_blocked.py tests/test_records.py tests/test_gate.py
.......s..................................                               [100%]
41 passed, 1 skipped in 4.59s

$ timeout 900 uv run pytest -rs -q tests/test_hide_blocked.py tests/test_records.py tests/test_gate.py
SKIPPED [1] tests/test_hide_blocked.py:106: set DISCOVERY_TEST_DATABASE_URL to run the organiser path on Postgres
```

New test file against the pre-fix `job.py` (5894f13):

```
FF.....s
FAILED tests/test_hide_blocked.py::test_hide_blocked_sends_no_like_on_payload
FAILED tests/test_hide_blocked.py::test_trailing_slash_difference_still_hides[...events/12-...events/12/]
```

Postgres probe: a throwaway Postgres 16 on a Unix socket only, stopped afterwards. The schema was minimal, holding only the tables and columns `_hide_blocked` and `Store.takedown(url=...)` touch, with `payload jsonb not null`. All data was made up. It called the real `discovery.db.connect_postgres(role=None)`, `Store(conn=...)` and `scrape_meetup.job._hide_blocked`:

```
1. column type: jsonb | payload arrives in Python as: str
2. old SQL (payload like ?) raises: UndefinedFunction operator does not exist: jsonb ~~ unknown
3. dry run: {'evt_12': 'pending', 'evt_123': 'pending', 'evt_empty': 'pending'} | opt-out urls: []
4. first run: {'evt_12': 'taken_down', 'evt_123': 'pending', 'evt_empty': 'pending'} | opt-out urls: ['meetup.com/nairobi-example-makers/events/12']
5. later run: {'evt_12': 'taken_down', 'evt_123': 'pending', 'evt_empty': 'pending'} | takedown records before/after: 2 2
```

Line 2 reproduces the round 2 major on Postgres. Lines 3 to 5 show the fix working there. This is not the owed migration-based test: it does not prove the full job run on the real schema.

`uv.lock` is unchanged. No request went to meetup.com or any other site.

## New from the fix (nit, not a blocker)

- `job.py:175-184`: the link list is built once, before the loop over blocked pages. If one run drops two pages that cover the same stored item, the item is hidden by the first takedown. The second page still "matches" the stale list, so `takedown` runs again. Examples: `.../events/12` and `.../events/12/`, or a group page and its event page. The second call hides nothing and only writes a second takedown record with `items_hidden = 0` (seen in the probe: 2 records). The opt-out entry is the same normalised URL, or the group URL, which is wanted anyway. Harmless.
