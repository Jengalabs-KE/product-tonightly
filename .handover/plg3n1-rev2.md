# Hand-over: plg3n1 rev2 (review round 1)

Status: finished
Model: Opus 5.5, effort high
Branch: claude/plg3n1-rev2-a1-xvjcs9 (from origin/oracle/plg3n1 at dabbf950)

## What I did

I reviewed `git diff origin/main...origin/oracle/plg3n1` against plg3n1 in `plan/G3-PARTS.md` (`oracle/g3split`), `plan/12` 1.7 and the three earlier hand-overs. I read the rev1 report before I replaced it. The report is `.review/plg3n1-r1.md`, Round 1.

Result: 10 findings: 0 blockers, 3 majors, 5 minors, 2 lows. Tests: fail. Verdict: fix needed.

Old majors: 1, 2, 3, 5 and 6 are fixed. 4 is still open.

The three majors:
1. The new database tests are broken. One inserts a row the schema refuses. The organiser cases are decided by the 3-a-day limit, not the cap, so the organiser's cap of 5 is never proven. The lifecycle test's "not failed" check cannot fail, because notify never drains in the API tests.
2. The cap breaks an older notify test that passes on the base. The reminder producer still queues three reminders per plan, so the cap keeps whichever two come first. On a same-day plan, the friend's leave-now reminder (the one 1.7 names) is held.
3. A lost table is held by the 3-a-day limit on a plan that is not today. The spec's own test, "table lost is never held", fails against the real table.

Main has moved: three files conflict on merge. Main's new `night_home_safe` needs `whatsapp: "never"` and a place in the table, or fix1's new WhatsApp test fails after the merge.

## What ran

- notify unit tests: 159 passed. contracts: 12 passed. WhatsApp offline: 20 passed, 9 skipped. Typecheck of notify, contracts and api: pass.
- `test:db` ran for the first time in any session. I used a scratch Postgres 16 (port 54422, data dir `/var/lib/postgresql/plg3n1-db`) with stand-in auth, realtime and vault schemas, and applied all 48 migrations.
  - Branch: 5 failed, 73 passed (78).
  - Merge base `ad6fffae`: 70 passed (70), in a temporary worktree.
- `plans-lifecycle.test.ts` on the same server: 17 passed.
- To run it here I installed `postgresql-16-pgvector` and `postgresql-16-postgis-3` from apt, and copied pgvector 0.8.7 from the PostgreSQL apt repository, because the stock 0.6 has no `sparsevec`. These changes were to this throwaway container only, not to the repo. I stopped the server I started and removed the temporary worktree.

I made no fixes; this was report only. Nothing outside `.review/plg3n1-r1.md` and this file was changed in the repo.

## Founder said

Nilay typed nothing in this session.
