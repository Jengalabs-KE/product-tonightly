Round: 2
Findings: 2
Blockers: 0
Majors: 0
1. [minor] services/discovery/src/discovery/extract.py:731-741 (with :706-714) A single pending page that always times out never meets "the server answered another page", so it is never counted and never given up. Probe: 1 page, always timing out, 12 ticks: 12 sends, 0 failed, 1 pending, and the `local_reader_silent` alert is raised (although the server is up). It is sent again every tick until the 14-day expiry. The only cost is one wasted send per tick and a standing alert; nothing is lost, and the no-night-sends-more-than-the-cap rule still holds. Suggested fix: when only pending pages are left and one page has had N no-answers over a long time (for example by age: pending for more than 2 days), fail it; or send a page that has no answer at most once an hour.
2. [low] services/discovery/src/discovery/extract.py:731 A page that is the one in front of a server that dies mid-tick (one good answer, then refused) gets one count per such tick (up to `LOCAL_NO_ANSWERS_IN_A_ROW` pages). Probe: server answers the first call of each tick then dies, 6 pages, 6 ticks: all 6 read, 0 failed, because counted pages go last and rotate. A page would fail only if it was the one hit five ticks running, which the ordering makes unlikely. No fix needed; named so it is judged.

Tests: pass
Verdict: minors only

## Round 1 majors

1. Server down for hours failed the night's pages: FIXED. A no-answer is stored with the old count in the loop and only gets +1 in the settle step after the loop, and only `if out["answered"]`. Down 10 ticks then up: `test_a_server_that_is_down_for_ten_ticks_fails_no_page_and_reads_all_when_it_returns` passes (0 failed, 5 done); `test_a_server_that_refuses_gets_three_pages_a_tick_and_none_fails` passes. `test_no_night_sends_more_than_the_cap_of_different_pages` (both params) passes and its file is not in the diff.
   - Down 10 ticks then up: 0 pages failed (test).
   - Server goes down or comes back mid-tick: while the server is down in a tick and answers nothing, nothing is counted. If it comes back mid-tick, the pages that had no answer just before it came back get +1 once (5 such ticks would be needed to fail one). Fine.
   - One good answer, then the server dies: the rest (at most 3 pages, then the tick stops) are counted +1. Probe above: nothing failed over 6 ticks, the pages rotate. Fine (finding 2).
   - Tick that stops early (cap, window, time, or the 3-in-a-row stop): all `break` paths fall through to the settle step, so the count is settled. A kill or an exception out of `_take_one` skips the settle: the count is simply not raised (the safe direction; the page is not failed). Fine.
   - One page that always times out: finding 1. Judged minor: no data is lost; the page stays pending and sent every tick until expiry.
   - Alert: `monitor.local_reader_alert` unchanged and still fires when `no_answer` is set and nothing was answered (probe: down server and the single-page probe both raise it; it resolves after an answer). `test_one_alert_while_the_server_gives_no_answer_and_it_clears_on_an_answer` and `test_no_alert_when_the_server_answered_other_pages_in_the_tick` pass.
2. Lint not run: FIXED. I ran `uvx ruff check` on extract.py, cli.py and tests/test_cli.py: 11 items now, 21 on the round-1 base (`be0da2a3`). The diff adds none: it removes the mid-file import block, the 8 F811, and RUF007. The 11 left are all on lines the diff did not touch (I001 x3, UP035, FURB167 x4, RUF046, FURB162, ISC004). The hand-over says 10: it left out FURB162 (extract.py:472, old). Not a real gap.

## Minor 5 (killed page keeps its count)

HOLDS. Two changes together make it work: the put-back at the top of `_flush_local` carries "(no answer in N ticks)" into its new text, and the send step no longer sets `error = null` (the old line would have wiped the count at every send). What else rewrites `error` on a pending row: the in-loop no-answer update (keeps n), the settle step (n+1), and `_take_one` / the failure paths (the row is done or failed, so the count no longer matters). Nothing else. Verified by `test_a_page_killed_mid_read_keeps_its_no_answer_count` (passes). Not counting a kill as one no-answer is a fair choice: a restart of our own server or tick must not fail pages. The cost is that a page that itself kills the tick every time is never given up before the 14-day expiry; minor, same class as finding 1.

## Test set-up change

`test_a_page_the_server_never_finishes_fails_after_five_no_answers_and_stops_being_sent`: not weakened. The old set-up (a down server) is exactly the case that must no longer fail pages, so it had to change. The new set-up (2 pages that always time out while a new good page is answered every tick) still asserts 10 sends for the 2 bad pages (5 each, then none), 2 failed, 0 pending. The "never sent after the cap" part is kept. The down-server case moved to the new 10-ticks-down test.

## Tests run

- `timeout 900 uv run --directory services/discovery pytest tests/test_cli.py tests/test_extract_local.py -p no:warnings -q`: all passed, 1 old skip (the reported file count line was cut by the output, no failure).
- `uvx ruff check` on the three files: 11 items (21 on the base), none added.
- Scratch probes (single page that always times out; one answer then server dies): run and removed, not committed.
- Not run: test_social_fbtt.py and test_social_ig.py (not touched by the fix diff).

## Rules

- Diff: three files in `services/discovery`; no secrets, personal data or hard-coded paths. No `main` change. No GitHub Actions. Round 1 findings 3, 4, 6, 7, 8 and fix1's left items not counted again.
