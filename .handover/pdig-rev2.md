# Hand-over: pdig rev2 (review round 2)

Status: finished
Model and effort: opus, effort high
Branch: claude/pdig-rev2-a1-i2qgqp (from origin/oracle/pdig at 6b9e7fce)
Report: `.review/pdig-r2.md`: 4 findings, 0 blockers, 1 major. Tests: pass. Verdict: fix needed.

What I read: only the fix diff `git diff 98dd1865..origin/oracle/pdig` (job.py, store.py, cli.py, README, tests), plus
`optout.py`, `store.takedown`, `trends/cli.py` and the migration's `trends_forget_buzz` to judge it. I made no change to code.
Probes ran from a scratch test file outside the repo (fake Instagram, no network, not committed).

## The two round 1 majors

- Finding 1 (URL or domain takedown did not stop the account read or clear rows): **still open (partly fixed).** Fixed
  for the exact URLs the job builds (`https://www.instagram.com/<handle>/`, `/explore/tags/<tag>/`,
  `/explore/locations/<id>/`, with or without `www`, scheme, query or trailing slash) and for `--domain instagram.com`
  written as `instagram.com`, `https://www.instagram.com/`, `WWW.Instagram.com` or `www.instagram.com`. Evidence that it
  is not closed: the probe shows a location URL with its slug (`/explore/locations/<id>/<slug>/`, Instagram's normal
  form), a mixed-case handle or tag URL and an `m.instagram.com` profile URL are not blocked by `plan_targets` and
  `forget_by_url` deletes 0 rows for them. New finding 1 (major).
- Finding 2 (opt-outs read once per run): **fixed.** `_opted_out_now` reloads the file and `discovery_optouts` before
  each read and again before saving; tests `test_takedown_mid_run_target_not_yet_read`,
  `test_takedown_mid_run_by_another_process`, `test_takedown_while_target_is_read`, `test_takedown_while_account_is_read`
  pass, and I read the code path. What is left is the narrow race (new finding 3, minor) and the failure handling
  (new finding 2, minor).

## Look-for points

1. Other URL forms: no `www`, query, trailing slash, upper-case scheme/host: hold. Upper-case path, location slug,
   `m.instagram.com`: fail (finding 1). Post or reel URL (`/p/<code>/`, `/reel/<code>/`, `/<handle>/p/<code>/`): maps to
   no target; the job stores no per-post rows, so nothing is left behind, but the command does not say so (in finding 1).
   `explore/search/keyword/?q=%23tag`: maps to nothing (query is dropped). Domain with scheme or `www`: holds.
   `m.instagram.com`, `i.instagram.com` as a domain: do not stop the reads (narrower host; noted, not raised).
2. Over-deletion: holds. `forget_by_url` and `forget` are scoped by `source_id`; `location_only` keeps the account's
   rows and targets, `handle_only` keeps the location's; the `hashtag` buzz channel is written only by location reads
   (store.py `save_location`), so a location takedown deletes only that venue's place rows. Only edge: two config venues
   sharing one `place_id` share buzz rows, so a location takedown of one clears the other's buzz until its next read
   (not raised). Prefix URLs (`/explore/`, `/explore/tags/`) cover every tag or location; that is the opt-out list's
   existing prefix rule and the reads follow the same rule. Other sources' takedowns in `cli.py`: unchanged for item,
   venue and organiser; `--url`/`--domain` now also parse the trends config (finding 4).
3. Reload failures: a half-written opt-out file or a database error stops the run without another request (safe), but
   the run is logged `done` with no note and no halt or alert (finding 2). A file that stays broken makes every later
   run fail at start (fails closed).
4. Stated race: real, narrow, rare in normal use; minor, because rows written back in that instant are never cleaned
   and a `TargetGone` mark skips the check (finding 3).
5. Postgres SQL: `private.trends_forget_buzz(uuid[], text[])` is unchanged and matches the call
   (`'{<uuid>}'::uuid[]`, `'{hashtag}'::text[]`); the location-only `delete ... kind = 'location'` and the `?`
   placeholders go through `_qmarks`. Holds on reading; the Postgres tests did not run (owed, below).
6. Pace, challenge and kill switch: the job.py change only adds the opt-out checks before and after a read; a
   `Challenge` is raised before the after-read check, so the halt path is unchanged; the guard is untouched. The
   round 1 tests for challenge, halt, daily cap, waits, run lock and kill switch (file, config, mid-run, staff stop,
   purge) are in the run below and pass. Holds.

## Tests

`uv sync --all-groups --python 3.12`, then
`timeout 900 uv run pytest tests/test_trends.py tests/test_trends_library.py tests/test_cli.py tests/test_store_freshness_takedown.py`:

```
83 passed, 11 skipped in 2.64s
```

Not run (owed, server with Postgres): the 11 Postgres variants (set `DISCOVERY_TEST_DATABASE_URL`), including
`private.trends_forget_buzz` with the new `location_only` channel list and the pgTAP file for the migration.

## Founder said

(nothing)
