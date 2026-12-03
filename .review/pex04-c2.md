# pex04 targeted check 2 (after round 2)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Reviewer: a fresh session, opus, effort high. It did not write this code.

Scope: `git diff ae229711 5c119afb` only (README, event-feeds.csv, test_opscheck.py, `.handover/pex04-fix2.md`).
`git diff ae229711 fec64ee8 --stat` shows the same 4 files, so the merge added nothing else.

No numbered lines: nothing is still open and the fix broke nothing.

## Finding 1 of `.review/pex04-r2.md`: fixed

1. Both rows. Business Today (line 60) and Ghafla (line 70) now say `disallowed` and `off`. `notes` gives the
   reason on both ("robots.txt bars /feed/"), and Business Today also says "asks 30 s crawl delay".
2. No other row changed. The csv diff is 2 lines out and 2 lines in, these two rows only. Counts in the file now:
   69 rows; rss 57, ical 2, schema_org 10; `events` 21, `press leads` 48; `allowed` 67, `disallowed` 2;
   `switch` off on all 69.
3. README. The `event-feeds.csv` line gives the same counts (69; 2 iCal, 57 RSS, 10 schema.org; 21 events,
   48 press leads), names the two barred rows, says they must not be read, and tells pex11 its fetcher must match
   `*` (any run of characters) and `$` (end of address). It matches the file.
4. The new test fails when either row goes back. In two throw-away copies of `ops/` in the scratchpad (nothing
   committed from them), I set one row back to `allowed` in each and ran
   `pytest <copy>/tools/tests/test_opscheck.py -q -p no:cacheprovider -k barred_by_robots`:
   - Business Today set to `allowed`: `1 failed` with `('allowed', 'off') != ('disallowed', 'off') : Business Today`
   - Ghafla set to `allowed`: `1 failed` with `('allowed', 'off') != ('disallowed', 'off') : Ghafla`
5. Robots.txt read again today (3 Dec 2026), logged out, honest user agent, robots.txt only, never the feed address.
   Both answered 200 and both still bar the feed for every crawler:
   - businesstoday.co.ke: `User-agent: *`, `Crawl-delay: 30`, `Disallow: */feed/`, `Disallow: /*/feed/rss/$`
   - www.ghafla.co.ke: `User-agent: *`, `Disallow: */feed/`, `Disallow: /*/feed/rss/$`
   `*` matches an empty run, so `*/feed/` bars `/feed/`, the row's address. The round 2 reading holds.
   (A plain prefix matcher, such as Python's `urllib.robotparser`, reads `*/feed/` literally and says "allowed".
   That is why pex11 must match `*` and `$` itself.)

## Rules

- Commits: author `jenga-cloud`, no AI credit or tool name in the messages. No `main` change.
- No secrets, client data or personal data in the diff.
- Tidiness, not counted as open: `.handover/pex04-fix2.md` line 10 names a server path
  (`~/Work/state/wt/b26lite-disc-a1/services/discovery/.venv`) for the venv it used. It is a hand-over note and
  changes no behaviour; drop it if the next hand-over pass touches that file.

## Known limits, unchanged by this fix (not new)

- `validate` has no robots.txt matcher; it trusts the `robots_status` column. The new test pins only these two rows.
- Round 2 finding 2 (three rows that refused robots.txt still say `allowed`) and findings 3 to 7 stay with
  OPEN-ITEMS, as the fix brief said.

## Test output

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 9 data files checked, 0 problem(s)

$ timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q
............................                                             [100%]
28 passed in 0.05s
```
