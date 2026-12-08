# Review pbp41b, round 4: part fixm (the 25 setup calls in the good-for test)

Reviewer: a fresh session (Opus 5.5, effort high) that did not write this code.
Scope: only what changed since round 3 (head e6a40084). `git diff e6a40084 origin/oracle/pbp41b -- . ':!.handover'
':!.review'` shows one file, `supabase/tests/pbp_good_for_test.sql` (32 lines in, 31 out). Nothing else changed.

DRAFT: the pg_prove run is still to come. This draft is pushed before the test run, as the brief asks.

Round: 4
Findings: 1
Blockers: 0
Majors: 0
1. [low] supabase/tests/pbp_good_for_test.sql:205 The 7 new `write` setup checks are named "... is written", but `pg_temp.write()` returns `'ok'` whenever no error is raised, also when `ranking.goodfor_evidence_write()` skips every row (unknown or switched-off tag, missing or removed item; line 455 relies on exactly that). So these 7 checks prove "no error", not "written". Each is followed by a count check that does prove the rows (see below), so no later check passes for the wrong reason today. Suggested fix: name them "setup: ... is accepted (no error)", or check `(ranking.goodfor_evidence_write(...) ->> 'written')::int` instead of `'ok'`.
Tests: pending
Verdict: minors only (pending the test run)

## What was checked

### 1. The 25 wraps, call by call (25 of 25 checked)

The old and new file were split into statements (548 each) and compared with all whitespace removed. Exactly 25
statements differ, and each is the old bare call wrapped as `select is(<the same call>, 'ok', 'setup: ...')`. The inner
call is identical in all 25: same rows, tags, families, items, links, sources, voice keys and Take ids, and the same
parentheses. No other statement changed.

| # | Line | Call | Same arguments |
|---|------|------|----------------|
| 1 | 205 | `write` late_night fact, source 51, link node/1 | yes |
| 2 | 408 | `write` quiet_talk fact, source 51, link node/3 | yes |
| 3 | 430 | `write` place g3 outdoor (family 8, o1, guide link) + event e2 outdoor fact | yes (one space dropped after `g('3'),`, whitespace only) |
| 4 | 458 | `write` place g4 outdoor fact, source 52 | yes |
| 5 | 467 | `write` 4 rows: 7001 date_night bob, 7002 date_night dave, 7003 outdoor dave, 7001 big_groups family 2 bob | yes |
| 6 | 483 | `write` 7001 date_night bob2 | yes |
| 7 | 491 | `write` 7004 outdoor dave | yes |
| 8-12 | 823-827 | `addev` 61: w1, w2, w3 (cheap_eats), w4, w5 (quiet_talk) | yes |
| 13 | 838 | `addev` 61 work_drinks w10 | yes |
| 14-20 | 846-852 | `addev` 62: q1, q2 (cheap_eats), q3, q4, q5 (quiet_talk), q6, q7 (outdoor) | yes |
| 21-25 | 868-872 | `addev` 63 date_night r1 to r5 | yes |

7 `write` and 18 `addev`, 25 in all, as fixm says.

### 2. No assertion removed, weakened or skipped

Same statement count before and after (548). The only changed statements are the 25 above. No `skip`, `todo` or
`where false` was added; `no_plan()` stays.

### 3. What the new setup checks prove

- `pg_temp.try()` (in `_fixtures.psql`) returns `'ok'` when the SQL raises no error, else the SQLSTATE.
- `addev` (18 calls) is a plain `insert into public.good_for_evidence`. Nothing on that table can drop a row quietly:
  its two before-insert triggers (`goodfor_evidence_guard`, `goodfor_refuse_optout_link`) and the source switch either
  raise or return the row. So `'ok'` from `addev` means the row is in. These 18 checks are real.
- `write` (7 calls) goes through `ranking.goodfor_evidence_write()`, which skips rows for an unknown or switched-off tag
  or a missing or removed item and still returns normally (`{"written": n, "skipped": n}`). `try()` drops that result,
  so `'ok'` does not mean a row was written (finding 1). For each of the 7, the next checks do count the rows:
  - 1 (line 205): `n_ev() = 1` at line 206.
  - 2 (line 408): the quiet_talk Fact is hidden by the purge (line 417), which only happens if its evidence was there.
  - 3 (line 430): "before the removal both items have evidence" = 2 (line 442).
  - 4 (line 458): "a second place has evidence" = 1 (line 461).
  - 5 (line 467): 7001 = 3 (line 472), 7003 = 1 (line 478). 7002 has no count before "a Take that is no longer live
    gives no evidence" = 0 (line 480); see the test run section for whether 7002 has rows at that point.
  - 6 (line 483): 7001 = 3 (line 484).
  - 7 (line 491): 7004 = 1 (line 492).
  - The `addev` links that later checks say are "gone" (w1 to w3, w10, q1, q2, q6, q7, r1 to r4) are proved stored
    by their own `addev` check, so none of those "gone" checks can pass because the row was never there.

### 4. Other bare values pg_prove could count

Bare selects left in the file: `pg_temp.lv(...)` (prints a uuid), `private.purge_source`, `private.admin_remove_listing`,
`private.hard_delete_takes`, `ranking.goodfor_report_add` (lines 414, 443, 449, 485, 507, 508), and two `where false`
selects (lines 380, 583) plus the `write` at line 539, which print nothing. The test run below lists every line the
file prints that is not TAP.

### 5. Rules

No secrets, no real people (made-up `example` links and test names), no `main` change, no vendor name in the fixm
diff or its commit message.

## Tests

Pending.
