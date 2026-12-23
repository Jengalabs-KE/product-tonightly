# PFSRC last fix (the one major of round 4)

Status: finished

Ran as: the model and effort the brief set (effort medium). The model is not named here because the brief bars naming one in committed files. No sub-sessions or helpers. No live feed was read, no source job was switched on or off by this fix, no GitHub Actions.

Branch: `claude/pfsrc-last-review-fixes-cnd25c`. It is `origin/claude/pfsrc-fix3-097sh9` with `origin/main` (`01bb0f4`) merged in. The last check is copied to `.review/pfsrc-c3.md`.

## What changed

- **Major 1: fixed** (`services/discovery/src/discovery/adapters/feeds.py`). A Luma title that starts with "Hosted by" keeps words only after a colon, or after the closing bracket of its own "(Hosted by ...)". After any other mark nothing is kept, and the event is rejected with "no title". Every name in the organiser line is also taken out of the words kept, not only the whole line.
- Two older test cases expected words after a dash or a bar to be kept. The check asks for the opposite, so one was removed and one changed to a colon.
- The README, the switches page and `STATUS.md` say the new rule.

## The merge with main (please look at these)

The merge was not clean this time. Four files conflicted, and two more faults showed only in tests.

- `services/discovery/deploy/search-trends.sh`: both sides kept.
- `infra/jobs/sources.conf`: `searchtrends` now has `1,3` as exit codes never retried (main had 1, this branch had 3). The runbook text now says so.
- `infra/jobs/test.sh`: both sides kept. The entry check expects `1,3`, and main's drill settings file now holds a made-up database address, because the script refuses to start without one. `STATUS.md`: both sides kept.
- `services/discovery/src/discovery/optout.py`: main rewrote how opt-out links are compared, which lost "`lu.ma` and `luma.com` are one address". Put back, for links only.
- `services/discovery/tests/test_job_alerts.py` (new on main) ran with no settings file. It now has a made-up one.

## Tests run

```
services/discovery pytest, SQLite only (15 files, three groups):
  134 passed, 11 skipped in 3.76s
  237 passed, 30 skipped, 230 warnings in 6.73s
  100 passed, 63 skipped, 666 warnings in 1.60s
infra/jobs/test.sh:            infra/jobs tests: 128 passed, 0 failed
register_check.py:             OK: 126 sources checked, 0 problem(s)
opscheck.py validate:          OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:     OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
```

- Files: `test_sources_on`, `test_job_alerts`, `test_adapters`, `test_basics`, `test_clean_and_score`, `test_store_freshness_takedown`, `test_search_trends`, `test_schedule`, `test_deploy_scripts`, `test_partner_feeds`, `test_event_matching`, `test_writer`, `test_writer_live_match`, `test_review_round1`, `test_review_regressions`.
- Failed first: with the old `feeds.py`, `test_sources_on.py` gives `23 failed, 42 passed, 11 skipped`. All pass with the fix.
- **Not run: Postgres.** Most of the skipped tests are the Postgres halves, because no test database was set up here. The merge session should run them: main changed the writer and the page memory.
- Not run: the full suite, as the brief says.

## Done when

- Start from fix3, merge the current main: done.
- Last check read and copied: done.
- Only the majors fixed, each with a test that failed first: done (there was one).
- Minors listed as left: done, below.
- No source job switched on, no live feed read: done.
- Hand-over written: done.

## Known limits

- An event titled "Hosted by <name> - <title>", with no colon, is now rejected with "no title". This is on purpose; few titles should have this shape.
- After a colon or the closing bracket, a name that is not in the organiser line stays, as part of the event's own title. This is the limit already accepted for "Supper with ...".
- If an organiser's name is made of ordinary words joined by "and", "&" or a comma, those words are also taken out of a title of this shape.

## Left

- The three minors of `.review/pfsrc-c3.md`: 2 (opt-out when the name is only in the title and words follow it), 3 (event type read from the cut title), 4 (a host's name can set the status, free entry or age label).
- Round 1 minors still open: 7, the second half of 8, and the public source id in 10.
- The one last check.
