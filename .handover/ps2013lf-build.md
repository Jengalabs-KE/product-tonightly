Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high

**Do not land this branch yet.** The two target tests pass, but `main` (81b66480) now includes pt41, and landing ps2013 on it breaks album photo takedowns. The brief said report, do not fix. See "What is left or risky", item 1.

What I did: fixed the one failing M3 case (it queued a candidate matched to a removed place, which the new G9 rule drops on purpose).
Fixed a narrow crash in the API's submission queue when a takedown lands while it picks a match. The trigger and migration are unchanged.
Compared pt41's takedown function with ps2013's (below).

Cause: `private.ps2013_keep_candidate_out()` returns null for a candidate matched to a removed place or event, so `insert ... returning id` gives 0 rows. The failing case is the one in `describe("review round 2")`. The drill test already passed on the merge before any change.

Files changed:
- apps/admin/test/db/review-fixes.test.ts (M3: a matched insert stores nothing; an unmatched one cannot be merged into the removed place (`conflict`), nothing reaches the place, the candidate stays queued)
- apps/api/src/modules/submissions/queue.ts (the match is read `for share`)
- apps/api/test/submissions/removed-match.test.ts (new, 3 cases)
- .handover/ps2013lf-build.md

Wiring files touched: apps/api/src/modules/submissions/queue.ts

Tests run and result (scratch merge with origin/main 81b66480, own database ps2013lf_test, all heavy runs through the gate):
- Before the fix, `npx vitest run --project db test/db/review-fixes.test.ts` (apps/admin): FAIL, `Tests  1 failed | 33 passed (34)`, `Error: expected one row, got 0: insert into public.candidates ...`
- Before the queue fix, `npx vitest run test/submissions/removed-match.test.ts` (apps/api): FAIL, `Tests  2 failed | 1 passed (3)`; one was `TypeError: Cannot read properties of undefined (reading 'id')` at queue.ts:152, the other left a candidate matched to the removed place
- After, review-fixes.test.ts: PASS, `Test Files  1 passed (1)`, `Tests  34 passed (34)`
- After, drill `psql ... -f ps2013_takedown_drill_test.sql`: PASS, plan `1..175`, 172 `ok`, 3 `not ok` (168 to 170), all marked `# TODO ps209 S11`
- After, `npx vitest run test/submissions` (apps/api): PASS, `Test Files  2 passed (2)`, `Tests  19 passed (19)`
- `pnpm turbo run lint typecheck --filter=@tonightly/api --filter=@tonightly/admin`: PASS, `Tasks:    7 successful, 7 total`

Self-check against the brief:
- Every case in review-fixes.test.ts passes on the merge: yes, 34 of 34.
- Drill passes, removed listings keep no candidate new or newly matched: yes, checks 32, 93 and 123 are `ok`; no `not ok` without `# TODO`.
- Merging into a removed place is still refused with `conflict`: yes, asserted in the M3 case.
- No API writer crashes when its matched candidate is dropped: queue.ts is the only API insert with a match. It normally picks live places only, but a takedown between the read and the insert did crash it. Now the row lock prevents that; the new test covers both orderings. The two inserts in ask/catalog.ts set no match.
- Cause and pt41 clash named, hand-over committed: yes.

Known limits:
- A submission now waits for a takedown of the same-named place that is still being saved (one short transaction).
- The race tests watch `pg_stat_activity` for the lock wait, and one wraps the transaction to start the takedown at the exact moment.
- No full suite and no CI.
- My database `ps2013lf_test`, the scratch folder and branch, and the copied test files are removed.

What is left or risky:

1. **Blocks landing: pt41 clash.** pt41 is no longer "not yet landed": it is on `main` ("Land pt41lf"). Its migration 20261208140100 redefines `private.admin_takedown_act` to handle `plan_album_photos`. ps2013's 20261209120000 sorts later and replaces it with a pex_01 copy. In the merged database I checked: `admin_takedown_act` does not mention `plan_album_photos`, while pt41's `admin_takedown_targets` still accepts it. By reading the code, any action (hide, remove, correct, reject, escalate) on a request that targets an album photo raises `a target must be a place, an event or a thing to do`. `apps/api/test/contract/album.test.ts` (about lines 247 and 259) calls this function, so it should fail (read, not run: outside this part's test list). The clean git merge does not show any of this.
   Exact need, in `supabase/migrations/20261209120000_ps2013_01_takedown_gaps.sql`:
   - Rebuild `admin_takedown_act` from pt41's definition and keep ps2013's additions (`items_left`: the variable, `new_state := 'hidden'` on remove, the audit detail and the answer).
   - So: allow `plan_album_photos` in the target check (and pt41's error text); on hide set `held_at`; on remove call `private.album_photo_remove`; on reject or correct include it in both `continue when` filters and clear `held_at`.
   - In `admin_takedown_item`, the `pending` check must also count an album photo target with `removed_at is null`. Without that, a request naming a photo and an item closes as removed while the photo is still up.
   - Then run album.test.ts, pt41_plan_album_test.sql, the drill and review-fixes.test.ts.
   ps2013 redefines no other function that pt41 or the other new `main` migrations changed (checked by name: discovery_append_only, take_takedown, buzz_item_takedown, admin_takedown_item).

2. Other writers with a matched candidate (not changed; read, not run). Each skips removed places when it reads, so only a takedown during a run can hit them:
   - `services/ingest/tonightly_ingest/osm.py` (about line 568), `refresh.py` (about line 390) and also `wikidata.py` (about line 559, not named in the brief): `cur.fetchone()[0]` on no row, so the run would stop with an error.
   - `services/vendor-import/tonightly_vendor/importer.py` `_queue` (about line 581): the same on insert; its update path just changes nothing.
   - `services/discovery/src/discovery/writer.py` (about line 989): `cand[0]` on no row, caught per row and logged as an error; the run goes on.

3. The migration does not clean up listings removed before it runs. Candidates already matched to them stay, and the new trigger would silently drop any later update to them (a queue decision, or a purge emptying their fields). Read, not run.

## Founder said
nothing
