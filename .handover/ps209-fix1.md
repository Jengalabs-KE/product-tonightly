Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the seven majors of review round 1 (.review/ps209-r1.md), one commit each (5 and 6 share one), each with a test.
The dry run now decides and counts without writing; the database enforces the founder, social, self/paid and takedown rules.
No minors or low items were touched.

Files changed:
- services/own-import: formats/base.py, own_places_v1.py, own_events_v1.py, model.py, store.py, importer.py, pgstore.py, ops.py, cli.py; tests/conftest.py, test_formats.py, test_import.py, test_db.py, test_ops.py (new)
- supabase/migrations: 20261209100001_ps209_02_own_sources.sql, 20261209100004_ps209_05_own_trends_google.sql, 20261209100005_ps209_06_own_takedown.sql (edited in place)
- supabase/tests/ps209_own_import_test.sql

Wiring files touched: none

Tests run and result:
- `ruff check .` in services/own-import: pass ("All checks passed!")
- `ruff format --check .`: pass ("25 files already formatted")
- `python3 -m pytest -m "not db"`: pass ("40 passed, 3 deselected in 0.16s")
- Admin files not changed, so no pnpm run.

Database tests owed (server gate; nothing here ran against Postgres, the migrations were written from reading the tables):
- pgTAP `supabase/tests/ps209_own_import_test.sql`, new cases: 20 `own_on_refuses_non_founder_actor` (made-up UUID, curator, ops member: 55000, no decision row; decided_by must be a real user; founder can); 50 `social_source_trends_only`; 53 `own_trend_row_earns_talked_about` (is_self and is_paid refused, net row kept); 56 `own_event_scrub_after_purge_and_takedown` (own-only published event, waiting event, shared event, place with candidate and queue row, history guard stays narrow).
- `pytest -m db` `tests/test_db.py::test_dry_run_on_paused_source_finishes_with_counts_and_writes_nothing`.
- The existing admin `test:db` (the admin source-update path now meets the stricter trigger).

Self-check against the brief:
- Dry run on a paused source finishes with counts, writes only its log: `DryTx` (store.py) wraps the transaction in a dry run, so no write is attempted. The in-memory store now refuses any write to a paused source (like B08's triggers) and the existing paused test asserts counts and no state change. DB case owed.
- Places record with `instagram` stores nothing: dropped from ALLOWED, the model, facts()/columns(), the places insert and opt-out text; test `test_places_plugin_never_reads_instagram`.
- 17 mentions, 2 self, 3 paid stores 12 and min(voices, 12), one row; all-self row skipped and counted: `buzz_rows` in importer.py; tests `test_own_trend_row_earns_talked_about`, `test_own_trend_all_self_row_skipped_and_voices_capped` (also skips channel own_post). pgTAP 53 owed.
- Database refuses own trend row with is_self or is_paid: `ranking.buzz_own_rows` (migration 05). pgTAP owed.
- address, locality, category_raw (places and events), name, title, venue_name scrubbed before cutting; every URL loses query and fragment, social profiles still dropped: `free_text`, `strip_url` in base.py; tests `test_event_title_scrubbed`, `test_free_text_fields_scrubbed`, `test_urls_lose_query_strings`, `test_website_drops_social_profiles`.
- Any UUID, curator or ops cannot switch on or change a market; founder can; decided_by references users: `private.ps209_is_founder` (active founder in staff_roles) used in `sources_own_decision`; `decided_by uuid not null references public.users (id)`. pgTAP owed. The 'off' decision row is written only when the actor is a real user. The drill and `ops` pass the founder's id (`--by`, checked by `_founder`); the admin door `admin_source_update` already sets the actor through `admin_begin` and is founder-only for these changes.
- Social platform with places, reviews or events refused by table and `source add`: check `own_sources_social_trends_only` and `ops.add`; Python test `test_social_source_trends_only`; pgTAP 50 owed.
- Takedown: own-only event or place leaves no own text in events (title, venue_text), discovery items (title, venue, location, payload), discovery history, re-checks, candidates, verification queue, events and places history; a waiting event can be taken down (`private.own_event_item_takedown`, CLI `takedown item --event-item`); an event another source lists keeps its text. pgTAP 56 owed.

Known limits:
- The real events column is `venue_text` (the brief and review said `venue_name`); `venue_location` is left as is.
- The dry run does not reproduce "already waiting" dedupe in the queue or event upserts, so its counts say "queued" or "published" for those where a real run might say "updated" or "already waiting".
- Takedown deletes `events_history` and `places_history` for the touched event or place, including other sources' older versions (the same trade-off B08's purge and B27's scrub make). For a place a better source also lists, `discovery_history` and the shared item are untouched.
- B02's guard `private.discovery_append_only()` is replaced (create or replace, in the ps209 migration 06): a delete of `discovery_history` is also allowed when `tonightly.own_takedown_items` names the item and the item is already `taken_down` with reason "own data taken down". A service connection can set that setting, but only items already emptied by a takedown qualify.
- Held new-place candidates that have no place yet cannot be taken down by place ID (no place row to name).
- `psycopg` was installed here only to run `test_ops.py`; it is not in requirements-dev.txt changes.

What is left or risky:
- The admin console's `own.takedown` takes a uuid, so it cannot name a waiting event (a text item ID). Change needed in `apps/admin/src/contract/admin.ts` and `apps/admin/src/server/data.ts` (I did not touch them): a new action that calls `private.own_event_item_takedown(p_source, p_item text, p_request)`, and a function `admin_own_event_item_takedown(p_actor, p_source, p_item, p_request, p_reason)` in a ps209 migration next to `admin_own_takedown`. The CLI path works now.
- All SQL is unrun; expect a syntax or constraint fix at the server gate (watch: `discovery_items` constraints from B26, the `verification_queue` submission trigger on the state update, the `events_has_venue` check).

## Founder said
nothing
