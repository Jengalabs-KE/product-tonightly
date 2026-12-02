# pladmin-chk2 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pladmin-chk2-a2-0tjwc5
Kind: targeted check 2 of the pladmin round 2 fix (reads only .handover/pladmin-fix2.md, its diff and its tests)

What I did (attempt 2, take-over): attempt 1 finished this check on claude/pladmin-chk2-a1-r6il53, but the kit
refused its report file name. As the take-over note says, I copied its `.review/pladmin-c2.md` (file checkout
only, its commits not merged), checked it quickly, and committed it fresh here.

My quick check of attempt 1's report:
- The fix commit a9f94cb touches only `b21_02_collections.sql`, `collections.db.test.ts` and the fix
  hand-over, as the report says.
- `.handover/pladmin-fix2.md` says major 1 (e2e never run) was not attempted, so "still open" is right.
- The new `private.admin_venue_opted_out` checks outside ids (`place_external_ids`) on both opt-out lists,
  lower-cased, and the two new tests are at collections.db.test.ts:146 and :158, so "major 2 fixed" holds.
- The new minor is real: discovery `domains`/`urls` are matched with `position(lower(d.value) in p.web)`, a raw
  substring (b21_02_collections.sql:85).
- The new low is real: the test at collections.db.test.ts:176 says "by name" but opts out by `place_ids`.
- I did not rerun the database tests (time box; it needs a scratch Postgres with PostGIS and stand-ins).
  `Tests: pass` is attempt 1's run: collections vitest config, 5 files, 78 passed; typecheck and lint exit 0.

Result: Check 2. Fixed 1, Still open 1, Tests pass.
- Round 2 major 2 (opt-outs by outside id): fixed, with database tests.
- Round 2 major 1 (queue keyboard e2e and collections e2e never run, no output pasted): still open.
  Nilay must be told: a targeted check leaves one open (decision 144).
- New from the fix: one minor and one low, for OPEN-ITEMS.md.

Files changed: .review/pladmin-c2.md, .handover/pladmin-chk2.md.

Next: on jenga-cloud, run `pnpm --filter @tonightly/admin e2e` and the collections spec with the local
Supabase stack and `pnpm dev` on 5186, and paste the output.

## Founder said

(nothing yet)
