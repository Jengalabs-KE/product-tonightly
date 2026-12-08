Round: 2
Findings: 8
Blockers: 0
Majors: 2

Reviewed: `git diff 6c76bacc 4efe8daf` (the fix1 merge on oracle/pdmeta, 7 files), `.handover/pdmeta-build.md`,
`.handover/pdmeta-fix1.md`, and round 1's report (`.review/pdmeta-r1.md`). Findings 4 to 14 of round 1 are not
reported again; finding 5 below is close to round 1's 11 but covers the new functions.

## Round 1 majors

- **R1-1. A discovery purge did not stop the next Postgres run: fixed.**
  - `PgBuzzSink.stopped()` now reads `discovery_sources.opted_out` before the console's switches (ig_hashtag.py:624).
  - The database also refuses the write: `record_hashtag_buzz` needs a linked row that is not opted out (migration:38).
  - Attack: does any code path reset `opted_out` to false? No. `Store.ensure_sources` upserts without touching `opted_out` (store.py:185).
  - Test: `test_postgres_sink_stops_after_a_discovery_purge_even_when_public_sources_is_untouched` passes, and fails against the pre-fix source. The SQL "re-send after a purge" check reads correctly (not run, no database).
- **R1-2. `record_buzz` let the discovery role write any buzz row: fixed.**
  - The role's execute is revoked (migration:45).
  - PUBLIC was already revoked (b46_01:435).
  - The role is not a member of service_role. Only the reverse grant exists (b26_01:229), so it inherits nothing.
  - The wrapper rebuilds every row from six typed fields. It forces family instagram, channel hashtag, voice `*`, voices 0, no url, no flags and no ticket signal, and caps mentions.
  - Test: read the SQL checks in 1 and 3b. A forged link can still point the wrapper at another source: finding 5 (minor).
- **R1-3. A takedown for one venue or event was not honoured: partly fixed.**
  - The per-item delete, the retention delete and the state clean-up exist and work while the source runs.
  - Test: the 7 new local tests pass, and fail against the pre-fix source.
  - They do not run while the source is switched off, paused or without a token: finding 1 (major).
  - On Postgres, `discovery takedown --item` does not reach a place discovery did not create: finding 4.

## Findings

