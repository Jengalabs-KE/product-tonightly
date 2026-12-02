Check: 2
Fixed: 0
Still open: 1
1. [open] 1 .handover/plself-fix1.md:16 Round 2's only major was a process one: the fix builder never ran the full tests, so the run was never pasted. No fix has reached `oracle/plself` since round 2 was collected. The one later commit (37a3e44) only copies `.claude/settings.json` from `main` (it matches `main` exactly) and changes no code and no hand-over. There is no `.handover/plself-fix2.md` or `.handover/plself-fix3.md` on the branch (the brief names fix3). The fix exists only on branches that have not been collected. `claude/plself-fix2-a1-140j19` has `.handover/plself-fix2.md` (Status: finished, sonnet medium), which pastes a full run: API suite 21 files and 235/235 tests, g4 SQL 1..42 with no "not ok", typecheck and lint clean. It also reports one unexplained 234/235 first run. `claude/plself-fix2-a2-ctnqqs` is blocked (no Docker) and only quotes a1. To close this, collect fix2-a1's hand-over into `oracle/plself`. My own targeted run below supports its numbers, but it is not the full suite.
Tests: pass

Notes (not counted above):
- What I ran, on `oracle/plself` at 37a3e44, in this cloud container. Docker started here. I ran a database-only local Supabase stack and built `tonightly_api_test` as a copy of `postgres` (TEST_DB_FROM_TEMPLATE=1). G2's two migrations (`20261203140000_g2_01`, `20261203140100_g2_02` from `oracle/p11schema`) were applied first, because the g4 migration needs them. They were not committed, and the stack is stopped.
  - `vitest run test/contract/bookings-self.test.ts test/contract/approvals-standing.test.ts`: Test Files 2 passed (2), Tests 37 passed (37).
  - `supabase/tests/g4_self_booking_test.sql` on a fresh database: 1..42, 42 ok, 0 "not ok".
  - apps/api `tsc --noEmit`: exit 0. `eslint .`: exit 0.
  - The full API suite was not run (time box: changed files only). The major asks for a full run. Attempt 1 of fix2 reports one, but on a branch that has not been collected.
- Round 2 minors 2 and 3 are unchanged: check-in has no time window, no "in" check and no closed-plan check (`apps/api/src/modules/bookings/self/routes.ts:344-350`). They go to OPEN-ITEMS.md and do not start a round.
- Merge-order risk, already in the builders' hand-overs: the g4 migration fails on a database without G2's migrations (`oracle/p11schema`). G2 must reach `main` first.
