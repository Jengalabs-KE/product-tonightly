# Hand-over: pex16 rev1 (review round 1 of part buildc)

Status: finished

Model: fable, effort: high.
Branch: `claude/pex16-rev1-a1-ttxufb`. Reviewed: `oracle/pex16` at c78c7c83 (`git diff 761daea1...c78c7c83`).
Started 2026-12-03 15:31 UTC, finished 15:41 UTC (by this machine's clock).

## Founder said

- 3 Dec 2026, about 15:41 UTC (18:41 Nairobi time) by this machine's clock, typed in this session: "Kit check: no
  new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked),
  then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: nothing in the review. The final report and this hand-over were written and
  about to be committed when it came; I committed and pushed them at once, with `Status: finished`, which is
  true. My brief has no `Next:` list, so I stop here.

## Result

Report: `.review/pex16-r1.md`. Round 1: 15 findings, 0 blockers, 1 major, 9 minors, 5 low.
Tests: pass. Verdict: fix needed (because of the one major).

The one major: when the model server is down, loading or slow on its first call, each tried page becomes a
failed row. It is not asked again for up to 14 days and it uses up the night's cap. One bad night loses a
full cap of pages; a server that stays down empties the queue, and no alert is raised. The builder named this
in "Known limits" and it follows the letter of the brief ("a failed result for that page"). So the fix is a
small rule change, and the orchestrator or Nilay may want to decide it: put a page back in the queue when the
server gave no answer at all, stop the tick after a few such failures in a row, and raise an alert. The
reader is off today and no model is installed, so nothing is lost until it is switched on.

## Tests

- `cd services/discovery && timeout 900 uv run pytest tests/test_extract_local.py tests/test_cheap.py tests/test_review_round1.py tests/test_schedule.py`:
  `139 passed, 39 skipped, 352 warnings in 5.03s`. The skips are the Postgres tests.
- The whole discovery suite, once, to check the builder's count (`uv run pytest -p no:warnings`):
  `369 passed, 82 skipped in 6.61s`. The same count as in the builder's hand-over.
- Not run: the Postgres whole-tick test (`test_a_night_with_the_local_reader_on_costs_nothing`). There is no
  Docker daemon here and the test database needs the Supabase container. I read it against `store.py`,
  `schedule.py` and the `sched` fixture in `test_schedule.py`; I expect it to pass. It has still never run.
- Not run, by the rules: `pnpm check`, `pnpm test`, any GitHub Action. No model and no model host was called.
- Checks I ran by hand with small scripts (this machine only, no outside network; the scripts are not in the
  repo): odd address forms against `check_local_endpoint`; a server on 127.0.0.1 that trickles its headers;
  a server that refuses, then 13 nights later; a sent row deleted the same night; a tick killed in the
  middle of a page; a window from 22:00 to 04:00. The results are in the findings.

## Was round 1 earned?

Yes.
- A definition of done with a test for each line: yes. The hand-over maps 16 lines to named tests, and the
  tests exist. Two edge cases it claims have no test (finding 10); both work when run by hand.
- The test output: the hand-over holds the count lines, not the full output (finding 13, low). I got the same
  count, so I treat it as given, not missing. If the kit wants the full text word for word, this is the one
  place my call could be made stricter.
- The builder's self-check and known limits: there, and honest. Three of my findings start from limits the
  builder wrote down.

## The five things the builder added that the brief did not name

1. At most 10 minutes of reading in one tick: keep. Without it 20 slow pages hold the re-checks, the writer
   and the alerts for 20 minutes or more. It is a constant, not a setting, which is fine.
2. Ceilings of 500 pages a night and 300 seconds a page: keep. They only make a wrong setting safer.
3. The queue bound (50 pages, or a week of nights): keep. Under zero spend nothing was queued before, so the
   reader needs a bound of its own. Pages that do not fit are fetched again the next night, as before.
4. Its own POST (`extract.local_post`): needed, because the web transport rightly refuses private addresses.
   It follows no redirect, uses no proxy from the environment and sends no key (all tested). One gap: the
   time limit does not hold while headers trickle in (finding 4).
5. Reading JSON out of a code fence or a few words: keep. Whatever comes out still goes through
   `validate()` and to a person.

## What else I checked and found in order

- Under zero spend only the reader on our own server passes `_make_extractor`; every other provider is
  dropped, as before. The money rules of the paid path are the same code as before, apart from finding 11.
- One POST per page; the fixed instructions; no `tools`, `functions` or `tool_choice`; no key or secret
  header; no redirect followed; no second request and no second pass.
- The host rule holds against a name and password in the address, a backslash before `@`, IPv6 forms,
  a trailing dot, upper case, decimal and hex addresses, `0.0.0.0`. It does not hold against a query string
  (finding 2), full-width or look-alike letters (finding 3) or a paid host that is not on the list (finding 8).
- The cap holds across ticks, across a killed tick and across midnight. It does not hold when a sent row is
  deleted the same night (finding 6).
- Only the allowed files changed. No older test was edited. No new dependency, `uv.lock` and
  `config/cities/nairobi.toml` untouched. No secret, no hard-coded path, no personal data in the fixtures.
  The builder's commits are by "Jenga Labs" with no AI credit line. See finding 14 for the vendor domain in
  the refusal list.

## What I did not do

- I fixed nothing (report only).
- I did not check the made-up venue names against the web.
- I did not run anything on Postgres.
