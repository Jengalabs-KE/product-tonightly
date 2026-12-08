# Review pbp41b, round 4: part fixm (the 25 setup calls in the good-for test)

Reviewer: a fresh session (Opus 5.5, effort high) that did not write this code.
Scope: only what changed since round 3 (head e6a40084). `git diff e6a40084 origin/oracle/pbp41b -- . ':!.handover'
':!.review'` shows one file, `supabase/tests/pbp_good_for_test.sql` (32 lines in, 31 out). Nothing else changed.
Branch head reviewed: e3bbc812 (fixm is ed98489, merged at f77fef9).

Round: 4
Findings: 1
Blockers: 0
Majors: 0
1. [low] supabase/tests/pbp_good_for_test.sql:205 The 7 new `write` setup checks (lines 205, 408, 430, 458, 467, 483, 491) are named "... is written", but `pg_temp.write()` returns `'ok'` whenever no error is raised, also when `ranking.goodfor_evidence_write()` skips every row (unknown or switched-off tag, missing or removed item; line 455 relies on exactly that). So these checks prove "no error", not "written". Each is followed by checks that do count the rows, so no later check passes for the wrong reason today (shown below and by the test run). Suggested fix: name them "setup: ... is accepted", or check `(ranking.goodfor_evidence_write(...) ->> 'written')::int` against the expected number instead of `'ok'`.
Tests: pass
Verdict: minors only

fixm does what its brief asked: pg_prove passes the file with the plan equal to the run (1..468, 468 ok), every one of
the 25 wraps keeps its call exactly, no check was removed or weakened, and no other line prints `ok`.

## What was checked

### 1. The 25 wraps, call by call (25 of 25 checked)

The old (e6a40084) and new (branch head) file were split into statements (548 each) and compared with all whitespace
removed, by a small throw-away script. Exactly 25 statements differ. Each is the old bare call wrapped as
`select is(<the same call>, 'ok', 'setup: ...')`, and the inner call is identical in all 25: same rows, tags, families,
items, links, sources, voice keys and Take ids, and the same parentheses. No other statement changed.

| # | Line | Call | Same arguments |
|---|------|------|----------------|
| 1 | 205 | `write` late_night fact, source 51, link node/1 | yes |
| 2 | 408 | `write` quiet_talk fact, source 51, link node/3 | yes |
| 3 | 430 | `write` place g3 outdoor (family 8, voice o1, guide link) + event e2 outdoor fact | yes (one space dropped after `g('3'),`, whitespace only) |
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
`where false` was added; `no_plan()` stays. No migration changed.

### 3. What the new setup checks prove

- `pg_temp.try()` (in `_fixtures.psql`) returns `'ok'` when the SQL raises no error, else the SQLSTATE.
- `addev` (18 calls) is a plain `insert into public.good_for_evidence`. Nothing on that table drops a row quietly: its
  before-insert triggers (`goodfor_evidence_guard`, `goodfor_refuse_optout_link`, the source switch) either raise or
  return the row. So `'ok'` from `addev` means the row is in. These 18 checks are real, and the links that later
  checks say are "gone" (w1 to w3, w10, q1, q2, q6, q7, r1 to r4) are each proved stored first.
- `write` (7 calls) goes through `ranking.goodfor_evidence_write()`, which skips rows for an unknown or switched-off
  tag or a missing or removed item and still returns normally (`{"written": n, "skipped": n}`). `try()` drops that
  result, so `'ok'` does not mean a row was written (finding 1). For each of the 7, a later check does count the rows:
  - 1 (line 205): `n_ev() = 1` (line 206, test 95).
  - 2 (line 408): the quiet_talk Fact is hidden by the purge (line 417, test 210), which happens only if its evidence
    was there.
  - 3 (line 430): "before the removal both items have evidence" = 2 (line 442, test 217).
  - 4 (line 458): "a second place has evidence" = 1 (line 461, test 230).
  - 5 (line 467): 7001 = 3 (line 472, test 233); 7003 = 1 (line 478, test 237). 7002 has no count of its own before
    "a Take that is no longer live gives no evidence" = 0 (line 480, test 238). A diagnostic run (below) shows 7002
    has 2 evidence rows just before that line, so test 238 does not pass for the wrong reason.
  - 6 (line 483): 7001 = 3 (line 484, test 241).
  - 7 (line 491): 7004 = 1 (line 492, test 244).

### 4. Other bare values pg_prove could count

The run's output was read line by line. The only non-TAP lines it prints are: uuids from `pg_temp.lv(...)`, one JSON
summary from `private.purge_source` (line 414), a bare `1` from `private.hard_delete_takes` (line 485), and two
`{"id": ..., "added": true}` lines from `ranking.goodfor_report_add` (lines 507, 508). None starts with `ok` or
`not ok`, so pg_prove counts none of them (the run below counts 468, the same as the plan). The `where false` selects
(lines 380, 583) and the `write` at line 539 print nothing.

### 5. Rules

No secrets, no real people (made-up `example` links and "Test" names), no `main` change, no vendor name in the fixm
diff or its commit message, no GitHub Actions run.

## Tests

`pg_prove` on `supabase/tests/pbp_good_for_test.sql` at the branch head: PASS.

```
/tests/pbp_good_for_test.sql ..
ok 1 - the ten good-for keys exist
...
ok 94 - setup: evidence for the rights checks is written
...
ok 413 - setup: link w1 is stored
...
ok 468 - fix2: a bare host is accepted
1..468
ok
All tests successful.
Files=1, Tests=468,  1 wallclock secs
Result: PASS
```

All 25 `setup:` checks are numbered tests (94, 204, 216, 229, 232, 240, 243, 413 to 417, 427, 430 to 436, 450 to 454).

Diagnostic run (not in the repo): a scratch copy of the file with one `select diag(...)` added just before line 479
printed `# DIAG 7002 rows before hidden_pending: 2`; that copy also passed, 1..468 (a `diag` line is a TAP comment).

How it ran, so the server gate can weigh it: Docker in this session, image `supabase/postgres:17.4.1.054` (Postgres 17,
PostGIS, pgTAP 1.2.0, the Supabase roles), no network, no published port; runner image `supabase/pg_prove:3.36`
sharing that container's network, command `pg_prove -v -h localhost -U postgres -d postgres
/tests/pbp_good_for_test.sql`, wrapped in `timeout 900`. All 64 migrations were applied in name order (each in one
transaction), then `supabase/seed.sql`. As in round 3, this was not `supabase test db`: the Auth, Storage and Realtime
services were not running, so a small test-only stand-in (not in the repo) added `auth.jwt()`, the `public`,
`file_size_limit`, `allowed_mime_types` and `avif_autodetection` columns of `storage.buckets`, and `realtime.messages`,
`realtime.topic()` and `realtime.send()`. None of these is something this test checks. No other test file was run.
