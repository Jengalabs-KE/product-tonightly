# Targeted check of the pdwpv round 2 major, after part fix2

Reviewer: a fresh session. It did not write this code and did not review round 1 or 2. Model: opus, effort: high.
What I read: the fix2 diff only (`git diff d6d489b4..0cad5f47`) and the round 2 report. I also read the unchanged
code the fix calls: `cmd_link`, `apply_links`, the client's `get_json` and its `Stop` classes, `tiles`,
`parse_geosearch`, and the `public.places` and `public.events` columns in `supabase/migrations/`.
Status of this file: final.

Check: 2
Fixed: 1
Still open: 0
Tests: pass
1. The round 2 major (`wikiviews.py:166` before the fix, `wikiviews_link.py:303`) is **fixed**. A full tile no longer protects the whole language. A full circle is split until its answers are under the cap (`search_circle`, `wikiviews.py:150`). Only items within reach of a circle still full at the limit are protected (`_near_full_circle`, `wikiviews_link.py:356`). Ended, closed or removed items lose their link whatever the search found (`reconcile` rule 1, `wikiviews_link.py:336`, fed by `INELIGIBLE_SQL`, `wikiviews.py:344`). A rename is applied from any answer (`wikiviews_link.py:342`). Each of the four effects is answered below.

## The four effects, in real use

1. **An ended event fetched forever: gone.** `cmd_link` always calls `store.ineligible_items()` (`wikiviews.py:211`), also when the run stopped early or nothing was searched. Rule 1 drops the link first and never adds it back. The drop sets `active = false`, and `links_due` reads only active links, so the fetching stops. It stops at the next `link` run, not at once: `link` is weekly (WIKIVIEWS.md, Schedule), so an ended event can still be fetched for up to 7 days. That is a known limit, not "forever".
2. **A deleted article asked for (404) forever: gone, except under a circle still full at the limit.** A deleted article is no longer in any answer. Its link is dropped once its language has been searched to the end and the item is not near a still-full circle. A circle stays full only if 4 levels of splitting cannot bring it under 500 (radius about 1.3 km at the last level), or if the 120 extra requests per run run out. For Nairobi the first is unlikely. For the second: the box is about 50 by 32 km, which is at most about 96 grid cells. That gives at most about 192 tile requests for en and sw, plus 120 for splitting and robots.txt, still under the client's 400 cap. If the extra requests are too few, the same circles stay protected every run, and `circles_still_full` in the run counts shows it.
3. **A link that no longer passes the rules stays active: gone, under the same condition as 2.** A stored key missing from this run's fresh links is dropped (`wikiviews_link.py:345`). If the article now belongs to another item, the drop runs before the insert in `apply_links` (`wikiviews.py:452`), so the new link goes in.
4. **A rename keeps the old title (wrong redirect counts): gone.** A fresh link with the same item, language and page id but a new title goes to `rename`, cut-off answer or not (`wikiviews_link.py:342`). `apply_links` updates that same row by page id (`set active = true, title = ...`). The row id and its views stay, and the next `run` asks for the new title. The views stored under the old title between the rename and the next weekly `link` stay as they are. That is the expected lag.

## Splitting (Look for 2)

- **Cover:** `split_circle` (`wikiviews_link.py:287`) puts four centres at (±r/2, ±r/2), each with radius r/√2 × 1.01, rounded up. Each child is the circumscribed circle of one quarter of the parent's bounding square, so the four together cover the parent with no gap. The longitude step is scaled by cos(lat), and the 1% margin absorbs the error of the flat-earth maths. The test checks points on and inside the edge every 5°.
- **Protection reach:** a stored article lies within 250 m of its place (2000 m of an event). Protecting items within `r + that limit` of a still-full circle therefore covers every article that could sit inside that circle. Every eligible item's article lies inside its root tile (5000 m ≥ 2970 m + 2000 m), so every article was either in a complete answer or in a still-full (protected) circle.
- **Stops at the limits:** depth 4 (`depth >= SPLIT_MAX_DEPTH`) or when fewer than 4 requests are left in the shared budget (`wikiviews.py:167`). The stopped circle is recorded as still full, which protects rather than drops.
- **Request cap and robots.txt:** `CapReached`, `RobotsDisallowed`, `Refused` and `GaveUp` are all `Stop`, and a geosearch `ItemError` is caught too. Either way the language in progress is never added to `searched` (`wikiviews.py:202`), so nothing in it is dropped, except ineligible items (rule 1). This protects rather than drops. `test_an_ended_or_closed_item_is_dropped_even_when_the_search_is_cut_short` covers the robots case.