1. [major] services/discovery/src/discovery/adapters/ig_hashtag.py:250 The cleanup runs only when the source could make a call.
   - The cleanup is the per-item delete, the retention delete and the state clean-up (`_forget_items`, line 262).
   - It runs only after `gate()` passes: `enabled`, `app_verified`, not paused or opted out by staff, and a token and user id set.
   - So it never runs when the source is switched off (the README's own off switch), paused in the console, or left without a token. Instagram user tokens expire.
   - In those states, a venue's takedown or opt-out deletes nothing. Retention stops too, so every old row stays in `ranking.buzz_observations` and the warehouse for good.
   - On Postgres there is no other delete path. Hard rule 1 (takedown within 24 hours) fails in a normal state.
   - Probe: a scratch test ran an opted-out venue in three states: `enabled = false`, `app_verified = false` and no token. In all three, both of the venue's rows stayed.
   - Suggested fix: run `_forget_items` (it needs no token and makes no Meta call) before the switch and token checks, whenever the source has a ref and is not purged. Add one test for each state.
2. [major] packages/ranking/sql-tests/b25_001_rights_test.sql:22 The existing rights test will fail on the server.
   - `set_eq` lists exactly the ranking functions service_role may call.
   - The migration grants service_role four functions that are not on that list: `hashtag_buzz_targets` (from the build), and `record_hashtag_buzz`, `delete_hashtag_buzz` and `prune_hashtag_buzz` (from the fix).
   - So `b25_001` fails for certain on the server's database gate, which this part still owes. Round 1 missed it, and the fix added three more names.
   - Suggested fix: add the four names to the list with a "pdmeta" comment, or grant them to `tonightly_discovery` only.
3. [minor] packages/ranking/sql-tests/pdmeta_001_hashtag_buzz_test.sql:110 The test will start failing in mid-January 2027.
   - The rows from sections 3 and 3b carry fixed `observed_at` values (2026-12-08 and 2026-12-09, lines 62 and 91).
   - `prune_hashtag_buzz()` cuts at `now() - 36 days`. From about 14 Jan 2027 it also deletes those 3 rows, so `prune = 2` and the counts after it fail.
   - Suggested fix: build those timestamps from `now()`.
4. [minor] services/discovery/README.md:203 The README says the next daily run deletes a `discovery takedown` item's rows on the database. That is not always true.
   - The run finds blocked items only through `hashtag_buzz_targets` (live status and `buzz_optouts`) and the opt-out list by name.
   - `takedown --item` adds only url and Google place-id opt-outs. The place-id check never matches (round 1, 12).
   - The writer hides only the listings it created (writer.py:678). A place discovery only attached to, such as an Overture place, stays live, is still searched and keeps its rows.
   - Suggested fix: say that on the database the routes are `ranking.buzz_optouts`, removing the line, or `--venue` with the same name as the list line. Or have the takedown add the linked listing to `ranking.buzz_optouts`.
5. [minor] supabase/migrations/20261209113000_pdmeta_hashtag_buzz.sql:38 A forged link lets the new functions act on another source (a forged input).
   - The discovery role may insert and update `discovery_sources` (b26_01:235).
   - A row with `adapter = 'ig_hashtag'` and `source_ref` set to any `sources.id` makes `record_hashtag_buzz` write instagram/hashtag rows credited to that source.
   - The same row lets `delete_hashtag_buzz` and `prune_hashtag_buzz` (lines 60 and 80) delete that source's instagram/hashtag rows.
   - A second, not-opted-out link to a purged `source_ref` re-opens writes for it.
   - Suggested fix: accept a link only when `sources.key = discovery_sources.id`, and refuse a `source_ref` that any opted-out row links to.
6. [minor] services/discovery/src/discovery/adapters/ig_hashtag.py:316 A missing or broken hashtag list deletes the rows of every item.
   - If the list file is missing (wrong path after a deploy), `listed` is empty, so every item in state counts as off the list. All its rows and day totals are deleted, and the run still exits 0 as "skipped".
   - A single malformed line does the same to that item.
   - `recent_media` covers only 24 hours, so the lost days cannot be collected again.
   - Probe: a scratch test pointed `hashtags_file` at a missing file, and every row was gone.
   - Suggested fix: skip the off-list delete when the file is missing or has problems, and say so in the run's output.
7. [minor] services/discovery/src/discovery/adapters/ig_hashtag.py:316 Finding an item that left the list depends on the state file.
   - An item removed from the list after the state file was deleted (README step 2 allows it) is never deleted one by one. Only the 36-day retention removes it.
   - When `have_ref` is false, `_forget_items` drops the state entries without deleting the rows. After that, the item is never found as gone again.
   - Suggested fix: drop a state entry only after its delete ran, and keep the list of written item keys (no venue data) apart from the deletable state.
8. [low] services/discovery/src/discovery/adapters/ig_hashtag.py:600 In the local store, the deletes are not limited to this source.
   - `LocalBuzzSink.delete_items` deletes hashtag rows of any source.
   - The takedown at store.py:631 deletes every buzz row of the item, of any channel.
   - This is harmless today (only ig:hashtag writes there), but the test name says "only this source's".
   - Suggested fix: add `source_id = ?`.

## Answers to "Look for"

1. **Scope.** The fix does what the three majors need and nothing extra, apart from the gaps in findings 1, 4 and 7. Seven files changed, all inside the part. No `main` change.
2. **The definer functions.**
   - `record_hashtag_buzz`, `delete_hashtag_buzz` and `prune_hashtag_buzz` are all security definer, with `search_path = ''`.
   - Every name in them is schema-qualified.
   - Execute is revoked from public, anon and authenticated, and granted to `tonightly_discovery` and `service_role`.
   - Forged links: finding 5.
3. **`record_buzz` for the role (also through PUBLIC): gone.** See R1-2.
4. **Does the cleanup run when the source is stopped?**
   - Purged: yes. The trigger deletes the rows, and `_forget_state` clears the day totals.
   - Opted out by staff: the console purge deletes the rows (b46_01).
   - Switched off, paused or no token: no (finding 1).
   - State file unreadable: skipped, and the run stops with exit 1, so a person looks.
   - The 24-hour rule: met for `buzz_optouts`, list removal and `--venue` only while the source runs daily. The label itself goes at once.
5. **Retention.** `keep = 7 × baseline_weeks + window_days + 1 = 36`. `refresh_buzz` reads `observed_at >= as_of - (7 × weeks + win)`, which is 35 days (b46_01:224 and 240). Both use the same defaults and `greatest(..., 1)`, so they match. The local sink hardcodes 36 and cuts by `day` (the offline store only; already in the hand-over's known limits).
6. **The 30-tag limit.** A per-item delete frees no slot: `_forget_items` never touches `used`. `test_a_delete_frees_no_hashtag_slot` passes, and it also passes without the fix, as a guard should.
7. **SQL test, read but not run.**
   - Column lists, unique keys, check constraints and the expected counts (2, 2, 1, 2, 0) all match the migration and the data inserted.
   - The inserts in 3c do not clash with earlier rows.
   - This is the first test in the repo to call pgTAP while `set local role` is active. That needs pgTAP's temp tables to be granted to PUBLIC, which pgTAP does. Confirm it on the server.
   - The date problem is finding 3. The rights-test failure is finding 2.
8. **Rules.** No secrets, no personal data (made-up ids only), no hard-coded paths, no AI vendor name in the diff, counts only.

## Tests

- **Targeted tests:** `timeout 900 uv run pytest tests/test_ig_hashtag.py tests/test_cli.py tests/test_store_freshness_takedown.py tests/test_writer.py tests/test_schedule.py tests/test_adapters.py` on the branch as it is gave `73 passed, 31 skipped, 1320 warnings in 2.58s`.
- **Without the fix:** with `ig_hashtag.py` and `store.py` put back to 6c76bacc, 9 of the 10 new tests fail. The slot guard passes either way, as expected.
- **Probes:** two scratch probes (not committed) showed findings 1 and 6.
- **Not run (no database here):**
  - `packages/ranking/sql-tests/pdmeta_001_hashtag_buzz_test.sql`
  - `packages/ranking/sql-tests/b25_001_rights_test.sql` (it will fail: finding 2)
  - the 31 Postgres-marked tests that were skipped

Tests: pass
Verdict: fix needed
