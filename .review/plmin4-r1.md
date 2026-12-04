Round: 1
Findings: 8
Blockers: 0
Majors: 2
1. [major] services/discovery/src/discovery/extract.py:198,704-713 A model server that is down for a couple of hours now fails the night's pages for up to 14 days. The new per-page count (`LOCAL_PAGE_NO_ANSWERS = 5`) counts every no-answer, also a refused connection while the server is down, though finding 12 was about pages that time out "while the server is up". Checked with a probe on the tip: cap 5, 5 pages, server refusing, 15-minute ticks. Down 75 minutes, then up: 1 page failed, 4 done. Down 2.5 hours, then up: all 5 failed, 0 done. On `main` the same 2.5-hour probe gives 5 done, 0 failed. This undoes the round-2 rule that a page the server did not answer goes back and is read when the server returns. The hand-over says 5 was picked because the existing test `test_no_night_sends_more_than_the_cap_of_different_pages` (server down, 4 ticks, "no failed rows") failed at 3: that test was guarding exactly this rule. Suggested fix: count a no-answer against a page only in a tick where the server answered at least one other page (the same signal the alert fix already uses), or take the finding's other option (a put-back page is sent at most once a night). Add a test: server down for 10 ticks, then up, 0 pages failed.
2. [major] .handover/plmin4-fix1.md ("Tests run and result") The round-1 gate is not fully met: lint was not run on the changed files ("ruff already reports 172 old findings in the tree, none checked here"), and no lint output is pasted. Typecheck: there is no type checker set up for this package, so "not run" is accepted. I ran `uvx ruff check` on the seven changed files myself: the diff adds only style items (a mid-file import block in tests/test_cli.py:120, F811 "redefinition of `city`/`src`" from the fixture import, RUF007 on cli.py:382). No real error. Suggested fix: run lint on the changed files and paste the count line in the hand-over.
3. [minor] services/discovery/src/discovery/adapters/social_ig.py:323,356-364 An account that gets code 110 with no subcode ("unsure") never gets a `checked_at`, so it stays at the front of the list every run. Three such accounts stop every run before any other account is called. Checked with a probe: three code-110 accounts listed before a good one, 3 runs, 9 calls, the good account never called. The new test covers only one run. Suggested fix: write a `checked_at` (or a separate `tried_at` used in the sort) on an unsure reply, so these accounts move to the back; test across two or more runs that the rest of the list is read.
4. [minor] services/discovery/src/discovery/adapters/social_fbtt.py:274-290 (with :138-139) The lasting "not reachable" flag is stored by the venue's `id` or `name`, or by list position (`venue0`, `venue1`) when the entry has neither. It is not tied to the `page_id` or the token. Checked with a probe: a venue with a wrong `page_id` is flagged, the `page_id` is corrected, the venue is never called again and the message still says Meta did not return it. Reordering a list of entries with no id moves the flag to another venue. The only way to clear it is deleting a page-memory row by hand, and nothing says so. Meta's code 100 text "cannot be loaded due to missing permissions" also sets the flag. Suggested fix: include the `page_id`/account id (and, if wanted, the `token_env` name) in the flag key, so a changed entry is asked again; say in the skip message how to clear the flag; test that a corrected `page_id` is called.
5. [minor] services/discovery/src/discovery/extract.py:654 (with :706) A page that was being read when the tick was killed gets the error text "the tick stopped before an answer was kept", which wipes its "no answer in N ticks" count. Checked with a probe: a page at 4 no-answers, killed mid-read, then one more no-answer, shows "no answer in 1 ticks" and stays pending instead of failing. A page that is sent when the tick keeps getting stopped is never given up on, and the count can be reset again and again. Suggested fix: keep the count when putting a killed page back (carry the "no answer in N ticks" part into the new error text, and count the kill as one).
6. [low] services/discovery/src/discovery/adapters/social_ig.py:358 An "unsure" code-110 reply adds to `stats["not_reachable"]`, so the run's counts say accounts were not reachable when none was flagged. Suggested fix: count it under its own name (for example `unsure`).
7. [low] services/discovery/tests/test_cli.py:117-224 The extract tests for findings 6-9 and 12-14 sit in the CLI test file and import `test_extract_local` as a module. It works (the builder named this as a known limit, because test_extract_local.py was not on the list). Suggested fix: move them into test_extract_local.py the next time that file is on a list.
8. [low] oracle/plmin4 merge commit 5d094e4 Its message names a branch that starts with the AI vendor's name ("Merge claude/plmin4-fix1-a1-... into oracle/plmin4"), against CLAUDE.md rule 8 and decision 146. This comes from the merge step, not from the builder's own commits, which are clean. Suggested fix: the merge step names the part, not the source branch.
Tests: pass
Verdict: fix needed

