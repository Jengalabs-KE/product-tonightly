Status: blocked
Model and effort I ran as: sonnet (Sonnet 5.5), high (Mac API lane, headless)

READ THIS FIRST: the work is complete and pushed. Only one check could not run on this Mac: the full API test suite, because it needs a Postgres with postgis and pgvector. This Mac has neither, and no Docker. Installing them would change the shared Homebrew Postgres, which another project uses, and the lane forbids global installs. So I stopped and say so rather than claim a green suite. Attempt 1 ran the suite with the same code and the same 3 lines: 253 passed, 2 failed (the 2 are not this work).

What I did: copied attempt 1's check-in work onto this branch (Step 2), added the three one-line slot fixes to the older tests (Step 3), ran typecheck and lint.
Check-in needs the person to be In, the table time inside the window (60 minutes before to 4 hours after, constants in `routes.ts`), and the plan not closed.
Branch base is 12413b1, which has no self booking. origin/main now has the plself merge (6722f10). Against origin/main, only 3 files differ: `bookings/self/routes.ts` (+22/-1), `bookings-self-checkin.test.ts` (new, +177) and `bookings-self.test.ts` (+3). The other 13 copied files are identical to main, so merging into main adds only the check-in change.

Files changed (all brought in unchanged from attempt 1, which took them from oracle/plself, except where noted):
- apps/api/src/modules/approvals/{gate,standing}.ts (from oracle/plself)
- apps/api/src/modules/bookings/self/{README.md,access,binder,contract,desk,index}.ts (from oracle/plself)
- apps/api/src/modules/bookings/self/routes.ts (from oracle/plself, plus attempt 1's check-in change)
- apps/api/test/contract/{approvals-standing,bookings-self-helpers}.test|ts (from oracle/plself)
- apps/api/test/contract/bookings-self-checkin.test.ts (new, attempt 1, 20 tests)
- apps/api/test/contract/bookings-self.test.ts (from oracle/plself, plus the 3 lines of Step 3 added by me)
- packages/contracts/src/bookings.ts, supabase/migrations/20261205120000_g4_01_self_booking.sql, supabase/tests/g4_self_booking_test.sql (from oracle/plself)
- .handover/plself2-checkin2.md
Wiring files touched: none

Commits on origin/oracle/plself2-checkin2-mac: 64fdd74 (copy from attempt 1), d587c80 (3 lines, no assertion changed).

Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed; then ERR "Ignored build scripts: esbuild, sharp" (fine, as the brief says).
- Built `@tonightly/huddle-engine` and `@tonightly/geo`: ok. `@tonightly/contracts` has no build script (source package); nothing to build.
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no output).
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no output).
- Full API suite (`vitest run` in apps/api): NOT RUN here. No Docker, and the Homebrew Postgres 16 has no postgis or pgvector (extensions available: uuid-ossp, pg_trgm, btree_gist, pgcrypto, citext). I did not use or touch the other project's databases on that server.
- From attempt 1 (not rerun): new file 20 of 20 pass; full suite with the same 3 lines `Tests 2 failed | 253 passed (255)`. The 2 failures are `wiring2.test.ts` (storage.buckets, stand-in database) and `privacy.test.ts` (guest list, base failure; also fails on main).
- The 3 lines match the brief word for word, and `git diff FETCH_HEAD HEAD` shows only those 3 added lines against attempt 1.

Self-check against the brief:
- Not In refused: by attempt 1's tests in bookings-self-checkin.test.ts (maybe / out / invited give 403; stranger 404). Not rerun here.
- Before and after the window, each edge: attempt 1's tests (59 and 61 minutes early, 3 h 59 and 4 h 1 late). Not rerun here.
- Closed or called-off plan refused: attempt 1's tests (cancelled, expired, happened give 409 plan_closed). Not rerun here.
- Normal check-in works: attempt 1's tests. Not rerun here.
- Older self-booking tests pass: the 3 lines are added; attempt 1 saw these go green with the same lines. Not rerun here.
- Hand-over pushed: yes. Status is `blocked` only because the suite could not run on this Mac. Run `cd apps/api && vitest run` on a machine with Docker (or the server) and, if it shows 253 passed and the 2 known failures, treat this as finished.

Known limits:
- The window uses the server clock at the tap. Edges are tested at 59/61 and 239/241 minutes, not to the second.
- Not In means anything but state `in`. Error codes are the contract's existing ones (`forbidden`, `plan_closed`, `conflict`); "too early" and "too late" differ only by message.
- Docs not updated (outside the list): the check-in row in `bookings/self/README.md` (line 13) and the header comment in `packages/contracts/src/bookings.ts` ("Check in: any approved member") should say "a member who is In, from 60 minutes before the table to 4 hours after, and not on a closed plan".

What is left or risky:
- Run the full suite somewhere with a database (see above).
- Not done, noted by attempt 1 for G3: when a plan is cancelled the self booking stays `handed_off`; this part only stops check-in turning it into `completed`.
- The branch is based on 12413b1, before the plself merge. Merge it into main (not rebased here), and git will treat the 13 identical files as the same.

Blocked on: a Postgres with postgis and pgvector (no Docker on this Mac; none installed; global installs not allowed in this lane). Looked in: `which docker` (none), `brew list` (only postgresql@16), `pg_available_extensions` on the local server.

## Founder said
nothing