## The changed SQL (Look for 3 and 4)

- **`INELIGIBLE_SQL`** read against the schema. `ranking.wikipedia_article_links` has `kind`, `place_id`, `event_id`, `active` and the generated `item_id uuid`. `public.places` has `status text not null` (with `closed_permanently`) and `listing_status text not null` (added in b08_03). `public.events` has `status text not null` (with `cancelled`), `listing_status`, `starts_at not null` and `ends_at` (base schema and b08_04). There are no parameters and no `%`, so psycopg sends it as written. `item_id::text` is in the same form as `LINKS_SQL`'s `item_id::text`, so the `(kind, item_id)` keys match in `reconcile`. The state rules match `ITEMS_SQL`. An item that is deleted takes its link with it (`on delete cascade`).
- **Partial unique indexes:** the only insert into the links table uses `on conflict do nothing` with no conflict target. Postgres applies that to every unique index, partial ones included. No `on conflict (cols)` clause depends on the dropped constraints (grep of `wikiviews*.py`, `test_wikiviews_db.py` and the pgTAP file). The pgTAP "one article belongs to one item" case inserts active rows, so it still raises 23505.
- **Clashes:** waking an old row while the item or the article has another active link raises `UniqueViolation` inside the savepoint. It is caught and counted as `links_refused_taken`, and the old row stays inactive. At most one row can exist per (kind, item, language, page id), because an insert happens only when the update matched no row.
- **Deletes:** views are kept on a drop. `apply_links` has no `delete` (the test asserts this). Takedown and purge still delete (the purge trigger is unchanged, and the takedown test was kept).

## Tests run (on `origin/oracle/pdwpv` = 0cad5f47)

- `python3 -m pip install -r requirements-dev.txt`: ok.
- `timeout 900 python3 -m pytest -q tests/test_wikiviews.py tests/test_wikiviews_db.py` (in `services/ingest`):

  ```
  ........................................................................ [ 74%]
  ..............sssssssssss                                                [100%]
  86 passed, 11 skipped in 1.24s
  ```

  The 11 skipped are all of `tests/test_wikiviews_db.py`. `DATABASE_URL` is not set and no Supabase database was available.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- **Extra scratch check, not committed.** I started this machine's local Postgres 16 and loaded a minimal copy of the links table with both partial indexes, plus `places`, `events` and `sources` with the real columns and checks. There were no triggers, no RLS and no other migrations. On that copy I ran the real `PgStore.ineligible_items` and `PgStore.apply_links`:
  - `INELIGIBLE_SQL` returned closed, hidden, ended and cancelled. It left out the open place, a future event, and an event that started 2 h ago with no end time.
  - A rename updated the same row (same id, new title, still active).
  - Dropping page 11 and adding page 31 for the same item in one call kept two rows (11 inactive, 31 active).
  - Waking 11 while 31 was active gave `links_refused_taken: 1` with no error.
  - A second item taking the active page 31 was skipped by `on conflict do nothing`.
  - Dropping 31 from item 1 and adding it to item 2 in one call worked.
  - Waking 11 once item 1 had no active link worked (`links_reactivated: 1`).
  - I dropped the scratch database and stopped the cluster afterwards.

## Owed (not a reason to hold the fix)

- The real database tests: `tests/test_wikiviews_db.py` with `DATABASE_URL`, and the pgTAP file, on the server against the full migrations. Neither `INELIGIBLE_SQL` nor the partial indexes has a committed database test yet. Neither does a rename that fires the opt-out trigger (a P0001 there is caught as `links_refused_opted_out`, and the old title stays).
- The fake store in `test_wikiviews.py` does not model the partial-index refusal (`links_refused_taken`). Only my scratch run covers it.

## Known limits (low, not new findings)

- Splitting stops at 120 extra requests, and the tiles are always asked in the same order. If Nairobi ever needs more, the same circles stay protected every run. The effects in 2 and 3 then stay for items near them. The run counts show it (`circles_still_full`, `split_requests`).
- A stored event link whose event has no location (no venue point and no place) is neither ineligible nor in the area's items. It stays protected until the event ends.
- Ended items are dropped at the next weekly `link`, not by the daily `run`.