## What I reviewed

- Branch `oracle/plmin4`, tip `5d094e47ebb66e12227df81b8310cbf399a08430`, against `origin/main` `b3db25e2659ed62977baa0467bbc8b9169a1c544` (`git diff origin/main...origin/oracle/plmin4`).
- Builder's hand-over `.handover/plmin4-fix1.md` (Status: finished).
- Files: social_fbtt.py, social_ig.py, cli.py, extract.py, test_cli.py, test_social_fbtt.py, test_social_ig.py. Nothing else changed apart from the hand-over.

## Was round 1 earned

- "Done when" with a test per edge case in the build brief: yes.
- Builder ran the tests its diff touches and pasted the count line: yes ("214 passed, 10 skipped in 5.96s", six files).
- Typecheck: none set up for this Python package; accepted.
- Lint: not run on the changed files, no output pasted. Finding 2.
- Self-check and known limits: present.
- Process note: the builder says it changed social_ig.py once with a Python heredoc, against its brief's command rule. The result is ordinary file content; no finding beyond this note.

## Each finding of the fix brief, checked against the code

1. jsonld multi-event page re-read: LEFT. Agree: the cause is in freshness.py and fetch.py, which were not on the list. Named under "What is left".
2. Facebook flag only in memory: FIXED, with a test that fails on `main`. But the flag key has a gap (finding 4).
3. Secrets inside venue and account entries: FIXED for Facebook/TikTok venues and Instagram account and venue entries (account-list file entries pass through the same check). Tests fail on `main`.
4. Instagram code 110: FIXED as specified (lasting flag only on subcode 2207013; 3 unsure in a row stop the run, nothing flagged). Tests fail on `main`. Gap: unsure accounts never rotate (finding 3).
5. ops/sources guard letter case: FIXED. Test fails on `main`.
6. Query string or fragment: FIXED. Tests fail on `main`.
7. Non-ASCII host: FIXED (refused). Tests fail on `main`.
8. Trickled headers: FIXED (timer shuts the socket at the limit + 0.25 s). Test fails on `main` (http only; the https path is not tested). Name look-up still not bounded; named as a known limit.
9. Page killed mid-read: FIXED (back to pending, mark and text kept). Test fails on `main`. Side effect: its no-answer count is wiped (finding 5).
10. JSON with no events list saved as done: LEFT. Agree: the fix changes an expectation in test_extract_local.py, which was not on the list. Named.
11. Paid hosts: PART FIXED (six hosts added, test fails on `main`). LEFT: http only for this machine, and the README line. Agree this needs Nilay's decision and README access. Named.
12. Page that always times out: FIXED for that case, and the alert no longer fires when other pages were answered (test fails on `main`). But the count also fails pages while the server is down (finding 1, major).
13. 408 and 429: FIXED. Test fails on `main`.
14. Put-back pages starved: FIXED (only pages put back tonight go last). Test fails on `main`.

## The build's "Done when", judged

- Every numbered finding has one line in the hand-over: MET (14 lines, each fixed, left or part fixed, with why).
- Each code fix has a test that failed before it and passes now: MET. I put `main`'s four source files under the tip's tests: all 23 new test cases failed (1 in test_cli guard, 11 endpoint cases, 6 extract tests, 2 Facebook, 3 Instagram); on the tip all pass.
- No existing test is weakened; any changed expectation is named: MET in the letter (the diff only adds tests). But the per-page limit was set to 5 to get past an existing test that guards the rule finding 1 now breaks.
- Only listed files changed, the commands pass, the hand-over says `Status: finished` and is pushed: MET for files, tests and status. Lint not run (finding 2).

## Tests run (on the tip, in a separate worktree)

- `timeout 900 uv run --directory services/discovery pytest tests/test_cli.py tests/test_social_fbtt.py tests/test_social_ig.py -p no:warnings` → `77 passed in 1.55s`.
- Same three files with `main`'s social_fbtt.py, social_ig.py, cli.py and extract.py in place → 23 failed (all new tests), 54 passed. Shows each new test fails without its fix.
- Probes for findings 1, 3, 4 and 5 (a scratch test file, not committed): all four confirmed as described above. Probe for finding 1 on `main`'s extract.py: passes (5 done, 0 failed).
- `uvx ruff check` on the seven changed files: 40 items, all style; the ones the diff adds are named in finding 2.
- Not run: test_extract_local.py, test_social_fix1.py, test_b26lite.py (not changed by this part; the brief limits runs to the changed test files). The builder reports them passing. No database or browser tests are involved.

## Rules

- No secrets, personal data or hard-coded paths in the diff. Test tokens are fixtures.
- No GitHub Actions run or changed. No `main` change.
- Builder's own commits carry no AI credit or vendor name; the merge commit does (finding 8).
