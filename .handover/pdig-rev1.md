# Hand-over: pdig rev1 (review round 1)

Status: finished
Model and effort: opus (claude-opus-5-5), effort high
Branch: claude/pdig-rev1-a1-r7fmk5, from origin/oracle/pdig at 28df6104 (diff reviewed: origin/main...origin/oracle/pdig).
Report: `.review/pdig-r1.md`: 10 findings, 0 blockers, 2 majors, 8 minors. Tests: pass. Verdict: fix needed.

## Founder said

Nothing. Nilay typed nothing in this session.

## Round 1 earned? (decision 144 (6))

Yes, all three items are there:
- "Done when" with a test per case: the build brief itself is not in the repo (only the goal and rules in my review
  brief). The build hand-over's self-check goes through each "Done when" case and names the test for it.
- Pasted output of the touched tests: yes (`56 passed, 2 skipped` for test_trends*.py; `650 passed, 84 skipped` for the
  whole suite).
- Self-check and known limits: yes, both sections are there.

## Tests I ran (services/discovery, Python 3.12, offline)

`uv sync --all-groups --python 3.12`, then
`timeout 900 uv run pytest tests/test_trends.py tests/test_trends_library.py tests/test_cli.py tests/test_store_freshness_takedown.py tests/test_basics.py tests/test_writer.py`:

```
86 passed, 24 skipped in 2.33s
```

The skips are the tests marked `postgres` (no database here).
Also checked: with `instaloader` blocked from import, `discovery.cli.build_parser()`, `trends run --dry-run` parsing
and the trends modules still import, so the nightly pipeline runs without Instaloader.

Database tests owed (not run: no database, no Docker): `supabase/tests/pdig_trends_test.sql`,
`supabase/tests/001_coverage_test.sql`, `005_purge_drill_test.sql`, `010_purge_guard_test.sql`, and
`DISCOVERY_TEST_DATABASE_URL=... uv run pytest -m postgres tests/test_trends.py`. I read their SQL: the fixture place
`...e1` is P1, `private.purge_source` has a default second argument, and `first_observed_at` follows `observed_at`, so
the refresh_buzz check means something. I found no error, but they are untested.

## Each rule, judged

- Goal, and nothing extra: holds. Code and tests only. Cron not installed. No `main` change. Extra: a `kill` and a
  `status` command, which the goal allows.
- Session, only read the file: holds. One file, `~/.config/instaloader/session-<user>`, read with an unpickler that
  refuses every global (no code can run). No login, two-factor, save or password call. Nothing written in that folder.
  The file is not logged. Missing, empty, bad or logged-out file: exit 2 with no request. A refused session (login
  redirect, 401/403, start page without a token) becomes a challenge.
- Session file reader, can a crafted file run code: no. `find_class` refuses all; with no `persistent_load`, a
  persistent id fails. At worst a crafted file uses a lot of memory.
- Pace: holds. Cap 300, hard ceiling 500, kept in `pace.json` across restarts, counted before each send. Every
  `requests` call goes through the class-level `Session.send` patch, including copied, anonymous and GraphQL sessions.
  Random wait of 30 to 180 s with a 30 s floor. One flock per city. Gaps: finding 8 (state per city, not per account)
  and finding 10 (no test for the real-send branch).
- Guard, request paths: allow-list by host and path, https only; redirects are not followed inside `requests` (each
  hop is its own guarded request). Download and HEAD hosts are refused. The pinned 4.16.1 source has no bare `except:`
  and no `except BaseException`, so the stop signals cannot be swallowed. Gaps: finding 3 (a refused path is a normal
  stop, not a halt) and finding 6 (the iPhone hashtag host is used against the brief).
- Challenge: holds for each listed kind (tested, 16 cases). Library retries, sleeps and 429 back-off are off. Halt file
  first, then the alerts; a failing alert keeps the halt; the command runs with no shell. Gap: finding 4 (a crash,
  SIGTERM or full disk between the answer and the halt file).
- Kill switch: holds before the first request and between requests (kill file, `enabled` re-read, paused, opted out,
  purged). Ships `enabled = false`.
- purge-source: holds for counts, targets and buzz on SQLite and Postgres (trigger, plus the staff purge path). Gap:
  finding 7 (run rows are kept).
- Takedown: works through `discovery trends takedown` and `discovery takedown --venue`. Broken through
  `discovery takedown --url/--domain` (finding 1, major) and by a race with a running job (finding 2, major). Finding
  9 is a smaller gap. `optout.json` is a tracked file, but runs also load `discovery_optouts` from the database, so a
  git pull that loses the file still blocks most entries (see finding 9 for the ones it does not).
- Stored data: holds. Counts per hashtag, venue and area per Nairobi day; post dates of business or creator accounts;
  provenance on every row. No poster, handle, caption, id, shortcode or link column. Poster keys stay in memory only.
  Library errors are cut down to their class name, and library logging is off. Nothing is downloaded.
- Buzz: holds. I read the SQL myself. `private.trends_record_buzz` forces family `instagram`, channel `hashtag` or
  `own_post`, voice `*`, url null and the trends source, and sets engagement to 0. `refresh_buzz` (b46_03) gives
  `hashtag` 0.3 x ln(1 + mentions) and does not count it as a mention or a voice. `own_post` with engagement 0 scores
  0. Trending (pltrend_01, pltrend_03) reads only `mention` and `poster`. One busy account cannot make a place trend.
- New tables: RLS on, revoked from anon and authenticated, the writer role gets only these tables and the two
  functions. The `001_coverage_test.sql` change adds the six tables to the exact "granted to no app role" list, which
  makes the test stricter, not weaker.
- Counts are a floor and re-reads keep the larger value: holds (`_bigger`, `greatest`). Config ships with an empty
  venue list: holds.
- Instaloader pinned `==4.16.1` in its own optional group (and dev); LICENSE is MIT (checked in dist-info).
- `cli.py`, `store.py`, `pii.py`: the other sources behave as before (tests pass). The pipeline runs without
  Instaloader (checked).
- Deploy scripts: city id checked by regex, paths quoted, the env file is outside the repo, and install happens only
  with `--install`. Gap: finding 5 (no alert on exit 2 or a crash).
- Repo rules: no secrets, the fixtures are made-up people, no GitHub Actions, no `main` change, no AI mention in the
  code.

## What is left

The builder fixes findings 1 and 2 (majors), and ideally 3 to 10. Then a round 2 review.
