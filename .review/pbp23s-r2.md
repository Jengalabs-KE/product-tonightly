Round: 2
Findings: 5
Blockers: 0
Majors: 0
1. [minor] services/ingest/tonightly_ingest/refresh.py:465-472 (with 203-212) A refused `--accept-drift` writes its own `drift` record with the new count, so the same `--accept-drift` command run a second time accepts that count. Attack: drift record of 900 checked, the next pull is 400, `--accept-drift --source osm` is refused (right), the same command again is accepted and sends 600 places to a person. The person did see a STOPPED line naming 400, so it is not silent, but that record came from an accept attempt, not a plain run. Suggested fix: write a refused accept with a status or flag that `last_drift` skips (for example `status = "drift"` plus `note` starting "accept refused", or a new field), or say plainly in the refusal "running this again accepts N places".
2. [minor] services/ingest/tonightly_ingest/cli.py:85-95 (with osm.py:152-166) A failed refresh pull leaves the partial reply at `DATA_DIR/osm-<area>.json`. That is the same file the `osm` command takes as its cache, and `cmd_osm` reads it with `read_elements`, so the partial is shaped and loaded with no warning. Attack: the remark fixture copied to that path, `osm --area nairobi --dry-run` says "Using cached extract", "Shaped 1 named venues", exit 0. It only loads, with no mark, snapshot or delete, so not major. `city.py:248,315` also read saved files with `read_elements`. Suggested fix: `cmd_osm` uses `read_complete_elements`, or `fetch_overpass` saves a reply with a `remark` under another name (e.g. `.partial.json`) so it is never a cache.
3. [minor] services/ingest/tonightly_ingest/refresh.py:303-309 The new `ALREADY_WAITING` sees only this command's own marks (`evidence.kind = 'may_have_closed'`, `match_id`). An open closure item from another writer (discovery, a user report) for the same place is not seen, so the place gets a second item. Publishing both writes two `closure_permanent` rows to the append-only `venue_changes`. Suggested fix: match any open `venue_change` candidate with `fields->>'type' = 'closure_permanent'` on `(fields->>'place_id')::uuid` (and on `match_id`).
4. [low] services/ingest/tonightly_ingest/refresh.py:353 The mark's `fields` have no `city_id`, so `admin_publish_candidate` (b21_01:348) files the `venue_changes` row under Nairobi whatever the place's city is. Only Nairobi is in `AREAS` today. Suggested fix: add the place's `city_id` to `fields` (select it in `FIND_VANISHED_PLACES`).
5. [low] apps/admin/src/components/QueueBench.tsx:296-302 Because the mark sets `match_id`, the console also shows the item as "Possible duplicate (?)" of the same place, with merge filled in; merge then fails with "only places and events can be merged". Not harmful. Suggested fix: hide the duplicate line for `venue_change` items (outside this part's files, so its own row).
Tests: pass
Verdict: minors only

DB tests not run (tests/test_refresh_db.py): this session has no database. All 7 tests skipped (DATABASE_URL not set). A skip is not a pass. M2's database behaviour is checked by reading only and needs the batched server database gate.

## Round 1 majors

| Finding | Fixed? | Proof |
|---|---|---|
| M1: partial Overpass reply taken as full | Fixed | `pull_osm` now reads with `osm.read_complete_elements` (refresh.py:248). It raises `PartialExtract` on a truthy `remark` or a missing or empty `osm3s.timestamp_osm_base` (osm.py:180-188). The raise happens inside `pull()`, inside the `try` in `_run_one` (refresh.py:450-451), before diff, apply, mark or `save_snapshot`, so the run ends `error`, exit 3, and nothing is loaded, marked or snapshotted. Tests: `test_a_partial_overpass_reply_is_a_failed_pull_and_nothing_is_stored` (both shapes), `test_a_partial_reply_does_not_replace_a_good_baseline`, `test_a_partial_reply_through_the_command_exits_three` all pass. My attacks: remark `" "` refused; `osm3s` as a string refused (AttributeError, caught, `error`); empty timestamp refused; a cut body refused (JSONDecodeError). An empty-string remark is read as complete, which Overpass does not send. Left open: the `osm` command's cache (finding 2). |
| M2: mark in a shape a person cannot act on | Fixed (by reading; DB tests not run) | The mark is `kind = 'venue_change'` (refresh.py:313), fields `{place_id, type: 'closure_permanent', name}` (353), `evidence.text` set (347), `match_id` the place (355). Checked against the migrations: `candidates.kind` allows `venue_change` and `decision` allows `queued` (b08_08:25,34). Reason `closure` is in the `verification_queue.reason_codes` list (b08_08:43). `venue_changes.type` allows `closure_permanent` (b08_04:97-98). Publish goes `admin_queue_decide`, then `admin_publish_candidate`, then the `venue_change` branch (b21_01:415-434). That branch needs `place_id` and `type` (present), inserts one `venue_changes` row and calls `admin_write_place_values(place, {status: closed_permanently})`. The `staff` source is seeded (b08_03:36), the `ours` licence beats open data in `recompute_place_fields` (b08_09), and `status` is in `place_field_columns`, so `places.status` becomes `closed_permanently` and no place row is inserted. Reject only sets `candidates.decision = 'rejected'` (b21_01:551-552), so the place is untouched. Edit-and-publish may change only `type`, `effective_date` or `opens_on` (b21_01:416), so there is no second-place path. Console: `data.ts:174-175` loads the place from `fields.place_id`, `QueueBench.tsx:51-56` shows `evidence.text` and the title "Closed for good: <place>". The DB test set-up copies `services/vendor-import/tests/conftest.py:111-125` (auth.users, public.users with `first_name`, `city_id`, `status` defaulting to `active`, `staff_roles` curator), which fits `admin_begin` (b21_01:32-35). Column names in the tests match the migrations. Old `kind = 'place'` marks: `refresh.py` is not on `main`, so none exist outside test databases; the new waiting check ignores them. |
| M3: `--accept-drift` lets every source past, for any count | Fixed | Refused without exactly one `--source`, both in `cmd_refresh` (cli.py:156-158, exit 2, before any database or pull) and in `run_due` (refresh.py:405-406). The accepted count must be within 5% of the last `drift` record for that source and area since the last good run (refresh.py:203-212, 460-472). My attacks: boundary 945 and 855 accepted, 946 and 854 refused; drift on nairobi then accept on another area refused; drift on Overture then accept on OSM refused; drift, then a good run, then accept refused; drift, then an error run, then accept of the same count accepted (as the fix hand-over says). Left open: a refused accept becomes the next drift record (finding 1). |

## What else I checked

- Counts, run record, exit codes and due dates: unchanged except the new refusal path. It writes a `drift` record with the same facts and exit 1. A command-line refusal exits 2, like the other usage errors in cli.py. Due dates still come from `last_good`, which counts `accepted` runs.
- Rules: the new fixture names a made-up venue ("Fixture Rooftop Bar"); the test curator is made up (`pbp23s-curator@example.test`). No secrets. The fix diff touches only `services/ingest/` and `.handover/`; nothing on `main`.

## Test output (pasted)

```
$ timeout 900 python3 -m pytest tests/test_refresh.py tests/test_refresh_db.py tests/test_osm_cli.py tests/test_osm.py -q -rs
.................................................................sssssss [ 91%]
.......                                                                  [100%]
SKIPPED [1] tests/test_refresh_db.py:53: DATABASE_URL not set (start the local database with pnpm db:start)
SKIPPED [1] tests/test_refresh_db.py:69: DATABASE_URL not set ...
SKIPPED [1] tests/test_refresh_db.py:85: DATABASE_URL not set ...
SKIPPED [1] tests/test_refresh_db.py:127: DATABASE_URL not set ...
SKIPPED [1] tests/test_refresh_db.py:140: DATABASE_URL not set ...
SKIPPED [1] tests/test_refresh_db.py:158: DATABASE_URL not set ...
SKIPPED [1] tests/test_refresh_db.py:172: DATABASE_URL not set ...
72 passed, 7 skipped in 0.54s

$ timeout 900 ruff check tonightly_ingest/refresh.py tonightly_ingest/osm.py tonightly_ingest/cli.py tests/test_refresh.py tests/test_refresh_db.py
All checks passed!
```

Attack run (a throwaway script outside the repo, fake sources and a fake database):

```
M3-a accept 400 after a 900 drift record: state=drift exit=1 applied=[] marked=[]
M3-b same command again (400): state=accepted exit=0 applied=['osm'] marked=[('osm', 600)]
   records: [('ok', 1000), ('drift', 900), ('drift', 400), ('accepted', 400)]
M3-c drift 900, then error, then accept 900: state=accepted exit=0
M3-d drift 900, good run 1000, accept 900: state=drift exit=1
M3-e drift on nairobi, accept on mombasa: state=drift exit=1
M3-f drift on overture, accept on osm: state=drift exit=1 applied=[] marked=[]
M3-g boundary 945: accepted / 946: drift / 855: accepted / 854: drift
M1 remark empty string: read as complete
M1 remark whitespace: refused (PartialExtract)
M1 osm3s a string: refused (AttributeError)
M1 timestamp empty: refused (PartialExtract)
M1 cut body: refused (JSONDecodeError)
M1 cached partial through the osm command: "Using cached extract", "Shaped 1 named venues", exit 0
```
