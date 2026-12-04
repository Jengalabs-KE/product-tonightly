# Hand-over: pbp19 rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/pbp19-rev1-a1-ibqc8j
Reviewed: `origin/oracle/pbp19` at 70c1d24, diff from 23b835a (`ops/tools/opscheck.py`, `ops/tools/tests/test_opscheck.py`, `.handover/pbp19-build.md`)
Report: `.review/pbp19-r1.md`

## Result

Findings: 6 (blockers 0, majors 0, minors 3, low 3). Verdict: minors only. Tests: pass.

- 1 minor: the line-by-line personal-data scan misses a phone number split across a multi-line quoted field; the SPECS field check would catch it.
- 2 minor: an unreadable listed file (broken symlink, Latin-1 or UTF-16 bytes) crashes `validate` with a traceback. It fails closed, but the message is confusing.
- 3 minor, older than this change: `rglob("*.csv")` is case-sensitive, so a `*.CSV` file under `ops/` is neither flagged as unknown nor scanned.
- 4 low: the line scan also reads links, so a link holding an `@` fails as an email (a false positive for a future `source-register.csv`).
- 5 low: the summary count leaves out the listed files.
- 6 low, outside this diff: `oracle/pex04-seeds1-mac` is an older pex04 attempt. It does not overlap pbp19's lines, but a keep-both merge into `main` would define `EVENT_FEEDS` and `_check_event_feeds` twice, and the weaker one would win. Retire it rather than merge it.

The round was earned: "Done when" tests per edge case, pasted test output, a self-check with known limits. Every "Look for" item is answered under "Notes" in the report.

## Tests run (on oracle/pbp19, in a separate worktree)

Python here is 3.13.18; 3.11 is not installed in this container.

- `timeout 900 python3 -m unittest discover -s ops/tools/tests`: pass. `Ran 133 tests in 3.388s` / `OK`
- `timeout 900 python3 ops/tools/opscheck.py validate`: pass. `OK: 10 data files checked, 0 problem(s)`

There is no database test for this diff. A scratch probe (made-up rows in a temp copy of `ops/`, not committed) confirmed findings 1 to 4.

## Founder said

(nothing in this session)
