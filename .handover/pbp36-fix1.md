Status: finished
Model and effort I ran as: sonnet, medium
What I did: Hardened `ranking.friend_counts` inside the SQL function: pool floor of 5 sharing friends per side, bands 0/2/5, 7-day follow age (both ways for `friends`), and `as_of` read as now() unless it is within 15 minutes of now(). `readFriendCounts` lost its time argument and repeats the band rule.
Files changed:
- supabase/migrations/20261208122000_pbp_03_friend_counts.sql (edited in place)
- packages/ranking/src/friendCounts.ts
- packages/ranking/test/friend-counts.test.ts
- packages/ranking/sql-tests/pbp36_001_friend_counts_test.sql (rewritten relative to now(), new cases)
- .handover/pbp36-fix1.md
Wiring files touched: none (`packages/ranking/src/index.ts` already exports `readFriendCounts` and `FRIEND_COUNT_FLOOR`; both still exist; the new `FRIEND_COUNT_TOP` is not exported from the index).
Tests run and result:
- `pnpm --filter @tonightly/ranking test`: pass. "Test Files 11 passed (11) / Tests 203 passed (203)".
- `pnpm --filter @tonightly/ranking typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/ranking lint`: pass (`eslint .`, no output).
- pgTAP on a local PostgreSQL 16 (PostGIS 3, pgTAP, pgvector 0.8.7, stand-in auth/realtime/storage/vault, three roles, all 59 migrations applied from a scratch copy outside the repo, then this migration re-applied):
  - `pbp36_001_friend_counts_test.sql`: 175 ok, 0 not ok.
  - `b25_001_rights_test.sql`: 14 ok, 0 not ok.
  - `supabase/tests/001_coverage_test.sql`: 1480 ok, 0 not ok.
  - `supabase/tests/012_deletion_test.sql`: 47 ok, 0 not ok.
  (b25_001 includes `_b08_fixtures.psql`, which is not in the repo; I used a scratch copy of `supabase/tests/_fixtures.psql` under that name. No repo file changed for this.)
Self-check against the brief:
- 4 sharing friends no count, 5 yes, going and saved separately: pgTAP part 14 (four friends all saved/going: `none`; fifth friend: `0/2` and `2/0`; fifth shares visits only or plans only: one side shows, the other does not).
- Real counts 1, 2, 4, 5, 7 give 0, 2, 2, 5, 5: part 5, for saved (places 31 to 35) and going (41 to 45). A check across the whole list shows only 0, 2 or 5.
- Follow younger than 7 days counts for nothing, either needed direction: part 15 (6 days no, exactly 7 days yes; follow back 6 days old with `friends` no; with `everyone` the follow back does not matter; the viewer's own follow 1 day old no).
- Past, far-future, `-infinity` `as_of` same as now(); null raises 22023: part 16 (past evening, -20h, -1 year, `-infinity`, `infinity`, +10 years, +30 days; null throws 22023).
- `readFriendCounts` has no time argument and only returns 0, 2 or 5: `packages/ranking/test/friend-counts.test.ts` (length is 3; sent time is the current time; 19 odd values all come out 0, 2 or 5).
- Review attacks 1 to 4 reveal nothing: part 17, one case each (unfollow, block, second account saving 8 places, past `as_of`).
- Threshold attacks were run: part 18 (below). Each one that still works is a "KNOWN LIMIT" case.
- Earlier rules hold: consent, sharing settings, blocks, account states, guest and deletion-date viewers, deletion, rights: pbp36_001 (parts 1 to 13 kept, every case), b25_001, 012_deletion.
- Hand-over pushed: yes.
Known limits (the bypass is NOT fully closed; these still work, and each is a pgTAP case in part 16 or 18):
1. Six or more sharing friends, one item with exactly 2 real savers (or 2 going). The viewer unfollows friend R1 and asks again. If the row disappears, R1 is one of the two. The pool stays 5 or more, so the floor does not stop it. The same by blocking R1. It costs the viewer that friendship (a new follow counts after 7 days). Case: `KNOWN LIMIT 1` and `1b`. With exactly 5 sharing friends it fails: the pool drops to 4 and every row disappears, so nothing can be read (tested).
2. Accounts the viewer controls. The viewer follows one real friend R1 and some accounts of their own, each followed for 7 days or more and sharing with everyone, enough for a pool of 5. One account saves a place. If the row shows 2, R1 saved it; if there is no row, R1 did not. Case: `KNOWN LIMIT 2`. Bands and the floor do not stop it. A follow under 7 days old gives nothing (tested), so this takes a week of set-up.
3. Inside the 15 minute window, `as_of` is used as given, so a night that ended 10 minutes ago still shows at `as_of` 12 minutes back. That reveals no person. `as_of` older than 15 minutes is read as now(). Case: `KNOWN LIMIT` in part 16. (I read an out-of-window time as now(), not as the edge of the window, so a far past or future time gives exactly the answer for now().)
What is left or risky: Limits 1 and 2 stay open until there is a rule such as a per-friend permission for counts (docs/product/20 line 311, Nilay's call). I did not add a table or a snapshot, as told. The one real change from the review's wording: rows for exact 2 to 4 now show 2, so a UI that printed "3 friends" must say "2+" and "5+". The other 8 review findings are untouched.
Blocked on (only if blocked): n/a

## Founder said
nothing
