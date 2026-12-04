# Review: g2keys, round 1

Round: 1
Findings: 6
Blockers: 0
Majors: 0

Reviewed: `git diff 77790df9..oracle/g2keys` (head 8a396b57). Reviewer: fresh session, opus, effort high.

## Was the round earned?

Yes. `.handover/g2keys-fix1b.md` has all three parts:
- A definition of done mapped to tests, one line per edge case (self-check lines 14 to 19).
- The targeted tests pasted with counts: pgTAP `g2_vote_keys_test.sql` 17/17, `g2_group_loop_test.sql` 132/132,
  vitest 3 files 37 tests, typecheck clean.
- Known limits: no merge of main, stand-in database, no backfill, and what is left for plg3s3.
It also reports a scratch check: with the migration undone, 4 of the 17 key tests fail. It says honestly that the
upsert and guest tests also pass on the old schema, so they guard against regression.

## Findings

1. [minor] `apps/api/src/modules/votes/routes.ts:105`, `:118`; `supabase/migrations/20261204130000_g2_01_group_loop.sql:184-195` (`private.plan_totals_payload`); `supabase/migrations/20261130100400_b08_05_crews_plans.sql:325-335` (`public.plan_vote_totals`); `supabase/migrations/20261201120100_b25_02_search.sql:281` (`count(*)` of a viewer's votes).
   Totals and reads do not filter by `kind`. After this change a person can hold a re-pick row beside their pick or open
   vote on the same place, so per-place totals would count them twice, and `openVotes`/`myVotes` would list two rows
   for one place. **Severity set by today's reach:** nothing on this branch writes a `repick` row. No API path inserts
   kind `repick` (grep of `apps`, `services`, `packages`: only the test's admin insert). The `authenticated` role has
   `select` only on `votes`, so a client cannot insert one. So no wrong count can happen today.
   Fix (in plg3s3, before it writes re-pick rows): count `kind in ('pick','vote')` in the open-vote totals, and give
   the re-pick its own totals; return `kind` in `openVotes` or filter it.

2. [minor] `apps/api/src/modules/votes/routes.ts:94` (`clearVote`).
   The delete matches `(pitch, user, plan)` with no `kind`. Before this change that was one row. Now it would also
   delete the person's re-pick vote on that place. Not reachable today, for the reason in finding 1.
   Fix: add `and kind in ('pick', 'vote')`, or give the re-pick its own clear, when plg3s3 adds re-pick writes.

3. [minor] `services/warehouse/tonightly_warehouse/specs.py:61`; `supabase/migrations/20261202130000_b31_01_parties.sql:137-141` (`wh_export.votes`).
   Code that still relies on the old (pitch, person) key and is **not** named in the hand-over. The warehouse treats
   `("pitch_id", "user_pid")` as the row key, and `wh_export.votes` exports neither `id` nor `kind`. Once re-pick rows
   exist, a pick/vote row and a re-pick row share one key: the lake keeps one version and drops the other, and the
   nightly undo can mark the wrong row gone. Not reachable today (finding 1).
   Fix (before plg3s3 writes re-pick rows): redefine `wh_export.votes` in a new migration to export `v.id` and `v.kind`,
   and key the warehouse table on `("id",)` (or `("pitch_id", "user_pid", "kind")`); update the warehouse fixtures.

4. [minor] `supabase/migrations/20261204130000_g2_01_group_loop.sql:168` (`votes_pitch_guest_key`, unchanged by this branch) against `docs/product/04-group-decision.md:201` and `plan/12-group-loop-build-out.md:267`.
   The quick re-pick takes votes "by link", so guests can re-pick vote. A guest who voted on a place in the open vote
   cannot then re-pick vote on that same place: the guest key is one row per (pitch, guest) whatever the kind (the
   new pgTAP test asserts this refusal). The brief's definition of done keeps "a guest still has one vote per pitch",
   so this branch does what it was asked; the builder flagged it too. It is a spec gap for plg3s3, not a defect here.
   Fix (plg3s3 decision): give guests the members' shape, a unique (pitch, guest, kind) plus a partial unique
   (pitch, guest) where kind in ('pick','vote'), and change the guest upsert's conflict target to match; or write
   down that guests do not re-pick vote on a place they voted on.

5. [low] `supabase/migrations/20261206100000_g2_05_vote_keys.sql` (file name).
   The version is unique (see the table), but it is older than main's newest migration (`20261207130000`, plus ten
   others dated 6 and 7 Dec). Merged as is, a database that already ran main's later migrations needs
   `supabase db push --include-all` to take it. No later migration on main touches `votes` or `plan_slot_answers`, so
   running it out of order is safe.
   Fix: at collect, either renumber it after main's head or note `--include-all` for any shared database.

6. [low] `supabase/README.md:200` (migration table).
   No row for g2_05, so the README does not record the new primary keys or the (pitch, person, kind) key. The
   builder named this.
   Fix: add a row for `…100000_g2_05_vote_keys.sql`.

## Checked and found sound

- **Migration on existing rows.** `add column id uuid primary key default gen_random_uuid()` rewrites the table and gives
  each existing row its own id (volatile default, evaluated per row); NOT NULL follows from the key. The old
  `votes_pitch_user_key` is stricter than both new keys, so existing data cannot violate them. No foreign key
  references `votes` or `plan_slot_answers`, and neither table is in a logical-replication publication, so adding the
  key changes no replica identity.
- **Upsert conflict targets.** Both `castVote` upserts now name `(pitch_id, user_id) where kind in ('pick','vote')`,
  which infers only the new partial index. A pick/vote insert that clashes on the (pitch, person, kind) key also
  clashes on the partial index, so the arbiter always catches it and no 23505 escapes. The plan row is locked
  `for update` before the upsert, so two calls by one person cannot race.
- **Other upserts.** The guest upsert (`guests/routes.ts:249`, `(pitch_id, guest_id) where guest_id is not null`) and
  the slot upserts on main (`plans/slots.ts:80,84`) use partial indexes this branch does not touch.
- **RLS.** `votes` and `plan_slot_answers` are read-only to `authenticated`, granted at table level, so the new `id`
  column is readable like the rest. It is a random uuid and leaks nothing. Policies do not name the old key.
- **Merge with main.** Main's change to `votes/routes.ts` (re-open for the group loop) does not overlap the two
  changed upsert lines. Main still has the old conflict target on those lines, so collect must keep this branch's
  side.
- **Personal data, secrets, paths.** Fixtures use made-up names ("Test Lina") and fixed test UUIDs. No secrets, no
  hard-coded paths.

## What must be true

| # | Line | Verdict | Proof |
|---|------|---------|-------|
| 1 | Both tables have a primary key `id` | Met | Migration lines 10-11; pgTAP `col_is_pk` tests 1-2 |
| 2 | Pick and re-pick by one person on one pitch both store; so do an open vote and a re-pick | Met | Old (pitch, user) key dropped; new key (pitch, user, kind); partial index covers pick/vote only, so a `repick` row sits beside either. `votes_one_pick_per_member` is on kind `pick` only. pgTAP "...and re-pick votes on A beside the pick", "both rows are stored", "the open vote and the re-pick vote both stay"; vitest "a re-pick vote beside a pick or an open vote does not collide" |
| 3 | A second pick upserts: one row, new value | Met | Partial index is the arbiter; pgTAP "a second pick upserts", "...still one pick row", "...with the new value"; vitest "Simple mode: a second pick on the same place keeps one row" |
| 4 | An open vote on a picked place replaces the pick: one row, never both | Met | `castLoopVote` sets `kind = excluded.kind`; `openVote` (`plans/loop.ts:340`) also turns picks into votes in place; a plain pick beside a vote is refused (pgTAP 23505 test); vitest "an open vote on a picked place replaces the pick" |
| 5 | A second re-pick by the same person on the same pitch is refused with 23505 | Met | `votes_pitch_user_kind_key`; pgTAP "a second re-pick on the same place is refused" expects `23505` |
| 6 | A guest still has one vote per pitch | Met | `votes_pitch_guest_key` unchanged; guest rows have `user_id` null so the new member keys never apply to them; pgTAP "...once per place" and "...a guest re-pick on that place is refused too" (see finding 4) |
| 7 | Simple, open and older (non-loop) vote routes work with the new key | Met, by reading | Both upserts updated (`votes/routes.ts:53`, `:82`); the non-loop route inserts the default kind `vote`. Vitest "the older (non-loop) vote route" plus `plan-rules` and `plans` contract tests, as the builder ran them. My own run: see Tests |
| 8 | Migration version 20261206100000 is unique on main and the open branches | Met | Scan of every `origin/*` branch after `git fetch`: the version appears only on `oracle/g2keys` and the g2keys session branches (fix1, fix1b, this review). `origin/main`: 0. See finding 5 on order |

## Tests

Database: my own, `g2k_rev1_test`, on a local Postgres 16 cluster I started on port 54433 (not a preset URL).
Extensions: PostGIS 3.4.2, pgvector 0.8.0 (built from source), pgTAP 1.3.2. Supabase-managed schemas (auth,
realtime, storage, vault) and roles are small stand-ins, as in the builder's run; the tables and migrations are
real. All 49 migrations on `oracle/g2keys` applied without error. pgTAP ran with plain `psql`, not
`supabase test db`.

- pgTAP `supabase/tests/g2_vote_keys_test.sql`: **pass**. `ok 1` to `ok 17`, no `not ok`, `1..17`.
  ```
  ok 1 - votes has a primary key id
  ok 2 - plan_slot_answers has a primary key id
  ok 4 - ...and re-pick votes on A beside the pick
  ok 6 - a second re-pick on the same place is refused
  ok 11 - ...one pick/vote row, never both
  ok 14 - the open vote and the re-pick vote both stay
  ok 17 - ...and a guest re-pick on that place is refused too
  1..17
  ```
- pgTAP `supabase/tests/g2_group_loop_test.sql`: **pass**. 132 `ok` lines, 0 `not ok`, `1..132`.
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/contract/votes-keys.test.ts test/contract/plan-rules.test.ts test/contract/plans.test.ts`
  (with `TEST_DATABASE_URL` set to the database above): **pass**.
  ```
  Test Files  3 passed (3)
       Tests  37 passed (37)
  ```
- `pnpm --filter @tonightly/api typecheck`: **pass** (`tsc --noEmit`, no output). It first needed
  `@tonightly/geo` and `@tonightly/huddle-engine` built (`pnpm --filter ... build`) in this fresh checkout.

Not run (outside this brief's list, on purpose): the other pgTAP files, the rest of the API suite, warehouse
tests, turbo lint. No GitHub Actions.

Tests: pass
Verdict: minors only
