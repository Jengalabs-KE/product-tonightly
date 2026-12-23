Round: 1
Findings: 8
Blockers: 0
Majors: 0
1. [minor] services/discovery/src/discovery/cli.py:508 (and :521) Half of A4 is still open: the command ends as if all went well when every site fails. Input: two sites whose transport raises `LookupError`; exit 0, with and without `--json`. The hand-over says so openly; the order allowed only the guard in `cli.py`. Fix: both `return 0` lines become `return 1 if c["errors"] and not c["probed"] else 0`. Tried on a scratch copy merged with main: exit 1, `test_cli.py` and `test_seedprobe.py` still pass.
2. [minor] services/discovery/src/discovery/seedprobe.py:458 New with this work: a wrong reason for a page that is only missing. Input: `https://www.s.example/robots.txt` answers 301 to `https://s.example/files/robots.txt` (a good robots.txt); the first page is proposed; the second, `https://www.s.example/gone`, answers 404. Result: `robots-unreadable`; the old code said `unreachable`. Cause: `endswith("/robots.txt")` also takes the redirect target, and then asks for a root robots.txt of that host that was never read. Nothing extra is fetched and the site is skipped either way. Fix: `urlsplit(u).path == "/robots.txt"` in place of `endswith`. Tried: gives `unreachable`.
3. [low] services/discovery/src/discovery/seedprobe.py:377 A small rest of A1. The hop is also kept when the fetcher never follows it (a sixth redirect, or a redirect to a login page), so it can still hit the next page request. Input: `n.example` is read; `z.example/robots.txt` redirects six times, last to `https://n.example/b`; then the seed `https://n.example/b` is skipped as `robots-unreadable`, though it is a good page. Safe side and rare. Fix: set `watch.hop = None` at the start of `_probe`. Tried: the page is proposed.
4. [low] services/discovery/src/discovery/search_trends.py:261 A known name that itself has ×, ® or € can no longer be kept. Input: live names "Mawe × Friends" and "Tusker® Garden", searched exactly so: kept before, dropped now. The hand-over names only emoji. Safe side, and the order says to drop when unsure. Fix, if wanted: let "×®©" pass; `norm_name` already turns them into nothing and they spell no word.
5. [low] services/discovery/src/discovery/search_trends.py:227 The stored key still loses the letter, so two known names can share one row. Input: known "Brød Hus" and "Bræd Hus", both trending in one hour: both keys are `brd hus`, one row is stored and the other is lost. No code reads the key for anything else today. Fix: store `folded(term)` as the key (fits the database check), and compare takedowns with both forms as now.
6. [low] services/discovery/src/discovery/search_trends.py:64 The dotless ı (Turkish) is not in the letter list, so a known "Kadıköy Meze" is still never kept. The order's list was ø, ß, æ, ł, đ "and such". Fix: add ı to `LETTERS`, and `"ı": "i"` to `FOLD`.
7. [low] services/discovery/src/discovery/search_trends.py:65 A takedown typed with the other common spelling does nothing. Input: "Broed Hus" for a stored "Brød Hus": 0 rows removed, and the term is kept again. "Brød Hus", "Brod Hus" and "brod" all work. The command prints the 0, so staff can see it. Fix: also compare a form with ø as "oe"; or say in the README to type the name as it is shown.
8. [low] services/discovery/README.md:583 "What is kept" does not say that a term with another script, a symbol, an emoji or an invisible character is dropped. The earlier review asked for that sentence. The hand-over has it ready; it was left out because the order named the files. Fix: add it when this lands.

Tests: pass
Verdict: minors only

## Each point of the brief

- **A1, redirect remembered all run: done.** Input: `was.example/robots.txt` 301 to `https://now.example/`, then the seed `https://now.example/`. Old code: `robots-unreadable`. New code: proposed, and `was.example` is still skipped. The other order, and a chain of two redirects whose rules are then obeyed, also work. Rest: finding 3.
- **A2, encoded endings: done.** `https://site.xn--p1ai/`, `XN--E1AFMKFD.XN--P1AI` and `a.xn--p1ai:443?x=1` are read now (old: refused). `a.xn--`, `a.xn--a-` and `a..xn--p1ai` are still refused. A 40,000-character hostile line takes no measurable time.
- **A3, guard by exact case: already on main, as claimed** (32a2f3e52). `OPS/Sources/p.json` and `ops/x/../SOURCES/p.json`: exit 2, nothing written. `ops-sources/p.json` is allowed.
- **A4, no trace and exit 0: half done.** One full traceback per failed site is logged (old: none). Exit code: finding 1.
- **B1, names in symbols: done.** 29 ways to write or hide a word after a known venue, of my own choosing. Old code kept 16 (among them squared, circled and flag letters, invisible tags, braille). New code keeps two, both plain punctuation (`‖⁂‽` and `|_/\`). I also went through every Unicode character that the stored key drops: the only real letters that pass are the 11 in the list and their variants, and those must match a known name.
- **B2, venues with ø, æ and so on: done.** 11 made-up names (such as "Smørrebrød Hus", "Weiß Garten", "Þing Hall", "Đà Lạt Kitchen") are kept as typed, in lower case, in split-accent form and with "nairobi" after them. With an unknown word after them they are dropped. "Brd Hus", which the old code let through for "Brød Hus", is dropped now.
- **"Each has a test that failed first": true.** The new tests on the old code: 19 fail, for A1, A2, A4, B1 and B2. The hand-over's "each new test failed" is too strong: 10 of the 29 new cases pass on the old code. They are guards, and useful.
- **"No real site is contacted": true.** Only fake transports; the test setup shuts the network.
- **"The older name tests still pass": true.** `tests/test_search_trends.py` is unchanged and passes on SQLite and Postgres.
- Nothing beside the task: two source files, two test files and the hand-over. One commit per item. No source is switched on. No workflow, key, real name or site address in the diff.

## Tests run (no network)

- Branch, six files (`test_seedprobe`, `test_cli`, `test_search_trends`, `test_search_trends_letters`, `test_store_freshness_takedown`, `test_adapters`): 209 passed, 10 skipped (the Postgres ones).
- Postgres, own throwaway database (128 migrations, dropped after), the trend and takedown files: 104 passed. My own check there: a stored "Smørrebrød Hus" goes when it is taken down as "Smørrebrød Hus", "smorrebrod hus", "SMØRREBRØD" or "Smorrebrod", and the other venue stays.
- Merged with main at 01bb0f4c5, the same six files and `test_basics`: 251 passed, 10 skipped.

## Merge

Clean with today's `origin/main` (936f6ee3e): no conflict, and main has not changed any of these files since the branch point. The merged tests ran on 01bb0f4c5; the commits after it touch only `reader_list.py`, `sites.py` and one other test file in this service. Main's new opt-out address rules do not touch the name rules used here.
