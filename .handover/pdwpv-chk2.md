# pdwpv chk2: hand-over

Status: finished
Model and effort: opus, high

## Result

The round 2 major is **fixed** (Fixed: 1, Still open: 0, Tests: pass). The full report is in `.review/pdwpv-c2.md`.

- **Ended, closed or removed items:** their links are now dropped on every `link` run, also when the search stops early.
- **Deleted articles and links that no longer pass:** they are dropped wherever the search was complete. Full circles are split until the answers are under the cap. Only items near a circle still full at the limit are protected.
- **Renames:** a rename is applied from any answer and keeps the row and its views.
- **SQL:** `INELIGIBLE_SQL` and the partial unique indexes read correctly against the schema. `on conflict do nothing` still works with them.

## What ran

- `python3 -m pip install -r requirements-dev.txt`: ok.
- `timeout 900 python3 -m pytest -q tests/test_wikiviews.py tests/test_wikiviews_db.py`: `86 passed, 11 skipped`. The 11 skipped are the database tests: no `DATABASE_URL`.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- A scratch check, not committed: I ran the real `PgStore.ineligible_items` and `apply_links` against a minimal copy of the links table on this machine's local Postgres 16. That covered the state rules, a rename, a drop then a new link, a refused reactivation, and moving an article between items. Every case passed. I dropped the scratch database and stopped the cluster afterwards.
- No request was sent to Wikipedia or Wikimedia. No GitHub Actions ran.

## Database tests still owed

- `tests/test_wikiviews_db.py` with `DATABASE_URL`, and the pgTAP file, against the full migrations on the server.
- There is no committed database test yet for `INELIGIBLE_SQL`, the partial indexes, `links_refused_taken`, or a rename that hits the opt-out trigger.

## Known limits (low)

- Splitting has a budget of 120 extra requests per run. If that is ever not enough, the same circles stay protected every run. The run counts show this (`circles_still_full`).
- An event with no location is never judged ineligible until it ends.
- Ended items are dropped at the next weekly `link` run, not by the daily `run`.

## Founder said

Nothing during this session. Nothing changed because of it.
